"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Camera, CheckCircle2, CircleDashed, Plus, Trash2 } from "lucide-react";
import { toast } from "@/components/toast";
import { EmployeeAvatar } from "@/components/employee-avatar";
import { Badge, Button, Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { ACCOUNTS } from "@/lib/types";
import { ensureNotificationPermission, notificationPermission } from "@/lib/notifications";
import { ADMIN_EMPLOYEE_ID as ADMIN_ID } from "@/lib/seed";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase/client";
import { uploadAvatarToCloud } from "@/lib/media-cloud";
import { isValidEmail } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

function parseEmails(text: string) {
  return text
    .split(/[\n,;]/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export default function ConfigPage() {
  const allowedEmails = useMarketingStore((s) => s.allowedEmails);
  const setAllowedEmails = useMarketingStore((s) => s.setAllowedEmails);
  const employees = useMarketingStore((s) => s.employees);
  const addEmployee = useMarketingStore((s) => s.addEmployee);
  const updateEmployee = useMarketingStore((s) => s.updateEmployee);
  const removeEmployee = useMarketingStore((s) => s.removeEmployee);
  const applyRemote = useMarketingStore((s) => s.applyRemoteSnapshot);
  const isAdmin = useMarketingStore((s) => s.isAdmin);
  const user = useMarketingStore((s) => s.user);

  /** Evita mismatch SSR/client (Zustand persist + isAdmin). */
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const canManageTeam = mounted && isAdmin();

  const [emailsText, setEmailsText] = useState(allowedEmails.join("\n"));
  const [empName, setEmpName] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empPassword, setEmpPassword] = useState("");
  const [empRole, setEmpRole] = useState<"editor" | "admin">("editor");
  const [savingEmp, setSavingEmp] = useState(false);
  const [photoBusyId, setPhotoBusyId] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoTargetRef = useRef<string | null>(null);
  const [notifState, setNotifState] = useState<ReturnType<typeof notificationPermission>>("default");
  const firebaseReady = isFirebaseConfigured();

  useEffect(() => {
    setNotifState(notificationPermission());
    setEmailsText(useMarketingStore.getState().allowedEmails.join("\n"));
  }, []);

  const parsed = parseEmails(emailsText);
  const invalid = parsed.filter((e) => !isValidEmail(e));
  const dirty = parsed.join("\n") !== allowedEmails.join("\n");

  function saveEmails() {
    if (invalid.length > 0) return;
    setAllowedEmails(parsed);
    setEmailsText(Array.from(new Set(parsed)).join("\n"));
    toast("Lista de acesso salva");
  }

  async function saveEmployee() {
    if (!isAdmin()) {
      toast("Só o admin gerencia a equipe");
      return;
    }
    if (!empName.trim() || !isValidEmail(empEmail)) {
      toast("Nome e e-mail válidos são obrigatórios");
      return;
    }

    if (firebaseReady) {
      if (empPassword.length < 6) {
        toast("Senha com no mínimo 6 caracteres");
        return;
      }
      setSavingEmp(true);
      try {
        const auth = getFirebaseAuth();
        const token = await auth?.currentUser?.getIdToken();
        if (!token) {
          toast("Faça login com Firebase para criar contas");
          return;
        }
        const res = await fetch("/api/admin/users", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: empName.trim(),
            email: empEmail.trim().toLowerCase(),
            password: empPassword,
            role: empRole,
            idToken: token,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error || "Falha ao criar conta");
          return;
        }
        if (data.employee) {
          applyRemote({
            employees: [...employees.filter((e) => e.id !== data.employee.id), data.employee],
          });
        }
        toast(empRole === "admin" ? "Admin criado no Firebase" : "Editor criado no Firebase");
        setEmpName("");
        setEmpEmail("");
        setEmpPassword("");
        setEmpRole("editor");
      } catch {
        toast("Erro de rede ao criar conta");
      } finally {
        setSavingEmp(false);
      }
      return;
    }

    const created = addEmployee({ name: empName, email: empEmail, role: empRole });
    if (!created) {
      toast("Não foi possível adicionar (e-mail já existe?)");
      return;
    }
    toast("Funcionário adicionado (modo local)");
    setEmpName("");
    setEmpEmail("");
    setEmpPassword("");
    setEmpRole("editor");
  }

  function canEditPhoto(empId: string) {
    if (!mounted) return false;
    if (isAdmin()) return true;
    return user?.employeeId === empId || user?.id === empId;
  }

  function pickPhoto(empId: string) {
    photoTargetRef.current = empId;
    photoInputRef.current?.click();
  }

  async function onPhotoSelected(fileList: FileList | null) {
    const empId = photoTargetRef.current;
    const file = fileList?.[0];
    photoTargetRef.current = null;
    if (!empId || !file) return;
    setPhotoBusyId(empId);
    try {
      const url = await uploadAvatarToCloud(file);
      updateEmployee(empId, { photoUrl: url });
      toast("Foto atualizada");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Falha ao enviar foto");
    } finally {
      setPhotoBusyId(null);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  }

  async function removeEmp(id: string, name: string) {
    if (!isAdmin()) return;
    if (firebaseReady) {
      try {
        const auth = getFirebaseAuth();
        const token = await auth?.currentUser?.getIdToken();
        if (!token) {
          toast("Sessão Firebase necessária");
          return;
        }
        const res = await fetch(`/api/admin/users?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error || "Falha ao remover");
          return;
        }
      } catch {
        toast("Erro ao remover no Firebase");
        return;
      }
    }
    removeEmployee(id);
    toast(`${name} removido da equipe`);
  }

  async function enableNotifications() {
    const p = await ensureNotificationPermission();
    setNotifState(p);
    if (p === "granted") toast("Notificações do Windows liberadas");
    else if (p === "denied") toast("Bloqueado no navegador — libere nas configurações do Windows/Chrome");
    else toast("Permissão pendente");
  }

  return (
    <div>
      <PageHeader
        title="Configurações"
        subtitle={`Equipe, acesso e notificações. Logado como ${user?.name || "—"} (${user?.role}).`}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-lg text-foreground">Funcionários</h2>
          <p className="mt-1 text-sm text-muted">
            Foto na miniatura, e-mail/senha e perfil Editor (ou Admin).
          </p>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            onChange={(e) => void onPhotoSelected(e.target.files)}
          />
          {!mounted ? (
            <p className="mt-5 text-sm text-muted">Carregando equipe…</p>
          ) : (
            <>
              <ul className="mt-5 space-y-2">
                {employees.map((emp) => (
                  <li
                    key={emp.id}
                    className="flex items-center gap-3 rounded-xl border border-line px-3 py-3"
                  >
                    <div className="relative shrink-0">
                      <EmployeeAvatar
                        name={emp.name}
                        color={emp.color}
                        photoUrl={emp.photoUrl}
                        size="lg"
                      />
                      {canEditPhoto(emp.id) ? (
                        <button
                          type="button"
                          className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-panel text-foreground shadow-sm hover:bg-background disabled:opacity-50"
                          title="Trocar foto"
                          disabled={photoBusyId === emp.id}
                          onClick={() => pickPhoto(emp.id)}
                        >
                          <Camera className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">{emp.name}</p>
                      <p className="truncate text-sm text-muted">{emp.email}</p>
                    </div>
                    <Badge color={emp.role === "admin" ? "#BAFF23" : emp.color}>
                      {emp.role === "admin" ? "Admin" : "Editor"}
                    </Badge>
                    {canManageTeam && emp.id !== ADMIN_ID && emp.role !== "admin" ? (
                      <button
                        type="button"
                        className="rounded-lg p-1.5 text-soft hover:bg-black/[0.05] hover:text-[#b4111f]"
                        onClick={() => void removeEmp(emp.id, emp.name)}
                        aria-label={`Remover ${emp.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>

              {canManageTeam ? (
                <div className="mt-4 space-y-3 border-t border-line pt-4">
                  <Field label="Novo colaborador — nome">
                    <Input value={empName} onChange={(e) => setEmpName(e.target.value)} placeholder="Nome" />
                  </Field>
                  <Field label="E-mail">
                    <Input
                      value={empEmail}
                      onChange={(e) => setEmpEmail(e.target.value)}
                      placeholder="email@mgmultas.com.br"
                    />
                  </Field>
                  <Field label="Senha inicial">
                    <Input
                      type="password"
                      value={empPassword}
                      onChange={(e) => setEmpPassword(e.target.value)}
                      placeholder={firebaseReady ? "Mín. 6 caracteres" : "Opcional no modo local"}
                      autoComplete="new-password"
                    />
                  </Field>
                  <Field label="Perfil" hint="Editor: cria e edita conteúdo. Admin: gerencia equipe.">
                    <Select
                      value={empRole}
                      onChange={(e) => setEmpRole(e.target.value as "editor" | "admin")}
                    >
                      <option value="editor">Editor</option>
                      <option value="admin">Admin</option>
                    </Select>
                  </Field>
                  <Button onClick={() => void saveEmployee()} disabled={savingEmp}>
                    <Plus className="h-4 w-4" />
                    {savingEmp ? "Criando..." : "Criar conta"}
                  </Button>
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted">
                  Você pode trocar a sua foto. Só o admin cadastra novos funcionários.
                </p>
              )}
            </>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg text-foreground">Notificações Windows</h2>
            <p className="mt-1 text-sm text-muted">
              Aviso ao atribuir tarefa ou aprovar post (toast do sistema via navegador).
            </p>
            <div className="mt-4 flex items-center gap-3">
              <Bell className="h-5 w-5 text-brand" />
              <div className="flex-1 text-sm">
                Status:{" "}
                <strong>
                  {notifState === "granted"
                    ? "ativado"
                    : notifState === "denied"
                      ? "bloqueado"
                      : notifState === "unsupported"
                        ? "não suportado"
                        : "pendente"}
                </strong>
              </div>
              <Button variant="secondary" onClick={() => void enableNotifications()}>
                Ativar
              </Button>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg text-foreground">Perfis Instagram</h2>
            <ul className="mt-4 space-y-2">
              {ACCOUNTS.map((account) => (
                <li
                  key={account.key}
                  className="flex items-center gap-3 rounded-xl border border-line px-3 py-3"
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-white"
                    style={{ backgroundColor: account.color }}
                  >
                    {account.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground">{account.name}</p>
                    <p className="truncate text-sm text-muted">{account.handle}</p>
                  </div>
                  <Badge color={account.color}>{account.key}</Badge>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-lg text-foreground">Acesso (e-mails)</h2>
            <div className="mt-4 space-y-4">
              <Field
                label="E-mails liberados"
                htmlFor="allowlist"
                hint={`${parsed.length} e-mail(s)`}
                error={invalid.length > 0 ? `E-mail inválido: ${invalid.join(", ")}` : null}
              >
                <Textarea
                  id="allowlist"
                  rows={5}
                  value={emailsText}
                  onChange={(e) => setEmailsText(e.target.value)}
                  aria-invalid={invalid.length > 0}
                  spellCheck={false}
                  className="font-mono text-[13px]"
                />
              </Field>
              <Button onClick={saveEmails} disabled={!dirty || invalid.length > 0 || !canManageTeam}>
                Salvar lista de acesso
              </Button>
              <div className="flex items-start gap-3 rounded-xl bg-background p-3.5">
                {firebaseReady ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                ) : (
                  <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-soft" />
                )}
                <div className="text-sm">
                  <p className="font-medium text-foreground">
                    Firebase {firebaseReady ? "configurado" : "ainda não configurado"}
                  </p>
                  <p className="mt-0.5 text-muted">
                    {firebaseReady
                      ? "Login e-mail/senha + Firestore. Arquivos no Vercel Blob."
                      : "Modo local: dados neste navegador até configurar o .env."}
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
