import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Ytdl, parseVideoId, type VideoFormat } from '@distube/ytdl-core';
import type {
  MediaFormatOption,
  ThumbnailOption,
  ThumbnailQualityKey,
  VideoInfoResponse,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const THUMBNAIL_PRESETS: ReadonlyArray<{
  quality: ThumbnailQualityKey;
  label: string;
  width: number;
  height: number;
}> = [
  { quality: 'maxresdefault', label: 'Full HD (Maxres)', width: 1280, height: 720 },
  { quality: 'sddefault', label: 'Standard HD (SD)', width: 640, height: 480 },
  { quality: 'hqdefault', label: 'Tinggi (HQ)', width: 480, height: 360 },
  { quality: 'mqdefault', label: 'Sedang (MQ)', width: 320, height: 180 },
  { quality: 'default', label: 'Kecil (Default)', width: 120, height: 90 },
];

const ALLOWED_THUMBNAIL_QUALITIES = new Set<ThumbnailQualityKey>(
  THUMBNAIL_PRESETS.map((item) => item.quality)
);

function detectFfmpeg(): boolean {
  try {
    const check = spawnSync('ffmpeg', ['-version'], {
      stdio: 'ignore',
      shell: false,
      timeout: 3000,
    });
    return check.status === 0;
  } catch {
    return false;
  }
}

const FFMPEG_AVAILABLE = detectFfmpeg();
const YOUTUBE_COOKIE = (process.env.YOUTUBE_COOKIES || '').trim() || undefined;

const ytdl = new Ytdl(
  YOUTUBE_COOKIE
    ? { cookie: YOUTUBE_COOKIE, timeoutMs: 25000 }
    : { timeoutMs: 20000 }
);

function extractSafeVideoId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 500) {
    return null;
  }

  if (VIDEO_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return null;
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(hostname)) {
    return null;
  }

  try {
    const id = parseVideoId(parsedUrl.toString());
    if (id && VIDEO_ID_REGEX.test(id)) {
      return id;
    }
  } catch {
    // Fall through to manual path checks
  }

  if (hostname === 'youtu.be') {
    const seg = parsedUrl.pathname.split('/').filter(Boolean)[0];
    if (seg && VIDEO_ID_REGEX.test(seg)) return seg;
  }

  const vParam = parsedUrl.searchParams.get('v');
  if (vParam && VIDEO_ID_REGEX.test(vParam)) return vParam;

  const segments = parsedUrl.pathname.split('/').filter(Boolean);
  if (
    segments.length >= 2 &&
    (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live') &&
    VIDEO_ID_REGEX.test(segments[1])
  ) {
    return segments[1];
  }

  return null;
}

function canonicalWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'video-youtube';
}

function buildContentDisposition(fileName: string): string {
  const ascii = sanitizeFileName(fileName);
  const encoded = encodeURIComponent(ascii);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

function formatNumberToIndonesian(n: number | null): string | null {
  if (n === null || !Number.isFinite(n)) return null;
  return `${new Intl.NumberFormat('id-ID').format(n)} tayangan`;
}

function safeHttpsUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchVerifiedThumbnails(videoId: string): Promise<ThumbnailOption[]> {
  const results = await Promise.all(
    THUMBNAIL_PRESETS.map(async (preset): Promise<ThumbnailOption | null> => {
      const targetUrl = `https://i.ytimg.com/vi/${videoId}/${preset.quality}.jpg`;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const res = await fetch(targetUrl, {
          method: 'HEAD',
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (!res.ok) return null;
        const rawLen = res.headers.get('content-length');
        const sizeBytes = rawLen ? Number.parseInt(rawLen, 10) : null;
        if (sizeBytes !== null && sizeBytes < 1200) return null;

        return {
          quality: preset.quality,
          label: preset.label,
          width: preset.width,
          height: preset.height,
          url: targetUrl,
          sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : null,
        };
      } catch {
        return null;
      }
    })
  );

  const valid = results.filter((item): item is ThumbnailOption => item !== null);
  if (valid.length === 0) {
    return [
      {
        quality: 'hqdefault',
        label: 'Tinggi (HQ)',
        width: 480,
        height: 360,
        url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        sizeBytes: null,
      },
    ];
  }
  return valid;
}

interface FallbackMeta {
  title: string;
  authorName: string;
  authorUrl: string | null;
  viewCountText: string | null;
  publishDateText: string | null;
}

async function fetchOembedAndPageMeta(videoId: string): Promise<FallbackMeta> {
  const watchUrl = canonicalWatchUrl(videoId);
  let title = `Video YouTube (${videoId})`;
  let authorName = 'Kanal YouTube';
  let authorUrl: string | null = null;
  let viewCountText: string | null = null;
  let publishDateText: string | null = null;

  const oembedPromise = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
      const res = await fetch(endpoint, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return;
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        author_url?: string;
      };
      if (typeof data.title === 'string' && data.title.trim()) {
        title = data.title.trim();
      }
      if (typeof data.author_name === 'string' && data.author_name.trim()) {
        authorName = data.author_name.trim();
      }
      authorUrl = safeHttpsUrl(data.author_url);
    } catch {
      // Ignore network hiccup for optional oEmbed
    }
  })();

  const pageMetaPromise = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(watchUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return;
      const html = await res.text();
      const dataMatch = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
      if (!dataMatch) return;
      const rawData = dataMatch[1];

      const viewMatch = rawData.match(
        /"videoViewCountRenderer":\{"viewCount":\{"simpleText":"([^"]+)"/
      );
      if (viewMatch?.[1]) {
        viewCountText = viewMatch[1];
      }

      const dateMatch = rawData.match(/"dateText":\{"simpleText":"([^"]+)"/);
      if (dateMatch?.[1]) {
        publishDateText = dateMatch[1];
      }
    } catch {
      // Ignore optional watch page metadata error
    }
  })();

  await Promise.all([oembedPromise, pageMetaPromise]);
  return { title, authorName, authorUrl, viewCountText, publishDateText };
}

