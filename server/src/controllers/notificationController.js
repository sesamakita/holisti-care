export async function getMyNotifications(req, res) {
  try {
    const { data, error } = await req.db
      .from('notifications')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) {
      console.warn('getMyNotifications warning:', error.message);
      return res.json({ success: true, notifications: [], unreadCount: 0 });
    }

    const notifications = data || [];
    const unreadCount = notifications.filter((n) => !n.is_read).length;

    return res.json({ success: true, notifications, unreadCount });
  } catch (err) {
    console.error('getMyNotifications error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function markNotificationRead(req, res) {
  try {
    const { id } = req.params;
    const { data, error } = await req.db
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select()
      .maybeSingle();

    if (error) throw error;
    return res.json({ success: true, notification: data });
  } catch (err) {
    console.error('markNotificationRead error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function markAllNotificationsRead(req, res) {
  try {
    const { error } = await req.db
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', req.user.id)
      .eq('is_read', false);

    if (error) throw error;
    return res.json({ success: true, message: 'Semua notifikasi ditandai sudah dibaca.' });
  } catch (err) {
    console.error('markAllNotificationsRead error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
