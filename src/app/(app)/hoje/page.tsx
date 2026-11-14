"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { addDays, format, isBefore, isToday, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock3,
  Download,
  Plus,
  XCircle,
} from "lucide-react";
import { EmployeeAvatar } from "@/components/employee-avatar";
import { PostFormModal } from "@/components/post-form-modal";
import { canDownloadPost, isPostDone } from "@/components/post-row";
import { Badge, Button, Card, PageHeader, StatusPill } from "@/components/ui";
import {
  ACCOUNTS,
  FORMAT_LABEL,
  TASK_STATUS_LABEL,
  getAccount,
  type Post,
  type Task,
} from "@/lib/types";
import { byScheduledAt, cn, isSameDay } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

type Aviso = {
  id: string;
  tone: "danger" | "warn" | "info" | "ok";
  title: string;
  detail: string;
  href?: string;
  onClick?: () => void;
};

const TONE = {
  danger: {
    bg: "bg-[#fff1f2]",
    border: "border-[#f3c4c8]",
    icon: "text-[#b4111f]",
    bar: "#B4111F",
  },
  warn: {
    bg: "bg-[#fff7ed]",
    border: "border-[#f5d0a9]",
    icon: "text-[#d97706]",
    bar: "#D97706",
  },
  info: {
    bg: "bg-[#eff6ff]",
    border: "border-[#bfdbfe]",
    icon: "text-[#2563EB]",
    bar: "#2563EB",
  },
  ok: {
    bg: "bg-[#f0fdf4]",
    border: "border-[#bbf7d0]",
    icon: "text-[#16A34A]",
    bar: "#16A34A",
  },
} as const;

