import assert from "node:assert/strict";
import { test } from "node:test";
import { runAction } from "../lib/actions";
import { addDays, dateKey, expiry, instant } from "../lib/model";
import { cleanup, generate, scopedPhoto, scopedView, tick } from "../lib/rules";
import { demoAccounts, seed } from "../lib/seed";

const clock = new Date("2026-12-02T03:20:00Z");
const admin = { ...demoAccounts.admin, role: "admin" as const };
const worker = { ...demoAccounts.worker, role: "worker" as const };
const client = { ...demoAccounts.client, role: "client" as const };
const samples = (taskId: string) => ({ taskId, before: { data: "sample:before", captured: clock.toISOString() }, after: { data: "sample:after", captured: clock.toISOString() } });
const taskInput = (name = "Review cleaning workflow") => ({ name, areaId: "area-1-1", employeeId: worker.id, active: true, from: "2026-12-02", days: [1, 2, 3, 4, 5], periods: [{ id: "today", start: "11:00", end: "11:50" }, { id: "afternoon", start: "16:00", end: "16:50" }], reminders: 10 });

test("a recurring schedule produces distinct sessions that flow through worker, admin and client", () => {
  const db = seed(clock);
  runAction(db, admin, "schedule", taskInput());
  const tasks = db.tasks.filter(task => task.name === taskInput().name && dateKey(task.start) === "2026-12-02");
  assert.equal(tasks.length, 2);
  assert.notEqual(tasks[0].id, tasks[1].id);
  const taskId = tasks[0].id;
  assert(scopedView(db, worker).tasks.some(t => t.id === taskId));
  runAction(db, worker, "start", { taskId, before: samples(taskId).before });
  assert.throws(() => runAction(db, worker, "submit", { taskId, before: samples(taskId).before }), { status: 400 });
  runAction(db, worker, "submit", samples(taskId));
  const photo = db.submissions.find(s => s.taskId === taskId)!.photos[0].id;
  assert.throws(() => scopedPhoto(db, client, photo), { status: 404 });
  assert(db.notices.some(n => n.taskId === taskId && n.role === "admin"));
  runAction(db, admin, "review", { taskId, verdict: "Verified" });
  assert.equal(scopedView(db, client).tasks.find(t => t.id === taskId)?.status, "Verified");
  assert.equal(scopedPhoto(db, client, photo).kind, "Before");
});

test("overdue alerts deduplicate and a late submission remains reviewable", () => {
  const db = seed(clock);
  const taskId = "task-5";
  runAction(db, admin, "advance", { minutes: 41 });
  tick(db);
  assert.equal(db.notices.filter(n => n.role === "admin" && n.taskId === taskId && n.title.includes("overdue")).length, 1);
  assert.equal(db.tasks.find(t => t.id === taskId)?.overdue, true);
  assert.equal(db.tasks.find(t => t.id === "task-3")?.overdue, false);
  runAction(db, worker, "start", { taskId, before: samples(taskId).before });
  runAction(db, worker, "submit", samples(taskId));
  const submission = db.submissions.find(s => s.taskId === taskId);
  assert.equal(submission?.lateMinutes, 1);
  runAction(db, admin, "review", { taskId, verdict: "Verified" });
  assert.equal(db.tasks.find(t => t.id === taskId)?.status, "Verified");
});

test("rejection records feedback and preserves all attempts while client sees only verified evidence", () => {
  const db = seed(clock);
  const taskId = "task-5";
  runAction(db, worker, "start", { taskId, before: samples(taskId).before });
  runAction(db, worker, "submit", samples(taskId));
  assert.throws(() => runAction(db, admin, "review", { taskId, verdict: "Rejected" }), { status: 400 });
  runAction(db, admin, "review", { taskId, verdict: "Rejected", feedback: "Clean the soap tray." });
  assert.equal(scopedView(db, worker).tasks.find(t => t.id === taskId)?.feedback, "Clean the soap tray.");
  assert.equal(scopedView(db, client).tasks.find(t => t.id === taskId)?.feedback, undefined);
  runAction(db, worker, "start", { taskId, before: samples(taskId).before });
  runAction(db, worker, "submit", samples(taskId));
  runAction(db, admin, "review", { taskId, verdict: "Verified" });
  assert.equal(scopedView(db, admin).submissions.filter(s => s.taskId === taskId).length, 2);
  assert.equal(scopedView(db, client).submissions.filter(s => s.taskId === taskId).length, 1);
});

