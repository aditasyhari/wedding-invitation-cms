import { useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import type { LoveStoryChapter } from '../../db/schema';
import { apiFetch, errorMessage } from '../../lib/api-client';
import ImageUploader, { type UploadedImage } from './ImageUploader';
import { discardImageKitFile } from './imagekit-client';
import {
  adminCard,
  adminInput,
  adminLabel,
  buttonDanger,
  buttonGold,
  buttonPrimary,
  buttonSecondary,
} from './styles';

type Props = {
  initialChapters: LoveStoryChapter[];
  imageKitReady: boolean;
};

type ChapterResponse = { ok: boolean; chapter: LoveStoryChapter };
type ChapterListResponse = { ok: boolean; chapters: LoveStoryChapter[] };

type NewChapter = {
  title: string;
  date_label: string;
  description: string;
  photo_url: string;
  imagekit_file_id: string | null;
};

const emptyChapter: NewChapter = {
  title: '',
  date_label: '',
  description: '',
  photo_url: '',
  imagekit_file_id: null,
};

export default function LoveStoryEditor({ initialChapters, imageKitReady }: Props) {
  const [chapters, setChapters] = useState<LoveStoryChapter[]>(initialChapters);
  const [draft, setDraft] = useState<NewChapter>(emptyChapter);
  const draftFileIdRef = useRef<string | null>(null);
  const [draftUploaderVersion, setDraftUploaderVersion] = useState(0);
  const [busy, setBusy] = useState<string>('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const persistedFileIds = useRef<Map<number, string | null>>(
    new Map(initialChapters.map((chapter) => [chapter.id, chapter.imagekitFileId])),
  );

  const updateChapter = <K extends keyof LoveStoryChapter>(
    id: number,
    key: K,
    value: LoveStoryChapter[K],
  ) => {
    setChapters((current) =>
      current.map((chapter) => (chapter.id === id ? { ...chapter, [key]: value } : chapter)),
    );
    setSuccess('');
  };

  // Pending uploads that are replaced or cleared before saving are removed from
  // ImageKit right away. Already saved files are cleaned up by the API on save.
  const dropPendingChapterFile = (chapter: LoveStoryChapter, nextFileId: string | null) => {
    if (
      chapter.imagekitFileId &&
      chapter.imagekitFileId !== nextFileId &&
      chapter.imagekitFileId !== persistedFileIds.current.get(chapter.id)
    ) {
      void discardImageKitFile(chapter.imagekitFileId);
    }
  };

  const handleDraftUploaded = (image: UploadedImage) => {
    const previousFileId = draftFileIdRef.current;
    if (previousFileId && previousFileId !== image.fileId) {
      void discardImageKitFile(previousFileId);
    }
    draftFileIdRef.current = image.fileId;
    // Functional update keeps text typed into the draft form while the upload ran.
    setDraft((current) => ({ ...current, photo_url: image.url, imagekit_file_id: image.fileId }));
  };

  const handleDraftCleared = () => {
    if (draftFileIdRef.current) void discardImageKitFile(draftFileIdRef.current);
    draftFileIdRef.current = null;
    setDraft((current) => ({ ...current, photo_url: '', imagekit_file_id: null }));
  };

  const handleDraftUrlChange = (value: string) => {
    if (draftFileIdRef.current) void discardImageKitFile(draftFileIdRef.current);
    draftFileIdRef.current = null;
    setDraft((current) => ({ ...current, photo_url: value, imagekit_file_id: null }));
  };

  const handleChapterUploaded = (chapter: LoveStoryChapter, image: UploadedImage) => {
    dropPendingChapterFile(chapter, image.fileId);
    updateChapter(chapter.id, 'photoUrl', image.url);
    updateChapter(chapter.id, 'imagekitFileId', image.fileId);
  };

  const handleChapterCleared = (chapter: LoveStoryChapter) => {
    dropPendingChapterFile(chapter, null);
    updateChapter(chapter.id, 'photoUrl', null);
    updateChapter(chapter.id, 'imagekitFileId', null);
  };

  const handleChapterUrlChange = (chapter: LoveStoryChapter, value: string) => {
    dropPendingChapterFile(chapter, null);
    updateChapter(chapter.id, 'photoUrl', value || null);
    updateChapter(chapter.id, 'imagekitFileId', null);
  };

  const saveChapter = async (chapter: LoveStoryChapter) => {
    setBusy(`save-${chapter.id}`);
    setError('');
    setSuccess('');

    try {
      const response = await apiFetch<ChapterResponse>('/api/admin/love-story', {
        method: 'PUT',
        body: JSON.stringify({
          id: chapter.id,
          title: chapter.title,
          date_label: chapter.dateLabel,
          description: chapter.description,
          photo_url: chapter.photoUrl,
          imagekit_file_id: chapter.imagekitFileId,
        }),
      });

      persistedFileIds.current.set(response.chapter.id, response.chapter.imagekitFileId);
      setChapters((current) =>
        current.map((item) => (item.id === response.chapter.id ? response.chapter : item)),
      );
      setSuccess(`Bab "${response.chapter.title}" berhasil disimpan.`);
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setBusy('');
    }
  };

  const addChapter = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!draft.title.trim()) {
      setError('Judul bab wajib diisi.');
      return;
    }

    setBusy('new');

    try {
      const response = await apiFetch<ChapterResponse>('/api/admin/love-story', {
        method: 'POST',
        body: JSON.stringify({
          title: draft.title,
          date_label: draft.date_label,
          description: draft.description,
          photo_url: draft.photo_url || null,
          imagekit_file_id: draft.imagekit_file_id,
        }),
      });

      persistedFileIds.current.set(response.chapter.id, response.chapter.imagekitFileId);
      setChapters((current) =>
        [...current, response.chapter].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
      );
      draftFileIdRef.current = null;
      setDraft(emptyChapter);
      setDraftUploaderVersion((version) => version + 1);
      setSuccess(`Bab "${response.chapter.title}" berhasil ditambahkan.`);
    } catch (addError) {
      setError(errorMessage(addError));
    } finally {
      setBusy('');
    }
  };

  const removeChapter = async (chapter: LoveStoryChapter) => {
    if (!window.confirm(`Hapus bab "${chapter.title}"? Tindakan ini tidak dapat dibatalkan.`)) {
      return;
    }

    setBusy(`delete-${chapter.id}`);
    setError('');
    setSuccess('');

    try {
      await apiFetch<{ ok: boolean }>(`/api/admin/love-story?id=${chapter.id}`, {
        method: 'DELETE',
      });
      persistedFileIds.current.delete(chapter.id);
      setChapters((current) => current.filter((item) => item.id !== chapter.id));
      setSuccess(`Bab "${chapter.title}" berhasil dihapus.`);
    } catch (deleteError) {
      setError(errorMessage(deleteError));
    } finally {
      setBusy('');
    }
  };

  const moveChapter = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= chapters.length) return;

    const reordered = [...chapters];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);

    setChapters(reordered);
    setBusy('reorder');
    setError('');
    setSuccess('');

    try {
      const response = await apiFetch<ChapterListResponse>('/api/admin/love-story', {
        method: 'PUT',
        body: JSON.stringify({
          action: 'reorder',
          ids: reordered.map((chapter) => chapter.id),
        }),
      });
      setChapters(response.chapters);
      setSuccess('Urutan bab berhasil diperbarui.');
    } catch (reorderError) {
      setChapters(chapters);
      setError(errorMessage(reorderError));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-['Cormorant_Garamond',Georgia,serif] text-2xl text-[#1b263b]">
          Love Story
        </h2>
        <p className="mt-1 text-xs text-[#1b263b]/60">
          Susun bab perjalanan kisah Anda. Urutan tampil di undangan mengikuti daftar di bawah.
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

      <form onSubmit={addChapter} className={adminCard}>
        <h3 className="flex items-center gap-2 font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
          <Plus size={17} className="text-[#4a77a8]" aria-hidden="true" />
          Tambah Bab Baru
        </h3>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className={adminLabel} htmlFor="new-story-title">Judul bab</label>
            <input
              id="new-story-title"
              className={adminInput}
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              maxLength={160}
              required
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="new-story-date">Label tanggal (opsional)</label>
            <input
              id="new-story-date"
              className={adminInput}
              value={draft.date_label}
              onChange={(event) => setDraft({ ...draft, date_label: event.target.value })}
              placeholder="Contoh: Juni 2026"
              maxLength={80}
            />
          </div>
          <div className="md:col-span-2">
            <label className={adminLabel} htmlFor="new-story-description">Cerita</label>
            <textarea
              id="new-story-description"
              rows={4}
              className={adminInput}
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              maxLength={2000}
            />
          </div>
          <div className="md:col-span-2">
            {imageKitReady ? (
              <ImageUploader
                key={`draft-${draftUploaderVersion}`}
                label="Foto bab (opsional)"
                folder="/wedding-invitation/love-story"
                value={draft.photo_url}
                onUploaded={handleDraftUploaded}
                onCleared={handleDraftCleared}
              />
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                ImageKit belum dikonfigurasi. Foto tidak dapat diunggah dari CMS.
              </p>
            )}
            <label className={`${adminLabel} mt-3`} htmlFor="new-story-photo">URL foto bab (opsional)</label>
            <input
              id="new-story-photo"
              className={adminInput}
              value={draft.photo_url}
              onChange={(event) => handleDraftUrlChange(event.target.value)}
              maxLength={1000}
            />
          </div>
        </div>

        <div className="mt-4">
          <button type="submit" className={buttonGold} disabled={busy === 'new'}>
            <Plus size={16} aria-hidden="true" />
            {busy === 'new' ? 'Menambahkan...' : 'Tambah Bab'}
          </button>
        </div>
      </form>

      {chapters.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#c5a059]/50 bg-white/60 p-8 text-center">
          <p className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
            Belum ada bab love story
          </p>
          <p className="mt-1 text-sm text-[#1b263b]/60">
            Gunakan formulir di atas untuk menambahkan bab pertama.
          </p>
        </div>
      ) : (
        <ol className="space-y-4">
          {chapters.map((chapter, index) => (
            <li key={chapter.id} className={adminCard}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-[#162032] font-['Cormorant_Garamond',Georgia,serif] text-sm text-[#c5a059]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3 className="font-['Cormorant_Garamond',Georgia,serif] text-lg text-[#1b263b]">
                    {chapter.title || 'Bab tanpa judul'}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={() => void moveChapter(index, -1)}
                    disabled={index === 0 || busy === 'reorder'}
                    aria-label={`Naikkan bab ${chapter.title}`}
                  >
                    <ArrowUp size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={() => void moveChapter(index, 1)}
                    disabled={index === chapters.length - 1 || busy === 'reorder'}
                    aria-label={`Turunkan bab ${chapter.title}`}
                  >
                    <ArrowDown size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={buttonDanger}
                    onClick={() => void removeChapter(chapter)}
                    disabled={busy === `delete-${chapter.id}`}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Hapus
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <label className={adminLabel} htmlFor={`story-title-${chapter.id}`}>Judul bab</label>
                  <input
                    id={`story-title-${chapter.id}`}
                    className={adminInput}
                    value={chapter.title}
                    onChange={(event) => updateChapter(chapter.id, 'title', event.target.value)}
                    maxLength={160}
                  />
                </div>
                <div>
                  <label className={adminLabel} htmlFor={`story-date-${chapter.id}`}>Label tanggal (opsional)</label>
                  <input
                    id={`story-date-${chapter.id}`}
                    className={adminInput}
                    value={chapter.dateLabel}
                    onChange={(event) => updateChapter(chapter.id, 'dateLabel', event.target.value)}
                    placeholder="Kosongkan jika belum ada tanggal"
                    maxLength={80}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className={adminLabel} htmlFor={`story-description-${chapter.id}`}>Cerita</label>
                  <textarea
                    id={`story-description-${chapter.id}`}
                    rows={4}
                    className={adminInput}
                    value={chapter.description}
                    onChange={(event) => updateChapter(chapter.id, 'description', event.target.value)}
                    maxLength={2000}
                  />
                </div>
                <div className="md:col-span-2">
                  {imageKitReady && (
                    <ImageUploader
                      label="Ganti foto bab"
                      folder="/wedding-invitation/love-story"
                      value={chapter.photoUrl}
                      onUploaded={(image) => handleChapterUploaded(chapter, image)}
                      onCleared={() => handleChapterCleared(chapter)}
                    />
                  )}
                  <label className={`${adminLabel} ${imageKitReady ? 'mt-3' : ''}`} htmlFor={`story-photo-${chapter.id}`}>URL foto bab</label>
                  <input
                    id={`story-photo-${chapter.id}`}
                    className={adminInput}
                    value={chapter.photoUrl ?? ''}
                    onChange={(event) => handleChapterUrlChange(chapter, event.target.value)}
                    maxLength={1000}
                  />
                </div>
              </div>

              <div className="mt-4">
                <button
                  type="button"
                  className={buttonPrimary}
                  onClick={() => void saveChapter(chapter)}
                  disabled={busy === `save-${chapter.id}`}
                >
                  <Save size={16} aria-hidden="true" />
                  {busy === `save-${chapter.id}` ? 'Menyimpan...' : 'Simpan Bab'}
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
