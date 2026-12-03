import type { Area, Employee, Schedule } from "./model";

type Routine = [area: string, floor: string, duty: string, instructions: string, sessions: string[], sensitive?: boolean];
const warehouse: Routine[] = [
  ["Main Lobby", "Ground Floor", "Sweep and mop lobby", "Sweep loose debris, wet mop and place a wet-floor sign until dry.", ["08:00–09:30"]],
  ["Lobby Entrance", "Ground Floor", "Sweep entrance", "Sweep the paved area outside the lobby.", ["09:30–10:00"]],
  ["Staff Washroom", "Level 1", "Clean washroom", "Clean fixtures, floors and high-touch surfaces.", ["10:10–11:00"], true],
  ["Washroom Entrance", "Level 1", "Clean washroom entrance", "Sweep and mop the corridor outside the washroom.", ["11:00–12:00"]],
  ["Warehouse", "Level 1", "Sweep warehouse", "Sweep accessible warehouse aisles and report obstructions.", ["12:00–13:00"]],
  ["Warehouse", "Level 3", "Sweep warehouse", "Sweep accessible warehouse aisles and report obstructions.", ["13:45–14:30"]],
  ["Main Lobby", "Ground Floor", "Wipe lobby glass", "Wipe reachable entrance glazing and check for streaks.", ["14:30–15:00"]],
  ["Connecting Stairwell", "Levels 1–2", "Sweep and mop connecting floors", "Sweep and mop the route from Level 2 to Level 1.", ["15:00–16:00"]],
  ["Break Area", "Level 2", "Wipe tables", "Wipe clear tables and dry the surfaces.", ["16:00–16:30"]],
  ["Waste Collection Route", "", "Collect site waste", "Collect waste from Level 1, washrooms, warehouses and the lobby.", ["16:30–17:15"], true],
];
const office: Routine[] = [
  ["Pantry", "Level 2", "Clean pantry", "Clean the pantry sink, worktops and floor.", ["08:00–09:00", "12:00–13:00"]],
  ["Female Washroom", "Ground Floor", "Clean female washroom", "Clean fixtures and floors. Check supplies.", ["09:00–10:00"], true],
  ["Female Washroom", "Level 1", "Clean female washroom", "Clean fixtures and floors. Check supplies.", ["10:10–11:00"], true],
  ["Female Washroom", "Level 2", "Clean female washroom", "Clean fixtures and floors. Check supplies.", ["11:00–12:00"], true],
  ["Pantry", "Level 2", "Wipe pantry tables", "Wipe tables and dry the surfaces.", ["13:45–14:20"]],
  ["Office Landing", "Level 1", "Clean glass and mirrors", "Wipe glass and mirrors and check for streaks.", ["14:20–15:00"]],
  ["Staircase", "", "Sweep and mop stairs", "Sweep and mop accessible stair treads and landings.", ["15:15–16:00"]],
  ["Female Washroom Waste Route", "", "Collect washroom waste", "Empty the designated bins in the female washrooms.", ["16:00–16:20"], true],
  ["Office", "Level 1", "Wipe office tables and glass", "Wipe clear tables and reachable glass and mirrors.", ["16:20–17:15"]],
];

export function referenceRosters(employees: Employee[], areas: Area[], from: string): Schedule[] {
  const assignments = [
    { routines: warehouse, workers: [employees[16], employees[17]], propertyId: "property-5", building: "Operations Block" },
    { routines: office, workers: [employees[12]], propertyId: "property-4", building: "Office Wing" },
  ];
  return assignments.flatMap(({ routines, workers, propertyId, building }, site) => routines.flatMap(([name, floor, duty, instructions, sessions, sensitive], index) => {
    let area = areas.find(a => a.propertyId === propertyId && a.building === building && a.floor === floor && a.name === name);
    if (!area) {
      area = { id: "reference-area-" + site + "-" + index, propertyId, building, floor, name, instructions, active: true, sensitive: !!sensitive };
      areas.push(area);
    }
    const areaId = area.id;
    return workers.map(worker => {
      if (!worker.areaIds.includes(areaId)) worker.areaIds.push(areaId);
      return {
        id: "reference-" + worker.id + "-" + index, name: duty, instructions, areaId, employeeId: worker.id,
        days: [1, 2, 3, 4, 5], from, reminders: 10, active: true,
        periods: sessions.map((value, period) => {
          const [start, end] = value.split("–");
          return { id: "session-" + period, start, end };
        }),
      };
    });
  }));
}
