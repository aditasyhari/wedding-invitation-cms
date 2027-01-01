/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly TURSO_DATABASE_URL?: string;
  readonly TURSO_AUTH_TOKEN?: string;
  readonly IMAGEKIT_PUBLIC_KEY?: string;
  readonly IMAGEKIT_PRIVATE_KEY?: string;
  readonly IMAGEKIT_URL_ENDPOINT?: string;
  readonly ADMIN_EMAIL?: string;
  readonly ADMIN_PASSWORD?: string;
  readonly SESSION_SECRET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

type CloudflareRuntime = import('@astrojs/cloudflare').Runtime<
  Record<string, string | undefined>
>['runtime'];

declare namespace App {
  interface Locals {
    runtime?: CloudflareRuntime;
  }
}
