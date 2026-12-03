import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { addDays, dateKey, expiry, instant, isOpen, openComplaint, type Capture, type Complaint, type DB, type Notice, type Photo, type PhotoKind, type Schedule, type Session, type Task, type TaskStatus, type View } from "./model";
import { makeTask } from "./seed";

export class OperationError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function requireRecord<T>(record: T | undefined | null, message = "Record unavailable."): T {
  if (!record) throw new OperationError(message, 404);
  return record;
}
export const id = () => crypto.randomUUID();
export const propertyClient = (db: DB, propertyId: string) => db.contracts.find(c => c.id === db.properties.find(p => p.id === propertyId)?.contractId)?.clientId;
export const noticesFor = (db: DB, session: Session) => db.notices.filter(n => n.role === session.role && (!n.owner || n.owner === session.id));
export function notify(db: DB, notice: Omit<Notice, "at" | "read">) {
  if (!db.notices.some(existing => existing.id === notice.id)) db.notices.unshift({ ...notice, at: db.now, read: false });
}
export function transition(task: Task, status: TaskStatus, now: string, note?: string) {
  task.status = status;
  task.history.push({ at: now, label: status, note });
}
export function complaintUpdate(db: DB, complaint: Complaint, status: Complaint["status"], note?: string, publicNotice = true) {
  if (complaint.status === status && !note) return;
  complaint.status = status;
  complaint.history.push({ at: db.now, label: status, note });
  if (publicNotice) notify(db, { id: "complaint-update-" + id(), role: "client", owner: complaint.clientId, title: status === "Resolved" ? "Complaint resolved" : "Complaint status updated", detail: complaint.category + " · " + status, complaintId: complaint.id });
}
export function generate(db: DB, days = 13) {
  const today = dateKey(db.now);
  const slots = new Set(db.tasks.filter(t => t.scheduleId).map(t => [t.scheduleId, t.periodId, dateKey(t.start)].join("/")));
  for (const schedule of db.schedules.filter(item => item.active)) {
    const area = db.areas.find(item => item.id === schedule.areaId && item.active);
    const property = db.properties.find(item => item.id === area?.propertyId && item.active);
    const contract = db.contracts.find(item => item.id === property?.contractId && item.active);
    if (!area || !property || !contract || !db.clients.some(c => c.id === contract.clientId && c.active) || !db.employees.some(e => e.id === schedule.employeeId && e.active)) continue;
    for (let offset = 0; offset <= days; offset++) {
      const day = addDays(today, offset);
      const weekday = new Date(day + "T12:00:00Z").getUTCDay();
      if (day < schedule.from || day < contract.start || day > contract.end || !schedule.days.includes(weekday)) continue;
      for (const period of schedule.periods) {
        const slot = [schedule.id, period.id, day].join("/");
        if (slots.has(slot)) continue;
        const task = makeTask(area, property, schedule.employeeId, schedule.name, instant(day, period.start), instant(day, period.end), db.now, schedule.reminders);
        db.tasks.push({ ...task, instructions: schedule.instructions || task.instructions, scheduleId: schedule.id, periodId: period.id });
        slots.add(slot);
      }
    }
  }
}
export function refreshSchedule(db: DB, schedule: Schedule) {
  db.tasks = db.tasks.filter(task => task.scheduleId !== schedule.id || task.start <= db.now || task.status !== "Scheduled");
  generate(db);
}
export function tick(db: DB) {
  const now = Date.parse(db.now);
  for (const task of db.tasks) {
    const start = Date.parse(task.start);
    const deadline = Date.parse(task.end);
    const base = { detail: task.location + " · " + task.areaName, taskId: task.id };
    const worker = { ...base, role: "worker" as const, owner: task.employeeId };
    if (task.status === "Scheduled" && now >= start) transition(task, "Available", db.now);
    if (!isOpen(task)) continue;
    if (now >= start - 15 * 60000 && now < start) notify(db, { ...worker, id: task.id + "-upcoming", title: "Cleaning duty coming up" });
    if (now >= start && now < deadline) notify(db, { ...worker, id: task.id + "-starting", title: "Cleaning duty is available" });
    if (now >= Math.max(start, deadline - task.reminders * 60000) && now < deadline && task.reminders > 0) notify(db, { ...worker, id: task.id + "-reminder", title: "Cleaning deadline approaching" });
    if (now > deadline && !["Rejected", "Correction Required"].includes(task.status)) {
      if (!task.overdue) task.history.push({ at: db.now, label: "Deadline missed" });
      task.overdue = true;
      notify(db, { ...base, role: "admin", id: task.id + "-overdue-admin", title: "Cleaning duty overdue" });
      notify(db, { ...worker, id: task.id + "-overdue", title: "Cleaning duty overdue" });
    }
  }
}
export function taskBySession(db: DB, session: Session, taskId: string) {
  return requireRecord(db.tasks.find(task => task.id === taskId && (session.role === "admin" || (session.role === "worker" ? task.employeeId === session.id : propertyClient(db, task.propertyId) === session.id))));
}
function decodePhoto(base64?: string) {
  if (!base64) return;
  try { return Uint8Array.from(atob(base64), character => character.charCodeAt(0)); }
  catch { return; }
}
export function makePhoto(db: DB, capture: Capture, kind: PhotoKind, parent: string): Photo {
  const sample = capture.data === "sample:before" ? "before" : capture.data === "sample:after" ? "after" : undefined;
  if (sample && (kind === "Complaint" || sample !== kind.toLowerCase())) throw new OperationError("Choose evidence for the correct photo step.");
  const base64 = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(capture.data)?.[1];
  const file = decodePhoto(base64);
  if (!sample && (!file || file.length < 4 || file.length > 2_000_000 || file[0] !== 0xff || file[1] !== 0xd8 || file[2] !== 0xff || file.at(-2) !== 0xff || file.at(-1) !== 0xd9)) throw new OperationError("Capture a valid JPEG under 2 MB.");
  const photoId = id();
  const captured = sample ? db.now : new Date(capture.captured).toISOString();
  const retentionStart = sample ? db.now : new Date().toISOString();
  return { id: photoId, kind, captured, uploaded: sample ? db.now : retentionStart, expires: expiry(retentionStart), bytes: file?.length ?? 78000,
    hash: file ? bytesToHex(sha256(file)) : sample + "-" + photoId,
    path: parent + "/" + photoId + ".jpg", data: file ? capture.data : undefined, sample };
}
export function photoEntries(db: DB) {
  const heldTasks = new Set(db.complaints.filter(openComplaint).flatMap(c => [c.taskId, c.correctiveId]).filter(Boolean));
  return [
    ...db.submissions.flatMap(s => s.photos.map(photo => ({ photo, held: heldTasks.has(s.taskId) }))),
    ...db.complaints.flatMap(c => c.photos.map(photo => ({ photo, held: openComplaint(c) }))),
    ...db.tasks.flatMap(t => t.beforeDraft ? [{ photo: t.beforeDraft, held: heldTasks.has(t.id) }] : []),
  ].map(entry => ({ ...entry, due: !entry.photo.expired && entry.photo.expires <= db.now, held: db.settings.holdComplaints && entry.held }));
}
export function cleanup(db: DB) {
  const due = photoEntries(db).filter(item => item.due);
  const eligible = due.filter(item => !item.held);
  for (const { photo } of eligible) {
    photo.expired = true;
    delete photo.data;
    delete photo.sample;
  }
  db.cleanup.unshift({ at: db.now, count: eligible.length, held: due.length - eligible.length });
}
export function scopedView(db: DB, session: Session, includeLocalEvidence = false): View {
  const admin = session.role === "admin";
  const worker = session.role === "worker";
  const tasks = db.tasks.filter(task => admin || (worker ? task.employeeId === session.id : propertyClient(db, task.propertyId) === session.id));
  const propertyIds = new Set(worker ? [...db.employees.find(e => e.id === session.id)?.propertyIds ?? [], ...tasks.map(t => t.propertyId)] : db.properties.filter(p => admin || propertyClient(db, p.id) === session.id).map(p => p.id));
  const properties = db.properties.filter(p => propertyIds.has(p.id));
  const contracts = db.contracts.filter(c => admin || (!worker && c.clientId === session.id));
  const taskIds = new Set(tasks.map(task => task.id));
  const publicPhoto = ({ data, sample, hash, path, ...photo }: Photo) => {
    void [hash, path];
    return { ...photo, hash: "", path: "", ...(includeLocalEvidence && !photo.expired ? { data, sample } : {}) };
  };
  const storage = admin ? photoEntries(db) : [];
  return {
    session, now: db.now, properties, contracts, tasks: admin || worker ? tasks.map(t => ({
      ...t, beforeDraft: worker && t.beforeDraft ? publicPhoto(t.beforeDraft) : undefined,
    })) : tasks.map(t => ({
      ...t, employeeId: "", feedback: undefined, reminders: 0, history: [], instructions: "",
      beforeDraft: undefined,
      status: t.status === "Rejected" || t.status === "Correction Required" ? "In Progress" : t.status,
    })),
    areas: db.areas.filter(a => propertyIds.has(a.propertyId)).map(a => admin || worker ? a : { ...a, instructions: "", sensitive: false }),
    clients: db.clients.filter(c => admin || (!worker && c.id === session.id)),
    employees: db.employees.filter(e => admin || (worker && e.id === session.id)),
    categories: db.categories.filter(c => admin || properties.some(p => p.categoryId === c.id)),
    schedules: db.schedules.filter(s => admin || (worker && s.employeeId === session.id)).map(s => admin ? s : { ...s, employeeId: session.id }),
    submissions: db.submissions.filter(s => taskIds.has(s.taskId) && (admin || (worker ? s.employeeId === session.id : s.review?.status === "Verified"))).map(s => ({ ...s, employeeId: admin || worker ? s.employeeId : "", photos: s.photos.map(publicPhoto) })),
    complaints: db.complaints.filter(c => admin || (worker ? !!c.correctiveId && c.employeeId === session.id : c.clientId === session.id)).map(c => ({
      ...c, clientId: worker ? "" : c.clientId, employeeId: admin || worker ? c.employeeId : undefined,
      history: admin ? c.history : c.history.map(({ at, label }) => ({ at, label })),
      photos: worker ? [] : c.photos.map(publicPhoto),
    })),
    notices: noticesFor(db, session), attendance: admin ? db.attendance : worker ? db.attendance.filter(a => a.employeeId === session.id) : [],
    cleanup: admin ? db.cleanup : [], settings: admin ? db.settings : { holdComplaints: false, reminder: 0 },
    storage: { count: storage.filter(item => !item.photo.expired).length, bytes: storage.reduce((sum, item) => sum + (item.photo.expired ? 0 : item.photo.bytes), 0), eligible: storage.filter(item => item.due && !item.held).length },
  };
}
export function scopedPhoto(db: DB, session: Session, photoId: string) {
  const view = scopedView(db, session);
  const draftTask = view.tasks.find(t => t.beforeDraft?.id === photoId && !t.beforeDraft?.expired);
  if (draftTask) return requireRecord(db.tasks.find(t => t.id === draftTask.id)?.beforeDraft);
  const found = [...view.submissions, ...view.complaints].some(item => item.photos.some(p => p.id === photoId && !p.expired));
  if (!found) throw new OperationError("Evidence unavailable.", 404);
  return requireRecord([...db.submissions, ...db.complaints].flatMap(item => item.photos).find(photo => photo.id === photoId));
}
