"use client";

import { useState, type FormEvent } from "react";
import { Building2, CalendarDays, ClipboardList, PencilLine, Plus, Search } from "lucide-react";
import { addDays, areaLabel, dateKey, localTime, prettyDate, statuses, type Area, type Capture, type Category, type Client, type Contract, type Employee, type Property, type Schedule, type View } from "@/lib/model";
import { Badge, Empty, Field, PageHeading, Panel, Portrait, TaskRows, WorkerCards, type ActionFn } from "./common";
import { CameraCapture } from "./task-detail";
import { Button } from "./ui/button";

export type Resource = "employee" | "client" | "contract" | "property" | "area" | "category" | "schedule" | "oneTime";
type RecordData = Employee | Client | Contract | Property | Area | Category | Schedule;
export type Editor = { resource: Resource; record?: RecordData; propertyId?: string };
const collection = { employee: "employees", client: "clients", contract: "contracts", property: "properties", area: "areas", category: "categories", schedule: "schedules" } as const;
const headlines: Record<Exclude<Resource, "oneTime">, string> = { employee: "Master employee list", client: "Client accounts", contract: "Contracts", property: "Properties", area: "Cleaning areas", category: "Property categories", schedule: "Recurring schedules" };
export const names: Record<Resource, string> = { employee: "employee", client: "client account", contract: "contract", property: "property", area: "cleaning area", category: "category", schedule: "schedule", oneTime: "one-time task" };
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dateFrom = (view: View) => dateKey(view.now);
const selectOptions = (items: { id: string; name: string }[]) => items.map(item => <option key={item.id} value={item.id}>{item.name}</option>);

