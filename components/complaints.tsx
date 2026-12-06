"use client";

import { useState } from "react";
import { Building2, ClipboardList, MessageSquareWarning, Plus } from "lucide-react";
import { areaLabel, complaintCategories, complaintStatuses, dateKey, localTime, openComplaint, prettyDate, type Capture, type Complaint, type View, type VoiceInput } from "@/lib/model";
import { Badge, Empty, Field, PageHeading, Panel, PhotoEvidence, Privacy, type ActionFn } from "./common";
import { CameraCapture } from "./task-detail";
import { VoiceNotes, VoiceRecorder } from "./voice-notes";
import { Button } from "./ui/button";

export function Complaints({ view, property, initial, onCreate, onComplaint }: { view: View; property: string; initial?: string; onCreate: () => void; onComplaint: (id: string) => void }) {
  const [status, setStatus] = useState(initial === "Open issues" ? initial : "");
  const [site, setSite] = useState(property);
  const client = view.session.role === "client";
  const items = view.complaints.filter(c => (!site || c.propertyId === site) && (!status || (status === "Open issues" ? openComplaint(c) : c.status === status)));
  return <>
    <PageHeading title={client ? "My complaints" : "Complaints"} description={client ? "Report cleaning issues and follow their progress." : "Review client and internal complaints and assign follow-up."} actions={<Button onClick={onCreate}><Plus size={18}/> Report an issue</Button>}/>
    <Panel title="Complaint records" description={items.length + " records"}><div className="panel-body">
      <div className="filters record-filters">
        <select aria-label="Complaint property" value={site} onChange={e => setSite(e.target.value)}><option value="">All properties</option>{view.properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select aria-label="Complaint status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option><option>Open issues</option>{complaintStatuses.map(s => <option key={s}>{s}</option>)}</select>
      </div>
      {items.length ? items.map(c => <button className="record-row" key={c.id} onClick={() => onComplaint(c.id)}><span className="record-icon amber"><MessageSquareWarning size={18}/></span><span className="record-main"><strong>{c.category}</strong><small>{view.properties.find(p => p.id === c.propertyId)?.name} · {prettyDate(c.created)}</small></span><Badge status={c.status}/></button>) : <Empty title="No complaints in this view"/>}
    </div></Panel>
  </>;
}

export function ComplaintForm({ view, action, busy, close }: { view: View; action: ActionFn; busy: boolean; close: () => void }) {
  const [property, setProperty] = useState("");
  const [building, setBuilding] = useState("");
  const [floor, setFloor] = useState("");
  const [areaId, setAreaId] = useState("");
  const [photo, setPhoto] = useState<Capture>();
  const [voice, setVoice] = useState<VoiceInput>();
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [camera, setCamera] = useState(false);
  const areas = view.areas.filter(a => a.propertyId === property && a.active);
  const location = areas.find(a => a.id === areaId);
  const floors = areas.filter(a => !building || a.building === building);
  return <form className="form-grid" onSubmit={async e => {
    e.preventDefault();
    if (recording) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (photo || voice) setProgress(0);
    const result = await action("complaint", { ...data, areaId, taskId: data.taskId || undefined, photo, voice }, photo || voice ? setProgress : undefined);
    setProgress(undefined);
    if (result) close();
  }}>
    <Field label="Property" wide><select required value={property} onChange={e => { setProperty(e.target.value); setBuilding(""); setFloor(""); setAreaId(""); }}><option value="">Choose a property</option>{view.properties.filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
    {areas.some(a => a.building) && <Field label="Building"><select value={building} onChange={e => { setBuilding(e.target.value); setFloor(""); setAreaId(""); }}><option value="">All buildings</option>{[...new Set(areas.map(a => a.building))].filter(Boolean).map(b => <option key={b}>{b}</option>)}</select></Field>}
    {floors.some(a => a.floor) && <Field label="Floor"><select value={floor} onChange={e => { setFloor(e.target.value); setAreaId(""); }}><option value="">All floors</option>{[...new Set(floors.map(a => a.floor))].filter(Boolean).map(f => <option key={f}>{f}</option>)}</select></Field>}
    <Field label="Cleaning area" wide><select required value={areaId} onChange={e => setAreaId(e.target.value)}><option value="">Choose an area</option>{floors.filter(a => !floor || a.floor === floor).map(a => <option key={a.id} value={a.id}>{areaLabel(a)}</option>)}</select></Field>
    <Field label="Complaint category"><select name="category" required><option value="">Choose a category</option>{complaintCategories.map(c => <option key={c}>{c}</option>)}</select></Field>
    <Field label="Related task (optional)"><select key={areaId} name="taskId" defaultValue=""><option value="">Find the most recent task</option>{view.tasks.filter(t => t.areaId === areaId && t.start <= view.now).sort((a, b) => b.start.localeCompare(a.start)).map(t => <option key={t.id} value={t.id}>{prettyDate(t.start)} · {localTime(t.start)} {t.name}</option>)}</select></Field>
    <Field label="Describe the issue" wide><textarea required name="description" maxLength={2000} placeholder="Tell us what needs attention."/></Field>
    <div className="wide"><VoiceRecorder value={voice} onChange={setVoice} onRecordingChange={setRecording} disabled={busy}/></div>
    <div className="wide stack">{camera ? <><Privacy sensitive={location?.sensitive}/><CameraCapture label="Capture complaint photo" value={photo} onChange={setPhoto}/></> : <Button variant="outline" onClick={() => setCamera(true)}>Add a photo (optional)</Button>}</div>
    <div className="form-actions wide"><Button variant="outline" onClick={close}>Cancel</Button><Button type="submit" disabled={busy || recording}>{progress !== undefined ? "Sending · " + progress + "%" : busy ? "Sending…" : "Submit complaint"}</Button></div>
  </form>;
}

export function ComplaintDetail({ complaint, view, action, busy, back, onTask }: { complaint: Complaint; view: View; action: ActionFn; busy: boolean; back: () => void; onTask: (id: string) => void }) {
  const admin = view.session.role === "admin" || view.session.role === "supervisor";
  const area = view.areas.find(a => a.id === complaint.areaId);
  const site = view.properties.find(p => p.id === complaint.propertyId);
  const employee = view.employees.find(e => e.id === complaint.employeeId);
  const task = view.tasks.find(t => t.id === complaint.taskId);
  const correction = view.tasks.find(t => t.id === complaint.correctiveId);
  const evidence = view.submissions.filter(s => s.taskId === complaint.taskId);
  const [associated, setAssociated] = useState(complaint.taskId ?? "");
  const [assignee, setAssignee] = useState(complaint.employeeId ?? "");
  const [voice, setVoice] = useState<VoiceInput>();
  const [recording, setRecording] = useState(false);
  return <>
    <Button variant="ghost" size="sm" onClick={back}>Back to complaints</Button>
    <PageHeading title={complaint.category} description={[site?.name, area && areaLabel(area)].filter(Boolean).join(" · ")} actions={<Badge status={complaint.status}/>}/>
    <Panel title="Reported issue" description={prettyDate(complaint.created) + " · " + localTime(complaint.created) + " MYT"}><div className="panel-body stack"><p>{complaint.description}</p>{!!complaint.photos.length && <PhotoEvidence photos={complaint.photos}/>}
      {!!complaint.voiceNotes?.length && <VoiceNotes notes={complaint.voiceNotes} now={view.now}/>}
    </div></Panel>
    {(task || correction || employee) && <Panel title="Related cleaning"><div className="panel-body stack">
      {admin && employee && <span className="detail-inline"><Building2 size={18}/> Assigned worker: {employee.name}</span>}
      {task && <button className="record-row" onClick={() => onTask(task.id)}><span className="record-icon"><ClipboardList size={17}/></span><span className="record-main"><strong>{task.name}</strong><small>Related duty · {prettyDate(task.start)}</small></span><Badge status={task.status}/></button>}
      {correction && <button className="record-row" onClick={() => onTask(correction.id)}><span className="record-icon"><ClipboardList size={17}/></span><span className="record-main"><strong>{correction.name}</strong><small>Corrective duty · {prettyDate(correction.start)}</small></span><Badge status={correction.status}/></button>}
      {!!evidence.length && <PhotoEvidence photos={evidence.at(-1)!.photos}/>}
    </div></Panel>}
    {admin && <Panel title="Investigation"><form key={complaint.status} className="form-grid panel-body" onSubmit={e => {
      e.preventDefault();
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      void action("investigate", { complaintId: complaint.id, status: fields.status, taskId: associated || undefined, employeeId: assignee || undefined, note: fields.note || undefined });
    }}>
      <Field label="Status" wide><select name="status" defaultValue={complaint.status}>{complaintStatuses.map(s => <option key={s}>{s}</option>)}</select></Field>
      <Field label="Related cleaning task"><select value={associated} onChange={e => {
        setAssociated(e.target.value);
        const linked = view.tasks.find(t => t.id === e.target.value);
        if (linked) setAssignee(linked.employeeId);
      }}><option value="">Keep current association</option>{view.tasks.filter(t => t.areaId === complaint.areaId).map(t => <option value={t.id} key={t.id}>{t.name} · {prettyDate(t.start)} {localTime(t.start)}</option>)}</select></Field>
      <Field label="Related employee"><select value={assignee} onChange={e => setAssignee(e.target.value)}><option value="">Keep current employee</option>{view.employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
      <Field label="Internal investigation note" wide><textarea name="note" maxLength={2000}/></Field>
      <div className="wide"><Button type="submit" disabled={busy}>Save investigation</Button></div>
    </form></Panel>}
    {admin && openComplaint(complaint) && (!correction || correction.status === "Cancelled") && <Panel title="Assign corrective cleaning" description="The worker receives a separate duty and submits new evidence."><form className="form-grid panel-body" onSubmit={async e => {
      e.preventDefault();
      if (recording) return;
      const saved = await action("correct", { ...Object.fromEntries(new FormData(e.currentTarget)), complaintId: complaint.id, voice });
      if (saved) setVoice(undefined);
    }}>
      <Field label="Assigned worker"><select name="employeeId" required defaultValue={employee?.id ?? ""}><option value="">Select a worker</option>{view.employees.filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
      <Field label="Date"><input name="day" type="date" required defaultValue={dateKey(view.now)} min={dateKey(view.now)}/></Field>
      <Field label="Start time"><input name="start" type="time" required defaultValue={localTime(view.now)}/></Field>
      <Field label="Deadline"><input name="end" type="time" required defaultValue="17:00"/></Field>
      <Field label="Corrective instructions" wide><textarea name="instructions" required maxLength={2000} defaultValue={complaint.description}/></Field>
      <div className="wide"><VoiceRecorder value={voice} onChange={setVoice} onRecordingChange={setRecording} disabled={busy}/></div>
      <div className="wide"><Button type="submit" disabled={busy || recording}>Assign corrective task</Button></div>
    </form></Panel>}
    {admin && correction && correction.status !== "Cancelled" && openComplaint(complaint) && <Panel title="Voice instructions for the worker"><div className="panel-body stack">
      <VoiceRecorder value={voice} onChange={setVoice} onRecordingChange={setRecording} disabled={busy}/>
      {voice && <Button disabled={busy || recording} onClick={async () => {
        if (await action("complaintVoice", { complaintId: complaint.id, voice })) setVoice(undefined);
      }}>Send voice instructions</Button>}
    </div></Panel>}
    <Panel title="Complaint timeline"><div className="panel-body"><ol className="timeline">{complaint.history.slice().reverse().map((entry, i) => <li key={i}><strong>{entry.label}</strong><small>{prettyDate(entry.at)} · {localTime(entry.at)} MYT</small>{entry.note && <p>{entry.note}</p>}</li>)}</ol></div></Panel>
  </>;
}
