import type { APIRoute } from 'astro';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '../../../db/client';
import { invitationSettings } from '../../../db/schema';
import { requireAdmin } from '../../../lib/auth';
import { deleteImageKitFile } from '../../../lib/imagekit';
import {
  isHttpUrl,
  isSafeAssetUrl,
  isValidDateOnly,
  jsonResponse,
  readJsonBody,
  unauthorizedResponse,
} from '../../../lib/http';

const DEFAULT_BGM_URL = '/assets/audio/bgm-terbuang-dalam-waktu.mp3';
const DEFAULT_OG_IMAGE_URL = '/assets/photos/cover-og.jpg';
const MAX_FILE_ID_LENGTH = 200;

type SettingsPayload = Record<string, unknown>;
type SettingsUpdate = Partial<typeof invitationSettings.$inferInsert>;

class SettingsValidationError extends Error {}

function fail(message: string): never {
  throw new SettingsValidationError(message);
}

function buildSettingsUpdate(body: SettingsPayload): SettingsUpdate {
  const readValue = (key: string, label: string, maxLength: number): string | undefined => {
    const raw = body[key];
    if (raw === undefined) return undefined;
    if (raw === null) return '';
    if (typeof raw !== 'string') fail(`${label} harus berupa teks.`);
    const value = raw.trim();
    if (value.length > maxLength) fail(`${label} maksimal ${maxLength} karakter.`);
    return value;
  };

  const readRequired = (key: string, label: string, maxLength: number): string => {
    const value = readValue(key, label, maxLength);
    if (!value) fail(`${label} wajib diisi.`);
    return value;
  };

  const readDate = (key: string, label: string): string => {
    const value = readRequired(key, label, 10);
    if (!isValidDateOnly(value)) fail(`${label} tidak valid. Gunakan format YYYY-MM-DD.`);
    return value;
  };

  const readAssetUrl = (key: string, label: string, maxLength: number): string | undefined => {
    const value = readValue(key, label, maxLength);
    if (value === undefined) return undefined;
    if (value.length > 0 && !isSafeAssetUrl(value)) {
      fail(`${label} harus berupa URL http(s) atau path lokal yang diawali "/".`);
    }
    return value;
  };

  const readMapsUrl = (key: string, label: string): string | undefined => {
    const value = readValue(key, label, 600);
    if (value === undefined) return undefined;
    if (value.length > 0 && !isHttpUrl(value)) {
      fail(`${label} harus berupa URL http(s) yang valid.`);
    }
    return value;
  };

  const readFileId = (key: string, label: string): string | null | undefined => {
    const raw = body[key];
    if (raw === undefined) return undefined;
    if (raw === null) return null;
    if (typeof raw !== 'string') fail(`${label} tidak valid.`);
    const value = raw.trim();
    if (value.length > MAX_FILE_ID_LENGTH) {
      fail(`${label} maksimal ${MAX_FILE_ID_LENGTH} karakter.`);
    }
    return value.length > 0 ? value : null;
  };

  const update: SettingsUpdate = { updatedAt: new Date().toISOString() };

  const assignText = (
    bodyKey: string,
    column: keyof SettingsUpdate,
    label: string,
    maxLength: number,
  ) => {
    const value = readValue(bodyKey, label, maxLength);
    if (value !== undefined) (update as Record<string, unknown>)[column] = value;
  };

  update.brideName = readRequired('bride_name', 'Nama mempelai wanita', 80);
  assignText('bride_parents', 'brideParents', 'Orang tua mempelai wanita', 160);
  update.groomName = readRequired('groom_name', 'Nama mempelai pria', 80);
  assignText('groom_parents', 'groomParents', 'Orang tua mempelai pria', 160);

  update.akadDate = readDate('akad_date', 'Tanggal akad');
  assignText('akad_time', 'akadTime', 'Waktu akad', 60);
  assignText('akad_location', 'akadLocation', 'Lokasi akad', 240);
  const akadMapsUrl = readMapsUrl('akad_maps_url', 'Tautan Google Maps akad');
  if (akadMapsUrl !== undefined) update.akadMapsUrl = akadMapsUrl;

  update.resepsiDate = readDate('resepsi_date', 'Tanggal resepsi');
  assignText('resepsi_time', 'resepsiTime', 'Waktu resepsi', 60);
  assignText('resepsi_location', 'resepsiLocation', 'Lokasi resepsi', 240);
  const resepsiMapsUrl = readMapsUrl('resepsi_maps_url', 'Tautan Google Maps resepsi');
  if (resepsiMapsUrl !== undefined) update.resepsiMapsUrl = resepsiMapsUrl;

  if (body.resepsi2_date !== undefined) {
    const rawResepsi2Date = body.resepsi2_date;
    if (rawResepsi2Date !== null && typeof rawResepsi2Date !== 'string') {
      fail('Tanggal ngunduh mantu tidak valid.');
    }
    const resepsi2Date = typeof rawResepsi2Date === 'string' ? rawResepsi2Date.trim() : '';

    if (!resepsi2Date) {
      update.resepsi2Label = null;
      update.resepsi2Date = null;
      update.resepsi2Time = null;
      update.resepsi2Location = null;
      update.resepsi2MapsUrl = null;
    } else {
      if (!isValidDateOnly(resepsi2Date)) {
        fail('Tanggal ngunduh mantu tidak valid. Gunakan format YYYY-MM-DD.');
      }

      const resepsi2Location = readValue('resepsi2_location', 'Lokasi ngunduh mantu', 240) ?? '';
      if (!resepsi2Location) {
        fail('Lokasi ngunduh mantu wajib diisi jika tanggalnya diisi.');
      }

      const resepsi2Label = readValue('resepsi2_label', 'Nama acara ngunduh mantu', 80) ?? '';
      const resepsi2Time = readValue('resepsi2_time', 'Waktu ngunduh mantu', 60) ?? '';
      const resepsi2MapsUrl =
        readValue('resepsi2_maps_url', 'Tautan Google Maps ngunduh mantu', 600) ?? '';
      if (resepsi2MapsUrl && !isHttpUrl(resepsi2MapsUrl)) {
        fail('Tautan Google Maps ngunduh mantu harus berupa URL http(s) yang valid.');
      }

      update.resepsi2Label = resepsi2Label || 'Ngunduh Mantu';
      update.resepsi2Date = resepsi2Date;
      update.resepsi2Time = resepsi2Time || 'Jam Bebas';
      update.resepsi2Location = resepsi2Location;
      update.resepsi2MapsUrl =
        resepsi2MapsUrl ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(resepsi2Location)}`;
    }
  }

  const heroPhotoUrl = readAssetUrl('hero_photo_url', 'URL foto hero', 1000);
  if (heroPhotoUrl !== undefined) {
    if (!heroPhotoUrl) fail('URL foto hero wajib diisi.');
    update.heroPhotoUrl = heroPhotoUrl;
  }

  const ogImageUrl = readAssetUrl('og_image_url', 'URL gambar OG', 1000);
  if (ogImageUrl !== undefined) {
    update.ogImageUrl = ogImageUrl || update.heroPhotoUrl || DEFAULT_OG_IMAGE_URL;
  }

  const bridePhotoUrl = readAssetUrl('bride_photo_url', 'URL foto mempelai wanita', 1000);
  if (bridePhotoUrl !== undefined) update.bridePhotoUrl = bridePhotoUrl || null;

  const groomPhotoUrl = readAssetUrl('groom_photo_url', 'URL foto mempelai pria', 1000);
  if (groomPhotoUrl !== undefined) update.groomPhotoUrl = groomPhotoUrl || null;

  assignText('bank_name', 'bankName', 'Nama bank', 60);
  assignText('bank_account', 'bankAccount', 'Nomor rekening', 40);
  assignText('bank_holder', 'bankHolder', 'Nama pemilik rekening', 120);

  const qrisUrl = readAssetUrl('qris_url', 'URL gambar QRIS', 1000);
  if (qrisUrl !== undefined) update.qrisUrl = qrisUrl || null;

  const bgmUrl = readAssetUrl('bgm_url', 'URL musik latar', 1000);
  if (bgmUrl !== undefined) update.bgmUrl = bgmUrl || DEFAULT_BGM_URL;

  const whatsappTemplate = readValue('whatsapp_template', 'Template pesan WhatsApp', 3000);
  if (whatsappTemplate !== undefined) {
    if (!whatsappTemplate.includes('{link}')) {
      fail('Template WhatsApp wajib memuat placeholder {link} agar tamu dapat membuka undangan.');
    }
    update.whatsappTemplate = whatsappTemplate;
  }

  const heroPhotoFileId = readFileId('hero_photo_file_id', 'ID file foto hero');
  if (heroPhotoFileId !== undefined) update.heroPhotoFileId = heroPhotoFileId;
  const bridePhotoFileId = readFileId('bride_photo_file_id', 'ID file foto mempelai wanita');
  if (bridePhotoFileId !== undefined) update.bridePhotoFileId = bridePhotoFileId;
  const groomPhotoFileId = readFileId('groom_photo_file_id', 'ID file foto mempelai pria');
  if (groomPhotoFileId !== undefined) update.groomPhotoFileId = groomPhotoFileId;
  const ogImageFileId = readFileId('og_image_file_id', 'ID file gambar OG');
  if (ogImageFileId !== undefined) update.ogImageFileId = ogImageFileId;
  const qrisFileId = readFileId('qris_file_id', 'ID file gambar QRIS');
  if (qrisFileId !== undefined) update.qrisFileId = qrisFileId;

  return update;
}

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  try {
    const db = getDb(env);
    const rows = await db
      .select()
      .from(invitationSettings)
      .orderBy(asc(invitationSettings.id))
      .limit(1);

    if (!rows[0]) return jsonResponse({ error: 'Pengaturan belum tersedia.' }, 404);
    return jsonResponse({ settings: rows[0] });
  } catch (error) {
    console.error('[admin/settings] GET failed:', error);
    return jsonResponse({ error: 'Pengaturan gagal dimuat.' }, 500);
  }
};

export const PUT: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env as Record<string, unknown> | undefined;
  const session = await requireAdmin(request, env);
  if (!session) return unauthorizedResponse();

  const body = await readJsonBody<SettingsPayload>(request);
  if (!body) return jsonResponse({ error: 'Format permintaan tidak valid.' }, 400);

  let update: SettingsUpdate;
  try {
    update = buildSettingsUpdate(body);
  } catch (error) {
    if (error instanceof SettingsValidationError) {
      return jsonResponse({ error: error.message }, 400);
    }
    throw error;
  }

  try {
    const db = getDb(env);
    const [current] = await db
      .select()
      .from(invitationSettings)
      .orderBy(asc(invitationSettings.id))
      .limit(1);
    if (!current) return jsonResponse({ error: 'Pengaturan belum tersedia.' }, 404);

    const [settings] = await db
      .update(invitationSettings)
      .set(update)
      .where(eq(invitationSettings.id, current.id))
      .returning();

    const replacedFileIds = [
      current.heroPhotoFileId !== settings.heroPhotoFileId ? current.heroPhotoFileId : null,
      current.bridePhotoFileId !== settings.bridePhotoFileId ? current.bridePhotoFileId : null,
      current.groomPhotoFileId !== settings.groomPhotoFileId ? current.groomPhotoFileId : null,
      current.ogImageFileId !== settings.ogImageFileId ? current.ogImageFileId : null,
      current.qrisFileId !== settings.qrisFileId ? current.qrisFileId : null,
    ];

    const activeFileIds = new Set(
      [
        settings.heroPhotoFileId,
        settings.bridePhotoFileId,
        settings.groomPhotoFileId,
        settings.ogImageFileId,
        settings.qrisFileId,
      ].filter((fileId): fileId is string => Boolean(fileId)),
    );

    await Promise.all(
      Array.from(new Set(replacedFileIds)).map(async (fileId) => {
        if (!fileId || activeFileIds.has(fileId)) return;
        try {
          const deletion = await deleteImageKitFile(fileId, env);
          if (!deletion.ok) {
            console.error(
              '[admin/settings] Gagal menghapus file ImageKit lama:',
              fileId,
              deletion.message,
            );
          }
        } catch (error) {
          console.error('[admin/settings] Gagal menghapus file ImageKit lama:', fileId, error);
        }
      }),
    );

    return jsonResponse({ ok: true, settings });
  } catch (error) {
    console.error('[admin/settings] PUT failed:', error);
    return jsonResponse({ error: 'Pengaturan gagal disimpan.' }, 500);
  }
};
