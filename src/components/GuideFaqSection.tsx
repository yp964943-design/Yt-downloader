import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const STEPS = [
  {
    number: '01.',
    title: 'Salin tautan video YouTube',
    body: 'Ambil URL dari bilah alamat browser atau tombol Bagikan di aplikasi YouTube. Mendukung tautan watch, youtu.be, Shorts, hingga YouTube Music.',
  },
  {
    number: '02.',
    title: 'Periksa format & resolusi',
    body: 'Tempel tautan ke kolom di atas lalu tekan Periksa Video. Pilih tab Video (MP4), Audio (MP3/M4A), atau Thumbnail sesuai kebutuhan Anda.',
  },
  {
    number: '03.',
    title: 'Simpan langsung ke perangkat',
    body: 'Klik Unduh pada baris kualitas yang diinginkan. File akan langsung dialirkan ke browser tanpa perlu memasang ekstensi tambahan.',
  },
];

const FAQ_ITEMS = [
  {
    question: 'Format tautan YouTube apa saja yang didukung?',
    answer:
      'Anda dapat menempelkan tautan standar (youtube.com/watch?v=...), tautan pendek (youtu.be/...), YouTube Shorts (youtube.com/shorts/...), YouTube Music (music.youtube.com/watch?v=...), atau langsung 11 karakter ID videonya.',
  },
  {
    question: 'Mengapa terkadang aliran video/audio dibatasi oleh YouTube?',
    answer:
      'YouTube secara berkala menerapkan verifikasi anti-bot pada alamat IP server cloud. Saat pembatasan ini aktif, UnduhTube tetap menampilkan metadata resmi, pratinjau pemutar, unduhan thumbnail berbagai resolusi, serta perintah yt-dlp siap salin untuk komputer Anda.',
  },
  {
    question: 'Apakah riwayat unduhan saya disimpan di server?',
    answer:
      'Tidak. Daftar riwayat video yang pernah Anda periksa atau unduh hanya disimpan secara lokal di browser Anda (localStorage) dan dapat dihapus kapan saja melalui tombol Hapus Riwayat.',
  },
  {
    question: 'Bagaimana dengan kualitas HD (1080p) atau konversi MP3?',
    answer:
      'Saat aliran langsung tersedia dan server memiliki ffmpeg, UnduhTube otomatis menggabungkan trek video resolusi tinggi dengan audio terbaik ke format MP4, serta menyediakan konversi langsung ke MP3 192 kbps.',
  },
];

export function GuideFaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-20">
      <section id="panduan" className="scroll-mt-24 pt-12 border-t border-zinc-200">
        <div className="max-w-xl mb-10">
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-950">
            Cara menggunakan
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">
            Tiga langkah ringkas untuk memeriksa detail video dan menyimpan berkas media.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          {STEPS.map((step) => (
            <div key={step.number} className="space-y-2.5">
              <span className="font-mono text-xs font-medium text-[#E11D48] tabular-nums">
                {step.number}
              </span>
              <h3 className="text-base font-semibold text-zinc-950">{step.title}</h3>
              <p className="text-sm leading-relaxed text-zinc-600">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="scroll-mt-24 pt-12 border-t border-zinc-200">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-950">
              Pertanyaan umum
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600">
              Penjelasan singkat mengenai format yang didukung, privasi, dan keterbatasan akses YouTube.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-zinc-200 border-y border-zinc-200">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] focus-visible:ring-offset-2 rounded-sm"
                  >
                    <span className="text-sm font-semibold text-zinc-950">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-zinc-500 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-zinc-950' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-5 pr-8 text-sm leading-relaxed text-zinc-600">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
