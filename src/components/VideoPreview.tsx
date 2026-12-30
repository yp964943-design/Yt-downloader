import { useState, useEffect } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Info,
  Loader2,
  Music2,
  Play,
  Terminal,
} from 'lucide-react';
import type {
  MediaFormatOption,
  ThumbnailOption,
  VideoInfoResponse,
} from '../types';
import {
  formatBytes,
  formatDuration,
  safeExternalUrl,
} from '../utils/formatters';

type ActiveTab = 'video' | 'audio' | 'thumbnail';

interface VideoPreviewProps {
  video: VideoInfoResponse;
  onActionRecorded: (
    action: 'video' | 'audio' | 'thumbnail',
    formatLabel: string
  ) => void;
}

export function VideoPreview({ video, onActionRecorded }: VideoPreviewProps) {
  const defaultTab: ActiveTab =
    video.videoFormats.length > 0
      ? 'video'
      : video.audioFormats.length > 0
      ? 'audio'
      : 'thumbnail';

  const [activeTab, setActiveTab] = useState<ActiveTab>(defaultTab);
  const [showEmbed, setShowEmbed] = useState(false);
  const [thumbBroken, setThumbBroken] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(
      video.videoFormats.length > 0
        ? 'video'
        : video.audioFormats.length > 0
        ? 'audio'
        : 'thumbnail'
    );
    setShowEmbed(false);
    setThumbBroken(false);
    setDownloadFeedback(null);
    setDownloadingKey(null);
    setCopiedCmd(null);
  }, [video.id, video.videoFormats.length, video.audioFormats.length]);

  const primaryThumb = video.thumbnails[0] ?? {
    quality: 'hqdefault',
    label: 'HQ',
    width: 480,
    height: 360,
    url: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
    sizeBytes: null,
  };

  const authorHref = safeExternalUrl(video.authorUrl);
  const watchHref = safeExternalUrl(video.url);

  const ytDlpVideoCmd = `yt-dlp -f "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]" "${video.url}"`;
  const ytDlpAudioCmd = `yt-dlp -x --audio-format mp3 --audio-quality 192K "${video.url}"`;

  async function handleCopyCommand(id: string, cmd: string) {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(id);
      setTimeout(() => setCopiedCmd((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      setDownloadFeedback({
        type: 'error',
        text: 'Browser menolak akses papan klip. Salin perintah secara manual.',
      });
    }
  }

  async function triggerStreamDownload(format: MediaFormatOption) {
    const key = `${format.mode}-${format.itag}`;
    setDownloadingKey(key);
    setDownloadFeedback(null);

    try {
      const params = new URLSearchParams({
        url: video.url,
        itag: String(format.itag),
        mode: format.mode,
      });
      const endpoint = `/api/download?${params.toString()}`;
      const res = await fetch(endpoint);
      if (!res.ok) {
        let message = 'Gagal mengunduh media dari server.';
        try {
          const data = (await res.json()) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          // Ignore non-JSON body
        }
        setDownloadFeedback({ type: 'error', text: message });
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const nameMatch = disposition.match(/filename="([^"]+)"/);
      const fallbackExt = format.mode === 'mp3' ? 'mp3' : format.container || 'mp4';
      const fileName = nameMatch?.[1] || `${video.id}-${format.qualityLabel}.${fallbackExt}`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

      setDownloadFeedback({
        type: 'success',
        text: `Unduhan "${fileName}" berhasil dimulai.`,
      });
      onActionRecorded(
        format.mode === 'video' ? 'video' : 'audio',
        `${format.container.toUpperCase()} · ${format.qualityLabel}`
      );
    } catch {
      setDownloadFeedback({
        type: 'error',
        text: 'Koneksi terputus saat mengunduh media. Silakan coba lagi.',
      });
    } finally {
      setDownloadingKey(null);
    }
  }

  async function triggerThumbnailDownload(thumb: ThumbnailOption) {
    const key = `thumb-${thumb.quality}`;
    setDownloadingKey(key);
    setDownloadFeedback(null);

    try {
      const params = new URLSearchParams({
        videoId: video.id,
        quality: thumb.quality,
        title: video.title,
      });
      const res = await fetch(`/api/thumbnail?${params.toString()}`);
      if (!res.ok) {
        let message = 'Gagal mengunduh thumbnail.';
        try {
          const data = (await res.json()) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          // Ignore non-JSON error
        }
        setDownloadFeedback({ type: 'error', text: message });
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const nameMatch = disposition.match(/filename="([^"]+)"/);
      const fileName = nameMatch?.[1] || `${video.id}-${thumb.quality}.jpg`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

      setDownloadFeedback({
        type: 'success',
        text: `Thumbnail ${thumb.label} (${thumb.width}×${thumb.height}) tersimpan.`,
      });
      onActionRecorded('thumbnail', `JPG · ${thumb.width}×${thumb.height}`);
    } catch {
      setDownloadFeedback({
        type: 'error',
        text: 'Tidak dapat mengambil thumbnail saat ini.',
      });
    } finally {
      setDownloadingKey(null);
    }
  }

  const metadataParts: string[] = [];
  if (video.viewCountText) metadataParts.push(video.viewCountText);
  if (video.publishDateText) metadataParts.push(video.publishDateText);
  if (video.durationSeconds) metadataParts.push(formatDuration(video.durationSeconds));

  return (
    <section
      aria-label="Detail video dan opsi unduhan"
      className="bg-white border border-zinc-200 rounded-xl overflow-hidden"
    >
      {/* Top 2-column summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch border-b border-zinc-200">
        {/* Media preview */}
        <div className="lg:col-span-5 relative bg-zinc-950 aspect-video lg:aspect-auto lg:min-h-[260px] overflow-hidden">
          {showEmbed ? (
            <iframe
              className="w-full h-full border-0"
              src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`}
              title={video.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <>
              {!thumbBroken ? (
                <img
                  src={primaryThumb.url}
                  alt={`Thumbnail ${video.title}`}
                  referrerPolicy="no-referrer"
                  onError={() => setThumbBroken(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-900 to-zinc-800 text-zinc-400 p-6 text-center">
                  <Film className="w-8 h-8 mb-2 text-zinc-500" />
                  <p className="text-xs font-medium text-zinc-300 line-clamp-2">
                    {video.title}
                  </p>
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

              <button
                type="button"
                onClick={() => setShowEmbed(true)}
                aria-label="Putar pratinjau video"
                className="absolute inset-0 flex items-center justify-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
              >
                <span className="w-12 h-12 rounded-full bg-zinc-950/80 text-white flex items-center justify-center border border-white/25 transition-transform duration-200 group-hover:scale-105 group-hover:bg-[#E11D48]">
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </span>
              </button>

              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-xs text-white/95 pointer-events-none">
                <span className="font-medium truncate">Pratinjau Video</span>
                {video.durationSeconds ? (
                  <span className="font-mono tabular-nums bg-black/70 px-1.5 py-0.5 rounded text-[11px]">
                    {formatDuration(video.durationSeconds)}
                  </span>
                ) : video.isLive ? (
                  <span className="font-medium bg-[#E11D48] px-1.5 py-0.5 rounded text-[11px]">
                    Siaran Langsung
                  </span>
                ) : null}
              </div>
            </>
          )}
        </div>

        {/* Info & tab selector */}
        <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
              {authorHref ? (
                <a
                  href={authorHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-zinc-800 hover:text-[#E11D48] transition-colors"
                >
                  {video.authorName}
                </a>
              ) : (
                <span className="font-medium text-zinc-800">{video.authorName}</span>
              )}
              {metadataParts.map((part) => (
                <span key={part} className="inline-flex items-center gap-2 tabular-nums">
                  <span aria-hidden="true">·</span>
                  <span>{part}</span>
                </span>
              ))}
            </div>

            <h2 className="text-xl lg:text-2xl font-semibold tracking-tight text-zinc-950 leading-snug">
              {video.title}
            </h2>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-500">
              <span className="font-mono tabular-nums">ID: {video.id}</span>
              {watchHref && (
                <a
                  href={watchHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-[#E11D48] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Buka di YouTube</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {showEmbed && (
                <button
                  type="button"
                  onClick={() => setShowEmbed(false)}
                  className="font-medium text-zinc-700 hover:text-zinc-950 underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  Tutup pemutar
                </button>
              )}
            </div>
          </div>

          {/* Interactive segmented tab control */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div
              role="tablist"
              aria-label="Kategori unduhan"
              className="inline-flex items-center p-1 bg-zinc-100 rounded-lg gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'video'}
                onClick={() => setActiveTab('video')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  activeTab === 'video'
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Video</span>
                <span className="font-mono tabular-nums text-zinc-400">
                  {video.videoFormats.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'audio'}
                onClick={() => setActiveTab('audio')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  activeTab === 'audio'
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                <Music2 className="w-3.5 h-3.5" />
                <span>Audio</span>
                <span className="font-mono tabular-nums text-zinc-400">
                  {video.audioFormats.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'thumbnail'}
                onClick={() => setActiveTab('thumbnail')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  activeTab === 'thumbnail'
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Thumbnail</span>
                <span className="font-mono tabular-nums text-zinc-400">
                  {video.thumbnails.length}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Inline feedback banner */}
      {downloadFeedback && (
        <div
          role="status"
          className={`px-6 py-3 text-sm flex items-center gap-2.5 border-b border-zinc-200 ${
            downloadFeedback.type === 'success'
              ? 'bg-emerald-50/70 text-emerald-900'
              : 'bg-rose-50/80 text-rose-900'
          }`}
        >
          {downloadFeedback.type === 'success' ? (
            <Check className="w-4 h-4 shrink-0 text-emerald-700" />
          ) : (
            <Info className="w-4 h-4 shrink-0 text-rose-700" />
          )}
          <span>{downloadFeedback.text}</span>
        </div>
      )}

      {/* Format table area */}
      <div className="p-6 lg:p-8">
        {activeTab === 'thumbnail' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500">
                  <th className="pb-3 pr-4">Varian Thumbnail</th>
                  <th className="pb-3 px-4">Dimensi</th>
                  <th className="pb-3 px-4">Format</th>
                  <th className="pb-3 px-4 text-right">Ukuran</th>
                  <th className="pb-3 pl-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm">
                {video.thumbnails.map((thumb) => {
                  const key = `thumb-${thumb.quality}`;
                  const isBusy = downloadingKey === key;
                  return (
                    <tr
                      key={thumb.quality}
                      className="hover:bg-zinc-50/80 transition-colors"
                    >
                      <td className="py-3.5 pr-4 font-medium text-zinc-950">
                        {thumb.label}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 tabular-nums whitespace-nowrap">
                        {thumb.width} × {thumb.height}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-600 uppercase">
                        JPG
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 text-right tabular-nums whitespace-nowrap">
                        {formatBytes(thumb.sizeBytes)}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          disabled={downloadingKey !== null}
                          onClick={() => triggerThumbnailDownload(thumb)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-zinc-950 hover:bg-[#E11D48] disabled:bg-zinc-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                        >
                          {isBusy ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Mengunduh</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-3.5 h-3.5" />
                              <span>Unduh JPG</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : activeTab === 'video' && video.videoFormats.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500">
                  <th className="pb-3 pr-4">Kualitas</th>
                  <th className="pb-3 px-4">Kontainer</th>
                  <th className="pb-3 px-4">Keterangan</th>
                  <th className="pb-3 px-4 text-right">Perkiraan Ukuran</th>
                  <th className="pb-3 pl-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm">
                {video.videoFormats.map((fmt) => {
                  const key = `${fmt.mode}-${fmt.itag}`;
                  const isBusy = downloadingKey === key;
                  return (
                    <tr key={key} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="py-3.5 pr-4 font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                        {fmt.qualityLabel}
                        {fmt.fps && fmt.fps >= 50 ? ` · ${fmt.fps}fps` : ''}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs uppercase text-zinc-600">
                        {fmt.container}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-600">
                        {fmt.needsMux
                          ? 'Video HD + Audio (digabung server)'
                          : 'Video + Audio langsung'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 text-right tabular-nums whitespace-nowrap">
                        {formatBytes(fmt.contentLength)}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          disabled={downloadingKey !== null}
                          onClick={() => triggerStreamDownload(fmt)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E11D48] hover:bg-[#BE123C] disabled:bg-zinc-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                        >
                          {isBusy ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Menyiapkan</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-3.5 h-3.5" />
                              <span>Unduh</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : activeTab === 'audio' && video.audioFormats.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500">
                  <th className="pb-3 pr-4">Bitrate / Kualitas</th>
                  <th className="pb-3 px-4">Format</th>
                  <th className="pb-3 px-4">Codec</th>
                  <th className="pb-3 px-4 text-right">Perkiraan Ukuran</th>
                  <th className="pb-3 pl-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm">
                {video.audioFormats.map((fmt) => {
                  const key = `${fmt.mode}-${fmt.itag}`;
                  const isBusy = downloadingKey === key;
                  return (
                    <tr key={key} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="py-3.5 pr-4 font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                        {fmt.qualityLabel}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs uppercase text-zinc-600">
                        {fmt.container}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-zinc-500">
                        {fmt.codecs}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 text-right tabular-nums whitespace-nowrap">
                        {formatBytes(fmt.contentLength)}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          disabled={downloadingKey !== null}
                          onClick={() => triggerStreamDownload(fmt)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E11D48] hover:bg-[#BE123C] disabled:bg-zinc-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                        >
                          {isBusy ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Memproses</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-3.5 h-3.5" />
                              <span>Unduh</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-zinc-200">
              <div className="space-y-1.5 max-w-2xl">
                <h3 className="text-sm font-semibold text-zinc-950">
                  Aliran {activeTab === 'video' ? 'video' : 'audio'} langsung sedang dibatasi YouTube
                </h3>
                <p className="text-sm leading-relaxed text-zinc-600">
                  {video.streamMessage ||
                    'YouTube meminta verifikasi tambahan dari IP server ini untuk mengunduh aliran media secara langsung. Anda tetap dapat mengunduh thumbnail resmi atau menggunakan perintah yt-dlp di bawah ini pada komputer lokal.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('thumbnail')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Lihat Thumbnail</span>
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-700">
                <Terminal className="w-3.5 h-3.5 text-zinc-500" />
                <span>Opsi cepat di komputer Anda (menggunakan yt-dlp)</span>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    id: 'cmd-video',
                    label: 'Video MP4 kualitas terbaik',
                    cmd: ytDlpVideoCmd,
                  },
                  {
                    id: 'cmd-audio',
                    label: 'Audio MP3 192 kbps',
                    cmd: ytDlpAudioCmd,
                  },
                ].map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 px-4 bg-zinc-50 border border-zinc-200 rounded-lg"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs font-medium text-zinc-500">
                        {entry.label}
                      </div>
                      <code className="block font-mono text-xs text-zinc-900 overflow-x-auto whitespace-nowrap">
                        {entry.cmd}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyCommand(entry.id, entry.cmd)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-800 bg-white border border-zinc-200 hover:border-zinc-300 rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
                    >
                      {copiedCmd === entry.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
