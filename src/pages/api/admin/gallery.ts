import type { APIRoute } from 'astro';
import { asc, eq, sql } from 'drizzle-orm';
import { getDb } from '../../../db/client';
import { galleries, type GalleryPhoto } from '../../../db/schema';
import { requireAdmin } from '../../../lib/auth';
import { deleteImageKitFile } from '../../../lib/imagekit';
import {
  asInt,
  cleanOptionalString,
  cleanString,
  isSafeAssetUrl,
  jsonResponse,
  readJsonBody,
  unauthorizedResponse,
} from '../../../lib/http';

type Category = 'cover' | 'portrait' | 'landscape';

type GalleryPayload = {
  id?: number;
  action?: string;
  ids?: number[];
  caption?: string;
  category?: string;
  photo_url?: string;
  imagekit_file_id?: string | null;
  sort_order?: number;
};

function normalizeCategory(value: unknown): Category {
  if (value === 'cover' || value === 'landscape' || value === 'portrait') return value;
  return 'portrait';
}

async function removeStoredFile(
  fileId: string | null,
  env: Record<string, unknown> | undefined,
): Promise<void> {
  if (!fileId) return;

  try {
    const deletion = await deleteImageKitFile(fileId, env);
    if (!deletion.ok) {
      console.error('[admin/gallery] Gagal menghapus file ImageKit lama:', fileId, deletion.message);
    }
  } catch (error) {
    console.error('[admin/gallery] Gagal menghapus file ImageKit lama:', fileId, error);
  }
}

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  try {
    const db = getDb(env);
    const photos = await db
      .select()
      .from(galleries)
      .orderBy(asc(galleries.sortOrder), asc(galleries.id));
    return jsonResponse({ photos });
  } catch (error) {
    console.error('[admin/gallery] GET failed:', error);
    return jsonResponse({ error: 'Galeri gagal dimuat.' }, 500);
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const body = await readJsonBody<GalleryPayload>(request);
  if (!body) return jsonResponse({ error: 'Format permintaan tidak valid.' }, 400);

  const photoUrl = cleanString(body.photo_url, 1000);
  if (!photoUrl) return jsonResponse({ error: 'URL foto wajib diisi.' }, 400);
  if (!isSafeAssetUrl(photoUrl)) {
    return jsonResponse(
      { error: 'URL foto harus berupa URL http(s) atau path lokal yang diawali "/".' },
      400,
    );
  }

  const caption = cleanString(body.caption, 160);
  const category = normalizeCategory(body.category);
  const fileId = cleanOptionalString(body.imagekit_file_id, 200);

  try {
    const db = getDb(env);
    const [row] = await db
      .select({ maxOrder: sql<number | null>`max(${galleries.sortOrder})` })
      .from(galleries);

    const nextOrder = (row?.maxOrder ?? 0) + 1;

    const [photo] = await db
      .insert(galleries)
      .values({
        sortOrder: nextOrder,
        caption,
        category,
        photoUrl,
        imagekitFileId: fileId,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return jsonResponse({ ok: true, photo }, 201);
  } catch (error) {
    console.error('[admin/gallery] POST failed:', error);
    return jsonResponse({ error: 'Foto gagal disimpan.' }, 500);
  }
};

export const PUT: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const body = await readJsonBody<GalleryPayload>(request);
  if (!body) return jsonResponse({ error: 'Format permintaan tidak valid.' }, 400);

  try {
    const db = getDb(env);

    if (body.action === 'reorder') {
      const ids = Array.isArray(body.ids) ? body.ids.map((id) => asInt(id, -1)) : [];
      const uniqueIds = Array.from(new Set(ids));

      if (ids.length === 0 || uniqueIds.length !== ids.length || uniqueIds.some((id) => id <= 0)) {
        return jsonResponse({ error: 'Urutan foto tidak valid.' }, 400);
      }

      const existing = await db
        .select({ id: galleries.id })
        .from(galleries)
        .orderBy(asc(galleries.sortOrder), asc(galleries.id));
      const existingIds = new Set(existing.map((row) => row.id));

      if (
        existing.length !== uniqueIds.length ||
        uniqueIds.some((id) => !existingIds.has(id))
      ) {
        return jsonResponse(
          { error: 'Daftar galeri berubah. Muat ulang halaman lalu coba lagi.' },
          409,
        );
      }

      const updates = uniqueIds.map((id, index) =>
        db
          .update(galleries)
          .set({ sortOrder: index + 1 })
          .where(eq(galleries.id, id)),
      );
      const [first, ...rest] = updates;
      if (first) await db.batch([first, ...rest]);

      const photos = await db
        .select()
        .from(galleries)
        .orderBy(asc(galleries.sortOrder), asc(galleries.id));
      return jsonResponse({ ok: true, photos });
    }

    const id = asInt(body.id, 0);
    if (id <= 0) return jsonResponse({ error: 'ID foto tidak valid.' }, 400);

    const update: Partial<typeof galleries.$inferInsert> = {};
    if (body.caption !== undefined) update.caption = cleanString(body.caption, 160);
    if (body.category !== undefined) update.category = normalizeCategory(body.category);
    if (body.sort_order !== undefined) {
      update.sortOrder = Math.max(1, asInt(body.sort_order, 1));
    }
    if (body.photo_url !== undefined) {
      const photoUrl = cleanString(body.photo_url, 1000);
      if (!photoUrl) return jsonResponse({ error: 'URL foto wajib diisi.' }, 400);
      if (!isSafeAssetUrl(photoUrl)) {
        return jsonResponse(
          { error: 'URL foto harus berupa URL http(s) atau path lokal yang diawali "/".' },
          400,
        );
      }
      update.photoUrl = photoUrl;
    }
    if (body.imagekit_file_id !== undefined) {
      update.imagekitFileId = cleanOptionalString(body.imagekit_file_id, 200);
    }

    if (Object.keys(update).length === 0) {
      return jsonResponse({ error: 'Tidak ada perubahan yang dikirim.' }, 400);
    }

    const [existing] = await db.select().from(galleries).where(eq(galleries.id, id)).limit(1);
    if (!existing) return jsonResponse({ error: 'Foto tidak ditemukan.' }, 404);

    if (
      body.photo_url !== undefined &&
      body.imagekit_file_id === undefined &&
      update.photoUrl !== existing.photoUrl
    ) {
      // The photo now points to a manually entered URL, so the old ImageKit file is no longer tracked.
      update.imagekitFileId = null;
    }

    const [photo] = await db
      .update(galleries)
      .set(update)
      .where(eq(galleries.id, id))
      .returning();

    if (!photo) return jsonResponse({ error: 'Foto tidak ditemukan.' }, 404);
    if (existing.imagekitFileId && existing.imagekitFileId !== photo.imagekitFileId) {
      await removeStoredFile(existing.imagekitFileId, env);
    }
    return jsonResponse({ ok: true, photo });
  } catch (error) {
    console.error('[admin/gallery] PUT failed:', error);
    return jsonResponse({ error: 'Foto gagal diperbarui.' }, 500);
  }
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const id = asInt(url.searchParams.get('id'), 0);
  if (id <= 0) return jsonResponse({ error: 'ID foto tidak valid.' }, 400);

  try {
    const db = getDb(env);
    const [photo] = await db.select().from(galleries).where(eq(galleries.id, id)).limit(1);
    if (!photo) return jsonResponse({ error: 'Foto tidak ditemukan.' }, 404);

    if (photo.imagekitFileId) {
      const deletion = await deleteImageKitFile(photo.imagekitFileId, env);
      if (!deletion.ok) {
        return jsonResponse(
          {
            error:
              deletion.message ??
              'File gagal dihapus dari ImageKit. Baris database dipertahankan agar dapat dicoba lagi.',
          },
          502,
        );
      }
    }

    await db.delete(galleries).where(eq(galleries.id, id));
    return jsonResponse({ ok: true, deletedId: id });
  } catch (error) {
    console.error('[admin/gallery] DELETE failed:', error);
    return jsonResponse({ error: 'Foto gagal dihapus.' }, 500);
  }
};

export type GalleryApiResult = { photo: GalleryPhoto };
