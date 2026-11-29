import { readSession } from '@/lib/session';

export const runtime = 'nodejs';

export async function GET() {
  const user = await readSession();
  if (!user) return Response.json({ user: null }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  return Response.json({ user: { name: user.name, email: user.email, shopName: user.shopName } }, { headers: { 'Cache-Control': 'no-store' } });
}
