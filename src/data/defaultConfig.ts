import type { InvitationConfig, LiveCommand } from '../types/invitation';

export const DEFAULT_CONFIG: InvitationConfig = {
  theme: 'Javanese Wayang Heritage (No-Photo Edition)',
  version: '2.0.0',
  mempelai: {
    pria: {
      namaLengkap: 'Komang Saputra',
      namaPanggilan: 'Komang',
      gelar: 'Putra Ketiga',
      orangTua: 'Bapak Samsudin dan Ibu Kastimah (Almh)',
      instagram: 'Komang Saputr',
      foto: 'assets/images/wayang-pria.svg',
      deskripsi:
        'Seorang pria yang memegang teguh nilai kesantunan, berjiwa ksatria, dan setia membimbing bahtera cinta.',
    },
    wanita: {
      namaLengkap: 'Hidayatush Sholihah',
      namaPanggilan: 'Hida',
      gelar: 'Putri Kedua',
      orangTua: 'Bapak Sriyanto dan Ibu Sutarmi',
      instagram: 'hidayatshh',
      foto: 'assets/images/wayang-wanita.svg',
      deskripsi:
        'Wanita berhati lembut, anggun dalam tutur kata dan laku, laksana Dewi Kamaratih pembawa ketenteraman jiwa.',
    },
  },
  quotes: {
    teks: 'Dan di antara tanda-tanda (kebesaran)-Nya ialah Dia menciptakan pasangan-pasangan untukmu dari jenismu sendiri, agar kamu cenderung dan merasa tenteram kepadanya, dan Dia menjadikan di antaramu rasa kasih dan sayang.',
    sumber: 'QS. Ar-Rum: 21',
    falsafah: 'Cakra Manggilingan Tresna — Manunggaling Roso, Cipto, lan Karso tumuju ing Kamulyan.',
  },
  acara: {
    akad: {
      judul: 'Ijab Kabul / Akad Nikah',
      hari: 'Sabtu Pon',
      tanggal: '16 Januari 2027',
      waktu: '09.00 WIB',
      tempat: 'Rumah Mempelai Wanita',
      alamat: 'Ds. Jawong, 09/03, Kembangarum, Mranggen',
      googleMapsUrl: 'https://goo.gl/maps/SLjQBNp2JqQfReTQ6?g_st=aw',
      calendar: {
        title: 'Akad Nikah Hida & Komang',
        description: 'Akad Nikah Hida & Komang di Rumah Mempelai Wanita',
        location: 'Rumah Mempelai Wanita, Ds. Jawong, 09/03, Kembangarum, Mranggen',
        startDate: '20270116T020000Z',
        endDate: '20270116T040000Z',
      },
    },
    resepsi: {
      judul: 'Pahargyan Temanten / Resepsi',
      hari: 'Sabtu Pon',
      tanggal: '16 Januari 2027',
      waktu: '15.00-selesai',
      tempat: 'Rumah Mempelai Wanita',
      alamat: 'Ds. Jawong, 09/03, Kembangarum, Mranggen',
      googleMapsUrl: 'https://goo.gl/maps/SLjQBNp2JqQfReTQ6?g_st=aw',
      calendar: {
        title: 'Resepsi Pernikahan Hida & Komang',
        description: 'Resepsi Pernikahan Hida & Komang di Rumah Mempelai Wanita',
        location: 'Rumah Mempelai Wanita, Ds. Jawong, 09/03, Kembangarum, Mranggen',
        startDate: '20270116T080000Z',
        endDate: '20270116T120000Z',
      },
    },
    gmapsBarcode: {
      tampilkan: true,
      judul: 'Pindai Barcode Google Maps',
      keterangan:
        'Arahkan kodhak / kamera ponsel panjenengan kagem mbikak pituduh rute navigasi Google Maps tumuju sasana pahargyan.',
      url: 'https://goo.gl/maps/SLjQBNp2JqQfReTQ6?g_st=aw',
    },
  },
  countdownTarget: '2027-01-16T08:00:00+07:00',
  kisah: [
    {
      tahun: '2023',
      judul: 'Pitepangan (Awal Perjumpaan)',
      deskripsi: 'Berawal dari tutur sapa sederhana, terajut rasa saling mengerti dan menghormati.',
    },
    {
      tahun: '2025',
      judul: 'Kidung Tresna (Mengikat Janji)',
      deskripsi:
        'Setelah melangkah bersama melalui suka dan duka, kami meyakini bahwa langkah ini adalah panggilan jiwa untuk saling membersamai hingga akhir hayat.',
    },
    {
      tahun: '2027',
      judul: 'Dhaup Suci (Menuju Mahligai)',
      deskripsi:
        'Dengan restu kedua orang tua dan leluhur, kami menyatukan dua keluarga besar dalam ikatan suci pernikahan berbalut adat Jawa adiluhung.',
    },
  ],
  hadiah: {
    deskripsi:
      'Doa restu panjenengan sedaya sampun dados berkah ingkang tanpa upami tumrap kula sakaliyan. Nanging menawi panjenengan kersa paring tanda katresnan, saged lumantar rekening ing ngandhap menika:',
    rekening: [
      {
        bank: 'BCA / BRI',
        nomor: '083834660392',
        atasNama: 'Hidayatush Sholihah',
        logo: 'BCA',
      },
    ],
    kadoFisik: {
      penerima: 'Hida&Komang',
      telepon: '083334660392',
      alamat: 'Da. Jawong, 09/03, Kembangarum, Mranggen',
    },
  },
  rsvp: {
    whatsappNumber: '6283334660392',
    defaultPesan: 'Sugeng rawuh! Kula ngaturaken matur nuwun inggil serat sedhahanipun.',
    googleSheetUrl:
      'https://script.google.com/macros/s/AKfycbxIhXvOX7SE5qgrAv5A99k1ia0rX_8ycj5Ky1-KSuJoRldcgkf6GXXZsPr6rW8Fe4kktA/exec',
    livePollSeconds: 20,
  },
  audio: {
    judul: 'Kusuma Wijaya',
    mode: 'file',
    src: './assets/audio/kusuma-wijaya.mp3',
  },
};

export const DEFAULT_WA_TEMPLATE = `Assalamu'alaikum Wr. Wb.
Tanpa mengurangi rasa hormat, perkenankan kami mengundang Bapak/Ibu/Saudara/i:

*{{nama}}* ({{kategori}})

untuk menghadiri acara pernikahan kami *Hida & Komang* pada:
Hari/Tanggal : Sabtu Pon, 16 Januari 2027
Lokasi : Ds. Jawong, 09/03, Kembangarum, Mranggen

Buka surat undangan khusus untuk Anda di tautan berikut:
{{link}}

Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir serta memberikan doa restu.
Wassalamu'alaikum Wr. Wb.`;

export const DEFAULT_LIVE_COMMANDS: LiveCommand[] = [];
