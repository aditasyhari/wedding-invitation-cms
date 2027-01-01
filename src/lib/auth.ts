import { resolveEnv, type RuntimeEnvSource } from './env';

export const ADMIN_COOKIE_NAME = 'wedding_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const encoder = new TextEncoder();

export type AdminSession = {
  email: string;
  expiresAt: number;
};

type SessionPayload = {
  sub: string;
  exp: number;
};

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function importHmacKey(secret: string, hash: 'SHA-256' | 'SHA-1'): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash },
    false,
    ['sign', 'verify'],
  );
}

async function signHmac(secret: string, value: string): Promise<string> {
  const key = await importHmacKey(secret, 'SHA-256');
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return bytesToBase64Url(new Uint8Array(signature));
}

function readCookie(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${name}=`)) continue;
    try {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    } catch {
      // A malformed cookie must behave like a missing session instead of crashing the request.
      return null;
    }
  }

  return null;
}

function getSecret(envSource?: RuntimeEnvSource): string | null {
  return resolveEnv(envSource).SESSION_SECRET ?? null;
}

export async function createSessionToken(
  email: string,
  envSource?: RuntimeEnvSource,
): Promise<{ token: string; expiresAt: number }> {
  const secret = getSecret(envSource);
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured. Admin sessions cannot be signed.');
  }

  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload: SessionPayload = { sub: email, exp: expiresAt };
  const encodedPayload = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await signHmac(secret, encodedPayload);

  return { token: `${encodedPayload}.${signature}`, expiresAt };
}

export async function verifySessionToken(
  token: string,
  envSource?: RuntimeEnvSource,
): Promise<AdminSession | null> {
  const secret = getSecret(envSource);
  if (!secret) return null;

  const separator = token.lastIndexOf('.');
  if (separator <= 0) return null;

  const encodedPayload = token.slice(0, separator);
  const signature = token.slice(separator + 1);

  let signatureBytes: Uint8Array<ArrayBuffer>;
  let payload: SessionPayload;

  try {
    signatureBytes = base64UrlToBytes(signature);
    payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(encodedPayload))) as SessionPayload;
  } catch {
    return null;
  }

  if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') return null;
  if (payload.exp <= Math.floor(Date.now() / 1000)) return null;

  const key = await importHmacKey(secret, 'SHA-256');
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    signatureBytes,
    encoder.encode(encodedPayload),
  );

  if (!valid) return null;

  return { email: payload.sub, expiresAt: payload.exp };
}

export function buildSessionCookie(token: string, expiresAt: number): string {
  const maxAge = Math.max(0, expiresAt - Math.floor(Date.now() / 1000));
  return [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ].join('; ');
}

export function buildClearSessionCookie(): string {
  return [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Max-Age=0',
  ].join('; ');
}

export async function getAdminSession(
  request: Request,
  envSource?: RuntimeEnvSource,
): Promise<AdminSession | null> {
  const token = readCookie(request, ADMIN_COOKIE_NAME);
  if (!token) return null;

  const session = await verifySessionToken(token, envSource);
  if (!session) return null;

  const env = resolveEnv(envSource);
  if (env.ADMIN_EMAIL && session.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) {
    return null;
  }

  return session;
}

/**
 * Guard for `/admin` and every `/api/admin/*` route.
 * Returns the session when valid, otherwise `null` and the caller responds with
 * a redirect (pages) or a 401 (API routes).
 */
export async function requireAdmin(
  request: Request,
  envSource?: RuntimeEnvSource,
): Promise<AdminSession | null> {
  return getAdminSession(request, envSource);
}

export async function verifyAdminCredentials(
  email: string,
  password: string,
  envSource?: RuntimeEnvSource,
): Promise<boolean> {
  const env = resolveEnv(envSource);
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) return false;

  const [emailHash, expectedEmailHash, passwordHash, expectedPasswordHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(email.trim().toLowerCase())),
    crypto.subtle.digest('SHA-256', encoder.encode(env.ADMIN_EMAIL.trim().toLowerCase())),
    crypto.subtle.digest('SHA-256', encoder.encode(password)),
    crypto.subtle.digest('SHA-256', encoder.encode(env.ADMIN_PASSWORD)),
  ]);

  return (
    constantTimeEqual(new Uint8Array(emailHash), new Uint8Array(expectedEmailHash)) &&
    constantTimeEqual(new Uint8Array(passwordHash), new Uint8Array(expectedPasswordHash))
  );
}

function constantTimeEqual(first: Uint8Array, second: Uint8Array): boolean {
  if (first.length !== second.length) return false;
  let difference = 0;
  for (let index = 0; index < first.length; index += 1) {
    difference |= first[index] ^ second[index];
  }
  return difference === 0;
}
