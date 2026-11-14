import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

const DEMO_EMPLOYEE_IDS = new Set([
  "emp_admin_owner",
  "emp_ana",
  "emp_bruno",
  "emp_lu",
]);

const CONTENT_COLLECTIONS = ["ideas", "diverseIdeas", "posts", "tasks"] as const;

async function requireAdmin(idToken: string) {
  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!auth || !db) return null;
  const decoded = await auth.verifyIdToken(idToken);
  const email = decoded.email?.toLowerCase();
  if (!email) return null;

  const byUid = await db.collection("employees").doc(decoded.uid).get();
  if (byUid.exists) {
    const emp = byUid.data()!;
    if (emp.role === "admin" && emp.active !== false) {
      return { uid: decoded.uid, email };
    }
  }

  const snap = await db.collection("employees").where("email", "==", email).limit(1).get();
  const emp = snap.docs[0]?.data();
  if (!emp || emp.role !== "admin" || emp.active === false) return null;
  return { uid: decoded.uid, email };
}

async function deleteAllInCollection(
  db: NonNullable<ReturnType<typeof getAdminDb>>,
  name: string,
) {
  const snap = await db.collection(name).get();
  let deleted = 0;
  let batch = db.batch();
  let ops = 0;
  for (const doc of snap.docs) {
    batch.delete(doc.ref);
    ops += 1;
    deleted += 1;
    if (ops >= 400) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  }
  if (ops > 0) await batch.commit();
  return deleted;
}

/**
 * Apaga posts/ideias/tarefas de demonstração e funcionários seed (emp_*).
 * Mantém o admin real criado no Auth/Firestore.
 */
export async function POST(req: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin não configurado" }, { status: 503 });
  }

  const token =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    "";
  if (!token) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  let admin;
  try {
    admin = await requireAdmin(token);
  } catch {
    return NextResponse.json({ error: "Token inválido" }, { status: 401 });
  }
  if (!admin) {
    return NextResponse.json({ error: "Só o admin pode limpar" }, { status: 403 });
  }

  const db = getAdminDb()!;
  const counts: Record<string, number> = {};

  for (const col of CONTENT_COLLECTIONS) {
    counts[col] = await deleteAllInCollection(db, col);
  }

  const empSnap = await db.collection("employees").get();
  let demoEmps = 0;
  let batch = db.batch();
  let ops = 0;
  for (const doc of empSnap.docs) {
    const data = doc.data();
    const isDemoId = DEMO_EMPLOYEE_IDS.has(doc.id);
    const isDemoEmail =
      typeof data.email === "string" &&
      (data.email === "ana@mgmultas.com.br" ||
        data.email === "bruno@mgmultas.com.br" ||
        data.email === "lu@mgmultas.com.br");
    if (!isDemoId && !isDemoEmail) continue;
    batch.delete(doc.ref);
    ops += 1;
    demoEmps += 1;
    if (ops >= 400) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  }
  if (ops > 0) await batch.commit();
  counts.demoEmployees = demoEmps;

  const remaining = await db.collection("employees").get();
  const emails = remaining.docs
    .map((d) => String(d.data().email || "").toLowerCase())
    .filter(Boolean);

  await db.collection("settings").doc("panel").set(
    {
      allowedEmails: emails.length ? emails : [admin.email],
      approvedTotal: 0,
      demoClearedAt: new Date().toISOString(),
    },
    { merge: true },
  );

  return NextResponse.json({ ok: true, deleted: counts });
}
