import bcrypt from 'bcryptjs';
import { createHmac } from 'node:crypto';
import { getSql } from '@/lib/db';
import { isSameOrigin, jsonError } from '@/lib/http';
import { createSession } from '@/lib/session';

export const runtime = 'nodejs';

function rateKey(request: Request) {
  const secret = process.env.AUTH_SECRET || 'missing-auth-secret';
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown-client';
  return createHmac('sha256', secret).update(ip).digest('hex');
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError('This sign-in request could not be verified.', 403);
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) return jsonError('Authentication is not configured. Set AUTH_SECRET in the environment.', 503);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return jsonError('Enter your email and password.'); }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (email.length > 200 || Buffer.byteLength(password, 'utf8') > 72 || !email || !password) return jsonError('Email or password is incorrect.', 401);

  try {
    const sql = getSql();
    const key = rateKey(request);
    const [limit] = await sql`SELECT blocked_until > NOW() AS locked FROM login_rate_limits WHERE key_hash = ${key}`;
    if (limit?.locked) return jsonError('Too many sign-in attempts. Wait 15 minutes, then try again.', 429);

    const [owner] = await sql`
      SELECT id, email, display_name, shop_name, password_hash
      FROM app_users WHERE id = 'owner' AND email = ${email} LIMIT 1
    `;
    const passwordMatches = owner ? await bcrypt.compare(password, owner.password_hash) : false;
    if (!passwordMatches) {
      const [attempt] = await sql`
        INSERT INTO login_rate_limits (key_hash, attempts, window_started_at)
        VALUES (${key}, 1, NOW())
        ON CONFLICT (key_hash) DO UPDATE SET
          attempts = CASE WHEN login_rate_limits.window_started_at < NOW() - INTERVAL '15 minutes' THEN 1 ELSE login_rate_limits.attempts + 1 END,
          window_started_at = CASE WHEN login_rate_limits.window_started_at < NOW() - INTERVAL '15 minutes' THEN NOW() ELSE login_rate_limits.window_started_at END,
          blocked_until = CASE WHEN (CASE WHEN login_rate_limits.window_started_at < NOW() - INTERVAL '15 minutes' THEN 1 ELSE login_rate_limits.attempts + 1 END) >= 5 THEN NOW() + INTERVAL '15 minutes' ELSE login_rate_limits.blocked_until END
        RETURNING attempts
      `;
      if (Number(attempt?.attempts) >= 5) return jsonError('Too many sign-in attempts. Wait 15 minutes, then try again.', 429);
      return jsonError('Email or password is incorrect.', 401);
    }

    await sql`DELETE FROM login_rate_limits WHERE key_hash = ${key}`;
    await createSession({ id: 'owner', email: owner.email, name: owner.display_name, shopName: owner.shop_name });
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return jsonError('Could not sign in. Check the Neon connection and try again.', 500);
  }
}
