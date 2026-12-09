import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createDemoSeedData } from '../src/server/demoSeed';
import { buildWhyHigherBreakdown, generateForecast } from '../src/lib/forecasting';
import { syncDemoDataToSupabase } from '../src/server/supabaseSync';

const DB_PATH = path.resolve(process.cwd(), 'data', 'billsight_db.json');

function hashDemoPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

async function main() {
  const demoHomeId = 'home_demo_indiranagar';
  const demoUserId = 'user_demo_1';
  const seed = createDemoSeedData(demoHomeId, 'Ananya Sharma', 'demo@billsight.app');
  const forecast = generateForecast(seed.home, seed.devices, seed.dailyUsage, seed.weather, new Date());
  const whyHigher = buildWhyHigherBreakdown(seed.home, seed.devices, forecast, seed.weather);

  let db: { users: Array<Record<string, unknown>>; homes: Record<string, unknown>; sessions: Record<string, unknown> } = {
    users: [],
    homes: {},
    sessions: {},
  };

  if (fs.existsSync(DB_PATH)) {
    try {
      db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    } catch {
      // Recreate cleanly if unreadable
    }
  }

  if (!db.users.some((u) => u.email === 'demo@billsight.app')) {
    const { hash, salt } = hashDemoPassword('BillSight2026!');
    db.users.unshift({
      id: demoUserId,
      homeId: demoHomeId,
      name: 'Ananya Sharma',
      email: 'demo@billsight.app',
      passwordHash: hash,
      salt,
      isDemo: true,
    });
  }

  db.homes[demoHomeId] = {
    ...seed,
    customTips: null,
  };

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');

  console.log(
    `Local JSON DB seeded at ${DB_PATH}: ${seed.devices.length} plugs, ${seed.dailyUsage.length} daily rows, ${seed.readings.length} readings, ${seed.alerts.length} alerts.`
  );

  const supa = await syncDemoDataToSupabase(seed, forecast, whyHigher.shapFactors);
  if (supa.synced) {
    console.log('Supabase DB seeded successfully:', supa.counts);
  } else {
    console.log(`Supabase sync skipped: ${supa.reason}`);
    console.log('To seed Supabase directly in SQL Editor, run supabase/migrations/002_demo_seed.sql.');
  }
}

main().catch((err) => {
  console.error('Failed to seed database:', err);
  process.exit(1);
});
