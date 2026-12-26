import { DEFAULT_CONFIG } from '../data/defaultConfig';
import type { GuestEntry, InvitationConfig, LiveCommand, RsvpWish } from '../types/invitation';

const CONFIG_STORAGE_KEY = 'wayang_invitation_config_v2';
const WISHES_STORAGE_KEY = 'wayang_invitation_wishes_v2';
const GUESTS_STORAGE_KEY = 'wayang_invitation_guests_v2';
const COMMANDS_STORAGE_KEY = 'wayang_invitation_commands_v2';
const PASS_STORAGE_KEY = 'wayang_admin_pass_v2';
const DEFAULT_PASS = 'hida2027';

export function getGuestFromUrl(): { name: string; category: string | null; isPersonalized: boolean } {
  const searchParams = new URLSearchParams(window.location.search);
  const hashQuery = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '';
  const hashParams = new URLSearchParams(hashQuery);

  const rawName =
    searchParams.get('to') ||
    searchParams.get('guest') ||
    searchParams.get('u') ||
    hashParams.get('to') ||
    hashParams.get('guest');

  const rawCat = searchParams.get('p') || searchParams.get('k') || hashParams.get('p');

  if (rawName && rawName.trim()) {
    const clean = rawName.replace(/\+/g, ' ').trim().slice(0, 120);
    return {
      name: clean,
      category: rawCat ? rawCat.replace(/\+/g, ' ').trim().slice(0, 50) : null,
      isPersonalized: true,
    };
  }
  return { name: 'Tamu Undangan', category: null, isPersonalized: false };
}

export async function loadConfig(): Promise<InvitationConfig> {
  try {
    const saved = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (saved) {
      return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
    }
  } catch {
    // ignore storage errors
  }

  try {
    const res = await fetch('./config.json', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as Partial<InvitationConfig>;
      return { ...DEFAULT_CONFIG, ...json };
    }
  } catch {
    // fallback to embedded DEFAULT_CONFIG
  }
  return DEFAULT_CONFIG;
}

export function saveConfig(cfg: InvitationConfig): void {
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
}

export function resetConfig(): InvitationConfig {
  localStorage.removeItem(CONFIG_STORAGE_KEY);
  return DEFAULT_CONFIG;
}

export function getAdminPassword(): string {
  return localStorage.getItem(PASS_STORAGE_KEY) || DEFAULT_PASS;
}

export function setAdminPassword(newPass: string): void {
  localStorage.setItem(PASS_STORAGE_KEY, newPass);
}

