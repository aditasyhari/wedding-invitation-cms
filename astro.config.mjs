import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// React 19's browser server build relies on MessageChannel, which is not
// available in the Cloudflare Workers runtime. The edge build uses Web Streams
// instead. Apply the alias only for production builds because Vite externalizes
// it as CommonJS during `astro dev`.
const reactServerAlias = process.env.NODE_ENV === 'production'
  ? { 'react-dom/server': 'react-dom/server.edge' }
  : undefined;

export default defineConfig({
  output: 'server',
  adapter: cloudflare({
    platformProxy: {
      enabled: true,
    },
  }),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: reactServerAlias,
    },
  },
  server: {
    host: true,
  },
});
