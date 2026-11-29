import { clearSession } from '@/lib/session';
import { isSameOrigin } from '@/lib/http';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: 'This request could not be verified.' }, { status: 403 });
  await clearSession();
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
