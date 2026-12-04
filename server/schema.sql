-- ========================================================
-- SKRIP INISIALISASI & MIGRASI DATABASE LAYANANSEHAT (SUPABASE)
-- Jalankan skrip ini di: Supabase Dashboard -> SQL Editor -> Run
-- ========================================================

-- 1. Tabel Profil Pengguna (Terhubung ke Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    full_name TEXT NOT NULL,
    phone TEXT,
    role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'clinic', 'homecare', 'admin')),
    province TEXT,
    city TEXT,
    district TEXT,
    village TEXT,
    address TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS province TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS village TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS allergies TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chronic_conditions TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS emergency_contact TEXT;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (
  role IN ('patient', 'clinic', 'homecare', 'admin')
);

-- 2. Tabel Penyedia Layanan (Klinik, Terapi, Praktek Rumahan, Perawat/Bidan Homecare)
CREATE TABLE IF NOT EXISTS public.providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    provider_kind TEXT NOT NULL CHECK (
        provider_kind IN ('clinic', 'therapy', 'home_practice', 'nurse_homecare', 'midwife_homecare')
    ),
    specialty TEXT DEFAULT 'Layanan Kesehatan Umum',
    province TEXT,
    city TEXT NOT NULL,
    district TEXT NOT NULL,
    village TEXT,
    address TEXT,
    phone TEXT,
    bio TEXT,
    str_number TEXT,
    sip_number TEXT,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        verification_status IN ('pending', 'verified', 'rejected')
    ),
    schedule_info JSONB DEFAULT '{
      "days": "Senin - Sabtu",
      "hours": "08:00 - 20:00",
      "accepts_walkin": true,
      "accepts_homecare": false
    }'::jsonb,
    homecare_fee INTEGER DEFAULT 0,
    homecare_coverage TEXT,
    image_url TEXT,
    avatar_url TEXT,
    str_doc_url TEXT,
    sip_doc_url TEXT,
    verification_note TEXT,
    ai_credits INTEGER NOT NULL DEFAULT 5,
    is_suspended BOOLEAN NOT NULL DEFAULT false,
    suspended_reason TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS province TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS village TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS homecare_fee INTEGER DEFAULT 0;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS homecare_coverage TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS str_expiry DATE;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS sip_expiry DATE;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS str_doc_url TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS sip_doc_url TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS verification_note TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS ai_credits INTEGER NOT NULL DEFAULT 5;
ALTER TABLE public.providers ALTER COLUMN ai_credits SET DEFAULT 5;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS suspended_reason TEXT;

-- 3. Tabel Layanan & Tarif Transparan
CREATE TABLE IF NOT EXISTS public.services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    service_mode TEXT NOT NULL DEFAULT 'clinic' CHECK (service_mode IN ('clinic', 'homecare', 'both')),
    price INTEGER NOT NULL DEFAULT 0,
    duration_minutes INTEGER DEFAULT 30,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_service_mode_check;
ALTER TABLE public.services ADD CONSTRAINT services_service_mode_check CHECK (service_mode IN ('clinic', 'homecare', 'both'));

-- 4. Tabel Master Pasien (Dengan Isolasi Multi-Tenant per Provider)
CREATE TABLE IF NOT EXISTS public.patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    no_rm TEXT UNIQUE NOT NULL, -- Contoh: RM-2026-0001
    name TEXT NOT NULL,
    gender TEXT CHECK (gender IN ('L', 'P')),
    age INTEGER,
    occupation TEXT,
    phone TEXT,
    address TEXT,
    allergies TEXT DEFAULT 'Tidak ada alergi obat',
    chronic_conditions TEXT DEFAULT 'Tidak ada',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.patients ALTER COLUMN age DROP NOT NULL;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS address TEXT;

-- 5. Tabel Booking, Antrean Klinik & Kunjungan Homecare
CREATE TABLE IF NOT EXISTS public.bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
    patient_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
    booking_type TEXT NOT NULL CHECK (
        booking_type IN ('clinic_appointment', 'clinic_walkin', 'homecare_visit')
    ),
    queue_number TEXT,
    patient_name TEXT NOT NULL,
    patient_phone TEXT,
    patient_address TEXT,
    chief_complaint TEXT NOT NULL,
    scheduled_date DATE NOT NULL DEFAULT CURRENT_DATE,
    scheduled_time TEXT DEFAULT '09:00',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (
        status IN ('awaiting_payment', 'pending', 'accepted', 'on_the_way', 'in_progress', 'completed', 'cancelled', 'no_show')
    ),
    notes TEXT,
    consultation_session_id TEXT,
    is_emergency_cleared BOOLEAN DEFAULT false,
    consent_accepted BOOLEAN DEFAULT false,
    companion_name TEXT,
    companion_phone TEXT,
    location_landmark TEXT,
    rejection_reason TEXT,
    checkin_pin TEXT,
    homecare_fee INTEGER DEFAULT 0,
    estimated_service_price INTEGER DEFAULT 0,
    platform_fee_rate NUMERIC(5,2) DEFAULT 0,
    platform_fee_amount INTEGER DEFAULT 0,
    platform_fee_status TEXT DEFAULT 'waived' CHECK (
        platform_fee_status IN ('waived', 'unpaid', 'paid', 'refunded')
    ),
    platform_fee_paid_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS is_emergency_cleared BOOLEAN DEFAULT false;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS consent_accepted BOOLEAN DEFAULT false;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS companion_name TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS companion_phone TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS location_landmark TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS checkin_pin TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS homecare_fee INTEGER DEFAULT 0;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS estimated_service_price INTEGER DEFAULT 0;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS platform_fee_rate NUMERIC(5,2) DEFAULT 0;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS platform_fee_amount INTEGER DEFAULT 0;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS platform_fee_status TEXT DEFAULT 'waived';
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS platform_fee_paid_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS allergies_info TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS patient_rating INTEGER CHECK (patient_rating BETWEEN 1 AND 5);
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS patient_review TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS provider_reply TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS provider_replied_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE public.bookings ADD CONSTRAINT bookings_status_check CHECK (
  status IN ('awaiting_payment', 'pending', 'accepted', 'on_the_way', 'in_progress', 'completed', 'cancelled', 'no_show')
);
ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_platform_fee_status_check;
ALTER TABLE public.bookings ADD CONSTRAINT bookings_platform_fee_status_check CHECK (
  platform_fee_status IN ('waived', 'unpaid', 'paid', 'refunded')
);

-- 6. Tabel Rekam Medis Sesi Konsultasi (Clinical Co-Pilot & SOAP)
CREATE TABLE IF NOT EXISTS public.consultation_sessions (
    id TEXT PRIMARY KEY,
    provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL,
    patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
    booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    turn INTEGER DEFAULT 1,
    urgency_level TEXT DEFAULT 'routine',
    is_concluded BOOLEAN DEFAULT false,
    chief_complaint TEXT,
    vital_signs JSONB DEFAULT '{
      "systolic": null,
      "diastolic": null,
      "heart_rate": null,
      "temperature": null
    }'::jsonb,
    identified_symptoms JSONB DEFAULT '[]'::jsonb,
    hypotheses JSONB DEFAULT '[]'::jsonb,
    history JSONB DEFAULT '[]'::jsonb,
    soap_report JSONB,
    is_locked BOOLEAN DEFAULT false,
    locked_at TIMESTAMP WITH TIME ZONE,
    locked_by TEXT,
    addendums JSONB DEFAULT '[]'::jsonb
);

ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT false;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS locked_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS locked_by TEXT;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS addendums JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS vital_signs JSONB DEFAULT '{
  "systolic": null,
  "diastolic": null,
  "heart_rate": null,
  "temperature": null
}'::jsonb;

