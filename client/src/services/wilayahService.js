// client/src/services/wilayahService.js
// Service untuk mengambil data resmi wilayah administrasi Indonesia (Kemendagri)
// Diadaptasi dari dekati_web/src/services/wilayahService.ts dengan multi-mirror & cache

export function toTitleCase(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

const KNOWN_KELURAHAN_SET = new Set([
  'DODUNG',
  'LOMPIO',
  'TANO BONUNUNGAN',
  'TANO BUNUNUNGAN',
  'TINAKIN LAUT'
]);

const KNOWN_BPS_KELURAHAN_CODES = new Set([
  '7211040003',
  '7211040004',
  '7211040005'
]);

function createVillageResult(type, cleanName) {
  const titleName = toTitleCase(cleanName);
  const prefix = type === 'kelurahan' ? 'Kelurahan' : 'Desa';
  return {
    type,
    prefix,
    cleanName: titleName,
    fullName: `${prefix} ${titleName}`
  };
}

/**
 * Deteksi otomatis apakah wilayah tingkat IV bertipe Desa atau Kelurahan
 */
export function detectVillageType({ villageCode = '', villageName = '', regencyName = '' } = {}) {
  const upperName = String(villageName).toUpperCase().trim();
  const upperReg = String(regencyName).toUpperCase().trim();
  const cleanCode = String(villageCode).replace(/\D/g, '');

  const cleanName = upperName
    .replace(/^(PEMERINTAH\s+)?(KELURAHAN|DESA|KAMPUNG|GAMPONG|NAGARI|PEKON|LEMBANG)\s+/i, '')
    .trim();

  if (upperName.startsWith('KELURAHAN ') || upperName.includes('KELURAHAN')) {
    return createVillageResult('kelurahan', cleanName);
  }

  if (
    upperName.startsWith('DESA ') ||
    upperName.includes('DESA') ||
    upperName.startsWith('GAMPONG ') ||
    upperName.startsWith('KAMPUNG ') ||
    upperName.startsWith('NAGARI ')
  ) {
    return createVillageResult('desa', cleanName);
  }

  const isCity =
    cleanCode.startsWith('31') ||
    upperReg.startsWith('KOTA ') ||
    upperReg.startsWith('KODYA ') ||
    upperReg === 'KOTA';

  if (isCity) {
    return createVillageResult('kelurahan', cleanName);
  }

  let isKelurahanByCode = null;
  if (String(villageCode).includes('.')) {
    const parts = String(villageCode).split('.');
    if (parts.length >= 4) {
      if (parts[3].startsWith('1')) isKelurahanByCode = true;
      else if (parts[3].startsWith('2')) isKelurahanByCode = false;
    }
  } else if (cleanCode.length === 10) {
    const vilIndicator = cleanCode.charAt(6);
    if (vilIndicator === '1') isKelurahanByCode = true;
    else if (vilIndicator === '2') isKelurahanByCode = false;
  }

  if (isKelurahanByCode !== null) {
    return createVillageResult(isKelurahanByCode ? 'kelurahan' : 'desa', cleanName);
  }

  if (KNOWN_BPS_KELURAHAN_CODES.has(cleanCode) || KNOWN_KELURAHAN_SET.has(upperName)) {
    return createVillageResult('kelurahan', cleanName);
  }

  return createVillageResult('desa', cleanName);
}

// 38 Provinsi Resmi Indonesia (Kemendagri) sebagai fallback terjamin
export const ALL_INDONESIA_PROVINCES = [
  { id: '11', name: 'Aceh' },
  { id: '12', name: 'Sumatera Utara' },
  { id: '13', name: 'Sumatera Barat' },
  { id: '14', name: 'Riau' },
  { id: '15', name: 'Jambi' },
  { id: '16', name: 'Sumatera Selatan' },
  { id: '17', name: 'Bengkulu' },
  { id: '18', name: 'Lampung' },
  { id: '19', name: 'Kepulauan Bangka Belitung' },
  { id: '21', name: 'Kepulauan Riau' },
  { id: '31', name: 'DKI Jakarta' },
  { id: '32', name: 'Jawa Barat' },
  { id: '33', name: 'Jawa Tengah' },
  { id: '34', name: 'DI Yogyakarta' },
  { id: '35', name: 'Jawa Timur' },
  { id: '36', name: 'Banten' },
  { id: '51', name: 'Bali' },
  { id: '52', name: 'Nusa Tenggara Barat' },
  { id: '53', name: 'Nusa Tenggara Timur' },
  { id: '61', name: 'Kalimantan Barat' },
  { id: '62', name: 'Kalimantan Tengah' },
  { id: '63', name: 'Kalimantan Selatan' },
  { id: '64', name: 'Kalimantan Timur' },
  { id: '65', name: 'Kalimantan Utara' },
  { id: '71', name: 'Sulawesi Utara' },
  { id: '72', name: 'Sulawesi Tengah' },
  { id: '73', name: 'Sulawesi Selatan' },
  { id: '74', name: 'Sulawesi Tenggara' },
  { id: '75', name: 'Gorontalo' },
  { id: '76', name: 'Sulawesi Barat' },
  { id: '81', name: 'Maluku' },
  { id: '82', name: 'Maluku Utara' },
  { id: '91', name: 'Papua Barat' },
  { id: '92', name: 'Papua Barat Daya' },
  { id: '93', name: 'Papua Selatan' },
  { id: '94', name: 'Papua' },
  { id: '95', name: 'Papua Tengah' },
  { id: '96', name: 'Papua Pegunungan' }
];

const cache = {
  provinces: null,
  regencies: new Map(),
  districts: new Map(),
  villages: new Map()
};

async function fetchFromUrl(url, timeoutMs = 5000) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch {
    // lanjut ke mirror berikutnya
  }
  return null;
}

