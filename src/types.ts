export type ThumbnailQualityKey =
  | 'maxresdefault'
  | 'sddefault'
  | 'hqdefault'
  | 'mqdefault'
  | 'default';

export interface ThumbnailOption {
  quality: ThumbnailQualityKey;
  label: string;
  width: number;
  height: number;
  url: string;
  sizeBytes: number | null;
}

export interface MediaFormatOption {
  itag: number;
  mode: 'video' | 'audio' | 'mp3';
  container: string;
  qualityLabel: string;
  codecs: string;
  hasVideo: boolean;
  hasAudio: boolean;
  needsMux: boolean;
  fps: number | null;
  audioBitrate: number | null;
  contentLength: number | null;
  isLive: boolean;
}

export type StreamStatus = 'available' | 'restricted';

export interface VideoInfoResponse {
  id: string;
  url: string;
  title: string;
  authorName: string;
  authorUrl: string | null;
  durationSeconds: number | null;
  viewCount: number | null;
  viewCountText: string | null;
  publishDateText: string | null;
  isLive: boolean;
  streamStatus: StreamStatus;
  streamMessage: string | null;
  ffmpegAvailable: boolean;
  thumbnails: ThumbnailOption[];
  videoFormats: MediaFormatOption[];
  audioFormats: MediaFormatOption[];
}

export interface HistoryItem {
  id: string;
  url: string;
  title: string;
  authorName: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  lastAction: 'lookup' | 'video' | 'audio' | 'thumbnail';
  lastFormatLabel: string;
  timestamp: number;
}
