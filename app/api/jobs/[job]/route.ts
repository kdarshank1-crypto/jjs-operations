import { timingSafeEqual } from "node:crypto";
import { sendNotification } from "web-push";
import { privateJson, supabaseService } from "@/lib/supabase-server";
import { validPushEndpoint } from "@/lib/push-endpoint";

export const runtime = "nodejs";
export const maxDuration = 60;
type Service = NonNullable<ReturnType<typeof supabaseService>>;
type Cleanup = { id: string; storage_path: string; token: string };
type Delivery = { notification_id: string; subscription_id: string; token: string; tries: number; endpoint: string; p256dh: string; auth_key: string };
function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const expected = Buffer.from("Bearer " + secret);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
async function deleteEvidence(db: Service) {
  const { data, error } = await db.rpc("claim_photo_cleanup", { batch_size: 40 });
  if (error) throw error;
  return Promise.all((data as Cleanup[]).map(async item => {
    const guard = await db.rpc("can_delete_claimed_photo", { photo: item.id, token: item.token });
    const outcome = guard.error ? "retry" : guard.data ? await db.storage.from("jjs-evidence").remove([item.storage_path])
      .then(({ error }) => error && String(error.statusCode) !== "404" ? "retry" : "expired") : "held";
    const finish = await db.rpc("finish_photo_cleanup", { photo: item.id, token: item.token, outcome });
    if (finish.error) throw finish.error;
    return outcome;
  }));
}
async function deliver(db: Service) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return { configured: false, sent: 0, pending: 0 };
  const { data, error } = await db.rpc("claim_push_batch", { batch_size: 25 });
  if (error) throw error;
  const outcomes = await Promise.all((data as Delivery[]).map(async item => {
    let result = "sent";
    if (!validPushEndpoint(item.endpoint)) result = "abandoned";
    else try {
      await sendNotification({ endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth_key } },
        JSON.stringify({ title: "JJS Operations", body: "There is an update in your workspace.", tag: item.notification_id }),
        { vapidDetails: { subject, publicKey, privateKey }, TTL: 3600, timeout: 8500 });
    } catch (exception) {
      const code = (exception as { statusCode?: number }).statusCode;
      if (code === 410 || code === 404) {
        const deletion = await db.from("push_subscriptions").delete().eq("id", item.subscription_id);
        if (deletion.error) throw deletion.error;
        return "abandoned";
      }
      result = item.tries >= 5 ? "abandoned" : "pending";
    }
    const write = await db.from("push_deliveries")
      .update({ result, lease_token: null, retry_at: new Date(Date.now() + item.tries * 60000).toISOString() })
      .eq("notification_id", item.notification_id).eq("subscription_id", item.subscription_id).eq("lease_token", item.token);
    if (write.error) throw write.error;
    return result;
  }));
  return { configured: true, sent: outcomes.filter(o => o === "sent").length, pending: outcomes.filter(o => o === "pending").length };
}
export async function GET(request: Request, { params }: { params: Promise<{ job: string }> }) {
  if (!authorized(request)) return privateJson({ error: "Unauthorized." }, 401);
  const db = supabaseService();
  if (!db) return privateJson({ error: "Jobs integration is unconfigured." }, 503);
  try {
    const { job } = await params;
    if (job === "roster") {
      const { data, error } = await db.rpc("run_roster_tick");
      if (error) throw error;
      const reminders = await db.rpc("enqueue_document_expiry_reminders");
      if (reminders.error) throw reminders.error;
      return privateJson({ roster: data, documentReminders: reminders.data, push: await deliver(db) });
    }
    if (job === "retention") {
      const rows = await deleteEvidence(db);
      if (!rows.length) {
        const log = await db.from("storage_cleanup_logs").insert({ outcome: "none" });
        if (log.error) throw log.error;
      }
      return privateJson({ expired: rows.filter(value => value === "expired").length, retrying: rows.filter(value => value === "retry").length, held: rows.filter(value => value === "held").length });
    }
    return privateJson({ error: "Unknown job." }, 404);
  } catch (error) {
    console.error("Scheduled JJS job failed", error instanceof Error ? error.name : (error as { code?: string })?.code);
    return privateJson({ error: "The job could not complete. Re-run it to retry." }, 503);
  }
}
