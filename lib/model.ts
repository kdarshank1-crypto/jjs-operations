export const roles = ["admin", "supervisor", "worker", "client"] as const;
export type Role = typeof roles[number];
export type Session = { role: Role; id: string; name: string };
export const statuses = ["Scheduled", "Available", "In Progress", "Completed", "Pending Approval", "Verified", "Rejected", "Correction Required", "Cancelled"] as const;
export type TaskStatus = typeof statuses[number];
export const complaintStatuses = ["Open", "Under Review", "Assigned", "In Progress", "Awaiting Verification", "Resolved", "Closed"] as const;
export type ComplaintStatus = typeof complaintStatuses[number];
export const complaintCategories = ["Area not cleaned", "Unsatisfactory cleaning", "Missed cleaning schedule", "Washroom hygiene issue", "Waste not removed", "Other issues"] as const;
export type Category = { id: string; name: string; active: boolean };
export type Client = { id: string; name: string; contact: string; email: string; active: boolean };
export type Employee = { id: string; code: string; name: string; phone: string; email: string; active: boolean; propertyIds: string[]; areaIds: string[]; portrait?: string; passportNumber?: string; passportExpiry?: string; permitExpiry?: string };
export type Contract = { id: string; name: string; clientId: string; start: string; end: string; active: boolean };
export type Property = { id: string; name: string; contractId: string; categoryId: string; address: string; contact: string; active: boolean };
export type Area = { id: string; propertyId: string; building: string; floor: string; name: string; instructions: string; sensitive: boolean; active: boolean };
export type Period = { id: string; start: string; end: string };
export type Schedule = { id: string; areaId: string; employeeId: string; name: string; instructions?: string; days: number[]; periods: Period[]; from: string; reminders: number; active: boolean };
export type Event = { at: string; label: string; note?: string };
export type Task = {
  id: string; scheduleId?: string; periodId?: string; propertyId: string; areaId: string; employeeId: string; name: string;
  location: string; building: string; floor: string; areaName: string; instructions: string; sensitive: boolean;
  start: string; end: string; status: TaskStatus; overdue: boolean; lateMinutes?: number;
  feedback?: string; complaintId?: string; reminders: number; history: Event[]; beforeDraft?: Photo; acknowledgedAt?: string;
};
export type PhotoKind = "Before" | "After" | "Complaint";
export type Capture = { data: string; captured: string };
export const voiceNoteTypes = ["audio/webm", "audio/ogg", "audio/mp4"] as const;
export const voiceNoteMaxBytes = 1_000_000;
export const voiceNoteMaxSeconds = 90;
export type VoiceInput = { mime: typeof voiceNoteTypes[number]; data: string };
export type VoiceNote = { id: string; source: "client" | "staff"; mime: VoiceInput["mime"]; created: string; expires: string; data?: string };
export type Photo = {
  id: string; kind: PhotoKind; captured: string; uploaded: string; expires: string; bytes: number; hash: string;
  path: string; data?: string; sample?: string; expired?: boolean;
};
export type Submission = {
  id: string; taskId: string; employeeId: string; propertyId: string; areaId: string; submitted: string; lateMinutes: number;
  photos: Photo[]; review?: { status: "Verified" | "Rejected"; at: string; feedback?: string };
};
export type Complaint = {
  id: string; clientId: string; propertyId: string; areaId: string; taskId?: string; employeeId?: string;
  correctiveId?: string; category: string; description: string; status: ComplaintStatus; created: string; history: Event[]; photos: Photo[];
  reportedBy?: "client" | "staff"; voiceNotes?: VoiceNote[];
};
export type DocumentKind = "passport" | "permit";
export type Notice = { id: string; role: Role; owner?: string; title: string; detail: string; at: string; read: boolean; taskId?: string; complaintId?: string;
  document?: { employeeId: string; kind: DocumentKind; expiresOn: string };
};
export type Cleanup = { at: string; count: number; held: number };
export type Attendance = { employeeId: string; day: string; start?: string; end?: string };
export type Replacement = { id: string; day: string; absentId: string; replacementId: string; taskIds: string[]; at: string; supervisorId: string };
export type Settings = { holdComplaints: boolean; reminder: number };
export type DB = {
  categories: Category[]; clients: Client[]; employees: Employee[]; contracts: Contract[]; properties: Property[];
  areas: Area[]; schedules: Schedule[]; tasks: Task[]; submissions: Submission[]; complaints: Complaint[];
  notices: Notice[]; cleanup: Cleanup[]; attendance: Attendance[]; replacements?: Replacement[]; settings: Settings; now: string;
};
export type View = DB & { session: Session; storage: { count: number; bytes: number; eligible: number } };
export const zone = "Asia/Kuala_Lumpur";
export const expiredMessage = "Photographic evidence has expired according to the company's retention policy.";
export const dateKey = (value: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
export const localTime = (value: string | Date) => new Intl.DateTimeFormat("en-MY", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));
export const prettyDate = (value: string, weekday = false) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, ...(weekday ? { weekday: "long" } : {}), day: "numeric", month: "long", year: "numeric" }).format(new Date(value.length === 10 ? value + "T12:00:00+08:00" : value));
export const instant = (day: string, time: string) => new Date(day + "T" + time + ":00+08:00").toISOString();
export const addDays = (day: string, days: number) => {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
export function expiry(value: string) {
  const [year, month, day] = dateKey(value).split("-").map(Number);
  const max = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const next = new Date(Date.UTC(year, month, Math.min(day, max))).toISOString().slice(0, 10);
  return instant(next, "00:00");
}
export const areaLabel = (area: Area) => [area.building, area.floor, area.name].filter(Boolean).join(" · ");
export const isCompleted = (task: Task) => ["Completed", "Pending Approval", "Verified"].includes(task.status);
export const isOpen = (task: Task) => !isCompleted(task) && task.status !== "Cancelled";
export const openComplaint = (complaint: Complaint) => !["Resolved", "Closed"].includes(complaint.status);