export function ResourceEditor({ editor, view, action, busy, close }: { editor: Editor; view: View; action: ActionFn; busy: boolean; close: () => void }) {
  const { resource, record, propertyId } = editor;
  const row = (record ?? {}) as Partial<Employee & Client & Contract & Property & Area & Schedule>;
  const [selectedProperties, setSelectedProperties] = useState(row.propertyIds ?? []);
  const [selectedAreas, setSelectedAreas] = useState(row.areaIds ?? []);
  const [days, setDays] = useState(row.days ?? [1, 2, 3, 4, 5]);
  const [periods, setPeriods] = useState(row.periods ?? [{ id: "first", start: "14:00", end: "14:50" }]);
  const [site, setSite] = useState(propertyId ?? row.propertyId ?? view.areas.find(a => a.id === row.areaId)?.propertyId ?? "");
  const [portrait, setPortrait] = useState<Capture | null>();
  const [camera, setCamera] = useState(false);
  const today = dateFrom(view);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const base = { ...fields, id: record?.id, active: fields.active === "on" };
    const data = resource === "schedule" ? { ...base, instructions: String(fields.instructions ?? "").trim() || undefined, periods, days, reminders: Number(fields.reminders) }
      : resource === "area" ? { ...base, sensitive: fields.sensitive === "on" }
        : resource === "employee" ? { ...base, propertyIds: selectedProperties, areaIds: selectedAreas, portrait } : base;
    if (await action(resource, data)) close();
  };
  const requiredSelect = (name: string, value: string | undefined, options: { id: string; name: string }[]) =>
    <select key={name === "areaId" ? site : name} name={name} defaultValue={value ?? ""} required><option value="" disabled>Choose an option</option>{selectOptions(options)}</select>;
  return <form className="form-grid" onSubmit={onSubmit}>
    <Field label={resource === "employee" ? "Full name" : resource === "schedule" || resource === "oneTime" ? "Duty name" : "Name"} wide><input name="name" required maxLength={160} defaultValue={row.name} placeholder={resource === "schedule" ? "e.g. Afternoon washroom cleaning" : undefined}/></Field>
    {resource === "employee" && <>
      <Field label="Employee ID"><input name="code" defaultValue={row.code} required maxLength={160}/></Field>
      <Field label="Phone number"><input name="phone" type="tel" defaultValue={row.phone} maxLength={160}/></Field>
      <Field label="Account email" wide><input name="email" type="email" defaultValue={row.email} required maxLength={160}/></Field>
      <Field label="Passport number" wide><input name="passportNumber" defaultValue={row.passportNumber} maxLength={40} autoComplete="off"/></Field>
      <Field label="Passport expiry"><input name="passportExpiry" type="date" defaultValue={row.passportExpiry}/></Field>
      <Field label="Permit expiry"><input name="permitExpiry" type="date" defaultValue={row.permitExpiry}/></Field>
      <div className="wide stack">
        {camera ? <CameraCapture label="Open profile camera" value={portrait ?? undefined} onChange={setPortrait}/> : <div className="actions">
          {row.portrait && portrait !== null && <Portrait photo={row.portrait} name={row.name ?? ""}/>}
          <Button variant="outline" onClick={() => setCamera(true)}>{row.portrait ? "Replace profile photo" : "Add profile photo"}</Button>
          {row.portrait && portrait !== null && <Button variant="ghost" onClick={() => setPortrait(null)}>Remove photo</Button>}
        </div>}
      </div>
      <Field label="Assigned properties" wide><select multiple value={selectedProperties} onChange={e => {
        const next = Array.from(e.target.selectedOptions).map(option => option.value);
        setSelectedProperties(next); setSelectedAreas(items => items.filter(id => view.areas.some(a => a.id === id && next.includes(a.propertyId))));
      }}>{selectOptions(view.properties)}</select></Field>
      <Field label="Assigned cleaning areas" wide><select multiple value={selectedAreas} onChange={e => setSelectedAreas(Array.from(e.target.selectedOptions).map(option => option.value))}>
        {selectOptions(view.areas.filter(a => selectedProperties.includes(a.propertyId)).map(a => ({ id: a.id, name: (view.properties.find(p => p.id === a.propertyId)?.name ?? "") + " · " + areaLabel(a) })))}</select></Field>
    </>}
    {resource === "client" && <><Field label="Contact person"><input name="contact" defaultValue={row.contact} required maxLength={160}/></Field><Field label="Contact email"><input name="email" type="email" defaultValue={row.email} required maxLength={160}/></Field></>}
    {resource === "contract" && <><Field label="Client organization" wide>{requiredSelect("clientId", row.clientId, view.clients.filter(c => c.active || c.id === row.clientId))}</Field><Field label="Start date"><input type="date" name="start" defaultValue={row.start ?? today} required/></Field><Field label="End date"><input type="date" name="end" defaultValue={row.end ?? addDays(today, 365)} required/></Field></>}
    {resource === "property" && <>
      <Field label="Contract">{requiredSelect("contractId", row.contractId, view.contracts.filter(c => c.active || c.id === row.contractId))}</Field>
      <Field label="Category">{requiredSelect("categoryId", row.categoryId, view.categories.filter(c => c.active || c.id === row.categoryId))}</Field>
      <Field label="Site address" wide><input name="address" defaultValue={row.address} required maxLength={160}/></Field>
      <Field label="Site contact" wide><input name="contact" defaultValue={row.contact} required maxLength={160}/></Field>
    </>}
    {resource === "area" && <>
      <Field label="Property" wide>{requiredSelect("propertyId", row.propertyId ?? propertyId, view.properties.filter(p => p.active || p.id === row.propertyId))}</Field>
      <Field label="Building (optional)"><input name="building" defaultValue={row.building} maxLength={160}/></Field>
      <Field label="Floor (optional)"><input name="floor" defaultValue={row.floor} maxLength={160}/></Field>
      <Field label="Cleaning instructions" wide><textarea name="instructions" defaultValue={row.instructions} required maxLength={2000}/></Field>
      <label className="check wide"><input name="sensitive" type="checkbox" defaultChecked={row.sensitive}/> Show sensitive-area photography reminder</label>
    </>}
    {(resource === "schedule" || resource === "oneTime") && <>
      <Field label="Property" wide><select value={site} onChange={e => setSite(e.target.value)} required><option value="">Choose a property</option>{selectOptions(view.properties.filter(p => p.active))}</select></Field>
      <Field label="Cleaning area">{requiredSelect("areaId", row.areaId, view.areas.filter(a => a.active && a.propertyId === site).map(a => ({ id: a.id, name: areaLabel(a) })))}</Field>
      <Field label="Assigned worker">{requiredSelect("employeeId", row.employeeId, view.employees.filter(e => e.active))}</Field>
      {resource === "oneTime" ? <>
        <Field label="Cleaning date" wide><input name="day" type="date" min={today} defaultValue={today} required/></Field><Field label="Start time"><input name="start" type="time" defaultValue="14:00" required/></Field><Field label="Deadline"><input name="end" type="time" defaultValue="14:50" required/></Field>
      </> : <>
        <Field label="Duty-specific instructions (optional)" wide><textarea name="instructions" defaultValue={row.instructions} maxLength={2000} placeholder="Leave empty to use the cleaning area’s instructions."/></Field>
        <Field label="Effective from"><input name="from" type="date" defaultValue={row.from ?? today} required/></Field>
        <Field label="Reminder before deadline (min)"><input name="reminders" type="number" min={0} max={120} defaultValue={row.reminders ?? view.settings.reminder} required/></Field>
        <fieldset className="wide choice-group"><legend>Recurring days</legend><div className="day-chips">{weekdays.map((label, i) => <label key={label}><input type="checkbox" checked={days.includes(i)} onChange={e => setDays(e.target.checked ? [...days, i] : days.filter(day => day !== i))}/><span>{label}</span></label>)}</div></fieldset>
        <fieldset className="wide choice-group"><legend>Daily cleaning sessions (MYT)</legend><div className="stack">
          {periods.map((period, index) => <div key={period.id} className="period">
            <Field label="Start"><input type="time" value={period.start} required onChange={e => setPeriods(periods.map(p => p.id === period.id ? { ...p, start: e.target.value } : p))}/></Field>
            <Field label="Deadline"><input type="time" value={period.end} required onChange={e => setPeriods(periods.map(p => p.id === period.id ? { ...p, end: e.target.value } : p))}/></Field>
            {index > 0 && <Button variant="ghost" size="sm" onClick={() => setPeriods(periods.filter(p => p.id !== period.id))}>Remove</Button>}
          </div>)}
          {periods.length < 6 && <Button variant="outline" size="sm" onClick={() => setPeriods([...periods, { id: crypto.randomUUID(), start: "16:00", end: "16:50" }])}><Plus size={16}/> Add session</Button>}
        </div></fieldset>
      </>}
    </>}
    {resource !== "oneTime" && <label className="check wide"><input name="active" type="checkbox" defaultChecked={row.active ?? true}/>{resource === "schedule" ? "Schedule active" : "Active record"}</label>}
    <div className="form-actions wide"><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" disabled={busy || (resource === "schedule" && !days.length)}>{busy ? "Saving…" : record ? "Save changes" : "Create " + names[resource]}</Button></div>
  </form>;
}

