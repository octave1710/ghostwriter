// The narrative-control series the chart draws when ClickHouse is not reachable.
//
// Honest about what these points are. The six "before-*" runs are a BASELINE,
// not a measurement: scripts/seed-before.ts always generated them, drifting the
// cited count from 1/5 to 2/5 with source_owned pinned at zero, and no one ever
// recorded six real weekly runs. Keeping them is fine because they encode the
// only claim that matters, which is that nothing was source-owned before the
// agent shipped. Presenting them as measured history would not be.
//
// The current run is different. It is computed from the recorded SERP by the
// same code the live path runs, so its ratio moves if the sources move.

import type { NarrativeRow } from '@/lib/integrations/clickhouse';
import { RECORDED_QUERIES } from './serp';

const BRAND = 'Resend';

function formatClickHouseDate(d: Date): string {
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

// Same shape scripts/seed-before.ts wrote into ClickHouse, so the replay and a
// live database draw the same picture.
export function baselineRows(now = Date.now()): NarrativeRow[] {
  const rows: NarrativeRow[] = [];
  for (let runIdx = 0; runIdx < 6; runIdx++) {
    const daysAgo = 30 - runIdx * 5;
    const runTs = new Date(now - daysAgo * 24 * 60 * 60 * 1000);
    RECORDED_QUERIES.forEach((q, qIdx) => {
      const cited = runIdx + qIdx < 1 || (runIdx >= 4 && qIdx < 2) ? 1 : 0;
      rows.push({
        brand: BRAND,
        query: q,
        ts: formatClickHouseDate(runTs),
        cited: cited as 0 | 1,
        source_owned: 0,
        run_id: `before-${runIdx}`,
      });
    });
  }
  return rows;
}

export const BASELINE_IS_SEEDED = true;
