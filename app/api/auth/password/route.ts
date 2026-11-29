import bcrypt from 'bcryptjs';
import { getSql } from '@/lib/db';
import { isSameOrigin, jsonError } from '@/lib/http';
import { readSession } from '@/lib/session';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError('This password request could not be verified.', 403);
  const user = await readSession();
  if (!user) return jsonError('Please sign in again before changing your password.', 401);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return jsonError('Enter your current and new password.'); }
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (!currentPassword || Buffer.byteLength(currentPassword, 'utf8') > 72) return jsonError('Enter your current password.');
  if (newPassword.length < 12 || Buffer.byteLength(newPassword, 'utf8') > 72) return jsonError('Choose a new password with at least 12 characters and no more than 72 bytes.');
  if (currentPassword === newPassword) return jsonError('Choose a new password that is different from the current one.');

  try {
    const sql = getSql();
    const [owner] = await sql`SELECT password_hash FROM app_users WHERE id = ${user.id} LIMIT 1`;
    if (!owner || !(await bcrypt.compare(currentPassword, owner.password_hash))) return jsonError('Your current password is incorrect.', 401);
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await sql`UPDATE app_users SET password_hash = ${passwordHash} WHERE id = ${user.id}`;
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return jsonError('Could not update your password. Check the Neon connection and try again.', 500);
  }
}
