// ClickHouse Cloud — store narrative_control time series.
// Schema:
//   CREATE TABLE narrative_control (
//     brand String, query String, ts DateTime,
//     cited UInt8, source_owned UInt8, run_id String
//   ) ENGINE = MergeTree ORDER BY (brand, ts);

import { createClient, type ClickHouseClient } from '@clickhouse/client';
import { baselineRows } from '@/lib/fixtures/narrative';
import { serviceModes } from '@/lib/mode';

let _client: ClickHouseClient | null = null;

export function getClient(): ClickHouseClient {
  if (_client) return _client;
  _client = createClient({
    url: process.env.CLICKHOUSE_HOST,
    username: process.env.CLICKHOUSE_USER || 'default',
    password: process.env.CLICKHOUSE_PASSWORD,
    database: process.env.CLICKHOUSE_DB || 'default',
  });
  return _client;
}

export type NarrativeRow = {
  brand: string;
  query: string;
  ts: string; // ISO datetime
  cited: 0 | 1;
  source_owned: 0 | 1;
  run_id: string;
};

export type SeriesRow = { run_id: string; owned_ratio: number; ts: string };

// Rows written during this server's lifetime while ClickHouse is unreachable.
// It is per-instance and disappears on redeploy, which is the point: it lets a
// visitor watch their own run land on the chart without pretending the app has
// a database behind it.
const memoryRows: NarrativeRow[] = [];

export async function insertRows(rows: NarrativeRow[]): Promise<void> {
  if (serviceModes.clickhouse === 'recorded') {
    memoryRows.push(...rows);
    return;
  }
  try {
    const client = getClient();
    await client.insert({ table: 'narrative_control', values: rows, format: 'JSONEachRow' });
  } catch (err) {
    // A host that no longer resolves used to bubble up here and turn the whole
    // route into a 500. The run is still worth showing.
    console.warn('[ch] insert failed, keeping the run in memory:', (err as Error).message);
    memoryRows.push(...rows);
  }
}

function groupByRun(rows: NarrativeRow[], brand: string): SeriesRow[] {
  const byRun = new Map<string, { owned: number; count: number; ts: string }>();
  for (const r of rows) {
    if (r.brand !== brand) continue;
    const acc = byRun.get(r.run_id) ?? { owned: 0, count: 0, ts: r.ts };
    acc.owned += r.source_owned;
    acc.count += 1;
    if (r.ts > acc.ts) acc.ts = r.ts;
    byRun.set(r.run_id, acc);
  }
  return [...byRun.entries()]
    .map(([run_id, a]) => ({ run_id, owned_ratio: a.count ? a.owned / a.count : 0, ts: a.ts }))
    .sort((a, b) => (a.ts < b.ts ? -1 : 1));
}

// Returns what was served AND where it came from. Reporting the source from
// the presence of CLICKHOUSE_HOST was wrong in the exact case that broke
// production: the variable was set and the instance was gone, so the app served
// a recording while calling it live.
export async function getNarrativeControl(
  brand: string,
): Promise<{ series: SeriesRow[]; source: 'live' | 'recorded' }> {
  if (serviceModes.clickhouse === 'recorded') return { series: recordedSeries(brand), source: 'recorded' };
  try {
    const client = getClient();
    const result = await client.query({
      query: `
        SELECT
          run_id,
          sum(source_owned) / count() AS owned_ratio,
          max(ts) AS ts
        FROM narrative_control
        WHERE brand = {brand:String}
        GROUP BY run_id
        ORDER BY ts ASC
      `,
      query_params: { brand },
      format: 'JSONEachRow',
    });
    const rows = (await result.json()) as SeriesRow[];
    if (rows.length > 0) return { series: rows, source: 'live' };
    return { series: recordedSeries(brand), source: 'recorded' };
  } catch (err) {
    console.warn('[ch] query failed, serving the recorded series:', (err as Error).message);
    return { series: recordedSeries(brand), source: 'recorded' };
  }
}

function recordedSeries(brand: string): SeriesRow[] {
  const rows = brand === 'Resend' ? [...baselineRows(), ...memoryRows] : memoryRows;
  return groupByRun(rows, brand);
}

export async function ensureTable(): Promise<void> {
  if (serviceModes.clickhouse === 'recorded') return;
  try {
    const client = getClient();
    await client.command({
      query: `
        CREATE TABLE IF NOT EXISTS narrative_control (
          brand String,
          query String,
          ts DateTime,
          cited UInt8,
          source_owned UInt8,
          run_id String
        ) ENGINE = MergeTree ORDER BY (brand, ts)
      `,
    });
  } catch (err) {
    console.warn('[ch] ensureTable failed, running without a database:', (err as Error).message);
  }
}
