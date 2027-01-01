import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, VolumeX } from 'lucide-react';

type Props = {
  src: string;
  title?: string;
};

export default function MusicPlayer({ src, title = 'Musik latar undangan' }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState('');

  const playAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.volume = 0.5;
    const attempt = audio.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt
        .then(() => {
          setPlaying(true);
          setAudioError('');
        })
        .catch(() => {
          setPlaying(false);
          setAudioError('Musik latar belum dapat diputar otomatis. Tekan tombol musik untuk memutar.');
        });
    }
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.volume = 0.5;

    const handleOpen = () => playAudio();
    const handleOpened = () => {
      if (audio.paused) playAudio();
    };
    const handleError = () => {
      setPlaying(false);
      setAudioError('Berkas musik latar tidak dapat dimuat.');
    };
    const handlePause = () => setPlaying(false);
    const handlePlay = () => setPlaying(true);

    window.addEventListener('wedding:open-request', handleOpen);
    window.addEventListener('wedding:opened', handleOpened);
    audio.addEventListener('error', handleError);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('play', handlePlay);

    return () => {
      window.removeEventListener('wedding:open-request', handleOpen);
      window.removeEventListener('wedding:opened', handleOpened);
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('play', handlePlay);
    };
  }, [playAudio]);

  const toggleMusic = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      playAudio();
    } else {
      audio.pause();
      setPlaying(false);
    }
  };

  const musicLabel = audioError
    ? `Musik tidak tersedia. ${audioError}`
    : playing
      ? 'Jeda musik latar'
      : `Putar musik latar: ${title}`;

  return (
    <div
      className="fixed z-[150] flex items-center"
      style={{
        top: 'max(14px, env(safe-area-inset-top))',
        right: 'max(14px, calc(50vw - 216px))',
      }}
    >
      <audio ref={audioRef} src={src} loop preload="metadata" className="hidden" aria-hidden="true" />

      <button
        type="button"
        onClick={toggleMusic}
        aria-pressed={playing}
        aria-label={musicLabel}
        title={musicLabel}
        className="grid h-11 w-11 place-items-center rounded-full border-0 bg-[#162032]/94 text-[#e2c585] shadow-[0_8px_22px_rgba(0,0,0,0.28)] transition hover:-translate-y-0.5 hover:bg-[#21304a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c5a059]"
      >
        {audioError ? (
          <VolumeX size={18} aria-hidden="true" />
        ) : playing ? (
          <Pause size={18} fill="currentColor" aria-hidden="true" />
        ) : (
          <Play size={18} fill="currentColor" aria-hidden="true" />
        )}
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {audioError || (playing ? 'Musik latar sedang diputar.' : '')}
      </span>
    </div>
  );
}
