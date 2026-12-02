/**
 * Helper operasional klinik: tanggal/jam WIB & penomoran antrean anti-tabrakan
 */

export function getJakartaDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

export function getJakartaTimeString(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date);
}

/**
 * Menghasilkan nomor antrean berikutnya berdasarkan nilai maksimum prefix pada tanggal terkait
 * (tidak bentrok meski ada antrean yang dibatalkan atau dihapus)
 */
export async function generateNextQueueNumber(db, providerId, scheduledDate, prefix = 'A') {
  const { data } = await db
    .from('bookings')
    .select('queue_number')
    .eq('provider_id', providerId)
    .eq('scheduled_date', scheduledDate)
    .like('queue_number', `${prefix}-%`);

  let maxSeq = 0;
  for (const row of data || []) {
    const match = String(row.queue_number || '').match(new RegExp(`^${prefix}-(\\d+)$`));
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  }

  return `${prefix}-${String(maxSeq + 1).padStart(3, '0')}`;
}
