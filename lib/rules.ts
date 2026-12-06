import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { addDays, dateKey, expiry, instant, isOpen, openComplaint, prettyDate, voiceNoteMaxBytes, type Capture, type Complaint, type DB, type Notice, type Photo, type PhotoKind, type Schedule, type Session, type Task, type TaskStatus, type View, type VoiceInput, type VoiceNote } from "./model";
import { makeTask } from "./seed";

export class OperationError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function requireRecord<T>(record: T | undefined | null, message = "Record unavailable."): T {
  if (!record) throw new OperationError(message, 404);
  return record;
}
export const id = () => crypto.randomUUID();
export const isStaff = (session: Session) => session.role === "admin" || session.role === "supervisor";
export const propertyClient = (db: DB, propertyId: string) => db.contracts.find(c => c.id === db.properties.find(p => p.id === propertyId)?.contractId)?.clientId;
export const noticesFor = (db: DB, session: Session) => db.notices.filter(n => n.role === session.role && (!n.owner || n.owner === session.id));
export function notify(db: DB, notice: Omit<Notice, "at" | "read">) {
  if (!db.notices.some(existing => existing.id === notice.id)) db.notices.unshift({ ...notice, at: db.now, read: false });
}
export function syncDocumentReminders(db: DB, clock = db.now) {
  const at = clock > db.now ? clock : db.now;
  const today = dateKey(at);
  const cutoff = addDays(today, 14);
  const recipients = ["admin", "supervisor"] as const;
  const identifiers = new Set<string>();
  const due: Notice[] = [];
  const existing = new Set(db.notices.map(notice => notice.id));
  for (const employee of db.employees) {
    if (!employee.active) continue;
    for (const [kind, expiresOn] of [["passport", employee.passportExpiry], ["permit", employee.permitExpiry]] as const) {
      if (!expiresOn) continue;
      for (const role of recipients) {
        const noticeId = ["document-expiry", employee.id, kind, expiresOn, role].join(":");
        identifiers.add(noticeId);
        if (expiresOn < today || expiresOn > cutoff || existing.has(noticeId)) continue;
        due.push({ id: noticeId, role, at, read: false, title: kind === "passport" ? "Passport expiring" : "Work permit expiring",
          detail: employee.name + " · Expires " + prettyDate(expiresOn), document: { employeeId: employee.id, kind, expiresOn } });
      }
    }
  }
  const current = db.notices.filter(notice => !notice.document || identifiers.has(notice.id));
  if (!due.length && current.length === db.notices.length) return false;
  db.notices = [...due, ...current];
  return true;
}
export function transition(task: Task, status: TaskStatus, now: string, note?: string) {
  task.status = status;
  task.history.push({ at: now, label: status, note });
}
export function complaintUpdate(db: DB, complaint: Complaint, status: Complaint["status"], note?: string, publicNotice = true) {
  if (complaint.status === status && !note) return;
  complaint.status = status;
  complaint.history.push({ at: db.now, label: status, note });
  if (publicNotice && complaint.reportedBy !== "staff") notify(db, { id: "complaint-update-" + id(), role: "client", owner: complaint.clientId, title: status === "Resolved" ? "Complaint resolved" : "Complaint status updated", detail: complaint.category + " · " + status, complaintId: complaint.id });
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
  const replacementDuties = new Set((db.replacements ?? []).flatMap(record => record.taskIds));
  db.tasks = db.tasks.filter(task => task.scheduleId !== schedule.id || task.start <= db.now || task.status !== "Scheduled" || replacementDuties.has(task.id));
  generate(db);
}
export function tick(db: DB) {
  syncDocumentReminders(db);
  purgeVoiceNotes(db);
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
  return requireRecord(db.tasks.find(task => task.id === taskId && (isStaff(session) || (session.role === "worker" ? task.employeeId === session.id : propertyClient(db, task.propertyId) === session.id))));
}
function decodeBase64(base64?: string) {
  if (!base64) return;
  try { return Uint8Array.from(atob(base64), character => character.charCodeAt(0)); }
  catch { return; }
}
export function makePhoto(db: DB, capture: Capture, kind: PhotoKind, parent: string): Photo {
  const sample = capture.data === "sample:before" ? "before" : capture.data === "sample:after" ? "after" : undefined;
  if (sample && (kind === "Complaint" || sample !== kind.toLowerCase())) throw new OperationError("Choose evidence for the correct photo step.");
  const base64 = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(capture.data)?.[1];
  const file = decodeBase64(base64);
  if (!sample && (!file || file.length < 4 || file.length > 2_000_000 || file[0] !== 0xff || file[1] !== 0xd8 || file[2] !== 0xff || file.at(-2) !== 0xff || file.at(-1) !== 0xd9)) throw new OperationError("Capture a valid JPEG under 2 MB.");
  const photoId = id();
  const captured = sample ? db.now : new Date(capture.captured).toISOString();
  const retentionStart = sample ? db.now : new Date().toISOString();
  return { id: photoId, kind, captured, uploaded: sample ? db.now : retentionStart, expires: expiry(retentionStart), bytes: file?.length ?? 78000,
    hash: file ? bytesToHex(sha256(file)) : sample + "-" + photoId,
    path: parent + "/" + photoId + ".jpg", data: file ? capture.data : undefined, sample };
}
export function makeVoiceNote(input: VoiceInput, source: VoiceNote["source"], created: string): VoiceNote {
  const file = decodeBase64(input.data);
  const signature = input.mime === "audio/webm" ? [0x1a, 0x45, 0xdf, 0xa3] : input.mime === "audio/ogg" ? [0x4f, 0x67, 0x67, 0x53] : [0x66, 0x74, 0x79, 0x70];
  const offset = input.mime === "audio/mp4" ? 4 : 0;
  if (!file || file.length < 16 || file.length > voiceNoteMaxBytes || signature.some((byte, index) => byte !== file[offset + index])) {
    throw new OperationError("This voice recording could not be saved. Record it again.");
  }
  return { id: id(), source, mime: input.mime, data: input.data, created, expires: new Date(Date.parse(created) + 30 * 86_400_000).toISOString() };
}
export function purgeVoiceNotes(db: DB, clock = db.now) {
  const at = clock > db.now ? clock : db.now;
  let expired = 0;
  for (const complaint of db.complaints) {
    for (const note of complaint.voiceNotes ?? []) {
      if (!note.data || note.expires > at) continue;
      delete note.data;
      expired++;
    }
  }
  return expired;
}
function canReadComplaint(db: DB, complaint: Complaint, session: Session) {
  if (isStaff(session)) return true;
  if (session.role === "client") return complaint.reportedBy !== "staff" && complaint.clientId === session.id;
  return db.tasks.some(task => task.id === complaint.correctiveId && task.employeeId === session.id && task.status !== "Cancelled");
}
export function scopedVoiceNote(db: DB, session: Session, noteId: string) {
  for (const complaint of db.complaints) {
    if (!canReadComplaint(db, complaint, session)) continue;
    const note = complaint.voiceNotes?.find(item => item.id === noteId && item.data && item.expires > db.now && (session.role !== "client" || item.source === "client"));
    if (note?.data) return { ...note, data: note.data };
  }
  throw new OperationError("Voice note unavailable.", 404);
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
  const staff = isStaff(session);
  const worker = session.role === "worker";
  const tasks = db.tasks.filter(task => staff || (worker ? task.employeeId === session.id : propertyClient(db, task.propertyId) === session.id));
  const propertyIds = new Set(worker ? [...db.employees.find(e => e.id === session.id)?.propertyIds ?? [], ...tasks.map(t => t.propertyId)] : db.properties.filter(p => staff || propertyClient(db, p.id) === session.id).map(p => p.id));
  const properties = db.properties.filter(p => propertyIds.has(p.id));
  const contracts = db.contracts.filter(c => staff || (!worker && c.clientId === session.id));
  const taskIds = new Set(tasks.map(task => task.id));
  const publicPhoto = ({ data, sample, hash, path, ...photo }: Photo) => {
    void [hash, path];
    return { ...photo, hash: "", path: "", ...(includeLocalEvidence && !photo.expired ? { data, sample } : {}) };
  };
  const storage = admin ? photoEntries(db) : [];
  return {
    session, now: db.now, properties, contracts, tasks: tasks.map(t => {
      const status = t.status === "Verified" || t.status === "Pending Approval" ? "Completed" : t.status;
      return staff || worker ? { ...t, status, beforeDraft: worker && t.beforeDraft ? publicPhoto(t.beforeDraft) : undefined }
        : { ...t, employeeId: "", feedback: undefined, reminders: 0, history: [], instructions: "", beforeDraft: undefined, acknowledgedAt: undefined,
          status: status === "Rejected" || status === "Correction Required" ? "In Progress" : status };
    }),
    areas: db.areas.filter(a => propertyIds.has(a.propertyId)).map(a => staff || worker ? a : { ...a, instructions: "", sensitive: false }),
    clients: db.clients.filter(c => staff || (!worker && c.id === session.id)),
    employees: db.employees.filter(e => staff || (worker && e.id === session.id)).map(e => admin ? e : {
      id: e.id, code: e.code, name: e.name, active: e.active, propertyIds: e.propertyIds, areaIds: e.areaIds,
      phone: worker ? e.phone : "", email: worker ? e.email : "", portrait: worker ? e.portrait : undefined,
    }),
    categories: db.categories.filter(c => staff || properties.some(p => p.categoryId === c.id)),
    schedules: db.schedules.filter(s => staff || (worker && s.employeeId === session.id)),
    submissions: db.submissions.filter(s => taskIds.has(s.taskId) && (staff || (worker ? s.employeeId === session.id : s.review?.status === "Verified"))).map(s => ({ ...s, employeeId: staff || worker ? s.employeeId : "", photos: s.photos.map(publicPhoto) })),
    complaints: db.complaints.filter(c => canReadComplaint(db, c, session)).map(c => ({
      ...c, clientId: worker ? "" : c.clientId, employeeId: staff || worker ? c.employeeId : undefined,
      history: staff ? c.history : c.history.map(({ at, label }) => ({ at, label })),
      photos: worker ? [] : c.photos.map(publicPhoto),
      voiceNotes: c.voiceNotes?.filter(note => session.role !== "client" || note.source === "client").map(({ data, ...note }) => ({
        ...note, ...(includeLocalEvidence && note.expires > db.now ? { data } : {}),
      })),
    })),
    notices: noticesFor(db, session), attendance: admin ? db.attendance : worker ? db.attendance.filter(a => a.employeeId === session.id) : [],
    replacements: staff ? db.replacements ?? [] : [],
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
