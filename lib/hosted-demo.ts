import { z } from "zod";
import { runAction } from "./actions";
import { roles, type DB, type Role, type Session, type View } from "./model";
import { generate, OperationError, purgeVoiceNotes, scopedView, syncDocumentReminders, tick } from "./rules";
import { addCoverageFixtures, demoAccounts, seed } from "./seed";

const databaseName = "jjs-presentation";
const sessionKey = "jjs-presentation-session";
const workspaceStore = "workspaces";
const workspaceKey = "sample-workspace";
const identity = z.object({ role: z.enum(roles), accountId: z.string().max(100).optional() });
const signIn = z.union([identity, z.object({ logout: z.literal(true) })]);
type Identity = { role: Role; accountId?: string };

function openWorkspace() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(workspaceStore);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function editWorkspace<T>(edit: (db: DB) => { value: T; changed?: DB }): Promise<T> {
  const connection = await openWorkspace();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = connection.transaction(workspaceStore, "readwrite");
      const store = transaction.objectStore(workspaceStore);
      const request = store.get(workspaceKey);
      let value: T;
      request.onsuccess = () => {
        try {
          const stored = request.result as DB | undefined;
          const db = stored ?? seed();
          if (!stored) { generate(db); tick(db); }
          const upgraded = addCoverageFixtures(db);
          const remindersChanged = syncDocumentReminders(db, new Date().toISOString());
          const removedAudio = purgeVoiceNotes(db, new Date().toISOString());
          const result = edit(db);
          value = result.value;
          if (result.changed || upgraded || remindersChanged || removedAudio || !stored) store.put(result.changed ?? db, workspaceKey);
        } catch (error) {
          transaction.abort();
          reject(error);
        }
      };
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = () => reject(new Error(transaction.error?.name === "QuotaExceededError"
        ? "Browser storage is full. Reset this demo or free up space and try again."
        : "The demo workspace could not be saved in this browser."));
    });
  } finally {
    connection.close();
  }
}

function activeSession(db: DB, current: Identity): Session | undefined {
  const { role } = current;
  const account = demoAccounts[role];
  if (role === "admin" || role === "supervisor") return { role, id: account.id, name: account.name };
  const accountId = current.accountId ?? account.id;
  const records = role === "worker" ? db.employees : db.clients;
  const person = records.find(row => row.id === accountId && row.active);
  return person ? { role, id: person.id, name: "contact" in person ? person.contact : person.name } : undefined;
}

function tabIdentity() {
  try {
    const result = identity.safeParse(JSON.parse(sessionStorage.getItem(sessionKey) ?? "null"));
    return result.success ? result.data : undefined;
  } catch { return; }
}

export async function loadHostedDemo(): Promise<View | undefined> {
  const current = tabIdentity();
  if (!current) return;
  return editWorkspace(db => {
    const session = activeSession(db, current);
    return { value: session ? scopedView(db, session, true) : undefined };
  });
}

export async function performHostedDemo(action: string, input: unknown): Promise<View | undefined> {
  if (action === "session") {
    const result = signIn.safeParse(input);
    if (!result.success) throw new OperationError("Choose a demo portal.");
    const value = result.data;
    if ("logout" in value) {
      sessionStorage.removeItem(sessionKey);
      return;
    }
    const view = await editWorkspace(db => {
      const session = activeSession(db, value);
      if (!session) throw new OperationError("This demo account is inactive.", 403);
      return { value: scopedView(db, session, true) };
    });
    sessionStorage.setItem(sessionKey, JSON.stringify(value));
    return view;
  }
  const current = tabIdentity();
  if (!current) throw new OperationError("Choose a demo portal first.", 401);
  return editWorkspace(db => {
    const session = activeSession(db, current);
    if (!session) throw new OperationError("This demo account is inactive.", 401);
    const changed = runAction(db, session, action, input, new Date().toISOString());
    if (action === "reset") { generate(changed); tick(changed); }
    syncDocumentReminders(changed, new Date().toISOString());
    return { value: scopedView(changed, session, true), changed };
  });
}
