"use client";

import { useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase/client";
import { COLLECTIONS, subscribePanelData } from "@/lib/firebase/sync";
import { useMarketingStore } from "@/store/marketing-store";

/**
 * Liga Auth Firebase → sessão Zustand e espelha coleções do Firestore no store.
 */
export function FirebaseAuthBridge() {
  const loginWithEmail = useMarketingStore((s) => s.loginWithEmail);
  const logout = useMarketingStore((s) => s.logout);
  const setHydrated = useMarketingStore((s) => s.setHydrated);
  const applyRemote = useMarketingStore((s) => s.applyRemoteSnapshot);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setHydrated(true);
      return;
    }

    const auth = getFirebaseAuth();
    const db = getFirebaseDb();
    if (!auth || !db) {
      setHydrated(true);
      return;
    }

    let unsubData: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      unsubData?.();
      unsubData = null;

      if (!fbUser?.email) {
        logout();
        setHydrated(true);
        return;
      }

      const ok = loginWithEmail({
        id: fbUser.uid,
        email: fbUser.email,
        name: fbUser.displayName || undefined,
      });

      if (!ok) {
        // Empregados ainda não carregaram — tenta ler direto do Firestore
        try {
          const empSnap = await getDoc(doc(db, COLLECTIONS.employees, fbUser.uid));
          if (empSnap.exists()) {
            const emp = empSnap.data();
            if (emp.active !== false) {
              useMarketingStore.setState({
                user: {
                  id: fbUser.uid,
                  email: fbUser.email.toLowerCase(),
                  name: emp.name || fbUser.displayName || fbUser.email,
                  role: emp.role === "admin" ? "admin" : "editor",
                  employeeId: empSnap.id,
                },
              });
            } else {
              await auth.signOut();
              logout();
              setHydrated(true);
              return;
            }
          } else {
            await auth.signOut();
            logout();
            setHydrated(true);
            return;
          }
        } catch {
          logout();
          setHydrated(true);
          return;
        }
      }

      unsubData = subscribePanelData(db, (partial) => {
        applyRemote(partial);
        // Re-resolve papel quando employees chegam
        const state = useMarketingStore.getState();
        if (state.user?.email && partial.employees) {
          const emp = partial.employees.find(
            (e) => e.email === state.user!.email && e.active !== false,
          );
          if (emp) {
            useMarketingStore.setState({
              user: {
                ...state.user!,
                name: emp.name,
                role: emp.role,
                employeeId: emp.id,
              },
            });
          }
        }
      });

      setHydrated(true);
    });

    return () => {
      unsubAuth();
      unsubData?.();
    };
  }, [applyRemote, loginWithEmail, logout, setHydrated]);

  return null;
}
