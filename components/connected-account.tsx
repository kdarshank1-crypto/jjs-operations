"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, LogOut } from "lucide-react";
import { localTime, prettyDate, type Session } from "@/lib/model";
import { Brand, Empty, InstallGuide, PageHeading, Panel } from "./common";
import { Button } from "./ui/button";

type InboxItem = { id: string; title: string; detail: string; created_at: string; read_at: string | null };
async function post(path: string, data: unknown) {
  const response = await fetch("/api/production/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? "The request could not be saved.");
}
function vapidBytes(key: string) {
  const normalized = key.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(key.length / 4) * 4, "=");
  return Uint8Array.from(atob(normalized), character => character.charCodeAt(0));
}
async function inbox(signal?: AbortSignal): Promise<InboxItem[]> {
  const response = await fetch("/api/production/notifications", { cache: "no-store", signal });
  if (!response.ok) throw new Error("Notifications are unavailable.");
  return (await response.json()).notifications;
}

export function ConnectedAccount({ session, onLogout }: { session: Session; onLogout: () => Promise<void> }) {
  const [items, setItems] = useState<InboxItem[]>();
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  useEffect(() => {
    const controller = new AbortController();
    void inbox(controller.signal).then(setItems).catch(exception => { if (exception.name !== "AbortError") setError(exception.message); });
    if ("serviceWorker" in navigator && "PushManager" in window) {
      navigator.serviceWorker.getRegistration().then(registration => registration?.pushManager.getSubscription())
        .then(subscription => setEnabled(!!subscription)).catch(() => {});
    }
    return () => controller.abort();
  }, []);
  async function work(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); } catch (exception) { setError((exception as Error).message); }
    finally { setBusy(false); }
  }
  async function disable() {
    const registration = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    const subscription = await registration?.pushManager?.getSubscription();
    if (subscription) {
      await post("push", { endpoint: subscription.endpoint, unsubscribe: true });
      await subscription.unsubscribe();
    }
    setEnabled(false);
  }
  async function enable() {
    if (!key || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) throw new Error("Use an HTTPS browser with push support. On iPhone, open the installed Home Screen app.");
    if (await Notification.requestPermission() !== "granted") throw new Error("Allow notifications in your browser settings and try again.");
    const registration = await navigator.serviceWorker.register("/sw.js");
    const push = await (registration.active ? Promise.resolve(registration) : navigator.serviceWorker.ready);
    const subscription = await push.pushManager.getSubscription() ?? await push.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidBytes(key) });
    try { await post("push", subscription.toJSON()); setEnabled(true); }
    catch (error) { await subscription.unsubscribe(); throw error; }
  }
  return <div className="connected-account">
    <header className="topbar"><Brand/><Button variant="outline" disabled={busy} onClick={() => work(async () => { if (enabled) await disable(); await onLogout(); })}><LogOut size={17}/> Sign out</Button></header>
    <main className="workspace-content">
      <PageHeading title="Connected account" description={session.name + " · " + session.role}/>
      {error && <p className="error alert" role="alert">{error}</p>}
      <Panel title="Integration preview" description="This workspace verifies Supabase sign-in and notification delivery. The operational portals run in the local demo."/>
      <Panel title="Notifications" action={<Button size="sm" variant="outline" disabled={busy || !items?.some(item => !item.read_at)} onClick={() => work(async () => { await post("notifications", {}); setItems(await inbox()); })}>Mark all as read</Button>}>
        <div className="panel-body">{items?.length ? items.map(item => <div className="record-row" key={item.id}><span className="record-icon"><Bell size={18}/></span><div className="record-main"><strong>{item.title}</strong><small>{item.detail}</small><small>{prettyDate(item.created_at)} · {localTime(item.created_at)} MYT</small></div></div>) : <Empty title={items ? "No notifications yet" : "Loading notifications…"}/>}</div>
      </Panel>
      <Panel title="Device notifications"><div className="panel-body stack"><InstallGuide/>{key ? <Button className="self-start" variant="outline" disabled={busy} onClick={() => work(enabled ? disable : enable)}>{enabled ? <BellOff size={17}/> : <Bell size={17}/>} {enabled ? "Disable device push" : "Enable device push"}</Button> : <p className="muted">VAPID configuration is required to enable push.</p>}</div></Panel>
    </main>
  </div>;
}
