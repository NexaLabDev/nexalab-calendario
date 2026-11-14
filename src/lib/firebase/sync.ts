"use client";

import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  type Firestore,
} from "firebase/firestore";
import type {
  DiverseIdea,
  Employee,
  Idea,
  Post,
  Task,
} from "@/lib/types";

export const COLLECTIONS = {
  employees: "employees",
  ideas: "ideas",
  diverseIdeas: "diverseIdeas",
  posts: "posts",
  tasks: "tasks",
  settings: "settings",
} as const;

export type PanelSnapshot = {
  employees: Employee[];
  ideas: Idea[];
  diverseIdeas: DiverseIdea[];
  posts: Post[];
  tasks: Task[];
  allowedEmails: string[];
  approvedTotal: number;
};

export function subscribePanelData(
  db: Firestore,
  onData: (partial: Partial<PanelSnapshot>) => void,
) {
  const unsubs = [
    onSnapshot(collection(db, COLLECTIONS.employees), (snap) => {
      const employees = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Employee);
      onData({ employees });
    }),
    onSnapshot(collection(db, COLLECTIONS.ideas), (snap) => {
      const ideas = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Idea);
      onData({ ideas });
    }),
    onSnapshot(collection(db, COLLECTIONS.diverseIdeas), (snap) => {
      const diverseIdeas = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as DiverseIdea);
      onData({ diverseIdeas });
    }),
    onSnapshot(collection(db, COLLECTIONS.posts), (snap) => {
      const posts = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Post);
      onData({ posts });
    }),
    onSnapshot(collection(db, COLLECTIONS.tasks), (snap) => {
      const tasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Task);
      onData({ tasks });
    }),
    onSnapshot(doc(db, COLLECTIONS.settings, "panel"), (snap) => {
      const data = snap.data();
      if (!data) return;
      onData({
        allowedEmails: Array.isArray(data.allowedEmails) ? data.allowedEmails : [],
        approvedTotal: typeof data.approvedTotal === "number" ? data.approvedTotal : 0,
      });
    }),
  ];

  return () => unsubs.forEach((u) => u());
}

export async function upsertDoc(
  db: Firestore,
  col: string,
  id: string,
  data: Record<string, unknown>,
) {
  await setDoc(doc(db, col, id), data, { merge: true });
}

export async function removeDoc(db: Firestore, col: string, id: string) {
  await deleteDoc(doc(db, col, id));
}

export async function saveSettings(
  db: Firestore,
  data: { allowedEmails?: string[]; approvedTotal?: number },
) {
  await setDoc(doc(db, COLLECTIONS.settings, "panel"), data, { merge: true });
}