test("a client complaint associates a duty and resolves when corrective evidence is approved", () => {
  const db = seed(clock);
  runAction(db, client, "complaint", { areaId: "area-1-1", category: "Area not cleaned", description: "The lobby entrance needs attention." });
  const issue = db.complaints[0];
  assert.equal(issue.taskId, "task-1");
  assert.equal(issue.employeeId, worker.id);
  assert(db.notices.some(n => n.complaintId === issue.id && n.role === "admin"));
  runAction(db, admin, "correct", { complaintId: issue.id, employeeId: worker.id, day: "2026-12-02", start: "11:20", end: "14:00", instructions: "Mop the entrance." });
  const taskId = issue.correctiveId!;
  assert.equal(issue.status, "Assigned");
  runAction(db, worker, "start", { taskId, before: samples(taskId).before });
  assert.equal(issue.status, "In Progress");
  runAction(db, worker, "submit", samples(taskId));
  assert.equal(issue.status, "Awaiting Verification");
  runAction(db, admin, "review", { taskId, verdict: "Verified" });
  assert.equal(scopedView(db, client).complaints[0].status, "Resolved");
  assert(db.notices.some(n => n.complaintId === issue.id && n.title === "Complaint resolved"));
});

test("calendar-month expiry clamps end-of-month dates and retains review history", () => {
  assert.equal(expiry("2026-01-31T15:59:00Z"), "2026-02-27T16:00:00.000Z");
  assert.equal(expiry("2026-01-31T16:00:00Z"), "2026-02-28T16:00:00.000Z");
  assert.equal(expiry("2024-01-31T02:00:00Z"), "2024-02-28T16:00:00.000Z");
  const db = seed(clock);
  const archived = db.submissions.find(s => s.taskId === "task-archive")!;
  cleanup(db);
  assert.equal(db.cleanup[0].count, 1);
  assert(archived.photos.every(p => p.expired));
  assert.equal(archived.review?.status, "Verified");
  assert(db.tasks.some(t => t.id === archived.taskId));
  cleanup(db);
  assert.equal(db.cleanup[0].count, 0);
});

test("open complaint photo holds are optional and stop when the complaint is resolved", () => {
  const db = seed(clock);
  db.complaints[0].taskId = "task-archive";
  runAction(db, admin, "settings", { holdComplaints: true, reminder: 10 });
  cleanup(db);
  assert.equal(db.cleanup[0].held, 1);
  assert.equal(db.cleanup[0].count, 0);
  runAction(db, admin, "investigate", { complaintId: db.complaints[0].id, status: "Resolved" });
  cleanup(db);
  assert.equal(db.cleanup[0].count, 1);
});

test("worker and client identifiers are scoped and administrative writes are rejected", () => {
  const db = seed(clock);
  assert.throws(() => runAction(db, worker, "start", { taskId: "task-2" }), { status: 404 });
  assert.throws(() => runAction(db, client, "complaint", { areaId: "area-3-1", category: "Area not cleaned", description: "Issue" }), { status: 404 });
  assert.throws(() => runAction(db, worker, "reset", {}), { status: 403 });
  assert.equal(scopedView(db, worker).employees.length, 1);
  assert.deepEqual(scopedView(db, client).properties.map(p => p.id), ["property-1", "property-2"]);
  assert(scopedView(db, client).tasks.every(t => !t.employeeId && !t.feedback));
});

test("roster edits only change future scheduled tasks and repeated generation is idempotent", () => {
  const db = seed(clock);
  runAction(db, admin, "schedule", taskInput());
  const schedule = db.schedules.at(-1)!;
  const previous = db.tasks.find(t => t.scheduleId === schedule.id && t.start === instant(dateKey(db.now), "11:00"))!;
  const snapshot = structuredClone(previous);
  const newDay = addDays(dateKey(db.now), 1);
  runAction(db, admin, "schedule", { ...schedule, employeeId: "worker-02", name: "Revised duty", from: newDay });
  assert.deepEqual(db.tasks.find(t => t.id === previous.id), snapshot);
  assert(db.tasks.some(t => t.scheduleId === schedule.id && t.employeeId === "worker-02" && dateKey(t.start) === newDay));
  const count = db.tasks.length;
  generate(db);
  assert.equal(db.tasks.length, count);
});

test("company-inspired fictional roster leaves breaks unscheduled and repeats pantry sessions", () => {
  const db = seed(clock);
  generate(db);
  const day = "2026-12-03";
  const tasks = db.tasks.filter(task => task.employeeId === "worker-13" && dateKey(task.start) === day);
  assert.equal(tasks.length, 10);
  assert.equal(tasks.filter(t => t.name === "Clean pantry").length, 2);
  assert(!tasks.some(t => t.start >= instant(day, "13:00") && t.start < instant(day, "13:45")));
  assert.equal(tasks.filter(t => t.name === "Clean female washroom").length, 3);
});
