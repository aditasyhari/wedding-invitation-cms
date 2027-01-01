import { useMemo, useState } from 'react';
import { Download, RefreshCw, Trash2 } from 'lucide-react';
import type { RsvpMessage } from '../../db/schema';
import { apiFetch, errorMessage } from '../../lib/api-client';
import {
  attendanceLabel,
  escapeCsvValue,
  formatTimestamp,
} from '../../lib/format';
import {
  adminCard,
  adminInput,
  adminLabel,
  badgeBase,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
} from './styles';

type Props = {
  initialWishes: RsvpMessage[];
};

type RsvpResponse = {
  wishes: RsvpMessage[];
  summary: {
    hadir: number;
    tidakHadir: number;
    ragu: number;
    guests: number;
    total: number;
  };
};

export default function RsvpTable({ initialWishes }: Props) {
  const [wishes, setWishes] = useState<RsvpMessage[]>(initialWishes);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'semua' | 'hadir' | 'tidak_hadir' | 'ragu'>('semua');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const summary = useMemo(() => {
    return wishes.reduce(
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
  }, [wishes]);

  const filteredWishes = useMemo(() => {
    const term = search.trim().toLowerCase();
    return wishes.filter((wish) => {
      const matchesFilter = filter === 'semua' || wish.attendance === filter;
      const matchesTerm =
        term.length === 0 ||
        wish.guestName.toLowerCase().includes(term) ||
        wish.message.toLowerCase().includes(term);
      return matchesFilter && matchesTerm;
    });
  }, [wishes, search, filter]);

  const refresh = async () => {
    setBusy('refresh');
    setError('');
    setSuccess('');

    try {
      const response = await apiFetch<RsvpResponse>('/api/admin/rsvp');
      setWishes(response.wishes);
      setSuccess('Daftar RSVP berhasil dimuat ulang.');
    } catch (refreshError) {
      setError(errorMessage(refreshError));
    } finally {
      setBusy('');
    }
  };

  const removeWish = async (wish: RsvpMessage) => {
    if (!window.confirm(`Hapus ucapan dari "${wish.guestName}"?`)) return;

    setBusy(`delete-${wish.id}`);
    setError('');
    setSuccess('');

    try {
      await apiFetch<{ ok: boolean }>(`/api/admin/rsvp?id=${wish.id}`, {
        method: 'DELETE',
      });
      setWishes((current) => current.filter((item) => item.id !== wish.id));
      setSuccess(`Ucapan dari "${wish.guestName}" berhasil dihapus.`);
    } catch (deleteError) {
      setError(errorMessage(deleteError));
    } finally {
      setBusy('');
    }
  };

  const exportCsv = () => {
    if (wishes.length === 0) return;

    const headers = ['Nama', 'Kehadiran', 'Jumlah Tamu', 'Ucapan', 'Waktu'];
    const rows = wishes.map((wish) => [
      wish.guestName,
      attendanceLabel(wish.attendance),
      wish.guestCount,
      wish.message,
      wish.createdAt,
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map((value) => escapeCsvValue(value)).join(','))
      .join('\r\n');

    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rsvp-undangan-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2_000);
    setSuccess('File CSV berhasil diunduh.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-['Cormorant_Garamond',Georgia,serif] text-2xl text-[#1b263b]">
            RSVP &amp; Ucapan
          </h2>
          <p className="mt-1 text-xs text-[#1b263b]/60">
            Pantau konfirmasi kehadiran, hapus ucapan spam, dan ekspor data ke CSV.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonSecondary}
            onClick={() => void refresh()}
            disabled={busy === 'refresh'}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {busy === 'refresh' ? 'Memuat...' : 'Muat Ulang'}
          </button>
          <button
            type="button"
            className={buttonPrimary}
            onClick={exportCsv}
            disabled={wishes.length === 0}
          >
            <Download size={15} aria-hidden="true" />
            Export CSV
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={`${adminCard} p-4`}>
          <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-[#4a77a8]">Hadir</p>
          <p className="mt-1 font-['Cormorant_Garamond',Georgia,serif] text-3xl text-[#1b263b]">
            {summary.hadir}
          </p>
          <p className="text-[0.68rem] text-[#1b263b]/55">{summary.guests} orang terkonfirmasi</p>
        </div>
        <div className={`${adminCard} p-4`}>
          <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-[#4a77a8]">
            Tidak Hadir
          </p>
          <p className="mt-1 font-['Cormorant_Garamond',Georgia,serif] text-3xl text-[#1b263b]">
            {summary.tidakHadir}
          </p>
          <p className="text-[0.68rem] text-[#1b263b]/55">ucapan dengan izin</p>
        </div>
        <div className={`${adminCard} p-4`}>
          <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-[#4a77a8]">Ragu</p>
          <p className="mt-1 font-['Cormorant_Garamond',Georgia,serif] text-3xl text-[#1b263b]">
            {summary.ragu}
          </p>
          <p className="text-[0.68rem] text-[#1b263b]/55">masih mempertimbangkan</p>
        </div>
        <div className={`${adminCard} p-4`}>
          <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-[#4a77a8]">
            Total Ucapan
          </p>
          <p className="mt-1 font-['Cormorant_Garamond',Georgia,serif] text-3xl text-[#1b263b]">
            {summary.total}
          </p>
          <p className="text-[0.68rem] text-[#1b263b]/55">tersimpan di Turso</p>
        </div>
      </div>

      <section className={adminCard}>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div>
            <label className={adminLabel} htmlFor="rsvp-search">Cari nama atau isi ucapan</label>
            <input
              id="rsvp-search"
              type="search"
              className={adminInput}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Kata kunci..."
            />
          </div>
          <div>
            <label className={adminLabel} htmlFor="rsvp-filter">Kehadiran</label>
            <select
              id="rsvp-filter"
              className={adminInput}
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as 'semua' | 'hadir' | 'tidak_hadir' | 'ragu')
              }
            >
              <option value="semua">Semua</option>
              <option value="hadir">Hadir</option>
              <option value="tidak_hadir">Tidak hadir</option>
              <option value="ragu">Masih ragu</option>
            </select>
          </div>
        </div>

        {wishes.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-[#c5a059]/50 bg-[#f9f6f0]/70 p-8 text-center">
            <p className="font-['Cormorant_Garamond',Georgia,serif] text-xl text-[#1b263b]">
              Belum ada ucapan
            </p>
            <p className="mt-1 text-sm text-[#1b263b]/60">
              Ucapan yang dikirim tamu melalui formulir RSVP akan muncul di sini.
            </p>
          </div>
        ) : filteredWishes.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-[#c5a059]/50 bg-[#f9f6f0]/70 p-8 text-center">
            <p className="text-sm font-semibold text-[#1b263b]">Tidak ada data yang cocok</p>
            <p className="mt-1 text-xs text-[#1b263b]/60">Ubah filter atau kata kunci pencarian.</p>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <caption className="sr-only">Daftar RSVP dan ucapan tamu</caption>
              <thead>
                <tr className="border-b border-[#1b263b]/15 text-[0.65rem] uppercase tracking-wide text-[#1b263b]/55">
                  <th scope="col" className="px-2 py-2 font-semibold">Nama</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Kehadiran</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Jumlah</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Ucapan</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Waktu</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredWishes.map((wish) => (
                  <tr key={wish.id} className="border-b border-[#1b263b]/10 align-top">
                    <td className="px-2 py-3 font-semibold text-[#1b263b]">{wish.guestName}</td>
                    <td className="px-2 py-3">
                      <span
                        className={`${badgeBase} ${
                          wish.attendance === 'hadir'
                            ? 'bg-[#dbe7f2] text-[#1b263b]'
                            : wish.attendance === 'ragu'
                              ? 'bg-[#e9dcc0] text-[#1b263b]'
                              : 'bg-[#1b263b]/10 text-[#1b263b]/65'
                        }`}
                      >
                        {attendanceLabel(wish.attendance)}
                      </span>
                    </td>
                    <td className="px-2 py-3 text-[#1b263b]/70">{wish.guestCount}</td>
                    <td className="max-w-[300px] px-2 py-3 text-[#1b263b]/70">
                      <p className="whitespace-pre-line break-words text-[0.8rem] leading-relaxed">
                        {wish.message || 'Tanpa pesan.'}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-2 py-3 text-[0.7rem] text-[#1b263b]/55">
                      {formatTimestamp(wish.createdAt)}
                    </td>
                    <td className="px-2 py-3">
                      <button
                        type="button"
                        className={buttonDanger}
                        onClick={() => void removeWish(wish)}
                        disabled={busy === `delete-${wish.id}`}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        {busy === `delete-${wish.id}` ? 'Menghapus...' : 'Hapus'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
