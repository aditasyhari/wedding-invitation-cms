import type { APIRoute } from 'astro';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '../../../db/client';
import { invitedGuests } from '../../../db/schema';
import { requireAdmin } from '../../../lib/auth';
import { slugifyGuest, slugSuffix } from '../../../lib/format';
import {
  asInt,
  cleanOptionalString,
  cleanString,
  jsonResponse,
  readJsonBody,
  unauthorizedResponse,
} from '../../../lib/http';

type GuestInput = {
  name?: string;
  category?: string;
  phone?: string;
};

type GuestPayload = GuestInput & {
  id?: number;
  is_sent?: boolean;
  guests?: GuestInput[];
};

type GuestCategory = 'Keluarga' | 'Teman' | 'VIP';

function normalizeCategory(value: unknown): GuestCategory {
  if (value === 'Keluarga' || value === 'VIP' || value === 'Teman') return value;
  return 'Teman';
}

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  try {
    const db = getDb(env);
    const guests = await db
      .select()
      .from(invitedGuests)
      .orderBy(desc(invitedGuests.createdAt), desc(invitedGuests.id));
    return jsonResponse({ guests });
  } catch (error) {
    console.error('[admin/guests] GET failed:', error);
    return jsonResponse({ error: 'Daftar tamu gagal dimuat.' }, 500);
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const body = await readJsonBody<GuestPayload>(request);
  if (!body) return jsonResponse({ error: 'Format permintaan tidak valid.' }, 400);

  const rawGuests = Array.isArray(body.guests) ? body.guests : [body];
  if (rawGuests.length > 500) {
    return jsonResponse({ error: 'Maksimal 500 tamu dalam satu kali input massal.' }, 400);
  }
  const prepared: Array<{
    name: string;
    slug: string;
    category: GuestCategory;
    phone: string | null;
    isSent: boolean;
    createdAt: string;
  }> = [];

  for (const raw of rawGuests) {
    if (!raw || typeof raw !== 'object') continue;
    const name = cleanString(raw.name, 80);
    if (!name) continue;

    prepared.push({
      name,
      slug: `${slugifyGuest(name)}-${slugSuffix()}`,
      category: normalizeCategory(raw.category),
      phone: cleanOptionalString(raw.phone, 30),
      isSent: false,
      createdAt: new Date().toISOString(),
    });
  }

  if (prepared.length === 0) {
    return jsonResponse({ error: 'Minimal satu nama tamu wajib diisi.' }, 400);
  }

  try {
    const db = getDb(env);
    const guests = await db.insert(invitedGuests).values(prepared).returning();
    return jsonResponse({ ok: true, guests, inserted: guests.length }, 201);
  } catch (error) {
    console.error('[admin/guests] POST failed:', error);
    return jsonResponse({ error: 'Tamu gagal ditambahkan.' }, 500);
  }
};

export const PATCH: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const body = await readJsonBody<GuestPayload>(request);
  if (!body) return jsonResponse({ error: 'Format permintaan tidak valid.' }, 400);

  const id = asInt(body.id, 0);
  if (id <= 0) return jsonResponse({ error: 'ID tamu tidak valid.' }, 400);

  const update: Partial<typeof invitedGuests.$inferInsert> = {};
  if (body.name !== undefined) {
    const name = cleanString(body.name, 80);
    if (!name) return jsonResponse({ error: 'Nama tamu tidak boleh kosong.' }, 400);
    update.name = name;
  }
  if (body.category !== undefined) update.category = normalizeCategory(body.category);
  if (body.phone !== undefined) update.phone = cleanOptionalString(body.phone, 30);
  if (body.is_sent !== undefined) {
    if (typeof body.is_sent !== 'boolean') {
      return jsonResponse({ error: 'Status kirim tamu tidak valid.' }, 400);
    }
    update.isSent = body.is_sent;
  }

  if (Object.keys(update).length === 0) {
    return jsonResponse({ error: 'Tidak ada perubahan yang dikirim.' }, 400);
  }

  try {
    const db = getDb(env);
    const [guest] = await db
      .update(invitedGuests)
      .set(update)
      .where(eq(invitedGuests.id, id))
      .returning();

    if (!guest) return jsonResponse({ error: 'Tamu tidak ditemukan.' }, 404);
    return jsonResponse({ ok: true, guest });
  } catch (error) {
    console.error('[admin/guests] PATCH failed:', error);
    return jsonResponse({ error: 'Data tamu gagal diperbarui.' }, 500);
  }
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const id = asInt(url.searchParams.get('id'), 0);
  if (id <= 0) return jsonResponse({ error: 'ID tamu tidak valid.' }, 400);

  try {
    const db = getDb(env);
    const [deleted] = await db
      .delete(invitedGuests)
      .where(eq(invitedGuests.id, id))
      .returning({ id: invitedGuests.id });

    if (!deleted) return jsonResponse({ error: 'Tamu tidak ditemukan.' }, 404);
    return jsonResponse({ ok: true, deletedId: deleted.id });
  } catch (error) {
    console.error('[admin/guests] DELETE failed:', error);
    return jsonResponse({ error: 'Tamu gagal dihapus.' }, 500);
  }
};
