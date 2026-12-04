/**
 * Layanan komunikasi API ke backend Express LayananSehat
 */

const API_BASE = '/api/anamnesis';
const PATIENTS_BASE = '/api/patients';
const AUTH_BASE = '/api/auth';
const DIRECTORY_BASE = '/api/directory';
const PROVIDER_BASE = '/api/provider';
const BOOKINGS_BASE = '/api/bookings';
const NOTIF_BASE = '/api/notifications';
const PLATFORM_BASE = '/api/platform';
const WALLET_BASE = '/api/wallet';

const AUTH_STORAGE_KEY = 'holisticare_auth_session';

export function getSavedToken() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.access_token || null;
  } catch {
    return null;
  }
}

export function getSavedAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(data) {
  if (!data) {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return;
  }
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
    access_token: data.session?.access_token || data.access_token,
    user: data.user,
    profile: data.profile,
    provider: data.provider || null
  }));
}

export function clearAuthSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

function getHeaders(extra = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  const token = getSavedToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: getHeaders(options.headers || {})
  });
  const rawText = await res.text();
  let data = null;

  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      if (!res.ok) {
        throw new Error(
          `Server API mengembalikan respons tidak valid (HTTP ${res.status}). Pastikan backend /api sudah aktif.`
        );
      }
      throw new Error('Respons server bukan format JSON yang valid.');
    }
  }

  if (!res.ok) {
    throw new Error(
      data?.message ||
        `Permintaan gagal (HTTP ${res.status}). Pastikan backend server atau API Vercel sudah berjalan.`
    );
  }

  if (!data) {
    throw new Error(
      `Server API mengembalikan respons kosong (HTTP ${res.status}). Pastikan backend server aktif.`
    );
  }

  return data;
}

/**
 * ========================================================
 * API AUTENTIKASI & PROFIL
 * ========================================================
 */

