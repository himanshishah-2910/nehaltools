import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { db, T } from './db';
import { canUse } from '../modules';

export const COOKIE = 'nt_session';
const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET || 'dev-secret-change-me');

export async function signSession(user) {
  return new SignJWT({ uid: user.id, u: user.username })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secret());
}

export async function verifyToken(token) {
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload;
  } catch {
    return null;
  }
}

// Loads the current user fresh from DB (so role/module changes apply immediately)
export async function currentUser() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const p = await verifyToken(token);
  if (!p) return null;
  const s = await db();
  const [u] = await s`select id, username, name, role, modules, is_admin, active from ${T(s, 'users')} where id = ${p.uid}`;
  if (!u || !u.active) return null;
  let modules = u.modules || [];
  if (u.role && !u.is_admin) {
    const [r] = await s`select modules from ${T(s, 'roles')} where name = ${u.role}`;
    if (r) modules = Array.from(new Set([...(r.modules || []), ...modules]));
  }
  return { id: u.id, username: u.username, name: u.name || u.username, role: u.role, isAdmin: u.is_admin, modules };
}

export class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

export async function requireUser(moduleKey) {
  const u = await currentUser();
  if (!u) throw new HttpError(401, 'Please log in');
  if (moduleKey && !canUse(u, moduleKey)) throw new HttpError(403, 'You do not have access to this module');
  return u;
}

export async function requireAdmin() {
  const u = await requireUser();
  if (!u.isAdmin) throw new HttpError(403, 'Admin only');
  return u;
}

// Wraps a route handler with JSON error handling
export function handler(fn) {
  return async (req, ctx) => {
    try {
      const res = await fn(req, ctx);
      return res instanceof Response ? res : NextResponse.json(res ?? { ok: true });
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      return NextResponse.json({ error: e.message || 'Server error' }, { status });
    }
  };
}
