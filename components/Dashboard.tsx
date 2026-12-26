'use client';

import { useState, useTransition, useEffect } from 'react';
import { NarrativeChart, type SeriesPoint } from './NarrativeChart';
import { TracePanel } from './TracePanel';
import { AIResponsePanel } from './AIResponsePanel';
import { PublishedArticles } from './PublishedArticles';
import { X402Panel } from './X402Panel';
import { MonitoringPanel } from './MonitoringPanel';
import { CompetitiveLeaderboard } from './CompetitiveLeaderboard';
import { OptimizationsPanel } from './OptimizationsPanel';
import { VerificationPanel } from './VerificationPanel';
import { QuerySuggestionsPanel } from './QuerySuggestionsPanel';
import type { RunResult } from '@/lib/agent/loop';
import type { PublishResult } from '@/lib/integrations/senso';
import type { ModeReport } from '@/lib/mode';

const DD_SITE = process.env.NEXT_PUBLIC_DD_SITE ?? 'datadoghq.com';
const DD_ML_APP = process.env.NEXT_PUBLIC_DD_LLMOBS_ML_APP ?? 'makoai';

type Props = {
  defaultBrand: string;
  defaultQueries: string[];
  defaultCompetitors: string[];
  initialSeries: SeriesPoint[];
  mode: ModeReport;
};

type Phase = 'idle' | 'monitoring' | 'detecting' | 'publishing' | 'measuring' | 'done' | 'error';

const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Ready',
  monitoring: 'Monitoring web + AI engines via Nimble…',
  detecting: 'Detecting citation gaps with gpt-4o…',
  publishing: 'Publishing grounded citeables to cited.md…',
  measuring: 'Recording narrative-control metrics in ClickHouse…',
  done: 'Run complete',
  error: 'Run failed',
};

const PHASE_ORDER: Phase[] = ['monitoring', 'detecting', 'publishing', 'measuring'];

