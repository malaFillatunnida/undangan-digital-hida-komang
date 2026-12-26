export interface MempelaiPerson {
  namaLengkap: string;
  namaPanggilan: string;
  gelar: string;
  orangTua: string;
  instagram: string;
  foto: string;
  deskripsi: string;
}

export interface AcaraDetail {
  judul: string;
  hari: string;
  tanggal: string;
  waktu: string;
  tempat: string;
  alamat: string;
  googleMapsUrl: string;
  calendar: {
    title: string;
    description: string;
    location: string;
    startDate: string;
    endDate: string;
  };
}

export interface KisahItem {
  tahun: string;
  judul: string;
  deskripsi: string;
}

export interface RekeningItem {
  bank: string;
  nomor: string;
  atasNama: string;
  logo: string;
}

export interface InvitationConfig {
  theme: string;
  version: string;
  mempelai: {
    pria: MempelaiPerson;
    wanita: MempelaiPerson;
  };
  quotes: {
    teks: string;
    sumber: string;
    falsafah: string;
  };
  acara: {
    akad: AcaraDetail;
    resepsi: AcaraDetail;
    gmapsBarcode: {
      tampilkan: boolean;
      judul: string;
      keterangan: string;
      url: string;
    };
  };
  countdownTarget: string;
  kisah: KisahItem[];
  hadiah: {
    deskripsi: string;
    rekening: RekeningItem[];
    kadoFisik: {
      penerima: string;
      telepon: string;
      alamat: string;
    };
  };
  rsvp: {
    whatsappNumber: string;
    defaultPesan: string;
    googleSheetUrl: string;
    livePollSeconds?: number;
  };
  audio: {
    judul: string;
    mode: 'synth' | 'file';
    src: string;
  };
}

export type AttendanceStatus = 'hadir' | 'tidak_hadir' | 'ragu';

export interface RsvpWish {
  id: string;
  nama: string;
  kehadiran: AttendanceStatus;
  jumlah: number;
  pesan: string;
  waktu: string;
  timestamp: number;
  source?: 'local' | 'sheet';
}

export interface LiveCommand {
  id: string;
  type: 'BANNER' | 'STATUS_ACARA' | 'SHOW_GIFT' | 'HIGHLIGHT_LINK';
  title: string;
  message: string;
  active: boolean;
  updatedAt: string;
}

export interface GuestEntry {
  id: string;
  nama: string;
  kategori: string;
  telepon: string;
  link: string;
  waMessage: string;
  sent: boolean;
}
