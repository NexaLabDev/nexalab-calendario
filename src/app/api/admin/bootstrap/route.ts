import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

/**
 * Cria o primeiro admin no Auth + Firestore quando ainda não existe equipe.
 * Protegido por BOOTSTRAP_SECRET (ou só se employees estiver vazio + secret).
 */
export async function POST(req: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin não configurado" }, { status: 503 });
  }

  let body: { email?: string; password?: string; name?: string; secret?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const expected = process.env.BOOTSTRAP_SECRET || "mg-bootstrap-dev";
  if (body.secret !== expected) {
    return NextResponse.json({ error: "Secret inválido" }, { status: 403 });
  }

  const email = body.email?.trim().toLowerCase() || "";
  const password = body.password || "";
  const name = body.name?.trim() || "Admin";
  if (!email || password.length < 6) {
    return NextResponse.json({ error: "E-mail e senha (mín. 6) obrigatórios" }, { status: 400 });
  }

  const auth = getAdminAuth()!;
  const db = getAdminDb()!;

  const existingAdmins = await db.collection("employees").where("role", "==", "admin").limit(1).get();
  if (!existingAdmins.empty) {
    return NextResponse.json({ error: "Admin já existe. Use o login." }, { status: 409 });
  }

  let user;
  try {
    user = await auth.createUser({
      email,
      password,
      displayName: name,
      emailVerified: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha Auth";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  await db.collection("employees").doc(user.uid).set({
    name,
    email,
    role: "admin",
    active: true,
    color: "#BAFF23",
    authUid: user.uid,
    createdAt: new Date().toISOString(),
  });

  await db.collection("settings").doc("panel").set(
    {
      allowedEmails: [email],
      approvedTotal: 0,
      seededAt: new Date().toISOString(),
    },
    { merge: true },
  );

  return NextResponse.json({ ok: true, uid: user.uid, email });
}