-- 7. Tabel Invoice / Billing Sederhana
CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number TEXT UNIQUE NOT NULL,
    booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
    provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    patient_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    patient_name TEXT NOT NULL,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_amount INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid')),
    payment_method TEXT DEFAULT 'cash' CHECK (payment_method IN ('cash', 'transfer', 'qris')),
    paid_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8. Tabel Notifikasi Lintas-User (Pasien, Klinik & Homecare)
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL DEFAULT 'info',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    target_tab TEXT,
    booking_id UUID REFERENCES public.bookings(id) ON DELETE CASCADE,
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8B. Pengaturan Platform (Paket Kredit AI, Harga Custom, Rekening Top-Up)
CREATE TABLE IF NOT EXISTS public.platform_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

INSERT INTO public.platform_settings (key, value)
VALUES (
  'ai_credit_pricing',
  '{
    "custom_unit_price": 5000,
    "min_custom_credits": 5,
    "payment_instructions": "Transfer ke Rekening Platform / Scan QRIS lalu tuliskan berita/nomor referensi transfer saat mengajukan top-up.",
    "packages": [
      {"id": "starter", "name": "Starter 20", "credits": 20, "price": 95000, "badge": "Pemula"},
      {"id": "praktek", "name": "Praktek 50", "credits": 50, "price": 225000, "badge": "Hemat 10%"},
      {"id": "klinik", "name": "Klinik 150", "credits": 150, "price": 600000, "badge": "Terlaris • Hemat 20%"}
    ]
  }'::jsonb
)
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value,
    updated_at = timezone('utc'::text, now())
WHERE COALESCE((public.platform_settings.value->>'custom_unit_price')::integer, 500) = 500;

INSERT INTO public.platform_settings (key, value)
VALUES (
  'booking_fee_config',
  '{
    "enabled": true,
    "fee_percent": 5,
    "min_fee_idr": 2500,
    "max_fee_idr": 25000,
    "flat_fallback_idr": 5000,
    "charge_homecare_transport": true,
    "payment_gateway_provider": "qris_listener",
    "payment_expiry_minutes": 30,
    "dana_number": "082196929193",
    "dana_account_name": "Deni Indrayana",
    "qris_image_url": "/qris_dnapps.jpeg",
    "payment_instructions": "Pindai QRIS Resmi Dn Apps atau transfer ke DANA 0821-9692-9193 a.n. Deni Indrayana tepat sesuai nominal berkode unik 3 digit agar sistem otomatis memverifikasi pembayaran Anda."
  }'::jsonb
)
ON CONFLICT (key) DO NOTHING;

-- 8C. Order Top-Up Kredit AI & Buku Besar Kredit
CREATE TABLE IF NOT EXISTS public.ai_credit_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    package_name TEXT NOT NULL,
    credits_amount INTEGER NOT NULL CHECK (credits_amount > 0),
    price_idr INTEGER NOT NULL CHECK (price_idr >= 0),
    payment_method TEXT DEFAULT 'transfer',
    payment_proof_note TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    admin_note TEXT,
    approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.ai_credit_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    delta INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    reason TEXT NOT NULL,
    reference_id TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.ai_credit_vouchers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    credits_amount INTEGER NOT NULL CHECK (credits_amount > 0),
    note TEXT,
    is_redeemed BOOLEAN NOT NULL DEFAULT false,
    redeemed_by_provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL,
    redeemed_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    redeemed_at TIMESTAMP WITH TIME ZONE,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_credit_vouchers_code ON public.ai_credit_vouchers (upper(code));
CREATE INDEX IF NOT EXISTS idx_ai_credit_vouchers_status ON public.ai_credit_vouchers (is_redeemed, created_at DESC);

-- 8D. Tabel Pengaduan & Penyelesaian Sengketa Platform
CREATE TABLE IF NOT EXISTS public.platform_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    reporter_role TEXT NOT NULL,
    target_provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL,
    booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
    admin_resolution TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8E. Tabel Transaksi Pembayaran Platform (Siap Payment Gateway: Midtrans / Xendit / QRIS)
CREATE TABLE IF NOT EXISTS public.platform_payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_code TEXT UNIQUE NOT NULL,
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL,
    patient_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    amount_idr INTEGER NOT NULL CHECK (amount_idr >= 0),
    base_amount_idr INTEGER,
    unique_code INTEGER NOT NULL DEFAULT 0,
    expected_amount_idr INTEGER,
    fee_breakdown JSONB DEFAULT '{}'::jsonb,
    gateway_name TEXT NOT NULL DEFAULT 'qris_listener' CHECK (gateway_name IN ('qris_listener', 'manual_ready', 'midtrans', 'xendit')),
    payment_channel TEXT DEFAULT 'qris',
    gateway_transaction_id TEXT,
    gateway_payment_url TEXT,
    gateway_qr_string TEXT,
    gateway_raw_payload JSONB DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'failed', 'refunded')),
    expires_at TIMESTAMP WITH TIME ZONE,
    paid_at TIMESTAMP WITH TIME ZONE,
    refunded_at TIMESTAMP WITH TIME ZONE,
    refund_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_tx_booking ON public.platform_payment_transactions (booking_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_patient ON public.platform_payment_transactions (patient_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_tx_status ON public.platform_payment_transactions (status, created_at DESC);

-- 9. Indeks Pencarian
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications (user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_providers_region ON public.providers (province, city, district, village);
CREATE INDEX IF NOT EXISTS idx_providers_city_district ON public.providers (city, district);
CREATE INDEX IF NOT EXISTS idx_providers_kind ON public.providers (provider_kind);
CREATE INDEX IF NOT EXISTS idx_providers_owner ON public.providers (owner_id);
CREATE INDEX IF NOT EXISTS idx_services_provider ON public.services (provider_id);
CREATE INDEX IF NOT EXISTS idx_bookings_provider_date ON public.bookings (provider_id, scheduled_date DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_patient_user ON public.bookings (patient_user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_provider ON public.invoices (provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultation_sessions_created_at ON public.consultation_sessions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultation_sessions_patient_id ON public.consultation_sessions (patient_id);
CREATE INDEX IF NOT EXISTS idx_consultation_sessions_provider_id ON public.consultation_sessions (provider_id);
CREATE INDEX IF NOT EXISTS idx_patients_no_rm ON public.patients (no_rm);
CREATE INDEX IF NOT EXISTS idx_patients_provider_id ON public.patients (provider_id);

-- 9. Trigger Otomatis Pembuatan Profil saat Register di Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, phone, province, city, district, village, address)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'role', 'patient'),
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'province',
    NEW.raw_user_meta_data->>'city',
    NEW.raw_user_meta_data->>'district',
    NEW.raw_user_meta_data->>'village',
    NEW.raw_user_meta_data->>'address'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 10. Row Level Security (RLS)
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_credit_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_reports ENABLE ROW LEVEL SECURITY;

-- Profiles: user kelola profil sendiri + admin lihat semua
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_platform_admin());

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id OR public.is_platform_admin());

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Providers: Direktori publik boleh dibaca siapa saja (aktif & tidak disuspend), write owner / admin
DROP POLICY IF EXISTS "Public can view active providers" ON public.providers;
CREATE POLICY "Public can view active providers" ON public.providers
  FOR SELECT USING ((is_active = true AND COALESCE(is_suspended, false) = false) OR auth.uid() = owner_id OR public.is_platform_admin());

DROP POLICY IF EXISTS "Owners can manage own providers" ON public.providers;
CREATE POLICY "Owners can manage own providers" ON public.providers
  FOR ALL USING (auth.uid() = owner_id OR public.is_platform_admin())
  WITH CHECK (auth.uid() = owner_id OR public.is_platform_admin());

-- Services: Publik bisa lihat layanan aktif, pemilik provider bisa kelola
DROP POLICY IF EXISTS "Public can view active services" ON public.services;
CREATE POLICY "Public can view active services" ON public.services
  FOR SELECT USING (
    is_active = true OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = services.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Provider owners can manage services" ON public.services;
CREATE POLICY "Provider owners can manage services" ON public.services
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = services.provider_id AND p.owner_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = services.provider_id AND p.owner_id = auth.uid()
    )
  );

-- Patients: Terisolasi ketat ke pemilik provider terkait (dan user pasien sendiri untuk baca)
DROP POLICY IF EXISTS "Provider owners can manage their patients" ON public.patients;
CREATE POLICY "Provider owners can manage their patients" ON public.patients
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = patients.provider_id AND p.owner_id = auth.uid()
    ) OR user_id = auth.uid()
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = patients.provider_id AND p.owner_id = auth.uid()
    )
  );

