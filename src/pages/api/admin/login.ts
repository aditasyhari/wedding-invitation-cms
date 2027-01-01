import type { APIRoute } from 'astro';
import {
  buildSessionCookie,
  createSessionToken,
  verifyAdminCredentials,
} from '../../../lib/auth';
import { jsonResponse, readJsonBody } from '../../../lib/http';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const contentType = request.headers.get('content-type') ?? '';
  const wantsJson = contentType.includes('application/json');

  let email = '';
  let password = '';

  if (wantsJson) {
    const body = await readJsonBody<{ email?: string; password?: string }>(request);
    email = typeof body?.email === 'string' ? body.email : '';
    password = typeof body?.password === 'string' ? body.password : '';
  } else {
    const form = await request.formData();
    email = String(form.get('email') ?? '');
    password = String(form.get('password') ?? '');
  }

  if (!email.trim() || !password) {
    if (wantsJson) return jsonResponse({ error: 'Email dan kata sandi wajib diisi.' }, 400);
    return new Response(null, {
      status: 303,
      headers: { Location: '/admin/login?error=empty' },
    });
  }

  try {
    const valid = await verifyAdminCredentials(email, password, env);
    if (!valid) {
      if (wantsJson) return jsonResponse({ error: 'Email atau kata sandi salah.' }, 401);
      return new Response(null, {
        status: 303,
        headers: { Location: '/admin/login?error=invalid' },
      });
    }

    const { token, expiresAt } = await createSessionToken(email.trim(), env);
    const cookie = buildSessionCookie(token, expiresAt);

    if (wantsJson) {
      return jsonResponse(
        { ok: true, email: email.trim().toLowerCase() },
        200,
        { 'Set-Cookie': cookie },
      );
    }

    return new Response(null, {
      status: 303,
      headers: {
        Location: '/admin',
        'Set-Cookie': cookie,
      },
    });
  } catch (error) {
    console.error('[admin/login] Failed to create a session:', error);
    if (wantsJson) {
      return jsonResponse(
        { error: 'Konfigurasi admin belum lengkap. Periksa ADMIN_EMAIL, ADMIN_PASSWORD, dan SESSION_SECRET.' },
        500,
      );
    }
    return new Response(null, {
      status: 303,
      headers: { Location: '/admin/login?error=config' },
    });
  }
};