export default function HojePage() {
  const posts = useMarketingStore((s) => s.posts);
  const tasks = useMarketingStore((s) => s.tasks);
  const employees = useMarketingStore((s) => s.employees);
  const approvedTotal = useMarketingStore((s) => s.approvedTotal);
  const user = useMarketingStore((s) => s.user);
  const updateTask = useMarketingStore((s) => s.updateTask);
  const [editing, setEditing] = useState<Post | null>(null);
  const [creating, setCreating] = useState(false);

  const now = new Date();
  const start = startOfDay(now);

  const dash = useMemo(() => {
    const sorted = [...posts].sort(byScheduledAt);
    const todayPosts = sorted.filter((p) => isSameDay(p.scheduledAt, start));
    const overduePosts = sorted.filter(
      (p) => isBefore(new Date(p.scheduledAt), start) && !isPostDone(p),
    );
    const rejected = sorted.filter((p) => p.status === "rejected");
    const readyDownloads = sorted.filter(canDownloadPost);
    const upcoming = sorted.filter((p) => {
      const d = new Date(p.scheduledAt);
      return !isBefore(d, addDays(start, 1)) && isBefore(d, addDays(start, 4));
    });

    const openTasks = tasks.filter(
      (t) => t.status !== "feito" && t.status !== "revisar",
    );
    const myTasks = openTasks.filter((t) => t.assigneeId === user?.employeeId);
    const dueTodayTasks = openTasks.filter(
      (t) => t.dueAt && isToday(new Date(t.dueAt)),
    );
    const overdueTasks = openTasks.filter(
      (t) => t.dueAt && isBefore(new Date(t.dueAt), start),
    );

    return {
      todayPosts,
      overduePosts,
      rejected,
      readyDownloads,
      upcoming,
      openTasks,
      myTasks,
      dueTodayTasks,
      overdueTasks,
    };
  }, [posts, tasks, user?.employeeId, start]);

  const avisos: Aviso[] = useMemo(() => {
    const list: Aviso[] = [];

    for (const p of dash.overduePosts.slice(0, 4)) {
      list.push({
        id: `overdue-${p.id}`,
        tone: "danger",
        title: `Post atrasado · ${getAccount(p.account).name}`,
        detail: p.title,
        onClick: () => setEditing(p),
      });
    }
    for (const t of dash.overdueTasks.slice(0, 3)) {
      const who = employees.find((e) => e.id === t.assigneeId)?.name || "Equipe";
      list.push({
        id: `task-overdue-${t.id}`,
        tone: "warn",
        title: `Tarefa vencida · ${who}`,
        detail: t.title,
        href: "/tarefas",
      });
    }
    for (const p of dash.rejected.slice(0, 3)) {
      list.push({
        id: `rej-${p.id}`,
        tone: "danger",
        title: "Post reprovado",
        detail: p.rejectionReason
          ? `${p.title} — ${p.rejectionReason}`
          : p.title,
        onClick: () => setEditing(p),
      });
    }
    for (const t of dash.dueTodayTasks.slice(0, 3)) {
      list.push({
        id: `due-${t.id}`,
        tone: "info",
        title: "Prazo de tarefa hoje",
        detail: t.title,
        href: "/tarefas",
      });
    }
    if (dash.readyDownloads.length > 0) {
      list.push({
        id: "downloads",
        tone: "ok",
        title: `${dash.readyDownloads.length} pronto(s) para baixar`,
        detail: "Aprovados com mídia — pacote ZIP disponível",
        href: "/calendario",
      });
    }
    if (list.length === 0) {
      list.push({
        id: "all-clear",
        tone: "ok",
        title: "Nada urgente agora",
        detail: "Sem atrasos, reprovações ou prazos críticos no momento.",
      });
    }
    return list;
  }, [dash, employees]);

  const doneToday = dash.todayPosts.filter(isPostDone).length;
  const pct = dash.todayPosts.length
    ? Math.round((doneToday / dash.todayPosts.length) * 100)
    : 0;

  const taskBoard = user?.employeeId ? dash.myTasks : dash.openTasks.slice(0, 8);
  const taskTitle = user?.employeeId ? "Minhas tarefas" : "Tarefas em aberto";

  function emp(id?: string) {
    return employees.find((e) => e.id === id);
  }

  return (
    <div>
      <PageHeader
        eyebrow={format(now, "EEEE, d 'de' MMMM", { locale: ptBR })}
        title="Dashboard"
        subtitle="Tarefas, avisos e o que precisa de atenção hoje."
      />

      {/* KPIs */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Posts hoje"
          value={`${doneToday}/${dash.todayPosts.length}`}
          hint={dash.todayPosts.length ? `${pct}% concluído` : "Nada no calendário"}
          accent="#BAFF23"
        />
        <Kpi
          label="Tarefas abertas"
          value={String(dash.openTasks.length)}
          hint={`${dash.dueTodayTasks.length} com prazo hoje`}
          accent="#2563EB"
        />
        <Kpi
          label="Avisos"
          value={String(
            avisos[0]?.id === "all-clear" ? 0 : avisos.length,
          )}
          hint={
            dash.overduePosts.length + dash.overdueTasks.length > 0
              ? "Há itens atrasados"
              : "Fila sob controle"
          }
          accent="#D97706"
        />
        <Kpi
          label="Aprovados"
          value={String(approvedTotal)}
          hint="Total acumulado"
          accent="#0F766E"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        {/* Avisos */}
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-brand" />
              <h2 className="text-sm font-semibold text-foreground">Avisos</h2>
              <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-xs font-medium text-muted dark:bg-white/10">
                {avisos[0]?.id === "all-clear" ? 0 : avisos.length}
              </span>
            </div>
            <Link
              href="/calendario"
              className="text-xs font-medium text-brand hover:underline"
            >
              Calendário
            </Link>
          </div>
          <ul className="divide-y divide-line">
            {avisos.map((a) => {
              const tone = TONE[a.tone];
              const Icon =
                a.tone === "danger"
                  ? XCircle
                  : a.tone === "warn"
                    ? AlertTriangle
                    : a.tone === "ok"
                      ? CheckCircle2
                      : Clock3;
              const inner = (
                <div className="flex gap-3 px-5 py-3.5 transition hover:bg-background/80">
                  <span
                    className={cn(
                      "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                      tone.bg,
                      tone.border,
                      tone.icon,
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground">{a.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-muted">{a.detail}</p>
                  </div>
                  <ArrowRight className="mt-2 h-4 w-4 shrink-0 text-soft" />
                </div>
              );
              return (
                <li key={a.id}>
                  {a.href ? (
                    <Link href={a.href}>{inner}</Link>
                  ) : a.onClick ? (
                    <button type="button" className="w-full text-left" onClick={a.onClick}>
                      {inner}
                    </button>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        {/* Tarefas */}
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div className="flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-[#2563EB]" />
              <h2 className="text-sm font-semibold text-foreground">{taskTitle}</h2>
              <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-xs font-medium text-muted dark:bg-white/10">
                {taskBoard.length}
              </span>
            </div>
            <Link href="/tarefas" className="text-xs font-medium text-brand hover:underline">
              Ver quadro
            </Link>
          </div>

          {taskBoard.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-muted">
              Nenhuma tarefa em aberto.
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {taskBoard.slice(0, 7).map((task) => (
                <TaskDashRow
                  key={task.id}
                  task={task}
                  assigneeName={emp(task.assigneeId)?.name}
                  assigneeColor={emp(task.assigneeId)?.color}
                  assigneePhoto={emp(task.assigneeId)?.photoUrl}
                  onAdvance={() => {
                    const next =
                      task.status === "cadastrado"
                        ? "em_producao"
                        : task.status === "em_producao"
                          ? "feito"
                          : task.status === "feito"
                            ? "revisar"
                            : null;
                    if (next) updateTask(task.id, { status: next });
                  }}
                />
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Posts do dia + próximos */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Agenda de hoje</h2>
            <Button size="sm" variant="secondary" onClick={() => setCreating(true)}>
              <Plus className="h-3.5 w-3.5" />
              Post
            </Button>
          </div>
          {dash.todayPosts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              Sem posts programados para hoje.
            </p>
          ) : (
            <ul className="space-y-2">
              {dash.todayPosts.map((post) => (
                <MiniPost key={post.id} post={post} onEdit={() => setEditing(post)} />
              ))}
            </ul>
          )}
          {dash.todayPosts.length > 0 ? (
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
              <div
                className="h-full rounded-full bg-brand transition-[width]"
                style={{ width: `${pct}%` }}
              />
            </div>
          ) : null}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CalendarDays className="h-4 w-4 text-soft" />
              Próximos dias
            </h2>
            <Link href="/calendario" className="text-xs font-medium text-brand hover:underline">
              Abrir
            </Link>
          </div>
          {dash.upcoming.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
              Nada nos próximos 3 dias.
            </p>
          ) : (
            <ul className="space-y-2">
              {dash.upcoming.slice(0, 6).map((post) => (
                <MiniPost key={post.id} post={post} showDate onEdit={() => setEditing(post)} />
              ))}
            </ul>
          )}

          {dash.readyDownloads.length > 0 ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#eff6ff] px-3 py-2.5 text-sm text-[#1e40af] dark:bg-[#172554]/50 dark:text-[#93c5fd]">
              <Download className="h-4 w-4 shrink-0" />
              {dash.readyDownloads.length} pacote(s) prontos para baixar
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-2">
            {ACCOUNTS.map((a) => {
              const n = dash.todayPosts.filter((p) => p.account === a.key).length;
              return (
                <Badge key={a.key} color={a.color}>
                  {a.name}: {n} hoje
                </Badge>
              );
            })}
          </div>
        </Card>
      </div>

      <PostFormModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        editId={editing?.id}
        initial={editing}
      />
      <PostFormModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint: string;
  accent: string;
}) {
  return (
    <Card className="relative overflow-hidden p-4 sm:p-5">
      <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: accent }} />
      <p className="text-xs text-muted sm:text-sm">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground sm:text-3xl">
        {value}
      </p>
      <p className="mt-2 text-xs text-soft">{hint}</p>
    </Card>
  );
}

function MiniPost({
  post,
  showDate,
  onEdit,
}: {
  post: Post;
  showDate?: boolean;
  onEdit: () => void;
}) {
  const account = getAccount(post.account);
  const date = new Date(post.scheduledAt);
  return (
    <button
      type="button"
      onClick={onEdit}
      className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel px-3 py-2.5 text-left transition hover:border-soft"
    >
      <span
        className="h-9 w-1 shrink-0 rounded-full"
        style={{ backgroundColor: account.color }}
      />
      <span className="w-12 shrink-0 text-center">
        <span className="block text-sm font-semibold tabular-nums">{format(date, "HH:mm")}</span>
        {showDate ? (
          <span className="block text-[10px] capitalize text-soft">
            {format(date, "EEE d", { locale: ptBR })}
          </span>
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">{post.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{FORMAT_LABEL[post.format]}</span>
          <StatusPill status={post.status} />
        </span>
      </span>
    </button>
  );
}

function TaskDashRow({
  task,
  assigneeName,
  assigneeColor,
  assigneePhoto,
  onAdvance,
}: {
  task: Task;
  assigneeName?: string;
  assigneeColor?: string;
  assigneePhoto?: string;
  onAdvance: () => void;
}) {
  const overdue = task.dueAt && isBefore(new Date(task.dueAt), startOfDay(new Date()));
  return (
    <li className="flex items-center gap-3 px-5 py-3.5">
      <EmployeeAvatar
        name={assigneeName || "?"}
        color={assigneeColor}
        photoUrl={assigneePhoto}
        size="md"
        rounded="full"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{task.title}</p>
        <p className="mt-0.5 text-xs text-muted">
          {assigneeName || "Sem responsável"} · {TASK_STATUS_LABEL[task.status]}
          {task.dueAt
            ? ` · ${format(new Date(task.dueAt), "dd/MM HH:mm")}`
            : ""}
          {overdue ? " · atrasada" : ""}
        </p>
      </div>
      {task.status !== "revisar" ? (
        <Button size="sm" variant="secondary" onClick={onAdvance}>
          {task.status === "cadastrado"
            ? "Produzir"
            : task.status === "em_producao"
              ? "Feito"
              : "Revisar"}
        </Button>
      ) : null}
    </li>
  );
}
