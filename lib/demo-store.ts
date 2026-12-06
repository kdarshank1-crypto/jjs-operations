import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import type { DB, Role, Session } from "./model";
import { addCoverageFixtures, seed, demoAccounts } from "./seed";
import { generate, purgeVoiceNotes, syncDocumentReminders, tick } from "./rules";

const folder = join(process.cwd(), ".jjs-demo", process.env.JJS_DEMO_TEST === "true" ? "test" : "");
const dbFile = join(folder, "operations.json");
const sessionFile = join(folder, "sessions.json");
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export function localDemo(hostname: string) {
  return process.env.NODE_ENV === "development" && process.env.JJS_DEMO_MODE !== "false" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}
function read<T>(file: string, fallback: () => T): T {
  try { return JSON.parse(readFileSync(file, "utf8")) as T; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback();
    throw error;
  }
}
function save(file: string, data: unknown) {
  mkdirSync(folder, { recursive: true });
  const tmp = file + "." + randomBytes(8).toString("hex");
  writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
  renameSync(tmp, file);
}
export function getDB() {
  const db = read<DB>(dbFile, () => {
    const db = seed();
    generate(db);
    tick(db);
    putDB(db);
    return db;
  });
  const fixturesAdded = addCoverageFixtures(db);
  const remindersChanged = syncDocumentReminders(db, new Date().toISOString());
  const removedAudio = purgeVoiceNotes(db, new Date().toISOString());
  if (fixturesAdded || remindersChanged || removedAudio) putDB(db);
  return db;
}
export const putDB = (db: DB) => save(dbFile, db);

type StoredSession = { session: Session; expires: number };
const loadSessions = () => read<Record<string, StoredSession>>(sessionFile, () => ({}));
export function createSession(role: Role, previous?: string, selectedId?: string) {
  const base = demoAccounts[role];
  let session: Session = { role, id: base.id, name: base.name };
  if (role === "worker" || role === "client") {
    const rows = role === "worker" ? getDB().employees : getDB().clients;
    const row = rows.find(item => item.id === (selectedId ?? base.id) && item.active);
    if (!row) return;
    session = { role, id: row.id, name: "contact" in row ? row.contact : row.name };
  }
  const token = randomBytes(32).toString("hex");
  const sessions = loadSessions();
  if (previous) delete sessions[digest(previous)];
  for (const [key, stored] of Object.entries(sessions)) if (stored.expires <= Date.now()) delete sessions[key];
  sessions[digest(token)] = { session, expires: Date.now() + 8 * 60 * 60 * 1000 };
  save(sessionFile, sessions);
  return token;
}
export function getSession(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  const stored = loadSessions()[digest(token)];
  if (!stored || stored.expires <= Date.now()) return;
  const { session } = stored;
  if (session.role === "admin" || session.role === "supervisor") return session;
  const rows = session.role === "worker" ? getDB().employees : getDB().clients;
  const item = rows.find(row => row.id === session.id && row.active);
  if (item) return { ...session, name: "contact" in item ? item.contact : item.name };
}
export function revokeSession(token?: string) {
  if (!token) return;
  const sessions = loadSessions();
  delete sessions[digest(token)];
  save(sessionFile, sessions);
}

const buckets = new Map<string, { count: number; expiry: number }>();
export function allowRequest(key: string, limit: number) {
  const now = Date.now();
  for (const [id, entry] of buckets) if (entry.expiry <= now) buckets.delete(id);
  const bucket = buckets.get(key) ?? { count: 0, expiry: now + 60000 };
  bucket.count++;
  buckets.set(key, bucket);
  return bucket.count <= limit;
}