export function loadLocalWishes(): RsvpWish[] {
  try {
    const raw = localStorage.getItem(WISHES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RsvpWish[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalWishes(wishes: RsvpWish[]): void {
  localStorage.setItem(WISHES_STORAGE_KEY, JSON.stringify(wishes));
}

export function loadLocalCommands(): LiveCommand[] {
  try {
    const raw = localStorage.getItem(COMMANDS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LiveCommand[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalCommands(cmds: LiveCommand[]): void {
  localStorage.setItem(COMMANDS_STORAGE_KEY, JSON.stringify(cmds));
}

export function loadSavedGuests(): GuestEntry[] {
  try {
    const raw = localStorage.getItem(GUESTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as GuestEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveGuests(guests: GuestEntry[]): void {
  localStorage.setItem(GUESTS_STORAGE_KEY, JSON.stringify(guests));
}

export interface SheetSyncResult {
  wishes: RsvpWish[];
  commands: LiveCommand[];
  ok: boolean;
  error?: string;
}

export async function fetchFromGoogleSheet(url: string): Promise<SheetSyncResult> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return { wishes: [], commands: [], ok: false, error: 'URL Apps Script kosong.' };

  try {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${cleanUrl}${sep}action=sync&t=${Date.now()}`, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = (await res.json()) as {
      status?: string;
      data?: Array<Partial<RsvpWish>>;
      commands?: Array<Partial<LiveCommand>>;
    };

    const wishes: RsvpWish[] = Array.isArray(payload.data)
      ? payload.data.map((row, idx) => ({
          id: row.id || `sheet_${row.timestamp || idx}_${row.nama || 'tamu'}`,
          nama: String(row.nama || 'Tamu Undangan'),
          kehadiran: (row.kehadiran as RsvpWish['kehadiran']) || 'hadir',
          jumlah: Number(row.jumlah) || 1,
          pesan: String(row.pesan || '-'),
          waktu: String(row.waktu || ''),
          timestamp: Number(row.timestamp) || Date.now() - idx * 1000,
          source: 'sheet',
        }))
      : [];

    const commands: LiveCommand[] = Array.isArray(payload.commands)
      ? payload.commands.map((cmd, idx) => ({
          id: cmd.id || `cmd_${idx}`,
          type: (cmd.type as LiveCommand['type']) || 'BANNER',
          title: String(cmd.title || 'Info Acara'),
          message: String(cmd.message || ''),
          active: Boolean(cmd.active),
          updatedAt: String(cmd.updatedAt || new Date().toISOString()),
        }))
      : [];

    return { wishes, commands, ok: true };
  } catch (err) {
    return {
      wishes: [],
      commands: [],
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal terhubung ke Google Sheets',
    };
  }
}

export async function postToGoogleSheet(
  url: string,
  body: Record<string, unknown>
): Promise<boolean> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return false;
  try {
    await fetch(cleanUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
    });
    return true;
  } catch {
    return false;
  }
}

export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * Google Apps Script — Live RSVP & Live Command Undangan Digital (GitHub Pages Compatible)
 * Cara pasang:
 * 1. Buka https://sheets.new -> buat 2 sheet: "RSVP" dan "LiveCommands"
 * 2. Extensions -> Apps Script -> tempel kode ini -> Save
 * 3. Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone
 * 4. Salin Web App URL (/exec) dan tempel di Panel Admin Undangan.
 */

function ensureSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var rsvp = ss.getSheetByName('RSVP') || ss.insertSheet('RSVP');
  if (rsvp.getLastRow() === 0) {
    rsvp.appendRow(['Timestamp', 'Waktu', 'Nama', 'Kehadiran', 'Jumlah', 'Pesan']);
  }
  var cmds = ss.getSheetByName('LiveCommands') || ss.insertSheet('LiveCommands');
  if (cmds.getLastRow() === 0) {
    cmds.appendRow(['ID', 'Type', 'Title', 'Message', 'Active', 'UpdatedAt']);
    cmds.appendRow(['cmd_1', 'BANNER', 'Info Kehadiran', 'Mohon hadir 15 menit sebelum akad nikah dimulai.', 'FALSE', new Date().toISOString()]);
  }
  return { rsvp: rsvp, cmds: cmds };
}

function doGet(e) {
  var sheets = ensureSheets();
  var rsvpRows = sheets.rsvp.getDataRange().getValues();
  var wishes = [];
  for (var i = 1; i < rsvpRows.length; i++) {
    var r = rsvpRows[i];
    if (!r[2]) continue;
    wishes.push({
      id: 'sheet_' + i + '_' + (r[0] || i),
      timestamp: Number(r[0]) || Date.now(),
      waktu: String(r[1] || ''),
      nama: String(r[2] || ''),
      kehadiran: String(r[3] || 'hadir'),
      jumlah: Number(r[4]) || 1,
      pesan: String(r[5] || '')
    });
  }

  var cmdRows = sheets.cmds.getDataRange().getValues();
  var commands = [];
  for (var j = 1; j < cmdRows.length; j++) {
    var c = cmdRows[j];
    if (!c[0]) continue;
    commands.push({
      id: String(c[0]),
      type: String(c[1] || 'BANNER'),
      title: String(c[2] || ''),
      message: String(c[3] || ''),
      active: String(c[4]).toUpperCase() === 'TRUE' || c[4] === true,
      updatedAt: String(c[5] || '')
    });
  }

  return ContentService
    .createTextOutput(JSON.stringify({ status: 'success', data: wishes, commands: commands }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var sheets = ensureSheets();
  var payload = JSON.parse(e.postData.contents || '{}');

  if (payload.action === 'set_command') {
    var cmdRows = sheets.cmds.getDataRange().getValues();
    var foundRow = -1;
    for (var i = 1; i < cmdRows.length; i++) {
      if (String(cmdRows[i][0]) === String(payload.id)) {
        foundRow = i + 1;
        break;
      }
    }
    var rowData = [
      payload.id || ('cmd_' + Date.now()),
      payload.type || 'BANNER',
      payload.title || 'Pengumuman',
      payload.message || '',
      payload.active ? 'TRUE' : 'FALSE',
      new Date().toISOString()
    ];
    if (foundRow > 0) {
      sheets.cmds.getRange(foundRow, 1, 1, 6).setValues([rowData]);
    } else {
      sheets.cmds.appendRow(rowData);
    }
    return ContentService.createTextOutput(JSON.stringify({ status: 'ok' })).setMimeType(ContentService.MimeType.JSON);
  }

  sheets.rsvp.appendRow([
    payload.timestamp || Date.now(),
    payload.waktu || new Date().toLocaleString('id-ID'),
    payload.nama || 'Tamu Undangan',
    payload.kehadiran || 'hadir',
    payload.jumlah || 1,
    payload.pesan || '-'
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ status: 'ok' }))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
