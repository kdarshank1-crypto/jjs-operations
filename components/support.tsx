"use client";

import { useState } from "react";
import { BellRing, Clock3, Database, Download, ShieldCheck, TimerReset, Trash2 } from "lucide-react";
import { addDays, dateKey, localTime, openComplaint, prettyDate, type View } from "@/lib/model";
import { Empty, Field, InstallGuide, PageHeading, Panel, Portrait, Badge, type ActionFn } from "./common";
import { Button } from "./ui/button";

export function Notifications({ view, action, busy, onTask, onComplaint, onEmployee }: { view: View; action: ActionFn; busy: boolean; onTask: (id: string) => void; onComplaint: (id: string) => void; onEmployee?: (id: string) => void }) {
  const worker = view.session.role === "worker";
  return <>
    <PageHeading title={worker ? "Alerts" : "Notifications"} description={worker ? undefined : "In-app activity for this account. Demo notifications are simulated."} actions={<Button variant="outline" disabled={busy || !view.notices.some(n => !n.read)} onClick={() => action("read")}>Mark all as read</Button>}/>
    <Panel title="Activity feed"><div className="panel-body">{view.notices.length ? view.notices.map(n => <button className={"record-row notice " + (!n.read ? "unread" : "")} key={n.id} onClick={() => {
      if (!n.read) void action("read", { noticeId: n.id });
      if (n.complaintId && view.complaints.some(c => c.id === n.complaintId)) onComplaint(n.complaintId);
      else if (n.taskId && view.tasks.some(t => t.id === n.taskId)) onTask(n.taskId);
      else if (n.document) onEmployee?.(n.document.employeeId);
    }}><span className="record-icon"><BellRing size={18}/></span><span className="record-main"><strong>{n.title}</strong><small>{n.detail}</small><small>{prettyDate(n.at)} · {localTime(n.at)} MYT</small></span>{!n.read && <span className="unread-dot" aria-label="Unread"/>}</button>) : <Empty title="You have no notifications"/>}</div></Panel>
    {!worker && <InstallGuide/>}
  </>;
}
export function Settings({ view, action, busy, reset }: { view: View; action: ActionFn; busy: boolean; reset: () => void }) {
  const [minutes, setMinutes] = useState(60);
  const [hold, setHold] = useState(view.settings.holdComplaints);
  const [reminder, setReminder] = useState(view.settings.reminder);
  const [installText, setInstallText] = useState("");
  function findInstall() {
    const browser = window as Window & { jjsInstall?: Event & { prompt: () => Promise<void> } };
    const prompt = browser.jjsInstall;
    if (prompt) {
      delete browser.jjsInstall;
      void prompt.prompt().catch(() => setInstallText("Use the browser’s install option to continue."));
    } else setInstallText("Use your browser’s install option or follow the phone instructions below.");
  }
  const usage = (view.storage.bytes / 1_000_000).toFixed(2);
  return <>
    <PageHeading title="Settings & retention" description="Configure reminders, photo retention exceptions and demo controls."/>
    <Panel title="Evidence retention" description="Photographs become eligible at midnight MYT one calendar month after upload. Short months use their last valid day."><div className="panel-body stack">
      <div className="three-stats"><div><Database size={19}/><strong>{view.storage.count}</strong><small>Stored photos</small></div><div><Database size={19}/><strong>{usage} MB</strong><small>Estimated usage</small></div><div><Trash2 size={19}/><strong>{view.storage.eligible}</strong><small>Eligible for deletion</small></div></div>
      <form className="stack" onSubmit={e => { e.preventDefault(); void action("settings", { holdComplaints: hold, reminder }); }}>
        <label className="check"><input type="checkbox" checked={hold} onChange={e => setHold(e.target.checked)}/> Hold photos linked to unresolved complaints (proposed)</label>
        <Field label="Default deadline reminder (minutes)"><input type="number" min={0} max={120} value={reminder} onChange={e => setReminder(Number(e.target.value))} required/></Field>
        <Button className="self-start" type="submit" variant="outline" disabled={busy}>Save settings</Button>
      </form>
      <Button className="self-start" variant="outline" disabled={busy} onClick={() => action("cleanup")}><Trash2 size={17}/> Simulate photo cleanup</Button>
      <div><strong>Cleanup history</strong>{view.cleanup.length ? <ol className="timeline">{view.cleanup.map((c, i) => <li key={i}><strong>{c.count} expired · {c.held} held</strong><small>{prettyDate(c.at)} · {localTime(c.at)} MYT{i === 0 ? " · Last execution" : ""}</small></li>)}</ol> : <p className="muted">No cleanup runs recorded.</p>}</div>
    </div></Panel>
    <Panel title="Demo clock and data" description="Advance the simulated Malaysia time to trigger deadlines and reminders."><div className="panel-body stack">
      <div className="detail-inline"><Clock3 size={18}/> <strong>{prettyDate(view.now, true)} · {localTime(view.now)} MYT</strong></div>
      <form className="inline-form" onSubmit={e => { e.preventDefault(); void action("advance", { minutes }); }}><Field label="Advance by (minutes)"><input type="number" min={1} max={1440} value={minutes} onChange={e => setMinutes(Number(e.target.value))} required/></Field><Button type="submit" disabled={busy}><TimerReset size={17}/> Advance demo clock</Button></form>
      <Button variant="danger" className="self-start" onClick={reset}>Reset demo data</Button>
    </div></Panel>
    <Panel title="App installation and device push"><div className="panel-body stack"><InstallGuide/><Button className="self-start" variant="outline" onClick={findInstall}><Download size={17}/> Install app</Button>{installText && <p className="muted">{installText}</p>}<p className="muted">Device push requires a configured VAPID backend and a supported HTTPS browser.</p></div></Panel>
    <PrivacyNotice/>
  </>;
}
export function PrivacyNotice() {
  return <Panel title="Privacy notice"><div className="panel-body stack"><span className="detail-inline"><ShieldCheck size={19}/> Cleaning evidence access</span><p>The company collects site photographs to confirm cleaning and investigate service issues. Authorized workers and administrators can access evidence for their work. Client accounts can view verified evidence for their contracted properties. Photographs normally expire one calendar month after upload, while task and review records remain in the system. Keep occupants and personal information out of every photograph.</p></div></Panel>;
}
export function Attendance({ view, action, busy }: { view: View; action: ActionFn; busy: boolean }) {
  const [employee, setEmployee] = useState(view.employees[0]?.id ?? "");
  const current = view.attendance.filter(a => a.day === dateKey(view.now));
  const active = view.employees.filter(e => e.active);
  const present = active.filter(e => current.some(a => a.employeeId === e.id && a.start));
  const late = current.filter(a => a.start && localTime(a.start) > "08:00");
  return <>
    <PageHeading title="Attendance preview" description="Optional feature preview using fictional attendance records."/>
    <div className="three-stats"><div><strong>{present.length}</strong><small>Present employees</small></div><div><strong>{active.length - present.length}</strong><small>Absent employees</small></div><div><strong>{late.length}</strong><small>Late arrivals</small></div></div>
    <Panel title="Clock in or out"><div className="panel-body inline-form">
      <Field label="Employee"><select value={employee} onChange={e => setEmployee(e.target.value)}>{active.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field><Button disabled={busy} onClick={() => action("clock", { employeeId: employee, mode: "in" })}>Clock in</Button><Button variant="outline" disabled={busy} onClick={() => action("clock", { employeeId: employee, mode: "out" })}>Clock out</Button>
    </div></Panel>
    <Panel title="Attendance records"><div className="panel-body">{active.map(e => {
      const entry = current.find(a => a.employeeId === e.id);
      return <div className="record-row" key={e.id}><span className="record-main"><strong>{e.name}</strong><small>{entry?.start ? localTime(entry.start) + " in" : "—"}{entry?.end ? " · " + localTime(entry.end) + " out" : ""}</small></span><Badge status={entry?.start ? localTime(entry.start) > "08:00" ? "Late" : "Present" : "Absent"}/></div>;
    })}</div></Panel>
  </>;
}
export function Reports({ view }: { view: View }) {
  const today = dateKey(view.now);
  const firstOfMonth = today.slice(0, 7) + "-01";
  const sections = [{ label: "Daily", day: today }, { label: "Weekly", day: addDays(today, -6) }, { label: "Monthly", day: firstOfMonth }];
  return <>
    <PageHeading title="Reporting preview" description="Optional summaries from the shared demo workspace."/>
    <div className="dashboard-grid">{sections.map(s => {
      const tasks = view.tasks.filter(t => dateKey(t.start) >= s.day && dateKey(t.start) <= today);
      const complaints = view.complaints.filter(c => dateKey(c.created) >= s.day && dateKey(c.created) <= today);
      return <Panel title={s.label + " completion"} description={prettyDate(s.day) + " to " + prettyDate(today)} key={s.label}><div className="panel-body three-stats">
        <div><strong>{tasks.length}</strong><small>Tasks</small></div><div><strong>{tasks.filter(t => t.status === "Completed").length}</strong><small>Completed</small></div><div><strong>{tasks.filter(t => t.overdue).length}</strong><small>Overdue</small></div><div><strong>{complaints.filter(openComplaint).length}</strong><small>Open complaints</small></div><div><strong>{complaints.length}</strong><small>Reported issues</small></div>
      </div></Panel>;
    })}</div>
  </>;
}
export function Profile({ view }: { view: View }) {
  const employee = view.employees[0];
  return <>
    <PageHeading title="My profile" description="Your account and access details."/>
    <Panel title={view.session.name} description={view.session.role + " account"}><div className="panel-body stack">
      {employee && <><Portrait photo={employee.portrait} name={employee.name}/><p>{employee.code} · {employee.email} · {employee.phone}</p><Badge status={employee.active ? "Active" : "Inactive"}/></>}
      {!!view.properties.length && <><strong>Assigned properties</strong><ul className="plain-list">{view.properties.map(p => <li key={p.id}>{p.name}</li>)}</ul></>}
    </div></Panel>
    <InstallGuide/><PrivacyNotice/>
  </>;
}
