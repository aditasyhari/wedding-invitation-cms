import { useEffect, useMemo, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Copy, Link2, MessageCircle, Send, Trash2, UserPlus } from 'lucide-react';
import type { InvitationSettings, InvitedGuest } from '../../db/schema';
import { apiFetch, errorMessage } from '../../lib/api-client';
import {
  applyWhatsAppTemplate,
  formatIndonesianDate,
  normalizePhone,
} from '../../lib/format';
import {
  adminCard,
  adminInput,
  adminLabel,
  badgeBase,
  buttonDanger,
  buttonGold,
  buttonPrimary,
  buttonSecondary,
} from './styles';

type Props = {
  initialGuests: InvitedGuest[];
  settings: InvitationSettings;
};

type GuestsResponse = { ok: boolean; guests: InvitedGuest[]; inserted?: number };
type GuestResponse = { ok: boolean; guest: InvitedGuest };

type GuestCategory = 'Keluarga' | 'Teman' | 'VIP';

const CATEGORIES: GuestCategory[] = ['Keluarga', 'Teman', 'VIP'];

const categoryStyles: Record<GuestCategory, string> = {
  Keluarga: 'bg-[#dbe7f2] text-[#1b263b]',
  Teman: 'bg-[#f1e9da] text-[#1b263b]',
  VIP: 'bg-[#e9dcc0] text-[#1b263b]',
};

