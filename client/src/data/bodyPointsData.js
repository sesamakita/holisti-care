/**
 * Database Koordinat Titik Akupunktur & Bekam untuk Visual Body Map
 * View: 'anterior' (tampak depan) | 'posterior' (tampak belakang)
 * Koordinat (x, y) dalam persentase (0 - 100) terhadap kanvas tubuh manusia proporsional
 */

export const ANATOMICAL_POINTS_DB = [
  // ==================== KEPALA & LEHER ====================
  {
    id: 'GV-20',
    aliases: ['gv20', 'gv-20', 'baihui', 'ummu mughits', 'ummul mughits', 'ubun-ubun', 'puncak kepala'],
    name: 'GV-20 (Baihui / Ummu Mughits)',
    view: 'both',
    x: 50,
    y: 6.5,
    category: 'both',
    lokasi: 'Puncak tertinggi kepala (ubun-ubun), perpotongan garis tengah kepala dengan puncak daun telinga.',
    khasiat: 'Meredakan sakit kepala, vertigo, menstabilkan hipertensi, menaikkan energi Qi yang drop, menenangkan ansietas.'
  },
  {
    id: 'GB-20',
    aliases: ['gb20', 'gb-20', 'fengchi', 'al-akhda\'ain', 'al akhdaain', 'al-akhdain', 'leher samping', 'tengkuk'],
    name: 'GB-20 (Fengchi / Al-Akhda\'ain)',
    view: 'posterior',
    pairs: [
      { x: 44, y: 16.5, label: 'Kiri' },
      { x: 56, y: 16.5, label: 'Kanan' }
    ],
    category: 'both',
    lokasi: 'Cekungan suboksipital di belakang leher, antara m. trapezius dan m. sternocleidomastoideus.',
    khasiat: 'Titik kunci sakit kepala, leher kaku, hipertensi, mata lelah, flu, dan pusing berputar.'
  },
  {
    id: 'GV-14',
    aliases: ['gv14', 'gv-14', 'dazhui', 'al-kahil', 'al kahil', 'punuk', 'c7', 'c7-t1'],
    name: 'GV-14 (Dazhui / Al-Kahil)',
    view: 'posterior',
    x: 50,
    y: 20.5,
    category: 'both',
    lokasi: 'Di punuk leher bawah, tepat di bawah tonjolan ruas tulang leher ke-7 (vertebra prominens / C7-T1).',
    khasiat: 'Titik induk bekam & akupunktur: regulasi saraf otonom, demam, imunomodulator, bronkitis, hipertensi.'
  },

  // ==================== PUNDAK & PUNGGUNG (POSTERIOR) ====================
  {
    id: 'GB-21',
    aliases: ['gb21', 'gb-21', 'jianjing', 'al-katifain', 'katifain', 'pundak', 'bahu'],
    name: 'GB-21 (Jianjing / Al-Katifain)',
    view: 'posterior',
    pairs: [
      { x: 37, y: 22, label: 'Bahu Kiri' },
      { x: 63, y: 22, label: 'Bahu Kanan' }
    ],
    category: 'both',
    lokasi: 'Di pertengahan garis antara puncak bahu (akromion) dan ruas tulang leher C7 (m. trapezius).',
    khasiat: 'Meredakan ketegangan pundak, kram leher, sakit kepala tegang, kekakuan akibat stres/tensi.'
  },
  {
    id: 'BL-13',
    aliases: ['bl13', 'bl-13', 'feishu', 'titik paru', 'paru-paru punggung'],
    name: 'BL-13 (Feishu / Titik Paru Punggung)',
    view: 'posterior',
    pairs: [
      { x: 45, y: 28, label: 'Kiri (T3)' },
      { x: 55, y: 28, label: 'Kanan (T3)' }
    ],
    category: 'both',
    lokasi: 'Punggung atas, 1,5 Cun ke samping dari batas bawah tonjolan ruas tulang punggung T3.',
    khasiat: 'Titik utama batuk, asma, bronkitis, sesak nafas, TBC, dan pembersihan residu asap rokok.'
  },
  {
    id: 'BL-15',
    aliases: ['bl15', 'bl-15', 'xinshu', 'titik jantung', 'jantung punggung'],
    name: 'BL-15 (Xinshu / Titik Jantung Punggung)',
    view: 'posterior',
    pairs: [
      { x: 45, y: 33, label: 'Kiri (T5)' },
      { x: 55, y: 33, label: 'Kanan (T5)' }
    ],
    category: 'both',
    lokasi: 'Punggung atas, 1,5 Cun ke samping dari batas bawah ruas tulang belakang torakal ke-5 (T5).',
    khasiat: 'Dada berdebar, insomnia, hipertensi, kecemasan, kelelahan jantung.'
  },
  {
    id: 'BL-18',
    aliases: ['bl18', 'bl-18', 'ganshu', 'titik hati', 'liver punggung'],
    name: 'BL-18 (Ganshu / Titik Hati Punggung)',
    view: 'posterior',
    pairs: [
      { x: 45, y: 40, label: 'Kiri (T9)' },
      { x: 55, y: 40, label: 'Kanan (T9)' }
    ],
    category: 'both',
    lokasi: 'Punggung tengah, 1,5 Cun ke samping dari batas bawah ruas tulang belakang torakal ke-9 (T9).',
    khasiat: 'Sakit mata, hepatitis, emosi meledak-ledak, darah tinggi karena sindrom Liver Yang, kolesterol.'
  },
  {
    id: 'BL-20',
    aliases: ['bl20', 'bl-20', 'pishu', 'titik limpa', 'lambung punggung'],
    name: 'BL-20 (Pishu / Titik Limpa-Lambung Punggung)',
    view: 'posterior',
    pairs: [
      { x: 45, y: 45, label: 'Kiri (T11)' },
      { x: 55, y: 45, label: 'Kanan (T11)' }
    ],
    category: 'both',
    lokasi: 'Punggung bawah, 1,5 Cun ke samping dari batas bawah ruas tulang belakang torakal ke-11 (T11).',
    khasiat: 'Gangguan maag, kembung, pencernaan lemah, mual kronis, badan lemas.'
  },
  {
    id: 'BL-23',
    aliases: ['bl23', 'bl-23', 'shenshu', 'al-qathn', 'al qathn', 'titik ginjal', 'pinggang'],
    name: 'BL-23 (Shenshu / Al-Qathn)',
    view: 'posterior',
    pairs: [
      { x: 45, y: 50, label: 'Pinggang Kiri (L2)' },
      { x: 55, y: 50, label: 'Pinggang Kanan (L2)' }
    ],
    category: 'both',
    lokasi: 'Pinggang belakang, 1,5 Cun ke samping kiri dan kanan dari batas bawah ruas tulang lumbal 2 (L2).',
    khasiat: 'Nyeri pinggang bawah (LBP), vitalitas ginjal, sering kencing malam, kelelahan kronis.'
  },
  {
    id: 'GB-30',
    aliases: ['gb30', 'gb-30', 'huantiao', 'al-warik', 'al warik', 'pinggul', 'pantat', 'panggul'],
    name: 'GB-30 (Huantiao / Al-Warik)',
    view: 'posterior',
    pairs: [
      { x: 38, y: 59, label: 'Pantat Kiri' },
      { x: 62, y: 59, label: 'Pantat Kanan' }
    ],
    category: 'both',
    lokasi: 'Pada 1/3 lateral garis penghubung trokanter mayor femur dan hiatus sakralis (area pantat/pinggul).',
    khasiat: 'Saraf kejepit skiatika (ischialgia), nyeri panggul, kebas paha/kaki, lumpuh tungkai.'
  },
  {
    id: 'BL-40',
    aliases: ['bl40', 'bl-40', 'weizhong', 'lipat lutut', 'belakang lutut'],
    name: 'BL-40 (Weizhong)',
    view: 'posterior',
    pairs: [
      { x: 43, y: 76, label: 'Lutut Belakang Kiri' },
      { x: 57, y: 76, label: 'Lutut Belakang Kanan' }
    ],
    category: 'both',
    lokasi: 'Tepat di tengah lipatan fosa poplitea (belakang lutut).',
    khasiat: 'Titik komando seluruh punggung dan pinggang, sciatica, kram betis, detoksifikasi darah panas.'
  },

  // ==================== DADA & PERUT (ANTERIOR) ====================
  {
    id: 'CV-17',
    aliases: ['cv17', 'cv-17', 'danzhong', 'tanzhong', 'tengah dada', 'ulu dada'],
    name: 'CV-17 (Danzhong / Titik Mu Perikardium)',
    view: 'anterior',
    x: 50,
    y: 31,
    category: 'akupunktur',
    lokasi: 'Garis tengah dada depan, sejajar dengan sela iga ke-4 (setinggi puting susu pada pria).',
    khasiat: 'Sesak nafas, dada tertekan, cegukan, asma, ansietas, memperlancar ASI.'
  },
  {
    id: 'CV-12',
    aliases: ['cv12', 'cv-12', 'zhongwan', 'ulu hati', 'tengah perut'],
    name: 'CV-12 (Zhongwan / Titik Mu Lambung)',
    view: 'anterior',
    x: 50,
    y: 41,
    category: 'akupunktur',
    lokasi: 'Garis tengah perut, 4 Cun (5 jari) di atas pusar.',
    khasiat: 'Sakit maag akut/kronis, asam lambung (GERD), kembung, mual muntah, gangguan nafsu makan.'
  },
  {
    id: 'CV-6',
    aliases: ['cv6', 'cv-6', 'qihai', 'bawah pusar', 'lautan energi'],
    name: 'CV-6 (Qihai / Samudra Energi)',
    view: 'anterior',
    x: 50,
    y: 49.5,
    category: 'akupunktur',
    lokasi: 'Garis tengah perut bawah, 1,5 Cun (2 jari) tepat di bawah pusar.',
    khasiat: 'Memperkuat stamina tubuh (Qi), lemas setelah sakit, perut kembung, masalah buang air.'
  },
  {
    id: 'CV-4',
    aliases: ['cv4', 'cv-4', 'guanyuan', 'gerbang energi'],
    name: 'CV-4 (Guanyuan)',
    view: 'anterior',
    x: 50,
    y: 53,
    category: 'both',
    lokasi: 'Garis tengah perut bawah, 3 Cun (4 jari) tepat di bawah pusar.',
    khasiat: 'Vitalitas reproduksi, nyeri menstruasi, keputihan, kelemahan fisik umum, retensi urin.'
  },
  {
    id: 'LU-1',
    aliases: ['lu1', 'lu-1', 'zhongfu', 'dada atas', 'bawah selangka'],
    name: 'LU-1 (Zhongfu / Titik Alarm Paru)',
    view: 'anterior',
    pairs: [
      { x: 36, y: 25, label: 'Dada Kiri' },
      { x: 64, y: 25, label: 'Dada Kanan' }
    ],
    category: 'both',
    lokasi: 'Dada atas bagian luar, sela iga ke-1 di bawah tulang selangka (6 Cun dari garis tengah).',
    khasiat: 'Batuk sesak, nyeri dada depan, bronkitis, asma, dada terasa penuh.'
  },

  // ==================== TANGAN & LENGAN ====================
  {
    id: 'LU-5',
    aliases: ['lu5', 'lu-5', 'chize', 'siku dalam'],
    name: 'LU-5 (Chize)',
    view: 'anterior',
    pairs: [
      { x: 26, y: 43, label: 'Siku Kiri' },
      { x: 74, y: 43, label: 'Siku Kanan' }
    ],
    category: 'akupunktur',
    lokasi: 'Di lipatan siku sisi luar (radial) dari tendon otot bisep.',
    khasiat: 'Menurunkan demam tinggi, batuk berdahak kental/panas, radang tenggorokan akut.'
  },
  {
    id: 'PC-6',
    aliases: ['pc6', 'pc-6', 'neiguan', 'pergelangan tangan dalam'],
    name: 'PC-6 (Neiguan)',
    view: 'anterior',
    pairs: [
      { x: 21, y: 53, label: 'Tangan Kiri' },
      { x: 79, y: 53, label: 'Tangan Kanan' }
    ],
    category: 'akupunktur',
    lokasi: '2 Cun (3 jari) di atas lipatan pergelangan tangan sisi dalam, di antara dua urat tendon.',
    khasiat: 'Mual, muntah, mabuk perjalanan, dada berdebar-debar, serangan panik, insomnia.'
  },
  {
    id: 'LU-7',
    aliases: ['lu7', 'lu-7', 'lieque', 'lengan bawah luar'],
    name: 'LU-7 (Lieque)',
    view: 'anterior',
    pairs: [
      { x: 20, y: 52, label: 'Lengan Kiri' },
      { x: 80, y: 52, label: 'Lengan Kanan' }
    ],
    category: 'akupunktur',
    lokasi: '1,5 Cun di atas lipatan pergelangan tangan segaris ibu jari, di atas tonjolan prosesus stiloideus.',
    khasiat: 'Sakit kepala sebelah/belakang, leher kaku, batuk flu, asma, parese wajah.'
  },
  {
    id: 'LI-4',
    aliases: ['li4', 'li-4', 'hegu', 'punggung tangan', 'sela telunjuk jempol'],
    name: 'LI-4 (Hegu)',
    view: 'both',
    pairs: [
      { x: 17, y: 56.5, label: 'Tangan Kiri' },
      { x: 83, y: 56.5, label: 'Tangan Kanan' }
    ],
    category: 'both',
    lokasi: 'Punggung tangan, di anyaman antara tulang metakarpal 1 (jempol) dan 2 (telunjuk).',
    khasiat: 'Pereda nyeri nomor satu seluruh tubuh: sakit gigi, sakit kepala frontal, demam, sinus.'
  },

  // ==================== TUNGKAI & KAKI ====================
  {
    id: 'ST-36',
    aliases: ['st36', 'st-36', 'zusanli', 'bawah lutut luar', 'kaki tiga mil'],
    name: 'ST-36 (Zusanli)',
    view: 'anterior',
    pairs: [
      { x: 42.5, y: 72, label: 'Kaki Kiri' },
      { x: 57.5, y: 72, label: 'Kaki Kanan' }
    ],
    category: 'both',
    lokasi: '3 Cun (4 jari) di bawah tempurung lutut, 1 jari tangan ke arah luar dari tulang kering (tibia).',
    khasiat: 'Titik vitalitas nomor 1: menambah energi, memperkuat lambung, imunitas, dan kaki lemas.'
  },
  {
    id: 'SP-6',
    aliases: ['sp6', 'sp-6', 'sanyinjiao', 'mata kaki dalam'],
    name: 'SP-6 (Sanyinjiao)',
    view: 'anterior',
    pairs: [
      { x: 46.5, y: 87, label: 'Kaki Kiri' },
      { x: 53.5, y: 87, label: 'Kaki Kanan' }
    ],
    category: 'both',
    lokasi: '3 Cun (4 jari) di atas tonjolan mata kaki bagian dalam, tepat di tepi belakang tulang kering.',
    khasiat: 'Gangguan menstruasi, sulit tidur, masalah ginekologi/prostat, hipertensi, pencernaan.'
  },
  {
    id: 'LR-3',
    aliases: ['lr3', 'lr-3', 'lv3', 'lv-3', 'taichong', 'punggung kaki'],
    name: 'LR-3 (Taichong)',
    view: 'anterior',
    pairs: [
      { x: 46, y: 94, label: 'Kaki Kiri' },
      { x: 54, y: 94, label: 'Kaki Kanan' }
    ],
    category: 'both',
    lokasi: 'Punggung kaki, di lekukan antara pertemuan tulang jari kaki pertama (jempol) dan kedua.',
    khasiat: 'Menurunkan stres, kemarahan, hipertensi, sakit kepala migrain, merilekskan kejang otot.'
  },
  {
    id: 'ST-41',
    aliases: ['st41', 'st-41', 'jiexi', 'zhohrul qadam', 'zhohrul qodam', 'punggung kaki'],
    name: 'ST-41 (Jiexi / Zhohrul Qadam)',
    view: 'anterior',
    pairs: [
      { x: 46, y: 92, label: 'Pergelangan Kaki Kiri' },
      { x: 54, y: 92, label: 'Pergelangan Kaki Kanan' }
    ],
    category: 'both',
    lokasi: 'Di lekukan tengah lipatan sendi pergelangan kaki depan, antara 2 urat tendon.',
    khasiat: 'Titik sunnah bekam kaki, sakit pergelangan kaki, pusing kepala, perut kembung.'
  }
];

/**
 * Mencari titik di database berdasarkan teks nama atau kode yang dikembalikan AI
 */
export function findMatchingPoint(pointString) {
  if (!pointString || typeof pointString !== 'string') return null;
  const clean = pointString.toLowerCase().trim();

  // 1. Coba cocokkan id persis
  for (const item of ANATOMICAL_POINTS_DB) {
    if (clean.includes(item.id.toLowerCase())) {
      return item;
    }
  }

  // 2. Coba cocokkan alias
  for (const item of ANATOMICAL_POINTS_DB) {
    for (const alias of item.aliases) {
      if (clean.includes(alias)) {
        return item;
      }
    }
  }

  return null;
}
