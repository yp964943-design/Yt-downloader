import { useState, useMemo } from 'react';
import { ArrowUpRight, Search, Trash2 } from 'lucide-react';
import type { HistoryItem } from '../types';
import { formatDuration, formatRelativeTime } from '../utils/formatters';

type HistoryFilter = 'all' | 'video' | 'audio' | 'thumbnail';

interface HistorySectionProps {
  items: HistoryItem[];
  onSelectUrl: (url: string) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
}

const ACTION_LABELS: Record<HistoryItem['lastAction'], string> = {
  lookup: 'Diperiksa',
  video: 'Video',
  audio: 'Audio',
  thumbnail: 'Thumbnail',
};

export function HistorySection({
  items,
  onSelectUrl,
  onRemoveItem,
  onClearAll,
}: HistorySectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && item.lastAction !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, filter]);

  return (
    <section id="riwayat" className="scroll-mt-24 pt-12 border-t border-zinc-200">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Riwayat terbaru
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Disimpan secara lokal di browser Anda untuk akses ulang cepat.
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <span className="text-xs text-zinc-600 mr-1">Hapus semua?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="px-3 py-2 text-xs font-semibold text-white bg-[#E11D48] hover:bg-[#BE123C] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
                >
                  Ya, hapus
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-2 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
                >
                  Batal
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Riwayat</span>
              </button>
            )}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="py-12 px-6 border border-dashed border-zinc-300 rounded-xl text-center">
          <p className="text-sm font-medium text-zinc-800">
            Belum ada riwayat pemeriksaan atau unduhan.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Video yang Anda periksa akan muncul di sini agar mudah dibuka kembali.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau kanal..."
                aria-label="Cari riwayat video"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#E11D48]/30 focus:border-[#E11D48]"
              />
            </div>

            <div className="inline-flex items-center p-1 bg-zinc-100 rounded-lg gap-1 overflow-x-auto max-w-full">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'video', label: 'Video' },
                  { id: 'audio', label: 'Audio' },
                  { id: 'thumbnail', label: 'Thumbnail' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[32px] ${
                    filter === tab.id
                      ? 'bg-white text-zinc-950 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-zinc-500 border-y border-zinc-200">
              Tidak ada entri yang cocok dengan filter saat ini.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 border-y border-zinc-200 bg-white">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="py-3.5 px-4 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-zinc-50/70 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectUrl(item.url)}
                    className="flex items-center gap-3.5 flex-1 min-w-0 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] rounded-md"
                  >
                    <div className="w-20 aspect-video rounded-md overflow-hidden bg-zinc-200 shrink-0">
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-semibold text-zinc-950 truncate group-hover:text-[#E11D48] transition-colors">
                        {item.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                        <span className="truncate max-w-[180px]">{item.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ACTION_LABELS[item.lastAction]}</span>
                        {item.lastFormatLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {item.lastFormatLabel}
                            </span>
                          </>
                        )}
                        {item.durationSeconds ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatDuration(item.durationSeconds)}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-[94px] sm:pl-0">
                    <span className="text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                      {formatRelativeTime(item.timestamp)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectUrl(item.url)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:text-[#E11D48] transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
                    >
                      <span>Buka</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`Hapus ${item.title} dari riwayat`}
                      className="p-2 text-zinc-400 hover:text-zinc-900 rounded-md transition-colors shrink-0 min-h-[34px] min-w-[34px] flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
