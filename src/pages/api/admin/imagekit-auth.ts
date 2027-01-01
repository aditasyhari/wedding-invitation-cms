import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/auth';
import { createImageKitAuth } from '../../../lib/imagekit';
import { jsonResponse, unauthorizedResponse } from '../../../lib/http';

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  try {
    const auth = await createImageKitAuth(env);
    return jsonResponse({
      ...auth,
      folder: '/wedding-invitation',
      maxSizeBytes: 10 * 1024 * 1024,
    });
  } catch (error) {
    console.error('[admin/imagekit-auth] Failed:', error);
    return jsonResponse(
      {
        error:
          'ImageKit belum dikonfigurasi. Isi IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, dan IMAGEKIT_URL_ENDPOINT.',
      },
      500,
    );
  }
};
