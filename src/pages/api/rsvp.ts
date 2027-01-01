import type { APIRoute } from 'astro';
import { and, desc, eq, gt } from 'drizzle-orm';
import { getDb } from '../../db/client';
import { rsvpMessages, type RsvpMessage } from '../../db/schema';
import { sanitizeGuestName, sanitizeWishMessage } from '../../lib/format';
import { asInt, cleanString, jsonResponse, readJsonBody } from '../../lib/http';

type RsvpPayload = {
  guest_name?: string;
  attendance?: string;
  guest_count?: number | string;
  message?: string;
  website?: string;
};

const ALLOWED_ATTENDANCE = new Set(['hadir', 'tidak_hadir', 'ragu']);
const MAX_BODY_BYTES = 8 * 1024;
const DUPLICATE_WINDOW_MS = 15 * 1000;

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return jsonResponse({ error: 'Format permintaan tidak valid.' }, 415);
  }

  const body = await readJsonBody<RsvpPayload>(request, MAX_BODY_BYTES);

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse({ error: 'Format permintaan tidak valid.' }, 400);
  }

  const guestName = sanitizeGuestName(typeof body.guest_name === 'string' ? body.guest_name : null);
  const attendance = typeof body.attendance === 'string' ? body.attendance : '';
  const message = sanitizeWishMessage(body.message);
  const honeypot = cleanString(body.website, 200);

  if (!ALLOWED_ATTENDANCE.has(attendance)) {
    return jsonResponse({ error: 'Konfirmasi kehadiran tidak valid.' }, 400);
  }

  if (guestName.length < 2) {
    return jsonResponse({ error: 'Nama tamu minimal 2 karakter.' }, 400);
  }

  const attendanceValue = attendance as 'hadir' | 'tidak_hadir' | 'ragu';
  let guestCount = asInt(body.guest_count, 1);
  if (attendanceValue === 'hadir') {
    guestCount = Math.min(10, Math.max(1, guestCount));
  } else {
    guestCount = 0;
  }

  const createdAt = new Date().toISOString();

  // Silent honeypot: bots receive a success response, but nothing is stored.
  if (honeypot.length > 0) {
    const decoy: RsvpMessage = {
      id: -1,
      guestName,
      attendance: attendanceValue,
      guestCount,
      message,
      createdAt,
    };
    return jsonResponse({ ok: true, wish: decoy }, 201);
  }

  try {
    const db = getDb(env);
    const duplicateWindowStart = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
    const [recentDuplicate] = await db
      .select()
      .from(rsvpMessages)
      .where(
        and(
          eq(rsvpMessages.guestName, guestName),
          eq(rsvpMessages.attendance, attendanceValue),
          eq(rsvpMessages.guestCount, guestCount),
          eq(rsvpMessages.message, message),
          gt(rsvpMessages.createdAt, duplicateWindowStart),
        ),
      )
      .orderBy(desc(rsvpMessages.id))
      .limit(1);

    if (recentDuplicate) {
      return jsonResponse({ ok: true, wish: recentDuplicate }, 200);
    }

    const [wish] = await db
      .insert(rsvpMessages)
      .values({
        guestName,
        attendance: attendanceValue,
        guestCount,
        message,
        createdAt,
      })
      .returning();

    if (!wish) throw new Error('The insert did not return a row.');

    return jsonResponse({ ok: true, wish }, 201);
  } catch (error) {
    console.error('[rsvp] Failed to store the wish:', error);
    return jsonResponse(
      { error: 'Ucapan belum dapat disimpan saat ini. Silakan coba beberapa saat lagi.' },
      503,
    );
  }
};
