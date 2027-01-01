import { resolveEnv, type RuntimeEnvSource } from './env';

const encoder = new TextEncoder();

export type ImageKitAuth = {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function hmacSha1Hex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return bytesToHex(new Uint8Array(signature));
}

/**
 * Creates the short-lived signature required by ImageKit's browser upload API.
 * HMAC-SHA1 is mandated by ImageKit and is implemented with Web Crypto only.
 */
export async function createImageKitAuth(envSource?: RuntimeEnvSource): Promise<ImageKitAuth> {
  const env = resolveEnv(envSource);
  const { IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT } = env;

  if (!IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_URL_ENDPOINT) {
    throw new Error('ImageKit is not configured. Set IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY and IMAGEKIT_URL_ENDPOINT.');
  }

  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 15 * 60;
  const signature = await hmacSha1Hex(IMAGEKIT_PRIVATE_KEY, `${token}${expire}`);

  return {
    token,
    expire,
    signature,
    publicKey: IMAGEKIT_PUBLIC_KEY,
    urlEndpoint: IMAGEKIT_URL_ENDPOINT.replace(/\/+$/, ''),
  };
}

/**
 * Deletes an uploaded asset from ImageKit so removing a photo in the CMS leaves
 * no orphaned file in storage.
 */
export async function deleteImageKitFile(
  fileId: string | null | undefined,
  envSource?: RuntimeEnvSource,
): Promise<{ ok: boolean; status: number; message?: string }> {
  if (!fileId) return { ok: true, status: 200 };

  const env = resolveEnv(envSource);
  if (!env.IMAGEKIT_PRIVATE_KEY) {
    return { ok: false, status: 500, message: 'IMAGEKIT_PRIVATE_KEY is not configured.' };
  }

  const authorization = `Basic ${btoa(`${env.IMAGEKIT_PRIVATE_KEY}:`)}`;
  const response = await fetch(`https://api.imagekit.io/v1/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: authorization,
    },
  });

  if (response.ok) return { ok: true, status: response.status };

  // ImageKit answers 404 when the file is already gone and 400 when the stored
  // fileId is invalid. Neither can ever succeed on retry, so the CMS may drop
  // the database row instead of being blocked forever.
  if (response.status === 404 || response.status === 400) {
    return { ok: true, status: response.status };
  }

  let message = `ImageKit delete failed with status ${response.status}.`;
  try {
    const body = (await response.json()) as { message?: string };
    if (body.message) message = body.message;
  } catch {
    // The upstream response was not JSON; keep the status message.
  }

  return { ok: false, status: response.status, message };
}

/**
 * Adds ImageKit transformations to hosted photos. Local placeholder assets and
 * other hosts are returned untouched.
 */
export function optimizedImageUrl(
  url: string | null | undefined,
  transformation = 'w-1200,f-auto,q-80',
): string {
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) return url;
  if (!url.includes('ik.imagekit.io')) return url;
  if (url.includes('tr=')) return url;

  const hashIndex = url.indexOf('#');
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : '';
  const separator = base.includes('?') ? '&' : '?';

  return `${base}${separator}tr=${transformation}${hash}`;
}
