import { NextRequest, NextResponse } from 'next/server';
import { runAgent, type RunInput } from '@/lib/agent/loop';
import { isShortList, isShortText, LIMITS_HINT } from '@/lib/limits';

export async function POST(req: NextRequest) {
  const body = (await req.json()) as Partial<RunInput>;

  if (!body.brand || !body.queries?.length) {
    return NextResponse.json(
      { error: 'brand and queries are required' },
      { status: 400 },
    );
  }

  if (!isShortText(body.brand) || !isShortList(body.queries) || !isShortList(body.competitors ?? [])) {
    return NextResponse.json({ error: `brand, queries and competitors must be text, ${LIMITS_HINT}` }, { status: 400 });
  }

  const input: RunInput = {
    brand: body.brand,
    queries: body.queries,
    competitors: body.competitors ?? [],
  };

  try {
    const result = await runAgent(input);
    return NextResponse.json(result);
  } catch (err) {
    console.error('[deploy-agent] run failed:', err);
    return NextResponse.json({ error: 'The run failed, see the server log.' }, { status: 500 });
  }
}
