import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { roles, type Session } from "./model";

export const privateJson = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export const sameOrigin = (request: Request) => {
  const expected = process.env.JJS_APP_ORIGIN;
  return !!expected && request.headers.get("origin") === expected;
};

export async function supabaseUser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return;
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: values => { for (const { name, value, options } of values) jar.set(name, value, options); },
    },
  });
}
export function supabaseService() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
export async function workspaceAccount(client: NonNullable<Awaited<ReturnType<typeof supabaseUser>>>): Promise<{ profileId: string; session: Session } | undefined> {
  const { data: { user } } = await client.auth.getUser();
  if (!user) return;
  const { data, error } = await client.rpc("current_workspace_account").maybeSingle<{ role: string; owner_id: string; name: string }>();
  if (error || !data?.owner_id || !roles.includes(data.role as Session["role"])) return;
  return { profileId: user.id, session: { id: data.owner_id, name: data.name, role: data.role as Session["role"] } };
}