export const wilayahService = {
  async getProvinces() {
    if (cache.provinces && cache.provinces.length > 0) {
      return cache.provinces;
    }

    const storageKey = 'holisticare_kemendagri_provinces_v1';
    try {
      const local = localStorage.getItem(storageKey);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length >= 30) {
          cache.provinces = parsed;
          return parsed;
        }
      }
    } catch {
      // ignore
    }

    const urls = [
      'https://cdn.jsdelivr.net/gh/ibnux/data-indonesia/provinsi.json',
      'https://raw.githubusercontent.com/ibnux/data-indonesia/master/provinsi.json',
      'https://emsifa.github.io/api-wilayah-indonesia/api/provinces.json'
    ];

    for (const url of urls) {
      const raw = await fetchFromUrl(url);
      if (raw && raw.length > 0) {
        const normalized = raw.map((item) => ({
          id: String(item.id),
          name: toTitleCase(item.nama || item.name || '')
        }));
        cache.provinces = normalized;
        try {
          localStorage.setItem(storageKey, JSON.stringify(normalized));
        } catch {
          // ignore
        }
        return normalized;
      }
    }

    cache.provinces = ALL_INDONESIA_PROVINCES;
    return ALL_INDONESIA_PROVINCES;
  },

  async getRegencies(provinceId) {
    if (!provinceId) return [];
    if (cache.regencies.has(provinceId)) {
      return cache.regencies.get(provinceId);
    }

    const storageKey = `holisticare_kemendagri_reg_v1_${provinceId}`;
    try {
      const local = sessionStorage.getItem(storageKey);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length > 0) {
          cache.regencies.set(provinceId, parsed);
          return parsed;
        }
      }
    } catch {
      // ignore
    }

    const urls = [
      `https://cdn.jsdelivr.net/gh/ibnux/data-indonesia/kabupaten/${provinceId}.json`,
      `https://raw.githubusercontent.com/ibnux/data-indonesia/master/kabupaten/${provinceId}.json`,
      `https://emsifa.github.io/api-wilayah-indonesia/api/regencies/${provinceId}.json`
    ];

    for (const url of urls) {
      const raw = await fetchFromUrl(url);
      if (raw && raw.length > 0) {
        const normalized = raw.map((item) => ({
          id: String(item.id),
          province_id: provinceId,
          name: toTitleCase(item.nama || item.name || '')
        }));
        cache.regencies.set(provinceId, normalized);
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(normalized));
        } catch {
          // ignore
        }
        return normalized;
      }
    }

    return [];
  },

  async getDistricts(regencyId) {
    if (!regencyId) return [];
    if (cache.districts.has(regencyId)) {
      return cache.districts.get(regencyId);
    }

    const storageKey = `holisticare_kemendagri_dist_v1_${regencyId}`;
    try {
      const local = sessionStorage.getItem(storageKey);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length > 0) {
          cache.districts.set(regencyId, parsed);
          return parsed;
        }
      }
    } catch {
      // ignore
    }

    const urls = [
      `https://cdn.jsdelivr.net/gh/ibnux/data-indonesia/kecamatan/${regencyId}.json`,
      `https://raw.githubusercontent.com/ibnux/data-indonesia/master/kecamatan/${regencyId}.json`,
      `https://emsifa.github.io/api-wilayah-indonesia/api/districts/${regencyId}.json`
    ];

    for (const url of urls) {
      const raw = await fetchFromUrl(url);
      if (raw && raw.length > 0) {
        const normalized = raw.map((item) => ({
          id: String(item.id),
          regency_id: regencyId,
          name: toTitleCase(item.nama || item.name || '')
        }));
        cache.districts.set(regencyId, normalized);
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(normalized));
        } catch {
          // ignore
        }
        return normalized;
      }
    }

    return [];
  },

  async getVillages(districtId) {
    if (!districtId) return [];
    if (cache.villages.has(districtId)) {
      return cache.villages.get(districtId);
    }

    const storageKey = `holisticare_kemendagri_vil_v1_${districtId}`;
    try {
      const local = sessionStorage.getItem(storageKey);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length > 0) {
          cache.villages.set(districtId, parsed);
          return parsed;
        }
      }
    } catch {
      // ignore
    }

    const urls = [
      `https://cdn.jsdelivr.net/gh/ibnux/data-indonesia/kelurahan/${districtId}.json`,
      `https://raw.githubusercontent.com/ibnux/data-indonesia/master/kelurahan/${districtId}.json`,
      `https://emsifa.github.io/api-wilayah-indonesia/api/villages/${districtId}.json`
    ];

    for (const url of urls) {
      const raw = await fetchFromUrl(url);
      if (raw && raw.length > 0) {
        const normalized = raw.map((item) => ({
          id: String(item.id),
          district_id: districtId,
          name: toTitleCase(item.nama || item.name || '')
        }));
        cache.villages.set(districtId, normalized);
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(normalized));
        } catch {
          // ignore
        }
        return normalized;
      }
    }

    return [];
  }
};
