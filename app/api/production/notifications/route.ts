import { privateJson, sameOrigin, supabaseUser, workspaceAccount } from "@/lib/supabase-server";

export async function GET() {
  const db = await supabaseUser();
  if (!db) return privateJson({ error: "Supabase is unconfigured." }, 503);
  if (!await workspaceAccount(db)) return privateJson({ error: "Sign in to continue." }, 401);
  const { data, error } = await db.from("notifications").select("id,title,detail,created_at,read_at").order("created_at", { ascending: false }).limit(100);
  return error ? privateJson({ error: "Notifications are unavailable." }, 503) : privateJson({ notifications: data });
}
export async function POST(request: Request) {
  if (!sameOrigin(request)) return privateJson({ error: "This request was blocked." }, 403);
  const db = await supabaseUser();
  if (!db) return privateJson({ error: "Supabase is unconfigured." }, 503);
  const account = await workspaceAccount(db);
  if (!account) return privateJson({ error: "Sign in to continue." }, 401);
  const { error } = await db.from("notifications").update({ read_at: new Date().toISOString() }).eq("profile_id", account.profileId).is("read_at", null);
  return error ? privateJson({ error: "Notifications could not be updated." }, 503) : privateJson({ ok: true });
}
