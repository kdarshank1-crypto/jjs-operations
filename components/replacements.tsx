"use client";

import { useState } from "react";
import { dateKey, isOpen, prettyDate, type View } from "@/lib/model";
import { Badge, Empty, Field, PageHeading, Panel, TaskRows, type ActionFn } from "./common";
import { Button } from "./ui/button";

export function Replacements({ view, action, busy, onTask, preview }: {
  view: View; action: ActionFn; busy: boolean; onTask: (id: string) => void; preview: (id: string) => void;
}) {
  const [absentId, setAbsent] = useState("");
  const [replacementId, setReplacement] = useState("");
  const day = dateKey(view.now);
  const history = view.replacements ?? [];
  const today = view.tasks.filter(task => dateKey(task.start) === day && isOpen(task));
  const scheduled = new Set(today.map(task => task.employeeId));
  const absentToday = new Set(history.filter(record => record.day === day).map(record => record.absentId));
  const duties = today.filter(task => task.employeeId === absentId);
  const name = (id: string) => view.employees.find(employee => employee.id === id)?.name ?? "Employee";
  return <>
    <PageHeading title="Worker replacements" description="Record an absence and cover today's unfinished duties."/>
    {view.session.role === "supervisor" && <Panel title="Arrange cover" description={prettyDate(day, true)}>
      <form className="panel-body form-grid" onSubmit={async event => {
        event.preventDefault();
        if (await action("replace", { absentId, replacementId, day })) { setAbsent(""); setReplacement(""); }
      }}>
        <Field label="Absent worker"><select required value={absentId} onChange={event => { setAbsent(event.target.value); setReplacement(""); }}>
          <option value="">Select a worker with open duties</option>
          {view.employees.filter(employee => scheduled.has(employee.id)).map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
        </select></Field>
        <Field label="Replacement worker"><select required value={replacementId} disabled={!absentId} onChange={event => setReplacement(event.target.value)}>
          <option value="">Select an active worker</option>
          {view.employees.filter(employee => employee.active && employee.id !== absentId && !absentToday.has(employee.id)).map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
        </select></Field>
        {!!duties.length && <div className="wide"><strong>{duties.length} {duties.length === 1 ? "duty" : "duties"} to cover</strong><TaskRows tasks={duties} view={view} onTask={onTask}/></div>}
        <div className="wide"><Button type="submit" disabled={busy || !absentId || !replacementId}>Assign replacement</Button></div>
      </form>
    </Panel>}
    <Panel title="Replacement history" description="See who was scheduled and who took over.">
      <div className="panel-body">{history.length ? history.map(record => <div className="record-row" key={record.id}>
        <div className="record-main"><strong>{name(record.absentId)} covered by {name(record.replacementId)}</strong><small>{prettyDate(record.day)} · {record.taskIds.length} {record.taskIds.length === 1 ? "duty" : "duties"}</small></div>
        <Badge status="Assigned"/>
        {view.session.role === "supervisor" && <Button variant="outline" size="sm" onClick={() => preview(record.replacementId)}>Explore worker portal</Button>}
      </div>) : <Empty title="No replacements recorded"/>}</div>
    </Panel>
  </>;
}