function summarizeFormats(formats: readonly VideoFormat[]): {
  videoFormats: MediaFormatOption[];
  audioFormats: MediaFormatOption[];
} {
  const usable = formats.filter((f) => !f.isDrm && !f.isOtf && !f.isHLS);

  const seenVideoKeys = new Set<string>();
  const videoFormats: MediaFormatOption[] = [];

  const videoCandidates = usable
    .filter((f) => f.hasVideo)
    .sort((a, b) => {
      const hDiff = (b.height ?? 0) - (a.height ?? 0);
      if (hDiff !== 0) return hDiff;
      const fpsDiff = (b.fps ?? 0) - (a.fps ?? 0);
      if (fpsDiff !== 0) return fpsDiff;
      const mp4A = a.container === 'mp4' ? 1 : 0;
      const mp4B = b.container === 'mp4' ? 1 : 0;
      if (mp4B !== mp4A) return mp4B - mp4A;
      return (b.hasAudio ? 1 : 0) - (a.hasAudio ? 1 : 0);
    });

  for (const f of videoCandidates) {
    if (!f.hasAudio && !FFMPEG_AVAILABLE) continue;
    const height = f.height ?? 0;
    if (height === 0 && !f.qualityLabel) continue;
    const label = f.qualityLabel || `${height}p`;
    const key = `${label}-${f.container}-${f.hasAudio ? 'mux' : 'adp'}`;
    if (seenVideoKeys.has(key)) continue;
    seenVideoKeys.add(key);

    videoFormats.push({
      itag: f.itag,
      mode: 'video',
      container: f.container || 'mp4',
      qualityLabel: label,
      codecs: f.videoCodec || f.codecs || 'video',
      hasVideo: true,
      hasAudio: f.hasAudio,
      needsMux: !f.hasAudio,
      fps: f.fps ?? null,
      audioBitrate: f.audioBitrate ?? null,
      contentLength: typeof f.contentLength === 'number' ? f.contentLength : null,
      isLive: f.isLive,
    });
  }

  const seenAudioKeys = new Set<string>();
  const audioFormats: MediaFormatOption[] = [];
  const audioCandidates = usable
    .filter((f) => f.hasAudio && !f.hasVideo)
    .sort((a, b) => (b.audioBitrate ?? 0) - (a.audioBitrate ?? 0));

  for (const f of audioCandidates) {
    const kbps = f.audioBitrate ?? 0;
    const key = `${f.container}-${kbps}`;
    if (seenAudioKeys.has(key)) continue;
    seenAudioKeys.add(key);

    audioFormats.push({
      itag: f.itag,
      mode: 'audio',
      container: f.container || 'm4a',
      qualityLabel: kbps ? `${kbps} kbps` : 'Audio Standar',
      codecs: f.audioCodec || f.codecs || 'audio',
      hasVideo: false,
      hasAudio: true,
      needsMux: false,
      fps: null,
      audioBitrate: kbps || null,
      contentLength: typeof f.contentLength === 'number' ? f.contentLength : null,
      isLive: f.isLive,
    });
  }

  if (FFMPEG_AVAILABLE && audioCandidates.length > 0) {
    const bestAudio = audioCandidates[0];
    audioFormats.unshift({
      itag: bestAudio.itag,
      mode: 'mp3',
      container: 'mp3',
      qualityLabel: 'MP3 · 192 kbps',
      codecs: 'libmp3lame',
      hasVideo: false,
      hasAudio: true,
      needsMux: false,
      fps: null,
      audioBitrate: 192,
      contentLength: null,
      isLive: bestAudio.isLive,
    });
  }

  return { videoFormats, audioFormats };
}

