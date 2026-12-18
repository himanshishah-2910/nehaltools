import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { db, T } from '@/lib/server/db';
import { signSession, COOKIE } from '@/lib/server/auth';

export async function POST(req) {
  try {
    const { username, password } = await req.json();
    const s = await db();
    const [u] = await s`select * from ${T(s, 'users')} where lower(username) = lower(${String(username || '').trim()})`;
    if (!u || !u.active || !bcrypt.compareSync(String(password || ''), u.password_hash)) {
      return NextResponse.json({ error: 'Wrong user ID or password' }, { status: 401 });
    }
    const token = await signSession(u);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 7 });
    return res;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Server error: ' + e.message }, { status: 500 });
  }
}
