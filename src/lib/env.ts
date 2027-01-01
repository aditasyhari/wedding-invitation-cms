export const ENV_KEYS = [
  'TURSO_DATABASE_URL',
  'TURSO_AUTH_TOKEN',
  'IMAGEKIT_PUBLIC_KEY',
  'IMAGEKIT_PRIVATE_KEY',
  'IMAGEKIT_URL_ENDPOINT',
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD',
  'SESSION_SECRET',
] as const;

export type EnvKey = (typeof ENV_KEYS)[number];

export type AppEnv = Partial<Record<EnvKey, string>>;

export type RuntimeEnvSource = Record<string, unknown> | undefined | null;

/**
 * Merges the Cloudflare runtime env (available through `locals.runtime.env`)
 * with Vite/Astro `import.meta.env` so the same code works locally and on Pages.
 * Runtime values always win.
 */
export function resolveEnv(source?: RuntimeEnvSource): AppEnv {
  const meta = import.meta.env as unknown as Record<string, unknown>;
  const resolved: AppEnv = {};

  for (const key of ENV_KEYS) {
    const runtimeValue = source?.[key];
    const buildValue = meta[key];
    const value = typeof runtimeValue === 'string' && runtimeValue.trim().length > 0
      ? runtimeValue.trim()
      : typeof buildValue === 'string' && buildValue.trim().length > 0
        ? buildValue.trim()
        : undefined;

    if (value) resolved[key] = value;
  }

  return resolved;
}

export function isDatabaseConfigured(source?: RuntimeEnvSource): boolean {
  return Boolean(resolveEnv(source).TURSO_DATABASE_URL);
}

export function isImageKitConfigured(source?: RuntimeEnvSource): boolean {
  const env = resolveEnv(source);
  return Boolean(env.IMAGEKIT_PUBLIC_KEY && env.IMAGEKIT_PRIVATE_KEY && env.IMAGEKIT_URL_ENDPOINT);
}
