-- BillSight Supabase PostgreSQL Migration (Phase 2 Blueprint)
-- Electricity only. Row Level Security ensures each user only views/controls their own home.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS homes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Bengaluru, India',
  latitude DOUBLE PRECISION NOT NULL DEFAULT 12.9716,
  longitude DOUBLE PRECISION NOT NULL DEFAULT 77.5946,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  billing_cycle_start_day INTEGER NOT NULL DEFAULT 1 CHECK (billing_cycle_start_day BETWEEN 1 AND 28),
  monthly_budget NUMERIC(10, 2) NOT NULL DEFAULT 2500.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS home_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  home_id UUID NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Owner', 'Member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tariffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  home_id UUID NOT NULL UNIQUE REFERENCES homes(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('slab', 'flat')) DEFAULT 'slab',
  flat_rate_per_kwh NUMERIC(8, 2) NOT NULL DEFAULT 7.50,
  slabs_json JSONB NOT NULL DEFAULT '[{"upToKwh":100,"ratePerKwh":4.75},{"upToKwh":200,"ratePerKwh":6.75},{"upToKwh":null,"ratePerKwh":8.65}]',
  fixed_charge_monthly NUMERIC(8, 2) NOT NULL DEFAULT 135.00,
  tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS smart_plugs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  home_id UUID NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  room TEXT NOT NULL DEFAULT 'Living Room',
  image_url TEXT NOT NULL,
  is_on BOOLEAN NOT NULL DEFAULT FALSE,
  connection_status TEXT NOT NULL DEFAULT 'online' CHECK (connection_status IN ('online', 'offline', 'degraded')),
  source_mode TEXT NOT NULL DEFAULT 'demo_simulator' CHECK (source_mode IN ('demo_simulator', 'csv_import', 'hardware_live')),
  plug_max_amps NUMERIC(6, 2) NOT NULL DEFAULT 10.0,
  rated_amps NUMERIC(6, 2) NOT NULL DEFAULT 1.0,
  load_compatible BOOLEAN NOT NULL DEFAULT TRUE,
  hardware_model TEXT,
  hardware_device_id TEXT,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Deduplicated minute-by-minute telemetry in Asia/Kolkata
CREATE TABLE IF NOT EXISTS plug_readings (
  id BIGSERIAL PRIMARY KEY,
  plug_id UUID NOT NULL REFERENCES smart_plugs(id) ON DELETE CASCADE,
  home_id UUID NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL,
  ist_date DATE NOT NULL,
  watts NUMERIC(10, 2),
  current_amps NUMERIC(8, 3),
  energy_kwh NUMERIC(12, 4),
  is_counter_reset BOOLEAN NOT NULL DEFAULT FALSE,
  source TEXT NOT NULL DEFAULT 'demo_simulator',
  UNIQUE (plug_id, recorded_at)
);

CREATE INDEX IF NOT EXISTS idx_plug_readings_home_date ON plug_readings (home_id, ist_date);

CREATE TABLE IF NOT EXISTS device_commands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  home_id UUID NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  plug_id UUID NOT NULL REFERENCES smart_plugs(id) ON DELETE CASCADE,
  requested_by UUID REFERENCES auth.users(id),
  target_state TEXT NOT NULL CHECK (target_state IN ('on', 'off')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'confirmed', 'failed', 'expired')) DEFAULT 'pending',
  retry_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS forecast_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  home_id UUID NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  predicted_total_kwh NUMERIC(10, 2) NOT NULL,
  predicted_total_cost NUMERIC(10, 2) NOT NULL,
  predicted_low_cost NUMERIC(10, 2) NOT NULL,
  predicted_high_cost NUMERIC(10, 2) NOT NULL,
  model_comparison_json JSONB NOT NULL,
  shap_factors_json JSONB NOT NULL,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  home_id UUID NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  plug_id UUID REFERENCES smart_plugs(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('budget', 'unusual_usage', 'offline')),
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (RLS)
ALTER TABLE homes ENABLE ROW LEVEL SECURITY;
ALTER TABLE home_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE tariffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE smart_plugs ENABLE ROW LEVEL SECURITY;
ALTER TABLE plug_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE forecast_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;

-- Helper function checking home membership
CREATE OR REPLACE FUNCTION is_home_member(target_home UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM homes WHERE id = target_home AND owner_id = auth.uid()
    UNION
    SELECT 1 FROM home_members WHERE home_id = target_home AND user_id = auth.uid()
  );
$$ LANGUAGE SQL SECURITY DEFINER;

CREATE POLICY "homes_select_own" ON homes FOR SELECT USING (owner_id = auth.uid() OR is_home_member(id));
CREATE POLICY "homes_update_owner" ON homes FOR UPDATE USING (owner_id = auth.uid());
CREATE POLICY "homes_insert_owner" ON homes FOR INSERT WITH CHECK (owner_id = auth.uid());

CREATE POLICY "members_access" ON home_members FOR ALL USING (is_home_member(home_id));
CREATE POLICY "tariffs_access" ON tariffs FOR ALL USING (is_home_member(home_id));
CREATE POLICY "plugs_access" ON smart_plugs FOR ALL USING (is_home_member(home_id));
CREATE POLICY "readings_select" ON plug_readings FOR SELECT USING (is_home_member(home_id));
CREATE POLICY "commands_access" ON device_commands FOR ALL USING (is_home_member(home_id));
CREATE POLICY "forecasts_select" ON forecast_runs FOR SELECT USING (is_home_member(home_id));
CREATE POLICY "alerts_access" ON alerts FOR ALL USING (is_home_member(home_id));
