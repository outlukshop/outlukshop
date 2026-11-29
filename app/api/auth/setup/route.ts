import bcrypt from 'bcryptjs';
import { timingSafeEqual } from 'node:crypto';
import { getSql } from '@/lib/db';
import { isSameOrigin, jsonError } from '@/lib/http';
import { createSession } from '@/lib/session';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError('This setup request could not be verified.', 403);
  const setupToken = process.env.SETUP_TOKEN;
  const authSecret = process.env.AUTH_SECRET;
  if (!setupToken || setupToken.length < 24 || !authSecret || authSecret.length < 32) {
    return jsonError('The owner setup is not configured yet. Add SETUP_TOKEN and AUTH_SECRET to the environment.', 503);
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return jsonError('Enter the setup details and try again.'); }
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  const shopName = typeof body.shopName === 'string' ? body.shopName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const suppliedToken = typeof body.setupToken === 'string' ? Buffer.from(body.setupToken) : Buffer.alloc(0);
  const expectedToken = Buffer.from(setupToken);
  const tokenMatches = suppliedToken.length === expectedToken.length && timingSafeEqual(suppliedToken, expectedToken);

  if (!tokenMatches) return jsonError('That one-time setup key does not match. Check the SETUP_TOKEN value in your environment.', 403);
  if (!displayName || displayName.length > 80 || !shopName || shopName.length > 80) return jsonError('Enter a name and shop name (up to 80 characters).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return jsonError('Enter a valid email address.');
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) return jsonError('Choose a password with at least 12 characters and no more than 72 bytes.');

  try {
    const sql = getSql();
    const [existing] = await sql`SELECT id FROM app_users WHERE id = 'owner' LIMIT 1`;
    if (existing) return jsonError('The owner account has already been created. Sign in instead.', 409);
    const passwordHash = await bcrypt.hash(password, 12);
    const [owner] = await sql`
      INSERT INTO app_users (id, email, display_name, shop_name, password_hash)
      VALUES ('owner', ${email}, ${displayName}, ${shopName}, ${passwordHash})
      ON CONFLICT (id) DO NOTHING
      RETURNING id, email, display_name, shop_name
    `;
    if (!owner) return jsonError('The owner account has already been created. Sign in instead.', 409);
    await createSession({ id: 'owner', email: owner.email, name: owner.display_name, shopName: owner.shop_name });
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
    if (code === '23505') return jsonError('That email is already in use. Refresh and sign in.', 409);
    return jsonError('Could not create the owner account. Check the Neon connection and schema, then retry.', 500);
  }
}
