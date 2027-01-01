import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { ImagePlus, Loader2, UploadCloud, X } from 'lucide-react';
import { apiFetch } from '../../lib/api-client';

export type UploadedImage = {
  url: string;
  fileId: string;
  name: string;
  width?: number;
  height?: number;
};

type Props = {
  label: string;
  folder: string;
  value?: string | null;
  onUploaded: (image: UploadedImage) => void | Promise<void>;
  onCleared?: () => void;
  helpText?: string;
  multiple?: boolean;
  disabled?: boolean;
};

type ImageKitAuthResponse = {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
  folder?: string;
  maxSizeBytes?: number;
  error?: string;
};

type ImageKitUploadResponse = {
  url: string;
  fileId: string;
  name?: string;
  width?: number;
  height?: number;
  message?: string;
};

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const MAX_BYTES = 10 * 1024 * 1024;

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '-');
  return cleaned.length > 0 ? cleaned : `upload-${Date.now()}.jpg`;
}

async function requestAuth(): Promise<ImageKitAuthResponse> {
  const body = await apiFetch<ImageKitAuthResponse>('/api/admin/imagekit-auth');
  if (!body.token || !body.signature || !body.publicKey) {
    throw new Error('Respons autentikasi ImageKit tidak lengkap.');
  }
  return body;
}

function uploadToImageKit(
  file: File,
  auth: ImageKitAuthResponse,
  folder: string,
  onProgress: (percent: number) => void,
): Promise<UploadedImage> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('fileName', `${Date.now()}-${sanitizeFileName(file.name)}`);
    formData.append('publicKey', auth.publicKey);
    formData.append('token', auth.token);
    formData.append('expire', String(auth.expire));
    formData.append('signature', auth.signature);
    formData.append('folder', folder || auth.folder || '/wedding-invitation');
    formData.append('useUniqueFileName', 'true');

    const request = new XMLHttpRequest();
    request.open('POST', 'https://upload.imagekit.io/api/v1/files/upload');

    request.upload.addEventListener('progress', (event) => {
      if (!event.lengthComputable) return;
      onProgress(Math.round((event.loaded / event.total) * 100));
    });

    request.addEventListener('load', () => {
      let parsed: ImageKitUploadResponse | null = null;
      try {
        parsed = JSON.parse(request.responseText) as ImageKitUploadResponse;
      } catch {
        parsed = null;
      }

      if (request.status >= 200 && request.status < 300 && parsed?.url && parsed.fileId) {
        onProgress(100);
        resolve({
          url: parsed.url,
          fileId: parsed.fileId,
          name: parsed.name ?? file.name,
          width: parsed.width,
          height: parsed.height,
        });
        return;
      }

      reject(new Error(parsed?.message || `Upload gagal dengan status ${request.status}.`));
    });

    request.addEventListener('error', () => {
      reject(new Error('Koneksi ke ImageKit terputus. Periksa jaringan lalu coba lagi.'));
    });

    request.addEventListener('abort', () => {
      reject(new Error('Upload dibatalkan.'));
    });

    request.send(formData);
  });
}

export default function ImageUploader({
  label,
  folder,
  value,
  onUploaded,
  onCleared,
  helpText = 'JPG, PNG, WebP, atau AVIF. Maksimal 10 MB per foto.',
  multiple = false,
  disabled = false,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [dragging, setDragging] = useState(false);

  const startUpload = async (files: FileList | File[]) => {
    const selected = Array.from(files);
    if (selected.length === 0 || busy || disabled) return;

    setError('');
    setSuccess('');

    for (const file of selected) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setError(`Tipe file ${file.name} tidak didukung. Gunakan JPG, PNG, WebP, GIF, atau AVIF.`);
        return;
      }
      if (file.size > MAX_BYTES) {
        setError(`${file.name} melebihi batas 10 MB.`);
        return;
      }
    }

    setBusy(true);
    setProgress(0);
    let uploaded = 0;

    try {
      for (let index = 0; index < selected.length; index += 1) {
        const file = selected[index];
        // ImageKit upload tokens are single-use, so every file needs a fresh signature.
        const auth = await requestAuth();
        const image = await uploadToImageKit(file, auth, folder, (filePercent) => {
          const overall = Math.round(((index + filePercent / 100) / selected.length) * 100);
          setProgress(overall);
        });
        await onUploaded(image);
        uploaded += 1;
      }

      setSuccess(
        uploaded === 1 ? 'Foto berhasil diunggah ke ImageKit.' : `${uploaded} foto berhasil diunggah.`,
      );
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : 'Upload gagal.';
      setError(
        uploaded > 0
          ? `${uploaded} foto sudah tersimpan, tetapi unggahan berikutnya gagal: ${message}`
          : message,
      );
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) void startUpload(event.target.files);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length > 0) void startUpload(event.dataTransfer.files);
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#1b263b]">{label}</span>
        {value && onCleared && (
          <button
            type="button"
            onClick={onCleared}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#1b263b]/15 px-2.5 text-[0.68rem] font-semibold text-[#1b263b]/70 transition hover:border-red-300 hover:text-red-700"
          >
            <X size={13} aria-hidden="true" />
            Hapus gambar
          </button>
        )}
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy && !disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`mt-1.5 rounded-xl border-2 border-dashed p-3 transition ${
          dragging
            ? 'border-[#4a77a8] bg-[#dbe7f2]/60'
            : 'border-[#c5a059]/45 bg-white/70'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#c5a059]/35 bg-[#f9f6f0]">
            {value ? (
              <img
                src={value}
                alt="Pratinjau gambar"
                width="64"
                height="64"
                className="h-full w-full object-cover"
              />
            ) : (
              <ImagePlus size={22} className="text-[#4a77a8]" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy || disabled}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#c5a059] bg-[#c5a059] px-3 text-xs font-semibold text-[#162032] transition hover:bg-[#d3b273] disabled:opacity-60"
            >
              {busy ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <UploadCloud size={15} aria-hidden="true" />
              )}
              {busy ? `Mengunggah ${progress}%` : multiple ? 'Pilih satu atau beberapa foto' : 'Pilih foto'}
            </button>
            <p className="mt-1 text-[0.66rem] leading-snug text-[#1b263b]/55">{helpText}</p>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          multiple={multiple}
          onChange={handleChange}
          className="hidden"
          tabIndex={-1}
        />
      </div>

      {busy && (
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1b263b]/10"
          role="progressbar"
          aria-label="Progres unggah foto"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div
            className="h-full rounded-full bg-[#4a77a8] transition-[width] duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      <p aria-live="polite" role="status" className="mt-1 min-h-[18px] text-[0.7rem]">
        {error ? <span className="text-red-700">{error}</span> : <span className="text-[#4a77a8]">{success}</span>}
      </p>
    </div>
  );
}
