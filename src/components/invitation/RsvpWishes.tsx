import { useEffect, useMemo, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import type { RsvpMessage } from '../../db/schema';
import { attendanceLabel, formatTimestamp, initials } from '../../lib/format';

type Props = {
  initialWishes: RsvpMessage[];
  brideName: string;
  groomName: string;
  defaultGuestName?: string;
};

type Attendance = 'hadir' | 'tidak_hadir' | 'ragu';

type SubmitState = 'idle' | 'submitting' | 'success' | 'error';

const ATTENDANCE_OPTIONS: { value: Attendance; label: string }[] = [
  { value: 'hadir', label: 'Hadir' },
  { value: 'tidak_hadir', label: 'Tidak hadir' },
  { value: 'ragu', label: 'Masih ragu' },
];

const FALLBACK_ERROR = 'Terjadi gangguan. Silakan coba kirim kembali.';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-[#1b263b]/20 bg-white px-3.5 py-2.5 text-sm text-[#1b263b] placeholder:text-[#56657d] transition focus:border-[#375b84] focus:outline-none focus:ring-2 focus:ring-[#375b84]/25';

function isRsvpMessage(value: unknown): value is RsvpMessage {
  if (!value || typeof value !== 'object') return false;
  const wish = value as Record<string, unknown>;
  return (
    typeof wish.id === 'number' &&
    Number.isInteger(wish.id) &&
    typeof wish.guestName === 'string' &&
    (wish.attendance === 'hadir' || wish.attendance === 'tidak_hadir' || wish.attendance === 'ragu') &&
    typeof wish.guestCount === 'number' &&
    Number.isInteger(wish.guestCount) &&
    typeof wish.message === 'string' &&
    typeof wish.createdAt === 'string'
  );
}

export default function RsvpWishes({
  initialWishes,
  brideName,
  groomName,
  defaultGuestName = '',
}: Props) {
  const [wishes, setWishes] = useState<RsvpMessage[]>(initialWishes);
  const [guestName, setGuestName] = useState(defaultGuestName);
  const [attendance, setAttendance] = useState<Attendance>('hadir');
  const [guestCount, setGuestCount] = useState(1);
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitState, setSubmitState] = useState<SubmitState>('idle');
  const [feedback, setFeedback] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const submittingRef = useRef(false);
  const resetScrollRef = useRef(false);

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
      { hadir: 0, tidakHadir: 0, ragu: 0, guests: 0 },
    );
  }, [wishes]);

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submittingRef.current) return;

    if (guestName.trim().length < 2) {
      setSubmitState('error');
      setFeedback('Mohon tuliskan nama Anda minimal 2 karakter.');
      return;
    }

    submittingRef.current = true;
    setSubmitState('submitting');
    setFeedback('');

    try {
      const response = await fetch('/api/rsvp', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          guest_name: guestName.trim(),
          attendance,
          guest_count: attendance === 'hadir' ? guestCount : 0,
          message: message.trim(),
          website: honeypot,
        }),
      });

      const responseText = await response.text();
      let body: { wish?: unknown; error?: unknown } | null = null;
      try {
        body = responseText.length > 0 ? (JSON.parse(responseText) as { wish?: unknown; error?: unknown }) : null;
      } catch {
        body = null;
      }

      const serverError =
        body && typeof body === 'object' && typeof body.error === 'string' ? body.error : '';

      if (!response.ok) {
        throw new Error(serverError || 'Ucapan belum berhasil dikirim.');
      }

      if (!body || !isRsvpMessage(body.wish)) {
        throw new Error('Ucapan belum berhasil dikirim. Silakan coba kirim kembali.');
      }

      const savedWish = body.wish;
      resetScrollRef.current = true;
      setWishes((current) => [savedWish, ...current]);
      setMessage('');
      setGuestCount(1);
      setHoneypot('');
      setSubmitState('success');
      setFeedback('Terima kasih. Konfirmasi kehadiran dan doa Anda sudah tersimpan.');
    } catch (error) {
      const detail = error instanceof Error ? error.message : '';
      setSubmitState('error');
      setFeedback(
        detail && !/failed to fetch|networkerror|load failed|fetch failed/i.test(detail)
          ? detail
          : FALLBACK_ERROR,
      );
    } finally {
      submittingRef.current = false;
    }
  };

  useEffect(() => {
    if (resetScrollRef.current && listRef.current) {
      listRef.current.scrollTop = 0;
      resetScrollRef.current = false;
    }
  }, [wishes]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('wedding:refresh-scroll'));
  }, [wishes.length]);

  return (
    <section
      id="rsvp"
      className="relative overflow-hidden bg-[#f1e9da] px-6 py-16 text-[#1b263b]"
      aria-labelledby="rsvp-title"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage: 'url("/assets/patterns/batik-floral-cream-tile.webp")',
          backgroundSize: '280px',
          maskImage: 'linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-[412px]">
        <header className="text-center">
          <p className="eyebrow">RSVP &amp; Ucapan</p>
          <h2 id="rsvp-title" className="section-title">
            Doa &amp; Kehadiran Anda
          </h2>
          <p className="section-copy mx-auto max-w-[330px]">
            Konfirmasikan kehadiran dan tinggalkan doa terbaik Anda untuk pernikahan {brideName} dan{' '}
            {groomName}.
          </p>
        </header>

        <form
          className="mt-7 rounded-2xl border-0 bg-[#fcfaf5] p-5 shadow-[0_14px_34px_rgba(22,32,50,0.08)]"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="space-y-4">
            <div>
              <label htmlFor="rsvp-name" className="text-xs font-semibold text-[#1b263b]">
                Nama lengkap
              </label>
              <input
                id="rsvp-name"
                name="guest_name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
                className={inputClass}
                placeholder="Tuliskan nama Anda"
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
              />
            </div>

            <fieldset>
              <legend className="text-xs font-semibold text-[#1b263b]">
                Konfirmasi kehadiran
              </legend>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {ATTENDANCE_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border px-2 text-center text-xs font-semibold transition ${
                      attendance === option.value
                        ? 'border-[#162032] bg-[#162032] text-[#f9f6f0]'
                        : 'border-[#1b263b]/20 bg-white text-[#1b263b] hover:border-[#1b263b]/45'
                    }`}
                  >
                    <input
                      type="radio"
                      name="attendance"
                      value={option.value}
                      checked={attendance === option.value}
                      onChange={() => setAttendance(option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {attendance === 'hadir' && (
              <div>
                <label htmlFor="rsvp-count" className="text-xs font-semibold text-[#1b263b]">
                  Jumlah orang yang hadir
                </label>
                <select
                  id="rsvp-count"
                  name="guest_count"
                  className={inputClass}
                  value={guestCount}
                  onChange={(event) => setGuestCount(Number(event.target.value))}
                >
                  {Array.from({ length: 10 }, (_, index) => index + 1).map((count) => (
                    <option key={count} value={count}>
                      {count} orang
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="rsvp-message" className="text-xs font-semibold text-[#1b263b]">
                Ucapan dan doa
              </label>
              <textarea
                id="rsvp-message"
                name="message"
                rows={3}
                maxLength={500}
                className={`${inputClass} resize-y`}
                placeholder="Tuliskan doa dan ucapan untuk kedua mempelai"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
              <p className="mt-1 text-right text-[0.72rem] text-[#445269]">
                {message.length}/500 karakter
              </p>
            </div>

            <div className="hidden" aria-hidden="true">
              <label htmlFor="rsvp-website">Website</label>
              <input
                id="rsvp-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(event) => setHoneypot(event.target.value)}
              />
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-0 bg-[#162032] px-5 text-sm font-semibold text-[#f9f6f0] transition hover:bg-[#21304a] disabled:opacity-60"
              disabled={submitState === 'submitting'}
            >
              {submitState === 'submitting' ? 'Menyimpan konfirmasi...' : 'Kirim Konfirmasi RSVP'}
            </button>

            <p
              role="status"
              aria-live="polite"
              className={`min-h-[20px] text-center text-xs font-medium ${
                submitState === 'error' ? 'text-red-700' : 'text-[#375b84]'
              }`}
            >
              {feedback}
            </p>
          </div>
        </form>

        <div className="mt-8">
          <div className="grid grid-cols-4 divide-x divide-[#1b263b]/10 rounded-xl border-0 bg-[#fcfaf5] py-3 text-center shadow-[0_10px_24px_rgba(22,32,50,0.06)]">
            <div>
              <p className="font-['Cormorant_Garamond',Georgia,serif] text-xl font-semibold text-[#1b263b]">
                {summary.hadir}
              </p>
              <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-[#375b84]">
                Hadir
              </p>
            </div>
            <div>
              <p className="font-['Cormorant_Garamond',Georgia,serif] text-xl font-semibold text-[#1b263b]">
                {summary.ragu}
              </p>
              <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-[#8a6a2b]">
                Ragu
              </p>
            </div>
            <div>
              <p className="font-['Cormorant_Garamond',Georgia,serif] text-xl font-semibold text-[#1b263b]">
                {summary.tidakHadir}
              </p>
              <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-[#445269]">
                Absen
              </p>
            </div>
            <div>
              <p className="font-['Cormorant_Garamond',Georgia,serif] text-xl font-semibold text-[#1b263b]">
                {summary.guests}
              </p>
              <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-[#445269]">
                Tamu
              </p>
            </div>
          </div>

          {wishes.length === 0 ? (
            <div className="mt-5 rounded-2xl border-0 bg-[#fcfaf5] p-8 text-center shadow-[0_10px_24px_rgba(22,32,50,0.06)]">
              <p className="font-['Alex_Brush',cursive] text-3xl text-[#375b84]">Belum ada ucapan</p>
              <p className="mt-1 text-sm text-[#445269]">
                Jadilah yang pertama meninggalkan doa untuk mempelai.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-5 flex items-end justify-between gap-3">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-[#375b84]">
                  Ucapan Tamu
                </p>
                <p className="text-right text-[0.7rem] text-[#445269]">
                  {wishes.length} ucapan
                  {wishes.length > 3 ? ' · geser untuk lihat semua' : ''}
                </p>
              </div>

              <div
                ref={listRef}
                role="region"
                aria-label="Daftar ucapan dan doa tamu"
                tabIndex={0}
                data-lenis-prevent
                className="rsvp-wishes-scroll mt-2 rounded-2xl pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#375b84]"
              >
                <ul className="space-y-3 p-0.5">
                  {wishes.map((wish) => (
                    <li
                      key={wish.id}
                      className="rounded-xl border-0 bg-[#fcfaf5] p-4 shadow-[0_6px_18px_rgba(22,32,50,0.04)]"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full border-0 bg-[#162032] font-['Cormorant_Garamond',Georgia,serif] text-sm font-semibold text-[#e2c585]"
                          aria-hidden="true"
                        >
                          {initials(wish.guestName)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="min-w-0 break-words text-sm font-semibold text-[#1b263b]">
                              {wish.guestName}
                            </p>
                            <span
                              className={`shrink-0 rounded-md px-2 py-0.5 text-[0.66rem] font-semibold uppercase tracking-wide ${
                                wish.attendance === 'hadir'
                                  ? 'bg-[#dbe7f2] text-[#1b263b]'
                                  : wish.attendance === 'ragu'
                                    ? 'bg-[#e9dcc0] text-[#1b263b]'
                                    : 'bg-[#e5e7eb] text-[#1b263b]'
                              }`}
                            >
                              {attendanceLabel(wish.attendance)}
                              {wish.attendance === 'hadir' && wish.guestCount > 0
                                ? `, ${wish.guestCount} orang`
                                : ''}
                            </span>
                          </div>
                          <p className="mt-1.5 whitespace-pre-line break-words text-[0.86rem] leading-relaxed text-[#2c3a52]">
                            {wish.message || 'Tidak menuliskan pesan.'}
                          </p>
                          <time
                            dateTime={wish.createdAt}
                            className="mt-2 block text-[0.72rem] text-[#445269]"
                          >
                            {formatTimestamp(wish.createdAt)}
                          </time>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
