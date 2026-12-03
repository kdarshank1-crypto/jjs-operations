import { Activity, BellRing, Building2, CalendarDays, CircleCheck, ClipboardList, Clock3, FileCheck2, FileText, LayoutGrid, ListChecks, MessageSquareWarning, Plus, Timer, TriangleAlert, UsersRound } from "lucide-react";
import { dateKey, localTime, openComplaint, prettyDate, type View } from "@/lib/model";
import { Badge, Empty, PageHeading, Panel, TaskRows, WorkerCards } from "./common";
import { Button } from "./ui/button";

function Progress({ done, total }: { done: number; total: number }) {
  const value = total ? Math.round(done / total * 100) : 0;
  return <div className="progress-track" role="progressbar" aria-label="Verified task completion" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><span style={{ width: value + "%" }} /></div>;
}
type Props = {
  view: View; day: string; property: string; setDay: (value: string) => void; setProperty: (value: string) => void;
  go: (page: string, filter?: string) => void; onTask: (id: string) => void; onComplaint: (id: string) => void; createSchedule: () => void;
};
export function Dashboard({ view, day, property, setDay, setProperty, go, onTask, onComplaint, createSchedule }: Props) {
  const { session } = view;
  const today = dateKey(view.now);
  const tasks = view.tasks.filter(task => dateKey(task.start) === (day || today) && (!property || property === task.propertyId));
  const verified = tasks.filter(task => task.status === "Verified");
  const pending = tasks.filter(task => task.status === "Pending Approval");
  const late = tasks.filter(task => task.overdue);
  const active = tasks.filter(task => task.status === "In Progress");
  const due = tasks.filter(task => !["Verified", "Cancelled", "Pending Approval"].includes(task.status));
  const complaints = view.complaints.filter(c => (!property || property === c.propertyId) && openComplaint(c));
  const upcoming = tasks.filter(task => task.status === "Scheduled").sort((a, b) => a.start.localeCompare(b.start));
  const focus = tasks.filter(task => ["Available", "In Progress", "Correction Required"].includes(task.status))
    .sort((a, b) => Number(b.status === "In Progress") - Number(a.status === "In Progress"));
  if (session.role === "worker") return <>
    <PageHeading title={"Hello, " + session.name.split(" ")[0]} description={prettyDate(today, true) + " · Malaysia time"} actions={<Button variant="outline" onClick={() => go("schedule")}><CalendarDays size={17}/> My schedule</Button>}/>
    <div className="worker-hero"><div><span className="hero-kicker">YOUR SHIFT</span><h2>Your cleaning duties</h2><p>{verified.length} verified · {due.length} outstanding{late.length ? " · " + late.length + " overdue" : ""}</p></div><ClipboardList size={44}/></div>
    <Panel title="Ready to work" description="Start with a before photo, then capture the cleaned area."><WorkerCards tasks={focus} onTask={onTask}/></Panel>
    <Panel title="Next upcoming duty" action={<Button variant="ghost" onClick={() => go("tasks")}>View all duties</Button>}><WorkerCards tasks={view.tasks.filter(task => task.status === "Scheduled" && task.start > view.now).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 1)} onTask={onTask}/></Panel>
    <Panel title="Submitted and verified"><TaskRows tasks={[...pending, ...verified]} view={view} onTask={onTask}/></Panel>
  </>;
  const admin = session.role === "admin";
  const metrics = [
    { label: admin ? "Cleaning tasks" : "Scheduled duties", value: tasks.length, icon: ClipboardList, page: "tasks", filter: "", tone: "orange" },
    { label: "Verified tasks", value: verified.length, icon: CircleCheck, page: "tasks", filter: "Verified", tone: "green" },
    { label: admin ? "Pending approval" : "Awaiting verification", value: pending.length, icon: FileCheck2, page: admin ? "approvals" : "tasks", filter: "Pending Approval", tone: "amber" },
    { label: "Overdue tasks", value: late.length, icon: Timer, page: "tasks", filter: "Overdue", tone: "red" },
  ];
  const quick = [
    { label: "Total workers", value: view.employees.filter(e => !property || e.propertyIds.includes(property)).length, icon: UsersRound, page: "employees", filter: "snapshot" },
    { label: "Active contracts", value: view.contracts.filter(c => c.active && c.start <= (day || today) && c.end >= (day || today) && (!property || view.properties.find(p => p.id === property)?.contractId === c.id)).length, icon: FileText, page: "contracts", filter: "active" },
    { label: "Contracted properties", value: view.properties.filter(p => !property || p.id === property).length, icon: Building2, page: "properties", filter: "snapshot" },
    { label: "In progress", value: active.length, icon: Activity, page: "tasks", filter: "In Progress" },
    { label: "Open complaints", value: complaints.length, icon: MessageSquareWarning, page: "complaints", filter: "Open issues" },
  ];
  const percentage = tasks.length ? Math.round(verified.length / tasks.length * 100) : 0;
  return <>
    <PageHeading title={admin ? "Operations overview" : "Cleaning overview"} description={admin ? "Monitor cleaning delivery, evidence and site activity in one place." : "Track cleaning progress and verified work across your contracted sites."}
      actions={admin ? <Button onClick={createSchedule}><Plus size={18}/> New schedule</Button> : <Button onClick={() => go("complaints", "new")}><Plus size={18}/> Report an issue</Button>} />
    <div className="dashboard-hero">
      <div className="hero-copy"><span className="hero-kicker"><span/> CLEANING OPERATIONS · MYT</span><h2>{day && day !== today ? "Cleaning progress" : "Today’s cleaning progress"}</h2>
        <div className="hero-values"><strong>{percentage}%</strong><div><b>{verified.length} of {tasks.length} tasks verified</b><span>{pending.length} awaiting review · {late.length} overdue</span></div></div>
        <Progress done={verified.length} total={tasks.length} />
      </div>
      <div className="hero-picture" aria-hidden="true"/>
    </div>
    <div className="section-line"><div><h2>{day && day !== today ? "Daily snapshot" : "Today at a glance"}</h2><p>{prettyDate(day || today, true)}</p></div>
      <div className="filters">
        <label className="control"><CalendarDays size={16}/><input aria-label="Dashboard date" type="date" value={day || today} onChange={e => setDay(e.target.value)}/></label>
        <label className="control"><Building2 size={16}/><select aria-label="Dashboard property" value={property} onChange={e => setProperty(e.target.value)}><option value="">All properties</option>{view.properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      </div>
    </div>
    <div className="metrics">{metrics.map(({ icon: Icon, ...metric }) => <button key={metric.label} className="metric" onClick={() => go(metric.page, metric.filter)}><span className={"metric-icon " + metric.tone}><Icon size={19}/></span><span className="metric-value">{metric.value}</span><span className="metric-label">{metric.label}</span></button>)}</div>
    {admin && <div className="quick-grid">{quick.map(({ icon: Icon, ...metric }) => <button className="quick-item" key={metric.label} onClick={() => go(metric.page, metric.filter)}><Icon size={17}/><span>{metric.label}</span><strong>{metric.value}</strong></button>)}</div>}
    <div className="dashboard-grid">
      <Panel title="Property performance" description="Verified cleaning tasks by contracted site" action={<Button variant="ghost" size="sm" onClick={() => go(admin ? "properties" : "tasks")}><LayoutGrid size={16}/> {admin ? "Properties" : "View tasks"}</Button>}>
        <div className="performance">{view.properties.filter(p => !property || p.id === property).map((p, i) => {
          const site = tasks.filter(task => task.propertyId === p.id);
          const done = site.filter(task => task.status === "Verified").length;
          return <button key={p.id} className="property-progress" onClick={() => { setProperty(p.id); go("tasks"); }}>
            <span className={"site-icon site-" + i}><Building2 size={18}/></span><span><strong>{p.name}</strong><small>{done} of {site.length} verified</small></span><Progress done={done} total={site.length}/><b>{site.length ? Math.round(done / site.length * 100) : 0}%</b>
          </button>;
        })}</div>
      </Panel>
      <Panel title={admin ? "Needs attention" : "Upcoming cleaning"} description={admin ? "Overdue duties and open client issues" : "Scheduled duties at your properties"} action={<Button variant="ghost" size="sm" onClick={() => go(admin ? "notifications" : "tasks")}>{admin ? <BellRing size={16}/> : <ListChecks size={16}/>} {admin ? "Notifications" : "View tasks"}</Button>}>
        {admin ? <div className="attention">
          {late.slice(0, 2).map(task => <button className="record-row" key={task.id} onClick={() => onTask(task.id)}><span className="record-icon red"><TriangleAlert size={16}/></span><span className="record-main"><strong>{task.name}</strong><small>{task.location} · Due {localTime(task.end)}</small></span><Badge status="Overdue"/></button>)}
          {complaints.slice(0, 2).map(c => <button className="record-row" key={c.id} onClick={() => onComplaint(c.id)}><span className="record-icon amber"><MessageSquareWarning size={16}/></span><span className="record-main"><strong>{c.category}</strong><small>{view.properties.find(p => p.id === c.propertyId)?.name}</small></span><Badge status={c.status}/></button>)}
          {!late.length && !complaints.length && <Empty title="You’re all caught up"/>}
        </div> : <TaskRows tasks={upcoming} view={view} onTask={onTask}/>}
      </Panel>
    </div>
    <div className="dashboard-grid">
      <Panel title={admin ? "Recently submitted" : "Verified cleaning"} action={<Button size="sm" variant="ghost" onClick={() => go(admin ? "approvals" : "tasks", admin ? "" : "Verified")}>{admin ? "Approval queue" : "Cleaning history"}</Button>}><TaskRows tasks={(admin ? pending : verified).slice(0, 5)} view={view} onTask={onTask}/></Panel>
      <Panel title={admin ? "Upcoming duties" : "Outstanding duties"} action={<Button size="sm" variant="ghost" onClick={() => go(admin ? "schedule" : "tasks")}><Clock3 size={16}/> {admin ? "Duty roster" : "View schedule"}</Button>}><TaskRows tasks={(admin ? upcoming : due).slice(0, 5)} view={view} onTask={onTask}/></Panel>
    </div>
  </>;
}