export function Dashboard({ defaultBrand, defaultQueries, defaultCompetitors, initialSeries, mode }: Props) {
  const [brand, setBrand] = useState(defaultBrand);
  const [queriesText, setQueriesText] = useState(defaultQueries.join('\n'));
  const [competitorsText, setCompetitorsText] = useState(defaultCompetitors.join(', '));
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<RunResult | null>(null);
  const [additional, setAdditional] = useState<PublishResult[]>([]);
  const [series, setSeries] = useState<SeriesPoint[]>(initialSeries);
  const [seriesReplayed, setSeriesReplayed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const competitors = competitorsText.split(',').map(c => c.trim()).filter(Boolean);
  const queriesArr = queriesText.split('\n').map(q => q.trim()).filter(Boolean);

  async function refreshSeries(brandName: string) {
    try {
      const r = await fetch(`/api/narrative-control?brand=${encodeURIComponent(brandName)}`);
      const data = await r.json();
      if (Array.isArray(data.series)) setSeries(data.series);
      // data.mode says what was served, not what is configured.
      setSeriesReplayed(data.mode === 'recorded');
    } catch { /* swallow */ }
  }

  useEffect(() => {
    if (series.length === 0) refreshSeries(defaultBrand);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function deploy() {
    setError(null);
    setResult(null);
    setAdditional([]);
    setPhase('monitoring');

    const t0 = Date.now();
    const advance = (next: Phase, ms: number) =>
      setTimeout(() => {
        if (Date.now() - t0 < 30000) {
          setPhase(p => (p === 'done' || p === 'error') ? p : next);
        }
      }, ms);
    advance('detecting', 1500);
    advance('publishing', 2800);
    advance('measuring', 7500);

    try {
      const res = await fetch('/api/deploy-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand, queries: queriesArr, competitors }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setResult(data as RunResult);
      setPhase('done');
      startTransition(() => refreshSeries(brand));
    } catch (err) {
      setError((err as Error).message);
      setPhase('error');
    }
  }

  function onAdditionalPublished(newArticles: PublishResult[]) {
    setAdditional(prev => [...prev, ...newArticles]);
    startTransition(() => refreshSeries(brand));
  }

  const running = phase !== 'idle' && phase !== 'done' && phase !== 'error';
  const hasRun = phase === 'done' || phase === 'error';

  const isBarFilled = (p: Phase) => {
    if (phase === 'done') return true;
    if (phase === 'idle' || phase === 'error') return false;
    return PHASE_ORDER.indexOf(phase) >= PHASE_ORDER.indexOf(p);
  };

  const allPublished = result ? [...result.published, ...additional] : [];
  const observed = observedFromRun(result, seriesReplayed);

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-50 relative">
      {/* Subtle grid background */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.015)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.015)_1px,transparent_1px)] bg-[size:48px_48px] pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-[480px] bg-gradient-to-b from-emerald-500/[0.04] via-zinc-950/0 to-transparent pointer-events-none" />

      <div className="max-w-6xl mx-auto px-6 py-10 space-y-8 relative">

        {/* ─── Header ─── */}
        <header className="space-y-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-5xl md:text-6xl font-semibold tracking-tight gw-gradient-text">
              GhostWriter
            </h1>
            <ModeBadge mode={mode} observed={observed} />
            <span className="text-[11px] font-mono text-zinc-500">v0.1 · NYC hackathon</span>
          </div>
          <p className="text-zinc-300 text-base md:text-lg max-w-3xl leading-relaxed">
            Autonomous GEO agent. <span className="text-emerald-300">Monitor</span> AI search · <span className="text-emerald-300">detect</span> citation gaps · <span className="text-emerald-300">publish</span> grounded citeables · <span className="text-emerald-300">measure</span> the lift · <span className="text-emerald-300">monetize</span> via agent payments. <span className="text-zinc-500">One trigger, full loop.</span>
          </p>
          {(mode.overall === 'recorded' || observed === 'partly-replayed' || observed === 'replayed' || seriesReplayed) && (
            <ModeExplainer mode={mode} result={result} seriesReplayed={seriesReplayed} />
          )}
        </header>

        {/* ─── Form ─── */}
        <section className="border border-zinc-800 rounded-xl p-5 bg-zinc-900/40 space-y-4 backdrop-blur-sm">
          <div className="flex items-baseline justify-between gap-3 flex-wrap">
            <h2 className="text-xs uppercase tracking-wider text-zinc-300 font-mono font-semibold">Configure run</h2>
            <span className="text-[11px] font-mono text-zinc-400">
              pre-loaded with Resend, edit any field for your own brand
            </span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-4 items-end">
            <div className="space-y-3 w-full">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono">Brand</span>
                  <input
                    value={brand}
                    onChange={e => setBrand(e.target.value)}
                    disabled={running}
                    className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono">Competitors</span>
                  <input
                    value={competitorsText}
                    onChange={e => setCompetitorsText(e.target.value)}
                    disabled={running}
                    placeholder="comma, separated"
                    className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono">Queries (one per line)</span>
                <textarea
                  value={queriesText}
                  onChange={e => setQueriesText(e.target.value)}
                  disabled={running}
                  rows={5}
                  className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20 transition-all resize-none"
                />
              </label>
            </div>
            <button
              onClick={deploy}
              disabled={running}
              className="px-6 py-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold disabled:opacity-50 disabled:cursor-not-allowed shrink-0 transition-all text-sm whitespace-nowrap shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/30 hover:scale-[1.02]"
            >
              {running ? 'Running…' : '▶ Deploy Agent'}
            </button>
          </div>
        </section>

        {/* ─── Run status ─── */}
        {(running || hasRun) && (
          <section className="border border-zinc-800 rounded-xl p-5 bg-zinc-900/40 space-y-3 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <span className={`size-2 rounded-full ${running ? 'bg-emerald-400 animate-pulse' : phase === 'error' ? 'bg-red-500' : 'bg-emerald-400'}`} />
              <span className="font-mono text-sm text-zinc-100">{PHASE_LABEL[phase]}</span>
              {result && phase === 'done' && (
                <span className="text-xs font-mono text-zinc-400 ml-auto">
                  finished in {(result.durationMs / 1000).toFixed(1)}s · {result.trace.length} spans
                </span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {PHASE_ORDER.map((p) => (
                <div key={p} className={`h-1 rounded-full transition-colors ${isBarFilled(p) ? 'bg-emerald-500' : 'bg-zinc-800'}`} />
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-[10px] uppercase tracking-wider font-mono text-zinc-500">
              <span className={isBarFilled('monitoring') ? 'text-emerald-300' : ''}>monitor</span>
              <span className={isBarFilled('detecting') ? 'text-emerald-300' : ''}>detect</span>
              <span className={isBarFilled('publishing') ? 'text-emerald-300' : ''}>publish</span>
              <span className={isBarFilled('measuring') ? 'text-emerald-300' : ''}>measure</span>
            </div>
            {error && <p className="text-sm text-red-400 font-mono pt-2">{error}</p>}
          </section>
        )}

        {/* ─── HERO impact ─── */}
        {result && <HeroImpact result={result} brand={brand} additional={additional.length} />}

        {/* ─── 01 · MONITORING ─── */}
        {result && (
          <>
            <SectionHeader
              n="01"
              total="07"
              kicker="Monitor"
              title="What AI engines were saying"
              description={
                mode.services.nimble === 'live'
                  ? 'Live snapshot of citations across your monitored queries, before the agent acted. Nimble pulls the same SERP that ChatGPT, Perplexity, Gemini, Google AIO and Claude.ai train on.'
                  : `Citations across your monitored queries, before the agent acted, replayed from search results recorded on ${mode.recordedOn}. Every row carries the url and the description the page itself serves, so any cell can be checked by opening the link.`
              }
              tone="blue"
            />
            <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-5">
              <MonitoringPanel brand={brand} competitors={competitors} results={result.monitorResults} />
              <CompetitiveLeaderboard
                brand={brand}
                competitors={competitors}
                results={result.monitorResults}
                publishedCount={result.published.length + additional.length}
              />
            </div>
          </>
        )}

        {/* ─── 02 · ACTION ─── */}
        {result && (
          <SectionHeader
            n="02"
            total="07"
            kicker="Act"
            title="What the agent did about it"
            description={`${result.gaps.length} citation gap${result.gaps.length === 1 ? '' : 's'} detected → ${result.published.length} grounded citeable${result.published.length === 1 ? '' : 's'} auto-published to cited.md. Each one is a real URL AI engines can crawl.`}
            tone="emerald"
          />
        )}
        {result && allPublished.length > 0 && <PublishedArticles articles={allPublished} />}
        {result && (
          <div className="border border-zinc-800 rounded-xl p-5 bg-zinc-900/40 backdrop-blur-sm">
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-xs uppercase tracking-wider font-mono text-zinc-300 font-semibold">Narrative control · trend</h3>
              <span className="text-[11px] text-zinc-400 font-mono">brand={brand}</span>
            </div>
            <p className="text-xs text-zinc-400 mb-3 leading-relaxed">
              % of monitored queries source-owned via cited.md, across all runs. Flat at 0% before the agent shipped · vertical spike after.
            </p>
            <div className="h-[260px]">
              <NarrativeChart series={series} />
            </div>
          </div>
        )}

        {/* ─── 03 · EXPAND coverage (NEW) ─── */}
        {result && (
          <>
            <SectionHeader
              n="03"
              total="07"
              kicker="Expand"
              title="Cover queries you weren't even thinking about"
              description="The agent identifies 5 high-value queries you should ALSO rank for, meaning comparison, buyer-intent, integration and industry-defining. Select & publish citeables in one click. Each new citeable is a fresh shot at narrative control."
              tone="violet"
            />
            <QuerySuggestionsPanel
              brand={brand}
              existingQueries={queriesArr}
              competitors={competitors}
              onPublished={onAdditionalPublished}
            />
          </>
        )}

        {/* ─── 04 · AI ENGINE IMPACT ─── */}
        {result && (
          <>
            <SectionHeader
              n="04"
              total="07"
              kicker="Measure"
              title="How AI engines now answer"
              description="Same query, before vs after your citeable hits the web. The proof that GEO actually moves."
              tone="emerald"
            />
            <AIResponsePanel sim={result.aiResponseSimulation} />
          </>
        )}

        {/* ─── 05 · VERIFY ─── */}
        {result && allPublished.length > 0 && (
          <>
            <SectionHeader
              n="05"
              total="07"
              kicker="Verify"
              title="Did the fix actually land?"
              description={
                mode.services.nimble === 'live'
                  ? 'Re-queries the open web (the same source AI engines train on) to confirm your citeable is now in SERPs. Honest read, since most first checks return CRAWL PENDING while the 24 to 48 hour crawl runs.'
                  : 'The first two checks run for real here, because they fetch the article itself and need no key. The two search checks do not run at all without one, so they read as not checked rather than as a crawl that has not caught up.'
              }
              tone="blue"
            />
            <VerificationPanel
              articles={allPublished}
              brand={brand}
              queries={[...result.gaps.map(g => g.query), ...additional.map((_, i) => additional[i]?.title || '')].filter(Boolean)}
            />
          </>
        )}

        {/* ─── 06 · MONETIZE ─── */}
        {result && allPublished.length > 0 && (
          <>
            <SectionHeader
              n="06"
              total="07"
              kicker="Earn"
              title="Monetize the source · YOU earn"
              description={`Each citeable is paywalled via x402. Every read by another AI agent pays $0.01 USDC to YOUR wallet. New revenue stream + credibility signal back to AI engines.`}
              tone="cyan"
            />
            <X402Panel articles={allPublished} />
          </>
        )}

        {/* ─── 07 · NEXT MOVES ─── */}
        {result && (
          <>
            <SectionHeader
              n="07"
              total="07"
              kicker="Compound"
              title="Next moves beyond publishing"
              description="What else compounds AI search visibility, from scheduling to FAQ schema, sentiment tracking and partner integrations."
              tone="zinc"
            />
            <OptimizationsPanel result={result} brand={brand} competitors={competitors} />
          </>
        )}

        {/* ─── Trace (collapsed) ─── */}
        {result && (
          <details className="group">
            <summary className="cursor-pointer text-xs uppercase tracking-wider font-mono text-zinc-400 hover:text-zinc-200 select-none flex items-center gap-2 py-3">
              <span className="text-zinc-600 group-open:rotate-90 transition-transform inline-block">▶</span>
              Datadog LLM Observability trace · {result.trace.length} spans · {(result.durationMs / 1000).toFixed(1)}s
            </summary>
            <div className="mt-3">
              <TracePanel
                steps={result.trace}
                runId={result.runId}
                durationMs={result.durationMs}
                ddSite={DD_SITE}
                mlApp={DD_ML_APP}
              />
            </div>
          </details>
        )}

        {/* ─── Footer ─── */}
        <footer className="text-xs font-mono space-y-1 pt-6 border-t border-zinc-800">
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-zinc-400">
            <span className="text-zinc-500">6 sponsors:</span>
            <span>Nimble</span>·<span>Senso</span>·<span>ClickHouse</span>·<span>Datadog</span>·<span>OpenAI</span>·<span>x402</span>
          </div>
          <div className="text-zinc-500">
            <a href="/api/health" className="hover:text-zinc-300">/api/health</a> ·{' '}
            <a href={`/api/narrative-control?brand=${brand}`} className="hover:text-zinc-300">/api/narrative-control</a> ·{' '}
            <a href={`/api/query-content?id=${result?.published[0]?.contentId ?? 'x'}`} className="hover:text-zinc-300">/api/query-content (x402)</a> ·{' '}
            <a href="https://github.com/octave1710/ghostwriter" target="_blank" rel="noreferrer" className="hover:text-zinc-300">source ↗</a>
          </div>
        </footer>
      </div>
    </main>
  );
}

// The old badge read "live · base-sepolia" no matter what, and it kept reading
// it after the hackathon keys lapsed, on a page whose main button answered 500.
//
// A configured key is not a working one, which is precisely how that happened,
// so before a run the badge only claims the keys are set. Once a run comes
// back, it reports what the run observed.
type Observed = 'unknown' | 'live' | 'partly-replayed' | 'replayed';

function observedFromRun(result: RunResult | null, seriesReplayed: boolean): Observed {
  if (!result) return 'unknown';
  const replayed =
    result.monitorResults.some(m => m.source !== 'live') ||
    result.published.some(p => p.publishStatus === 'recorded') ||
    seriesReplayed;
  const anyLive = result.monitorResults.some(m => m.source === 'live') || result.published.some(p => p.publishStatus === 'success');
  if (!replayed) return 'live';
  return anyLive ? 'partly-replayed' : 'replayed';
}

function ModeBadge({ mode, observed }: { mode: ModeReport; observed: Observed }) {
  const configuredLive = mode.overall === 'live';
  const green = observed === 'live';
  const amber = observed !== 'live';

  const label =
    observed === 'live' ? 'live · base-sepolia'
    : observed === 'partly-replayed' ? 'partly replayed'
    : observed === 'replayed' ? `recorded run · ${mode.recordedOn}`
    : configuredLive ? 'keys configured'
    : `recorded run · ${mode.recordedOn}`;

  const title =
    observed === 'live' ? 'Every service answered for real on the last run.'
    : observed === 'partly-replayed' ? 'Part of the last run came from a recording because a service did not answer.'
    : observed === 'replayed' ? 'The last run came entirely from the recording.'
    : configuredLive ? 'Keys are set. Whether they still work shows after a run.'
    : 'Some services are not called by this build, so their part of the run replays a recording.';

  return (
    <div
      className={`flex items-center gap-2 px-2.5 py-1 rounded-full border ${
        green ? 'border-emerald-500/30 bg-emerald-500/[0.08]' : 'border-amber-500/30 bg-amber-500/[0.08]'
      }`}
      title={title}
    >
      <span className="relative flex size-2">
        {green && <span className="animate-ping absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75" />}
        <span className={`relative inline-flex rounded-full size-2 ${green ? 'bg-emerald-400' : 'bg-amber-400'}`} />
      </span>
      <span className={`text-[11px] font-mono tracking-wide ${amber ? 'text-amber-200' : 'text-emerald-200'}`}>
        {label}
      </span>
    </div>
  );
}

const SERVICE_LABEL: Record<keyof ModeReport['services'], string> = {
  nimble: 'Nimble, the SERP each query is scored against',
  openai: 'OpenAI, the generated bodies and the engine simulation',
  senso: 'Senso, publishing to cited.md',
  clickhouse: 'ClickHouse, the narrative-control history',
  x402: 'x402, the paywall wallet',
};

function ModeExplainer({
  mode,
  result,
  seriesReplayed,
}: {
  mode: ModeReport;
  result: RunResult | null;
  seriesReplayed: boolean;
}) {
  const keys = Object.keys(mode.services) as Array<keyof ModeReport['services']>;
  const unconfigured = keys.filter(k => mode.services[k] === 'recorded');

  // What the last run observed beats what the environment says is configured.
  const observedReplayed: string[] = [];
  if (result?.monitorResults.some(m => m.source !== 'live')) observedReplayed.push('Nimble');
  if (result?.published.some(p => p.publishStatus === 'recorded')) observedReplayed.push('Senso');
  if (seriesReplayed) observedReplayed.push('ClickHouse');

  const everythingReplayed = unconfigured.length === keys.length;

  return (
    <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.04] px-4 py-3 text-sm text-zinc-300 leading-relaxed max-w-3xl">
      {everythingReplayed ? (
        <p>
          The hackathon keys have expired, so this build replays a run recorded on {mode.recordedOn} instead of
          calling the services live. The SERP rows are real search results with the meta description each page
          serves, the two citeables are the articles this agent published during the hackathon and they are still
          readable on cited.md, and the model outputs are real gpt-4o completions produced with the prompts in the
          repository. Nothing on this page is written by hand to look better than the run was.
        </p>
      ) : (
        <p>
          Part of this run did not come from a live service, so that part replays a recording made on{' '}
          {mode.recordedOn} rather than showing an empty panel. A key can be set and still not answer, which is
          exactly what happened to this app, so the badge above reports what the run observed instead of what the
          environment declares.
        </p>
      )}
      <p className="mt-2 font-mono text-[11px] text-zinc-400">
        {observedReplayed.length > 0 && <>replayed on the last run: {observedReplayed.join(', ')}</>}
        {observedReplayed.length > 0 && unconfigured.length > 0 && ' · '}
        {unconfigured.length > 0 && <>not called by this build: {unconfigured.map(k => SERVICE_LABEL[k].split(',')[0]).join(', ')}</>}
        {observedReplayed.length === 0 && unconfigured.length === 0 && 'every service answered on the last run'}
      </p>
    </div>
  );
}

function SectionHeader({
  n,
  total,
  kicker,
  title,
  description,
  tone,
}: {
  n: string;
  total: string;
  kicker: string;
  title: string;
  description: string;
  tone: 'emerald' | 'blue' | 'violet' | 'cyan' | 'zinc';
}) {
  const toneClasses = {
    emerald: { num: 'text-emerald-300', border: 'border-emerald-500/30', kicker: 'text-emerald-300', accent: 'bg-emerald-500' },
    blue: { num: 'text-blue-300', border: 'border-blue-500/30', kicker: 'text-blue-300', accent: 'bg-blue-500' },
    violet: { num: 'text-violet-300', border: 'border-violet-500/30', kicker: 'text-violet-300', accent: 'bg-violet-500' },
    cyan: { num: 'text-cyan-300', border: 'border-cyan-500/30', kicker: 'text-cyan-300', accent: 'bg-cyan-500' },
    zinc: { num: 'text-zinc-300', border: 'border-zinc-700', kicker: 'text-zinc-300', accent: 'bg-zinc-500' },
  }[tone];

  return (
    <div className="pt-6 pb-1">
      <div className="flex items-start gap-5">
        <div className={`flex flex-col items-center shrink-0`}>
          <div className={`text-3xl font-mono font-light tabular-nums ${toneClasses.num} leading-none`}>
            {n}
          </div>
          <div className="text-[9px] font-mono text-zinc-600 tabular-nums mt-1">/ {total}</div>
          <div className={`mt-2 w-px h-8 ${toneClasses.accent} opacity-60`} />
        </div>
        <div className="flex-1 min-w-0 pt-1">
          <div className={`text-[10px] font-mono uppercase tracking-[0.2em] ${toneClasses.kicker} mb-1.5`}>{kicker}</div>
          <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-zinc-50 mb-1">{title}</h2>
          <p className="text-sm text-zinc-300 max-w-3xl leading-relaxed">{description}</p>
        </div>
      </div>
    </div>
  );
}

function HeroImpact({ result, brand, additional }: { result: RunResult; brand: string; additional: number }) {
  const total = result.monitorResults.length;
  const citedBefore = result.monitorResults.filter(m => m.brandCited).length;
  const newCitations = result.gaps.length + additional;
  const projectedAfter = Math.min(total + additional, citedBefore + newCitations);
  const totalAfter = total + additional;

  return (
    <section className="border border-emerald-500/30 rounded-xl p-6 bg-gradient-to-br from-emerald-500/[0.1] via-zinc-900/40 to-zinc-900/40 overflow-hidden relative">
      <div className="absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-emerald-500/[0.06] to-transparent pointer-events-none" />
      <div className="absolute -top-20 -right-20 size-64 rounded-full bg-emerald-500/[0.08] blur-3xl pointer-events-none" />

      <div className="relative grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-6 items-center">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-400 mb-2">{brand} · before</div>
          <div className="flex items-baseline gap-2">
            <span className="text-5xl md:text-6xl font-mono font-light text-zinc-300 tabular-nums">{citedBefore}</span>
            <span className="text-2xl font-mono text-zinc-500">/ {total}</span>
            <span className="text-xs text-zinc-400 ml-2">queries cited</span>
          </div>
          <div className="text-xs font-mono text-red-400 mt-2 flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-red-400" />
            0 source-owned
          </div>
        </div>

        <div className="flex items-center justify-center">
          <div className="text-4xl text-emerald-400 font-mono px-2">→</div>
        </div>

        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-300 mb-2">{brand} · after</div>
          <div className="flex items-baseline gap-2">
            <span className="text-6xl md:text-7xl font-mono font-light text-emerald-300 tabular-nums">{projectedAfter}</span>
            <span className="text-2xl font-mono text-emerald-400/60">/ {totalAfter}</span>
          </div>
          <div className="text-xs font-mono text-emerald-300 mt-2 flex items-center gap-2 flex-wrap">
            <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {newCitations} now source-owned via cited.md
            {additional > 0 && <span className="text-violet-300">· +{additional} expanded coverage</span>}
          </div>
        </div>
      </div>
    </section>
  );
}
