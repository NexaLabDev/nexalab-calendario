import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";

export async function requireActiveMember(idToken: string) {
  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!auth || !db) return null;

  const decoded = await auth.verifyIdToken(idToken);
  const email = decoded.email?.toLowerCase();
  if (!email) return null;

  const byUid = await db.collection("employees").doc(decoded.uid).get();
  if (byUid.exists) {
    const emp = byUid.data()!;
    if (emp.active === false) return null;
    return { uid: decoded.uid, email, empId: byUid.id, role: emp.role as string };
  }

  const snap = await db.collection("employees").where("email", "==", email).limit(1).get();
  const doc = snap.docs[0];
  if (!doc) return null;
  const emp = doc.data();
  if (emp.active === false) return null;
  return { uid: decoded.uid, email, empId: doc.id, role: emp.role as string };
}

export function readBearerToken(req: Request, bodyToken?: string) {
  return (
    bodyToken ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    ""
  );
}

export function isBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}
