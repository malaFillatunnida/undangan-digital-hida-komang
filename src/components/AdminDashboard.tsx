import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Check,
  Copy,
  Download,
  ExternalLink,
  Gift,
  HeartHandshake,
  KeyRound,
  Lock,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { DEFAULT_WA_TEMPLATE } from '../data/defaultConfig';
import {
  fetchFromGoogleSheet,
  getAdminPassword,
  GOOGLE_APPS_SCRIPT_CODE,
  loadLocalCommands,
  loadLocalWishes,
  loadSavedGuests,
  postToGoogleSheet,
  resetConfig,
  saveConfig,
  saveGuests,
  saveLocalCommands,
  saveLocalWishes,
  setAdminPassword,
} from '../services/storage';
import type {
  GuestEntry,
  InvitationConfig,
  LiveCommand,
  RsvpWish,
} from '../types/invitation';

interface AdminDashboardProps {
  config: InvitationConfig;
  onConfigChange: (cfg: InvitationConfig) => void;
  onBackToInvitation: () => void;
  onToast: (msg: string) => void;
}

type AdminTab =
  | 'tamu'
  | 'live'
  | 'mempelai'
  | 'acara'
  | 'kisah'
  | 'hadiah'
  | 'rsvp_sheet';

export function AdminDashboard({
  config,
  onConfigChange,
  onBackToInvitation,
  onToast,
}: AdminDashboardProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTab>('tamu');
  const [draft, setDraft] = useState<InvitationConfig>(config);

  // Guest Link Generator states
  const defaultBaseUrl = `${window.location.origin}${window.location.pathname.replace(/admin\.html$|admin\/?$/, '')}`;
  const [baseUrl, setBaseUrl] = useState(defaultBaseUrl);
  const [waTemplate, setWaTemplate] = useState(DEFAULT_WA_TEMPLATE);
  const [singleName, setSingleName] = useState('');
  const [singleCategory, setSingleCategory] = useState('Tamu Undangan');
  const [singlePhone, setSinglePhone] = useState('');
  const [batchInput, setBatchInput] = useState('');
  const [batchDefaultCategory, setBatchDefaultCategory] = useState('Tamu Undangan');
  const [guests, setGuests] = useState<GuestEntry[]>(() => loadSavedGuests());
  const [guestFilter, setGuestFilter] = useState<'all' | 'pending' | 'sent'>('all');
  const [guestSearch, setGuestSearch] = useState('');

  // Buku Rawuh & Live Command states
  const [wishes, setWishes] = useState<RsvpWish[]>(() => loadLocalWishes());
  const [commands, setCommands] = useState<LiveCommand[]>(() => loadLocalCommands());
  const [cmdTitle, setCmdTitle] = useState('Info Kehadiran');
  const [cmdMessage, setCmdMessage] = useState('Mohon hadir 15 menit sebelum akad nikah dimulai.');
  const [cmdActive, setCmdActive] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [showPassModal, setShowPassModal] = useState(false);
  const [newPass, setNewPass] = useState('');

  const buildGuestLink = (nama: string, kategori: string) => {
    const cleanBase = baseUrl.trim().replace(/\/$/, '');
    const params = new URLSearchParams({ to: nama.trim(), p: kategori.trim() });
    return `${cleanBase}/?${params.toString()}`;
  };

  const buildWaMessage = (nama: string, kategori: string, link: string) =>
    waTemplate
      .replace(/\{\{nama\}\}/g, nama.trim())
      .replace(/\{\{kategori\}\}/g, kategori.trim())
      .replace(/\{\{link\}\}/g, link);

  const normalizePhone = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    if (!digits) return '';
    return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  };

  const singleLink = useMemo(
    () => (singleName.trim() ? buildGuestLink(singleName, singleCategory) : ''),
    [singleName, singleCategory, baseUrl]
  );

  const filteredGuests = useMemo(() => {
    return guests.filter((g) => {
      if (guestFilter === 'pending' && g.sent) return false;
      if (guestFilter === 'sent' && !g.sent) return false;
      if (guestSearch.trim() && !g.nama.toLowerCase().includes(guestSearch.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [guests, guestFilter, guestSearch]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === getAdminPassword()) {
      setUnlocked(true);
      onToast('Dasbor pengaturan terbuka.');
    } else {
      onToast('Kata sandi salah. Default: hida2027');
    }
  };

  const handleSaveConfig = () => {
    saveConfig(draft);
    onConfigChange(draft);
    onToast('Perubahan konfigurasi disimpan di browser!');
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'config.json';
    a.click();
    URL.revokeObjectURL(url);
    onToast('config.json diunduh — unggah ke public/config.json di GitHub agar permanen untuk semua tamu.');
  };

  const handleUploadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      try {
        const parsed = JSON.parse(txt) as InvitationConfig;
        setDraft(parsed);
        saveConfig(parsed);
        onConfigChange(parsed);
        onToast('config.json berhasil dimuat!');
      } catch {
        onToast('File JSON tidak valid.');
      }
    });
  };

  const handleGenerateBatch = () => {
    const lines = batchInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (!lines.length) {
      onToast('Masukkan minimal satu nama tamu.');
      return;
    }

    const generated: GuestEntry[] = lines.map((line, i) => {
      const parts = line.split(/[|,;]/).map((p) => p.trim());
      const nama = parts[0] || `Tamu ${i + 1}`;
      const kategori = parts[1] || batchDefaultCategory;
      const telepon = parts[2] || '';
      const link = buildGuestLink(nama, kategori);
      return {
        id: `guest_${Date.now()}_${i}`,
        nama,
        kategori,
        telepon,
        link,
        waMessage: buildWaMessage(nama, kategori, link),
        sent: false,
      };
    });

    const next = [...generated, ...guests];
    setGuests(next);
    saveGuests(next);
    onToast(`${generated.length} tautan surat undangan dibuat!`);
  };

  const handleExportGuestsCsv = () => {
    const header = 'Nama,Kategori,Telepon,Link,Status\n';
    const rows = guests
      .map(
        (g) =>
          `"${g.nama.replace(/"/g, '""')}","${g.kategori}","${g.telepon}","${g.link}","${
            g.sent ? 'Terkirim' : 'Belum'
          }"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'daftar-tamu-undangan.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSyncSheets = async () => {
    const url = draft.rsvp.googleSheetUrl.trim();
    if (!url) {
      onToast('Isi URL Google Apps Script di tab RSVP & Spreadsheet dahulu.');
      return;
    }
    setSyncing(true);
    const res = await fetchFromGoogleSheet(url);
    setSyncing(false);
    if (!res.ok) {
      onToast(`Gagal sinkronisasi: ${res.error}`);
      return;
    }
    if (res.wishes.length > 0) {
      setWishes(res.wishes);
      saveLocalWishes(res.wishes);
    }
    setCommands(res.commands);
    saveLocalCommands(res.commands);
    onToast(`Berhasil menarik ${res.wishes.length} ucapan & ${res.commands.length} live command.`);
  };

  const handlePushCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd: LiveCommand = {
      id: 'cmd_1',
      type: 'BANNER',
      title: cmdTitle.trim() || 'Pengumuman',
      message: cmdMessage.trim(),
      active: cmdActive,
      updatedAt: new Date().toISOString(),
    };
    const next = [cmd];
    setCommands(next);
    saveLocalCommands(next);

    if (draft.rsvp.googleSheetUrl.trim()) {
      await postToGoogleSheet(draft.rsvp.googleSheetUrl, {
        action: 'set_command',
        ...cmd,
      });
    }
    onToast('Live Command diperbarui & dikirim ke Google Sheets!');
  };

  if (!unlocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-sogan)] px-4 py-10 text-[var(--bg-ivory)]">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-md rounded-3xl border border-[var(--gold-prada)]/40 bg-[var(--bg-sogan-deep)] p-8 text-center shadow-2xl"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--gold-prada)]/20 text-[var(--gold-soft)]">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold">Kunci Akses Dasbor</h1>
          <p className="mt-2 text-xs text-[var(--gold-soft)]/80">
            Masukkan kata sandi untuk mengelola undangan, generator nama tamu, dan live spreadsheet.
          </p>
          <input
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Kata sandi (default: hida2027)"
            className="mt-5 w-full rounded-xl border border-[var(--gold-prada)]/40 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/50"
          />
          <button
            type="submit"
            className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gold-prada)] px-5 py-3 text-sm font-bold text-[var(--bg-sogan-deep)]"
          >
            <KeyRound className="h-4 w-4" />
            <span>Buka Kunci Akses</span>
          </button>
          <button
            type="button"
            onClick={onBackToInvitation}
            className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-xs text-[var(--gold-soft)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Undangan</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-ivory)] pb-16">
      {/* Top Action Bar */}
      <header className="border-b border-[var(--gold-hairline)] bg-[var(--bg-sogan)] px-4 py-3 text-[var(--bg-ivory)] shadow-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToInvitation}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gold-prada)]/40 px-3.5 py-2 text-xs font-semibold text-[var(--gold-soft)] hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Pratinjau Undangan</span>
            </button>
            <div>
              <h1 className="font-display text-lg font-bold sm:text-xl">
                Dasbor Admin &amp; Generator Tamu
              </h1>
              <p className="text-[11px] text-[var(--gold-soft)]">
                Javanese Wayang Heritage (Tanpa Foto) • GitHub Pages Ready
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveConfig}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gold-prada)] px-4 py-2 text-xs font-bold text-[var(--bg-sogan-deep)]"
            >
              <Save className="h-4 w-4" />
              <span>Simpan</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 px-3.5 py-2 text-xs font-semibold hover:bg-white/10"
            >
              <Download className="h-4 w-4" />
              <span>Unduh config.json</span>
            </button>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 px-3.5 py-2 text-xs font-semibold hover:bg-white/10">
              <Upload className="h-4 w-4" />
              <span>Unggah JSON</span>
              <input type="file" accept=".json" onChange={handleUploadJson} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setShowPassModal(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 px-3 py-2 text-xs font-semibold hover:bg-white/10"
            >
              <KeyRound className="h-4 w-4" />
              <span>Sandi</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto mt-6 grid max-w-6xl grid-cols-1 gap-6 px-4 lg:grid-cols-12">
        {/* Sidebar Tabs (horizontal scroll di mobile/tablet, vertikal sidebar di desktop) */}
        <nav
          aria-label="Menu Admin"
          className="flex gap-2 overflow-x-auto pb-2 lg:col-span-3 lg:flex-col lg:space-y-1.5 lg:overflow-visible lg:pb-0"
        >
          {[
            { id: 'tamu', label: 'Generator Surat Tamu', icon: Users },
            { id: 'live', label: 'Buku Rawuh & Live Command', icon: Radio },
            { id: 'mempelai', label: 'Data Mempelai', icon: HeartHandshake },
            { id: 'acara', label: 'Jadwal & Barcode Maps', icon: CalendarClock },
            { id: 'kisah', label: 'Ayat & Kisah Cinta', icon: Sparkles },
            { id: 'hadiah', label: 'Kado & Rekening', icon: Gift },
            { id: 'rsvp_sheet', label: 'RSVP, Audio & Spreadsheet', icon: BookOpen },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id as AdminTab)}
              className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-left text-xs font-semibold transition lg:w-full ${
                activeTab === id
                  ? 'bg-[var(--bg-sogan)] text-[var(--gold-soft)] shadow'
                  : 'border border-[var(--gold-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--gold-prada)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              const def = resetConfig();
              setDraft(def);
              onConfigChange(def);
              onToast('Konfigurasi dikembalikan ke default.');
            }}
            className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-[var(--accent-crimson)]/30 px-4 py-2 text-xs font-semibold text-[var(--accent-crimson)] hover:bg-[var(--accent-crimson)]/5 lg:mt-4 lg:w-full"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset Default</span>
          </button>
        </nav>

        {/* Main Content */}
        <main className="wayang-card rounded-3xl p-6 sm:p-8 lg:col-span-9">
          {/* TAB: GENERATOR TAMU */}
          {activeTab === 'tamu' && (
            <div className="space-y-7">
              <div>
                <h2 className="font-display text-2xl font-bold">
                  Generator Link Surat Undangan Tamu (GitHub Pages)
                </h2>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  Setiap teman mendapatkan tautan unik dengan parameter <code>?to=Nama&amp;p=Kategori</code> sehingga halaman sampul langsung menyapa nama mereka seperti surat undangan pribadi.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--gold-hairline)] bg-[var(--bg-ivory)] p-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold">URL Dasar GitHub Pages Anda</label>
                  <input
                    type="url"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--gold-hairline)] bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold">
                    Template Pesan WhatsApp (gunakan <code>{'{{nama}}'}</code>, <code>{'{{kategori}}'}</code>, <code>{'{{link}}'}</code>)
                  </label>
                  <textarea
                    rows={5}
                    value={waTemplate}
                    onChange={(e) => setWaTemplate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--gold-hairline)] bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* Single Guest */}
              <div className="rounded-2xl border border-[var(--gold-hairline)] p-5">
                <h3 className="font-display text-lg font-bold">Buat Tautan Satuan</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    placeholder="Nama Tamu (mis. Budi Santoso)"
                    value={singleName}
                    onChange={(e) => setSingleName(e.target.value)}
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2.5 text-xs"
                  />
                  <select
                    value={singleCategory}
                    onChange={(e) => setSingleCategory(e.target.value)}
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2.5 text-xs"
                  >
                    <option>Tamu Undangan</option>
                    <option>VIP</option>
                    <option>Keluarga Besar</option>
                    <option>Rekan Kerja</option>
                    <option>Sahabat</option>
                  </select>
                  <input
                    type="text"
                    placeholder="No. WA (opsional: 0812...)"
                    value={singlePhone}
                    onChange={(e) => setSinglePhone(e.target.value)}
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2.5 text-xs"
                  />
                </div>
                {singleLink && (
                  <div className="mt-4 space-y-2 rounded-xl bg-[var(--bg-ivory)] p-3 text-xs">
                    <p className="font-mono break-all text-[var(--ink-primary)]">{singleLink}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(singleLink);
                          onToast('Tautan undangan disalin!');
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--bg-sogan)] px-4 py-2 text-xs font-semibold text-[var(--gold-soft)]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin Tautan</span>
                      </button>
                      <a
                        href={singleLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gold-prada)] px-4 py-2 text-xs font-semibold"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Buka Undangan Tamu</span>
                      </a>
                      <a
                        href={`https://api.whatsapp.com/send?phone=${normalizePhone(
                          singlePhone
                        )}&text=${encodeURIComponent(
                          buildWaMessage(singleName, singleCategory, singleLink)
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Kirim via WhatsApp</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Batch Guest */}
              <div className="rounded-2xl border border-[var(--gold-hairline)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold">Generator Massal (Batch)</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setBatchInput(
                        'Bapak Joko Santoso & Keluarga | VIP | 081234567890\nSiti Rahayu | Sahabat | 085612345678\nRekan Alumni SMA | Rekan Kerja'
                      )
                    }
                    className="text-xs font-semibold text-[var(--gold-prada)] hover:underline"
                  >
                    Pasang Contoh Nama
                  </button>
                </div>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  Satu baris satu nama. Format opsional: <code>Nama | Kategori | NoWA</code>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select
                    value={batchDefaultCategory}
                    onChange={(e) => setBatchDefaultCategory(e.target.value)}
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
                  >
                    <option>Tamu Undangan</option>
                    <option>VIP</option>
                    <option>Keluarga Besar</option>
                    <option>Sahabat</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleGenerateBatch}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--bg-sogan)] px-4 py-2 text-xs font-bold text-[var(--gold-soft)]"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Generate Semua Tautan</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportGuestsCsv}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gold-prada)] px-4 py-2 text-xs font-semibold"
                  >
                    <Download className="h-4 w-4" />
                    <span>Unduh CSV</span>
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                  placeholder="Budi Santoso&#10;Siti Rahayu | Sahabat | 08123456789"
                  className="mt-3 w-full rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
                />

                {/* Table */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2">
                    {(['all', 'pending', 'sent'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setGuestFilter(f)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          guestFilter === f
                            ? 'bg-[var(--bg-sogan)] text-[var(--gold-soft)]'
                            : 'bg-[var(--bg-ivory)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {f === 'all' ? `Semua (${guests.length})` : f === 'pending' ? 'Belum' : 'Terkirim'}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    placeholder="Cari nama tamu..."
                    value={guestSearch}
                    onChange={(e) => setGuestSearch(e.target.value)}
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
                  {filteredGuests.map((g) => (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--gold-hairline)] bg-[var(--bg-ivory)] p-3 text-xs"
                    >
                      <div>
                        <strong>{g.nama}</strong>{' '}
                        <span className="rounded bg-white px-2 py-0.5 text-[11px] text-[var(--ink-muted)]">
                          {g.kategori}
                        </span>
                        <p className="mt-1 font-mono text-[11px] text-[var(--ink-muted)]">{g.link}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(g.waMessage);
                            onToast(`Pesan WA untuk ${g.nama} disalin!`);
                          }}
                          className="rounded-lg border border-[var(--gold-hairline)] bg-white px-2.5 py-1.5 font-semibold"
                        >
                          Salin WA
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = guests.map((item) =>
                              item.id === g.id ? { ...item, sent: !item.sent } : item
                            );
                            setGuests(next);
                            saveGuests(next);
                          }}
                          className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                            g.sent
                              ? 'bg-[var(--accent-emerald)] text-white'
                              : 'border border-[var(--gold-hairline)] bg-white'
                          }`}
                        >
                          {g.sent ? 'Terkirim' : 'Tandai'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: BUKU RAWUH & LIVE COMMAND */}
          {activeTab === 'live' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold">
                    Buku Rawuh &amp; Live Command (Google Sheets)
                  </h2>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    Kirim pengumuman/perintah langsung ke halaman undangan yang sedang dibuka tamu melalui Google Sheets.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSyncSheets}
                  disabled={syncing}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--bg-sogan)] px-4 py-2 text-xs font-bold text-[var(--gold-soft)]"
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Menarik Data...' : 'Tarik Data Google Sheets'}</span>
                </button>
              </div>

              <form
                onSubmit={handlePushCommand}
                className="space-y-3 rounded-2xl border border-[var(--gold-hairline)] bg-[var(--bg-ivory)] p-5"
              >
                <h3 className="font-display text-lg font-bold">Live Command Controller</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={cmdTitle}
                    onChange={(e) => setCmdTitle(e.target.value)}
                    placeholder="Judul Banner / Info"
                    className="rounded-xl border border-[var(--gold-hairline)] bg-white px-3 py-2 text-xs"
                  />
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={cmdActive}
                      onChange={(e) => setCmdActive(e.target.checked)}
                    />
                    <span>Aktifkan Live Banner di Undangan</span>
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={cmdMessage}
                  onChange={(e) => setCmdMessage(e.target.value)}
                  placeholder="Isi pesan live untuk tamu..."
                  className="w-full rounded-xl border border-[var(--gold-hairline)] bg-white px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] px-4 py-2 text-xs font-bold text-white"
                >
                  <Radio className="h-4 w-4" />
                  <span>Kirim Live Command ke Spreadsheet</span>
                </button>
                {commands.length > 0 && (
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Status terakhir: <strong>{commands[0].title}</strong> ({commands[0].active ? 'AKTIF' : 'NONAKTIF'})
                  </p>
                )}
              </form>

              <div>
                <h3 className="font-display text-lg font-bold">Daftar Ucapan Masuk ({wishes.length})</h3>
                <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                  {wishes.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[var(--gold-hairline)] p-3 text-xs"
                    >
                      <div>
                        <strong>{w.nama}</strong> • {w.kehadiran} ({w.jumlah} tamu)
                        <p className="mt-1 text-[var(--ink-muted)]">{w.pesan}</p>
                        <p className="mt-1 text-[11px] text-[var(--ink-muted)]/70">{w.waktu}</p>
                      </div>
                      <button
                        type="button"
                        aria-label="Hapus ucapan"
                        onClick={() => {
                          const next = wishes.filter((x) => x.id !== w.id);
                          setWishes(next);
                          saveLocalWishes(next);
                        }}
                        className="rounded-lg p-2 text-[var(--accent-crimson)] hover:bg-[var(--accent-crimson)]/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: MEMPELAI (TANPA FOTO) */}
          {activeTab === 'mempelai' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold">
                Data Mempelai (Siluet Wayang — Tanpa Foto)
              </h2>
              {(['pria', 'wanita'] as const).map((key) => (
                <div
                  key={key}
                  className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--gold-hairline)] p-5 sm:grid-cols-2"
                >
                  <h3 className="font-display text-lg font-bold sm:col-span-2">
                    {key === 'pria' ? 'Mempelai Pria' : 'Mempelai Wanita'}
                  </h3>
                  <input
                    type="text"
                    value={draft.mempelai[key].namaLengkap}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        mempelai: {
                          ...draft.mempelai,
                          [key]: { ...draft.mempelai[key], namaLengkap: e.target.value },
                        },
                      })
                    }
                    placeholder="Nama Lengkap"
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={draft.mempelai[key].namaPanggilan}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        mempelai: {
                          ...draft.mempelai,
                          [key]: { ...draft.mempelai[key], namaPanggilan: e.target.value },
                        },
                      })
                    }
                    placeholder="Nama Panggilan"
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={draft.mempelai[key].orangTua}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        mempelai: {
                          ...draft.mempelai,
                          [key]: { ...draft.mempelai[key], orangTua: e.target.value },
                        },
                      })
                    }
                    placeholder="Nama Orang Tua"
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs sm:col-span-2"
                  />
                  <textarea
                    rows={2}
                    value={draft.mempelai[key].deskripsi}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        mempelai: {
                          ...draft.mempelai,
                          [key]: { ...draft.mempelai[key], deskripsi: e.target.value },
                        },
                      })
                    }
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs sm:col-span-2"
                  />
                </div>
              ))}
            </div>
          )}

          {/* TAB: ACARA */}
          {activeTab === 'acara' && (
            <div className="space-y-5">
              <h2 className="font-display text-2xl font-bold">Jadwal &amp; Barcode Maps</h2>
              <div>
                <label className="block text-xs font-semibold">Target Countdown (ISO)</label>
                <input
                  type="text"
                  value={draft.countdownTarget}
                  onChange={(e) => setDraft({ ...draft, countdownTarget: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
                />
              </div>
              {(['akad', 'resepsi'] as const).map((k) => (
                <div
                  key={k}
                  className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--gold-hairline)] p-5 sm:grid-cols-2"
                >
                  <h3 className="font-display text-lg font-bold sm:col-span-2">
                    {k === 'akad' ? 'Acara I (Akad)' : 'Acara II (Resepsi)'}
                  </h3>
                  <input
                    type="text"
                    value={draft.acara[k].tanggal}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        acara: { ...draft.acara, [k]: { ...draft.acara[k], tanggal: e.target.value } },
                      })
                    }
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={draft.acara[k].waktu}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        acara: { ...draft.acara, [k]: { ...draft.acara[k], waktu: e.target.value } },
                      })
                    }
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={draft.acara[k].alamat}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        acara: { ...draft.acara, [k]: { ...draft.acara[k], alamat: e.target.value } },
                      })
                    }
                    className="rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs sm:col-span-2"
                  />
                </div>
              ))}
            </div>
          )}

          {/* TAB: KISAH & AYAT */}
          {activeTab === 'kisah' && (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold">Ayat &amp; Kisah Cinta</h2>
              <textarea
                rows={3}
                value={draft.quotes.teks}
                onChange={(e) =>
                  setDraft({ ...draft, quotes: { ...draft.quotes, teks: e.target.value } })
                }
                className="w-full rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={draft.quotes.sumber}
                onChange={(e) =>
                  setDraft({ ...draft, quotes: { ...draft.quotes, sumber: e.target.value } })
                }
                className="w-full rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
              />
            </div>
          )}

          {/* TAB: HADIAH */}
          {activeTab === 'hadiah' && (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold">Kado &amp; Rekening</h2>
              <textarea
                rows={2}
                value={draft.hadiah.deskripsi}
                onChange={(e) =>
                  setDraft({ ...draft, hadiah: { ...draft.hadiah, deskripsi: e.target.value } })
                }
                className="w-full rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={draft.hadiah.kadoFisik.alamat}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    hadiah: {
                      ...draft.hadiah,
                      kadoFisik: { ...draft.hadiah.kadoFisik, alamat: e.target.value },
                    },
                  })
                }
                className="w-full rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
              />
            </div>
          )}

          {/* TAB: RSVP & SPREADSHEET */}
          {activeTab === 'rsvp_sheet' && (
            <div className="space-y-5">
              <h2 className="font-display text-2xl font-bold">
                Koneksi Google Sheets (Live RSVP &amp; Live Command)
              </h2>
              <div>
                <label className="block text-xs font-semibold">Nomor WhatsApp RSVP</label>
                <input
                  type="text"
                  value={draft.rsvp.whatsappNumber}
                  onChange={(e) =>
                    setDraft({ ...draft, rsvp: { ...draft.rsvp, whatsappNumber: e.target.value } })
                  }
                  className="mt-1 w-full rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">
                  Google Apps Script Web App URL (<code>/exec</code>)
                </label>
                <input
                  type="url"
                  value={draft.rsvp.googleSheetUrl}
                  onChange={(e) =>
                    setDraft({ ...draft, rsvp: { ...draft.rsvp, googleSheetUrl: e.target.value } })
                  }
                  className="mt-1 w-full rounded-xl border border-[var(--gold-hairline)] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowScriptModal(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--bg-sogan)] px-4 py-2 text-xs font-bold text-[var(--gold-soft)]"
              >
                <BookOpen className="h-4 w-4" />
                <span>Buka Panduan &amp; Salin Kode Google Apps Script</span>
              </button>
            </div>
          )}
        </main>
      </div>

      {/* Modal Kode Google Apps Script */}
      {showScriptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-2xl font-bold">Kode Google Apps Script (Live Sync)</h3>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Buat spreadsheet baru di <code>sheets.new</code>, buka Extensions → Apps Script, tempel kode berikut, lalu Deploy sebagai Web App (Anyone).
            </p>
            <textarea
              readOnly
              rows={14}
              value={GOOGLE_APPS_SCRIPT_CODE}
              className="mt-3 w-full rounded-xl border border-[var(--gold-hairline)] bg-[var(--bg-ivory)] p-3 font-mono text-[11px]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
                  onToast('Kode Google Apps Script disalin!');
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--bg-sogan)] px-4 py-2 text-xs font-bold text-[var(--gold-soft)]"
              >
                <Check className="h-4 w-4" />
                <span>Salin Kode Script</span>
              </button>
              <button
                type="button"
                onClick={() => setShowScriptModal(false)}
                className="min-h-[44px] rounded-xl border px-4 py-2 text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ganti Sandi */}
      {showPassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-xl font-bold">Ganti Kata Sandi Admin</h3>
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="Minimal 4 karakter"
              className="mt-3 w-full rounded-xl border px-3 py-2 text-xs"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPassModal(false)}
                className="rounded-xl border px-4 py-2 text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (newPass.trim().length < 4) {
                    onToast('Minimal 4 karakter.');
                    return;
                  }
                  setAdminPassword(newPass.trim());
                  setShowPassModal(false);
                  setNewPass('');
                  onToast('Kata sandi diperbarui!');
                }}
                className="rounded-xl bg-[var(--bg-sogan)] px-4 py-2 text-xs font-bold text-[var(--gold-soft)]"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
