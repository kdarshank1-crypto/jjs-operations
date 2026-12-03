import { CalendarDays, CircleHelp, ClipboardList, ImageOff, MapPin, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { expiredMessage, localTime, prettyDate, type Photo, type Task, type View } from "@/lib/model";
import { en } from "@/lib/messages";
import { Button } from "./ui/button";

export function Brand({ dark = false }: { dark?: boolean }) {
  return <div className={"brand" + (dark ? " dark" : "")}>
    <span className="brand-icon"><Image src="/brand/logo.webp" width={34} height={34} alt="" priority /></span>
    <div><strong>JJS Operations</strong><small>Cleaning &amp; Facility Management</small></div>
  </div>;
}
export function Portrait({ photo, name }: { photo?: string; name: string }) {
  return photo ? <Image className="portrait" unoptimized src={photo} width={74} height={74} alt={"Profile photograph of " + name}/> : <span className="avatar portrait" aria-hidden="true">{name.split(" ").map(part => part[0]).join("").slice(0, 2)}</span>;
}
export function Badge({ status }: { status: string }) {
  const color = status.endsWith(" min late") || status === "Late" ? "amber" : ["Verified", "Active", "Resolved", "On time", "Present"].includes(status) ? "green"
    : ["Overdue", "Rejected", "Open", "Cancelled", "Inactive"].includes(status) ? "red"
      : ["Pending Approval", "Correction Required", "Assigned", "Awaiting Verification", "Under Review"].includes(status) ? "amber"
        : ["In Progress", "Available"].includes(status) ? "blue" : "neutral";
  return <span className={"badge " + color}><i />{status}</span>;
}
export function Empty({ title, text }: { title: string; text?: string }) {
  return <div className="empty"><ClipboardList size={24} /><strong>{title}</strong>{text && <span>{text}</span>}</div>;
}
export function PhotoEvidence({ photos }: { photos: Photo[] }) {
  return <div className="evidence">
    {photos.map(photo => <figure key={photo.id}>
      {photo.expired ? <div className="expired"><ImageOff size={21} />{expiredMessage}</div>
        : <Image unoptimized src={photo.data ?? (photo.sample ? "/brand/" + (photo.sample === "before" ? "lobby.webp" : "atrium.webp") : "/api/operations/photo/" + photo.id)} width={640} height={360} alt={photo.kind + " evidence"} />}
      <figcaption><strong>{photo.kind} photo</strong><span>{prettyDate(photo.captured)} · {localTime(photo.captured)} MYT</span></figcaption>
    </figure>)}
  </div>;
}
export function PageHeading({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="actions">{actions}</div>}</div>;
}
export function Panel({ title, description, action, children }: { title: string; description?: string; action?: React.ReactNode; children?: React.ReactNode }) {
  return <section className="panel"><div className="panel-title"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>{children}</section>;
}
export function TaskRows({ tasks, view, onTask }: { tasks: Task[]; view: View; onTask: (id: string) => void }) {
  if (!tasks.length) return <Empty title="No cleaning tasks found" text="Try a different date or filter." />;
  return <div className="task-list">{tasks.map(task => <button className="record-row task-row" key={task.id} onClick={() => onTask(task.id)}>
    <span className="record-icon"><ClipboardList size={17} /></span>
    <span className="record-main"><strong>{task.name}</strong><small>{task.location}{view.session.role === "admin" && task.employeeId ? " · " + (view.employees.find(e => e.id === task.employeeId)?.name ?? "") : ""}</small></span>
    <span className="record-time">{localTime(task.start)} – {localTime(task.end)}</span>
    {task.status === "Pending Approval" && view.session.role === "client" ? <span className="badge amber">{en.pending}</span> : <Badge status={task.overdue ? "Overdue" : task.status} />}
  </button>)}</div>;
}
export function WorkerCards({ tasks, onTask }: { tasks: Task[]; onTask: (id: string) => void }) {
  if (!tasks.length) return <Empty title="No duties in this view" text="Check your schedule for upcoming work." />;
  return <div className="worker-cards">{tasks.map(task => <article className="worker-task" key={task.id}>
    <div className="spread"><span className="record-icon"><ClipboardList size={18} /></span><Badge status={task.overdue ? "Overdue" : task.status} /></div>
    <h3>{task.name}</h3><p><MapPin size={16}/>{[task.location, task.building, task.floor, task.areaName].filter(Boolean).join(" · ")}</p>
    <p><CalendarDays size={16}/>{prettyDate(task.start)} · {localTime(task.start)}–{localTime(task.end)} MYT</p>
    <p className="card-instructions">{task.instructions}</p>
    <Button variant={["Available", "In Progress", "Correction Required", "Rejected"].includes(task.status) ? "default" : "outline"} onClick={() => onTask(task.id)}>{task.status === "In Progress" ? "Continue cleaning" : task.feedback ? "Review correction" : task.status === "Available" ? "Open cleaning duty" : "View duty"}</Button>
  </article>)}</div>;
}
export function Privacy({ sensitive = false }: { sensitive?: boolean }) {
  return <aside className="callout"><ShieldCheck size={19} /><div><strong>Photography privacy</strong><p>{sensitive ? en.sensitive + " " : ""}{en.privacy}</p></div></aside>;
}
export function InstallGuide() {
  return <aside className="callout"><CircleHelp size={19} /><div><strong>Install on your phone</strong><p>On Android, open the browser menu and choose Install app or Add to Home screen. On iPhone, use Safari → Share → Add to Home Screen. A reachable HTTPS deployment is required for phone access and device push.</p></div></aside>;
}
export function Field({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <label className={"field" + (wide ? " wide" : "")}><span>{label}</span>{children}</label>;
}
export type ActionFn = (action: string, body?: unknown, progress?: (value: number) => void) => Promise<boolean>;
