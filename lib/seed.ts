import { areaLabel, addDays, dateKey, expiry, instant, type Area, type DB, type Employee, type Property, type Task, type TaskStatus, type Submission } from "./model";
import { referenceRosters } from "./roster-reference";

export const demoAccounts = {
  admin: { id: "demo-admin", name: "Alicia Tan", email: "admin@jjs.example" },
  supervisor: { id: "demo-supervisor", name: "Hana Aziz", email: "supervisor@jjs.example" },
  worker: { id: "worker-01", name: "Amir Hakim", email: "worker@jjs.example" },
  client: { id: "client-1", name: "Nadia Lim", email: "client@jjs.example" },
};

export function makeTask(area: Area, property: Property, employeeId: string, name: string, start: string, end: string, now: string, reminders: number): Task {
  return {
    id: crypto.randomUUID(), propertyId: property.id, areaId: area.id, employeeId,
    name, location: property.name, building: area.building, floor: area.floor,
    areaName: area.name, instructions: area.instructions, sensitive: area.sensitive,
    start, end, status: start <= now ? "Available" : "Scheduled", overdue: false, reminders,
    history: [{ at: now, label: "Task created" }],
  };
}

export function seed(clock = new Date()): DB {
  const today = dateKey(clock);
  const now = instant(today, "11:20");
  const categories = ["Universities and educational institutions", "Corporate offices", "Shopping malls", "Hospitals and clinics", "Industrial facilities", "Residential properties", "Hotels", "Other properties"].map((name, i) => ({ id: "category-" + i, name, active: true }));
  const clients = [
    { id: "client-1", name: "Meridian Education Group", contact: "Nadia Lim", email: "client@jjs.example", active: true },
    { id: "client-2", name: "Arcfield Property Services", contact: "Daniel Lee", email: "daniel@arcfield.example", active: true },
    { id: "client-3", name: "Pioneer Industrial Holdings", contact: "Kavitha Nair", email: "kavitha@pioneer.example", active: true },
  ];
  const contracts = clients.map((client, index) => ({ id: "contract-" + (index + 1), name: ["Campus hygiene services", "Commercial facilities", "Industrial site cleaning"][index], clientId: client.id, start: addDays(today, -180), end: addDays(today, 185), active: true }));
  const properties = [
    ["Meridian University", 1, 0, "Persiaran Ilmu, Kuala Lumpur", "Nadia Lim"],
    ["Cedarview University", 1, 0, "Jalan Akademia, Selangor", "Marcus Wong"],
    ["Northbank Corporate Tower", 2, 1, "Jalan Utara, Petaling Jaya", "Daniel Lee"],
    ["Aster Business Centre", 2, 1, "Persiaran Aster, Kuala Lumpur", "Siti Hana"],
    ["Pioneer Industrial Park", 3, 4, "Jalan Industri, Shah Alam", "Kavitha Nair"],
  ].map(([name, contract, category, address, contact], index) => ({ id: "property-" + (index + 1), name: String(name), contractId: "contract-" + contract, categoryId: "category-" + category, address: String(address), contact: String(contact), active: true }));
  const extraSites = ["Juniper Business Plaza", "Silverleaf Office Park", "Westmere Logistics Hub", "Dahlia Learning Centre", "Maple Court Offices", "Ambergate Distribution Centre", "Summit Learning Annex", "Bayfront Business Suites", "Orchard Logistics Depot", "Bridgeview College", "Willow Commercial Centre", "Evergreen Industrial Annex", "Horizon Academy", "Hillcrest Office Suites", "Elmwood Distribution Park"];
  extraSites.forEach((name, index) => {
    const contract = [2, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3][index];
    properties.push({ id: "property-" + (index + 6), name, contractId: "contract-" + contract, categoryId: "category-" + [0, 1, 4][contract - 1], address: "Fictional site · Klang Valley", contact: clients[contract - 1].contact, active: true });
  });
  const areas = properties.flatMap((property, index) => [
    [index === 4 ? "Operations Block" : "Block A", "Ground Floor", "Main Lobby"],
    ["Block A", "Level 1", index === 4 ? "Staff Washroom" : "Male Washroom"],
    ["Block B", "Ground Floor", index < 2 ? "Lecture Hall" : "Reception"],
    ["Block B", "Level 2", "Corridor"],
  ].map(([building, floor, name], area) => ({
    id: "area-" + (index + 1) + "-" + (area + 1), propertyId: property.id, name, building: index === 4 && area === 0 ? "" : building, floor: index === 4 && area === 0 ? "" : floor,
    instructions: area === 1 ? "Disinfect contact surfaces and fixtures, mop the floor and replenish consumables." : "Remove waste, wipe high-touch surfaces and clean floors. Check the area before leaving.",
    sensitive: area === 1, active: true,
  })));
  const names = ["Amir Hakim", "Siti Aishah", "Raj Kumar", "Nur Izzati", "Farid Ismail", "Mei Xin", "Hafiz Rahman", "Anita Devi", "Syafiq Azman", "Aina Sofea", "Roshan Pillai", "Muhammad Iqbal", "Hani Zulkifli", "Wong Jian", "Azlina Omar", "Muthu Selvan", "Fahmi Noor", "Nabilah Idris", "Yusuf Kamal", "Liyana Musa"];
  const givenNames = ["Aiman", "Lina", "Ravi", "Maya", "Yusri", "Zara", "Hakimi", "Devi", "Roshan", "Arif", "Nisha", "Farah", "Iskandar", "Rina", "Vijay", "Asha", "Hafiz"];
  for (const surname of ["Raman", "Yusof", "Kamal"]) names.push(...givenNames.map(name => name + " " + surname));
  const employees: Employee[] = names.map((name, index) => {
    const number = String(index + 1).padStart(2, "0");
    const property = properties[index < 20 ? Math.floor(index / 4) : 5 + (index - 20) % extraSites.length];
    return { id: "worker-" + number, code: "JJS-" + number.padStart(3, "0"), name, phone: "+60 11-0000 " + number.padStart(4, "0"),
      email: index === 0 ? demoAccounts.worker.email : "worker" + number + "@jjs.example", active: true,
      propertyIds: [property.id], areaIds: areas.filter(area => area.propertyId === property.id).map(area => area.id),
      ...(index % 3 === 2 ? { passportNumber: "DEMO-" + number.padStart(4, "0"), passportExpiry: addDays(today, index === 5 ? 14 : 180 + index), permitExpiry: addDays(today, index === 2 ? 14 : 20 + index) } : {}) };
  });
  const todayStatuses: TaskStatus[] = ["Verified", "Verified", "Completed", "In Progress", "Available", "Scheduled", "Correction Required", "Scheduled", "Verified", "Verified", "Completed", "Available", "Scheduled", "Verified", "In Progress", "Verified", "Completed", "Verified", "Verified", "Scheduled", "Verified", "Available", "Verified", "Scheduled"];
  const tasks = todayStatuses.map((status, index) => {
    const area = areas[index % areas.length];
    const property = properties.find(item => item.id === area.propertyId)!;
    const start = status === "Scheduled" ? "14:00" : status === "In Progress" || index === 4 ? "11:00" : "08:00";
    const end = status === "Scheduled" ? "14:50" : status === "In Progress" || index === 4 ? "12:00" : "08:50";
    const employee = index < 8 ? employees[[0, 1, 2, 3, 0, 0, 0, 0][index]] : employees[Math.floor((index % areas.length) / 4) * 4 + index % 4];
    if (!employee.propertyIds.includes(property.id)) employee.propertyIds.push(property.id);
    if (!employee.areaIds.includes(area.id)) employee.areaIds.push(area.id);
    const task = makeTask(area, property, employee.id, area.name + " cleaning", instant(today, start), instant(today, end), now, 10);
    task.id = "task-" + (index + 1);
    task.status = status;
    task.overdue = status === "Available" && index !== 4;
    if (status === "Correction Required") task.feedback = "Please wipe the door handles again and photograph the full cleaned surface.";
    return task;
  });
  const pastDay = addDays(today, -40);
  const past = makeTask(areas[0], properties[0], employees[0].id, "Main lobby cleaning", instant(pastDay, "08:00"), instant(pastDay, "08:50"), instant(pastDay, "08:00"), 10);
  past.id = "task-archive";
  past.status = "Verified";
  tasks.push(past);
  const submissions: Submission[] = tasks.filter(task => ["Verified", "Completed", "Correction Required"].includes(task.status)).map(task => {
    const submitted = instant(dateKey(task.start), "08:42");
    const id = task.id + "-attempt-1";
    const review = task.status === "Completed" ? undefined : { status: task.status === "Verified" ? "Verified" as const : "Rejected" as const, at: instant(dateKey(task.start), "09:05"), feedback: task.feedback };
    task.history = [{ at: task.start, label: "Task available" }, { at: submitted, label: "Evidence submitted" }, ...(review ? [{ at: review.at, label: review.status, note: review.feedback }] : [])];
    return {
      id, taskId: task.id, employeeId: task.employeeId, propertyId: task.propertyId, areaId: task.areaId, submitted, lateMinutes: 0,
      review, photos: (["Before", "After"] as const).map((kind, i) => {
        const captured = instant(dateKey(task.start), i ? "08:39" : "08:02");
        return { id: id + "-" + i, kind, captured, uploaded: submitted, expires: expiry(captured), bytes: task === past ? (i ? 62000 : 58000) : (i ? 84000 : 73000),
          hash: id + "-" + i, path: id + "/" + kind.toLowerCase(), sample: i ? "after" : "before", expired: task === past && i === 0 };
      }),
    };
  });
  const referenceSchedules = referenceRosters(employees, areas, addDays(today, 1));
  return {
    categories, clients, contracts, properties, areas, employees, tasks, submissions, now,
    schedules: [...areas.slice(0, 6).map((area, i) => ({ id: "roster-" + i, name: area.name + " routine", areaId: area.id, employeeId: employees[i].id,
      days: [1, 2, 3, 4, 5], periods: [{ id: "am", start: "08:00", end: "08:50" }, { id: "pm", start: "14:00", end: "14:50" }], active: true, from: addDays(today, 1), reminders: 10 })), ...referenceSchedules],
    complaints: [
      { id: "complaint-1", clientId: "client-1", propertyId: "property-1", areaId: "area-1-2", taskId: "task-2", employeeId: "worker-02", category: "Washroom hygiene issue", description: "Please check the soap dispenser and re-clean the basin counter by the entrance.", status: "Open", created: instant(today, "10:26"), history: [{ at: instant(today, "10:26"), label: "Complaint received" }], photos: [] },
      { id: "complaint-2", clientId: "client-2", propertyId: "property-3", areaId: "area-3-4", category: "Waste not removed", description: "The recycling bin by the rear entrance is full.", status: "Under Review", created: instant(today, "09:42"), history: [{ at: instant(today, "09:42"), label: "Complaint received" }], photos: [] },
      { id: "complaint-3", clientId: "client-1", propertyId: "property-2", areaId: "area-2-3", category: "Unsatisfactory cleaning", description: "Dust on the front row of desks.", status: "Resolved", created: instant(addDays(today, -1), "10:00"), history: [{ at: instant(addDays(today, -1), "10:00"), label: "Complaint received" }, { at: instant(addDays(today, -1), "14:10"), label: "Resolved" }], photos: [] },
    ],
    notices: [
      { id: "seed-admin-1", role: "admin", title: "New client complaint", detail: "Meridian University · " + areaLabel(areas[1]), at: instant(today, "10:26"), read: false, complaintId: "complaint-1" },
      { id: "seed-admin-2", role: "admin", title: "Cleaning completed", detail: "Lecture Hall cleaning · Meridian University", at: instant(today, "08:42"), read: false, taskId: "task-3" },
      { id: "seed-worker", role: "worker", owner: "worker-01", title: "Corrective cleaning requested", detail: tasks[6].feedback!, at: instant(today, "09:05"), read: false, taskId: tasks[6].id },
      { id: "seed-client", role: "client", owner: "client-1", title: "Complaint received", detail: "Washroom hygiene issue · Meridian University", at: instant(today, "10:26"), read: false, complaintId: "complaint-1" },
    ],
    attendance: employees.slice(0, 17).map((worker, i) => ({ employeeId: worker.id, day: today, start: instant(today, i > 14 ? "08:23" : "07:55") })),
    cleanup: [], replacements: [], settings: { holdComplaints: false, reminder: 10 },
  };
}

export function addCoverageFixtures(db: DB) {
  if (db.replacements) return false;
  const fixtures = seed(new Date(db.now));
  const newSites = fixtures.properties.slice(5).filter(site => !db.properties.some(record => record.id === site.id));
  const siteIds = new Set(newSites.map(site => site.id));
  db.properties.push(...newSites);
  db.areas.push(...fixtures.areas.filter(area => siteIds.has(area.propertyId)));
  db.employees.push(...fixtures.employees.slice(20).filter(employee => !db.employees.some(record => record.id === employee.id || record.code === employee.code || record.email === employee.email)));
  db.replacements = [];
  return true;
}