export async function apiRegister(payload) {
  const data = await requestJson(`${AUTH_BASE}/register`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  if (data.session) saveAuthSession(data);
  return data;
}

export async function apiLogin(email, password) {
  const data = await requestJson(`${AUTH_BASE}/login`, {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  if (data.session) saveAuthSession(data);
  return data;
}

export async function apiGetMe() {
  return requestJson(`${AUTH_BASE}/me`);
}

export async function apiUpdateMe(payload) {
  return requestJson(`${AUTH_BASE}/me`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

/**
 * ========================================================
 * API DIREKTORI PUBLIK (KLINIK, TERAPI & HOMECARE)
 * ========================================================
 */

export async function apiListProviders(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') {
      params.set(k, String(v));
    }
  });
  const qs = params.toString();
  const data = await requestJson(`${DIRECTORY_BASE}/providers${qs ? `?${qs}` : ''}`);
  return data.providers || [];
}

export async function apiGetProviderDetail(id) {
  const data = await requestJson(`${DIRECTORY_BASE}/providers/${id}`);
  return data.provider;
}

/**
 * ========================================================
 * API BOOKING PASIEN
 * ========================================================
 */

export async function apiCreateBooking(payload) {
  return requestJson(BOOKINGS_BASE, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiGetMyBookings() {
  const data = await requestJson(`${BOOKINGS_BASE}/my`);
  return data.bookings || [];
}

export async function apiCancelBooking(id, cancellation_reason = '') {
  return requestJson(`${BOOKINGS_BASE}/${id}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({ cancellation_reason })
  });
}

export async function apiRescheduleBooking(id, payload) {
  return requestJson(`${BOOKINGS_BASE}/${id}/reschedule`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export async function apiReviewBooking(id, payload) {
  return requestJson(`${BOOKINGS_BASE}/${id}/review`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiGetBookingPayment(id) {
  return requestJson(`${BOOKINGS_BASE}/${id}/payment`);
}

export async function apiConfirmBookingPayment(id, payment_channel = 'qris') {
  return requestJson(`${BOOKINGS_BASE}/${id}/confirm-payment`, {
    method: 'POST',
    body: JSON.stringify({ payment_channel })
  });
}

export async function apiGetNotifications() {
  return requestJson(NOTIF_BASE);
}

export async function apiMarkNotificationRead(id) {
  return requestJson(`${NOTIF_BASE}/${id}/read`, {
    method: 'PATCH'
  });
}

export async function apiMarkAllNotificationsRead() {
  return requestJson(`${NOTIF_BASE}/read-all`, {
    method: 'PATCH'
  });
}

/**
 * ========================================================
 * API MANAJEMEN PROVIDER (KLINIK / PRAKTEK / HOMECARE)
 * ========================================================
 */

export async function apiGetMyProvider() {
  return requestJson(`${PROVIDER_BASE}/mine`);
}

export async function apiUpdateMyProvider(payload) {
  return requestJson(`${PROVIDER_BASE}/mine`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export async function apiUpsertService(payload) {
  return requestJson(`${PROVIDER_BASE}/services`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiDeleteService(id) {
  return requestJson(`${PROVIDER_BASE}/services/${id}`, {
    method: 'DELETE'
  });
}

export async function apiGetProviderBookings(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v && v !== 'all') params.set(k, String(v));
  });
  const qs = params.toString();
  const data = await requestJson(`${PROVIDER_BASE}/bookings${qs ? `?${qs}` : ''}`);
  return data.bookings || [];
}

export async function apiAddWalkinBooking(payload) {
  return requestJson(`${PROVIDER_BASE}/bookings/walkin`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiUpdateBookingStatus(id, payload) {
  return requestJson(`${PROVIDER_BASE}/bookings/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export async function apiCallBookingPatient(id) {
  return requestJson(`${PROVIDER_BASE}/bookings/${id}/call`, {
    method: 'POST'
  });
}

export async function apiReplyBookingReview(id, reply) {
  return requestJson(`${PROVIDER_BASE}/bookings/${id}/reply`, {
    method: 'POST',
    body: JSON.stringify({ reply })
  });
}

export async function apiGetProviderInvoices() {
  const data = await requestJson(`${PROVIDER_BASE}/invoices`);
  return data.invoices || [];
}

export async function apiCreateInvoice(payload) {
  return requestJson(`${PROVIDER_BASE}/invoices`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiMarkInvoicePaid(id, payment_method = 'cash') {
  return requestJson(`${PROVIDER_BASE}/invoices/${id}/pay`, {
    method: 'PATCH',
    body: JSON.stringify({ payment_method })
  });
}

export async function apiGetMyCredits() {
  return requestJson(`${PROVIDER_BASE}/credits`);
}

export async function apiCreateCreditOrder(payload) {
  return requestJson(`${PROVIDER_BASE}/credits/order`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiRedeemCreditVoucher(code) {
  return requestJson(`${PROVIDER_BASE}/credits/redeem-voucher`, {
    method: 'POST',
    body: JSON.stringify({ code })
  });
}

export async function apiGetMyCredentialRequests() {
  return requestJson(`${PROVIDER_BASE}/credential-assist`);
}

export async function apiCreateCredentialRequest(payload) {
  return requestJson(`${PROVIDER_BASE}/credential-assist`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiCancelCredentialRequest(id) {
  return requestJson(`${PROVIDER_BASE}/credential-assist/${id}/cancel`, {
    method: 'PATCH'
  });
}

/**
 * ========================================================
 * API PLATFORM, PENGADUAN & ADMIN PEMILIK PLATFORM
 * ========================================================
 */

export async function apiGetCreditPricing() {
  return requestJson(`${PLATFORM_BASE}/pricing`);
}

export async function apiGetBookingFeeConfig() {
  return requestJson(`${PLATFORM_BASE}/booking-fee-config`);
}

export async function apiCreateReport(payload) {
  return requestJson(`${PLATFORM_BASE}/reports`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiGetMyReports() {
  return requestJson(`${PLATFORM_BASE}/reports/mine`);
}

export async function apiGetAdminOverview() {
  return requestJson(`${PLATFORM_BASE}/admin/overview`);
}

export async function apiAdminVerifyProvider(id, payload) {
  return requestJson(`${PLATFORM_BASE}/admin/providers/${id}/verify`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export async function apiAdminToggleSuspend(id, payload) {
  return requestJson(`${PLATFORM_BASE}/admin/providers/${id}/suspend`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export async function apiAdminProcessCreditOrder(id, payload) {
  return requestJson(`${PLATFORM_BASE}/admin/credit-orders/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export async function apiAdminUpdateCreditPricing(payload) {
  return requestJson(`${PLATFORM_BASE}/admin/pricing`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export async function apiAdminGenerateCreditVouchers(payload) {
  return requestJson(`${PLATFORM_BASE}/admin/credit-vouchers`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiAdminDeleteCreditVoucher(id) {
  return requestJson(`${PLATFORM_BASE}/admin/credit-vouchers/${id}`, {
    method: 'DELETE'
  });
}

export async function apiAdminUpdateBookingFeeConfig(payload) {
  return requestJson(`${PLATFORM_BASE}/admin/booking-fee`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export async function apiAdminProcessPaymentTransaction(id, payload) {
  return requestJson(`${PLATFORM_BASE}/admin/payment-transactions/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export async function apiAdminResolveReport(id, payload) {
  return requestJson(`${PLATFORM_BASE}/admin/reports/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export async function apiAdminProcessCredentialRequest(id, payload) {
  return requestJson(`${PLATFORM_BASE}/admin/credential-assist/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

/**
 * ========================================================
 * API SALDO LAYANANSEHAT (CLOSED-LOOP WALLET)
 * ========================================================
 */

export async function apiGetMyWallet() {
  return requestJson(`${WALLET_BASE}/me`);
}

export async function apiCreateWalletTopup(payload) {
  return requestJson(`${WALLET_BASE}/topup`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiCancelWalletTopup(id) {
  return requestJson(`${WALLET_BASE}/topup/${id}/cancel`, {
    method: 'PATCH'
  });
}

export async function apiGetWalletTopupStatus(id) {
  return requestJson(`${WALLET_BASE}/topup/${id}/status`);
}

export async function apiAdminProcessWalletTopup(id, payload) {
  return requestJson(`${PLATFORM_BASE}/admin/wallet-topups/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export async function apiAdminAdjustWallet(payload) {
  return requestJson(`${PLATFORM_BASE}/admin/wallet-adjust`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

/**
 * ========================================================
 * API CLINICAL CO-PILOT AI (ANAMNESIS & SOAP)
 * ========================================================
 */

export async function apiStartSession(payload = {}) {
  return requestJson(`${API_BASE}/start`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiSendMessage(sessionId, patientResponse) {
  return requestJson(`${API_BASE}/message`, {
    method: 'POST',
    body: JSON.stringify({ sessionId, patientResponse })
  });
}

export async function apiConcludeSession(sessionId, therapyMode = 'adaptive') {
  return requestJson(`${API_BASE}/conclude`, {
    method: 'POST',
    body: JSON.stringify({ sessionId, therapyMode })
  });
}

export async function apiLockSession(sessionId) {
  return requestJson(`${API_BASE}/lock`, {
    method: 'POST',
    body: JSON.stringify({ sessionId })
  });
}

export async function apiAddSessionAddendum(sessionId, note) {
  return requestJson(`${API_BASE}/addendum`, {
    method: 'POST',
    body: JSON.stringify({ sessionId, note })
  });
}

export async function apiGetHistory() {
  const data = await requestJson(`${API_BASE}/history`);
  return data.history || [];
}

export async function apiGetSessionDetail(sessionId) {
  const data = await requestJson(`${API_BASE}/session/${sessionId}`);
  return data.session;
}

/**
 * ========================================================
 * API MASTER DATA PASIEN
 * ========================================================
 */

export async function apiGetPatients(searchQuery = '') {
  const queryParam = searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : '';
  const data = await requestJson(`${PATIENTS_BASE}${queryParam}`);
  return data.patients || [];
}

export async function apiGetPatientDetail(patientId) {
  const data = await requestJson(`${PATIENTS_BASE}/${patientId}`);
  return data.patient;
}

export async function apiSavePatient(patientData) {
  const data = await requestJson(PATIENTS_BASE, {
    method: 'POST',
    body: JSON.stringify(patientData)
  });
  return data.patient;
}

export async function apiDeletePatient(patientId) {
  return requestJson(`${PATIENTS_BASE}/${patientId}`, {
    method: 'DELETE'
  });
}
