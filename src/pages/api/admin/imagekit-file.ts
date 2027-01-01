import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/auth';
import { deleteImageKitFile } from '../../../lib/imagekit';
import {
  cleanOptionalString,
  jsonResponse,
  readJsonBody,
  unauthorizedResponse,
} from '../../../lib/http';

type DeleteFilePayload = { file_id?: string | null };

/**
 * Removes an ImageKit file that the CMS uploaded but never persisted, for
 * example a draft photo that was replaced, cleared, or failed to save.
 */
export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  let fileId = cleanOptionalString(url.searchParams.get('file_id'), 200);
  if (!fileId) {
    const body = await readJsonBody<DeleteFilePayload>(request);
    fileId = cleanOptionalString(body?.file_id, 200);
  }
  if (!fileId) return jsonResponse({ error: 'ID file ImageKit wajib diisi.' }, 400);

  try {
    const deletion = await deleteImageKitFile(fileId, env);
    if (!deletion.ok) {
      return jsonResponse(
        { error: deletion.message ?? 'File ImageKit gagal dihapus.' },
        502,
      );
    }
    return jsonResponse({ ok: true });
  } catch (error) {
    console.error('[admin/imagekit-file] DELETE failed:', error);
    return jsonResponse({ error: 'File ImageKit gagal dihapus.' }, 500);
  }
};
