import type { APIRoute } from 'astro';
import { buildClearSessionCookie } from '../../../lib/auth';
import { jsonResponse } from '../../../lib/http';

export const POST: APIRoute = async ({ request }) => {
  const contentType = request.headers.get('content-type') ?? '';
  const wantsJson = contentType.includes('application/json');
  const cookie = buildClearSessionCookie();

  if (wantsJson) {
    return jsonResponse({ ok: true }, 200, { 'Set-Cookie': cookie });
  }

  return new Response(null, {
    status: 303,
    headers: {
      Location: '/admin/login',
      'Set-Cookie': cookie,
    },
  });
};
