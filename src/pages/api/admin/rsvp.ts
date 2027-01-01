import type { APIRoute } from 'astro';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '../../../db/client';
import { rsvpMessages } from '../../../db/schema';
import { requireAdmin } from '../../../lib/auth';
import { jsonResponse, unauthorizedResponse } from '../../../lib/http';

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  try {
    const db = getDb(env);
    const wishes = await db
      .select()
      .from(rsvpMessages)
      .orderBy(desc(rsvpMessages.createdAt), desc(rsvpMessages.id));

    const summary = wishes.reduce(
      (accumulator, wish) => {
        if (wish.attendance === 'hadir') {
          accumulator.hadir += 1;
          accumulator.guests += wish.guestCount;
        } else if (wish.attendance === 'tidak_hadir') {
          accumulator.tidakHadir += 1;
        } else {
          accumulator.ragu += 1;
        }
        return accumulator;
      },
      { hadir: 0, tidakHadir: 0, ragu: 0, guests: 0, total: wishes.length },
    );

    return jsonResponse({ wishes, summary });
  } catch (error) {
    console.error('[admin/rsvp] GET failed:', error);
    return jsonResponse({ error: 'Daftar RSVP gagal dimuat.' }, 500);
  }
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const rawId = url.searchParams.get('id') ?? '';
  const id = /^\d+$/.test(rawId) ? Number(rawId) : 0;
  if (!Number.isSafeInteger(id) || id <= 0) {
    return jsonResponse({ error: 'ID ucapan tidak valid.' }, 400);
  }

  try {
    const db = getDb(env);
    const [deleted] = await db
      .delete(rsvpMessages)
      .where(eq(rsvpMessages.id, id))
      .returning({ id: rsvpMessages.id });

    if (!deleted) return jsonResponse({ error: 'Ucapan tidak ditemukan.' }, 404);
    return jsonResponse({ ok: true, deletedId: deleted.id });
  } catch (error) {
    console.error('[admin/rsvp] DELETE failed:', error);
    return jsonResponse({ error: 'Ucapan gagal dihapus.' }, 500);
  }
};
