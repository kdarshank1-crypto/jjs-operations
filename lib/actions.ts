import { z } from "zod";
import { addDays, complaintCategories, complaintStatuses, dateKey, instant, isCompleted, isOpen, openComplaint, voiceNoteMaxBytes, voiceNoteTypes, type Complaint, type DB, type Role, type Session, type Task } from "./model";
import { cleanup, complaintUpdate, generate, id, isStaff, makePhoto, makeVoiceNote, noticesFor, notify, OperationError, propertyClient, refreshSchedule, requireRecord, taskBySession, tick, transition } from "./rules";
import { makeTask, seed } from "./seed";

const key = z.string().min(1).max(100);
const text = z.string().trim().min(1).max(160);
const note = z.string().trim().min(1).max(2000);
const optionalText = z.string().trim().max(160);
const day = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const dateTime = z.iso.datetime({ offset: true });
const capture = z.object({ data: z.string().max(2_700_000), captured: dateTime });
const voiceInput = z.object({ mime: z.enum(voiceNoteTypes), data: z.string().max(Math.ceil(voiceNoteMaxBytes / 3) * 4) });
const reminders = z.number().int().min(0).max(120);
const editable = { id: key.optional(), active: z.boolean() };
const specs = {
  category: z.object({ ...editable, name: text }),
  client: z.object({ ...editable, name: text, contact: text, email: z.email().max(160) }),
  employee: z.object({ ...editable, name: text, code: text, email: z.email().max(160), phone: optionalText, portrait: capture.nullable().optional(), propertyIds: z.array(key).max(100), areaIds: z.array(key).max(200),
    passportNumber: z.string().trim().max(40).optional(), passportExpiry: z.union([day, z.literal("")]).optional(), permitExpiry: z.union([day, z.literal("")]).optional() }),
  contract: z.object({ ...editable, name: text, clientId: key, start: day, end: day }),
  property: z.object({ ...editable, name: text, contractId: key, categoryId: key, address: text, contact: text }),
  area: z.object({ ...editable, name: text, propertyId: key, building: optionalText, floor: optionalText, instructions: note, sensitive: z.boolean() }),
  schedule: z.object({ ...editable, name: text, instructions: note.optional(), areaId: key, employeeId: key, from: day, days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    periods: z.array(z.object({ id: key, start: time, end: time })).min(1).max(6), reminders }),
  oneTime: z.object({ name: text, areaId: key, employeeId: key, day, start: time, end: time }),
  start: z.object({ taskId: key, before: capture.optional() }),
  submit: z.object({ taskId: key, before: capture.optional(), after: capture }),
  acknowledge: z.object({ taskId: key }),
  flag: z.object({ taskId: key, feedback: note }),
  replace: z.object({ absentId: key, replacementId: key, day }),
  reassign: z.object({ taskId: key, employeeId: key }),
  cancel: z.object({ taskId: key, reason: note }),
  complaint: z.object({ areaId: key, taskId: key.optional(), category: z.enum(complaintCategories), description: note, photo: capture.optional(), voice: voiceInput.optional() }),
  complaintVoice: z.object({ complaintId: key, voice: voiceInput }),
  investigate: z.object({ complaintId: key, status: z.enum(complaintStatuses), taskId: key.optional(), employeeId: key.optional(), note: note.optional() }),
  correct: z.object({ complaintId: key, employeeId: key, instructions: note, day, start: time, end: time, voice: voiceInput.optional() }),
  read: z.object({ noticeId: key.optional() }),
  clock: z.object({ mode: z.enum(["in", "out"]), employeeId: key.optional() }),
  settings: z.object({ holdComplaints: z.boolean(), reminder: reminders }),
  advance: z.object({ minutes: z.number().int().min(1).max(1440) }),
  cleanup: z.object({}), generate: z.object({}), reset: z.object({}),
};
type Action = keyof typeof specs;
const permissions: Partial<Record<Action, Role[]>> = { start: ["worker"], submit: ["worker"], flag: ["supervisor"], replace: ["supervisor"], investigate: ["admin", "supervisor"], correct: ["admin", "supervisor"], complaint: ["admin", "supervisor", "client"], complaintVoice: ["admin", "supervisor"], read: ["admin", "supervisor", "worker", "client"], clock: ["admin", "worker"] };
function assert(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new OperationError(message, status);
}
function upsert<T extends { id: string }>(items: T[], record: Omit<T, "id"> & { id?: string }): T {
  const existing = record.id ? requireRecord(items.find(item => item.id === record.id)) : undefined;
  const next = { ...record, id: existing?.id ?? id() } as T;
  if (existing) items[items.indexOf(existing)] = next;
  else items.push(next);
  return next;
}
function assignment(db: DB, areaId: string, employeeId: string) {
  const area = requireRecord(db.areas.find(a => a.id === areaId && a.active));
  const property = requireRecord(db.properties.find(p => p.id === area.propertyId && p.active));
  requireRecord(db.employees.find(e => e.id === employeeId && e.active), "Choose an active employee.");
  return { area, property };
}
function scheduleTask(db: DB, input: { areaId: string; employeeId: string; day: string; start: string; end: string; name: string }) {
  const { area, property } = assignment(db, input.areaId, input.employeeId);
  assert(input.start < input.end && input.day >= dateKey(db.now), "Enter a valid cleaning period from today onward.");
  const task = makeTask(area, property, input.employeeId, input.name, instant(input.day, input.start), instant(input.day, input.end), db.now, db.settings.reminder);
  db.tasks.push(task);
  return task;
}
function changeAssignee(db: DB, task: Task, employeeId: string, replacement = false) {
  const former = task.employeeId;
  task.employeeId = employeeId;
  delete task.beforeDraft;
  if (task.status === "In Progress") transition(task, task.feedback ? "Correction Required" : "Available", db.now);
  task.history.push({ at: db.now, label: replacement ? "Replacement assigned for the day" : "Reassigned" });
  const complaint = db.complaints.find(c => c.correctiveId === task.id);
  if (complaint) complaint.employeeId = employeeId;
  notify(db, { id: id(), role: "worker", owner: employeeId, title: replacement ? "Replacement duty assigned" : "Cleaning task assigned", detail: task.name + " · " + task.location, taskId: task.id });
  notify(db, { id: id(), role: "worker", owner: former, title: "Cleaning task reassigned", detail: task.name });
}

