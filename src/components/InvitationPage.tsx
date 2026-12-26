import { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Gift,
  Heart,
  MapPin,
  MessageSquareHeart,
  QrCode,
  Radio,
  Send,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import QRCode from 'qrcode';
import {
  fetchFromGoogleSheet,
  getGuestFromUrl,
  loadLocalCommands,
  loadLocalWishes,
  postToGoogleSheet,
  saveLocalWishes,
} from '../services/storage';
import type {
  AttendanceStatus,
  InvitationConfig,
  LiveCommand,
  RsvpWish,
} from '../types/invitation';

interface InvitationPageProps {
  config: InvitationConfig;
  onOpenAdmin: () => void;
  onToast: (msg: string) => void;
}

export function InvitationPage({ config, onOpenAdmin, onToast }: InvitationPageProps) {
  const shouldReduceMotion = useReducedMotion();
  const guest = getGuestFromUrl();

  const [opened, setOpened] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  // RSVP & Live Wishes + Live Command state
  const [wishes, setWishes] = useState<RsvpWish[]>(() => loadLocalWishes());
  const [liveCommands, setLiveCommands] = useState<LiveCommand[]>(() => loadLocalCommands());
  const [lastSync, setLastSync] = useState<string>('');
  const [rsvpNama, setRsvpNama] = useState(guest.isPersonalized ? guest.name : '');
  const [rsvpKehadiran, setRsvpKehadiran] = useState<AttendanceStatus>('hadir');
  const [rsvpJumlah, setRsvpJumlah] = useState(1);
  const [rsvpPesan, setRsvpPesan] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Generate QR Code lokal (tanpa API eksternal)
  useEffect(() => {
    const targetUrl = config.acara.gmapsBarcode.url || config.acara.akad.googleMapsUrl;
    if (!targetUrl) return;
    QRCode.toDataURL(targetUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#261911', light: '#fffdf8' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [config.acara.gmapsBarcode.url, config.acara.akad.googleMapsUrl]);

  // Countdown timer
  useEffect(() => {
    const update = () => {
      const target = new Date(config.countdownTarget).getTime();
      const diff = Math.max(0, target - Date.now());
      setCountdown({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / (1000 * 60)) % 60),
        seconds: Math.floor((diff / 1000) % 60),
      });
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [config.countdownTarget]);

  // Live Google Sheets Sync (wishes + live commands)
  useEffect(() => {
    const url = config.rsvp.googleSheetUrl.trim();
    if (!url) return;

    let active = true;
    const sync = async () => {
      const res = await fetchFromGoogleSheet(url);
      if (!active || !res.ok) return;

      const local = loadLocalWishes();
      const map = new Map<string, RsvpWish>();
      [...res.wishes, ...local].forEach((w) => {
        const key = `${w.nama.toLowerCase()}_${w.waktu}_${w.pesan}`;
        if (!map.has(key)) map.set(key, w);
      });
      const merged = Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
      saveLocalWishes(merged);
      setWishes(merged);

      if (res.commands.length > 0) {
        setLiveCommands(res.commands.filter((c) => c.active));
      }
      setLastSync(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    };

    sync();
    const pollMs = Math.max(10, config.rsvp.livePollSeconds || 20) * 1000;
    const interval = window.setInterval(sync, pollMs);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [config.rsvp.googleSheetUrl, config.rsvp.livePollSeconds]);

  // Simple WebAudio Gamelan Slendro synth
  useEffect(() => {
    if (!audioPlaying) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    let step = 0;

    const playNote = () => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = notes[step % notes.length];
      step += 1;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 1.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.45);
    };

    playNote();
    const id = window.setInterval(playNote, 950);
    return () => {
      window.clearInterval(id);
      ctx.close().catch(() => {});
    };
  }, [audioPlaying]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} berhasil disalin!`);
    } catch {
      onToast(`Salin manual: ${text}`);
    }
  };

  const buildGcalLink = (cal: InvitationConfig['acara']['akad']['calendar']) => {
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: cal.title,
      details: cal.description,
      location: cal.location,
      dates: `${cal.startDate}/${cal.endDate}`,
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  };

  const handleRsvpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const now = new Date();
    const waktu =
      now.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' WIB';

    const newWish: RsvpWish = {
      id: `wish_${Date.now()}`,
      nama: rsvpNama.trim() || 'Tamu Undangan',
      kehadiran: rsvpKehadiran,
      jumlah: Number(rsvpJumlah) || 1,
      pesan:
        rsvpPesan.trim() ||
        'Sugeng menempuh hidup baru, mugi tansah langgeng lan binarung kabagyan.',
      waktu,
      timestamp: now.getTime(),
      source: 'local',
    };

    const nextWishes = [newWish, ...wishes];
    setWishes(nextWishes);
    saveLocalWishes(nextWishes);

    if (config.rsvp.googleSheetUrl.trim()) {
      await postToGoogleSheet(config.rsvp.googleSheetUrl, {
        action: 'add_rsvp',
        ...newWish,
      });
    }

    onToast('Matur nuwun, konfirmasi & doa restu Anda tercatat!');
    setRsvpPesan('');
    setSubmitting(false);

    // Opsi buka WhatsApp jika nomor tersedia
    const rawWa = config.rsvp.whatsappNumber.replace(/[^0-9]/g, '');
    if (rawWa) {
      const waNum = rawWa.startsWith('0') ? `62${rawWa.slice(1)}` : rawWa;
      const msg = `*KONFIRMASI KEHADIRAN (RSVP)*%0A*Nama:* ${encodeURIComponent(
        newWish.nama
      )}%0A*Status:* ${encodeURIComponent(newWish.kehadiran)}%0A*Jumlah:* ${
        newWish.jumlah
      } orang%0A*Doa:* _${encodeURIComponent(newWish.pesan)}_`;
      window.open(`https://api.whatsapp.com/send?phone=${waNum}&text=${msg}`, '_blank');
    }
  };

  // Cover Surat Undangan (sebelum dibuka)
  if (!opened) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-sogan)] px-4 py-6 text-[var(--bg-ivory)]">
        <img
          src="./assets/images/ornament-corner.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 h-20 w-20 opacity-30"
        />
        <img
          src="./assets/images/ornament-corner.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 h-20 w-20 -scale-x-100 opacity-30"
        />
        <img
          src="./assets/images/ornament-corner.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 h-20 w-20 -scale-y-100 opacity-30"
        />
        <img
          src="./assets/images/ornament-corner.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute right-3 bottom-3 h-20 w-20 rotate-180 opacity-30"
        />

        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="relative z-10 w-full max-w-lg rounded-3xl border border-[var(--gold-prada)]/40 bg-[var(--bg-sogan-deep)]/95 p-6 text-center shadow-2xl sm:p-8"
        >
          <img
            src="./assets/images/gunungan.svg"
            alt="Gunungan Wayang Kayon"
            className="mx-auto h-16 w-auto opacity-95"
          />
          <p className="mt-3 text-xs font-semibold tracking-[0.25em] text-[var(--gold-soft)] uppercase">
            Pawiwahan Ageng
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[var(--bg-ivory)] sm:text-5xl">
            {config.mempelai.wanita.namaPanggilan} &amp; {config.mempelai.pria.namaPanggilan}
          </h1>
          <p className="mt-1.5 text-xs text-[var(--gold-soft)]/90 sm:text-sm">
            {config.acara.akad.hari}, {config.acara.akad.tanggal}
          </p>

          <div className="my-5 rounded-2xl border border-[var(--gold-prada)]/35 bg-white/5 px-5 py-4">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--gold-soft)] uppercase">
              Katur Kagem Panjenengan
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold text-white sm:text-3xl">
              {guest.name}
            </p>
            {guest.category && (
              <span className="mt-1.5 inline-block rounded-full border border-[var(--gold-prada)]/40 bg-[var(--gold-prada)]/20 px-3 py-0.5 text-xs font-medium text-[var(--gold-soft)]">
                {guest.category}
              </span>
            )}
            <p className="mt-2.5 text-xs leading-relaxed text-[var(--gold-soft)]/85">
              Tanpa mengurangi rasa hormat, kami mengundang Bapak/Ibu/Saudara/i untuk hadir dalam acara pernikahan kami.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpened(true);
              setAudioPlaying(true);
            }}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gold-prada)] px-6 py-3 text-sm font-bold text-[var(--bg-sogan-deep)] shadow-lg transition hover:brightness-110"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Buka Surat Undangan</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="mt-2.5 inline-flex min-h-[44px] items-center justify-center gap-1.5 text-xs font-medium text-[var(--gold-soft)]/85 underline-offset-4 hover:text-white hover:underline"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Panel Pengaturan &amp; Generator Tamu</span>
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-20">
      {/* Live Command Banner dari Google Sheets / Admin */}
      {liveCommands.length > 0 && (
        <div className="border-b border-[var(--gold-prada)]/40 bg-[var(--bg-sogan)] px-4 py-3 text-[var(--bg-ivory)]">
          <div className="mx-auto flex max-w-4xl items-center justify-center gap-2.5 text-center text-xs sm:text-sm">
            <Radio className="h-4 w-4 shrink-0 text-[var(--gold-soft)]" aria-hidden="true" />
            <div>
              <strong className="text-[var(--gold-soft)]">{liveCommands[0].title}:</strong>{' '}
              <span>{liveCommands[0].message}</span>
            </div>
          </div>
        </div>
      )}

      {/* Floating Controls (Audio & Admin) di pojok kanan atas agar tidak menutupi konten hero */}
      <div className="fixed top-3 right-3 z-40 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAudioPlaying((p) => !p)}
          aria-label={audioPlaying ? 'Matikan musik gamelan' : 'Putar musik gamelan'}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--gold-prada)]/50 bg-[var(--bg-sogan)]/95 px-3.5 py-1.5 text-xs font-semibold text-[var(--gold-soft)] shadow-md backdrop-blur-sm"
        >
          {audioPlaying ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          <span className="hidden sm:inline">{audioPlaying ? 'Gamelan Aktif' : 'Musik Mati'}</span>
        </button>
        <button
          type="button"
          onClick={onOpenAdmin}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--gold-hairline)] bg-[var(--bg-surface)]/95 px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] shadow-md backdrop-blur-sm hover:border-[var(--gold-prada)]"
        >
          <Settings className="h-4 w-4 text-[var(--gold-prada)]" aria-hidden="true" />
          <span>Admin &amp; Tamu</span>
        </button>
      </div>

      {/* Hero Pembuka (Tanpa Foto, Ornamen Wayang) */}
      <header className="relative overflow-hidden border-b border-[var(--gold-hairline)] bg-[var(--bg-parchment)]/60 px-4 pt-12 pb-20 text-center sm:py-16">
        <div className="mx-auto max-w-2xl">
          <img
            src="./assets/images/gunungan.svg"
            alt="Gunungan Wayang"
            className="mx-auto h-20 w-auto"
          />
          <p className="mt-4 text-xs font-bold tracking-[0.22em] text-[#7c5819] uppercase">
            Assalamu&apos;alaikum Wr. Wb. • Pawiwahan Dhaup Suci
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-[var(--ink-primary)] sm:text-5xl">
            <span className="block">{config.mempelai.wanita.namaLengkap}</span>
            <span className="my-1 block text-2xl font-normal text-[#8d6420] sm:text-3xl">&amp;</span>
            <span className="block">{config.mempelai.pria.namaLengkap}</span>
          </h1>
          <p className="mx-auto mt-4 max-w-md text-sm font-semibold text-[var(--ink-muted)] sm:text-base">
            {config.acara.akad.hari}, {config.acara.akad.tanggal} • {config.acara.akad.alamat}
          </p>
          {guest.isPersonalized && (
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--gold-prada)]/40 bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] shadow-sm">
              <span>Kepada Yth:</span>
              <span className="text-[#7c5819]">{guest.name}</span>
              {guest.category && <span className="text-[var(--ink-muted)]">({guest.category})</span>}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-12 px-4 py-12 sm:px-6">
        {/* Ayat & Falsafah */}
        <section className="wayang-card rounded-3xl p-7 text-center sm:p-10">
          <p className="font-display text-xl leading-relaxed text-[var(--ink-primary)] italic sm:text-2xl">
            &ldquo;{config.quotes.teks}&rdquo;
          </p>
          <p className="mt-4 text-xs font-bold tracking-[0.18em] text-[var(--gold-prada)] uppercase">
            {config.quotes.sumber}
          </p>
          <div className="wayang-divider mx-auto my-5 max-w-xs" />
          <p className="text-xs leading-relaxed text-[var(--ink-muted)] sm:text-sm">
            {config.quotes.falsafah}
          </p>
        </section>

        {/* Mempelai (Siluet Wayang — Tanpa Foto Pribadi) */}
        <section aria-labelledby="mempelai-heading">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-[0.2em] text-[var(--gold-prada)] uppercase">
              Duta Asmara
            </p>
            <h2 id="mempelai-heading" className="mt-1 font-display text-3xl font-bold sm:text-4xl">
              Temanten Sekalian
            </h2>
          </div>
          <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2">
            {[
              { person: config.mempelai.pria, fallbackSvg: './assets/images/wayang-pria.svg', label: 'Mempelai Pria' },
              { person: config.mempelai.wanita, fallbackSvg: './assets/images/wayang-wanita.svg', label: 'Mempelai Wanita' },
            ].map(({ person, fallbackSvg, label }) => (
              <article key={label} className="wayang-card rounded-3xl p-7 text-center">
                <img
                  src={fallbackSvg}
                  alt={`Siluet Wayang ${person.namaLengkap}`}
                  className="mx-auto h-28 w-auto"
                />
                <p className="mt-3 text-xs font-semibold tracking-wider text-[var(--gold-prada)] uppercase">
                  {person.gelar}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold">{person.namaLengkap}</h3>
                <p className="mt-1 text-xs font-medium text-[var(--ink-muted)]">
                  Putra/Putri dari {person.orangTua}
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {person.deskripsi}
                </p>
                {person.instagram && (
                  <p className="mt-3 text-xs font-semibold text-[var(--gold-prada)]">
                    @{person.instagram}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>

        {/* Kisah Cinta */}
        <section aria-labelledby="kisah-heading" className="wayang-card rounded-3xl p-7 sm:p-10">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-[0.2em] text-[var(--gold-prada)] uppercase">
              Lelampahan Tresna
            </p>
            <h2 id="kisah-heading" className="mt-1 font-display text-3xl font-bold">
              Kidung Tresna
            </h2>
          </div>
          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-3">
            {config.kisah.map((k, idx) => (
              <div
                key={`${k.tahun}_${idx}`}
                className="rounded-2xl border border-[var(--gold-hairline)] bg-[var(--bg-ivory)] p-5"
              >
                <span className="inline-block rounded-full bg-[var(--bg-sogan)] px-3 py-1 text-xs font-bold text-[var(--gold-soft)]">
                  {k.tahun}
                </span>
                <h3 className="mt-3 font-display text-xl font-bold">{k.judul}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)] sm:text-sm">
                  {k.deskripsi}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Countdown */}
        <section className="rounded-3xl bg-[var(--bg-sogan)] p-7 text-center text-[var(--bg-ivory)] sm:p-10">
          <p className="text-xs font-semibold tracking-[0.2em] text-[var(--gold-soft)] uppercase">
            Menuju Hari Bahagia
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold">Wanci Dhaup Suci</h2>
          <div className="mt-6 grid grid-cols-4 gap-3 sm:gap-5">
            {[
              { label: 'Dinten', val: countdown.days },
              { label: 'Jam', val: countdown.hours },
              { label: 'Menit', val: countdown.minutes },
              { label: 'Detik', val: countdown.seconds },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-[var(--gold-prada)]/40 bg-white/5 py-4"
              >
                <div className="font-display text-3xl font-bold text-[var(--gold-soft)] sm:text-4xl">
                  {String(item.val).padStart(2, '0')}
                </div>
                <div className="mt-1 text-[11px] tracking-wider text-white/75 uppercase">
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Jadwal & Barcode Lokasi */}
        <section aria-labelledby="acara-heading">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-[0.2em] text-[var(--gold-prada)] uppercase">
              Reroncening Adicara
            </p>
            <h2 id="acara-heading" className="mt-1 font-display text-3xl font-bold">
              Wanci &amp; Papan Palenggahan
            </h2>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2">
            {[config.acara.akad, config.acara.resepsi].map((item, idx) => (
              <article key={idx} className="wayang-card rounded-3xl p-7">
                <span className="text-xs font-bold tracking-wider text-[var(--gold-prada)] uppercase">
                  Adicara {idx === 0 ? 'I' : 'II'}
                </span>
                <h3 className="mt-1 font-display text-2xl font-bold">{item.judul}</h3>
                <div className="mt-4 space-y-2 text-sm text-[var(--ink-muted)]">
                  <p>
                    <strong className="text-[var(--ink-primary)]">{item.hari}</strong>, {item.tanggal}
                  </p>
                  <p>Pukul: {item.waktu}</p>
                  <p className="font-semibold text-[var(--ink-primary)]">{item.tempat}</p>
                  <p>{item.alamat}</p>
                </div>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <a
                    href={buildGcalLink(item.calendar)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gold-prada)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-parchment)]"
                  >
                    <Calendar className="h-4 w-4 text-[var(--gold-prada)]" />
                    <span>Simpan Kalender</span>
                  </a>
                  <a
                    href={item.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--bg-sogan)] px-4 py-2 text-xs font-semibold text-[var(--gold-soft)] hover:brightness-110"
                  >
                    <MapPin className="h-4 w-4" />
                    <span>Buka Peta Lokasi</span>
                  </a>
                </div>
              </article>
            ))}
          </div>

          {config.acara.gmapsBarcode.tampilkan && (
            <div className="wayang-card mt-6 flex flex-col items-center gap-5 rounded-3xl p-7 text-center sm:flex-row sm:text-left">
              <div className="shrink-0 rounded-2xl border border-[var(--gold-hairline)] bg-white p-3">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Google Maps Lokasi Pernikahan"
                    className="h-36 w-36"
                  />
                ) : (
                  <div className="flex h-36 w-36 items-center justify-center">
                    <QrCode className="h-12 w-12 text-[var(--gold-prada)]" />
                  </div>
                )}
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold">
                  {config.acara.gmapsBarcode.judul}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {config.acara.gmapsBarcode.keterangan}
                </p>
                <a
                  href={config.acara.gmapsBarcode.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--bg-sogan)] px-5 py-2.5 text-xs font-semibold text-[var(--gold-soft)]"
                >
                  <MapPin className="h-4 w-4" />
                  <span>Buka Google Maps</span>
                </a>
              </div>
            </div>
          )}
        </section>

        {/* Tata Krama */}
        <section className="wayang-card rounded-3xl p-7 sm:p-10">
          <h2 className="text-center font-display text-3xl font-bold">
            Tata Krama &amp; Kesantunan
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: 'Rawuh Pas Wanci', desc: 'Hadir tepat waktu sebelum prosesi ijab kabul dimulai.' },
              { title: 'Busana Santun', desc: 'Busana formal, batik, beskap, kebaya, atau ageman nasional.' },
              { title: 'Khidmat & Tertib', desc: 'Menjaga kekhidmatan selama prosesi akad & pahargyan.' },
              { title: 'Donga Restu', desc: 'Doa restu agar menjadi keluarga sakinah mawaddah warahmah.' },
            ].map((rule) => (
              <div
                key={rule.title}
                className="rounded-2xl border border-[var(--gold-hairline)] bg-[var(--bg-ivory)] p-4"
              >
                <h3 className="font-display text-lg font-bold">{rule.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">{rule.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* RSVP & Live Wishes Stream (Google Sheets) */}
        <section id="rsvp" className="wayang-card rounded-3xl p-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-[var(--gold-prada)] uppercase">
                Serat Palapuran
              </p>
              <h2 className="mt-1 font-display text-3xl font-bold">
                Konfirmasi Rawuh (RSVP) &amp; Ucapan
              </h2>
            </div>
            {lastSync && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-emerald)]/10 px-3 py-1 text-xs font-semibold text-[var(--accent-emerald)]">
                <Radio className="h-3.5 w-3.5" />
                Live Sheets • {lastSync}
              </span>
            )}
          </div>

          <form onSubmit={handleRsvpSubmit} className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rsvpNama" className="block text-xs font-semibold">
                Asma Panjenengan (Nama Lengkap)
              </label>
              <input
                id="rsvpNama"
                type="text"
                required
                value={rsvpNama}
                onChange={(e) => setRsvpNama(e.target.value)}
                placeholder="Nama lengkap Anda"
                className="mt-1.5 w-full rounded-xl border border-[var(--gold-hairline)] bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="rsvpKehadiran" className="block text-xs font-semibold">
                Kepastian Rawuh
              </label>
              <select
                id="rsvpKehadiran"
                value={rsvpKehadiran}
                onChange={(e) => setRsvpKehadiran(e.target.value as AttendanceStatus)}
                className="mt-1.5 w-full rounded-xl border border-[var(--gold-hairline)] bg-white px-3.5 py-2.5 text-sm"
              >
                <option value="hadir">Kula badhe rawuh (Akan Hadir)</option>
                <option value="tidak_hadir">Mboten saged rawuh (Tidak Hadir)</option>
                <option value="ragu">Taksih ragu (Masih Ragu)</option>
              </select>
            </div>

            <div>
              <label htmlFor="rsvpJumlah" className="block text-xs font-semibold">
                Jumlah Tamu
              </label>
              <select
                id="rsvpJumlah"
                value={rsvpJumlah}
                onChange={(e) => setRsvpJumlah(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[var(--gold-hairline)] bg-white px-3.5 py-2.5 text-sm"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} Orang
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="rsvpPesan" className="block text-xs font-semibold">
                Donga Pangestu (Doa &amp; Ucapan)
              </label>
              <textarea
                id="rsvpPesan"
                rows={3}
                value={rsvpPesan}
                onChange={(e) => setRsvpPesan(e.target.value)}
                placeholder="Tulis doa dan ucapan terbaik untuk kedua mempelai..."
                className="mt-1.5 w-full rounded-xl border border-[var(--gold-hairline)] bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--bg-sogan)] px-6 py-3 text-sm font-bold text-[var(--gold-soft)] hover:brightness-110 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'Mengirim...' : 'Kirim Konfirmasi & Donga Restu'}</span>
              </button>
            </div>
          </form>

          {/* Buku Rawuh */}
          <div className="mt-8 border-t border-[var(--gold-hairline)] pt-6">
            <h3 className="flex items-center gap-2 font-display text-xl font-bold">
              <MessageSquareHeart className="h-5 w-5 text-[var(--gold-prada)]" />
              <span>Buku Rawuh &amp; Donga Pamuji ({wishes.length})</span>
            </h3>
            <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
              {wishes.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[var(--gold-hairline)] p-6 text-center text-xs text-[var(--ink-muted)]">
                  Belum ada ucapan tersimpan. Jadilah yang pertama memberikan doa restu.
                </p>
              ) : (
                wishes.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-2xl border border-[var(--gold-hairline)] bg-[var(--bg-ivory)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm">{w.nama}</strong>
                      <div className="flex items-center gap-2 text-[11px] font-semibold">
                        <span className="rounded-full bg-[var(--gold-soft)]/50 px-2.5 py-0.5 text-[var(--ink-primary)]">
                          {w.jumlah} Tamu
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-white ${
                            w.kehadiran === 'hadir'
                              ? 'bg-[var(--accent-emerald)]'
                              : w.kehadiran === 'ragu'
                                ? 'bg-[var(--accent-amber)]'
                                : 'bg-[var(--accent-crimson)]'
                          }`}
                        >
                          {w.kehadiran === 'hadir'
                            ? 'Rawuh'
                            : w.kehadiran === 'ragu'
                              ? 'Ragu'
                              : 'Tidak Hadir'}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)] sm:text-sm">
                      {w.pesan}
                    </p>
                    <p className="mt-2 text-[11px] text-[var(--ink-muted)]/80">{w.waktu}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Kado Digital */}
        <section className="wayang-card rounded-3xl p-7 sm:p-10">
          <div className="text-center">
            <Gift className="mx-auto h-7 w-7 text-[var(--gold-prada)]" />
            <h2 className="mt-2 font-display text-3xl font-bold">Tandha Katresnan (Kado Digital)</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-[var(--ink-muted)]">
              {config.hadiah.deskripsi}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            {config.hadiah.rekening.map((rek, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[var(--gold-hairline)] bg-[var(--bg-ivory)] p-5"
              >
                <span className="text-xs font-bold tracking-wider text-[var(--gold-prada)] uppercase">
                  {rek.bank}
                </span>
                <p className="mt-1 font-mono text-xl font-bold">{rek.nomor}</p>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">a.n. {rek.atasNama}</p>
                <button
                  type="button"
                  onClick={() => copyText(rek.nomor, `Rekening ${rek.bank}`)}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--bg-sogan)] px-4 py-2 text-xs font-semibold text-[var(--gold-soft)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Salin Nomor Rekening</span>
                </button>
              </div>
            ))}

            <div className="rounded-2xl border border-[var(--gold-hairline)] bg-[var(--bg-ivory)] p-5">
              <span className="text-xs font-bold tracking-wider text-[var(--gold-prada)] uppercase">
                Kintunan Kado Fisik
              </span>
              <p className="mt-1 text-sm font-bold">
                {config.hadiah.kadoFisik.penerima} ({config.hadiah.kadoFisik.telepon})
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                {config.hadiah.kadoFisik.alamat}
              </p>
              <button
                type="button"
                onClick={() => copyText(config.hadiah.kadoFisik.alamat, 'Alamat kado')}
                className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gold-prada)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)]"
              >
                <Check className="h-3.5 w-3.5 text-[var(--gold-prada)]" />
                <span>Salin Alamat Kado</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--gold-hairline)] bg-[var(--bg-sogan)] px-4 py-10 text-center text-[var(--bg-ivory)]">
        <Heart className="mx-auto h-5 w-5 text-[var(--gold-soft)]" />
        <h2 className="mt-2 font-display text-2xl font-bold">Matur Nuwun</h2>
        <p className="mt-1 text-xs text-[var(--gold-soft)]/80">
          Kulawarga Ageng {config.mempelai.pria.orangTua} &amp; {config.mempelai.wanita.orangTua}
        </p>
        <p className="mt-3 text-[11px] text-white/50">
          Javanese Wayang Heritage (No-Photo Edition) • GitHub Pages &amp; Google Sheets Live Engine
        </p>
      </footer>
    </div>
  );
}
