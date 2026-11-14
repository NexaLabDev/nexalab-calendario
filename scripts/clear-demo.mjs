/**
 * Limpa posts/ideias/tarefas/funcionários demo no Firestore.
 * Mantém o admin real (doc com UID do Auth).
 * Uso: node --env-file=.env.local scripts/clear-demo.mjs
 */
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const DEMO_EMPLOYEE_IDS = new Set([
  "emp_admin_owner",
  "emp_ana",
  "emp_bruno",
  "emp_lu",
]);

const DEMO_EMAILS = new Set([
  "ana@mgmultas.com.br",
  "bruno@mgmultas.com.br",
  "lu@mgmultas.com.br",
]);

function init() {
  if (getApps().length) return getApps()[0];
  const key = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  return initializeApp({
    credential: cert({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
      privateKey: key,
    }),
  });
}

async function deleteAll(db, name) {
  const snap = await db.collection(name).get();
  let batch = db.batch();
  let ops = 0;
  let n = 0;
  for (const doc of snap.docs) {
    batch.delete(doc.ref);
    ops++;
    n++;
    if (ops >= 400) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  }
  if (ops) await batch.commit();
  return n;
}

async function main() {
  init();
  const db = getFirestore();
  const counts = {};
  for (const col of ["ideas", "diverseIdeas", "posts", "tasks"]) {
    counts[col] = await deleteAll(db, col);
  }

  const empSnap = await db.collection("employees").get();
  let batch = db.batch();
  let ops = 0;
  let demoEmps = 0;
  for (const doc of empSnap.docs) {
    const email = String(doc.data().email || "").toLowerCase();
    if (!DEMO_EMPLOYEE_IDS.has(doc.id) && !DEMO_EMAILS.has(email)) continue;
    batch.delete(doc.ref);
    ops++;
    demoEmps++;
    if (ops >= 400) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  }
  if (ops) await batch.commit();
  counts.demoEmployees = demoEmps;

  const remaining = await db.collection("employees").get();
  const emails = remaining.docs
    .map((d) => String(d.data().email || "").toLowerCase())
    .filter(Boolean);

  await db.collection("settings").doc("panel").set(
    {
      allowedEmails: emails,
      approvedTotal: 0,
      demoClearedAt: new Date().toISOString(),
    },
    { merge: true },
  );

  console.log("Demo limpo:", counts);
  console.log("Funcionários restantes:", remaining.size, emails);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
