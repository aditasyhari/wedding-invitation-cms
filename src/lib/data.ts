import { asc, desc } from 'drizzle-orm';
import { getDb } from '../db/client';
import {
  galleries,
  invitationSettings,
  invitedGuests,
  loveStory,
  rsvpMessages,
  type GalleryPhoto,
  type InvitationSettings,
  type InvitedGuest,
  type LoveStoryChapter,
  type RsvpMessage,
} from '../db/schema';
import {
  ensureSeeded,
  fallbackGalleries,
  fallbackLoveStory,
  fallbackSettings,
  fallbackWishes,
} from '../db/seed';
import type { RuntimeEnvSource } from './env';

export type InvitationData = {
  settings: InvitationSettings;
  chapters: LoveStoryChapter[];
  photos: GalleryPhoto[];
  wishes: RsvpMessage[];
  dbReady: boolean;
  error: string | null;
};

export type AdminData = {
  settings: InvitationSettings;
  chapters: LoveStoryChapter[];
  photos: GalleryPhoto[];
  guests: InvitedGuest[];
  wishes: RsvpMessage[];
  dbReady: boolean;
  error: string | null;
};

function logDatabaseError(scope: string, error: unknown): void {
  console.error(`[${scope}] Database request failed:`, error);
}

export async function loadInvitationData(envSource?: RuntimeEnvSource): Promise<InvitationData> {
  try {
    const db = getDb(envSource);
    await ensureSeeded(db);

    const [settingsRow] = await db
      .select()
      .from(invitationSettings)
      .orderBy(asc(invitationSettings.id))
      .limit(1);

    if (!settingsRow) throw new Error('invitation_settings is empty after seeding.');

    const [chapters, photos, wishes] = await Promise.all([
      db.select().from(loveStory).orderBy(asc(loveStory.sortOrder), asc(loveStory.id)),
      db.select().from(galleries).orderBy(asc(galleries.sortOrder), asc(galleries.id)),
      db
        .select()
        .from(rsvpMessages)
        .orderBy(desc(rsvpMessages.createdAt), desc(rsvpMessages.id))
        .limit(120),
    ]);

    return {
      settings: settingsRow,
      chapters,
      photos,
      wishes,
      dbReady: true,
      error: null,
    };
  } catch (error) {
    logDatabaseError('invitation', error);
    return {
      settings: fallbackSettings(),
      chapters: fallbackLoveStory(),
      photos: fallbackGalleries(),
      wishes: fallbackWishes(),
      dbReady: false,
      error: 'Data undangan belum dapat dimuat dari database.',
    };
  }
}

export async function loadAdminData(envSource?: RuntimeEnvSource): Promise<AdminData> {
  try {
    const db = getDb(envSource);
    await ensureSeeded(db);

    const [settingsRows, chapters, photos, guests, wishes] = await Promise.all([
      db.select().from(invitationSettings).orderBy(asc(invitationSettings.id)).limit(1),
      db.select().from(loveStory).orderBy(asc(loveStory.sortOrder), asc(loveStory.id)),
      db.select().from(galleries).orderBy(asc(galleries.sortOrder), asc(galleries.id)),
      db.select().from(invitedGuests).orderBy(desc(invitedGuests.createdAt), desc(invitedGuests.id)),
      db
        .select()
        .from(rsvpMessages)
        .orderBy(desc(rsvpMessages.createdAt), desc(rsvpMessages.id))
        .limit(1000),
    ]);

    const settings = settingsRows[0];
    if (!settings) throw new Error('invitation_settings is empty after seeding.');

    return {
      settings,
      chapters,
      photos,
      guests,
      wishes,
      dbReady: true,
      error: null,
    };
  } catch (error) {
    logDatabaseError('admin', error);
    return {
      settings: fallbackSettings(),
      chapters: fallbackLoveStory(),
      photos: fallbackGalleries(),
      guests: [],
      wishes: fallbackWishes(),
      dbReady: false,
      error: 'Database belum terhubung. Periksa TURSO_DATABASE_URL dan TURSO_AUTH_TOKEN.',
    };
  }
}
