"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Plus, Sparkles } from "lucide-react";
import { EmployeeAvatar } from "@/components/employee-avatar";
import { toast } from "@/components/toast";
import {
  Button,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";
import { ensureNotificationPermission } from "@/lib/notifications";
import { normalizeTaskStatus, type Task, type TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

const COLUMNS: {
  status: TaskStatus;
  title: string;
  hint: string;
  accent: string;
  wash: string;
}[] = [
  {
    status: "cadastrado",
    title: "Cadastrado",
    hint: "Na fila para começar",
    accent: "#D97706",
    wash: "color-mix(in srgb, #D97706 10%, var(--panel))",
  },
  {
    status: "em_producao",
    title: "Em produção",
    hint: "Sendo feito agora",
    accent: "#2563EB",
    wash: "color-mix(in srgb, #2563EB 10%, var(--panel))",
  },
  {
    status: "feito",
    title: "Feito",
    hint: "Produção concluída",
    accent: "#16A34A",
    wash: "color-mix(in srgb, #16A34A 10%, var(--panel))",
  },
  {
    status: "revisar",
    title: "Revisar",
    hint: "Checagem / ajustes",
    accent: "#7C3AED",
    wash: "color-mix(in srgb, #7C3AED 10%, var(--panel))",
  },
];

export default function TarefasPage() {
  const user = useMarketingStore((s) => s.user);
  const isAdmin = useMarketingStore((s) => s.isAdmin);
  const employees = useMarketingStore((s) => s.employees);
  const tasks = useMarketingStore((s) => s.tasks);
  const addTask = useMarketingStore((s) => s.addTask);
  const updateTask = useMarketingStore((s) => s.updateTask);
  const removeTask = useMarketingStore((s) => s.removeTask);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const canAssign = mounted && isAdmin();

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [assigneeId, setAssigneeId] = useState(
    employees.find((e) => e.role !== "admin" && e.active)?.id || "",
  );
  const [dueAt, setDueAt] = useState("");
  const [focusEmp, setFocusEmp] = useState<string>("all");

  const activeEmployees = employees.filter((e) => e.active);
  /** Só colaboradores recebem tarefas — admin atribui, não é destinatário. */
  const collaborators = activeEmployees.filter((e) => e.role !== "admin");

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (focusEmp === "mine") return t.assigneeId === user?.employeeId;
      if (focusEmp !== "all") return t.assigneeId === focusEmp;
      return true;
    });
  }, [tasks, focusEmp, user?.employeeId]);

  const byStatus = useMemo(() => {
    const map: Record<TaskStatus, Task[]> = {
      cadastrado: [],
      em_producao: [],
      feito: [],
      revisar: [],
    };
    for (const t of filtered) {
      map[normalizeTaskStatus(t.status)].push(t);
    }
    return map;
  }, [filtered]);

  const loadByPerson = useMemo(() => {
    return activeEmployees.map((e) => ({
      emp: e,
      open: tasks.filter(
        (t) => t.assigneeId === e.id && t.status !== "feito" && t.status !== "revisar",
      ).length,
    }));
  }, [activeEmployees, tasks]);

  async function createTask() {
    if (!isAdmin()) {
      toast("Só o admin pode atribuir tarefas");
      return;
    }
    if (!title.trim() || !assigneeId) return;
    await ensureNotificationPermission();
    const task = addTask({
      title,
      note,
      assigneeId,
      dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
    });
    if (task) {
      toast("Tarefa no quadro");
      setOpen(false);
      setTitle("");
      setNote("");
      setDueAt("");
    }
  }

  function move(task: Task, status: TaskStatus) {
    if (task.status === status) return;
    updateTask(task.id, { status });
  }

  return (
    <div className="min-h-full">
      <PageHeader
        eyebrow="Quadro da equipe"
        title="Tarefas"
        subtitle="Visão kanban por etapa — quem faz o quê, sem lista chata."
        actions={
          canAssign ? (
            <Button
              onClick={() => {
                void ensureNotificationPermission();
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Atribuir
            </Button>
          ) : null
        }
      />

      {/* Carga por pessoa */}
      <div className="mb-6 flex gap-3 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFocusEmp("all")}
          className={cn(
            "shrink-0 rounded-2xl border px-4 py-3 text-left transition",
            focusEmp === "all"
              ? "border-brand bg-brand text-white shadow-[0_12px_30px_rgba(225,29,46,0.25)]"
              : "border-line bg-panel hover:border-[#d6d5da]",
          )}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">Equipe</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{tasks.length}</p>
        </button>
        <button
          type="button"
          onClick={() => setFocusEmp("mine")}
          className={cn(
            "shrink-0 rounded-2xl border px-4 py-3 text-left transition",
            focusEmp === "mine"
              ? "border-[#111113] bg-[#111113] text-white"
              : "border-line bg-panel hover:border-[#d6d5da]",
          )}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">Minhas</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {tasks.filter((t) => t.assigneeId === user?.employeeId).length}
          </p>
        </button>
        {loadByPerson.map(({ emp, open: openCount }) => (
          <button
            key={emp.id}
            type="button"
            onClick={() => setFocusEmp(emp.id)}
            className={cn(
              "min-w-[140px] shrink-0 rounded-2xl border px-4 py-3 text-left transition",
              focusEmp === emp.id
                ? "border-transparent text-white"
                : "border-line bg-panel hover:border-[#d6d5da]",
            )}
            style={
              focusEmp === emp.id
                ? { backgroundColor: emp.color, boxShadow: `0 12px 28px ${emp.color}44` }
                : undefined
            }
          >
            <div className="flex items-center gap-2">
              <EmployeeAvatar
                name={emp.name}
                color={emp.color}
                photoUrl={emp.photoUrl}
                size="sm"
                rounded="full"
                className={cn(focusEmp === emp.id && "ring-2 ring-white/40")}
              />
              <p className="truncate text-sm font-semibold">{emp.name.split(" ")[0]}</p>
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{openCount}</p>
            <p className={cn("text-[11px]", focusEmp === emp.id ? "text-white/75" : "text-soft")}>
              em aberto
            </p>
          </button>
        ))}
      </div>

      {/* Kanban */}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => (
          <section
            key={col.status}
            className="flex min-h-[420px] flex-col rounded-[28px] border border-line p-3 sm:p-4"
            style={{ background: col.wash }}
          >
            <header className="mb-3 flex items-end justify-between px-1">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: col.accent }}
                    aria-hidden
                  />
                  <h2 className="text-sm font-semibold text-foreground">{col.title}</h2>
                </div>
                <p className="mt-0.5 text-xs text-muted">{col.hint}</p>
              </div>
              <span
                className="rounded-full px-2.5 py-1 text-xs font-bold tabular-nums text-white"
                style={{ backgroundColor: col.accent }}
              >
                {byStatus[col.status].length}
              </span>
            </header>

            <div className="flex flex-1 flex-col gap-3">
              {byStatus[col.status].length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
                  Vazio por aqui
                </div>
              ) : (
                byStatus[col.status].map((task) => {
                  const emp = employees.find((e) => e.id === task.assigneeId);
                  return (
                    <article
                      key={task.id}
                      className="group relative overflow-hidden rounded-2xl border border-line bg-panel p-4 shadow-[0_10px_40px_rgba(17,17,19,0.06)]"
                    >
                      <span
                        className="absolute inset-y-0 left-0 w-1.5"
                        style={{ backgroundColor: emp?.color || col.accent }}
                        aria-hidden
                      />
                      <div className="pl-2">
                        <p className="text-[15px] font-semibold leading-snug text-foreground">
                          {task.title}
                        </p>
                        {task.note ? (
                          <p className="mt-1.5 line-clamp-2 text-sm text-muted">{task.note}</p>
                        ) : null}

                        <div className="mt-3 flex items-center gap-2">
                          <EmployeeAvatar
                            name={emp?.name || "?"}
                            color={emp?.color}
                            photoUrl={emp?.photoUrl}
                            size="md"
                            rounded="full"
                            className="!h-8 !w-8"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">
                              {emp?.name || "Sem responsável"}
                            </p>
                            {task.dueAt ? (
                              <p className="inline-flex items-center gap-1 text-[11px] text-soft">
                                <CalendarClock className="h-3 w-3" />
                                <span suppressHydrationWarning>
                                  {new Date(task.dueAt).toLocaleString("pt-BR", {
                                    day: "2-digit",
                                    month: "short",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {COLUMNS.filter((c) => c.status !== task.status).map((c) => (
                            <button
                              key={c.status}
                              type="button"
                              onClick={() => move(task, c.status)}
                              className="rounded-full bg-background px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:bg-foreground hover:text-background"
                            >
                              → {c.title}
                            </button>
                          ))}
                          {canAssign ? (
                            <button
                              type="button"
                              onClick={() => {
                                removeTask(task.id);
                                toast("Removida do quadro");
                              }}
                              className="ml-auto rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#b4111f] hover:bg-[#fff1f2] dark:hover:bg-[#3f1518]"
                            >
                              Excluir
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Nova peça no quadro"
        description="Atribua e notifique no Windows"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void createTask()} disabled={!title.trim() || !assigneeId}>
              <Sparkles className="h-4 w-4" />
              Colocar na fila
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Título">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="O que precisa sair?" />
          </Field>
          <Field label="Brief rápido">
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Field label="Colaborador">
            <Select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Selecione</option>
              {collaborators.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Prazo">
            <Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
