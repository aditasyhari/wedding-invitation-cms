import type { APIRoute } from 'astro';
import { asc, eq, sql } from 'drizzle-orm';
import { getDb } from '../../../db/client';
import { loveStory } from '../../../db/schema';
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

type LoveStoryPayload = {
  id?: number;
  action?: string;
  ids?: number[];
  title?: string;
  date_label?: string;
  description?: string;
  photo_url?: string;
  imagekit_file_id?: string | null;
};

async function removeStoredFile(
  fileId: string | null,
  env: Record<string, unknown> | undefined,
): Promise<void> {
  if (!fileId) return;

  try {
    const deletion = await deleteImageKitFile(fileId, env);
    if (!deletion.ok) {
      console.error('[admin/love-story] Gagal menghapus file ImageKit lama:', fileId, deletion.message);
    }
  } catch (error) {
    console.error('[admin/love-story] Gagal menghapus file ImageKit lama:', fileId, error);
  }
}

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  try {
    const db = getDb(env);
    const chapters = await db
      .select()
      .from(loveStory)
      .orderBy(asc(loveStory.sortOrder), asc(loveStory.id));
    return jsonResponse({ chapters });
  } catch (error) {
    console.error('[admin/love-story] GET failed:', error);
    return jsonResponse({ error: 'Daftar love story gagal dimuat.' }, 500);
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const body = await readJsonBody<LoveStoryPayload>(request);
  if (!body) return jsonResponse({ error: 'Format permintaan tidak valid.' }, 400);

  const title = cleanString(body.title, 160);
  const dateLabel = cleanString(body.date_label, 80);
  const description = cleanString(body.description, 2000);
  const photoUrl = cleanOptionalString(body.photo_url, 1000);
  const fileId = cleanOptionalString(body.imagekit_file_id, 200);

  if (!title) return jsonResponse({ error: 'Judul bab wajib diisi.' }, 400);
  if (photoUrl && !isSafeAssetUrl(photoUrl)) {
    return jsonResponse(
      { error: 'URL foto bab harus berupa URL http(s) atau path lokal yang diawali "/".' },
      400,
    );
  }

  try {
    const db = getDb(env);
    const [row] = await db
      .select({ maxOrder: sql<number | null>`max(${loveStory.sortOrder})` })
      .from(loveStory);

    const nextOrder = (row?.maxOrder ?? 0) + 1;

    const [chapter] = await db
      .insert(loveStory)
      .values({
        sortOrder: nextOrder,
        title,
        dateLabel,
        description,
        photoUrl,
        imagekitFileId: fileId,
        createdAt: new Date().toISOString(),
      })
      .returning();

    return jsonResponse({ ok: true, chapter }, 201);
  } catch (error) {
    console.error('[admin/love-story] POST failed:', error);
    return jsonResponse({ error: 'Bab love story gagal ditambahkan.' }, 500);
  }
};

export const PUT: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const body = await readJsonBody<LoveStoryPayload>(request);
  if (!body) return jsonResponse({ error: 'Format permintaan tidak valid.' }, 400);

  try {
    const db = getDb(env);

    if (body.action === 'reorder') {
      const ids = Array.isArray(body.ids) ? body.ids.map((id) => asInt(id, -1)) : [];
      const uniqueIds = Array.from(new Set(ids));

      if (ids.length === 0 || uniqueIds.length !== ids.length || uniqueIds.some((id) => id <= 0)) {
        return jsonResponse({ error: 'Urutan bab tidak valid.' }, 400);
      }

      const existing = await db
        .select({ id: loveStory.id })
        .from(loveStory)
        .orderBy(asc(loveStory.sortOrder), asc(loveStory.id));
      const existingIds = new Set(existing.map((row) => row.id));

      if (
        existing.length !== uniqueIds.length ||
        uniqueIds.some((id) => !existingIds.has(id))
      ) {
        return jsonResponse(
          { error: 'Daftar bab berubah. Muat ulang halaman lalu coba lagi.' },
          409,
        );
      }

      const updates = uniqueIds.map((id, index) =>
        db
          .update(loveStory)
          .set({ sortOrder: index + 1 })
          .where(eq(loveStory.id, id)),
      );
      const [first, ...rest] = updates;
      if (first) await db.batch([first, ...rest]);

      const chapters = await db
        .select()
        .from(loveStory)
        .orderBy(asc(loveStory.sortOrder), asc(loveStory.id));

      return jsonResponse({ ok: true, chapters });
    }

    const id = asInt(body.id, 0);
    if (id <= 0) return jsonResponse({ error: 'ID bab tidak valid.' }, 400);

    const update: Record<string, string | null> = {};
    if (body.title !== undefined) {
      const title = cleanString(body.title, 160);
      if (!title) return jsonResponse({ error: 'Judul bab wajib diisi.' }, 400);
      update.title = title;
    }
    if (body.date_label !== undefined) update.dateLabel = cleanString(body.date_label, 80);
    if (body.description !== undefined) update.description = cleanString(body.description, 2000);
    if (body.photo_url !== undefined) {
      const photoUrl = cleanOptionalString(body.photo_url, 1000);
      if (photoUrl && !isSafeAssetUrl(photoUrl)) {
        return jsonResponse(
          { error: 'URL foto bab harus berupa URL http(s) atau path lokal yang diawali "/".' },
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

    const [existing] = await db.select().from(loveStory).where(eq(loveStory.id, id)).limit(1);
    if (!existing) return jsonResponse({ error: 'Bab tidak ditemukan.' }, 404);

    if (
      body.photo_url !== undefined &&
      body.imagekit_file_id === undefined &&
      update.photoUrl !== existing.photoUrl
    ) {
      // The chapter now points to a manually entered URL, so the old ImageKit file is no longer tracked.
      update.imagekitFileId = null;
    }

    const [chapter] = await db
      .update(loveStory)
      .set(update)
      .where(eq(loveStory.id, id))
      .returning();

    if (!chapter) return jsonResponse({ error: 'Bab tidak ditemukan.' }, 404);
    if (existing.imagekitFileId && existing.imagekitFileId !== chapter.imagekitFileId) {
      await removeStoredFile(existing.imagekitFileId, env);
    }
    return jsonResponse({ ok: true, chapter });
  } catch (error) {
    console.error('[admin/love-story] PUT failed:', error);
    return jsonResponse({ error: 'Bab love story gagal diperbarui.' }, 500);
  }
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const id = asInt(url.searchParams.get('id'), 0);
  if (id <= 0) return jsonResponse({ error: 'ID bab tidak valid.' }, 400);

  try {
    const db = getDb(env);
    const [chapter] = await db.select().from(loveStory).where(eq(loveStory.id, id)).limit(1);
    if (!chapter) return jsonResponse({ error: 'Bab tidak ditemukan.' }, 404);

    if (chapter.imagekitFileId) {
      const deletion = await deleteImageKitFile(chapter.imagekitFileId, env);
      if (!deletion.ok) {
        return jsonResponse(
          {
            error:
              deletion.message ??
              'File foto gagal dihapus dari ImageKit. Baris database tidak dihapus agar dapat dicoba lagi.',
          },
          502,
        );
      }
    }

    await db.delete(loveStory).where(eq(loveStory.id, id));
    return jsonResponse({ ok: true });
  } catch (error) {
    console.error('[admin/love-story] DELETE failed:', error);
    return jsonResponse({ error: 'Bab love story gagal dihapus.' }, 500);
  }
};
