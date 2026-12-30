import { useState, useRef, type FormEvent } from 'react';
import { ClipboardPaste, Loader2, X, AlertCircle } from 'lucide-react';
import type { HistoryItem, VideoInfoResponse } from './types';
import { VideoPreview } from './components/VideoPreview';
import { HistorySection } from './components/HistorySection';
import { GuideFaqSection } from './components/GuideFaqSection';
import {
  isLikelyYouTubeInput,
  loadHistory,
  saveHistory,
  upsertHistoryItem,
} from './utils/formatters';

export default function App() {
  const [urlInput, setUrlInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [videoInfo, setVideoInfo] = useState<VideoInfoResponse | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  async function lookupVideo(rawUrl: string) {
    const cleaned = rawUrl.trim();
    if (!cleaned) {
      setErrorMsg('Masukkan tautan video YouTube terlebih dahulu.');
      inputRef.current?.focus();
      return;
    }

    if (!isLikelyYouTubeInput(cleaned)) {
      setErrorMsg(
        'Tautan belum dikenali sebagai URL YouTube. Contoh yang valid: https://www.youtube.com/watch?v=... atau https://youtu.be/...'
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/info?url=${encodeURIComponent(cleaned)}`);
      const data = (await res.json()) as VideoInfoResponse & { error?: string };

      if (!res.ok) {
        setVideoInfo(null);
        setErrorMsg(data.error || 'Tidak dapat memuat informasi video tersebut.');
        return;
      }

      setVideoInfo(data);
      const primaryThumb =
        data.thumbnails[0]?.url || `https://i.ytimg.com/vi/${data.id}/hqdefault.jpg`;

      setHistory((prev) =>
        upsertHistoryItem(prev, {
          id: data.id,
          url: data.url,
          title: data.title,
          authorName: data.authorName,
          thumbnailUrl: primaryThumb,
          durationSeconds: data.durationSeconds,
          lastAction: 'lookup',
          lastFormatLabel: '',
          timestamp: Date.now(),
        })
      );

      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    } catch {
      setErrorMsg('Koneksi ke server gagal. Pastikan koneksi internet aktif dan coba lagi.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void lookupVideo(urlInput);
  }

  async function handlePasteFromClipboard() {
    setErrorMsg(null);
    try {
      const text = await navigator.clipboard.readText();
      const trimmed = text.trim();
      if (!trimmed) {
        inputRef.current?.focus();
        setErrorMsg('Papan klip kosong. Salin tautan YouTube terlebih dahulu.');
        return;
      }
      setUrlInput(trimmed);
      void lookupVideo(trimmed);
    } catch {
      inputRef.current?.focus();
      setErrorMsg(
        'Akses papan klip diblokir browser. Tekan Ctrl+V atau Cmd+V langsung di kolom tautan.'
      );
    }
  }

  function handleActionRecorded(
    action: 'video' | 'audio' | 'thumbnail',
    formatLabel: string
  ) {
    if (!videoInfo) return;
    const primaryThumb =
      videoInfo.thumbnails[0]?.url ||
      `https://i.ytimg.com/vi/${videoInfo.id}/hqdefault.jpg`;
    setHistory((prev) =>
      upsertHistoryItem(prev, {
        id: videoInfo.id,
        url: videoInfo.url,
        title: videoInfo.title,
        authorName: videoInfo.authorName,
        thumbnailUrl: primaryThumb,
        durationSeconds: videoInfo.durationSeconds,
        lastAction: action,
        lastFormatLabel: formatLabel,
        timestamp: Date.now(),
      })
    );
  }

  function handleSelectFromHistory(url: string) {
    setUrlInput(url);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void lookupVideo(url);
  }

  function handleRemoveHistoryItem(id: string) {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(next);
      return next;
    });
  }

  function handleClearHistory() {
    setHistory([]);
    saveHistory([]);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#09090B]">
      {/* Top Bar Contract: 3 zones, single row, whitespace-nowrap */}
      <header className="sticky top-0 z-30 bg-[#FAFAFA]/90 backdrop-blur-sm border-b border-zinc-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#pengunduh"
            className="text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] rounded-sm"
          >
            UnduhTube
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600"
          >
            <a
              href="#pengunduh"
              className="hover:text-zinc-950 hover:underline underline-offset-8 decoration-zinc-300 transition-colors whitespace-nowrap shrink-0"
            >
              Pengunduh
            </a>
            <a
              href="#riwayat"
              className="hover:text-zinc-950 hover:underline underline-offset-8 decoration-zinc-300 transition-colors whitespace-nowrap shrink-0"
            >
              Riwayat
            </a>
            <a
              href="#panduan"
              className="hover:text-zinc-950 hover:underline underline-offset-8 decoration-zinc-300 transition-colors whitespace-nowrap shrink-0"
            >
              Panduan
            </a>
            <a
              href="#faq"
              className="hover:text-zinc-950 hover:underline underline-offset-8 decoration-zinc-300 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <button
            type="button"
            onClick={() => void handlePasteFromClipboard()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-zinc-950 hover:bg-[#E11D48] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] focus-visible:ring-offset-2"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Tempel Tautan</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-12 md:py-16 space-y-16">
        {/* Hero & dominant URL anchor */}
        <section id="pengunduh" className="scroll-mt-24">
          <div className="max-w-3xl mx-auto text-center space-y-5">
            <h1
              className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              Unduh video YouTube dengan cepat dan rapi
            </h1>
            <p className="text-base text-zinc-600 leading-relaxed max-w-xl mx-auto">
              Tempel tautan video untuk memeriksa kualitas MP4, mengekstrak audio, atau
              menyimpan thumbnail resmi dalam satu halaman bersih.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-8 max-w-3xl mx-auto"
            noValidate
          >
            <div className="flex flex-col sm:flex-row items-stretch gap-2.5 p-2 bg-white border border-zinc-300 rounded-xl focus-within:border-[#E11D48] focus-within:ring-2 focus-within:ring-[#E11D48]/15 transition-all">
              <div className="relative flex-1 flex items-center">
                <input
                  ref={inputRef}
                  type="url"
                  inputMode="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="https://www.youtube.com/watch?v=..."
                  aria-label="Tautan video YouTube"
                  className="w-full h-12 pl-3.5 pr-10 text-sm sm:text-base bg-transparent text-zinc-950 placeholder:text-zinc-400 focus:outline-none"
                />
                {urlInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput('');
                      setErrorMsg(null);
                      inputRef.current?.focus();
                    }}
                    aria-label="Bersihkan tautan"
                    className="absolute right-2 p-1.5 text-zinc-400 hover:text-zinc-800 rounded-md transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="h-12 px-6 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#E11D48] hover:bg-[#BE123C] disabled:bg-zinc-400 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] focus-visible:ring-offset-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memeriksa</span>
                  </>
                ) : (
                  <span>Periksa Video</span>
                )}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-zinc-500">
              <span>Mendukung youtube.com, youtu.be, Shorts, dan YouTube Music</span>
              <span className="tabular-nums">Tanpa iklan · Riwayat lokal</span>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-4 px-4 py-3 flex items-start gap-2.5 text-sm text-rose-900 bg-rose-50 border border-rose-200 rounded-lg"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
                <span>{errorMsg}</span>
              </div>
            )}
          </form>
        </section>

        {/* Loading skeleton matching VideoPreview geometry */}
        <div ref={resultRef} className="scroll-mt-24">
          {loading && (
            <div
              aria-label="Memuat detail video"
              className="bg-white border border-zinc-200 rounded-xl overflow-hidden animate-pulse"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-5 aspect-video lg:aspect-auto lg:min-h-[260px] bg-zinc-200" />
                <div className="lg:col-span-7 p-6 lg:p-8 space-y-5">
                  <div className="h-3.5 w-48 bg-zinc-200 rounded" />
                  <div className="space-y-2.5">
                    <div className="h-6 w-11/12 bg-zinc-200 rounded" />
                    <div className="h-6 w-2/3 bg-zinc-200 rounded" />
                  </div>
                  <div className="h-3.5 w-36 bg-zinc-200 rounded" />
                  <div className="pt-4">
                    <div className="h-10 w-72 bg-zinc-100 rounded-lg" />
                  </div>
                </div>
              </div>
              <div className="p-6 lg:p-8 space-y-3 border-t border-zinc-200">
                <div className="h-10 w-full bg-zinc-100 rounded" />
                <div className="h-10 w-full bg-zinc-100 rounded" />
                <div className="h-10 w-full bg-zinc-100 rounded" />
              </div>
            </div>
          )}

          {!loading && videoInfo && (
            <VideoPreview
              video={videoInfo}
              onActionRecorded={handleActionRecorded}
            />
          )}
        </div>

        {/* History section */}
        <HistorySection
          items={history}
          onSelectUrl={handleSelectFromHistory}
          onRemoveItem={handleRemoveHistoryItem}
          onClearAll={handleClearHistory}
        />

        {/* Guide & FAQ */}
        <GuideFaqSection />
      </main>

      <footer className="border-t border-zinc-200 bg-white mt-16">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>© {new Date().getFullYear()} UnduhTube. Gunakan hanya untuk konten yang Anda miliki hak unduhnya.</p>
          <div className="flex items-center gap-6">
            <a href="#pengunduh" className="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0">
              Pengunduh
            </a>
            <a href="#riwayat" className="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0">
              Riwayat
            </a>
            <a href="#panduan" className="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0">
              Panduan
            </a>
            <a href="#faq" className="hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
