/**
 * Helper aman untuk membuat notifikasi lintas-user (pasien <-> klinik/homecare).
 * Kegagalan insert (mis. tabel belum dimigrasi) dicatat sebagai warning tanpa menggagalkan transaksi utama.
 */
export async function createNotification(db, {
  userId,
  type,
  title,
  message,
  targetTab = null,
  bookingId = null
}) {
  if (!db || !userId || !title || !message) return null;
  try {
    const { data, error } = await db
      .from('notifications')
      .insert({
        user_id: userId,
        type: type || 'info',
        title: String(title).trim(),
        message: String(message).trim(),
        target_tab: targetTab,
        booking_id: bookingId,
        is_read: false
      })
      .select()
      .maybeSingle();

    if (error) {
      console.warn('createNotification warning:', error.message);
      return null;
    }
    return data;
  } catch (err) {
    console.warn('createNotification error:', err.message);
    return null;
  }
}