-- Bookings: Pasien melihat booking miliknya, Provider melihat booking yang ditujukan padanya, Admin memantau transaksi
DROP POLICY IF EXISTS "Users and providers can view relevant bookings" ON public.bookings;
CREATE POLICY "Users and providers can view relevant bookings" ON public.bookings
  FOR SELECT USING (
    patient_user_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = bookings.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Authenticated users can create bookings" ON public.bookings;
CREATE POLICY "Authenticated users can create bookings" ON public.bookings
  FOR INSERT WITH CHECK (
    patient_user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = bookings.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Providers and patients can update bookings" ON public.bookings;
CREATE POLICY "Providers and patients can update bookings" ON public.bookings
  FOR UPDATE USING (
    patient_user_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = bookings.provider_id AND p.owner_id = auth.uid()
    )
  );

-- Consultation Sessions: Terisolasi ketat ke pemilik provider (+ akses baca pasien untuk sesi miliknya yang tertaut)
DROP POLICY IF EXISTS "Provider owners can manage consultation sessions" ON public.consultation_sessions;
CREATE POLICY "Provider owners can manage consultation sessions" ON public.consultation_sessions
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = consultation_sessions.provider_id AND p.owner_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = consultation_sessions.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Patients can view linked consultation sessions" ON public.consultation_sessions;
CREATE POLICY "Patients can view linked consultation sessions" ON public.consultation_sessions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.consultation_session_id = consultation_sessions.id
        AND b.patient_user_id = auth.uid()
    )
  );

-- Invoices: Pasien bisa lihat invoice miliknya, Provider bisa kelola invoice miliknya
DROP POLICY IF EXISTS "Patients and providers can view invoices" ON public.invoices;
CREATE POLICY "Patients and providers can view invoices" ON public.invoices
  FOR SELECT USING (
    patient_user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = invoices.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Provider owners can manage invoices" ON public.invoices;
CREATE POLICY "Provider owners can manage invoices" ON public.invoices
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = invoices.provider_id AND p.owner_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = invoices.provider_id AND p.owner_id = auth.uid()
    )
  );

-- Notifications: User membaca/menandai miliknya, peserta booking sah dapat mengirim notifikasi ke pihak lawan
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
CREATE POLICY "Users can view own notifications" ON public.notifications
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications" ON public.notifications
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Participants can create notifications" ON public.notifications;
CREATE POLICY "Participants can create notifications" ON public.notifications
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (
      user_id = auth.uid()
      OR public.is_platform_admin()
      OR EXISTS (
        SELECT 1 FROM public.bookings b
        JOIN public.providers p ON p.id = b.provider_id
        WHERE b.id = notifications.booking_id
          AND (
            (b.patient_user_id = auth.uid() AND p.owner_id = notifications.user_id)
            OR (p.owner_id = auth.uid() AND b.patient_user_id = notifications.user_id)
          )
      )
    )
  );

-- Platform Settings: semua user bisa membaca harga paket kredit, hanya admin yang bisa mengubah
DROP POLICY IF EXISTS "Anyone can read platform settings" ON public.platform_settings;
CREATE POLICY "Anyone can read platform settings" ON public.platform_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage platform settings" ON public.platform_settings;
CREATE POLICY "Admins can manage platform settings" ON public.platform_settings
  FOR ALL USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());

