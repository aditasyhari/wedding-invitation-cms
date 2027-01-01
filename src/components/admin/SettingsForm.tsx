import { useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { CheckCircle2, ImageIcon, Save } from 'lucide-react';
import type { InvitationSettings } from '../../db/schema';
import { apiFetch, errorMessage } from '../../lib/api-client';
import ImageUploader, { type UploadedImage } from './ImageUploader';
import { discardImageKitFile } from './imagekit-client';
import {
  adminCard,
  adminInput,
  adminLabel,
  buttonPrimary,
  buttonSecondary,
} from './styles';

type Props = {
  initialSettings: InvitationSettings;
  imageKitReady: boolean;
  onSaved?: (settings: InvitationSettings) => void;
};

type SettingsResponse = { ok: boolean; settings: InvitationSettings };
type ImageSlot = 'hero' | 'bride' | 'groom' | 'og' | 'qris';

const SAVED_MESSAGE = 'Pengaturan berhasil disimpan.';

export default function SettingsForm({ initialSettings, imageKitReady, onSaved }: Props) {
  const [settings, setSettings] = useState<InvitationSettings>(initialSettings);
  const [savedSettings, setSavedSettings] = useState<InvitationSettings>(initialSettings);
  const persistedFileIds = useRef<Record<ImageSlot, string | null>>({
    hero: initialSettings.heroPhotoFileId,
    bride: initialSettings.bridePhotoFileId,
    groom: initialSettings.groomPhotoFileId,
    og: initialSettings.ogImageFileId,
    qris: initialSettings.qrisFileId,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  // Remounts the upload widgets on cancel so their local progress/success notices reset too.
  const [uploaderVersion, setUploaderVersion] = useState(0);

  const update = <K extends keyof InvitationSettings>(key: K, value: InvitationSettings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
    setSuccess('');
  };

  // Uploaded files that were replaced or cleared before saving are removed from
  // ImageKit immediately. Files that were already saved are cleaned up by the API.
  const dropPendingFile = (
    slot: ImageSlot,
    currentFileId: string | null,
    nextFileId: string | null,
  ) => {
    if (
      currentFileId &&
      currentFileId !== nextFileId &&
      currentFileId !== persistedFileIds.current[slot]
    ) {
      void discardImageKitFile(currentFileId);
    }
  };

  const handleHeroUploaded = (image: UploadedImage) => {
    dropPendingFile('hero', settings.heroPhotoFileId, image.fileId);
    update('heroPhotoUrl', image.url);
    update('heroPhotoFileId', image.fileId);
  };

  const handleHeroCleared = () => {
    dropPendingFile('hero', settings.heroPhotoFileId, null);
    update('heroPhotoUrl', '/assets/placeholders/couple-portrait.svg');
    update('heroPhotoFileId', null);
  };

  const handleHeroUrlChange = (value: string) => {
    dropPendingFile('hero', settings.heroPhotoFileId, null);
    update('heroPhotoUrl', value);
    update('heroPhotoFileId', null);
  };

  const handleOgUploaded = (image: UploadedImage) => {
    dropPendingFile('og', settings.ogImageFileId, image.fileId);
    update('ogImageUrl', image.url);
    update('ogImageFileId', image.fileId);
  };

  const handleOgCleared = () => {
    dropPendingFile('og', settings.ogImageFileId, null);
    update('ogImageUrl', '/assets/photos/cover-og.jpg');
    update('ogImageFileId', null);
  };

  const handleOgUrlChange = (value: string) => {
    dropPendingFile('og', settings.ogImageFileId, null);
    update('ogImageUrl', value);
    update('ogImageFileId', null);
  };

  const handleBrideUploaded = (image: UploadedImage) => {
    dropPendingFile('bride', settings.bridePhotoFileId, image.fileId);
    update('bridePhotoUrl', image.url);
    update('bridePhotoFileId', image.fileId);
  };

  const handleBrideCleared = () => {
    dropPendingFile('bride', settings.bridePhotoFileId, null);
    update('bridePhotoUrl', '/assets/placeholders/bride-portrait.svg');
    update('bridePhotoFileId', null);
  };

  const handleBrideUrlChange = (value: string) => {
    dropPendingFile('bride', settings.bridePhotoFileId, null);
    update('bridePhotoUrl', value);
    update('bridePhotoFileId', null);
  };

  const handleGroomUploaded = (image: UploadedImage) => {
    dropPendingFile('groom', settings.groomPhotoFileId, image.fileId);
    update('groomPhotoUrl', image.url);
    update('groomPhotoFileId', image.fileId);
  };

  const handleGroomCleared = () => {
    dropPendingFile('groom', settings.groomPhotoFileId, null);
    update('groomPhotoUrl', '/assets/placeholders/groom-portrait.svg');
    update('groomPhotoFileId', null);
  };

  const handleGroomUrlChange = (value: string) => {
    dropPendingFile('groom', settings.groomPhotoFileId, null);
    update('groomPhotoUrl', value);
    update('groomPhotoFileId', null);
  };

  const handleQrisUploaded = (image: UploadedImage) => {
    dropPendingFile('qris', settings.qrisFileId, image.fileId);
    update('qrisUrl', image.url);
    update('qrisFileId', image.fileId);
  };

  const handleQrisCleared = () => {
    dropPendingFile('qris', settings.qrisFileId, null);
    update('qrisUrl', null);
    update('qrisFileId', null);
  };

  const handleQrisUrlChange = (value: string) => {
    dropPendingFile('qris', settings.qrisFileId, null);
    update('qrisUrl', value || null);
    update('qrisFileId', null);
  };

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!settings.brideName.trim() || !settings.groomName.trim()) {
      setError('Nama mempelai wajib diisi.');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        bride_name: settings.brideName,
        bride_parents: settings.brideParents,
        groom_name: settings.groomName,
        groom_parents: settings.groomParents,
        akad_date: settings.akadDate,
        akad_time: settings.akadTime,
        akad_location: settings.akadLocation,
        akad_maps_url: settings.akadMapsUrl,
        resepsi_date: settings.resepsiDate,
        resepsi_time: settings.resepsiTime,
        resepsi_location: settings.resepsiLocation,
        resepsi_maps_url: settings.resepsiMapsUrl,
        resepsi2_label: settings.resepsi2Label ?? '',
        resepsi2_date: settings.resepsi2Date ?? '',
        resepsi2_time: settings.resepsi2Time ?? '',
        resepsi2_location: settings.resepsi2Location ?? '',
        resepsi2_maps_url: settings.resepsi2MapsUrl ?? '',
        hero_photo_url: settings.heroPhotoUrl,
        hero_photo_file_id: settings.heroPhotoFileId,
        bride_photo_url: settings.bridePhotoUrl,
        bride_photo_file_id: settings.bridePhotoFileId,
        groom_photo_url: settings.groomPhotoUrl,
        groom_photo_file_id: settings.groomPhotoFileId,
        og_image_url: settings.ogImageUrl,
        og_image_file_id: settings.ogImageFileId,
        bank_name: settings.bankName,
        bank_account: settings.bankAccount,
        bank_holder: settings.bankHolder,
        qris_url: settings.qrisUrl,
        qris_file_id: settings.qrisFileId,
        bgm_url: settings.bgmUrl,
        whatsapp_template: settings.whatsappTemplate,
      };

      const response = await apiFetch<SettingsResponse>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      setSettings(response.settings);
      setSavedSettings(response.settings);
      persistedFileIds.current = {
        hero: response.settings.heroPhotoFileId,
        bride: response.settings.bridePhotoFileId,
        groom: response.settings.groomPhotoFileId,
        og: response.settings.ogImageFileId,
        qris: response.settings.qrisFileId,
      };
      onSaved?.(response.settings);
      setSuccess(SAVED_MESSAGE);
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-['Cormorant_Garamond',Georgia,serif] text-2xl text-[#1b263b]">
            Pengaturan Undangan
          </h2>
          <p className="mt-1 text-xs text-[#1b263b]/60">
            Semua perubahan langsung tampil di undangan setelah disimpan.
          </p>
        </div>
        <button type="submit" className={buttonPrimary} disabled={saving}>
          <Save size={16} aria-hidden="true" />
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>

      {(error || success) && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-4 py-3 text-sm ${
            error
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {error || success}
        </div>
      )}

      <section className={adminCard}>
        <h3 className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
          Data Mempelai
        </h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className={adminLabel} htmlFor="bride-name">Nama mempelai wanita</label>
            <input
              id="bride-name"
              className={adminInput}
              value={settings.brideName}
              onChange={(event) => update('brideName', event.target.value)}
              required
              maxLength={80}
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="bride-parents">Orang tua mempelai wanita</label>
            <input
              id="bride-parents"
              className={adminInput}
              value={settings.brideParents}
              onChange={(event) => update('brideParents', event.target.value)}
              maxLength={160}
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="groom-name">Nama mempelai pria</label>
            <input
              id="groom-name"
              className={adminInput}
              value={settings.groomName}
              onChange={(event) => update('groomName', event.target.value)}
              required
              maxLength={80}
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="groom-parents">Orang tua mempelai pria</label>
            <input
              id="groom-parents"
              className={adminInput}
              value={settings.groomParents}
              onChange={(event) => update('groomParents', event.target.value)}
              maxLength={160}
            />
          </div>
        </div>
      </section>

      <section className={adminCard}>
        <h3 className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
          Akad Nikah
        </h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className={adminLabel} htmlFor="akad-date">Tanggal akad</label>
            <input
              id="akad-date"
              type="date"
              className={adminInput}
              value={settings.akadDate}
              onChange={(event) => update('akadDate', event.target.value)}
              required
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="akad-time">Waktu akad</label>
            <input
              id="akad-time"
              className={adminInput}
              value={settings.akadTime}
              onChange={(event) => update('akadTime', event.target.value)}
              placeholder="08.00 - 10.00 WIB"
              maxLength={60}
            />
          </div>
          <div className="md:col-span-2">
            <label className={adminLabel} htmlFor="akad-location">Lokasi akad</label>
            <input
              id="akad-location"
              className={adminInput}
              value={settings.akadLocation}
              onChange={(event) => update('akadLocation', event.target.value)}
              maxLength={240}
            />
          </div>
          <div className="md:col-span-2">
            <label className={adminLabel} htmlFor="akad-maps">Tautan Google Maps akad</label>
            <input
              id="akad-maps"
              type="url"
              className={adminInput}
              value={settings.akadMapsUrl}
              onChange={(event) => update('akadMapsUrl', event.target.value)}
              placeholder="https://maps.google.com/?q=..."
              maxLength={600}
            />
          </div>
        </div>
      </section>

      <section className={adminCard}>
        <h3 className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
          Resepsi
        </h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className={adminLabel} htmlFor="resepsi-date">Tanggal resepsi</label>
            <input
              id="resepsi-date"
              type="date"
              className={adminInput}
              value={settings.resepsiDate}
              onChange={(event) => update('resepsiDate', event.target.value)}
              required
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="resepsi-time">Waktu resepsi</label>
            <input
              id="resepsi-time"
              className={adminInput}
              value={settings.resepsiTime}
              onChange={(event) => update('resepsiTime', event.target.value)}
              placeholder="11.00 - 15.00 WIB"
              maxLength={60}
            />
          </div>
          <div className="md:col-span-2">
            <label className={adminLabel} htmlFor="resepsi-location">Lokasi resepsi</label>
            <input
              id="resepsi-location"
              className={adminInput}
              value={settings.resepsiLocation}
              onChange={(event) => update('resepsiLocation', event.target.value)}
              maxLength={240}
            />
          </div>
          <div className="md:col-span-2">
            <label className={adminLabel} htmlFor="resepsi-maps">Tautan Google Maps resepsi</label>
            <input
              id="resepsi-maps"
              type="url"
              className={adminInput}
              value={settings.resepsiMapsUrl}
              onChange={(event) => update('resepsiMapsUrl', event.target.value)}
              placeholder="https://maps.google.com/?q=..."
              maxLength={600}
            />
          </div>
        </div>
      </section>

      <section className={adminCard}>
        <h3 className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
          Ngunduh Mantu (opsional)
        </h3>
        <p className="mt-1 text-xs text-[#1b263b]/60">
          Isi bagian ini jika ada acara ngunduh mantu di hari atau tempat lain. Kosongkan tanggal
          untuk menyembunyikan kartu ngunduh mantu dari undangan.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className={adminLabel} htmlFor="resepsi2-label">Nama acara</label>
            <input
              id="resepsi2-label"
              className={adminInput}
              value={settings.resepsi2Label ?? ''}
              onChange={(event) => update('resepsi2Label', event.target.value || null)}
              placeholder="Ngunduh Mantu"
              maxLength={80}
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="resepsi2-date">Tanggal ngunduh mantu</label>
            <input
              id="resepsi2-date"
              type="date"
              className={adminInput}
              value={settings.resepsi2Date ?? ''}
              onChange={(event) => update('resepsi2Date', event.target.value || null)}
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="resepsi2-time">Waktu ngunduh mantu</label>
            <input
              id="resepsi2-time"
              className={adminInput}
              value={settings.resepsi2Time ?? ''}
              onChange={(event) => update('resepsi2Time', event.target.value || null)}
              placeholder="Jam Bebas atau 11.00 - 15.00 WIB"
              maxLength={60}
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="resepsi2-location">Lokasi ngunduh mantu</label>
            <input
              id="resepsi2-location"
              className={adminInput}
              value={settings.resepsi2Location ?? ''}
              onChange={(event) => update('resepsi2Location', event.target.value || null)}
              maxLength={240}
            />
          </div>
          <div className="md:col-span-2">
            <label className={adminLabel} htmlFor="resepsi2-maps">Tautan Google Maps ngunduh mantu</label>
            <input
              id="resepsi2-maps"
              type="url"
              className={adminInput}
              value={settings.resepsi2MapsUrl ?? ''}
              onChange={(event) => update('resepsi2MapsUrl', event.target.value || null)}
              placeholder="Kosongkan untuk dibuatkan tautan pencarian dari lokasi"
              maxLength={600}
            />
          </div>
        </div>
      </section>

      <section className={adminCard}>
        <div className="flex items-center gap-2">
          <ImageIcon size={18} className="text-[#4a77a8]" aria-hidden="true" />
          <h3 className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
            Foto Hero &amp; Gambar OG
          </h3>
        </div>
        <p className="mt-1 text-xs text-[#1b263b]/60">
          Foto hero tampil di bagian pembuka. Gambar OG dipakai saat tautan dibagikan di media sosial
          (rasio ideal 1200 x 630 piksel).
        </p>

        {!imageKitReady && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            ImageKit belum dikonfigurasi. Anda masih dapat mengisi URL foto secara manual di bawah.
          </div>
        )}

        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div>
            {imageKitReady && (
              <ImageUploader
                key={`hero-${uploaderVersion}`}
                label="Upload foto hero"
                folder="/wedding-invitation/hero"
                value={settings.heroPhotoUrl}
                onUploaded={handleHeroUploaded}
                onCleared={handleHeroCleared}
              />
            )}
            <label className={adminLabel} htmlFor="hero-url">URL foto hero</label>
            <input
              id="hero-url"
              className={adminInput}
              value={settings.heroPhotoUrl}
              onChange={(event) => handleHeroUrlChange(event.target.value)}
              maxLength={1000}
            />
            <label className={`${adminLabel} mt-3`} htmlFor="hero-file-id">ImageKit file ID (foto hero)</label>
            <input
              id="hero-file-id"
              className={adminInput}
              value={settings.heroPhotoFileId ?? ''}
              onChange={(event) => update('heroPhotoFileId', event.target.value || null)}
              maxLength={200}
            />
          </div>

          <div>
            {imageKitReady && (
              <ImageUploader
                key={`og-${uploaderVersion}`}
                label="Upload gambar OG"
                folder="/wedding-invitation/og"
                value={settings.ogImageUrl}
                onUploaded={handleOgUploaded}
                onCleared={handleOgCleared}
              />
            )}
            <label className={adminLabel} htmlFor="og-url">URL gambar OG</label>
            <input
              id="og-url"
              className={adminInput}
              value={settings.ogImageUrl}
              onChange={(event) => handleOgUrlChange(event.target.value)}
              maxLength={1000}
            />
          </div>
        </div>
      </section>

      <section className={adminCard}>
        <div className="flex items-center gap-2">
          <ImageIcon size={18} className="text-[#4a77a8]" aria-hidden="true" />
          <h3 className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
            Foto Mempelai
          </h3>
        </div>
        <p className="mt-1 text-xs text-[#1b263b]/60">
          Foto ini tampil di arch mempelai wanita dan pria dengan rasio 4:4,9. Gunakan foto setengah
          badan atau 3/4 dengan wajah sejajar agar kedua mempelai terlihat serasi. Jika dikosongkan,
          undangan memakai foto hero.
        </p>

        {!imageKitReady && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            ImageKit belum dikonfigurasi. Anda masih dapat mengisi URL foto secara manual di bawah.
          </div>
        )}

        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div>
            {imageKitReady && (
              <ImageUploader
                key={`bride-${uploaderVersion}`}
                label="Upload foto mempelai wanita"
                folder="/wedding-invitation/mempelai"
                value={settings.bridePhotoUrl}
                onUploaded={handleBrideUploaded}
                onCleared={handleBrideCleared}
              />
            )}
            <label className={adminLabel} htmlFor="bride-photo-url">URL foto mempelai wanita</label>
            <input
              id="bride-photo-url"
              className={adminInput}
              value={settings.bridePhotoUrl ?? ''}
              onChange={(event) => handleBrideUrlChange(event.target.value)}
              maxLength={1000}
            />
          </div>

          <div>
            {imageKitReady && (
              <ImageUploader
                key={`groom-${uploaderVersion}`}
                label="Upload foto mempelai pria"
                folder="/wedding-invitation/mempelai"
                value={settings.groomPhotoUrl}
                onUploaded={handleGroomUploaded}
                onCleared={handleGroomCleared}
              />
            )}
            <label className={adminLabel} htmlFor="groom-photo-url">URL foto mempelai pria</label>
            <input
              id="groom-photo-url"
              className={adminInput}
              value={settings.groomPhotoUrl ?? ''}
              onChange={(event) => handleGroomUrlChange(event.target.value)}
              maxLength={1000}
            />
          </div>
        </div>
      </section>

      <section className={adminCard}>
        <h3 className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
          Amplop Digital
        </h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className={adminLabel} htmlFor="bank-name">Nama bank</label>
            <input
              id="bank-name"
              className={adminInput}
              value={settings.bankName}
              onChange={(event) => update('bankName', event.target.value)}
              maxLength={60}
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="bank-holder">Nama pemilik rekening</label>
            <input
              id="bank-holder"
              className={adminInput}
              value={settings.bankHolder}
              onChange={(event) => update('bankHolder', event.target.value)}
              maxLength={120}
            />
          </div>
          <div className="md:col-span-2">
            <label className={adminLabel} htmlFor="bank-account">Nomor rekening</label>
            <input
              id="bank-account"
              className={adminInput}
              value={settings.bankAccount}
              onChange={(event) => update('bankAccount', event.target.value)}
              maxLength={40}
            />
          </div>
          <div className="md:col-span-2">
            {imageKitReady && (
              <ImageUploader
                key={`qris-${uploaderVersion}`}
                label="Upload gambar QRIS"
                folder="/wedding-invitation/qris"
                value={settings.qrisUrl}
                onUploaded={handleQrisUploaded}
                onCleared={handleQrisCleared}
                helpText="unggah gambar QRIS asli dari bank atau dompet digital. Maksimal 10 MB."
              />
            )}
            <label className={`${adminLabel} ${imageKitReady ? 'mt-3' : ''}`} htmlFor="qris-url">
              URL gambar QRIS (opsional)
            </label>
            <input
              id="qris-url"
              className={adminInput}
              value={settings.qrisUrl ?? ''}
              onChange={(event) => handleQrisUrlChange(event.target.value)}
              maxLength={1000}
            />
          </div>
        </div>
      </section>

      <section className={adminCard}>
        <h3 className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
          Musik &amp; Template WhatsApp
        </h3>
        <div className="mt-4">
          <label className={adminLabel} htmlFor="bgm-url">URL musik latar</label>
          <input
            id="bgm-url"
            className={adminInput}
            value={settings.bgmUrl}
            onChange={(event) => update('bgmUrl', event.target.value)}
            maxLength={1000}
          />
        </div>
        <div className="mt-4">
          <label className={adminLabel} htmlFor="wa-template">Template pesan WhatsApp</label>
          <textarea
            id="wa-template"
            rows={8}
            className={`${adminInput} font-mono text-xs leading-relaxed`}
            value={settings.whatsappTemplate}
            onChange={(event) => update('whatsappTemplate', event.target.value)}
            maxLength={3000}
          />
          <p className="mt-2 text-[0.7rem] leading-relaxed text-[#1b263b]/55">
            Placeholder yang tersedia: <code>{'{nama}'}</code>, <code>{'{mempelai}'}</code>,{' '}
            <code>{'{tanggal}'}</code>, <code>{'{lokasi}'}</code>, dan <code>{'{link}'}</code>.
            Placeholder <code>{'{link}'}</code> wajib ada.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={buttonPrimary} disabled={saving}>
          <Save size={16} aria-hidden="true" />
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
        <button
          type="button"
          className={buttonSecondary}
          onClick={() => {
            dropPendingFile('hero', settings.heroPhotoFileId, null);
            dropPendingFile('bride', settings.bridePhotoFileId, null);
            dropPendingFile('groom', settings.groomPhotoFileId, null);
            dropPendingFile('og', settings.ogImageFileId, null);
            dropPendingFile('qris', settings.qrisFileId, null);
            setSettings(savedSettings);
            setUploaderVersion((version) => version + 1);
            setError('');
            setSuccess('Perubahan lokal dibatalkan.');
          }}
          disabled={saving}
        >
          Batalkan perubahan
        </button>
        {success === SAVED_MESSAGE && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 size={15} aria-hidden="true" />
            Tersimpan
          </span>
        )}
      </div>
    </form>
  );
}