export function Records({ resource, view, edit, detail, preset, property, day }: { resource: Exclude<Resource, "schedule" | "oneTime">; view: View; edit: (value: Editor) => void; detail: (id: string) => void; preset?: string; property?: string; day?: string }) {
  const [search, setSearch] = useState("");
  const [state, setState] = useState(preset === "active" ? "active" : "");
  const [siteFilter, setSiteFilter] = useState(resource === "employee" ? property ?? "" : "");
  const rows = view[collection[resource]] as RecordData[];
  const matching = rows.filter(row => {
    if (state && row.active !== (state === "active")) return false;
    if (siteFilter && "propertyIds" in row && !row.propertyIds.includes(siteFilter)) return false;
    if (property && "categoryId" in row && row.id !== property) return false;
    if ("clientId" in row) {
      if (property && view.properties.find(p => p.id === property)?.contractId !== row.id) return false;
      if (day && state === "active" && (row.start > day || row.end < day)) return false;
    }
    const query = search.trim().toLowerCase();
    if ("code" in row) {
      const sites = view.properties.filter(p => row.propertyIds.includes(p.id)).map(p => p.name);
      return [row.name, row.code, row.email, row.phone, row.passportNumber, ...sites].some(value => value?.toLowerCase().includes(query));
    }
    return JSON.stringify(row).toLowerCase().includes(query);
  });
  function subtitle(row: RecordData) {
    if ("code" in row) return row.code + " · " + row.email;
    if ("categoryId" in row) return (view.categories.find(c => c.id === row.categoryId)?.name ?? "") + " · " + row.address;
    if ("building" in row) return (view.properties.find(p => p.id === row.propertyId)?.name ?? "") + " · " + areaLabel(row);
    if ("clientId" in row) return (view.clients.find(c => c.id === row.clientId)?.name ?? "") + " · " + row.start + " to " + row.end;
    if ("contact" in row) return row.contact + " · " + row.email;
    return view.properties.filter(p => p.categoryId === row.id).length + " properties";
  }
  return <>
    <PageHeading title={headlines[resource]} description={resource === "employee" ? "Employee contacts, work sites and document expiry dates. Admin access only." : resource === "area" ? "Manage buildings, floors and the spaces cleaned by your team." : "Manage " + headlines[resource].toLowerCase() + " and review related operational records."} actions={<Button onClick={() => edit({ resource })}><Plus size={18}/> New {names[resource]}</Button>}/>
    <Panel title={headlines[resource]} description={matching.length + " records"}><div className="panel-body">
      <div className="filters record-filters"><label className="control"><Search size={17}/><input aria-label={"Search " + headlines[resource]} placeholder={"Search " + headlines[resource].toLowerCase()} value={search} onChange={e => setSearch(e.target.value)}/></label><select aria-label="Record status" value={state} onChange={e => setState(e.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
        {resource === "employee" && <select aria-label="Work site" value={siteFilter} onChange={e => setSiteFilter(e.target.value)}><option value="">All work sites</option>{selectOptions(view.properties)}</select>}
      </div>
      {!matching.length ? <Empty title="No matching records"/> : resource === "employee" ? <div className="employee-table"><table><thead><tr><th scope="col">Employee</th><th scope="col">Work sites</th><th scope="col">Passport number</th><th scope="col">Passport expiry</th><th scope="col">Permit expiry</th><th scope="col">Status</th><th scope="col">Edit</th></tr></thead><tbody>
        {(matching as Employee[]).map(employee => <tr key={employee.id}><td><button className="record-link" onClick={() => detail(employee.id)}><span className="record-main"><strong>{employee.name}</strong><small>{employee.code} · {employee.phone || employee.email}</small></span></button></td><td>{view.properties.filter(p => employee.propertyIds.includes(p.id)).map(p => p.name).join(", ") || "Unassigned"}</td><td>{employee.passportNumber || "—"}</td><td>{employee.passportExpiry ? prettyDate(employee.passportExpiry) : "—"}</td><td>{employee.permitExpiry ? prettyDate(employee.permitExpiry) : "—"}</td><td><Badge status={employee.active ? "Active" : "Inactive"}/></td><td><Button aria-label={"Edit " + employee.name} variant="outline" size="icon" onClick={() => edit({ resource, record: employee })}><PencilLine size={16}/></Button></td></tr>)}
        </tbody></table></div> : matching.map(row => <div className="record-row management-row" key={row.id}><button className="record-link" onClick={() => detail(row.id)}><span className="record-icon"><Building2 size={18}/></span><span className="record-main"><strong>{row.name}</strong><small>{subtitle(row)}</small></span></button><Badge status={row.active ? "Active" : "Inactive"}/><Button aria-label={"Edit " + row.name} variant="outline" size="icon" onClick={() => edit({ resource, record: row })}><PencilLine size={16}/></Button></div>)}
    </div></Panel>
  </>;
}

export function RecordDetail({ resource, recordId, view, edit, back, onTask, onComplaint, detail, preview }: { resource: Exclude<Resource, "schedule" | "oneTime">; recordId: string; view: View; edit: (editor: Editor) => void; back: () => void; onTask: (id: string) => void; onComplaint: (id: string) => void; detail: (page: string, id: string) => void; preview: (role: "worker" | "client", id: string) => void }) {
  const record = (view[collection[resource]] as RecordData[]).find(r => r.id === recordId);
  if (!record) return <><Button variant="ghost" onClick={back}>Back to records</Button><Empty title="Record unavailable"/></>;
  const linkedProperties = view.properties.filter(p => ("propertyIds" in record && record.propertyIds.includes(p.id)) || ("clientId" in record && p.contractId === record.id) || p.categoryId === record.id || p.id === record.id || ("contact" in record && view.contracts.some(c => c.id === p.contractId && c.clientId === record.id)) || ("propertyId" in record && p.id === record.propertyId));
  const sites = new Set(linkedProperties.map(p => p.id));
  const tasks = view.tasks.filter(t => resource === "employee" ? t.employeeId === record.id : resource === "area" ? t.areaId === record.id : sites.has(t.propertyId));
  const complaints = view.complaints.filter(c => resource === "employee" ? c.employeeId === record.id : resource === "area" ? c.areaId === record.id : sites.has(c.propertyId));
  const assigned = view.employees.filter(e => resource === "property" ? e.propertyIds.includes(record.id) : resource === "area" ? e.areaIds.includes(record.id) : false);
  const areas = view.areas.filter(a => resource === "employee" && "areaIds" in record ? record.areaIds.includes(a.id) : resource === "area" ? a.id === record.id : sites.has(a.propertyId));
  const schedules = view.schedules.filter(s => resource === "employee" ? s.employeeId === record.id : areas.some(a => a.id === s.areaId));
  const contract = "contractId" in record ? view.contracts.find(c => c.id === record.contractId) : undefined;
  const client = contract && view.clients.find(c => c.id === contract.clientId);
  const completed = tasks.filter(t => t.status === "Completed").length;
  const rejected = view.submissions.filter(s => s.review?.status === "Rejected" && (resource === "employee" ? s.employeeId === record.id : tasks.some(t => t.id === s.taskId)));
  return <>
    <Button variant="ghost" size="sm" onClick={back}>Back to records</Button>
    <PageHeading title={record.name} description={[resource === "employee" && "code" in record ? record.code : names[resource], "contact" in record ? record.contact : "", "email" in record ? record.email : "", "phone" in record ? record.phone : ""].filter(Boolean).join(" · ")} actions={<><Badge status={record.active ? "Active" : "Inactive"}/><Button variant="outline" onClick={() => edit({ resource, record })}><PencilLine size={17}/> Edit {names[resource]}</Button>{record.active && (resource === "employee" || resource === "client") && <Button variant="outline" onClick={() => preview(resource === "employee" ? "worker" : "client", record.id)}>Explore {resource === "employee" ? "worker" : "client"} portal</Button>}</>}/>
    {"code" in record && <><Portrait photo={record.portrait} name={record.name}/>
      <Panel title="Work documents"><div className="panel-body"><dl><dt>Passport number</dt><dd>{record.passportNumber || "—"}</dd><dt>Passport expiry</dt><dd>{record.passportExpiry ? prettyDate(record.passportExpiry) : "—"}</dd><dt>Permit expiry</dt><dd>{record.permitExpiry ? prettyDate(record.permitExpiry) : "—"}</dd></dl></div></Panel>
    </>}
    {contract && <Panel title="Contract and site contact"><p className="panel-text">{client?.name} · {contract.name} · {prettyDate(contract.start)} to {prettyDate(contract.end)}</p><p className="panel-text">{(record as Property).address} · Contact {(record as Property).contact}</p></Panel>}
    {!!linkedProperties.length && <Panel title="Properties" action={resource === "property" && <Button variant="outline" size="sm" onClick={() => edit({ resource: "area", propertyId: record.id })}><Plus size={16}/> Add cleaning area</Button>}><div className="panel-body stack">
      {linkedProperties.map(p => <div key={p.id} className="stack">{resource !== "property" && <Button variant="ghost" className="self-start" onClick={() => detail("properties", p.id)}>{p.name}</Button>}
        {areas.filter(a => a.propertyId === p.id).map(a => <button className="record-row" key={a.id} onClick={() => detail("areas", a.id)}><span className="record-main"><strong>{areaLabel(a)}</strong><small>{a.instructions}</small></span><Badge status={a.active ? "Active" : "Inactive"}/></button>)}</div>)}
    </div></Panel>}
    {!!assigned.length && <Panel title="Assigned employees"><div className="panel-body">{assigned.map(e => <button className="record-row" key={e.id} onClick={() => detail("employees", e.id)}><span className="record-main"><strong>{e.name}</strong><small>{e.code}</small></span></button>)}</div></Panel>}
    <Panel title="Duty roster"><div className="panel-body">{schedules.length ? schedules.map(s => <button key={s.id} className="record-row" onClick={() => edit({ resource: "schedule", record: s })}><span className="record-main"><strong>{s.name}</strong><small>{s.periods.map(p => p.start + "–" + p.end).join(" · ")}</small></span><Badge status={s.active ? "Active" : "Inactive"}/></button>) : <Empty title="No recurring schedules"/>}</div></Panel>
    <Panel title="Cleaning history" description={completed + " verified · " + rejected.length + " rejected submissions"}><TaskRows tasks={tasks.filter(t => t.start <= view.now).sort((a, b) => b.start.localeCompare(a.start))} view={view} onTask={onTask}/></Panel>
    <Panel title="Related complaints"><div className="panel-body">{complaints.length ? complaints.map(c => <button key={c.id} className="record-row" onClick={() => onComplaint(c.id)}><span className="record-main"><strong>{c.category}</strong><small>{prettyDate(c.created)}</small></span><Badge status={c.status}/></button>) : <Empty title="No related complaints"/>}</div></Panel>
  </>;
}

export function Tasks({ view, day, property, setDay, setProperty, initial, approvals, onTask }: { view: View; day: string; property: string; setDay: (day: string) => void; setProperty: (property: string) => void; initial?: string; approvals?: boolean; onTask: (id: string) => void }) {
  const [status, setStatus] = useState(initial ?? "");
  const [building, setBuilding] = useState("");
  const [floor, setFloor] = useState("");
  const [area, setArea] = useState("");
  const [employee, setEmployee] = useState("");
  const worker = view.session.role === "worker";
  const filteredAreas = view.areas.filter(a => (!property || a.propertyId === property) && (!building || a.building === building) && (!floor || a.floor === floor));
  const tasks = view.tasks.filter(t => (!day || dateKey(t.start) === day) && (!property || t.propertyId === property) && (!building || t.building === building) && (!floor || t.floor === floor) && (!area || t.areaId === area) && (!employee || t.employeeId === employee) && (approvals ? t.status === "Pending Approval" : !status || (status === "Overdue" ? t.overdue : t.status === status))).sort((a, b) => approvals ? b.history.at(-1)!.at.localeCompare(a.history.at(-1)!.at) : b.start.localeCompare(a.start));
  return <>
    <PageHeading title={approvals ? "Approval queue" : worker ? "My tasks" : "Cleaning tasks"} description={approvals ? "Review submitted cleaning evidence and request corrective work when needed." : "Inspect cleaning duties, their status and available evidence."}/>
    <Panel title={approvals ? "Awaiting review" : "Cleaning records"} description={tasks.length + (tasks.length === 1 ? " task" : " tasks")}><div className="panel-body filters">
      <label className="control"><CalendarDays size={16}/><input type="date" aria-label="Task date" value={day} onChange={e => setDay(e.target.value)}/></label>
      <select aria-label="Property filter" value={property} onChange={e => { setProperty(e.target.value); setBuilding(""); setFloor(""); setArea(""); }}><option value="">All properties</option>{selectOptions(view.properties)}</select>
      {!approvals && <><select aria-label="Task status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{[...statuses, "Overdue"].filter(s => !["Pending Approval", "Verified", "Rejected"].includes(s) && (view.session.role !== "client" || s !== "Correction Required")).map(s => <option key={s}>{s}</option>)}</select>
        {!worker && <>
          <select aria-label="Building filter" value={building} onChange={e => { setBuilding(e.target.value); setFloor(""); setArea(""); }}><option value="">All buildings</option>{[...new Set(view.areas.filter(a => !property || a.propertyId === property).map(a => a.building))].filter(Boolean).map(b => <option key={b}>{b}</option>)}</select>
          <select aria-label="Floor filter" value={floor} onChange={e => { setFloor(e.target.value); setArea(""); }}><option value="">All floors</option>{[...new Set(view.areas.filter(a => (!property || a.propertyId === property) && (!building || a.building === building)).map(a => a.floor))].filter(Boolean).map(f => <option key={f}>{f}</option>)}</select>
          <select aria-label="Cleaning area filter" value={area} onChange={e => setArea(e.target.value)}><option value="">All areas</option>{selectOptions(filteredAreas)}</select>
          {view.employees.length > 0 && <select aria-label="Employee filter" value={employee} onChange={e => setEmployee(e.target.value)}><option value="">All workers</option>{selectOptions(view.employees)}</select>}
        </>}
      </>}
      <Button variant="ghost" size="sm" onClick={() => { setDay(""); setProperty(""); setStatus(""); setBuilding(""); setFloor(""); setArea(""); setEmployee(""); }}>Clear filters</Button>
    </div>{worker ? <div className="panel-body"><WorkerCards tasks={tasks} onTask={onTask}/></div> : <TaskRows view={view} tasks={tasks} onTask={onTask}/>}</Panel>
  </>;
}

export function Roster({ view, edit, action, onTask, busy }: { view: View; edit: (editor: Editor) => void; action: ActionFn; onTask: (id: string) => void; busy: boolean }) {
  const [day, setDay] = useState(dateFrom(view));
  const [range, setRange] = useState("Daily");
  const [worker, setWorker] = useState("");
  const [property, setProperty] = useState("");
  const admin = view.session.role === "admin";
  const days = Array.from({ length: range === "Daily" ? 1 : range === "Weekly" ? 7 : 14 }, (_, i) => addDays(day, i));
  const matching = view.tasks.filter(t => days.includes(dateKey(t.start)) && (!worker || worker === t.employeeId) && (!property || property === t.propertyId)).sort((a, b) => a.start.localeCompare(b.start));
  const schedules = view.schedules.filter(s => (!worker || worker === s.employeeId) && (!property || view.areas.find(a => a.id === s.areaId)?.propertyId === property));
  return <>
    <PageHeading title={view.session.role === "worker" ? "My schedule" : "Duty roster"} description="Cleaning sessions and recurring assignments in Malaysia time." actions={admin && <><Button variant="outline" onClick={() => edit({ resource: "oneTime" })}><Plus size={17}/> One-time task</Button><Button onClick={() => edit({ resource: "schedule" })}><Plus size={18}/> New schedule</Button></>}/>
    <Panel title="Cleaning calendar"><div className="panel-body filters">
      <div className="segmented">{["Daily", "Weekly", "Calendar"].map(item => <button className={range === item ? "selected" : ""} key={item} onClick={() => setRange(item)}>{item}</button>)}</div>
      <input aria-label="Roster start date" type="date" value={day} onChange={e => { if (e.target.value) setDay(e.target.value); }}/>
      <select aria-label="Roster property" value={property} onChange={e => setProperty(e.target.value)}><option value="">All properties</option>{selectOptions(view.properties)}</select>
      {view.session.role !== "worker" && <select aria-label="Roster employee" value={worker} onChange={e => setWorker(e.target.value)}><option value="">All workers</option>{selectOptions(view.employees)}</select>}
    </div>
    {range === "Calendar" ? <div className="calendar panel-body">{days.map(current => <div key={current} className="calendar-day"><strong>{prettyDate(current, true).split(",")[0]} {current.slice(-2)}</strong>{matching.filter(t => dateKey(t.start) === current).map(t => <button key={t.id} onClick={() => onTask(t.id)}>{localTime(t.start)} {t.name}</button>)}</div>)}</div>
      : days.map(current => <div key={current}><div className="day-heading">{prettyDate(current, true)}</div><TaskRows tasks={matching.filter(t => dateKey(t.start) === current)} view={view} onTask={onTask}/></div>)}</Panel>
    {admin && <Panel title="Recurring schedule templates" description="Edit or pause future sessions. Past tasks retain their original details." action={<Button variant="outline" size="sm" disabled={busy} onClick={() => action("generate")}>Generate next 14 days</Button>}><div className="panel-body">
      {schedules.length ? schedules.map(s => {
        const a = view.areas.find(item => item.id === s.areaId);
        return <div className="record-row management-row" key={s.id}><button className="record-link" onClick={() => edit({ resource: "schedule", record: s })}><span className="record-icon"><ClipboardList size={18}/></span><span className="record-main"><strong>{s.name}</strong><small>{a && areaLabel(a)} · {view.employees.find(e => e.id === s.employeeId)?.name}</small><small>{s.days.map(d => weekdays[d]).join(", ")} · {s.periods.map(p => p.start + "–" + p.end).join(" / ")}</small></span></button><Badge status={s.active ? "Active" : "Paused"}/><Button variant="outline" size="sm" disabled={busy} onClick={() => action("schedule", { ...s, active: !s.active })}>{s.active ? "Pause" : "Resume"}</Button></div>;
      }) : <Empty title="No recurring schedules match"/>}
    </div></Panel>}
  </>;
}
