"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { Bell, Building2, CalendarDays, CircleHelp, ClipboardCheck, ClipboardList, Clock3, FileText, HardHat, House, LayoutDashboard, ListFilter, LogOut, Menu, MessageSquareWarning, Settings2, Shield, UserRound, UsersRound, X, type LucideIcon } from "lucide-react";
import { dateKey, type Role, type Session, type View } from "@/lib/model";
import { Brand, Empty, Field, type ActionFn } from "./common";
import { Dashboard } from "./dashboard";
import { names, Records, RecordDetail, ResourceEditor, Roster, Tasks, type Editor } from "./records";
import { TaskDetail, WorkerTaskDetail } from "./task-detail";
import { readyJobs, WorkerHome, WorkerJobs, WorkerProfile, WorkerSchedule } from "./worker-pages";
import { ComplaintDetail, ComplaintForm, Complaints } from "./complaints";
import { Attendance, Notifications, Profile, Reports, Settings } from "./support";
import { ConnectedAccount } from "./connected-account";
import { Replacements } from "./replacements";
import { Button } from "./ui/button";

const roleLabels = { admin: "Admin portal", supervisor: "Supervisor portal", worker: "Worker portal", client: "Client portal" };
const roleDescriptions = { admin: "Manage employees, sites and schedules", supervisor: "Inspect cleaning and arrange cover", worker: "View duties and submit cleaning evidence", client: "Track cleaning and report issues" };
const roleIcons = { admin: Shield, supervisor: ClipboardCheck, worker: HardHat, client: Building2 };
const roleList = ["admin", "supervisor", "worker", "client"] as const;
type Nav = { id: string; label: string; icon: LucideIcon };
const sections: Record<Role, { label: string; items: Nav[] }[]> = {
  admin: [
    { label: "Workspace", items: [{ id: "home", label: "Overview", icon: LayoutDashboard }, { id: "schedule", label: "Duty roster", icon: CalendarDays }, { id: "tasks", label: "Cleaning tasks", icon: ClipboardList }, { id: "replacements", label: "Replacements", icon: UsersRound }, { id: "complaints", label: "Complaints", icon: MessageSquareWarning }] },
    { label: "Management", items: [{ id: "properties", label: "Properties", icon: Building2 }, { id: "areas", label: "Cleaning areas", icon: ListFilter }, { id: "employees", label: "Master employee list", icon: UsersRound }, { id: "clients", label: "Clients", icon: UsersRound }, { id: "contracts", label: "Contracts", icon: FileText }, { id: "categories", label: "Categories", icon: ListFilter }] },
    { label: "Tools", items: [{ id: "notifications", label: "Notifications", icon: Bell }, { id: "reports", label: "Reports", icon: FileText }, { id: "attendance", label: "Attendance", icon: Clock3 }, { id: "settings", label: "Settings", icon: Settings2 }] },
  ],
  supervisor: [{ label: "Site operations", items: [{ id: "home", label: "Overview", icon: LayoutDashboard }, { id: "tasks", label: "Cleaning tasks", icon: ClipboardList }, { id: "schedule", label: "Duty roster", icon: CalendarDays }, { id: "replacements", label: "Replacements", icon: UsersRound }, { id: "complaints", label: "Complaints", icon: MessageSquareWarning }, { id: "notifications", label: "Notifications", icon: Bell }] }],
  worker: [{ label: "My workspace", items: [{ id: "home", label: "Home", icon: House }, { id: "tasks", label: "Jobs", icon: ClipboardList }, { id: "schedule", label: "Schedule", icon: CalendarDays }, { id: "notifications", label: "Alerts", icon: Bell }, { id: "profile", label: "Me", icon: UserRound }] }],
  client: [{ label: "My workspace", items: [{ id: "home", label: "Overview", icon: LayoutDashboard }, { id: "tasks", label: "Cleaning tasks", icon: ClipboardList }, { id: "complaints", label: "Complaints", icon: MessageSquareWarning }, { id: "notifications", label: "Notifications", icon: Bell }, { id: "profile", label: "Profile", icon: CircleHelp }] }],
};
const records = { properties: "property", employees: "employee", clients: "client", contracts: "contract", areas: "area", categories: "category" } as const;
type Location = { page: string; id?: string; filter?: string; from?: string };
const currentLocation = (): Location => {
  const search = new URLSearchParams(window.location.search);
  return { page: search.get("view") ?? "home", id: search.get("id") ?? undefined, filter: search.get("filter") ?? undefined, from: search.get("from") ?? undefined };
};
type InstallWindow = Window & { jjsInstall?: Event & { prompt: () => Promise<void> } };

