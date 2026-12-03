import { z } from "zod";
import { privateJson, sameOrigin, supabaseUser, workspaceAccount } from "@/lib/supabase-server";

export async function GET() {
  const client = await supabaseUser();
  if (!client) return privateJson({ error: "Supabase authentication is unconfigured." }, 503);
  const account = await workspaceAccount(client);
  return account ? privateJson({ session: account.session }) : privateJson({ error: "Sign in to continue." }, 401);
}
export async function POST(request: Request) {
  const client = await supabaseUser();
  if (!client || !process.env.JJS_APP_ORIGIN) return privateJson({ error: "Supabase authentication is unconfigured." }, 503);
  if (!sameOrigin(request)) return privateJson({ error: "This request was blocked." }, 403);
  const schema = z.union([z.strictObject({ logout: z.literal(true) }), z.strictObject({ email: z.email().max(160), password: z.string().min(1).max(128) })]);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return privateJson({ error: "Check your sign-in details." }, 400);
  if ("logout" in input.data) {
    const { error } = await client.auth.signOut({ scope: "local" });
    return error ? privateJson({ error: "Sign-out failed. Try again." }, 503) : privateJson({ ok: true });
  }
  const { error } = await client.auth.signInWithPassword(input.data);
  if (error) return privateJson({ error: "The email or password is incorrect." }, 401);
  const account = await workspaceAccount(client);
  if (!account) {
    await client.auth.signOut({ scope: "local" });
    return privateJson({ error: "Your workspace account requires administrator activation." }, 403);
  }
  return privateJson({ session: account.session });
}
