// Run with `pnpm test` in this folder (needs the Firebase CLI and Java).
import { readFileSync } from "node:fs";
import { after, beforeEach, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
} from "firebase/firestore";

const env = await initializeTestEnvironment({
  projectId: "demo-margin",
  firestore: {
    rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"),
    host: "127.0.0.1",
    port: 8080,
  },
});

const NOTE = "users/alice/notes/n1";
const note = () => ({
  title: "t",
  content: "c",
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now(),
});
// The same queries and writes as NotesService.swift.
const list = (db) =>
  getDocs(query(collection(db, "users/alice/notes"), orderBy("updatedAt", "desc")));

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled((context) =>
    setDoc(doc(context.firestore(), NOTE), note())
  );
});
after(() => env.cleanup());

test("owner can list, create, update and delete their notes", async () => {
  const db = env.authenticatedContext("alice").firestore();
  await assertSucceeds(list(db));
  await assertSucceeds(setDoc(doc(db, "users/alice/notes/n2"), note()));
  await assertSucceeds(
    updateDoc(doc(db, NOTE), { title: "x", content: "y", updatedAt: Timestamp.now() })
  );
  await assertSucceeds(deleteDoc(doc(db, NOTE)));
});

for (const [who, context] of [
  ["another user", () => env.authenticatedContext("bob")],
  ["a signed-out client", () => env.unauthenticatedContext()],
]) {
  test(`${who} cannot read or write the notes`, async () => {
    const db = context().firestore();
    await assertFails(list(db));
    await assertFails(getDoc(doc(db, NOTE)));
    await assertFails(setDoc(doc(db, "users/alice/notes/n2"), note()));
    await assertFails(updateDoc(doc(db, NOTE), { title: "x" }));
    await assertFails(deleteDoc(doc(db, NOTE)));
  });
}

test("paths the app does not use are closed, even to the owner", async () => {
  const db = env.authenticatedContext("alice").firestore();
  await assertFails(getDoc(doc(db, "users/alice")));
  await assertFails(setDoc(doc(db, "users/alice"), { a: 1 }));
  await assertFails(setDoc(doc(db, "other/x"), { a: 1 }));
});
