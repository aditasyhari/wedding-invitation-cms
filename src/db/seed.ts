import { getDb, type Database } from './client';
import {
  galleries,
  invitationSettings,
  loveStory,
  type GalleryPhoto,
  type InvitationSettings,
  type LoveStoryChapter,
  type RsvpMessage,
} from './schema';

const SEEDED_AT = '2026-12-01T00:00:00.000Z';

export const DEFAULT_WHATSAPP_TEMPLATE = [
  'Halo {nama},',
  '',
  'Dengan penuh kebahagiaan kami mengundang Anda untuk hadir di pernikahan {mempelai}.',
  '',
  'Hari, tanggal: {tanggal}',
  'Lokasi: {lokasi}',
  '',
  'Undangan digital Anda dapat dibuka melalui tautan berikut:',
  '{link}',
  '',
  'Kehadiran dan doa restu Anda adalah kebahagiaan bagi kami. Terima kasih.',
].join('\n');

const WIYAYU_TIMUR = 'Dsn Wiyayu Timur RT 01/RW 02, Bedewang, Songgon, Banyuwangi';
const WIYAYU_MAPS = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${WIYAYU_TIMUR}, Jawa Timur`)}`;
const KARANGANYAR = 'Dsn Karanganyar RT 05/RW 01, Banyuwangi, Jawa Timur';
const KARANGANYAR_MAPS = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(KARANGANYAR)}`;

export const DEFAULT_SETTINGS: InvitationSettings = {
  id: 1,
  brideName: 'Lailatus Salomi Cahyaningrum',
  brideParents: 'Bapak Sahnawi dan Ibu Solekhah',
  groomName: 'Ade Restu Setiawan',
  groomParents: 'Bapak Mustakim dan Ibu Kasiyaton',
  akadDate: '2027-01-29',
  akadTime: '08.30 - 10.00 WIB',
  akadLocation: WIYAYU_TIMUR,
  akadMapsUrl: WIYAYU_MAPS,
  resepsiDate: '2027-01-29',
  resepsiTime: '11.00 - Selesai WIB',
  resepsiLocation: WIYAYU_TIMUR,
  resepsiMapsUrl: WIYAYU_MAPS,
  resepsi2Label: 'Ngunduh Mantu',
  resepsi2Date: '2027-01-31',
  resepsi2Time: 'Jam Bebas',
  resepsi2Location: KARANGANYAR,
  resepsi2MapsUrl: KARANGANYAR_MAPS,
  heroPhotoUrl: '/assets/photos/cover-couple.jpg',
  heroPhotoFileId: null,
  bridePhotoUrl: '/assets/photos/mempelai-bride.jpg',
  bridePhotoFileId: null,
  groomPhotoUrl: '/assets/photos/mempelai-groom.jpg',
  groomPhotoFileId: null,
  ogImageUrl: '/assets/photos/cover-og.jpg',
  ogImageFileId: null,
  bankName: 'BCA',
  bankAccount: '2630881580',
  bankHolder: 'Ade Restu Setiawan',
  qrisUrl: null,
  qrisFileId: null,
  bgmUrl: '/assets/audio/bgm-terbuang-dalam-waktu.mp3',
  whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
  updatedAt: SEEDED_AT,
};

export const DEFAULT_LOVE_STORY: LoveStoryChapter[] = [
  {
    id: 1,
    sortOrder: 1,
    title: 'Awal Pertemuan',
    dateLabel: '',
    description:
      'Setelah 1 tahun menjalin hubungan melalui media sosial WhatsApp, kami memutuskan untuk bertemu di Gedoh Cafe pada suatu Sabtu malam. Rangkaian obrolan dan canda tawa di malam itu membuat hati terasa nyaman dan suasana menjadi lebih hangat.',
    photoUrl: '/assets/photos/love-story-01.jpg',
    imagekitFileId: null,
    createdAt: SEEDED_AT,
  },
  {
    id: 2,
    sortOrder: 2,
    title: 'Menjalin Hubungan',
    dateLabel: '',
    description:
      'Perjalanan kami dimulai dari sapaan sederhana dan membaca kehangatan. Waktu demi waktu kami belajar tentang arti cinta, tentang menerima, memahami, dan tumbuh bersama. Kami dipertemukan karena Sunnatullah merestui doa yang kami panjatkan. Saat itu kami saling menyadari bahwa satu sama lain adalah bagian takdir yang telah lama dicari.',
    photoUrl: '/assets/photos/love-story-02.jpg',
    imagekitFileId: null,
    createdAt: SEEDED_AT,
  },
  {
    id: 3,
    sortOrder: 3,
    title: 'Lamaran',
    dateLabel: '',
    description:
      'Kini, kami memilih untuk melangkah bersama ke fase baru, menyatukan dua hati dalam satu tujuan dan satu doa. Kehendak-Nya mempertemukan kami pada sebuah pertemuan yang tak pernah disangka, hingga akhirnya membawa kami pada ikatan suci pernikahan ini.',
    photoUrl: '/assets/photos/love-story-03.jpg',
    imagekitFileId: null,
    createdAt: SEEDED_AT,
  },
];

export const DEFAULT_GALLERIES: GalleryPhoto[] = Array.from({ length: 17 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');

  return {
    id: index + 1,
    sortOrder: index + 1,
    caption: `Prewedding Ade dan Lailatus ${index + 1}`,
    category: 'portrait' as const,
    photoUrl: `/assets/photos/galeri-${number}.jpg`,
    imagekitFileId: null,
    createdAt: SEEDED_AT,
  };
});

/**
 * Idempotent seed. It only writes when the settings row is missing, so a CMS
 * that has been emptied on purpose is never silently repopulated.
 *
 * Guest wishes and the guest list are intentionally NOT seeded: the RSVP feed
 * and guest list must start empty so only real submissions from invited guests
 * appear on the live site.
 */
export async function ensureSeeded(db: Database = getDb()): Promise<void> {
  const existing = await db
    .select({ id: invitationSettings.id })
    .from(invitationSettings)
    .limit(1);

  if (existing.length > 0) return;

  await db.insert(invitationSettings).values(DEFAULT_SETTINGS).onConflictDoNothing();

  await db.insert(loveStory).values(DEFAULT_LOVE_STORY).onConflictDoNothing();
  await db.insert(galleries).values(DEFAULT_GALLERIES).onConflictDoNothing();
}

export function fallbackSettings(): InvitationSettings {
  return { ...DEFAULT_SETTINGS, updatedAt: new Date().toISOString() };
}

export function fallbackLoveStory(): LoveStoryChapter[] {
  return DEFAULT_LOVE_STORY.map((chapter) => ({ ...chapter }));
}

export function fallbackGalleries(): GalleryPhoto[] {
  return DEFAULT_GALLERIES.map((photo) => ({ ...photo }));
}

export function fallbackWishes(): RsvpMessage[] {
  // Never show invented wishes: when the database is unavailable the feed
  // simply renders its empty state until real wishes can be loaded.
  return [];
}
