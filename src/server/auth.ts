import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Admin } from "@/lib/types";
import { getDb } from "./db";
import { DomainError } from "./inventory";

const scrypt = promisify(scryptCallback);
const cookieName = "cards_session";
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}
async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(":");
  const expected = Buffer.from(key, "hex");
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export async function currentAdmin(): Promise<Admin | null> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;
  const db = await getDb();
  const [admin] = await db.query(
    `SELECT a.id,a.email,a.name FROM admins a JOIN sessions s ON s.admin_id=a.id
    WHERE s.token_hash=$1 AND s.expires_at>NOW()`,
    [hash(token)],
  );
  return (admin as unknown as Admin) ?? null;
}
export async function requireAdmin() {
  const admin = await currentAdmin();
  if (!admin) throw new DomainError("Inicia sesión para continuar.", 401);
  return admin;
}
export async function requireAdminPage() {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
export async function hasAdmin() {
  const [row] = await (
    await getDb()
  ).query("SELECT EXISTS(SELECT 1 FROM admins) AS exists");
  return Boolean(row.exists);
}
async function setSession(adminId: string) {
  const token = randomBytes(32).toString("hex");
  const db = await getDb();
  await db.query("DELETE FROM sessions WHERE expires_at<NOW()");
  await db.query(
    "INSERT INTO sessions(token_hash,admin_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '7 days')",
    [hash(token), adminId],
  );
  (await cookies()).set(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
}
export async function login(email: string, password: string) {
  const db = await getDb();
  const identifier = hash(email.toLowerCase());
  await db.query(
    "DELETE FROM login_attempts WHERE created_at < NOW()-INTERVAL '1 day'",
  );
  const [attempts] = await db.query(
    "SELECT COUNT(*)::int AS count FROM login_attempts WHERE identifier=$1 AND created_at>NOW()-INTERVAL '15 minutes'",
    [identifier],
  );
  if (Number(attempts.count) >= 10)
    throw new DomainError(
      "Demasiados intentos. Intenta de nuevo en 15 minutos.",
      429,
    );
  await db.query("INSERT INTO login_attempts(identifier) VALUES($1)", [
    identifier,
  ]);
  const [admin] = await db.query(
    "SELECT id,password_hash FROM admins WHERE email=$1",
    [email.toLowerCase()],
  );
  // Always perform the password derivation, including for unknown accounts.
  const valid = await verifyPassword(
    password,
    (admin?.password_hash as string) ?? `${"0".repeat(32)}:${"0".repeat(128)}`,
  );
  if (!admin || !valid)
    throw new DomainError("Correo o contraseña incorrectos.", 401);
  await db.query("DELETE FROM login_attempts WHERE identifier=$1", [
    identifier,
  ]);
  await setSession(admin.id as string);
}
export async function setupAdmin(
  name: string,
  email: string,
  password: string,
  token: string,
) {
  const setupToken = process.env.SETUP_TOKEN?.trim();
  if (
    process.env.NODE_ENV === "production" &&
    (!setupToken || setupToken.length < 32)
  )
    throw new DomainError(
      "Configura una clave de instalación de al menos 32 caracteres.",
      403,
    );
  const host = (await headers()).get("host") ?? "";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  if (setupToken) {
    if (
      !timingSafeEqual(Buffer.from(hash(token)), Buffer.from(hash(setupToken)))
    )
      throw new DomainError("La clave de instalación no es correcta.", 403);
  } else if (process.env.NODE_ENV === "production" || !local) {
    throw new DomainError(
      "Configura SETUP_TOKEN antes de crear el administrador.",
      403,
    );
  }
  const passwordHash = await hashPassword(password);
  const id = randomUUID();
  await (
    await getDb()
  ).transaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(72190313)");
    const [row] = await tx.query(
      "SELECT EXISTS(SELECT 1 FROM admins) AS exists",
    );
    if (row.exists)
      throw new DomainError("El administrador ya fue creado.", 409);
    await tx.query(
      "INSERT INTO admins(id,email,name,password_hash) VALUES($1,$2,$3,$4)",
      [id, email.toLowerCase(), name, passwordHash],
    );
  });
  await setSession(id);
}
export async function logout() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token)
    await (
      await getDb()
    ).query("DELETE FROM sessions WHERE token_hash=$1", [hash(token)]);
  jar.delete(cookieName);
}
