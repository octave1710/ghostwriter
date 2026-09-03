import { Dashboard } from '@/components/Dashboard';
import { modeReport } from '@/lib/mode';

const DEFAULT_BRAND = 'Resend';
const DEFAULT_QUERIES = [
  'best transactional email API for developers',
  'send emails from a Next.js app',
  'Resend vs SendGrid comparison',
  'transactional email API with React templates',
  'email API with the best developer experience',
];
const DEFAULT_COMPETITORS = ['SendGrid', 'Postmark'];

// The chart still hydrates client-side from /api/narrative-control, but the
// mode is read on the server so the header states what is actually wired before
// the first byte reaches the browser. The old page claimed "live" and only
// revealed the expired keys when someone clicked the button.
export const dynamic = 'force-dynamic';

export default function Home() {
  return (
    <Dashboard
      defaultBrand={DEFAULT_BRAND}
      defaultQueries={DEFAULT_QUERIES}
      defaultCompetitors={DEFAULT_COMPETITORS}
      initialSeries={[]}
      mode={modeReport()}
    />
  );
}
