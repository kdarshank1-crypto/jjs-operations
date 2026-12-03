import { z } from "zod";
import { privateJson, sameOrigin, supabaseService, supabaseUser, workspaceAccount } from "@/lib/supabase-server";
import { validPushEndpoint } from "@/lib/push-endpoint";

const subscribe = z.strictObject({
  endpoint: z.url().max(1800).refine(validPushEndpoint),
  keys: z.strictObject({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}=?$/), auth: z.string().regex(/^[A-Za-z0-9_-]{22}(==)?$/) }),
});
const unsubscribe = z.strictObject({ endpoint: subscribe.shape.endpoint, unsubscribe: z.literal(true) });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return privateJson({ error: "This request was blocked." }, 403);
  const client = await supabaseUser();
  const service = supabaseService();
  if (!client || !service || !process.env.VAPID_PRIVATE_KEY || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return privateJson({ error: "Device push is unconfigured." }, 503);
  const account = await workspaceAccount(client);
  if (!account) return privateJson({ error: "Sign in to enable device push." }, 401);
  const parsed = z.union([subscribe, unsubscribe]).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return privateJson({ error: "This push subscription is unsupported." }, 400);
  const value = parsed.data;
  if ("unsubscribe" in value) {
    const { error } = await service.from("push_subscriptions").delete().eq("endpoint", value.endpoint).eq("profile_id", account.profileId);
    return error ? privateJson({ error: "Device push could not be disabled." }, 503) : privateJson({ ok: true });
  }
  const { error } = await service.rpc("register_push_subscription", {
    owner: account.profileId, destination: value.endpoint, public_key: value.keys.p256dh, auth_value: value.keys.auth,
  });
  if (error) return privateJson({ error: "Remove the previous subscription on this device before registering again." }, error.code === "23505" ? 409 : 503);
  return privateJson({ ok: true });
}