export default function GuestManager({ initialGuests, settings }: Props) {
  const [guests, setGuests] = useState<InvitedGuest[]>(initialGuests);
  const [origin, setOrigin] = useState('');
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GuestCategory>('Teman');
  const [phone, setPhone] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<'Semua' | GuestCategory>('Semua');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const coupleLabel = `${settings.brideName} & ${settings.groomName}`;
  const dateLabel = formatIndonesianDate(settings.akadDate);
  const locationLabel = settings.resepsiLocation;

  const buildGuestLink = (guestName: string) =>
    origin ? `${origin}/?to=${encodeURIComponent(guestName)}` : '';

  const buildMessage = (guestName: string) =>
    applyWhatsAppTemplate(settings.whatsappTemplate, {
      nama: guestName,
      mempelai: coupleLabel,
      tanggal: dateLabel,
      lokasi: locationLabel,
      link: buildGuestLink(guestName),
    });

  const bulkPreview = useMemo(() => {
    return bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => {
        const parts = line.split('|').map((part) => part.trim());
        const guestName = parts[0] ?? '';
        let guestCategory: GuestCategory = 'Teman';
        let guestPhone = '';

        if (parts[1]) {
          if (CATEGORIES.includes(parts[1] as GuestCategory)) {
            guestCategory = parts[1] as GuestCategory;
          } else {
            guestPhone = parts[1];
          }
        }
        if (parts[2]) guestPhone = parts[2];

        return { name: guestName, category: guestCategory, phone: guestPhone };
      })
      .filter((guest) => guest.name.length > 0);
  }, [bulkText]);

  const filteredGuests = useMemo(() => {
    const term = search.trim().toLowerCase();
    return guests.filter((guest) => {
      const matchesCategory = filterCategory === 'Semua' || guest.category === filterCategory;
      const matchesTerm =
        term.length === 0 ||
        guest.name.toLowerCase().includes(term) ||
        (guest.phone ?? '').toLowerCase().includes(term);
      return matchesCategory && matchesTerm;
    });
  }, [guests, search, filterCategory]);

  const sentCount = guests.filter((guest) => guest.isSent).length;

  const copyToClipboard = async (value: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      // Fall through to the legacy path.
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const executeCopy = (
        document as Document & { execCommand?: (commandId: string) => boolean }
      ).execCommand;
      const result = executeCopy ? executeCopy.call(document, 'copy') : false;
      textarea.remove();
      return result;
    } catch {
      return false;
    }
  };

  const addGuest = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (mode === 'single' && name.trim().length < 2) {
      setError('Nama tamu minimal 2 karakter.');
      return;
    }

    if (mode === 'bulk' && bulkPreview.length === 0) {
      setError('Isi minimal satu nama tamu pada input massal.');
      return;
    }

    setBusy('add');

    try {
      const payload =
        mode === 'bulk'
          ? { guests: bulkPreview }
          : { name: name.trim(), category, phone: phone.trim() || null };

      const response = await apiFetch<GuestsResponse>('/api/admin/guests', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setGuests((current) => [...response.guests, ...current]);
      setSuccess(
        mode === 'bulk'
          ? `${response.guests.length} tamu berhasil ditambahkan.`
          : `Tamu "${response.guests[0]?.name ?? name}" berhasil ditambahkan.`,
      );
      setName('');
      setPhone('');
      setBulkText('');
    } catch (addError) {
      setError(errorMessage(addError));
    } finally {
      setBusy('');
    }
  };

  const toggleSent = async (guest: InvitedGuest) => {
    setBusy(`sent-${guest.id}`);
    setError('');
    setSuccess('');

    const nextValue = !guest.isSent;
    setGuests((current) =>
      current.map((item) => (item.id === guest.id ? { ...item, isSent: nextValue } : item)),
    );

    try {
      const response = await apiFetch<GuestResponse>('/api/admin/guests', {
        method: 'PATCH',
        body: JSON.stringify({ id: guest.id, is_sent: nextValue }),
      });
      setGuests((current) =>
        current.map((item) => (item.id === response.guest.id ? response.guest : item)),
      );
      setSuccess(
        nextValue
          ? `"${guest.name}" ditandai sudah terkirim.`
          : `Status kirim "${guest.name}" dikembalikan ke belum terkirim.`,
      );
    } catch (patchError) {
      setGuests((current) =>
        current.map((item) => (item.id === guest.id ? { ...item, isSent: guest.isSent } : item)),
      );
      setError(errorMessage(patchError));
    } finally {
      setBusy('');
    }
  };

  const removeGuest = async (guest: InvitedGuest) => {
    if (!window.confirm(`Hapus tamu "${guest.name}" dari daftar undangan?`)) return;

    setBusy(`delete-${guest.id}`);
    setError('');
    setSuccess('');

    try {
      await apiFetch<{ ok: boolean }>(`/api/admin/guests?id=${guest.id}`, {
        method: 'DELETE',
      });
      setGuests((current) => current.filter((item) => item.id !== guest.id));
      setSuccess(`Tamu "${guest.name}" berhasil dihapus.`);
    } catch (deleteError) {
      setError(errorMessage(deleteError));
    } finally {
      setBusy('');
    }
  };

  const copyMessage = async (guest: InvitedGuest) => {
    const message = buildMessage(guest.name);
    const copied = await copyToClipboard(message);

    if (copied) {
      setCopiedId(guest.id);
      setSuccess(`Pesan dan tautan untuk "${guest.name}" disalin.`);
      setError('');
      window.setTimeout(() => setCopiedId(null), 2_500);
    } else {
      setError('Penyalinan otomatis gagal. Salin pesan dari kolom pratinjau secara manual.');
    }
  };

  const copyLink = async (guest: InvitedGuest) => {
    const link = buildGuestLink(guest.name);
    const copied = await copyToClipboard(link);

    if (copied) {
      setCopiedId(guest.id);
      setSuccess(`Tautan undangan untuk "${guest.name}" disalin.`);
      setError('');
      window.setTimeout(() => setCopiedId(null), 2_500);
    } else {
      setError('Penyalinan tautan gagal.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-['Cormorant_Garamond',Georgia,serif] text-2xl text-[#1b263b]">
            Daftar Tamu
          </h2>
          <p className="mt-1 text-xs text-[#1b263b]/60">
            {guests.length} tamu, {sentCount} sudah terkirim, {guests.length - sentCount} belum
            terkirim.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-[#1b263b]/15 bg-white p-1">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`min-h-[36px] rounded-md px-3 text-xs font-semibold transition ${
              mode === 'single' ? 'bg-[#162032] text-[#f9f6f0]' : 'text-[#1b263b]/70'
            }`}
            aria-pressed={mode === 'single'}
          >
            Satu Tamu
          </button>
          <button
            type="button"
            onClick={() => setMode('bulk')}
            className={`min-h-[36px] rounded-md px-3 text-xs font-semibold transition ${
              mode === 'bulk' ? 'bg-[#162032] text-[#f9f6f0]' : 'text-[#1b263b]/70'
            }`}
            aria-pressed={mode === 'bulk'}
          >
            Input Massal
          </button>
        </div>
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

      <form onSubmit={addGuest} className={adminCard}>
        <h3 className="flex items-center gap-2 font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
          <UserPlus size={18} className="text-[#4a77a8]" aria-hidden="true" />
          {mode === 'single' ? 'Tambah Tamu' : 'Input Massal'}
        </h3>

        {mode === 'single' ? (
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div>
              <label className={adminLabel} htmlFor="guest-name">Nama tamu</label>
              <input
                id="guest-name"
                className={adminInput}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                required
              />
            </div>
            <div>
              <label className={adminLabel} htmlFor="guest-category">Kategori</label>
              <select
                id="guest-category"
                className={adminInput}
                value={category}
                onChange={(event) => setCategory(event.target.value as GuestCategory)}
              >
                {CATEGORIES.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={adminLabel} htmlFor="guest-phone">No. WhatsApp (opsional)</label>
              <input
                id="guest-phone"
                className={adminInput}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="08123456789"
                inputMode="tel"
                maxLength={30}
              />
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <label className={adminLabel} htmlFor="guest-bulk">
              Satu tamu per baris
            </label>
            <textarea
              id="guest-bulk"
              rows={6}
              className={adminInput}
              value={bulkText}
              onChange={(event) => setBulkText(event.target.value)}
              placeholder={'Budi Santoso | Teman | 08123456789\nSiti Aminah | Keluarga\nRina Wijaya | VIP | 08129876543'}
            />
            <p className="mt-1 text-[0.68rem] text-[#1b263b]/55">
              Format: <code>Nama | Kategori | No. WhatsApp</code>. Kategori dan nomor WA opsional.
              Terdeteksi {bulkPreview.length} tamu.
            </p>
          </div>
        )}

        <div className="mt-4">
          <button type="submit" className={buttonPrimary} disabled={busy === 'add'}>
            <UserPlus size={16} aria-hidden="true" />
            {busy === 'add' ? 'Menambahkan...' : mode === 'bulk' ? 'Tambahkan Semua' : 'Tambah Tamu'}
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[180px] flex-1">
            <label className={adminLabel} htmlFor="guest-search">Cari tamu</label>
            <input
              id="guest-search"
              type="search"
              className={adminInput}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nama atau nomor WhatsApp"
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="guest-filter">Kategori</label>
            <select
              id="guest-filter"
              className={adminInput}
              value={filterCategory}
              onChange={(event) =>
                setFilterCategory(event.target.value as 'Semua' | GuestCategory)
              }
            >
              <option value="Semua">Semua</option>
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </div>
        </div>

        {guests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#c5a059]/50 bg-white/60 p-8 text-center">
            <p className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
              Belum ada tamu
            </p>
            <p className="mt-1 text-sm text-[#1b263b]/60">
              Tambahkan tamu pertama melalui formulir di atas.
            </p>
          </div>
        ) : filteredGuests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#c5a059]/50 bg-white/60 p-8 text-center">
            <p className="text-sm font-semibold text-[#1b263b]">Tidak ada tamu yang cocok</p>
            <p className="mt-1 text-xs text-[#1b263b]/60">
              Ubah kata kunci pencarian atau filter kategori.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {filteredGuests.map((guest) => {
              const waNumber = normalizePhone(guest.phone);
              const canWhatsApp = waNumber.length >= 8;
              const link = buildGuestLink(guest.name);
              const message = buildMessage(guest.name);

              return (
                <li key={guest.id} className={`${adminCard} flex flex-col`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#1b263b]">{guest.name}</p>
                      <p className="mt-0.5 text-[0.7rem] text-[#1b263b]/55">
                        {guest.phone || 'Nomor WA belum diisi'}
                      </p>
                    </div>
                    <span className={`${badgeBase} ${categoryStyles[guest.category]}`}>
                      {guest.category}
                    </span>
                  </div>

                  <p className="mt-2 break-all rounded-lg bg-[#f9f6f0] px-2.5 py-2 font-mono text-[0.65rem] leading-relaxed text-[#1b263b]/70">
                    {link || 'Menyiapkan tautan...'}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span
                      className={`${badgeBase} ${
                        guest.isSent
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-[#1b263b]/10 text-[#1b263b]/60'
                      }`}
                    >
                      {guest.isSent ? 'Sudah terkirim' : 'Belum terkirim'}
                    </span>
                    <button
                      type="button"
                      className="min-h-[34px] rounded-full border border-[#1b263b]/15 px-3 text-[0.68rem] font-semibold text-[#1b263b]/70 transition hover:border-[#c5a059] hover:bg-[#f9f6f0]"
                      onClick={() => void toggleSent(guest)}
                      disabled={busy === `sent-${guest.id}`}
                      aria-pressed={guest.isSent}
                    >
                      {guest.isSent ? 'Batalkan status' : 'Tandai terkirim'}
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={buttonGold}
                      onClick={() => void copyMessage(guest)}
                      disabled={!origin}
                    >
                      <Copy size={15} aria-hidden="true" />
                      {copiedId === guest.id ? 'Tersalin' : 'Salin Pesan + Link'}
                    </button>

                    {canWhatsApp && origin ? (
                      <a
                        className={buttonSecondary}
                        href={`https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Send size={15} aria-hidden="true" />
                        Kirim WhatsApp
                      </a>
                    ) : (
                      <button
                        type="button"
                        className={buttonSecondary}
                        disabled
                        title={
                          canWhatsApp
                            ? 'Menyiapkan tautan WhatsApp'
                            : 'Isi nomor WhatsApp tamu untuk mengaktifkan tombol ini'
                        }
                      >
                        <Send size={15} aria-hidden="true" />
                        Kirim WhatsApp
                      </button>
                    )}

                    <button
                      type="button"
                      className={buttonSecondary}
                      onClick={() => void copyLink(guest)}
                      disabled={!origin}
                    >
                      <Link2 size={15} aria-hidden="true" />
                      Salin Link
                    </button>

                    <button
                      type="button"
                      className={buttonDanger}
                      onClick={() => void removeGuest(guest)}
                      disabled={busy === `delete-${guest.id}`}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Hapus
                    </button>
                  </div>

                  <details className="mt-2">
                    <summary className="flex min-h-[34px] cursor-pointer items-center gap-1 text-[0.68rem] font-semibold text-[#4a77a8]">
                      <MessageCircle size={14} aria-hidden="true" />
                      Pratinjau pesan
                    </summary>
                    <pre className="mt-1 whitespace-pre-wrap rounded-lg border border-[#c5a059]/25 bg-white p-2.5 font-sans text-[0.68rem] leading-relaxed text-[#1b263b]/70">
                      {message}
                    </pre>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
