-- BillSight Idempotent Demo Data Seed (Supabase PostgreSQL)
-- Seeds auth.users (demo@billsight.app) and populates all 8 tables in 001_init.sql
-- with the Indiranagar Apartment demo household, 9 smart plugs, 45 days + 24h readings,
-- commands, forecast run, and alerts.

DO $$
DECLARE
  v_owner_id UUID := '11111111-1111-4111-8111-111111111111';
  v_home_id  UUID := '22222222-2222-4222-8222-222222222222';
  v_existing_owner UUID;
BEGIN
  -- 1. Ensure demo auth user exists (or reuse existing user ID)
  SELECT id INTO v_existing_owner
  FROM auth.users
  WHERE email = 'demo@billsight.app'
  LIMIT 1;

  IF v_existing_owner IS NOT NULL THEN
    v_owner_id := v_existing_owner;
  ELSE
    INSERT INTO auth.users (
      id,
      instance_id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    )
    VALUES (
      v_owner_id,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'demo@billsight.app',
      crypt('BillSight2026!', gen_salt('bf')),
      NOW(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"name":"Ananya Sharma"}'::jsonb,
      NOW(),
      NOW()
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  -- 2. Demo Home (Indiranagar Apartment, Bengaluru)
  INSERT INTO homes (
    id, owner_id, name, city, latitude, longitude, timezone, billing_cycle_start_day, monthly_budget
  )
  VALUES (
    v_home_id,
    v_owner_id,
    'Indiranagar Apartment',
    'Bengaluru',
    12.9716,
    77.5946,
    'Asia/Kolkata',
    1,
    2600.00
  )
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    monthly_budget = EXCLUDED.monthly_budget;

  -- 3. Home Members
  INSERT INTO home_members (id, home_id, user_id, name, email, role)
  VALUES
    ('22222222-2222-4222-8222-222222222301', v_home_id, v_owner_id, 'Ananya Sharma', 'demo@billsight.app', 'Owner'),
    ('22222222-2222-4222-8222-222222222302', v_home_id, NULL, 'Rohan Kulkarni', 'rohan@billsight.demo', 'Member')
  ON CONFLICT (id) DO NOTHING;

  -- 4. Slab Tariff (BESCOM-style)
  INSERT INTO tariffs (
    id, home_id, mode, flat_rate_per_kwh, slabs_json, fixed_charge_monthly, tax_percent, currency_symbol
  )
  VALUES (
    '22222222-2222-4222-8222-222222222401',
    v_home_id,
    'slab',
    7.20,
    '[{"id":"slab_1","upToKwh":100,"ratePerKwh":4.75},{"id":"slab_2","upToKwh":200,"ratePerKwh":6.75},{"id":"slab_3","upToKwh":null,"ratePerKwh":8.65}]'::jsonb,
    135.00,
    5.00,
    '₹'
  )
  ON CONFLICT (home_id) DO UPDATE SET
    mode = EXCLUDED.mode,
    slabs_json = EXCLUDED.slabs_json,
    fixed_charge_monthly = EXCLUDED.fixed_charge_monthly,
    tax_percent = EXCLUDED.tax_percent;

  -- 5. 9 Monitored Smart Plugs
  INSERT INTO smart_plugs (
    id, home_id, name, category, room, image_url, is_on, connection_status,
    source_mode, plug_max_amps, rated_amps, load_compatible, hardware_model, hardware_device_id
  )
  VALUES
    ('33333333-3333-4333-8333-333333333301', v_home_id, 'Master Bedroom AC', 'ac', 'Bedroom', '/assets/devices/ac.png', TRUE, 'online', 'demo_simulator', 16.0, 8.4, TRUE, 'Demo Simulator', 'plug_ac_master'),
    ('33333333-3333-4333-8333-333333333302', v_home_id, 'Kitchen Refrigerator', 'refrigerator', 'Kitchen', '/assets/devices/refrigerator.png', TRUE, 'online', 'demo_simulator', 10.0, 1.4, TRUE, 'Demo Simulator', 'plug_fridge'),
    ('33333333-3333-4333-8333-333333333303', v_home_id, 'Living Room OLED TV', 'tv', 'Living Room', '/assets/devices/tv.png', TRUE, 'online', 'demo_simulator', 10.0, 0.7, TRUE, 'Demo Simulator', 'plug_tv'),
    ('33333333-3333-4333-8333-333333333304', v_home_id, 'Hallway Wi-Fi Router', 'wifi_router', 'Living Room', '/assets/devices/wifi_router.png', TRUE, 'online', 'demo_simulator', 10.0, 0.12, TRUE, 'Demo Simulator', 'plug_router'),
    ('33333333-3333-4333-8333-333333333305', v_home_id, 'Bedroom Air Purifier', 'air_purifier', 'Bedroom', '/assets/devices/air_purifier.png', TRUE, 'online', 'demo_simulator', 10.0, 0.25, TRUE, 'Demo Simulator', 'plug_purifier'),
    ('33333333-3333-4333-8333-333333333306', v_home_id, 'Study Work Desk', 'laptop', 'Study', '/assets/devices/laptop.png', TRUE, 'online', 'demo_simulator', 10.0, 0.4, TRUE, 'Demo Simulator', 'plug_laptop'),
    ('33333333-3333-4333-8333-333333333307', v_home_id, 'Utility Washing Machine', 'washing_machine', 'Utility', '/assets/devices/washing_machine.png', FALSE, 'online', 'demo_simulator', 16.0, 4.5, TRUE, 'Demo Simulator', 'plug_washer'),
    ('33333333-3333-4333-8333-333333333308', v_home_id, 'Bathroom Water Heater', 'water_heater', 'Bathroom', '/assets/devices/water_heater.png', FALSE, 'online', 'demo_simulator', 10.0, 14.5, FALSE, 'Demo Simulator', 'plug_geyser'),
    ('33333333-3333-4333-8333-333333333309', v_home_id, 'Living Room Floor Lamp', 'led_bulb', 'Living Room', '/assets/devices/led_bulb.png', FALSE, 'online', 'demo_simulator', 10.0, 0.1, TRUE, 'Demo Simulator', 'plug_lamp')
  ON CONFLICT (id) DO NOTHING;

  -- 6. 45 Days of Daily Historical Readings (Asia/Kolkata)
  INSERT INTO plug_readings (
    plug_id, home_id, recorded_at, ist_date, watts, current_amps, energy_kwh, is_counter_reset, source
  )
  SELECT
    p.id,
    v_home_id,
    (DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Kolkata') - (d.day_offset || ' days')::INTERVAL + INTERVAL '22 hours') AT TIME ZONE 'Asia/Kolkata' AS recorded_at,
    (DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Kolkata') - (d.day_offset || ' days')::INTERVAL)::DATE AS ist_date,
    CASE p.hardware_device_id
      WHEN 'plug_ac_master' THEN 1420 + (d.day_offset % 5) * 28
      WHEN 'plug_fridge'    THEN 148  + (d.day_offset % 4) * 6
      WHEN 'plug_tv'        THEN 112  + (d.day_offset % 3) * 8
      WHEN 'plug_router'    THEN 13
      WHEN 'plug_purifier'  THEN 40   + (d.day_offset % 3) * 3
      WHEN 'plug_laptop'    THEN 66   + (d.day_offset % 4) * 4
      WHEN 'plug_washer'    THEN CASE WHEN d.day_offset % 3 = 0 THEN 480 ELSE 0 END
      WHEN 'plug_geyser'    THEN CASE WHEN d.day_offset % 2 = 0 THEN 1250 ELSE 0 END
      ELSE 12
    END AS watts,
    CASE p.hardware_device_id
      WHEN 'plug_ac_master' THEN 6.17
      WHEN 'plug_fridge'    THEN 0.64
      WHEN 'plug_tv'        THEN 0.49
      WHEN 'plug_router'    THEN 0.06
      WHEN 'plug_purifier'  THEN 0.17
      WHEN 'plug_laptop'    THEN 0.29
      ELSE 0.05
    END AS current_amps,
    ROUND(
      (45 - d.day_offset) *
      CASE p.hardware_device_id
        WHEN 'plug_ac_master' THEN 4.95
        WHEN 'plug_fridge'    THEN 1.68
        WHEN 'plug_tv'        THEN 0.78
        WHEN 'plug_router'    THEN 0.33
        WHEN 'plug_purifier'  THEN 0.50
        WHEN 'plug_laptop'    THEN 0.62
        WHEN 'plug_washer'    THEN 0.65
        WHEN 'plug_geyser'    THEN 1.30
        ELSE 0.12
      END,
      3
    ) AS energy_kwh,
    FALSE,
    'demo_simulator'
  FROM smart_plugs p
  CROSS JOIN generate_series(1, 44) AS d(day_offset)
  WHERE p.home_id = v_home_id
  ON CONFLICT (plug_id, recorded_at) DO NOTHING;

  -- 7. Last 24 Hours of Hourly Telemetry Readings
  INSERT INTO plug_readings (
    plug_id, home_id, recorded_at, ist_date, watts, current_amps, energy_kwh, is_counter_reset, source
  )
  SELECT
    p.id,
    v_home_id,
    DATE_TRUNC('hour', NOW()) - (h.hr_offset || ' hours')::INTERVAL AS recorded_at,
    ((DATE_TRUNC('hour', NOW()) - (h.hr_offset || ' hours')::INTERVAL) AT TIME ZONE 'Asia/Kolkata')::DATE AS ist_date,
    CASE p.hardware_device_id
      WHEN 'plug_ac_master' THEN CASE WHEN p.is_on THEN 1485 ELSE 0 END
      WHEN 'plug_fridge'    THEN 152
      WHEN 'plug_tv'        THEN 117
      WHEN 'plug_router'    THEN 13
      WHEN 'plug_purifier'  THEN 40
      WHEN 'plug_laptop'    THEN 68
      ELSE 0
    END AS watts,
    CASE p.hardware_device_id
      WHEN 'plug_ac_master' THEN 6.46
      WHEN 'plug_fridge'    THEN 0.66
      WHEN 'plug_tv'        THEN 0.51
      WHEN 'plug_router'    THEN 0.06
      WHEN 'plug_purifier'  THEN 0.17
      WHEN 'plug_laptop'    THEN 0.30
      ELSE 0.00
    END AS current_amps,
    ROUND(220.0 + (24 - h.hr_offset) * 0.45, 3) AS energy_kwh,
    FALSE,
    'demo_simulator'
  FROM smart_plugs p
  CROSS JOIN generate_series(0, 23) AS h(hr_offset)
  WHERE p.home_id = v_home_id
  ON CONFLICT (plug_id, recorded_at) DO NOTHING;

  -- 8. Sample Confirmed Device Commands
  INSERT INTO device_commands (
    id, home_id, plug_id, requested_by, target_state, status, retry_count, created_at, expires_at, updated_at
  )
  VALUES
    (
      '44444444-4444-4444-8444-444444444401',
      v_home_id,
      '33333333-3333-4333-8333-333333333301',
      v_owner_id,
      'on',
      'confirmed',
      0,
      NOW() - INTERVAL '3 hours',
      NOW() - INTERVAL '3 hours' + INTERVAL '30 seconds',
      NOW() - INTERVAL '3 hours' + INTERVAL '1 second'
    ),
    (
      '44444444-4444-4444-8444-444444444402',
      v_home_id,
      '33333333-3333-4333-8333-333333333306',
      v_owner_id,
      'on',
      'confirmed',
      0,
      NOW() - INTERVAL '55 minutes',
      NOW() - INTERVAL '55 minutes' + INTERVAL '30 seconds',
      NOW() - INTERVAL '55 minutes' + INTERVAL '1 second'
    )
  ON CONFLICT (id) DO NOTHING;

  -- 9. Initial Explainable Forecast Run
  INSERT INTO forecast_runs (
    id, home_id, method, predicted_total_kwh, predicted_total_cost,
    predicted_low_cost, predicted_high_cost, model_comparison_json, shap_factors_json
  )
  VALUES (
    '55555555-5555-4555-8555-555555555501',
    v_home_id,
    'ml_ensemble',
    358.40,
    2689.00,
    2540.00,
    2838.00,
    '[{"model":"Simple Daily Average","maeKwh":1.42,"mapePct":11.8,"selected":false},{"model":"Seasonal Weather Regression","maeKwh":1.08,"mapePct":8.9,"selected":false},{"model":"XGBoost","maeKwh":0.79,"mapePct":6.4,"selected":true}]'::jsonb,
    '[{"feature":"Outdoor Heat (temp_mean)","impactKwh":18.4,"direction":"up"},{"feature":"Master Bedroom AC Runtime","impactKwh":14.2,"direction":"up"},{"feature":"Weekend Usage Pattern","impactKwh":4.6,"direction":"up"}]'::jsonb
  )
  ON CONFLICT (id) DO NOTHING;

  -- 10. Initial Alerts
  INSERT INTO alerts (id, home_id, plug_id, type, severity, title, message, is_read, created_at)
  VALUES
    (
      '66666666-6666-4666-8666-666666666601',
      v_home_id,
      '33333333-3333-4333-8333-333333333301',
      'budget',
      'warning',
      'Bill pacing above ₹2,600 budget',
      'At current Master Bedroom AC and afternoon cooling runtime, monitored plugs are projected to finish slightly above your ₹2,600 monthly target.',
      FALSE,
      NOW() - INTERVAL '2 hours'
    ),
    (
      '66666666-6666-4666-8666-666666666602',
      v_home_id,
      '33333333-3333-4333-8333-333333333301',
      'unusual_usage',
      'info',
      'Afternoon AC draw higher than 14-day baseline',
      'Master Bedroom AC averaged 1.48 kW during 2–5 PM IST today (+18% above your 14-day afternoon average) as outdoor temperatures reached 31°C.',
      FALSE,
      NOW() - INTERVAL '5 hours'
    ),
    (
      '66666666-6666-4666-8666-666666666603',
      v_home_id,
      '33333333-3333-4333-8333-333333333308',
      'offline',
      'info',
      'High-power switch lock active on Bathroom Water Heater',
      'Remote switching is disabled because the 14.5A heater exceeds this plug’s 10A rating. Monitoring remains active.',
      TRUE,
      NOW() - INTERVAL '26 hours'
    )
  ON CONFLICT (id) DO NOTHING;
END $$;
