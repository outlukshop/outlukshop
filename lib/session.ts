import 'server-only';
import { cookies } from 'next/headers';
import { jwtVerify, SignJWT } from 'jose';

export const SESSION_COOKIE = 'outluk_owner_session';
const SESSION_SECONDS = 60 * 60 * 24 * 7;

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('AUTH_SECRET must be set to a unique secret of at least 32 characters.');
  return new TextEncoder().encode(secret);
}

export type OwnerSession = { id: 'owner'; email: string; name: string; shopName: string };

export async function createSession(user: OwnerSession) {
  const token = await new SignJWT({ email: user.email, name: user.name, shopName: user.shopName })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(secretKey());
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS
  });
}

export async function readSession(): Promise<OwnerSession | null> {
  try {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] });
    if (payload.sub !== 'owner' || typeof payload.email !== 'string' || typeof payload.name !== 'string') return null;
    return { id: 'owner', email: payload.email, name: payload.name, shopName: typeof payload.shopName === 'string' ? payload.shopName : 'OUTLUK' };
  } catch {
    return null;
  }
}

export async function clearSession() {
  (await cookies()).set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0
  });
}
