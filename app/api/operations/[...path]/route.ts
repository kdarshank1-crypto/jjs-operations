import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { roles } from "@/lib/model";
import { allowRequest, createSession, getDB, getSession, localDemo, putDB, revokeSession } from "@/lib/demo-store";
import { runAction } from "@/lib/actions";
import { generate, OperationError, scopedPhoto, scopedView, scopedVoiceNote, syncDocumentReminders, tick } from "@/lib/rules";
import { demoAccounts } from "@/lib/seed";

export const runtime = "nodejs";
const cookie = "jjs_demo_session";
const headers = { "Cache-Control": "private, no-store" };
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });
const fail = (error: unknown) => error instanceof OperationError ? json({ error: error.message }, error.status) : json({ error: "The operation could not be completed." }, 500);
const sessionCookie = { httpOnly: true, sameSite: "strict" as const, path: "/", maxAge: 8 * 60 * 60 };
type Context = { params: Promise<{ path: string[] }> };

function voiceResponse(data: string, mime: string, range: string | null) {
  const file = Buffer.from(data, "base64");
  const mediaHeaders = { ...headers, "Content-Type": mime, "Accept-Ranges": "bytes" };
  if (!range) return new NextResponse(file, { headers: { ...mediaHeaders, "Content-Length": String(file.length) } });
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (match && (match[1] || match[2])) {
    const start = match[1] ? Number(match[1]) : Math.max(0, file.length - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), file.length - 1) : file.length - 1;
    if (start < file.length && start <= end) {
      return new NextResponse(file.subarray(start, end + 1), { status: 206, headers: { ...mediaHeaders,
        "Content-Range": `bytes ${start}-${end}/${file.length}`, "Content-Length": String(end - start + 1) } });
    }
  }
  return new NextResponse(null, { status: 416, headers: { ...mediaHeaders, "Content-Range": "bytes */" + file.length } });
}

export async function GET(req: NextRequest, ctx: Context) {
  if (!localDemo(req.nextUrl.hostname)) return json({ error: "Local demo access is disabled." }, 404);
  const [endpoint, record, ...rest] = (await ctx.params).path;
  if (rest.length) return json({ error: "Endpoint unavailable." }, 404);
  const session = getSession(req.cookies.get(cookie)?.value);
  if (!session) return json({ error: "Sign in to continue." }, 401);
  try {
    const db = getDB();
    if (endpoint === "state" && !record) return json(scopedView(db, session));
    if (endpoint === "voice" && record) {
      const note = scopedVoiceNote(db, session, record);
      return voiceResponse(note.data, note.mime, req.headers.get("range"));
    }
    if (endpoint === "photo" && record) {
      const photo = scopedPhoto(db, session, record);
      if (photo.data) return new NextResponse(Buffer.from(photo.data.split(",")[1], "base64"), { headers: { ...headers, "Content-Type": "image/jpeg" } });
      const file = photo.sample === "before" ? "lobby.webp" : "atrium.webp";
      return new NextResponse(readFileSync(join(process.cwd(), "public", "brand", file)), { headers: { ...headers, "Content-Type": "image/webp" } });
    }
    return json({ error: "Endpoint unavailable." }, 404);
  } catch (error) { return fail(error); }
}

async function readBody(req: NextRequest) {
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new OperationError("Use a JSON request.", 415);
  const limit = 5_500_000;
  if (Number(req.headers.get("content-length")) > limit) throw new OperationError("Evidence exceeds the upload limit.", 413);
  const reader = req.body?.getReader();
  const buffer: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new OperationError("Evidence exceeds the upload limit.", 413);
    }
    buffer.push(value);
  }
  try { return JSON.parse(Buffer.concat(buffer).toString("utf8")) as unknown; }
  catch { throw new OperationError("Check the form fields and try again."); }
}

export async function POST(req: NextRequest, ctx: Context) {
  if (!localDemo(req.nextUrl.hostname)) return json({ error: "Local demo access is disabled." }, 404);
  const host = req.headers.get("host");
  if (!host || req.headers.get("origin") !== req.nextUrl.protocol + "//" + host) return json({ error: "This request was blocked." }, 403);
  const [endpoint, record, ...rest] = (await ctx.params).path;
  if (record || rest.length) return json({ error: "Endpoint unavailable." }, 404);
  try {
    const token = req.cookies.get(cookie)?.value;
    if (endpoint === "session") {
      if (!allowRequest("login", 40)) return json({ error: "Try again in a minute." }, 429);
      const value = z.object({ role: z.enum(roles).optional(), accountId: z.string().max(100).optional(), email: z.email().max(160).optional(), password: z.string().max(128).optional(), logout: z.boolean().optional() }).safeParse(await readBody(req));
      if (!value.success) return json({ error: "Check your sign-in details." }, 400);
      if (value.data.logout) {
        revokeSession(token);
        const response = json({ ok: true });
        response.cookies.set(cookie, "", { ...sessionCookie, maxAge: 0 });
        return response;
      }
      let role = value.data.role;
      let accountId = value.data.accountId;
      if (!role && value.data.password === "JJS-demo-2026") {
        const email = value.data.email?.toLowerCase();
        const db = getDB();
        const employee = db.employees.find(e => e.email.toLowerCase() === email);
        const client = db.clients.find(c => c.email.toLowerCase() === email);
        if (email === demoAccounts.admin.email) role = "admin";
        else if (email === demoAccounts.supervisor.email) role = "supervisor";
        else if (employee) { role = "worker"; accountId = employee.id; }
        else if (client) { role = "client"; accountId = client.id; }
      }
      if (!role) return json({ error: "The email or password is incorrect." }, 401);
      const issued = createSession(role, token, accountId);
      if (!issued) return json({ error: "This demo account is inactive." }, 403);
      const response = json(scopedView(getDB(), getSession(issued)!));
      response.cookies.set(cookie, issued, { ...sessionCookie, secure: req.nextUrl.protocol === "https:" });
      return response;
    }
    if (!getSession(token)) return json({ error: "Sign in to continue." }, 401);
    if (!allowRequest(token!, 120)) return json({ error: "Try again in a minute." }, 429);
    const body = await readBody(req);
    const session = getSession(token);
    if (!session) return json({ error: "Sign in to continue." }, 401);
    const next = runAction(getDB(), session, endpoint, body, new Date().toISOString());
    if (endpoint === "reset") { generate(next); tick(next); }
    syncDocumentReminders(next, new Date().toISOString());
    putDB(next);
    return json(scopedView(next, session));
  } catch (error) { return fail(error); }
}
