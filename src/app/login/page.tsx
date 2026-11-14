"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { ArrowRight, CalendarDays, Lightbulb, SunMedium } from "lucide-react";
import { Button, Field, Input } from "@/components/ui";
import { NexaBrand } from "@/components/nexa-brand";
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase/client";
import { COLLECTIONS } from "@/lib/firebase/sync";
import { useMarketingStore } from "@/store/marketing-store";

const features = [
  { icon: SunMedium, text: "Checklist dos posts do dia" },
  { icon: CalendarDays, text: "Calendário dos dois Instagrams" },
  { icon: Lightbulb, text: "Banco de ideias e referências" },
];

export default function LoginPage() {
  const router = useRouter();
  const loginWithEmail = useMarketingStore((s) => s.loginWithEmail);
  const loginDemo = useMarketingStore((s) => s.loginDemo);
  const firebaseReady = isFirebaseConfigured();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function enterEmailPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      if (!auth) {
        setError("Firebase não configurado. Defina as variáveis NEXT_PUBLIC_FIREBASE_*.");
        return;
      }
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const mail = (cred.user.email || email).trim().toLowerCase();
      let ok = loginWithEmail({
        id: cred.user.uid,
        email: mail,
        name: cred.user.displayName || undefined,
      });
      if (!ok) {
        const db = getFirebaseDb();
        const empSnap = db
          ? await getDoc(doc(db, COLLECTIONS.employees, cred.user.uid))
          : null;
        const emp = empSnap?.exists() ? empSnap.data() : null;
        if (emp && emp.active !== false) {
          useMarketingStore.setState({
            user: {
              id: cred.user.uid,
              email: mail,
              name: String(emp.name || cred.user.displayName || mail),
              role: emp.role === "admin" ? "admin" : "editor",
              employeeId: empSnap!.id,
            },
          });
          ok = true;
        }
      }
      if (!ok) {
        setError("Este e-mail não está na equipe ou está inativo. Peça ao admin.");
        await auth.signOut();
        return;
      }
      router.replace("/calendario");
    } catch (err) {
      const code = typeof err === "object" && err && "code" in err ? String((err as { code: string }).code) : "";
      if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
        setError("E-mail ou senha incorretos.");
      } else if (code === "auth/too-many-requests") {
        setError("Muitas tentativas. Aguarde um pouco e tente de novo.");
      } else if (code === "permission-denied") {
        setError("Sem permissão no Firestore. Publique as regras em firebase/firestore.rules.");
      } else {
        setError(
          code
            ? `Não foi possível entrar (${code}).`
            : "Não foi possível entrar. Tente de novo.",
        );
      }
    } finally {
      setLoading(false);
    }
  }

  function enterDemo() {
    loginDemo();
    router.replace("/calendario");
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-surface px-4 py-10">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[720px] -translate-x-1/2 rounded-full bg-brand/25 blur-[120px]"
        aria-hidden
      />

      <div className="animate-pop-in relative w-full max-w-[420px]">
        <div className="rounded-3xl border border-white/10 bg-[#141914]/90 p-7 shadow-[0_40px_120px_rgba(0,0,0,0.5)] backdrop-blur-xl sm:p-9">
          <NexaBrand />

          <p className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-brand">
            Marketing interno
          </p>
          <h1 className="font-display mt-2 text-[28px] leading-tight text-white">
            Painel de Marketing
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/55">
            Ideias, inspirações e programação dos Instagrams Franquias e App MG CNH.
          </p>

          <ul className="mt-6 space-y-2.5">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/75">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06]">
                  <Icon className="h-3.5 w-3.5 text-white/80" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>

          <form className="mt-8 space-y-3 dark" onSubmit={(e) => void enterEmailPassword(e)}>
            <Field label="E-mail">
              <Input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seuemail@empresa.com.br"
                required
                className="border-white/10 bg-white/[0.04] text-white placeholder:text-white/35"
              />
            </Field>
            <Field label="Senha">
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                className="border-white/10 bg-white/[0.04] text-white placeholder:text-white/35"
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={loading || !firebaseReady}>
              {loading ? "Entrando..." : "Entrar"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {!firebaseReady ? (
            <Button
              size="lg"
              variant="ghost"
              className="mt-2.5 w-full text-white/70 hover:bg-white/5 hover:text-white"
              onClick={enterDemo}
            >
              Entrar (modo local / demo)
            </Button>
          ) : null}

          {error ? (
            <p className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-sm text-red-300" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <p className="mt-5 px-2 text-center text-xs leading-relaxed text-white/40">
          {firebaseReady
            ? "Login com e-mail e senha. Contas criadas pelo admin em Configurações."
            : "Configure o Firebase no .env.local para login em nuvem. Demo local disponível."}
        </p>
      </div>
    </main>
  );
}
