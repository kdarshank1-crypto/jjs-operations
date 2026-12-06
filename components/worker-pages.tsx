"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, CircleCheck, ClipboardList, Clock3, ListChecks, LogOut, MapPin } from "lucide-react";
import { addDays, dateKey, isOpen, prettyDate, type Task, type View } from "@/lib/model";
import { Empty, InstallGuide, Panel, Portrait, WorkerCards } from "./common";
import { PrivacyNotice } from "./support";
import { Button } from "./ui/button";

type WorkerPageProps = { view: View; onTask: (id: string) => void };
const sortJobs = (tasks: Task[]) => tasks.slice().sort((a, b) => a.start.localeCompare(b.start));
export function readyJobs(tasks: Task[]) {
  return sortJobs(tasks.filter(task => ["Available", "In Progress", "Correction Required", "Rejected"].includes(task.status)))
    .sort((a, b) => Number(b.status === "In Progress") - Number(a.status === "In Progress"));
}

export function WorkerHome({ view, onTask, onJobs }: WorkerPageProps & { onJobs: () => void }) {
  const today = dateKey(view.now);
  const jobs = view.tasks.filter(task => dateKey(task.start) === today);
  const ready = readyJobs(view.tasks);
  const next = ready[0] ?? sortJobs(view.tasks.filter(task => task.status === "Scheduled"))[0];
  return <>
    <section className="worker-hero">
      <div><p>{prettyDate(today, true)}</p><h1>Hi, {view.session.name.split(" ")[0]}</h1></div>
      <ClipboardList size={46} aria-hidden="true"/>
    </section>
    <div className="worker-totals">
      <span><CircleCheck size={22}/><strong>{jobs.filter(task => task.status === "Completed").length}</strong> Done</span>
      <span><Clock3 size={22}/><strong>{jobs.filter(isOpen).length}</strong> Left today</span>
    </div>
    <Panel title="Next job">{next ? <WorkerCards tasks={[next]} onTask={onTask}/> : <Empty title="No jobs to do"/>}</Panel>
    {ready.length > 1 && <Panel title="Other jobs ready"><WorkerCards tasks={ready.slice(1, 3)} onTask={onTask}/></Panel>}
    <Button className="worker-action" variant="outline" onClick={onJobs}><ListChecks aria-hidden="true"/> All my jobs</Button>
  </>;
}

export function WorkerJobs({ view, onTask }: WorkerPageProps) {
  const [filter, setFilter] = useState<"today" | "later" | "done">("today");
  const today = dateKey(view.now);
  const choices = [{ id: "today", label: "Today", icon: ClipboardList }, { id: "later", label: "Later", icon: CalendarDays }, { id: "done", label: "Done", icon: CircleCheck }] as const;
  const tasks = filter === "today"
    ? [...readyJobs(view.tasks), ...sortJobs(view.tasks.filter(t => dateKey(t.start) === today && t.status === "Scheduled"))]
    : filter === "later" ? sortJobs(view.tasks.filter(t => dateKey(t.start) > today && isOpen(t)))
      : sortJobs(view.tasks.filter(t => t.status === "Completed" || t.status === "Cancelled")).reverse();
  return <>
    <h1>My jobs</h1>
    <div className="worker-filters" aria-label="Filter jobs">{choices.map(({ id, label, icon: Icon }) => <Button key={id} variant={filter === id ? "default" : "outline"} aria-pressed={filter === id} onClick={() => setFilter(id)}><Icon aria-hidden="true"/>{label}</Button>)}</div>
    <WorkerCards tasks={tasks} onTask={onTask}/>
  </>;
}

export function WorkerSchedule({ view, onTask }: WorkerPageProps) {
  const today = dateKey(view.now);
  const [day, setDay] = useState(today);
  const jobs = sortJobs(view.tasks.filter(task => dateKey(task.start) === day));
  return <>
    <h1>Schedule</h1>
    <div className="worker-day-controls">
      <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}><ArrowLeft aria-hidden="true"/></Button>
      <label><CalendarDays size={20} aria-hidden="true"/><input type="date" aria-label="Schedule date" value={day} onChange={event => { if (event.target.value) setDay(event.target.value); }}/></label>
      <Button variant="outline" size="icon" aria-label="Next day" onClick={() => setDay(addDays(day, 1))}><ArrowRight aria-hidden="true"/></Button>
    </div>
    {day !== today && <Button variant="outline" className="worker-action" onClick={() => setDay(today)}>Back to today</Button>}
    <WorkerCards tasks={jobs} onTask={onTask}/>
  </>;
}

export function WorkerProfile({ view, onLogout, busy }: { view: View; onLogout: () => void; busy: boolean }) {
  const employee = view.employees[0];
  return <>
    <h1>Profile</h1>
    <Panel title={view.session.name}><div className="panel-body stack">
      <Portrait photo={employee?.portrait} name={view.session.name}/>
      {employee && <p>Worker ID {employee.code}</p>}
      {view.properties.length > 0 && <><h2>My sites</h2><ul className="worker-sites">{view.properties.map(site => <li key={site.id}><MapPin size={18} aria-hidden="true"/>{site.name}</li>)}</ul></>}
    </div></Panel>
    <details className="worker-details"><summary>Help</summary><InstallGuide/><PrivacyNotice/></details>
    <Button variant="outline" className="worker-action" disabled={busy} onClick={onLogout}><LogOut aria-hidden="true"/> Sign out</Button>
  </>;
}
