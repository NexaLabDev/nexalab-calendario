import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { EMPLOYEE_COLORS } from "@/lib/types";

type Body = {
  name?: string;
  email?: string;
  password?: string;
  role?: "admin" | "editor";
  idToken?: string;
};

async function requireAdmin(idToken: string) {
  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!auth || !db) return null;
  const decoded = await auth.verifyIdToken(idToken);
  const email = decoded.email?.toLowerCase();
  if (!email) return null;

  const snap = await db.collection("employees").where("email", "==", email).limit(1).get();
  const emp = snap.docs[0]?.data();
  if (!emp || emp.role !== "admin" || emp.active === false) return null;
  return { uid: decoded.uid, email, empId: snap.docs[0]!.id };
}

export async function POST(req: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Firebase Admin não configurado no servidor." },
      { status: 503 },
    );
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const idToken =
    body.idToken ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    "";
  if (!idToken) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  let admin;
  try {
    admin = await requireAdmin(idToken);
  } catch {
    return NextResponse.json({ error: "Token inválido" }, { status: 401 });
  }
  if (!admin) {
    return NextResponse.json({ error: "Só o admin pode criar contas" }, { status: 403 });
  }

  const name = body.name?.trim() || "";
  const email = body.email?.trim().toLowerCase() || "";
  const password = body.password || "";
  const role = body.role === "admin" ? "admin" : "editor";

  if (!name || !email || password.length < 6) {
    return NextResponse.json(
      { error: "Nome, e-mail e senha (mín. 6 caracteres) são obrigatórios" },
      { status: 400 },
    );
  }

  const auth = getAdminAuth()!;
  const db = getAdminDb()!;

  const existing = await db.collection("employees").where("email", "==", email).limit(1).get();
  if (!existing.empty) {
    return NextResponse.json({ error: "E-mail já existe na equipe" }, { status: 409 });
  }

  let userRecord;
  try {
    userRecord = await auth.createUser({
      email,
      password,
      displayName: name,
      emailVerified: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao criar usuário Auth";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const countSnap = await db.collection("employees").get();
  const color = EMPLOYEE_COLORS[countSnap.size % EMPLOYEE_COLORS.length]!;
  const empId = userRecord.uid;

  const employee = {
    name,
    email,
    role,
    active: true,
    color,
    authUid: userRecord.uid,
    createdAt: new Date().toISOString(),
    createdBy: admin.uid,
  };

  await db.collection("employees").doc(empId).set(employee);

  const settingsRef = db.collection("settings").doc("panel");
  const settings = await settingsRef.get();
  const allowed = new Set<string>(
    Array.isArray(settings.data()?.allowedEmails) ? settings.data()!.allowedEmails : [],
  );
  allowed.add(email);
  await settingsRef.set({ allowedEmails: Array.from(allowed) }, { merge: true });

  return NextResponse.json({
    employee: { id: empId, ...employee },
  });
}

export async function DELETE(req: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin não configurado" }, { status: 503 });
  }

  const { searchParams } = new URL(req.url);
  const empId = searchParams.get("id");
  const idToken = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!empId || !idToken) {
    return NextResponse.json({ error: "Parâmetros inválidos" }, { status: 400 });
  }

  let admin;
  try {
    admin = await requireAdmin(idToken);
  } catch {
    return NextResponse.json({ error: "Token inválido" }, { status: 401 });
  }
  if (!admin) {
    return NextResponse.json({ error: "Só o admin pode remover" }, { status: 403 });
  }

  const auth = getAdminAuth()!;
  const db = getAdminDb()!;
  const empRef = db.collection("employees").doc(empId);
  const empSnap = await empRef.get();
  if (!empSnap.exists) {
    return NextResponse.json({ error: "Funcionário não encontrado" }, { status: 404 });
  }
  const emp = empSnap.data()!;
  if (emp.role === "admin") {
    return NextResponse.json({ error: "Não remova o admin por aqui" }, { status: 400 });
  }

  try {
    await auth.deleteUser(emp.authUid || empId);
  } catch {
    /* user may already be gone in Auth */
  }
  await empRef.delete();

  if (emp.email) {
    const settingsRef = db.collection("settings").doc("panel");
    const settings = await settingsRef.get();
    const allowed = (settings.data()?.allowedEmails || []).filter(
      (e: string) => e !== emp.email,
    );
    await settingsRef.set({ allowedEmails: allowed }, { merge: true });
  }

  return NextResponse.json({ ok: true });
}
