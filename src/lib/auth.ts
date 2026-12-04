import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { sql, sqlOne } from "./db";
import type { SessionUser } from "./types";

const COOKIE = "garage_session";

function secret() {
  const fromEnv = process.env.AUTH_SECRET?.trim();
  if (fromEnv) return new TextEncoder().encode(fromEnv);
  // Local/demo only – production (DATABASE_URL) must set AUTH_SECRET.
  if (process.env.DATABASE_URL?.trim()) {
    throw new Error("AUTH_SECRET fehlt in der Umgebung.");
  }
  return new TextEncoder().encode("local-demo-only-not-for-production");
}

export async function login(
  email: string,
  password: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await sqlOne<{
    id: string;
    email: string;
    password_hash: string;
    full_name: string;
  }>("select id, email, password_hash, full_name from users where email = $1", [
    email.toLowerCase().trim(),
  ]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return { ok: false, error: "E-Mail oder Passwort ungültig." };
  }
  const membership = await sqlOne<{
    garage_id: string;
    role: string;
    garage_name: string;
  }>(
    `select m.garage_id, m.role, g.name as garage_name
     from garage_memberships m
     join garages g on g.id = m.garage_id
     where m.user_id = $1
     order by m.role = 'admin' desc
     limit 1`,
    [user.id],
  );
  if (!membership) {
    return { ok: false, error: "Kein Garage-Zugang hinterlegt." };
  }
  const token = await new SignJWT({
    userId: user.id,
    email: user.email,
    fullName: user.full_name,
    garageId: membership.garage_id,
    garageName: membership.garage_name,
    role: membership.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("7d")
    .sign(secret());

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return {
      userId: String(payload.userId),
      email: String(payload.email),
      fullName: String(payload.fullName),
      garageId: String(payload.garageId),
      garageName: String(payload.garageName),
      role: String(payload.role),
    };
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function assertGarageAccess(
  garageId: string,
  userId: string,
): Promise<boolean> {
  const row = await sqlOne(
    `select 1 as ok from garage_memberships
     where garage_id = $1 and user_id = $2`,
    [garageId, userId],
  );
  return Boolean(row);
}

export async function requireGarageRow<T extends { garage_id: string }>(
  row: T | null,
  session: SessionUser,
): Promise<T> {
  if (!row || row.garage_id !== session.garageId) {
    throw new Error("Kein Zugriff auf diesen Datensatz.");
  }
  const ok = await assertGarageAccess(session.garageId, session.userId);
  if (!ok) throw new Error("Kein Garage-Zugang.");
  return row;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function listMemberships(userId: string) {
  return sql(
    `select m.garage_id, m.role, g.name
     from garage_memberships m
     join garages g on g.id = m.garage_id
     where m.user_id = $1`,
    [userId],
  );
}
