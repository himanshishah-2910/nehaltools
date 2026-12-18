import bcrypt from 'bcryptjs';
import { handler, requireAdmin, requireUser, HttpError } from '@/lib/server/auth';
import { db, T } from '@/lib/server/db';

export const GET = handler(async () => {
  await requireAdmin();
  const s = await db();
  const users = await s`select id, username, name, role, modules, is_admin, active, created_at from ${T(s, 'users')} order by id`;
  const roles = await s`select * from ${T(s, 'roles')} order by name`;
  return { users, roles };
});

// create or update user. body: {id?, username, name, password?, role, modules, is_admin, active}
export const POST = handler(async (req) => {
  const s = await db();
  const b = await req.json();
  if (b.action === 'change-password') {
    const me = await requireUser();
    if (!b.password || b.password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
    await s`update ${T(s, 'users')} set password_hash = ${bcrypt.hashSync(b.password, 10)} where id = ${me.id}`;
    return { ok: true };
  }
  const admin = await requireAdmin();
  if (b.action === 'role') {
    if (!b.name) throw new HttpError(400, 'Role name required');
    await s`insert into ${T(s, 'roles')} (name, modules) values (${b.name}, ${s.json(b.modules || [])})
      on conflict (name) do update set modules = excluded.modules`;
    return { ok: true };
  }
  if (b.action === 'delete-role') { await s`delete from ${T(s, 'roles')} where id = ${b.id}`; return { ok: true }; }
  if (b.action === 'delete') {
    if (Number(b.id) === admin.id) throw new HttpError(400, 'You cannot delete yourself');
    await s`delete from ${T(s, 'users')} where id = ${b.id}`;
    return { ok: true };
  }
  const username = String(b.username || '').trim();
  if (!username) throw new HttpError(400, 'User ID required');
  if (b.id) {
    await s`update ${T(s, 'users')} set username = ${username}, name = ${b.name || ''}, role = ${b.role || null},
      modules = ${s.json(b.modules || [])}, is_admin = ${!!b.is_admin}, active = ${b.active !== false} where id = ${b.id}`;
    if (b.password) await s`update ${T(s, 'users')} set password_hash = ${bcrypt.hashSync(b.password, 10)} where id = ${b.id}`;
  } else {
    if (!b.password) throw new HttpError(400, 'Password required for new user');
    await s`insert into ${T(s, 'users')} (username, name, password_hash, role, modules, is_admin, active)
      values (${username}, ${b.name || ''}, ${bcrypt.hashSync(b.password, 10)}, ${b.role || null}, ${s.json(b.modules || [])}, ${!!b.is_admin}, true)`;
  }
  return { ok: true };
});