function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="dialog" onCancel={e => { e.preventDefault(); close(); }} aria-labelledby="dialog-title">
    <div className="dialog-inner"><div className="spread dialog-title"><h2 id="dialog-title">{title}</h2><Button variant="ghost" size="icon" aria-label="Close dialog" onClick={close}><X size={21}/></Button></div>{children}</div>
  </dialog>;
}
function Login({ demo, hostedDemo, busy, error, signIn }: { demo: boolean; hostedDemo: boolean; busy: boolean; error: string; signIn: (body: unknown) => void }) {
  return <div className="login">
    <aside className="login-visual">
      <div className="visual-top"><Brand dark/><div className="visual-rule"/></div>
      <Image src="/brand/glass-hero.webp" alt="Jaringan Jaya Solution cleaning crew at work" fill priority sizes="(max-width: 760px) 100vw, 52vw"/>
      <div className="visual-shade"/>
      <div className="visual-copy"><span className="hero-kicker"><span/> JARINGAN JAYA SOLUTION (M) SDN. BHD.</span><h1>Clean You Can Measure,<br/>Trust You Can Keep<span>.</span></h1><p>Cleaning &amp; Facility Management</p></div>
    </aside>
    <main className="login-main">
      <div className="login-content">
        <div className="login-intro"><span className="eyebrow">{hostedDemo ? "INTERACTIVE DEMO" : "OPERATIONS WORKSPACE"}</span><h2>Welcome to JJS Operations</h2><p>{hostedDemo ? "Choose a portal to try the cleaning workflows with sample records." : "Sign in with the account provided by your administrator."}</p></div>
        {!hostedDemo && <form className="stack login-form" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault(); signIn(Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <Field label="Work email"><input name="email" type="email" autoComplete="username" placeholder="you@company.com" required maxLength={160}/></Field>
          <Field label="Password"><input type="password" name="password" autoComplete="current-password" placeholder="Enter your password" required maxLength={128}/></Field>
          {error && <p className="error" role="alert">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
        </form>}
        {hostedDemo && error && <p className="error" role="alert">{error}</p>}
        {demo && <section className="login-demo">
          <div className="login-divider"><span/> <strong>Demo access</strong> <span/></div>
          <p>{hostedDemo ? "No account needed. Your changes stay in this browser." : "Explore the same fictional operation from four roles."}</p>
          <div className="demo-options">{roleList.map(role => {
            const Icon = roleIcons[role];
            return <button className="demo-option" key={role} disabled={busy} onClick={() => signIn({ role })}><span className="demo-icon"><Icon size={19}/></span><span><strong>Explore {roleLabels[role].replace("portal", "Portal")}</strong><small>{roleDescriptions[role]}</small></span></button>;
          })}</div>
        </section>}
        <footer className="login-footer"><Shield size={15}/> {hostedDemo ? "Use sample photos and fictional information for the walkthrough." : "Access is managed by your JJS administrator."}</footer>
      </div>
    </main>
  </div>;
}
function requestUpload(path: string, body: unknown, progress: (value: number) => void): Promise<{ status: number; data: View & { error?: string } }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", path);
    request.timeout = 30000;
    request.responseType = "json";
    request.setRequestHeader("Content-Type", "application/json");
    request.upload.onprogress = e => { if (e.lengthComputable) progress(Math.round(e.loaded / e.total * 100)); };
    request.onload = () => resolve({ status: request.status, data: request.response });
    request.onerror = request.ontimeout = () => reject(new Error("Upload interrupted. Your photo previews are still available. Try again."));
    request.send(JSON.stringify(body));
  });
}

