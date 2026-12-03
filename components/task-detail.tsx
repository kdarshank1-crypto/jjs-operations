"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Camera, CircleCheck, Clock3, MapPin, RotateCcw, ShieldCheck, X } from "lucide-react";
import { dateKey, isOpen, localTime, prettyDate, type Capture, type Task, type View } from "@/lib/model";
import { en } from "@/lib/messages";
import { Badge, Empty, Field, PageHeading, Panel, PhotoEvidence, Privacy, type ActionFn } from "./common";
import { Button } from "./ui/button";

export function CameraCapture({ label, sample, value, onChange }: { label: string; sample?: "before" | "after"; value?: Capture; onChange: (value?: Capture) => void }) {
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
  return <section className="capture">
    {value ? <><Image unoptimized src={value.data.startsWith("sample:") ? "/brand/" + (sample === "before" ? "lobby.webp" : "atrium.webp") : value.data} alt={value.data.startsWith("sample:") ? "Simulated evidence preview" : "Captured evidence preview"} width={620} height={350}/><div className="actions"><span className="saved-photo"><CircleCheck size={17}/>{value.data.startsWith("sample:") ? "Sample photo ready" : "Photo ready"}</span><Button variant="outline" size="sm" onClick={() => onChange(undefined)}><RotateCcw size={15}/> Retake</Button></div></>
      : streaming ? <><video ref={video} autoPlay playsInline muted aria-label="Camera preview"/><div className="actions"><Button onClick={take}><Camera size={19}/> Take photo</Button><Button variant="outline" onClick={stop}><X size={17}/> Close camera</Button></div></>
        : <div className="capture-empty"><Camera size={27}/><div className="actions"><Button variant="outline" onClick={open} disabled={opening}><Camera size={17}/>{opening ? "Opening camera…" : label}</Button>{sample && <Button variant="ghost" onClick={() => { setError(""); onChange({ data: "sample:" + sample, captured: new Date().toISOString() }); }}>Use sample photo</Button>}</div></div>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

export function TaskDetail({ task, view, action, busy, back }: { task: Task; view: View; action: ActionFn; busy: boolean; back: () => void }) {
  const [before, setBefore] = useState<Capture>();
  const [after, setAfter] = useState<Capture>();
  const [feedback, setFeedback] = useState("");
  const [rejection, setRejection] = useState(false);
  const [manage, setManage] = useState(false);
  const [reason, setReason] = useState("");
  const [employee, setEmployee] = useState(task.employeeId);
  const [progress, setProgress] = useState<number>();
  const admin = view.session.role === "admin";
  const worker = view.session.role === "worker";
  const ready = ["Available", "Correction Required", "Rejected"].includes(task.status);
  const working = task.status === "In Progress";
  const savedBefore = working && task.beforeDraft && !task.beforeDraft.expired ? task.beforeDraft : undefined;
  const submissions = view.submissions.filter(s => s.taskId === task.id).slice().reverse();
  const workerRecord = view.employees.find(e => e.id === task.employeeId);
  const submit = async () => {
    if ((!before && !savedBefore) || !after) return;
    setProgress(0);
    const ok = await action("submit", { taskId: task.id, before: savedBefore ? undefined : before, after }, setProgress);
    setProgress(undefined);
    if (ok) { setBefore(undefined); setAfter(undefined); }
  };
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
    {task.feedback && (admin || worker) && <div className="callout warning"><ShieldCheck size={19}/><div><strong>Corrective instructions</strong><p>{task.feedback}</p></div></div>}
    {worker && (ready || working) && <Panel title="Cleaning evidence" description="Capture a photo before cleaning and another when the area is ready for review.">
      <div className="panel-body stack">
        <Privacy sensitive={task.sensitive}/>
        <div><h3 className="step-title">Before cleaning</h3>{savedBefore ? <PhotoEvidence photos={[savedBefore]}/> : <CameraCapture label={en.before} sample="before" value={before} onChange={setBefore}/>}</div>
        {ready && <Button onClick={() => action("start", { taskId: task.id, before })} disabled={!before || busy}>{busy ? "Saving before photo…" : "Begin cleaning"}</Button>}
        {working && <><div><h3 className="step-title">After cleaning</h3><CameraCapture label={en.after} sample="after" value={after} onChange={setAfter}/></div>
          <Button onClick={submit} disabled={(!before && !savedBefore) || !after || busy}>{progress === undefined ? en.submit : progress >= 100 ? "Saving evidence…" : "Uploading photos · " + progress + "%"}</Button>
          {progress !== undefined && <progress aria-label="Evidence upload progress" max={100} value={progress}/>}</>}
      </div>
    </Panel>}
    {submissions.length > 0 && <Panel title={admin ? "Submission history" : "Cleaning evidence"} description="Photographs are retained for one calendar month. Sample photos are illustrative."><div className="panel-body stack">{submissions.map((submission, index) => <div className="submission" key={submission.id}>
      <div className="spread submission-heading"><div><strong>{admin || worker ? "Attempt " + (submissions.length - index) : "Verified submission"}</strong><small>{prettyDate(submission.submitted)} · {localTime(submission.submitted)} MYT</small></div><Badge status={submission.lateMinutes ? submission.lateMinutes + " min late" : "On time"}/>{submission.review && <Badge status={submission.review.status}/>}</div>
      <PhotoEvidence photos={submission.photos}/>
      {submission.review?.feedback && <p className="panel-text">{submission.review.feedback}</p>}
    </div>)}</div></Panel>}
    {admin && task.status === "Pending Approval" && <Panel title="Review submission" description="Check both captures and confirm the cleaning outcome."><div className="panel-body stack">
      {rejection && <Field label="Corrective feedback"><textarea value={feedback} maxLength={2000} onChange={e => setFeedback(e.target.value)} placeholder="Explain what needs to be cleaned and photographed again."/></Field>}
      <div className="actions"><Button disabled={busy} onClick={() => action("review", { taskId: task.id, verdict: "Verified" })}><CircleCheck size={18}/> Approve submission</Button>
        <Button variant="danger" disabled={busy || rejection && !feedback.trim()} onClick={() => {
          if (!rejection) setRejection(true);
          else void action("review", { taskId: task.id, verdict: "Rejected", feedback });
        }}>{rejection ? "Send corrective instructions" : "Reject submission"}</Button>
        {rejection && <Button variant="ghost" onClick={() => setRejection(false)}>Cancel rejection</Button>}</div>
    </div></Panel>}
    {admin && isOpen(task) && <Panel title="Task administration" action={<Button variant="outline" size="sm" onClick={() => setManage(!manage)}>{manage ? "Hide options" : "Manage duty"}</Button>}>{manage && <div className="panel-body stack">
      <form className="inline-form" onSubmit={e => { e.preventDefault(); void action("reassign", { taskId: task.id, employeeId: employee }); }}><Field label="Assigned employee"><select value={employee} onChange={e => setEmployee(e.target.value)}>{view.employees.filter(e => e.active || e.id === task.employeeId).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field><Button variant="outline" disabled={busy || employee === task.employeeId} type="submit">Reassign task</Button></form>
      <form className="inline-form" onSubmit={e => { e.preventDefault(); void action("cancel", { taskId: task.id, reason }); }}><Field label="Cancellation reason"><input value={reason} onChange={e => setReason(e.target.value)} required maxLength={2000}/></Field><Button variant="danger" disabled={busy} type="submit">Cancel task</Button></form>
    </div>}</Panel>}
    {(admin || worker) && <Panel title="Task activity"><div className="panel-body">{task.history.length ? <ol className="timeline">{task.history.slice().reverse().map((event, index) => <li key={index}><strong>{event.label}</strong><small>{dateKey(event.at)} · {localTime(event.at)} MYT</small>{event.note && <p>{event.note}</p>}</li>)}</ol> : <Empty title="No activity recorded"/>}</div></Panel>}
  </>;
}