-- AI Credit Orders: pemilik provider buat & lihat ordernya, admin kelola semua
DROP POLICY IF EXISTS "Providers and admins view credit orders" ON public.ai_credit_orders;
CREATE POLICY "Providers and admins view credit orders" ON public.ai_credit_orders
  FOR SELECT USING (user_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "Providers can create credit orders" ON public.ai_credit_orders;
CREATE POLICY "Providers can create credit orders" ON public.ai_credit_orders
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can update credit orders" ON public.ai_credit_orders;
CREATE POLICY "Admins can update credit orders" ON public.ai_credit_orders
  FOR UPDATE USING (public.is_platform_admin());

-- AI Credit Ledger: pemilik provider lihat riwayatnya, admin & owner bisa mencatat
DROP POLICY IF EXISTS "Providers and admins view credit ledger" ON public.ai_credit_ledger;
CREATE POLICY "Providers and admins view credit ledger" ON public.ai_credit_ledger
  FOR SELECT USING (
    public.is_platform_admin() OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = ai_credit_ledger.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Providers and admins insert credit ledger" ON public.ai_credit_ledger;
CREATE POLICY "Providers and admins insert credit ledger" ON public.ai_credit_ledger
  FOR INSERT WITH CHECK (
    public.is_platform_admin() OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = ai_credit_ledger.provider_id AND p.owner_id = auth.uid()
    )
  );

-- Platform Reports: pelapor buat & lihat laporannya, admin kelola semua
DROP POLICY IF EXISTS "Reporters and admins view reports" ON public.platform_reports;
CREATE POLICY "Reporters and admins view reports" ON public.platform_reports
  FOR SELECT USING (reporter_user_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "Users can create reports" ON public.platform_reports;
CREATE POLICY "Users can create reports" ON public.platform_reports
  FOR INSERT WITH CHECK (reporter_user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can update reports" ON public.platform_reports;
CREATE POLICY "Admins can update reports" ON public.platform_reports
  FOR UPDATE USING (public.is_platform_admin());

-- Platform Payment Transactions: pasien kelola miliknya, provider lihat terkait booking, admin kelola semua
ALTER TABLE public.platform_payment_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants and admins view payment transactions" ON public.platform_payment_transactions;
CREATE POLICY "Participants and admins view payment transactions" ON public.platform_payment_transactions
  FOR SELECT USING (
    patient_user_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = platform_payment_transactions.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Patients create own payment transactions" ON public.platform_payment_transactions;
CREATE POLICY "Patients create own payment transactions" ON public.platform_payment_transactions
  FOR INSERT WITH CHECK (
    patient_user_id = auth.uid() OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS "Participants and admins update payment transactions" ON public.platform_payment_transactions;
CREATE POLICY "Participants and admins update payment transactions" ON public.platform_payment_transactions
  FOR UPDATE USING (
    patient_user_id = auth.uid()
    OR public.is_platform_admin()
    OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = platform_payment_transactions.provider_id AND p.owner_id = auth.uid()
    )
  );

-- AI Credit Vouchers: Admin kelola semua voucher, provider hanya bisa melihat voucher yang sudah ditukarnya sendiri
ALTER TABLE public.ai_credit_vouchers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage all credit vouchers" ON public.ai_credit_vouchers;
CREATE POLICY "Admins manage all credit vouchers" ON public.ai_credit_vouchers
  FOR ALL USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS "Users view own redeemed vouchers" ON public.ai_credit_vouchers;
CREATE POLICY "Users view own redeemed vouchers" ON public.ai_credit_vouchers
  FOR SELECT USING (redeemed_by_user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.redeem_ai_credit_voucher(p_code TEXT, p_provider_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_voucher RECORD;
  v_current_credits INTEGER;
  v_next_credits INTEGER;
  v_clean_code TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.providers
    WHERE id = p_provider_id AND owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Profil penyedia jasa tidak ditemukan atau bukan milik Anda.';
  END IF;

  v_clean_code := upper(trim(COALESCE(p_code, '')));
  IF v_clean_code = '' THEN
    RAISE EXCEPTION 'Kode voucher wajib diisi.';
  END IF;

  SELECT * INTO v_voucher
  FROM public.ai_credit_vouchers
  WHERE upper(code) = v_clean_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kode voucher tidak ditemukan.';
  END IF;

  IF v_voucher.is_redeemed THEN
    RAISE EXCEPTION 'Kode voucher ini sudah pernah digunakan.';
  END IF;

  UPDATE public.ai_credit_vouchers
  SET is_redeemed = true,
      redeemed_by_provider_id = p_provider_id,
      redeemed_by_user_id = auth.uid(),
      redeemed_at = timezone('utc'::text, now())
  WHERE id = v_voucher.id;

  SELECT COALESCE(ai_credits, 10) INTO v_current_credits
  FROM public.providers
  WHERE id = p_provider_id
  FOR UPDATE;

  v_next_credits := v_current_credits + v_voucher.credits_amount;

  UPDATE public.providers
  SET ai_credits = v_next_credits,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_provider_id;

  INSERT INTO public.ai_credit_ledger (provider_id, delta, balance_after, reason, reference_id)
  VALUES (
    p_provider_id,
    v_voucher.credits_amount,
    v_next_credits,
    'Penukaran Voucher Kredit AI (' || v_voucher.code || ')',
    v_voucher.code
  );

  RETURN jsonb_build_object(
    'code', v_voucher.code,
    'credits_added', v_voucher.credits_amount,
    'balance_after', v_next_credits
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.redeem_ai_credit_voucher(TEXT, UUID) TO authenticated;

-- 8F. Layanan Pendampingan Pengurusan Perizinan Resmi (STR / SIP / SIPT-STPT / NIB Klinik)
CREATE TABLE IF NOT EXISTS public.credential_assist_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    request_type TEXT NOT NULL CHECK (
        request_type IN ('str_seumur_hidup', 'sip_nakes', 'sipt_stpt', 'nib_izin_klinik')
    ),
    applicant_name TEXT NOT NULL,
    whatsapp_phone TEXT NOT NULL,
    profession_label TEXT,
    practice_city TEXT,
    has_education_certificate BOOLEAN NOT NULL DEFAULT false,
    has_ktp_and_domicile BOOLEAN NOT NULL DEFAULT false,
    applicant_notes TEXT,
    status TEXT NOT NULL DEFAULT 'review' CHECK (
        status IN ('review', 'awaiting_payment', 'in_progress', 'completed', 'rejected', 'cancelled')
    ),
    service_fee_idr INTEGER DEFAULT 0,
    issued_number TEXT,
    admin_note TEXT,
    processed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cred_assist_provider ON public.credential_assist_requests (provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cred_assist_status ON public.credential_assist_requests (status, created_at DESC);

ALTER TABLE public.credential_assist_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Providers and admins view credential assist requests" ON public.credential_assist_requests;
CREATE POLICY "Providers and admins view credential assist requests" ON public.credential_assist_requests
  FOR SELECT USING (user_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "Providers create credential assist requests" ON public.credential_assist_requests;
CREATE POLICY "Providers create credential assist requests" ON public.credential_assist_requests
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Providers cancel own and admins update credential assist requests" ON public.credential_assist_requests;
CREATE POLICY "Providers cancel own and admins update credential assist requests" ON public.credential_assist_requests
  FOR UPDATE USING (user_id = auth.uid() OR public.is_platform_admin());

-- 8G. Sistem Saldo LayananSehat (Closed-Loop Platform Credit untuk Pasien & Penyedia Jasa)
CREATE TABLE IF NOT EXISTS public.user_wallets (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    balance_idr BIGINT NOT NULL DEFAULT 0 CHECK (balance_idr >= 0),
    total_topup_idr BIGINT NOT NULL DEFAULT 0 CHECK (total_topup_idr >= 0),
    total_spent_idr BIGINT NOT NULL DEFAULT 0 CHECK (total_spent_idr >= 0),
    total_refunded_idr BIGINT NOT NULL DEFAULT 0 CHECK (total_refunded_idr >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.wallet_topup_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_code TEXT UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    amount_idr INTEGER NOT NULL CHECK (amount_idr > 0),
    base_amount_idr INTEGER,
    unique_code INTEGER NOT NULL DEFAULT 0,
    expected_amount_idr INTEGER,
    gateway_name TEXT NOT NULL DEFAULT 'qris_listener' CHECK (gateway_name IN ('qris_listener', 'manual_ready', 'midtrans', 'xendit')),
    payment_channel TEXT DEFAULT 'qris',
    gateway_transaction_id TEXT,
    gateway_payment_url TEXT,
    gateway_qr_string TEXT,
    gateway_raw_payload JSONB DEFAULT '{}'::jsonb,
    payment_proof_note TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'failed', 'cancelled')),
    admin_note TEXT,
    approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    expires_at TIMESTAMP WITH TIME ZONE,
    paid_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    tx_type TEXT NOT NULL CHECK (
        tx_type IN ('topup', 'booking_payment', 'credit_purchase', 'booking_refund', 'admin_adjustment')
    ),
    direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit')),
    amount_idr INTEGER NOT NULL CHECK (amount_idr > 0),
    balance_before BIGINT NOT NULL,
    balance_after BIGINT NOT NULL,
    reference_code TEXT,
    reference_id TEXT,
    idempotency_key TEXT UNIQUE,
    description TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wallet_topup_user ON public.wallet_topup_orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_topup_status ON public.wallet_topup_orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON public.wallet_transactions (user_id, created_at DESC);

ALTER TABLE public.user_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_topup_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and admins view own wallet" ON public.user_wallets;
CREATE POLICY "Users and admins view own wallet" ON public.user_wallets
  FOR SELECT USING (user_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "Users and admins view own topup orders" ON public.wallet_topup_orders;
CREATE POLICY "Users and admins view own topup orders" ON public.wallet_topup_orders
  FOR SELECT USING (user_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "Users create own topup orders" ON public.wallet_topup_orders;
CREATE POLICY "Users create own topup orders" ON public.wallet_topup_orders
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users cancel own and admins update topup orders" ON public.wallet_topup_orders;
CREATE POLICY "Users cancel own and admins update topup orders" ON public.wallet_topup_orders
  FOR UPDATE USING (user_id = auth.uid() OR public.is_platform_admin());

DROP POLICY IF EXISTS "Users and admins view own wallet transactions" ON public.wallet_transactions;
CREATE POLICY "Users and admins view own wallet transactions" ON public.wallet_transactions
  FOR SELECT USING (user_id = auth.uid() OR public.is_platform_admin());

-- Atomik: Bayar biaya reservasi booking memakai Saldo LayananSehat
CREATE OR REPLACE FUNCTION public.pay_booking_with_wallet(p_booking_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID;
  v_booking public.bookings%ROWTYPE;
  v_amount INTEGER;
  v_balance_before BIGINT;
  v_balance_after BIGINT;
  v_tx_id UUID;
  v_idemp TEXT := 'BOOKING_PAY:' || p_booking_id::TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND';
  END IF;

  IF v_booking.patient_user_id IS DISTINCT FROM v_uid AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF v_booking.platform_fee_status = 'paid' THEN
    SELECT balance_idr INTO v_balance_after FROM public.user_wallets WHERE user_id = v_booking.patient_user_id;
    RETURN jsonb_build_object(
      'already_paid', true,
      'amount_idr', COALESCE(v_booking.platform_fee_amount, 0),
      'balance_after', COALESCE(v_balance_after, 0)
    );
  END IF;

  v_amount := COALESCE(v_booking.platform_fee_amount, 0);
  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'NO_PAYMENT_REQUIRED';
  END IF;

  INSERT INTO public.user_wallets (user_id, balance_idr)
  VALUES (v_booking.patient_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance_idr INTO v_balance_before
  FROM public.user_wallets
  WHERE user_id = v_booking.patient_user_id
  FOR UPDATE;

  IF v_balance_before < v_amount THEN
    RAISE EXCEPTION 'INSUFFICIENT_WALLET_BALANCE';
  END IF;

  v_balance_after := v_balance_before - v_amount;

  UPDATE public.user_wallets
  SET balance_idr = v_balance_after,
      total_spent_idr = total_spent_idr + v_amount,
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_booking.patient_user_id;

  INSERT INTO public.wallet_transactions (
    user_id, tx_type, direction, amount_idr, balance_before, balance_after,
    reference_code, reference_id, idempotency_key, description
  )
  VALUES (
    v_booking.patient_user_id,
    'booking_payment',
    'debit',
    v_amount,
    v_balance_before,
    v_balance_after,
    NULL,
    p_booking_id::TEXT,
    v_idemp,
    'Pembayaran biaya reservasi booking #' || LEFT(p_booking_id::TEXT, 8)
  )
  RETURNING id INTO v_tx_id;

  UPDATE public.bookings
  SET status = CASE WHEN status = 'awaiting_payment' THEN 'pending' ELSE status END,
      platform_fee_status = 'paid',
      platform_fee_paid_at = timezone('utc'::text, now()),
      updated_at = timezone('utc'::text, now())
  WHERE id = p_booking_id;

  UPDATE public.platform_payment_transactions
  SET status = 'paid',
      payment_channel = 'wallet',
      paid_at = timezone('utc'::text, now()),
      updated_at = timezone('utc'::text, now())
  WHERE booking_id = p_booking_id
    AND status = 'pending';

  RETURN jsonb_build_object(
    'already_paid', false,
    'tx_id', v_tx_id,
    'amount_idr', v_amount,
    'balance_before', v_balance_before,
    'balance_after', v_balance_after
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.pay_booking_with_wallet(UUID) TO authenticated;

-- Atomik: Refund otomatis biaya reservasi ke Saldo LayananSehat pasien (idempoten)
CREATE OR REPLACE FUNCTION public.refund_booking_to_wallet(
  p_booking_id UUID,
  p_reason TEXT DEFAULT 'Booking dibatalkan oleh penyedia layanan.'
)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID;
  v_booking public.bookings%ROWTYPE;
  v_owner_id UUID;
  v_amount INTEGER;
  v_balance_before BIGINT;
  v_balance_after BIGINT;
  v_existing_tx UUID;
  v_idemp TEXT := 'BOOKING_REFUND:' || p_booking_id::TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND';
  END IF;

  SELECT owner_id INTO v_owner_id FROM public.providers WHERE id = v_booking.provider_id;
  IF v_uid IS NOT NULL
     AND v_uid IS DISTINCT FROM v_owner_id
     AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT id INTO v_existing_tx FROM public.wallet_transactions WHERE idempotency_key = v_idemp;
  IF v_existing_tx IS NOT NULL THEN
    SELECT balance_idr INTO v_balance_after FROM public.user_wallets WHERE user_id = v_booking.patient_user_id;
    RETURN jsonb_build_object('already_refunded', true, 'balance_after', COALESCE(v_balance_after, 0));
  END IF;

  v_amount := COALESCE(v_booking.platform_fee_amount, 0);
  IF v_booking.patient_user_id IS NULL OR v_amount <= 0 THEN
    RETURN jsonb_build_object('refunded', false, 'reason', 'NO_REFUNDABLE_AMOUNT');
  END IF;

  IF v_booking.platform_fee_status NOT IN ('paid', 'refunded') THEN
    RETURN jsonb_build_object('refunded', false, 'reason', 'NOT_PAID');
  END IF;

  INSERT INTO public.user_wallets (user_id, balance_idr)
  VALUES (v_booking.patient_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance_idr INTO v_balance_before
  FROM public.user_wallets
  WHERE user_id = v_booking.patient_user_id
  FOR UPDATE;

  v_balance_after := v_balance_before + v_amount;

  UPDATE public.user_wallets
  SET balance_idr = v_balance_after,
      total_refunded_idr = total_refunded_idr + v_amount,
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_booking.patient_user_id;

  INSERT INTO public.wallet_transactions (
    user_id, tx_type, direction, amount_idr, balance_before, balance_after,
    reference_code, reference_id, idempotency_key, description
  )
  VALUES (
    v_booking.patient_user_id,
    'booking_refund',
    'credit',
    v_amount,
    v_balance_before,
    v_balance_after,
    NULL,
    p_booking_id::TEXT,
    v_idemp,
    'Refund otomatis ke Saldo LayananSehat: ' || COALESCE(NULLIF(TRIM(p_reason), ''), 'Booking dibatalkan')
  );

  UPDATE public.bookings
  SET platform_fee_status = 'refunded',
      updated_at = timezone('utc'::text, now())
  WHERE id = p_booking_id;

  UPDATE public.platform_payment_transactions
  SET status = 'refunded',
      refunded_at = timezone('utc'::text, now()),
      refund_reason = COALESCE(NULLIF(TRIM(p_reason), ''), 'Booking dibatalkan'),
      updated_at = timezone('utc'::text, now())
  WHERE booking_id = p_booking_id
    AND status = 'paid';

  RETURN jsonb_build_object(
    'refunded', true,
    'amount_idr', v_amount,
    'balance_before', v_balance_before,
    'balance_after', v_balance_after
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.refund_booking_to_wallet(UUID, TEXT) TO authenticated;

-- Atomik: Beli Paket / Custom Kredit AI memakai Saldo LayananSehat milik Penyedia Jasa
CREATE OR REPLACE FUNCTION public.buy_ai_credits_with_wallet(
  p_provider_id UUID,
  p_package_id TEXT DEFAULT NULL,
  p_custom_credits INTEGER DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID;
  v_prov public.providers%ROWTYPE;
  v_pricing JSONB;
  v_pkg JSONB;
  v_pkg_item JSONB;
  v_pkg_name TEXT;
  v_credits_amount INTEGER;
  v_price_idr INTEGER;
  v_min_custom INTEGER;
  v_unit_price INTEGER;
  v_wallet_before BIGINT;
  v_wallet_after BIGINT;
  v_credits_before INTEGER;
  v_credits_after INTEGER;
  v_order_id UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT * INTO v_prov
  FROM public.providers
  WHERE id = p_provider_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PROVIDER_NOT_FOUND';
  END IF;

  IF v_prov.owner_id IS DISTINCT FROM v_uid AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT value INTO v_pricing FROM public.platform_settings WHERE key = 'ai_credit_pricing';
  IF v_pricing IS NULL THEN
    v_pricing := '{
      "custom_unit_price": 5000,
      "min_custom_credits": 5,
      "packages": [
        {"id": "starter", "name": "Starter 20", "credits": 20, "price": 95000},
        {"id": "praktek", "name": "Praktek 50", "credits": 50, "price": 225000},
        {"id": "klinik", "name": "Klinik 150", "credits": 150, "price": 600000}
      ]
    }'::jsonb;
  END IF;

  IF p_package_id IS NOT NULL AND p_package_id <> '' AND p_package_id <> 'custom' THEN
    FOR v_pkg_item IN SELECT * FROM jsonb_array_elements(COALESCE(v_pricing->'packages', '[]'::jsonb)) LOOP
      IF v_pkg_item->>'id' = p_package_id THEN
        v_pkg := v_pkg_item;
        EXIT;
      END IF;
    END LOOP;

    IF v_pkg IS NULL THEN
      RAISE EXCEPTION 'CREDIT_PACKAGE_NOT_FOUND';
    END IF;

    v_pkg_name := v_pkg->>'name';
    v_credits_amount := (v_pkg->>'credits')::INTEGER;
    v_price_idr := (v_pkg->>'price')::INTEGER;
  ELSE
    v_min_custom := GREATEST(1, COALESCE((v_pricing->>'min_custom_credits')::INTEGER, 5));
    v_unit_price := GREATEST(100, COALESCE((v_pricing->>'custom_unit_price')::INTEGER, 5000));
    v_credits_amount := COALESCE(p_custom_credits, 0);

    IF v_credits_amount < v_min_custom OR v_credits_amount > 10000 THEN
      RAISE EXCEPTION 'INVALID_CUSTOM_CREDITS';
    END IF;

    v_pkg_name := 'Kredit Custom (' || v_credits_amount || ' Kredit)';
    v_price_idr := v_credits_amount * v_unit_price;
  END IF;

  IF v_price_idr <= 0 OR v_credits_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_CREDIT_PRICING';
  END IF;

  INSERT INTO public.user_wallets (user_id, balance_idr)
  VALUES (v_prov.owner_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance_idr INTO v_wallet_before
  FROM public.user_wallets
  WHERE user_id = v_prov.owner_id
  FOR UPDATE;

  IF v_wallet_before < v_price_idr THEN
    RAISE EXCEPTION 'INSUFFICIENT_WALLET_BALANCE';
  END IF;

  v_wallet_after := v_wallet_before - v_price_idr;
  v_credits_before := COALESCE(v_prov.ai_credits, 0);
  v_credits_after := v_credits_before + v_credits_amount;

  UPDATE public.user_wallets
  SET balance_idr = v_wallet_after,
      total_spent_idr = total_spent_idr + v_price_idr,
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_prov.owner_id;

  INSERT INTO public.ai_credit_orders (
    provider_id, user_id, package_name, credits_amount, price_idr,
    payment_method, payment_proof_note, status, approved_at
  )
  VALUES (
    p_provider_id, v_prov.owner_id, v_pkg_name, v_credits_amount, v_price_idr,
    'wallet', 'Dibayar instan via Saldo LayananSehat', 'approved', timezone('utc'::text, now())
  )
  RETURNING id INTO v_order_id;

  UPDATE public.providers
  SET ai_credits = v_credits_after,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_provider_id;

  INSERT INTO public.ai_credit_ledger (
    provider_id, delta, balance_after, reason, reference_id
  )
  VALUES (
    p_provider_id, v_credits_amount, v_credits_after,
    'Beli instan via Saldo LayananSehat: ' || v_pkg_name,
    v_order_id::TEXT
  );

  INSERT INTO public.wallet_transactions (
    user_id, tx_type, direction, amount_idr, balance_before, balance_after,
    reference_code, reference_id, idempotency_key, description
  )
  VALUES (
    v_prov.owner_id, 'credit_purchase', 'debit', v_price_idr, v_wallet_before, v_wallet_after,
    NULL, v_order_id::TEXT, 'CREDIT_ORDER:' || v_order_id::TEXT,
    'Pembelian ' || v_pkg_name || ' (' || v_credits_amount || ' Kredit AI)'
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'package_name', v_pkg_name,
    'credits_amount', v_credits_amount,
    'price_idr', v_price_idr,
    'balance_after', v_wallet_after,
    'ai_credits_after', v_credits_after
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.buy_ai_credits_with_wallet(UUID, TEXT, INTEGER) TO authenticated;

-- Atomik: Selesaikan order top-up Saldo LayananSehat (idempoten, via Admin atau Webhook Gateway)
CREATE OR REPLACE FUNCTION public.settle_wallet_topup_order(
  p_order_code TEXT,
  p_gateway_tx_id TEXT DEFAULT NULL,
  p_payment_channel TEXT DEFAULT NULL,
  p_raw_payload JSONB DEFAULT NULL,
  p_admin_note TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_order public.wallet_topup_orders%ROWTYPE;
  v_balance_before BIGINT;
  v_balance_after BIGINT;
  v_idemp TEXT;
  v_existing_tx UUID;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT * INTO v_order
  FROM public.wallet_topup_orders
  WHERE order_code = p_order_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TOPUP_ORDER_NOT_FOUND';
  END IF;

  v_idemp := 'TOPUP:' || v_order.order_code;
  SELECT id INTO v_existing_tx FROM public.wallet_transactions WHERE idempotency_key = v_idemp;
  IF v_order.status = 'paid' OR v_existing_tx IS NOT NULL THEN
    SELECT balance_idr INTO v_balance_after FROM public.user_wallets WHERE user_id = v_order.user_id;
    RETURN jsonb_build_object(
      'already_paid', true,
      'order_id', v_order.id,
      'order_code', v_order.order_code,
      'amount_idr', v_order.amount_idr,
      'balance_after', COALESCE(v_balance_after, 0)
    );
  END IF;

  INSERT INTO public.user_wallets (user_id, balance_idr)
  VALUES (v_order.user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance_idr INTO v_balance_before
  FROM public.user_wallets
  WHERE user_id = v_order.user_id
  FOR UPDATE;

  v_balance_after := v_balance_before + v_order.amount_idr;

  UPDATE public.user_wallets
  SET balance_idr = v_balance_after,
      total_topup_idr = total_topup_idr + v_order.amount_idr,
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_order.user_id;

  INSERT INTO public.wallet_transactions (
    user_id, tx_type, direction, amount_idr, balance_before, balance_after,
    reference_code, reference_id, idempotency_key, description
  )
  VALUES (
    v_order.user_id,
    'topup',
    'credit',
    v_order.amount_idr,
    v_balance_before,
    v_balance_after,
    v_order.order_code,
    v_order.id::TEXT,
    v_idemp,
    'Top-Up Saldo LayananSehat (' || COALESCE(p_payment_channel, v_order.payment_channel, v_order.gateway_name) || ')'
  );

  UPDATE public.wallet_topup_orders
  SET status = 'paid',
      paid_at = timezone('utc'::text, now()),
      updated_at = timezone('utc'::text, now()),
      gateway_transaction_id = COALESCE(p_gateway_tx_id, gateway_transaction_id),
      payment_channel = COALESCE(p_payment_channel, payment_channel),
      gateway_raw_payload = COALESCE(p_raw_payload, gateway_raw_payload),
      admin_note = COALESCE(NULLIF(TRIM(p_admin_note), ''), admin_note),
      approved_by = COALESCE(auth.uid(), approved_by)
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'already_paid', false,
    'order_id', v_order.id,
    'order_code', v_order.order_code,
    'user_id', v_order.user_id,
    'amount_idr', v_order.amount_idr,
    'balance_before', v_balance_before,
    'balance_after', v_balance_after
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.settle_wallet_topup_order(TEXT, TEXT, TEXT, JSONB, TEXT) TO authenticated;

-- Atomik: Penyesuaian Saldo LayananSehat oleh Admin Platform (Kompensasi / Koreksi)
CREATE OR REPLACE FUNCTION public.admin_adjust_user_wallet(
  p_target_user_id UUID,
  p_direction TEXT,
  p_amount_idr INTEGER,
  p_description TEXT DEFAULT 'Penyesuaian Saldo oleh Admin Platform'
)
RETURNS JSONB AS $$
DECLARE
  v_balance_before BIGINT;
  v_balance_after BIGINT;
  v_tx_id UUID;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF p_direction NOT IN ('credit', 'debit') OR COALESCE(p_amount_idr, 0) <= 0 THEN
    RAISE EXCEPTION 'INVALID_ADJUSTMENT_PARAMS';
  END IF;

  INSERT INTO public.user_wallets (user_id, balance_idr)
  VALUES (p_target_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance_idr INTO v_balance_before
  FROM public.user_wallets
  WHERE user_id = p_target_user_id
  FOR UPDATE;

  IF p_direction = 'debit' THEN
    IF v_balance_before < p_amount_idr THEN
      RAISE EXCEPTION 'INSUFFICIENT_WALLET_BALANCE';
    END IF;
    v_balance_after := v_balance_before - p_amount_idr;
    UPDATE public.user_wallets
    SET balance_idr = v_balance_after,
        total_spent_idr = total_spent_idr + p_amount_idr,
        updated_at = timezone('utc'::text, now())
    WHERE user_id = p_target_user_id;
  ELSE
    v_balance_after := v_balance_before + p_amount_idr;
    UPDATE public.user_wallets
    SET balance_idr = v_balance_after,
        total_topup_idr = total_topup_idr + p_amount_idr,
        updated_at = timezone('utc'::text, now())
    WHERE user_id = p_target_user_id;
  END IF;

  INSERT INTO public.wallet_transactions (
    user_id, tx_type, direction, amount_idr, balance_before, balance_after,
    reference_code, reference_id, idempotency_key, description
  )
  VALUES (
    p_target_user_id,
    'admin_adjustment',
    p_direction,
    p_amount_idr,
    v_balance_before,
    v_balance_after,
    NULL,
    auth.uid()::TEXT,
    'ADMIN_ADJ:' || gen_random_uuid()::TEXT,
    COALESCE(NULLIF(TRIM(p_description), ''), 'Penyesuaian Saldo oleh Admin Platform')
  )
  RETURNING id INTO v_tx_id;

  RETURN jsonb_build_object(
    'tx_id', v_tx_id,
    'balance_before', v_balance_before,
    'balance_after', v_balance_after,
    'amount_idr', p_amount_idr,
    'direction', p_direction
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.admin_adjust_user_wallet(UUID, TEXT, INTEGER, TEXT) TO authenticated;

-- 8H. Migrasi Idempoten QRIS Listener DANA & Kode Unik 3 Digit
ALTER TABLE public.platform_payment_transactions ADD COLUMN IF NOT EXISTS base_amount_idr INTEGER;
ALTER TABLE public.platform_payment_transactions ADD COLUMN IF NOT EXISTS unique_code INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.platform_payment_transactions ADD COLUMN IF NOT EXISTS expected_amount_idr INTEGER;

ALTER TABLE public.wallet_topup_orders ADD COLUMN IF NOT EXISTS base_amount_idr INTEGER;
ALTER TABLE public.wallet_topup_orders ADD COLUMN IF NOT EXISTS unique_code INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.wallet_topup_orders ADD COLUMN IF NOT EXISTS expected_amount_idr INTEGER;

-- Perbarui check constraint gateway_name agar mendukung 'qris_listener' pada tabel yang sudah ada
DO $$
DECLARE
  v_con TEXT;
BEGIN
  FOR v_con IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.platform_payment_transactions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%gateway_name%'
  LOOP
    EXECUTE 'ALTER TABLE public.platform_payment_transactions DROP CONSTRAINT IF EXISTS ' || quote_ident(v_con);
  END LOOP;

  FOR v_con IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.wallet_topup_orders'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%gateway_name%'
  LOOP
    EXECUTE 'ALTER TABLE public.wallet_topup_orders DROP CONSTRAINT IF EXISTS ' || quote_ident(v_con);
  END LOOP;
END $$;

ALTER TABLE public.platform_payment_transactions
  ADD CONSTRAINT platform_payment_transactions_gateway_name_check
  CHECK (gateway_name IN ('qris_listener', 'manual_ready', 'midtrans', 'xendit'));

ALTER TABLE public.wallet_topup_orders
  ADD CONSTRAINT wallet_topup_orders_gateway_name_check
  CHECK (gateway_name IN ('qris_listener', 'manual_ready', 'midtrans', 'xendit'));

CREATE INDEX IF NOT EXISTS idx_payment_tx_pending_expected
  ON public.platform_payment_transactions (status, expected_amount_idr)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_wallet_topup_pending_expected
  ON public.wallet_topup_orders (status, expected_amount_idr)
  WHERE status = 'pending';

-- Isi default DANA / QRIS Listener pada konfigurasi platform yang sebelumnya memakai manual_ready
UPDATE public.platform_settings
SET value = jsonb_build_object(
      'dana_number', COALESCE(value->>'dana_number', '082196929193'),
      'dana_account_name', COALESCE(value->>'dana_account_name', 'Deni Indrayana'),
      'qris_image_url', COALESCE(value->>'qris_image_url', '/qris_dnapps.jpeg'),
      'payment_gateway_provider', CASE
        WHEN COALESCE(value->>'payment_gateway_provider', 'manual_ready') = 'manual_ready' THEN 'qris_listener'
        ELSE value->>'payment_gateway_provider'
      END,
      'payment_expiry_minutes', CASE
        WHEN COALESCE((value->>'payment_expiry_minutes')::integer, 60) = 60 THEN 30
        ELSE COALESCE((value->>'payment_expiry_minutes')::integer, 30)
      END
    ) || (value - 'payment_gateway_provider' - 'payment_expiry_minutes' - 'dana_number' - 'dana_account_name' - 'qris_image_url'),
    updated_at = timezone('utc'::text, now())
WHERE key = 'booking_fee_config';

-- Sinkronkan pay_booking_with_wallet & refund_booking_to_wallet dengan nominal transfer/bayar sebenarnya
CREATE OR REPLACE FUNCTION public.pay_booking_with_wallet(p_booking_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID;
  v_booking public.bookings%ROWTYPE;
  v_amount INTEGER;
  v_balance_before BIGINT;
  v_balance_after BIGINT;
  v_tx_id UUID;
  v_idemp TEXT := 'BOOKING_PAY:' || p_booking_id::TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND';
  END IF;

  IF v_booking.patient_user_id IS DISTINCT FROM v_uid AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF v_booking.platform_fee_status = 'paid' THEN
    SELECT balance_idr INTO v_balance_after FROM public.user_wallets WHERE user_id = v_booking.patient_user_id;
    RETURN jsonb_build_object(
      'already_paid', true,
      'amount_idr', COALESCE(v_booking.platform_fee_amount, 0),
      'balance_after', COALESCE(v_balance_after, 0)
    );
  END IF;

  v_amount := COALESCE(v_booking.platform_fee_amount, 0);
  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'NO_PAYMENT_REQUIRED';
  END IF;

  INSERT INTO public.user_wallets (user_id, balance_idr)
  VALUES (v_booking.patient_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance_idr INTO v_balance_before
  FROM public.user_wallets
  WHERE user_id = v_booking.patient_user_id
  FOR UPDATE;

  IF v_balance_before < v_amount THEN
    RAISE EXCEPTION 'INSUFFICIENT_WALLET_BALANCE';
  END IF;

  v_balance_after := v_balance_before - v_amount;

  UPDATE public.user_wallets
  SET balance_idr = v_balance_after,
      total_spent_idr = total_spent_idr + v_amount,
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_booking.patient_user_id;

  INSERT INTO public.wallet_transactions (
    user_id, tx_type, direction, amount_idr, balance_before, balance_after,
    reference_code, reference_id, idempotency_key, description
  )
  VALUES (
    v_booking.patient_user_id,
    'booking_payment',
    'debit',
    v_amount,
    v_balance_before,
    v_balance_after,
    NULL,
    p_booking_id::TEXT,
    v_idemp,
    'Pembayaran biaya reservasi booking #' || LEFT(p_booking_id::TEXT, 8)
  )
  RETURNING id INTO v_tx_id;

  UPDATE public.bookings
  SET status = CASE WHEN status = 'awaiting_payment' THEN 'pending' ELSE status END,
      platform_fee_status = 'paid',
      platform_fee_paid_at = timezone('utc'::text, now()),
      updated_at = timezone('utc'::text, now())
  WHERE id = p_booking_id;

  UPDATE public.platform_payment_transactions
  SET status = 'paid',
      amount_idr = v_amount,
      payment_channel = 'wallet',
      paid_at = timezone('utc'::text, now()),
      updated_at = timezone('utc'::text, now())
  WHERE booking_id = p_booking_id
    AND status = 'pending';

  RETURN jsonb_build_object(
    'already_paid', false,
    'tx_id', v_tx_id,
    'amount_idr', v_amount,
    'balance_before', v_balance_before,
    'balance_after', v_balance_after
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.refund_booking_to_wallet(
  p_booking_id UUID,
  p_reason TEXT DEFAULT 'Booking dibatalkan oleh penyedia layanan.'
)
RETURNS JSONB AS $$
DECLARE
  v_uid UUID;
  v_booking public.bookings%ROWTYPE;
  v_owner_id UUID;
  v_paid_tx_amount INTEGER;
  v_amount INTEGER;
  v_balance_before BIGINT;
  v_balance_after BIGINT;
  v_existing_tx UUID;
  v_idemp TEXT := 'BOOKING_REFUND:' || p_booking_id::TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND';
  END IF;

  SELECT owner_id INTO v_owner_id FROM public.providers WHERE id = v_booking.provider_id;
  IF v_uid IS NOT NULL
     AND v_uid IS DISTINCT FROM v_owner_id
     AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT id INTO v_existing_tx FROM public.wallet_transactions WHERE idempotency_key = v_idemp;
  IF v_existing_tx IS NOT NULL THEN
    SELECT balance_idr INTO v_balance_after FROM public.user_wallets WHERE user_id = v_booking.patient_user_id;
    RETURN jsonb_build_object('already_refunded', true, 'balance_after', COALESCE(v_balance_after, 0));
  END IF;

  SELECT amount_idr INTO v_paid_tx_amount
  FROM public.platform_payment_transactions
  WHERE booking_id = p_booking_id AND status = 'paid'
  ORDER BY created_at DESC
  LIMIT 1;

  v_amount := COALESCE(v_paid_tx_amount, v_booking.platform_fee_amount, 0);
  IF v_booking.patient_user_id IS NULL OR v_amount <= 0 THEN
    RETURN jsonb_build_object('refunded', false, 'reason', 'NO_REFUNDABLE_AMOUNT');
  END IF;

  IF v_booking.platform_fee_status NOT IN ('paid', 'refunded') THEN
    RETURN jsonb_build_object('refunded', false, 'reason', 'NOT_PAID');
  END IF;

  INSERT INTO public.user_wallets (user_id, balance_idr)
  VALUES (v_booking.patient_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance_idr INTO v_balance_before
  FROM public.user_wallets
  WHERE user_id = v_booking.patient_user_id
  FOR UPDATE;

  v_balance_after := v_balance_before + v_amount;

  UPDATE public.user_wallets
  SET balance_idr = v_balance_after,
      total_refunded_idr = total_refunded_idr + v_amount,
      updated_at = timezone('utc'::text, now())
  WHERE user_id = v_booking.patient_user_id;

  INSERT INTO public.wallet_transactions (
    user_id, tx_type, direction, amount_idr, balance_before, balance_after,
    reference_code, reference_id, idempotency_key, description
  )
  VALUES (
    v_booking.patient_user_id,
    'booking_refund',
    'credit',
    v_amount,
    v_balance_before,
    v_balance_after,
    NULL,
    p_booking_id::TEXT,
    v_idemp,
    'Refund otomatis ke Saldo LayananSehat: ' || COALESCE(NULLIF(TRIM(p_reason), ''), 'Booking dibatalkan')
  );

  UPDATE public.bookings
  SET platform_fee_status = 'refunded',
      updated_at = timezone('utc'::text, now())
  WHERE id = p_booking_id;

  UPDATE public.platform_payment_transactions
  SET status = 'refunded',
      refunded_at = timezone('utc'::text, now()),
      refund_reason = COALESCE(NULLIF(TRIM(p_reason), ''), 'Booking dibatalkan'),
      updated_at = timezone('utc'::text, now())
  WHERE booking_id = p_booking_id
    AND status = 'paid';

  RETURN jsonb_build_object(
    'refunded', true,
    'amount_idr', v_amount,
    'balance_before', v_balance_before,
    'balance_after', v_balance_after
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