export function runAction(db: DB, session: Session, action: string, body: unknown, clock = db.now): DB {
  if (!Object.hasOwn(specs, action)) throw new OperationError("Action unavailable.", 404);
  const name = action as Action;
  assert((permissions[name] ?? ["admin"]).includes(session.role), "You do not have access to this action.", 403);
  function parse<T>(schema: z.ZodType<T>): T {
    const result = schema.safeParse(body);
    if (!result.success) throw new OperationError("Check the form fields and try again.");
    return result.data;
  }
  function withVoiceNote(complaint: Complaint, input: z.output<typeof voiceInput>, source: "client" | "staff") {
    const notes = complaint.voiceNotes ?? [];
    const created = clock > db.now ? clock : db.now;
    assert(notes.filter(item => item.data && item.expires > created).length < 8, "This complaint already has eight active voice notes.", 409);
    return [...notes, makeVoiceNote(input, source, created)];
  }

  switch (name) {
    case "category": {
      const value = parse(specs[name]);
      assert(!db.categories.some(row => row.id !== value.id && row.name.toLowerCase() === value.name.toLowerCase()), "A category with that name already exists.");
      upsert(db.categories, value);
      break;
    }
    case "client": {
      const value = parse(specs[name]);
      const email = value.email.toLowerCase();
      assert(!db.clients.some(c => c.id !== value.id && c.email.toLowerCase() === email) && !db.employees.some(e => e.email.toLowerCase() === email) && email !== "admin@jjs.example", "This account email is already used.");
      upsert(db.clients, value);
      break;
    }
    case "employee": {
      const { portrait, ...value } = parse(specs[name]);
      assert(!db.employees.some(e => e.id !== value.id && (e.code.toLowerCase() === value.code.toLowerCase() || e.email.toLowerCase() === value.email.toLowerCase())), "The employee ID or email is already used.");
      assert(!db.clients.some(c => c.email.toLowerCase() === value.email.toLowerCase()) && value.email.toLowerCase() !== "admin@jjs.example", "This account email is already used.");
      assert(value.propertyIds.every(p => db.properties.some(row => row.id === p)), "Select existing properties.");
      assert(value.areaIds.every(a => db.areas.some(row => row.id === a && value.propertyIds.includes(row.propertyId))), "Select areas from the assigned properties.");
      const original = db.employees.find(e => e.id === value.id)?.portrait;
      const photo = portrait === undefined ? original : portrait ? makePhoto(db, portrait, "Complaint", "portrait").data : undefined;
      upsert(db.employees, { ...value, portrait: photo });
      break;
    }
    case "contract": {
      const value = parse(specs[name]);
      requireRecord(db.clients.find(c => c.id === value.clientId));
      assert(value.start <= value.end, "Contract end must be on or after the start.");
      assert(!value.id || !db.properties.some(p => p.contractId === value.id) || db.contracts.find(c => c.id === value.id)?.clientId === value.clientId, "Create a separate contract to change the client on a contract with properties.");
      upsert(db.contracts, value);
      break;
    }
    case "property": {
      const value = parse(specs[name]);
      requireRecord(db.contracts.find(c => c.id === value.contractId));
      requireRecord(db.categories.find(c => c.id === value.categoryId));
      assert(!value.id || !db.tasks.some(t => t.propertyId === value.id) || propertyClient(db, value.id) === db.contracts.find(c => c.id === value.contractId)?.clientId, "Historical records must stay with their original client. Create a separate property record.");
      upsert(db.properties, value);
      break;
    }
    case "area": {
      const value = parse(specs[name]);
      requireRecord(db.properties.find(p => p.id === value.propertyId));
      assert(!value.id || db.areas.find(a => a.id === value.id)?.propertyId === value.propertyId, "Create an area at the new property.");
      upsert(db.areas, value);
      break;
    }
    case "schedule": {
      const value = parse(specs[name]);
      assignment(db, value.areaId, value.employeeId);
      const sorted = [...value.periods].sort((a, b) => a.start.localeCompare(b.start));
      assert(new Set(sorted.map(p => p.id)).size === sorted.length && sorted.every((p, i) => p.start < p.end && (!i || sorted[i - 1].end <= p.start)), "Enter valid non-overlapping session times.");
      const schedule = upsert(db.schedules, { ...value, days: [...new Set(value.days)], periods: sorted });
      refreshSchedule(db, schedule);
      break;
    }
    case "oneTime": scheduleTask(db, parse(specs[name])); break;
    case "start": {
      const { taskId, before } = parse(specs[name]);
      const task = taskBySession(db, session, taskId);
      assert(["Available", "Correction Required", "Rejected"].includes(task.status), "This task is currently unavailable.", 409);
      assert(before, "Capture a before photo first.");
      task.beforeDraft = makePhoto(db, before, "Before", "draft/" + task.id);
      transition(task, "In Progress", db.now);
      const complaint = db.complaints.find(c => c.correctiveId === task.id);
      if (complaint && openComplaint(complaint)) complaintUpdate(db, complaint, "In Progress");
      break;
    }
    case "submit": {
      const { taskId, before, after } = parse(specs[name]);
      const task = taskBySession(db, session, taskId);
      assert(task.status === "In Progress", "Start cleaning before submitting evidence.", 409);
      const submissionId = id();
      const draft = task.beforeDraft && !task.beforeDraft.expired ? task.beforeDraft : undefined;
      assert(draft || before, "Capture a before photo before submitting.");
      const beforePhoto = draft ? { ...draft, path: submissionId + "/" + draft.id + ".jpg" } : makePhoto(db, before!, "Before", submissionId);
      const photos = [beforePhoto, makePhoto(db, after, "After", submissionId)];
      const previous = new Set(db.submissions.filter(s => s.taskId === taskId).flatMap(s => s.photos.map(p => p.hash)));
      assert(photos[0].hash !== photos[1].hash && photos.every(p => !previous.has(p.hash)), "Capture distinct new photos for this submission.");
      const lateMinutes = Math.max(0, Math.ceil((Date.parse(db.now) - Date.parse(task.end)) / 60000));
      db.submissions.push({ id: submissionId, taskId, employeeId: session.id, areaId: task.areaId, propertyId: task.propertyId, submitted: db.now, lateMinutes, photos });
      task.lateMinutes = lateMinutes;
      task.overdue = false;
      delete task.beforeDraft;
      transition(task, "Completed", db.now);
      const title = task.complaintId || task.feedback ? "Corrective work submitted" : "Cleaning completed";
      delete task.feedback;
      delete task.acknowledgedAt;
      for (const role of ["admin", "supervisor"] as const) notify(db, { id: submissionId + "-" + role, role, title, detail: task.name + " · " + task.location, taskId });
      const complaint = db.complaints.find(c => c.correctiveId === taskId);
      if (complaint && openComplaint(complaint)) complaintUpdate(db, complaint, "Awaiting Verification");
      break;
    }
    case "acknowledge": {
      const { taskId } = parse(specs[name]);
      const task = taskBySession(db, session, taskId);
      assert(isCompleted(task), "Only completed duties can be acknowledged.", 409);
      if (!task.acknowledgedAt) {
        task.acknowledgedAt = db.now;
        task.history.push({ at: db.now, label: "Acknowledged by admin" });
      }
      break;
    }
    case "flag": {
      const { taskId, feedback } = parse(specs[name]);
      const task = taskBySession(db, session, taskId);
      assert(isCompleted(task), "Only completed duties can be flagged.", 409);
      const submission = requireRecord(db.submissions.findLast(s => s.taskId === taskId));
      const complaint = db.complaints.find(c => c.correctiveId === taskId);
      submission.review = { status: "Rejected", at: db.now, feedback };
      task.feedback = feedback;
      transition(task, "Correction Required", db.now, feedback);
      notify(db, { id: submission.id + "-flagged", role: "worker", owner: task.employeeId, title: "Supervisor flagged a correction", detail: feedback, taskId });
      if (complaint && openComplaint(complaint)) complaintUpdate(db, complaint, "Assigned");
      break;
    }
    case "replace": {
      const { absentId, replacementId, day } = parse(specs[name]);
      assert(day === dateKey(db.now), "Choose cover for the current roster date.");
      assert(absentId !== replacementId, "Choose a different employee for cover.");
      requireRecord(db.employees.find(e => e.id === absentId));
      requireRecord(db.employees.find(e => e.id === replacementId && e.active), "Choose an active replacement.");
      const replacements = db.replacements ??= [];
      assert(!replacements.some(r => r.day === day && r.absentId === replacementId), "That worker has already been recorded as absent today.", 409);
      const tasks = db.tasks.filter(t => t.employeeId === absentId && dateKey(t.start) === day && isOpen(t));
      assert(tasks.length, "There are no open duties to cover for this worker today.", 409);
      for (const task of tasks) changeAssignee(db, task, replacementId, true);
      replacements.unshift({ id: id(), day, absentId, replacementId, taskIds: tasks.map(t => t.id), at: db.now, supervisorId: session.id });
      break;
    }
    case "reassign": {
      const { taskId, employeeId } = parse(specs[name]);
      const task = taskBySession(db, session, taskId);
      assert(isOpen(task), "Only open duties can be reassigned.", 409);
      assignment(db, task.areaId, employeeId);
      if (task.employeeId === employeeId) break;
      changeAssignee(db, task, employeeId);
      break;
    }
    case "cancel": {
      const { taskId, reason } = parse(specs[name]);
      const task = taskBySession(db, session, taskId);
      assert(isOpen(task), "This task cannot be cancelled.", 409);
      task.overdue = false;
      delete task.beforeDraft;
      transition(task, "Cancelled", db.now, reason);
      const complaint = db.complaints.find(c => c.correctiveId === taskId);
      if (complaint && openComplaint(complaint)) complaintUpdate(db, complaint, "Under Review", "Corrective duty cancelled.");
      notify(db, { id: id(), role: "worker", owner: task.employeeId, title: "Cleaning task cancelled", detail: task.name, taskId });
      break;
    }
    case "complaint": {
      const value = parse(specs[name]);
      const staff = isStaff(session);
      const area = requireRecord(db.areas.find(a => a.id === value.areaId && a.active && (staff || propertyClient(db, a.propertyId) === session.id)));
      const clientId = requireRecord(propertyClient(db, area.propertyId));
      const task = value.taskId ? taskBySession(db, session, value.taskId) : db.tasks.filter(t => t.areaId === area.id && t.start <= db.now && t.status !== "Cancelled").sort((a, b) => b.start.localeCompare(a.start))[0];
      assert(!task || task.areaId === area.id, "Choose a task in the same cleaning area.");
      const complaintId = id();
      const complaint: Complaint = {
        id: complaintId, clientId, propertyId: area.propertyId, areaId: area.id, taskId: task?.id, employeeId: task?.employeeId, reportedBy: staff ? "staff" : "client",
        description: value.description, category: value.category, created: db.now, status: "Open",
        history: [{ at: db.now, label: "Complaint received" }], photos: value.photo ? [makePhoto(db, value.photo, "Complaint", complaintId)] : [],
      };
      if (value.voice) complaint.voiceNotes = withVoiceNote(complaint, value.voice, staff ? "staff" : "client");
      db.complaints.unshift(complaint);
      for (const role of ["admin", "supervisor"] as const) notify(db, { id: complaintId + "-" + role, role, title: staff ? "New internal complaint" : "New client complaint", detail: complaint.category + " · " + area.name, complaintId });
      if (!staff) notify(db, { id: complaintId + "-client", role: "client", owner: session.id, title: "Complaint received", detail: complaint.category, complaintId });
      break;
    }
    case "complaintVoice": {
      const { complaintId, voice } = parse(specs[name]);
      const complaint = requireRecord(db.complaints.find(c => c.id === complaintId));
      complaint.voiceNotes = withVoiceNote(complaint, voice, "staff");
      const assigned = db.tasks.find(task => task.id === complaint.correctiveId && task.status !== "Cancelled");
      if (assigned) notify(db, { id: id(), role: "worker", owner: assigned.employeeId, title: "New voice instructions", detail: assigned.name, taskId: assigned.id, complaintId });
      break;
    }
    case "investigate": {
      const value = parse(specs[name]);
      const complaint = requireRecord(db.complaints.find(c => c.id === value.complaintId));
      if (value.taskId) {
        const task = taskBySession(db, session, value.taskId);
        assert(task.areaId === complaint.areaId, "Select a task from this cleaning area.");
        complaint.taskId = task.id;
        complaint.employeeId = task.employeeId;
      }
      if (value.employeeId) complaint.employeeId = requireRecord(db.employees.find(e => e.id === value.employeeId)).id;
      if (["Resolved", "Closed"].includes(value.status) && complaint.correctiveId) {
        assert(session.role === "supervisor", "Only the supervisor can close a complaint with corrective work.", 403);
        assert(db.tasks.some(t => t.id === complaint.correctiveId && isCompleted(t)), "The corrective duty must be completed before resolving this complaint.");
      }
      complaintUpdate(db, complaint, value.status, value.note);
      break;
    }
    case "correct": {
      const value = parse(specs[name]);
      const complaint = requireRecord(db.complaints.find(c => c.id === value.complaintId));
      assert(openComplaint(complaint), "Reopen this complaint before assigning corrective cleaning.", 409);
      assert(!db.tasks.some(t => t.id === complaint.correctiveId && t.status !== "Cancelled"), "Corrective work has already been assigned.", 409);
      const voiceNotes = value.voice ? withVoiceNote(complaint, value.voice, "staff") : complaint.voiceNotes;
      const task = scheduleTask(db, { ...value, areaId: complaint.areaId, name: "Corrective cleaning · " + complaint.category });
      complaint.voiceNotes = voiceNotes;
      task.instructions = value.instructions;
      task.complaintId = complaint.id;
      complaint.correctiveId = task.id;
      complaint.employeeId = value.employeeId;
      complaintUpdate(db, complaint, "Assigned");
      notify(db, { id: task.id + "-assigned", role: "worker", owner: value.employeeId, title: "Corrective work assigned", detail: value.instructions, taskId: task.id, complaintId: complaint.id });
      break;
    }
    case "read": {
      const { noticeId } = parse(specs[name]);
      for (const n of noticesFor(db, session)) if (!noticeId || noticeId === n.id) n.read = true;
      break;
    }
    case "clock": {
      const value = parse(specs[name]);
      const employeeId = session.role === "worker" ? session.id : value.employeeId ?? "worker-01";
      requireRecord(db.employees.find(e => e.id === employeeId && e.active));
      const day = dateKey(db.now);
      const record = db.attendance.find(a => a.employeeId === employeeId && a.day === day);
      if (value.mode === "in" && !record) db.attendance.push({ employeeId, day, start: db.now });
      else if (value.mode === "out" && record?.start && !record.end) record.end = db.now;
      else throw new OperationError("This attendance action is already recorded or unavailable.", 409);
      break;
    }
    case "settings": db.settings = parse(specs[name]); break;
    case "advance": {
      db.now = new Date(Date.parse(db.now) + parse(specs[name]).minutes * 60000).toISOString();
      generate(db);
      break;
    }
    case "generate": parse(specs[name]); generate(db, 13); break;
    case "cleanup": parse(specs[name]); cleanup(db); break;
    case "reset": parse(specs[name]); return seed(new Date());
  }
  tick(db);
  return db;
}
export const defaultDays = [1, 2, 3, 4, 5];
export const defaultScheduleDate = (db: DB) => addDays(dateKey(db.now), 0);
