import { jwtVerify } from 'jose';
import { NextRequest, NextResponse } from 'next/server';

const cookieName = 'outluk_owner_session';

export async function proxy(request: NextRequest) {
  const token = request.cookies.get(cookieName)?.value;
  const secret = process.env.AUTH_SECRET;
  if (!token || !secret || secret.length < 32) return NextResponse.redirect(new URL('/', request.url));
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ['HS256'] });
    if (payload.sub !== 'owner' || typeof payload.email !== 'string') throw new Error('Invalid owner session');
    return NextResponse.next();
  } catch {
    const response = NextResponse.redirect(new URL('/', request.url));
    response.cookies.delete(cookieName);
    return response;
  }
}

export const config = { matcher: ['/workspace.html'] };