function humanizeStreamError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (
    lower.includes('login_required') ||
    lower.includes('not a bot') ||
    lower.includes('player_solve_failed') ||
    lower.includes('bot')
  ) {
    return 'YouTube saat ini membatasi akses aliran video/audio langsung dari IP server ini (meminta verifikasi bot). Informasi video dan unduhan thumbnail tetap tersedia penuh.';
  }
  if (lower.includes('age') || lower.includes('sign in')) {
    return 'Video ini memiliki batasan usia atau memerlukan login akun YouTube untuk aliran langsung.';
  }
  if (lower.includes('private') || lower.includes('unavailable')) {
    return 'Video ini bersifat pribadi atau tidak tersedia untuk diambil alirannya.';
  }
  return 'Aliran video/audio langsung sedang tidak dapat diambil dari server ini. Anda tetap dapat mengunduh thumbnail resmi atau menyalin perintah yt-dlp.';
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      ffmpegAvailable: FFMPEG_AVAILABLE,
      cookiesConfigured: Boolean(YOUTUBE_COOKIE),
    });
  });

  app.get('/api/info', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const videoId = extractSafeVideoId(rawUrl);
    if (!videoId) {
      res.status(400).json({
        error:
          'Tautan YouTube tidak valid. Gunakan format seperti youtube.com/watch?v=..., youtu.be/..., atau youtube.com/shorts/...',
      });
      return;
    }

    const watchUrl = canonicalWatchUrl(videoId);
    const thumbnailsPromise = fetchVerifiedThumbnails(videoId);

    try {
      const info = await ytdl.getInfo(watchUrl);
      const { videoFormats, audioFormats } = summarizeFormats(info.formats);
      const thumbnails = await thumbnailsPromise;

      const payload: VideoInfoResponse = {
        id: info.videoDetails.id || videoId,
        url: watchUrl,
        title: info.videoDetails.title || `Video YouTube (${videoId})`,
        authorName: info.videoDetails.author?.name || 'Kanal YouTube',
        authorUrl: safeHttpsUrl(info.videoDetails.author?.url),
        durationSeconds: Number.isFinite(info.videoDetails.lengthSeconds)
          ? info.videoDetails.lengthSeconds
          : null,
        viewCount:
          typeof info.videoDetails.viewCount === 'number'
            ? info.videoDetails.viewCount
            : null,
        viewCountText: formatNumberToIndonesian(
          typeof info.videoDetails.viewCount === 'number'
            ? info.videoDetails.viewCount
            : null
        ),
        publishDateText: info.videoDetails.publishDate || info.videoDetails.uploadDate || null,
        isLive: Boolean(info.videoDetails.isLive),
        streamStatus:
          videoFormats.length > 0 || audioFormats.length > 0
            ? 'available'
            : 'restricted',
        streamMessage:
          videoFormats.length > 0 || audioFormats.length > 0
            ? null
            : 'Tidak ditemukan format unduhan yang kompatibel untuk video ini.',
        ffmpegAvailable: FFMPEG_AVAILABLE,
        thumbnails,
        videoFormats,
        audioFormats,
      };

      res.json(payload);
    } catch (err) {
      const [meta, thumbnails] = await Promise.all([
        fetchOembedAndPageMeta(videoId),
        thumbnailsPromise,
      ]);

      const payload: VideoInfoResponse = {
        id: videoId,
        url: watchUrl,
        title: meta.title,
        authorName: meta.authorName,
        authorUrl: meta.authorUrl,
        durationSeconds: null,
        viewCount: null,
        viewCountText: meta.viewCountText,
        publishDateText: meta.publishDateText,
        isLive: false,
        streamStatus: 'restricted',
        streamMessage: humanizeStreamError(err),
        ffmpegAvailable: FFMPEG_AVAILABLE,
        thumbnails,
        videoFormats: [],
        audioFormats: [],
      };

      res.json(payload);
    }
  });

  app.get('/api/thumbnail', async (req: Request, res: Response) => {
    const rawId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    const rawQuality =
      typeof req.query.quality === 'string' ? req.query.quality.trim() : 'hqdefault';
    const rawTitle = typeof req.query.title === 'string' ? req.query.title : 'thumbnail';

    if (!VIDEO_ID_REGEX.test(rawId)) {
      res.status(400).json({ error: 'ID video tidak valid.' });
      return;
    }

    const quality = rawQuality as ThumbnailQualityKey;
    if (!ALLOWED_THUMBNAIL_QUALITIES.has(quality)) {
      res.status(400).json({ error: 'Kualitas thumbnail tidak valid.' });
      return;
    }

    const targetUrl = `https://i.ytimg.com/vi/${rawId}/${quality}.jpg`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl, { signal: controller.signal });
      clearTimeout(timer);

      if (!upstream.ok) {
        res.status(404).json({ error: 'Thumbnail resolusi ini tidak tersedia.' });
        return;
      }

      const fileName = `${sanitizeFileName(rawTitle)}-${quality}.jpg`;
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Disposition', buildContentDisposition(fileName));
      const contentLen = upstream.headers.get('content-length');
      if (contentLen) res.setHeader('Content-Length', contentLen);

      const arrayBuffer = await upstream.arrayBuffer();
      res.send(Buffer.from(arrayBuffer));
    } catch {
      res.status(502).json({ error: 'Gagal mengambil thumbnail dari YouTube.' });
    }
  });

  app.get('/api/download', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const rawItag = typeof req.query.itag === 'string' ? req.query.itag : '';
    const mode = typeof req.query.mode === 'string' ? req.query.mode : 'video';

    const videoId = extractSafeVideoId(rawUrl);
    if (!videoId) {
      res.status(400).json({ error: 'Tautan YouTube tidak valid.' });
      return;
    }

    const itag = Number.parseInt(rawItag, 10);
    if (!Number.isInteger(itag) || itag <= 0) {
      res.status(400).json({ error: 'Format (itag) tidak valid.' });
      return;
    }

    if (mode !== 'video' && mode !== 'audio' && mode !== 'mp3') {
      res.status(400).json({ error: 'Mode unduhan tidak valid.' });
      return;
    }

    const abortController = new AbortController();
    const cleanupTasks: Array<() => void> = [];
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
        for (const fn of cleanupTasks) fn();
      }
    });

    try {
      const info = await ytdl.getInfo(canonicalWatchUrl(videoId), {
        signal: abortController.signal,
      });
      const selectedFormat = info.formats.find((f) => f.itag === itag && !f.isDrm && !f.isOtf);
      if (!selectedFormat) {
        res.status(404).json({ error: 'Format yang dipilih sudah tidak tersedia.' });
        return;
      }

      const safeTitle = sanitizeFileName(info.videoDetails.title || videoId);

      if (mode === 'mp3') {
        if (!FFMPEG_AVAILABLE) {
          res.status(501).json({ error: 'Konversi MP3 membutuhkan ffmpeg di server.' });
          return;
        }

        const audioStream = ytdl.download(info, {
          format: selectedFormat,
          signal: abortController.signal,
        });

        const ffmpegProc = spawn(
          'ffmpeg',
          [
            '-hide_banner',
            '-loglevel',
            'error',
            '-i',
            'pipe:0',
            '-vn',
            '-codec:a',
            'libmp3lame',
            '-b:a',
            '192k',
            '-f',
            'mp3',
            'pipe:1',
          ],
          { shell: false, stdio: ['pipe', 'pipe', 'ignore'] }
        );

        cleanupTasks.push(() => {
          audioStream.destroy();
          if (!ffmpegProc.killed) ffmpegProc.kill('SIGKILL');
        });

        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Disposition', buildContentDisposition(`${safeTitle}.mp3`));

        audioStream.on('error', () => {
          if (!ffmpegProc.killed) ffmpegProc.kill('SIGKILL');
          if (!res.headersSent) res.status(502).end('Gagal membaca aliran audio.');
          else res.end();
        });

        ffmpegProc.on('error', () => {
          audioStream.destroy();
          if (!res.headersSent) res.status(500).end('Gagal memproses konversi MP3.');
          else res.end();
        });

        audioStream.pipe(ffmpegProc.stdin);
        ffmpegProc.stdout.pipe(res);
        return;
      }

      if (mode === 'video' && selectedFormat.hasVideo && !selectedFormat.hasAudio) {
        if (!FFMPEG_AVAILABLE) {
          res.status(501).json({ error: 'Penggabungan video HD membutuhkan ffmpeg di server.' });
          return;
        }

        const bestAudio = info.formats
          .filter((f) => f.hasAudio && !f.hasVideo && !f.isDrm && !f.isOtf)
          .sort((a, b) => (b.audioBitrate ?? 0) - (a.audioBitrate ?? 0))[0];

        if (!bestAudio) {
          res.status(404).json({ error: 'Track audio pendamping tidak ditemukan.' });
          return;
        }

        const videoStream = ytdl.download(info, {
          format: selectedFormat,
          signal: abortController.signal,
        });
        const audioStream = ytdl.download(info, {
          format: bestAudio,
          signal: abortController.signal,
        });

        const ffmpegProc = spawn(
          'ffmpeg',
          [
            '-hide_banner',
            '-loglevel',
            'error',
            '-i',
            'pipe:3',
            '-i',
            'pipe:4',
            '-c:v',
            'copy',
            '-c:a',
            'aac',
            '-movflags',
            'frag_keyframe+empty_moov',
            '-f',
            'mp4',
            'pipe:1',
          ],
          { shell: false, stdio: ['ignore', 'pipe', 'ignore', 'pipe', 'pipe'] }
        );

        cleanupTasks.push(() => {
          videoStream.destroy();
          audioStream.destroy();
          if (!ffmpegProc.killed) ffmpegProc.kill('SIGKILL');
        });

        const pipe3 = ffmpegProc.stdio[3] as NodeJS.WritableStream | null;
        const pipe4 = ffmpegProc.stdio[4] as NodeJS.WritableStream | null;
        if (!pipe3 || !pipe4) {
          videoStream.destroy();
          audioStream.destroy();
          ffmpegProc.kill('SIGKILL');
          res.status(500).json({ error: 'Gagal menyiapkan stream penggabungan.' });
          return;
        }

        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader(
          'Content-Disposition',
          buildContentDisposition(`${safeTitle}-${selectedFormat.qualityLabel || 'hd'}.mp4`)
        );

        videoStream.on('error', () => {
          if (!ffmpegProc.killed) ffmpegProc.kill('SIGKILL');
          res.end();
        });
        audioStream.on('error', () => {
          if (!ffmpegProc.killed) ffmpegProc.kill('SIGKILL');
          res.end();
        });

        videoStream.pipe(pipe3);
        audioStream.pipe(pipe4);
        ffmpegProc.stdout?.pipe(res);
        return;
      }

      const ext = selectedFormat.container || (mode === 'audio' ? 'm4a' : 'mp4');
      const mimeBase =
        selectedFormat.mimeType?.split(';')[0]?.trim() ||
        (mode === 'audio' ? 'audio/mp4' : 'video/mp4');

      res.setHeader('Content-Type', mimeBase);
      res.setHeader(
        'Content-Disposition',
        buildContentDisposition(
          `${safeTitle}${selectedFormat.qualityLabel ? `-${selectedFormat.qualityLabel}` : ''}.${ext}`
        )
      );
      if (typeof selectedFormat.contentLength === 'number' && selectedFormat.contentLength > 0) {
        res.setHeader('Content-Length', String(selectedFormat.contentLength));
      }

      const mediaStream = ytdl.download(info, {
        format: selectedFormat,
        signal: abortController.signal,
      });

      cleanupTasks.push(() => {
        mediaStream.destroy();
      });

      mediaStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).json({ error: 'Gagal mengalirkan file media dari YouTube.' });
        } else {
          res.end();
        }
      });

      mediaStream.pipe(res);
    } catch (err) {
      if (!res.headersSent) {
        res.status(502).json({ error: humanizeStreamError(err) });
      } else {
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number.parseInt(process.env.PORT || '3000', 10);
  app.listen(port, '0.0.0.0', () => {
    console.log(`UnduhTube server berjalan di http://localhost:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Gagal memulai server:', err);
  process.exit(1);
});
