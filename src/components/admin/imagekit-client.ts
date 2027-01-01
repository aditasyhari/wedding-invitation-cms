import { apiFetch } from '../../lib/api-client';

/**
 * Best-effort removal of an ImageKit upload that is not referenced by any
 * saved CMS record. Errors are logged because the UI action that triggered
 * the cleanup must still succeed.
 */
export async function discardImageKitFile(fileId: string | null | undefined): Promise<void> {
  if (!fileId) return;

  try {
    await apiFetch<{ ok: boolean }>(
      `/api/admin/imagekit-file?file_id=${encodeURIComponent(fileId)}`,
      {
        method: 'DELETE',
        keepalive: true,
      },
    );
  } catch (error) {
    console.warn('[admin] Gagal membuang file ImageKit sementara:', fileId, error);
  }
}
