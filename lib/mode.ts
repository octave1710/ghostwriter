// Which parts of the loop are talking to a real service right now.
//
// The hackathon keys expired, so the deployed app used to answer 500 on its own
// main button while the page still claimed to be live. That is worse than a
// blank page: a visitor reads a working product and gets nothing. Every
// integration now falls back to a recorded run, and the header says so.
//
// Nothing here reads a secret value, only whether one is present.

export type ServiceMode = 'live' | 'recorded';

function present(name: string): boolean {
  const v = process.env[name];
  return typeof v === 'string' && v.trim().length > 0;
}

// The routes have no login, so on a public url any visitor could spend the keys
// and publish articles under the account. A production build therefore replays
// the recording even when keys are set. `npm run dev` and the CLI scripts are
// not production and stay live. GHOSTWRITER_ALLOW_LIVE=1 is for `npm run start`
// on your own machine, and is ignored on Vercel.
function liveAllowed(): boolean {
  if (process.env.NODE_ENV !== 'production') return true;
  return process.env.GHOSTWRITER_ALLOW_LIVE === '1' && !process.env.VERCEL;
}

export const serviceModes = {
  get openai(): ServiceMode {
    return liveAllowed() && present('OPENAI_API_KEY') ? 'live' : 'recorded';
  },
  get nimble(): ServiceMode {
    return liveAllowed() && present('NIMBLE_API_KEY') ? 'live' : 'recorded';
  },
  get senso(): ServiceMode {
    return liveAllowed() && present('SENSO_API_KEY') && present('SENSO_CITED_MD_PUBLISHER_ID') ? 'live' : 'recorded';
  },
  get clickhouse(): ServiceMode {
    return liveAllowed() && present('CLICKHOUSE_HOST') ? 'live' : 'recorded';
  },
  // Not gated: the paywall charges the visitor, never the account.
  get x402(): ServiceMode {
    return present('X402_WALLET_PRIVATE_KEY') && present('X402_RECIPIENT_ADDRESS') ? 'live' : 'recorded';
  },
};

export type ModeReport = {
  overall: ServiceMode;
  services: Record<keyof typeof serviceModes, ServiceMode>;
  recordedOn: string;
};

// The date the recordings were captured, surfaced next to the badge so nobody
// has to guess how old the run is.
export const RECORDED_ON = '2026-09-03';

export function modeReport(): ModeReport {
  const services = {
    openai: serviceModes.openai,
    nimble: serviceModes.nimble,
    senso: serviceModes.senso,
    clickhouse: serviceModes.clickhouse,
    x402: serviceModes.x402,
  };
  const allLive = Object.values(services).every(m => m === 'live');
  return { overall: allLive ? 'live' : 'recorded', services, recordedOn: RECORDED_ON };
}