export function Portal({ demo, hostedDemo }: { demo: boolean; hostedDemo: boolean }) {
  const [view, setView] = useState<View>();
  const [connected, setConnected] = useState<Session>();
  const [loading, setLoading] = useState(true);
  const [location, setLocation] = useState<Location>({ page: "home" });
  const [day, setDay] = useState("");
  const [property, setProperty] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [menu, setMenu] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const [showComplaint, setShowComplaint] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    const sync = () => setLocation(currentLocation());
    sync();
    window.addEventListener("popstate", sync);
    if (hostedDemo) {
      import("@/lib/hosted-demo").then(module => module.loadHostedDemo()).then(data => {
        if (!controller.signal.aborted) setView(data);
      }).catch(() => {
        if (!controller.signal.aborted) setError("Turn on browser storage and reload to open the demo.");
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    } else if (demo) {
      fetch("/api/operations/state", { cache: "no-store", signal: controller.signal }).then(async response => {
        if (response.ok) setView(await response.json());
        else if (response.status !== 401) setError("The workspace could not be loaded. Try signing in again.");
      }).catch(error => { if (error.name !== "AbortError") setError("The workspace could not be reached."); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    } else {
      fetch("/api/production/session", { cache: "no-store", signal: controller.signal }).then(async response => {
        if (response.ok) setConnected((await response.json()).session);
      }).catch(() => {}).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }
    const install = (event: Event) => { event.preventDefault(); (window as InstallWindow).jjsInstall = event as InstallWindow["jjsInstall"]; };
    window.addEventListener("beforeinstallprompt", install);
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      controller.abort();
      window.removeEventListener("popstate", sync);
      window.removeEventListener("beforeinstallprompt", install);
    };
  }, [demo, hostedDemo]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function navigate(next: Location) {
    if (location.page === next.page && location.id === next.id && location.filter === next.filter) { setMenu(false); return; }
    const search = new URLSearchParams();
    if (next.page !== "home") search.set("view", next.page);
    if (next.id) search.set("id", next.id);
    if (next.filter) search.set("filter", next.filter);
    if (next.from) search.set("from", next.from);
    window.history.pushState(null, "", search.size ? "?" + search.toString() : "/");
    setLocation(next); setError(""); setMenu(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function go(page: string, filter?: string) {
    navigate({ page, filter: filter === "new" ? undefined : filter });
    if (filter === "new") setShowComplaint(true);
  }
  const action: ActionFn = useCallback(async (name, body = {}, progress) => {
    if (pending.current) return false;
    pending.current = true;
    setError(""); setNotice(""); setBusy(true);
    try {
      if (hostedDemo) {
        const { performHostedDemo } = await import("@/lib/hosted-demo");
        setView(await performHostedDemo(name, body));
      } else {
        const path = "/api/operations/" + name;
        const response = progress ? await requestUpload(path, body, progress) : await fetch(path, {
          method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
        }).then(async response => ({ status: response.status, data: await response.json() }));
        if (response.status >= 400) throw Object.assign(new Error(response.data?.error || "The request could not be saved. Try again."), { status: response.status });
        setView(name === "session" && (body as { logout?: boolean }).logout ? undefined : response.data);
      }
      if (name !== "session" && name !== "read") setNotice(name === "reset" ? "Demo data reset" : name === "cleanup" ? "Cleanup simulation completed" : name === "submit" ? "Duty completed" : name === "complaint" ? "Complaint submitted" : "Changes saved");
      return true;
    } catch (exception) {
      if (name !== "session" && (exception as { status?: number })?.status === 401) setView(undefined);
      setError(exception instanceof Error ? exception.message : "The server could not be reached.");
      return false;
    } finally { pending.current = false; setBusy(false); }
  }, [hostedDemo]);
  async function signIn(body: unknown, keepView = false) {
    if (!demo) {
      setBusy(true);
      setError("");
      try {
        const response = await fetch("/api/production/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Sign-in could not be completed.");
        setConnected(result.session);
      } catch (exception) { setError((exception as Error).message); }
      finally { setBusy(false); }
      return;
    }
    if (await action("session", body)) {
      if (!keepView) navigate({ page: "home" });
      if ((body as { role?: Role }).role === "worker") window.scrollTo({ top: 0, behavior: "instant" });
      setDay(""); setProperty(""); setEditor(undefined); setShowComplaint(false); setConfirmReset(false);
    }
  }
  function showTask(id: string) { navigate({ page: "task", id, from: location.page === "task" ? location.from ?? "tasks" : location.page }); }
  function showIssue(id: string) { navigate({ page: "complaint", id, from: location.page === "complaint" ? location.from ?? "complaints" : location.page }); }
  const dismiss = () => { setEditor(undefined); setShowComplaint(false); setConfirmReset(false); setError(""); };
  if (loading) return <div className="loading-screen"><Brand/><p role="status">Loading workspace…</p></div>;
  if (connected && !demo) return <ConnectedAccount session={connected} onLogout={async () => {
    const response = await fetch("/api/production/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ logout: true }) });
    if (!response.ok) throw new Error("Sign-out could not be completed.");
    setConnected(undefined);
  }}/>;
  if (!view) return <Login demo={demo} hostedDemo={hostedDemo} error={error} busy={busy} signIn={body => { void signIn(body, !("role" in (body as object)) && currentLocation().page === "notifications"); }}/>;
  const { session } = view;
  const groups = sections[session.role];
  const allNav = groups.flatMap(group => group.items);
  const admin = session.role === "admin";
  const supervisor = session.role === "supervisor";
  const worker = session.role === "worker";
  const count = view.notices.filter(n => !n.read).length;
  const page = location.page;
  const resource = records[page as keyof typeof records];
  const task = view.tasks.find(task => task.id === location.id);
  const issue = view.complaints.find(entry => entry.id === location.id);
  const activePage = page === "task" ? location.from ?? "tasks" : page === "complaint" ? "complaints" : page;
  const label = worker && page === "task" ? "Job" : allNav.find(nav => nav.id === activePage)?.label ?? "Workspace";
  const navButton = ({ id, label, icon: Icon }: Nav, mobile = false) => <button key={id} className={"nav-link" + (activePage === id ? " active" : "")} aria-current={activePage === id ? "page" : undefined} onClick={() => go(id)}><Icon size={mobile ? 25 : 17} aria-hidden="true"/><span>{label}</span>{id === "notifications" && count > 0 && <b>{count}</b>}</button>;
  const initial = session.name.split(" ").map(item => item[0]).join("").slice(0, 2);
  let content: ReactNode;
  const nextJob = worker && task?.status === "Completed" ? readyJobs(view.tasks)[0] : undefined;
  if (worker && page === "home") content = <WorkerHome view={view} onTask={showTask} onJobs={() => go("tasks")}/>;
  else if (worker && page === "tasks") content = <WorkerJobs view={view} onTask={showTask}/>;
  else if (worker && page === "schedule") content = <WorkerSchedule view={view} onTask={showTask}/>;
  else if (worker && page === "profile") content = <WorkerProfile view={view} onLogout={() => signIn({ logout: true })} busy={busy}/>;
  else if (worker && page === "task" && task) content = <WorkerTaskDetail key={task.id} task={task} view={view} action={action} busy={busy} back={() => go(location.from ?? "tasks")} onJobs={() => go("tasks")} next={nextJob ? () => showTask(nextJob.id) : undefined}/>;
  else if (page === "home") content = <Dashboard view={view} day={day} property={property} setDay={setDay} setProperty={setProperty} go={(next, filter) => {
    if (next === "tasks" && !day) setDay(dateKey(view.now));
    go(next, filter);
  }} onTask={showTask} onComplaint={showIssue} createSchedule={() => setEditor({ resource: "schedule", propertyId: property })}/>;
  else if (page === "task" && task) content = <TaskDetail key={task.id} task={task} view={view} action={action} busy={busy} back={() => go(location.from ?? "tasks")}/>;
  else if (page === "complaint" && issue) content = <ComplaintDetail key={issue.id} complaint={issue} view={view} action={action} busy={busy} back={() => go(session.role === "worker" ? location.from ?? "notifications" : "complaints")} onTask={showTask}/>;
  else if (page === "tasks" || (page === "approvals" && (admin || supervisor))) content = <Tasks key={page + (location.filter ?? "")} view={view} day={day} property={property} setDay={setDay} setProperty={setProperty} initial={page === "approvals" ? "Completed" : location.filter} onTask={showTask}/>;
  else if (page === "replacements" && (admin || supervisor)) content = <Replacements view={view} action={action} busy={busy} onTask={showTask} preview={accountId => signIn({ role: "worker", accountId })}/>;
  else if (page === "schedule" && session.role !== "client") content = <Roster view={view} edit={setEditor} action={action} busy={busy} onTask={showTask}/>;
  else if (page === "complaints" && session.role !== "worker") content = <Complaints key={location.filter} view={view} property={property} initial={location.filter} onCreate={() => setShowComplaint(true)} onComplaint={showIssue}/>;
  else if (page === "notifications") content = <Notifications view={view} action={action} busy={busy} onTask={showTask} onComplaint={showIssue} onEmployee={admin ? id => navigate({ page: "employees", id }) : undefined}/>;
  else if (page === "profile") content = <Profile view={view}/>;
  else if (page === "settings" && admin) content = <Settings key={view.settings.reminder + "-" + view.settings.holdComplaints} view={view} action={action} busy={busy} reset={() => setConfirmReset(true)}/>;
  else if (page === "reports" && admin) content = <Reports view={view}/>;
  else if (page === "attendance" && admin) content = <Attendance view={view} action={action} busy={busy}/>;
  else if (resource && admin) content = location.id ? <RecordDetail resource={resource} recordId={location.id} view={view} edit={setEditor} back={() => go(page)} onTask={showTask} onComplaint={showIssue} detail={(page, id) => navigate({ page, id })} preview={(role, accountId) => signIn({ role, accountId })}/>
    : <Records key={page + (location.filter ?? "")} resource={resource} view={view} edit={setEditor} detail={id => navigate({ page, id })} preset={location.filter} property={location.filter ? property : undefined} day={location.filter ? day || dateKey(view.now) : undefined}/>;
  else content = <Empty title="This page is unavailable" text="Choose a page from your workspace navigation."/>;
  return <div className={"app-shell role-" + session.role}>
    {menu && <button className="mobile-overlay" aria-label="Close menu" onClick={() => setMenu(false)}/>}
    <aside className={"sidebar" + (menu ? " open" : "")}>
      <div className="sidebar-brand"><Brand dark/></div>
      <nav className="side-nav" aria-label="Workspace navigation">{groups.map(group => <div className="nav-group" key={group.label}><p>{group.label}</p>{group.items.map(item => navButton(item))}</div>)}</nav>
      <div className="sidebar-foot"><span className="avatar">{initial}</span><div><strong>{session.name}</strong><small>{roleLabels[session.role]}</small></div><Button variant="ghost" size="icon" aria-label="Sign out" disabled={busy} onClick={() => signIn({ logout: true })}><LogOut size={17}/></Button></div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="top-context"><Button variant="ghost" size="icon" className="menu-button" aria-label="Open menu" onClick={() => setMenu(true)}><Menu size={21}/></Button><span className="top-workspace">Workspace</span><span className="top-divider">/</span><strong>{label}</strong></div>
        <div className="top-actions">{demo && <><span className="demo-tag"><i/> Demo mode</span><select className="role-select" aria-label="Switch demo role" disabled={busy} value={session.role} onChange={e => signIn({ role: e.target.value })}>{roleList.map(role => <option value={role} key={role}>{roleLabels[role]}</option>)}</select></>}
          <Button className="top-bell" variant="outline" size="icon" aria-label={count ? "Notifications (" + count + " unread)" : "Notifications"} onClick={() => go("notifications")}><Bell size={18}/>{count > 0 && <i/>}</Button>
          <span className="avatar top-avatar" aria-label={session.name}>{initial}</span>
        </div>
      </header>
      <main className="workspace-content" id="main-content">
        {error && !editor && !showComplaint && !confirmReset && <div className="alert error" role="alert">{error}<Button variant="ghost" size="icon" aria-label="Dismiss error" onClick={() => setError("")}><X size={16}/></Button></div>}
        {content}
      </main>
    </div>
    {session.role === "worker" && <nav className="mobile-nav" aria-label="Worker navigation">{allNav.map(item => navButton(item, true))}</nav>}
    {notice && <div className="toast" role="status">{notice}</div>}
    {editor && admin && <Dialog title={(editor.record ? "Edit " : "New ") + names[editor.resource]} close={dismiss}>{error && <p className="error error-inline" role="alert">{error}</p>}<ResourceEditor key={editor.resource + (editor.record?.id ?? "")} editor={editor} view={view} action={action} busy={busy} close={dismiss}/></Dialog>}
    {showComplaint && !worker && <Dialog title={admin || supervisor ? "Report an internal cleaning issue" : "Report a cleaning issue"} close={dismiss}>{error && <p className="error error-inline" role="alert">{error}</p>}<ComplaintForm view={view} action={action} busy={busy} close={dismiss}/></Dialog>}
    {confirmReset && admin && <Dialog title="Reset demo data?" close={dismiss}><p className="dialog-description">This restores the original fictional records and removes changes made in this demo workspace.</p>{error && <p className="error error-inline" role="alert">{error}</p>}<div className="form-actions"><Button variant="outline" onClick={dismiss}>Keep changes</Button><Button variant="danger" disabled={busy} onClick={async () => { if (await action("reset")) { setDay(""); setProperty(""); dismiss(); } }}>Reset demo data</Button></div></Dialog>}
  </div>;
}
