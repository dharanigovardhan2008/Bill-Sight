# BillSight — Explainable Household Electricity Bill Forecasting

BillSight monitors household electricity usage via smart plugs, applies slab-aware electricity tariffs, forecasts month-end bills mid-cycle, and explains **why** a bill is higher—while keeping physical device readings strictly separate from ML model attributions.

**Scope:** Electricity only (no water, gas, or electricity bill uploads). All totals and forecasts cover **monitored smart-plug devices only**.

---

## Architecture & Where Each Service Must Run

```
Smart Plugs  <-->  Python Collector  <-->  Supabase (PostgreSQL + Auth + RLS)  <-->  Web App (Vercel)
                                                      ^
                                                      |
                                         Python Forecaster (Prophet + XGBoost + SHAP)
                                         + Open-Meteo Weather + Server-Side Gemini API
```

| Service | Where It Runs | Purpose |
| :--- | :--- | :--- |
| **Web App + `/api/tips/wording`** | **Vercel** (Node/React web runtime) | UI, auth session, tariff previews, and server-side Gemini API tip phrasing (`GEMINI_API_KEY` stays on the server). |
| **Database, Auth & RLS** | **Supabase** (Managed PostgreSQL) | Stores homes, tariffs, 1-minute plug readings (`Asia/Kolkata`), command lifecycle, and Row Level Security (`supabase/migrations/001_init.sql`). |
| **Python Collector (`python_services/collector/`)** | **Local Raspberry Pi / Home Mini-PC** on the same Wi-Fi LAN as your plugs *(or an always-on worker on Railway/Fly.io if your plug uses a cloud-only API)* | Polls current (A), watts (W), and energy (kWh) every 60s, handles energy counter resets, and executes safe `pending -> sent -> confirmed` switch commands. |
| **Python Forecaster (`python_services/forecaster/`)** | **Scheduled Cloud Worker** (Railway, Render, Fly.io cron, or GitHub Actions) | Fetches Open-Meteo weather, compares Simple Daily Average vs Prophet vs XGBoost on a time-based split, and writes SHAP factor attributions. |

> **Physical Switch & Vendor App Note:** Unless disabled inside your smart plug manufacturer's app, a plug's **physical button and vendor app can still turn the outlet on or off**. The 60-second collector reconciles physical state back into BillSight automatically.

---

## Current Status (Phase 1 + Simulator Active)

- **Running in this workspace:** Complete interactive React + Express (`server.ts`) web application with all 8 pages, responsive mobile (`<800px` bottom bar) and desktop (`>=800px` sidebar) layouts, deterministic **Demo Simulator** (45 days of `Asia/Kolkata` smart plug history), slab/flat tariff engine, CSV backup import, command lifecycle & safety locks, Open-Meteo integration, and server-side Gemini tips wording with rule-based fallback.
- **Demo Account:** `demo@billsight.app` / `BillSight2026!` (or click **Open Demo Home** on the login screen).

---

## What We Need From You Before Phase 5 (Real Hardware)

1. **Exact Smart Plug Model & Brand** (e.g., TP-Link Tapo P110, Shelly Plus Plug, Tasmota-flashed plug, Wipro/Tuya Wi-Fi plug) so we implement its documented protocol instead of guessing an API.
2. **Local LAN vs Cloud Preference** (and whether you have a Raspberry Pi / always-on computer at home for local plug polling).
3. **Production Keys** (only when deploying to Vercel + Supabase): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `GEMINI_API_KEY`.

---

## Local Setup & Testing

```bash
# 1. Install dependencies
npm install

# 2. Run domain unit tests (tariff slabs, counter resets, CSV, safety, forecast)
npm test

# 3. Typecheck & build
npm run lint
npm run build

# 4. Start full-stack dev server on http://localhost:3000
npm run dev
```

### Python Services Setup (Optional / Cloud Deployment)

```bash
# Collector (runs on home Pi or worker)
cd python_services/collector
pip install -r requirements.txt
python collector_service.py

# Forecaster (runs on scheduled worker)
cd python_services/forecaster
pip install -r requirements.txt
```
