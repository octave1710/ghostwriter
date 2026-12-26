import { NextRequest, NextResponse } from 'next/server';
import { getOpenAI, hasOpenAI, MODELS } from '@/lib/integrations/openai';
import { RECORDED_SUGGESTIONS } from '@/lib/fixtures/llm';
import { isShortList, isShortText, LIMITS_HINT } from '@/lib/limits';

// Generates 5 strategic high-value queries the brand should target,
// distinct from the ones the user already supplied.

export async function POST(req: NextRequest) {
  const { brand, existingQueries, competitors } = (await req.json()) as {
    brand: string;
    existingQueries: string[];
    competitors: string[];
  };

  if (!brand) return NextResponse.json({ error: 'brand required' }, { status: 400 });
  if (!isShortText(brand) || !isShortList(existingQueries ?? []) || !isShortList(competitors ?? [])) {
    return NextResponse.json({ error: `brand, existingQueries and competitors must be text, ${LIMITS_HINT}` }, { status: 400 });
  }

  // No key, or a key the account no longer honours: replay the five queries
  // gpt-4o produced for Resend on the recorded run. Any other brand is refused
  // rather than answered with Resend's list.
  const replay = () =>
    brand === 'Resend'
      ? NextResponse.json({ brand, suggestions: RECORDED_SUGGESTIONS, mode: 'recorded' })
      : NextResponse.json({
          brand,
          suggestions: [],
          mode: 'recorded',
          note: `The recorded run only covers Resend. Set a working OPENAI_API_KEY to generate queries for ${brand}.`,
        });

  if (!hasOpenAI()) return replay();

  try {
    const completion = await getOpenAI().chat.completions.create({
      model: MODELS.gapReasoning,
      messages: [
        {
          role: 'system',
          content: 'You are a GEO/AEO strategist. Given a brand and its competitors, propose 5 high-value search queries the brand should rank for in AI engines. Prioritize: (1) comparison queries (vs <competitor>), (2) buyer-intent queries ("how to choose...", "is X worth it"), (3) integration queries ("use X with Y"), (4) industry-defining queries. Avoid duplicating queries the user already monitors. Return ONLY a JSON array of 5 strings, no preamble.',
        },
        {
          role: 'user',
          content: `Brand: ${brand}\nCompetitors: ${competitors.join(', ') || 'none specified'}\n\nAlready monitored (do NOT repeat these):\n${existingQueries.map(q => `- ${q}`).join('\n')}\n\nReturn 5 new strategic queries as a JSON array.`,
        },
      ],
      response_format: { type: 'json_object' },
      max_completion_tokens: 600,
    });

    const raw = completion.choices[0]?.message?.content ?? '{}';
    let suggestions: string[] = [];
    try {
      const parsed = JSON.parse(raw);
      // Accept either { queries: [...] } or { suggestions: [...] } or a top-level array
      if (Array.isArray(parsed)) suggestions = parsed;
      else suggestions = parsed.queries ?? parsed.suggestions ?? Object.values(parsed)[0] ?? [];
    } catch {
      suggestions = [];
    }
    suggestions = suggestions.filter(s => typeof s === 'string' && s.length > 5).slice(0, 5);

    // Brief rationale per query (one-liner). Best-effort; ignore failures.
    const rationale: Record<string, string> = {};
    try {
      const r = await getOpenAI().chat.completions.create({
        model: MODELS.planner,
        messages: [
          {
            role: 'system',
            content: 'For each query, give a 8-word rationale on WHY this matters for GEO. Return JSON: { "<query>": "<rationale>", ... }',
          },
          {
            role: 'user',
            content: `Brand: ${brand}\n\nQueries:\n${suggestions.map(q => `- ${q}`).join('\n')}`,
          },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: 400,
      });
      const parsed = JSON.parse(r.choices[0]?.message?.content ?? '{}') as Record<string, string>;
      Object.assign(rationale, parsed);
    } catch { /* ignore */ }

    return NextResponse.json({
      brand,
      suggestions: suggestions.map(q => ({ query: q, rationale: rationale[q] ?? '' })),
    });
  } catch (err) {
    // A 401 from a revoked key used to become a 500 here, and the panel showed
    // an error where the recorded queries would have done.
    console.warn('[suggest-queries] falling back to the recording:', (err as Error).message);
    return replay();
  }
}
