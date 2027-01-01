import { useState } from 'react';
import { Image as ImageIcon, Save, Trash2 } from 'lucide-react';
import type { GalleryPhoto } from '../../db/schema';
import { apiFetch, errorMessage } from '../../lib/api-client';
import { optimizedImageUrl } from '../../lib/imagekit';
import ImageUploader, { type UploadedImage } from './ImageUploader';
import { discardImageKitFile } from './imagekit-client';
import {
  adminCard,
  adminInput,
  adminLabel,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
} from './styles';

type Props = {
  initialPhotos: GalleryPhoto[];
  imageKitReady: boolean;
};

type PhotoResponse = { ok: boolean; photo: GalleryPhoto };
type PhotoListResponse = { ok: boolean; photos: GalleryPhoto[] };

type Category = 'cover' | 'portrait' | 'landscape';

const CATEGORY_LABELS: Record<Category, string> = {
  cover: 'Cover (contoh 16:10)',
  portrait: 'Portrait (contoh 3:4)',
  landscape: 'Landscape (contoh 3:2)',
};

export default function GalleryManager({ initialPhotos, imageKitReady }: Props) {
  const [photos, setPhotos] = useState<GalleryPhoto[]>(initialPhotos);
  const [caption, setCaption] = useState('');
  const [category, setCategory] = useState<Category>('portrait');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const updatePhoto = <K extends keyof GalleryPhoto>(
    id: number,
    key: K,
    value: GalleryPhoto[K],
  ) => {
    setPhotos((current) =>
      current.map((photo) => (photo.id === id ? { ...photo, [key]: value } : photo)),
    );
    setSuccess('');
  };

  const handleUploaded = async (image: UploadedImage) => {
    setError('');
    setSuccess('');

    try {
      const response = await apiFetch<PhotoResponse>('/api/admin/gallery', {
        method: 'POST',
        body: JSON.stringify({
          caption,
          category,
          photo_url: image.url,
          imagekit_file_id: image.fileId,
        }),
      });

      setPhotos((current) => [...current, response.photo]);
      setSuccess('Foto baru berhasil ditambahkan ke galeri.');
    } catch (uploadError) {
      // The upload reached ImageKit but the gallery row was not created, so the
      // freshly uploaded file is removed again to avoid an orphaned asset.
      void discardImageKitFile(image.fileId);
      throw uploadError;
    }
  };

  const savePhoto = async (photo: GalleryPhoto) => {
    setBusy(`save-${photo.id}`);
    setError('');
    setSuccess('');

    try {
      const response = await apiFetch<PhotoResponse>('/api/admin/gallery', {
        method: 'PUT',
        body: JSON.stringify({
          id: photo.id,
          caption: photo.caption,
          category: photo.category,
        }),
      });

      setPhotos((current) =>
        current.map((item) => (item.id === response.photo.id ? response.photo : item)),
      );
      setSuccess('Detail foto berhasil disimpan.');
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setBusy('');
    }
  };

  const removePhoto = async (photo: GalleryPhoto) => {
    if (
      !window.confirm(
        'Hapus foto ini? File juga akan dihapus dari ImageKit dan tindakan ini tidak dapat dibatalkan.',
      )
    ) {
      return;
    }

    setBusy(`delete-${photo.id}`);
    setError('');
    setSuccess('');

    try {
      await apiFetch<{ ok: boolean }>(`/api/admin/gallery?id=${photo.id}`, {
        method: 'DELETE',
      });
      setPhotos((current) => current.filter((item) => item.id !== photo.id));
      setSuccess('Foto dan file ImageKit berhasil dihapus.');
    } catch (deleteError) {
      setError(errorMessage(deleteError));
    } finally {
      setBusy('');
    }
  };

  const movePhoto = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= photos.length) return;

    const reordered = [...photos];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setPhotos(reordered);
    setBusy('reorder');
    setError('');
    setSuccess('');

    try {
      const response = await apiFetch<PhotoListResponse>('/api/admin/gallery', {
        method: 'PUT',
        body: JSON.stringify({
          action: 'reorder',
          ids: reordered.map((photo) => photo.id),
        }),
      });
      setPhotos(response.photos);
      setSuccess('Urutan galeri berhasil diperbarui.');
    } catch (reorderError) {
      setPhotos(photos);
      setError(errorMessage(reorderError));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-['Cormorant_Garamond',Georgia,serif] text-2xl text-[#1b263b]">
          Galeri Prewedding
        </h2>
        <p className="mt-1 text-xs text-[#1b263b]/60">
          Unggah satu atau beberapa foto sekaligus. Tata letak galeri menyesuaikan ukuran asli
          setiap foto, dan barisnya dicatat di Turso.
        </p>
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
        <h3 className="flex items-center gap-2 font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
          <ImageIcon size={18} className="text-[#4a77a8]" aria-hidden="true" />
          Unggah Foto Baru
        </h3>

        {imageKitReady ? (
          <>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <label className={adminLabel} htmlFor="gallery-caption">Caption untuk foto baru</label>
                <input
                  id="gallery-caption"
                  className={adminInput}
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  placeholder="Contoh: Prewedding di Prambanan"
                  maxLength={160}
                />
              </div>
              <div>
                <label className={adminLabel} htmlFor="gallery-category">Kategori tampilan</label>
                <select
                  id="gallery-category"
                  className={adminInput}
                  value={category}
                  onChange={(event) => setCategory(event.target.value as Category)}
                >
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4">
              <ImageUploader
                label="Pilih foto galeri"
                folder="/wedding-invitation/gallery"
                multiple
                onUploaded={handleUploaded}
                helpText="Bisa pilih beberapa file sekaligus. Kategori hanya menjadi rasio awal; susunan akhir mengikuti ukuran asli foto."
              />
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            ImageKit belum dikonfigurasi. Lengkapi IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, dan
            IMAGEKIT_URL_ENDPOINT untuk mengaktifkan unggah foto.
          </p>
        )}
      </section>

      {photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#c5a059]/50 bg-white/60 p-8 text-center">
          <p className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
            Galeri masih kosong
          </p>
          <p className="mt-1 text-sm text-[#1b263b]/60">
            Foto yang Anda unggah akan muncul di sini dan pada halaman undangan.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {photos.map((photo, index) => (
            <li key={photo.id} className={`${adminCard} flex flex-col`}>
              <div className="overflow-hidden rounded-xl border border-[#c5a059]/30 bg-[#f9f6f0]">
                <img
                  src={optimizedImageUrl(photo.photoUrl, 'w-600,f-auto,q-80')}
                  alt={photo.caption || 'Foto galeri'}
                  width={photo.category === 'landscape' ? 1200 : 900}
                  height={photo.category === 'landscape' ? 800 : 1200}
                  className="h-44 w-full object-cover"
                  loading="lazy"
                />
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[0.65rem] font-semibold uppercase tracking-wide text-[#4a77a8]">
                  Urutan {index + 1}
                </span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={() => void movePhoto(index, -1)}
                    disabled={index === 0 || busy === 'reorder'}
                    aria-label={`Naikkan foto ${photo.caption || index + 1}`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={() => void movePhoto(index, 1)}
                    disabled={index === photos.length - 1 || busy === 'reorder'}
                    aria-label={`Turunkan foto ${photo.caption || index + 1}`}
                  >
                    ↓
                  </button>
                </div>
              </div>

              <label className={`${adminLabel} mt-3`} htmlFor={`gallery-caption-${photo.id}`}>
                Caption
              </label>
              <input
                id={`gallery-caption-${photo.id}`}
                className={adminInput}
                value={photo.caption}
                onChange={(event) => updatePhoto(photo.id, 'caption', event.target.value)}
                maxLength={160}
              />

              <label className={`${adminLabel} mt-3`} htmlFor={`gallery-category-${photo.id}`}>
                Kategori
              </label>
              <select
                id={`gallery-category-${photo.id}`}
                className={adminInput}
                value={photo.category}
                onChange={(event) =>
                  updatePhoto(photo.id, 'category', event.target.value as GalleryPhoto['category'])
                }
              >
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={buttonPrimary}
                  onClick={() => void savePhoto(photo)}
                  disabled={busy === `save-${photo.id}`}
                >
                  <Save size={15} aria-hidden="true" />
                  {busy === `save-${photo.id}` ? 'Menyimpan...' : 'Simpan'}
                </button>
                <button
                  type="button"
                  className={buttonDanger}
                  onClick={() => void removePhoto(photo)}
                  disabled={busy === `delete-${photo.id}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  {busy === `delete-${photo.id}` ? 'Menghapus...' : 'Hapus'}
                </button>
              </div>

              <p className="mt-2 truncate text-[0.62rem] text-[#1b263b]/45" title={photo.imagekitFileId ?? ''}>
                {photo.imagekitFileId ? `ImageKit: ${photo.imagekitFileId}` : 'File lokal / manual'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
