"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Camera, CircleCheck, Clock3, ListChecks, MapPin, Play, RotateCcw, Send, ShieldCheck, Sparkles, X } from "lucide-react";
import { dateKey, isOpen, localTime, prettyDate, type Capture, type Task, type View } from "@/lib/model";
import { en } from "@/lib/messages";
import { Badge, Empty, Field, PageHeading, Panel, PhotoEvidence, type ActionFn } from "./common";
import { Button } from "./ui/button";
import { VoiceNotes } from "./voice-notes";

export function CameraCapture({ label, sample, value, onChange, simple = false }: { label: string; sample?: "before" | "after"; value?: Capture; onChange: (value?: Capture) => void; simple?: boolean }) {
  const [streaming, setStreaming] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      stream.current?.getTracks().forEach(track => track.stop());
    };
  }, []);
  useEffect(() => {
    if (streaming && video.current) video.current.srcObject = stream.current;
  }, [streaming]);
  function stop() {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    setStreaming(false);
  }
  async function open() {
    setError("");
    setOpening(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access requires HTTPS or localhost.");
      const result = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      if (!live.current) { result.getTracks().forEach(track => track.stop()); return; }
      stream.current = result;
      setStreaming(true);
    } catch (exception) {
      setError(exception instanceof DOMException && exception.name === "NotAllowedError" ? "Camera permission was denied. Allow camera access in your browser and try again." : exception instanceof DOMException ? "A camera is unavailable. Check your device and try again." : (exception as Error).message);
    } finally { setOpening(false); }
  }
  function take() {
    const frame = video.current;
    if (!frame?.videoWidth) {
      setError("The camera is still loading. Try again in a moment.");
      return;
    }
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(frame.videoWidth, frame.videoHeight));
    canvas.width = Math.round(frame.videoWidth * scale);
    canvas.height = Math.round(frame.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) { setError("The camera frame could not be read."); return; }
    context.drawImage(frame, 0, 0, canvas.width, canvas.height);
    onChange({ data: canvas.toDataURL("image/jpeg", .73), captured: new Date().toISOString() });
    setError("");
    stop();
  }
  return <section className={simple ? "capture worker-capture" : "capture"}>
    {value ? <><Image unoptimized src={value.data.startsWith("sample:") ? "/brand/" + (sample === "before" ? "lobby.webp" : "atrium.webp") : value.data} alt={value.data.startsWith("sample:") ? "Simulated evidence preview" : "Captured evidence preview"} width={620} height={350}/><div className="actions"><span className="saved-photo"><CircleCheck size={17}/>{value.data.startsWith("sample:") ? "Sample photo ready" : "Photo ready"}</span><Button variant="outline" size="sm" onClick={() => onChange(undefined)}><RotateCcw size={15}/> Retake</Button></div></>
      : streaming ? <><video ref={video} autoPlay playsInline muted aria-label="Camera preview"/><div className="actions"><Button onClick={take}><Camera size={19}/> Take photo</Button><Button variant="outline" onClick={stop}><X size={17}/> Close camera</Button></div></>
        : <div className="capture-empty">{!simple && <Camera size={27}/>}<div className="actions"><Button variant={simple ? "default" : "outline"} onClick={open} disabled={opening}><Camera size={simple ? 24 : 17} aria-hidden="true"/>{opening ? "Opening camera…" : label}</Button>{sample && <Button variant="ghost" onClick={() => { setError(""); onChange({ data: "sample:" + sample, captured: new Date().toISOString() }); }}>Use sample photo</Button>}</div></div>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

const workerSteps = [
  { label: "Before", icon: Camera }, { label: "Clean", icon: Sparkles },
  { label: "After", icon: Camera }, { label: "Send", icon: Send },
];
export function WorkerTaskDetail({ task, view, action, busy, back, onJobs, next }: {
  task: Task; view: View; action: ActionFn; busy: boolean; back: () => void; onJobs: () => void; next?: () => void;
}) {
  const [before, setBefore] = useState<Capture>();
  const [after, setAfter] = useState<Capture>();
  const [progress, setProgress] = useState<number>();
  const active = ["Available", "Correction Required", "Rejected", "In Progress"].includes(task.status);
  const working = task.status === "In Progress";
  const done = task.status === "Completed";
  const savedBefore = task.beforeDraft && !task.beforeDraft.expired ? task.beforeDraft : undefined;
  const hasBefore = !!(before || savedBefore);
  const stage = !hasBefore ? 0 : !working ? 1 : after ? 3 : 2;
  const photos = view.submissions.filter(submission => submission.taskId === task.id).at(-1)?.photos;
  const voiceNotes = view.complaints.find(complaint => complaint.id === task.complaintId && complaint.correctiveId === task.id)?.voiceNotes;
  async function submit() {
    if (!after || !hasBefore) return;
    setProgress(0);
    if (await action("submit", { taskId: task.id, before: savedBefore ? undefined : before, after }, setProgress)) {
      setBefore(undefined);
      setAfter(undefined);
    }
    setProgress(undefined);
  }
  return <>
    <Button className="worker-back" variant="outline" onClick={back}><ArrowLeft size={20} aria-hidden="true"/> Back</Button>
    <header className="worker-job-header">
      <h1>{task.name}</h1>
      <p><MapPin size={19} aria-hidden="true"/>{[task.location, task.building, task.floor, task.areaName].filter(Boolean).join(" · ")}</p>
      <p><Clock3 size={19} aria-hidden="true"/>{prettyDate(task.start)} · {localTime(task.start)}–{localTime(task.end)}</p>
    </header>
    {task.feedback && <div className="callout warning"><ShieldCheck size={20} aria-hidden="true"/><div><strong>Fix needed</strong><p>{task.feedback}</p></div></div>}
    {!!voiceNotes?.length && <Panel title="Listen to the issue"><div className="panel-body"><VoiceNotes notes={voiceNotes} now={view.now}/></div></Panel>}
    {done ? <section className="worker-step-card worker-finished">
      <CircleCheck size={54} aria-hidden="true"/><h2>Job done!</h2>
      <Button className="worker-action" onClick={next ?? onJobs}>{next ? <ArrowRight aria-hidden="true"/> : <ListChecks aria-hidden="true"/>}{next ? "Next job" : "Back to jobs"}</Button>
    </section> : active ? <>
      <ol className="worker-steps" aria-label="Job steps">{workerSteps.map(({ label, icon: Icon }, index) =>
        <li key={label} aria-current={index === stage ? "step" : undefined} className={index < stage ? "step-done" : undefined}>
          <span>{index < stage ? <CircleCheck aria-hidden="true"/> : <Icon aria-hidden="true"/>}</span>{label}
        </li>)}</ol>
      <section className="worker-step-card">
        <h2 aria-live="polite">{["Before photo", "Clean the area", "After photo", "Send photos"][stage]}</h2>
        {(stage === 0 || stage === 2) && <p className="worker-photo-safety"><ShieldCheck size={18} aria-hidden="true"/>{task.sensitive ? "Make sure the room is empty first." : "Keep people out of the photo."}</p>}
        {(stage === 0 || stage === 1) && <CameraCapture simple label={en.before} sample="before" value={before} onChange={setBefore}/>}
        {stage === 1 && <Button className="worker-action" disabled={busy} onClick={() => action("start", { taskId: task.id, before })}><Play aria-hidden="true"/>{busy ? "Saving…" : "Begin cleaning"}</Button>}
        {(stage === 2 || stage === 3) && <CameraCapture simple label={en.after} sample="after" value={after} onChange={setAfter}/>}
        {stage === 3 && <Button className="worker-action" disabled={busy} onClick={submit}><Send aria-hidden="true"/>{progress === undefined ? en.submit : "Saving…"}</Button>}
        {progress !== undefined && <progress aria-label="Saving photos" max={100} value={progress}/>}
      </section>
      {savedBefore && <details className="worker-details"><summary>Before photo saved</summary><PhotoEvidence photos={[savedBefore]}/></details>}
    </> : <Panel title={task.status === "Scheduled" ? "Starts later" : task.status}/>}
    {task.instructions && <details className="worker-details"><summary>Cleaning instructions</summary><p>{task.instructions}</p></details>}
    {done && photos?.length ? <details className="worker-details"><summary>Job photos</summary><PhotoEvidence photos={photos}/></details> : null}
  </>;
}

export function TaskDetail({ task, view, action, busy, back }: { task: Task; view: View; action: ActionFn; busy: boolean; back: () => void }) {
  const [feedback, setFeedback] = useState("");
  const [flagging, setFlagging] = useState(false);
  const [manage, setManage] = useState(false);
  const [reason, setReason] = useState("");
  const [employee, setEmployee] = useState(task.employeeId);
  const admin = view.session.role === "admin";
  const supervisor = view.session.role === "supervisor";
  const submissions = view.submissions.filter(s => s.taskId === task.id).slice().reverse();
  const workerRecord = view.employees.find(e => e.id === task.employeeId);
  return <>
    <Button variant="ghost" size="sm" onClick={back}>Back to list</Button>
    <PageHeading title={task.name} description={[task.location, task.building, task.floor, task.areaName].filter(Boolean).join(" · ")}
      actions={<>{task.overdue && <Badge status="Overdue"/>}<Badge status={task.status}/></>}/>
    <div className="detail-meta">
      <div><Clock3 size={18}/><span><strong>Cleaning period</strong><small>{prettyDate(task.start)} · {localTime(task.start)}–{localTime(task.end)} MYT</small></span></div>
      {workerRecord && <div><ShieldCheck size={18}/><span><strong>Assigned worker</strong><small>{workerRecord.name} · {workerRecord.code}</small></span></div>}
      <div><MapPin size={18}/><span><strong>Cleaning area</strong><small>{task.areaName}</small></span></div>
    </div>
    {task.instructions && <Panel title="Cleaning instructions"><p className="panel-text">{task.instructions}</p></Panel>}
    {task.feedback && (admin || supervisor) && <div className="callout warning"><ShieldCheck size={19}/><div><strong>Corrective instructions</strong><p>{task.feedback}</p></div></div>}
    {submissions.length > 0 && <Panel title={admin || supervisor ? "Submission history" : "Cleaning evidence"} description="Photographs are retained for one calendar month. Sample photos are illustrative."><div className="panel-body stack">{submissions.map((submission, index) => <div className="submission" key={submission.id}>
      <div className="spread submission-heading"><div><strong>{view.session.role === "client" ? "Cleaning evidence" : "Attempt " + (submissions.length - index)}</strong><small>{prettyDate(submission.submitted)} · {localTime(submission.submitted)} MYT</small></div><Badge status={submission.lateMinutes ? submission.lateMinutes + " min late" : "On time"}/>{submission.review?.status === "Rejected" && <Badge status="Correction Required"/>}</div>
      <PhotoEvidence photos={submission.photos}/>
      {submission.review?.feedback && <p className="panel-text">{submission.review.feedback}</p>}
    </div>)}</div></Panel>}
    {admin && task.status === "Completed" && <Panel title="Admin acknowledgement" action={task.acknowledgedAt ? <Badge status="Acknowledged"/> : <Button variant="outline" disabled={busy} onClick={() => action("acknowledge", { taskId: task.id })}>Acknowledge evidence</Button>}/>}
    {supervisor && task.status === "Completed" && submissions.length > 0 && <Panel title="Site inspection" description="Flag a duty when follow-up is needed."><div className="panel-body stack">
      {flagging && <Field label="Corrective feedback"><textarea value={feedback} maxLength={2000} onChange={e => setFeedback(e.target.value)} placeholder="Explain what needs to be cleaned and photographed again."/></Field>}
      <div className="actions"><Button variant="danger" disabled={busy || flagging && !feedback.trim()} onClick={() => {
          if (!flagging) setFlagging(true);
          else void action("flag", { taskId: task.id, feedback });
        }}>{flagging ? "Send corrective instructions" : "Flag a cleaning issue"}</Button>
        {flagging && <Button variant="ghost" onClick={() => setFlagging(false)}>Cancel</Button>}</div>
    </div></Panel>}
    {admin && isOpen(task) && <Panel title="Task administration" action={<Button variant="outline" size="sm" onClick={() => setManage(!manage)}>{manage ? "Hide options" : "Manage duty"}</Button>}>{manage && <div className="panel-body stack">
      <form className="inline-form" onSubmit={e => { e.preventDefault(); void action("reassign", { taskId: task.id, employeeId: employee }); }}><Field label="Assigned employee"><select value={employee} onChange={e => setEmployee(e.target.value)}>{view.employees.filter(e => e.active || e.id === task.employeeId).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field><Button variant="outline" disabled={busy || employee === task.employeeId} type="submit">Reassign task</Button></form>
      <form className="inline-form" onSubmit={e => { e.preventDefault(); void action("cancel", { taskId: task.id, reason }); }}><Field label="Cancellation reason"><input value={reason} onChange={e => setReason(e.target.value)} required maxLength={2000}/></Field><Button variant="danger" disabled={busy} type="submit">Cancel task</Button></form>
    </div>}</Panel>}
    {(admin || supervisor) && <Panel title="Task activity"><div className="panel-body">{task.history.length ? <ol className="timeline">{task.history.slice().reverse().map((event, index) => <li key={index}><strong>{event.label}</strong><small>{dateKey(event.at)} · {localTime(event.at)} MYT</small>{event.note && <p>{event.note}</p>}</li>)}</ol> : <Empty title="No activity recorded"/>}</div></Panel>}
  </>;
}
