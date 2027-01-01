import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  BookHeart,
  ExternalLink,
  Images,
  LogOut,
  MessageSquare,
  Settings,
  Users,
  Database,
} from 'lucide-react';
import type {
  GalleryPhoto,
  InvitationSettings,
  InvitedGuest,
  LoveStoryChapter,
  RsvpMessage,
} from '../../db/schema';
import { apiFetch, errorMessage } from '../../lib/api-client';
import SettingsForm from './SettingsForm';
import LoveStoryEditor from './LoveStoryEditor';
import GalleryManager from './GalleryManager';
import GuestManager from './GuestManager';
import RsvpTable from './RsvpTable';

type Props = {
  initialSettings: InvitationSettings;
  initialChapters: LoveStoryChapter[];
  initialPhotos: GalleryPhoto[];
  initialGuests: InvitedGuest[];
  initialWishes: RsvpMessage[];
  imageKitReady: boolean;
  dbReady: boolean;
  dbError: string | null;
  adminEmail: string;
};

type TabId = 'settings' | 'love-story' | 'gallery' | 'guests' | 'rsvp';

const TABS: { id: TabId; label: string; icon: typeof Settings }[] = [
  { id: 'settings', label: 'Pengaturan', icon: Settings },
  { id: 'love-story', label: 'Love Story', icon: BookHeart },
  { id: 'gallery', label: 'Galeri', icon: Images },
  { id: 'guests', label: 'Daftar Tamu', icon: Users },
  { id: 'rsvp', label: 'RSVP & Ucapan', icon: MessageSquare },
];

export default function AdminDashboard({
  initialSettings,
  initialChapters,
  initialPhotos,
  initialGuests,
  initialWishes,
  imageKitReady,
  dbReady,
  dbError,
  adminEmail,
}: Props) {
  const [activeTab, setActiveTab] = useState<TabId>('settings');
  const [settings, setSettings] = useState<InvitationSettings>(initialSettings);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    settings: null,
    'love-story': null,
    gallery: null,
    guests: null,
    rsvp: null,
  });

  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (TABS.some((tab) => tab.id === hash)) {
      setActiveTab(hash as TabId);
    }
  }, []);

  const selectTab = (tabId: TabId) => {
    setActiveTab(tabId);
    window.history.replaceState(null, '', `#${tabId}`);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') {
      return;
    }

    event.preventDefault();
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = TABS.length - 1;

    const nextTab = TABS[nextIndex];
    selectTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  const logout = async () => {
    setLoggingOut(true);
    setLogoutError('');

    try {
      await apiFetch<{ ok: boolean }>('/api/admin/logout', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      window.location.href = '/admin/login';
    } catch (error) {
      setLogoutError(errorMessage(error));
      setLoggingOut(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      <div className="overflow-hidden rounded-3xl border border-[#c5a059]/35 bg-[#f9f6f0]/90 shadow-[0_30px_80px_rgba(22,32,50,0.16)]">
        <div className="flex flex-col gap-4 border-b border-[#c5a059]/30 bg-[#162032] px-5 py-5 text-[#f9f6f0] sm:flex-row sm:items-center sm:justify-between lg:px-7">
          <div>
            <p className="font-['Alex_Brush',cursive] text-2xl leading-none text-[#c5a059]">
              The Wedding Of
            </p>
            <h1 className="mt-1 font-['Cormorant_Garamond',Georgia,serif] text-2xl leading-tight text-[#f9f6f0] sm:text-3xl">
              {settings.brideName} &amp; {settings.groomName}
            </h1>
            <p className="mt-1 text-[0.7rem] text-[#f9f6f0]/55">Masuk sebagai {adminEmail}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#c5a059]/50 px-3 text-xs font-semibold text-[#f9f6f0] transition hover:bg-[#c5a059]/15"
            >
              <ExternalLink size={15} aria-hidden="true" />
              Lihat Undangan
            </a>
            <button
              type="button"
              onClick={() => void logout()}
              disabled={loggingOut}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#f9f6f0]/20 bg-[#f9f6f0]/10 px-3 text-xs font-semibold text-[#f9f6f0] transition hover:bg-[#f9f6f0]/20 disabled:opacity-60"
            >
              <LogOut size={15} aria-hidden="true" />
              {loggingOut ? 'Keluar...' : 'Keluar'}
            </button>
          </div>
        </div>

        {!dbReady && (
          <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-900 lg:px-7">
            <Database size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>
              {dbError ??
                'Database belum terhubung. Data yang tampil adalah data contoh dan perubahan tidak dapat disimpan.'}
            </p>
          </div>
        )}

        {logoutError && (
          <p role="status" aria-live="polite" className="border-b border-red-200 bg-red-50 px-5 py-2 text-xs text-red-800 lg:px-7">
            {logoutError}
          </p>
        )}

        <div className="px-3 pt-3 sm:px-5 lg:px-7">
          <div
            role="tablist"
            aria-label="Bagian CMS undangan"
            className="flex gap-1 overflow-x-auto rounded-xl border border-[#1b263b]/10 bg-white/70 p-1"
          >
            {TABS.map((tab, index) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(element) => {
                    tabRefs.current[tab.id] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition ${
                    selected
                      ? 'bg-[#162032] text-[#f9f6f0] shadow-sm'
                      : 'text-[#1b263b]/65 hover:bg-[#f1e9da] hover:text-[#1b263b]'
                  }`}
                >
                  <Icon size={15} aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 sm:p-5 lg:p-7">
          {TABS.map((tab) => (
            <div
              key={tab.id}
              role="tabpanel"
              id={`panel-${tab.id}`}
              aria-labelledby={`tab-${tab.id}`}
              hidden={activeTab !== tab.id}
              tabIndex={0}
              className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a77a8]"
            >
              {tab.id === 'settings' && (
                <SettingsForm
                  initialSettings={settings}
                  imageKitReady={imageKitReady}
                  onSaved={setSettings}
                />
              )}
              {tab.id === 'love-story' && (
                <LoveStoryEditor initialChapters={initialChapters} imageKitReady={imageKitReady} />
              )}
              {tab.id === 'gallery' && (
                <GalleryManager initialPhotos={initialPhotos} imageKitReady={imageKitReady} />
              )}
              {tab.id === 'guests' && (
                <GuestManager initialGuests={initialGuests} settings={settings} />
              )}
              {tab.id === 'rsvp' && <RsvpTable initialWishes={initialWishes} />}
            </div>
          ))}
        </div>
      </div>

      <p className="mt-4 text-center text-[0.7rem] text-[#1b263b]/45">
        CMS undangan pernikahan. Data disimpan di Turso, foto di ImageKit.
      </p>
    </div>
  );
}
