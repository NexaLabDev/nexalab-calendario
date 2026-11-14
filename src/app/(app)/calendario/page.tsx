"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  getHours,
  getMinutes,
  isSameMonth,
  setHours,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Bell,
  BuildingComplex,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock3,
  HelpCircle,
  Layers,
  ListFilter,
  MoreHorizontal,
  Plus,
  Send,
  Triangle,
} from "lucide-react";
import { EmployeeAvatar } from "@/components/employee-avatar";
import { PostFormModal } from "@/components/post-form-modal";
import { PostPreviewCard } from "@/components/post-preview-card";
import {
  FORMAT_LABEL,
  STATUS_COLOR,
  STATUS_LABEL,
  STATUS_ORDER,
  getAccount,
  type AccountKey,
  type Post,
  type PostFormat,
  type PostStatus,
} from "@/lib/types";
import { byScheduledAt, cn, isSameDay } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

type FormState =
  | { mode: "closed" }
  | { mode: "new"; initial: Partial<Post> | null }
  | { mode: "edit"; post: Post };

type CalendarFilters = {
  account: "all" | AccountKey;
  status: "all" | PostStatus;
  format: "all" | PostFormat;
};

const HOUR_PX = 60;
const CARD_H = 58;
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
const BORDER_FRANQUIAS = "#baff23";
const BORDER_APP = "#76bd94";
const DEFAULT_FILTERS: CalendarFilters = {
  account: "all",
  status: "all",
  format: "all",
};

const FORMAT_FILTER_LABEL: Record<PostFormat, string> = {
  stories: "Stories",
  carrossel: "Carrossel",
  reels: "Reels",
  feed: "Único",
};

function matchesFilters(post: Post, filters: CalendarFilters) {
  if (filters.account !== "all" && post.account !== filters.account) return false;
  if (filters.status !== "all" && post.status !== filters.status) return false;
  if (filters.format !== "all" && post.format !== filters.format) return false;
  return true;
}

function filtersActive(filters: CalendarFilters) {
  return (
    filters.account !== "all" || filters.status !== "all" || filters.format !== "all"
  );
}

function accountLabel(post: Post) {
  return getAccount(post.account).name;
}

function cardTitle(post: Post) {
  const fmt = FORMAT_LABEL[post.format];
  const raw = post.title.trim();
  if (raw.toLowerCase().startsWith(`${fmt.toLowerCase()}:`)) return raw;
  if (raw.toLowerCase().startsWith(fmt.toLowerCase())) return raw;
  return `${fmt}: ${raw}`;
}

/** Dia selecionado: lime Nexa. Os perfis usam bordas distintas. */
function cardTheme(post: Post, daySelected: boolean) {
  if (daySelected) {
    return {
      box: "bg-[#baff23] text-[#0c1104] post-shadow-red z-20",
      title: "text-[#0c1104]",
      dots: "text-[#253509]",
      accountChip: "bg-black/10 text-[#172308]",
      borderLeft: undefined as string | undefined,
    };
  }
  const isApp = post.account === "mg_cnh";
  const borderLeft = isApp ? BORDER_APP : BORDER_FRANQUIAS;
  return {
    box: "bg-panel post-shadow z-10 border border-line",
    title: "text-foreground",
    dots: "text-muted",
    accountChip: isApp
      ? "bg-[#e6f4ef] text-[#39704b] dark:bg-[#76bd94]/15 dark:text-[#9be1ae]"
      : "bg-[#f0f9dd] text-[#456f08] dark:bg-[#baff23]/10 dark:text-[#baff23]",
    borderLeft,
  };
}

function AccountGlyph({
  account,
}: {
  account: AccountKey;
  daySelected?: boolean;
}) {
  const isApp = account === "mg_cnh";
  return isApp ? (
    <Triangle className="h-2.5 w-2.5 fill-current" strokeWidth={2.4} />
  ) : (
    <BuildingComplex className="h-2.5 w-2.5" strokeWidth={2.2} />
  );
}

const STATUS_ICON_STYLE: Record<
  PostStatus,
  { bg: string; fg: string; Icon: typeof CircleCheck }
> = {
  draft: { bg: "#FFF7ED", fg: "#EA580C", Icon: Clock3 },
  approved: { bg: "#DBEAFE", fg: "#2563EB", Icon: CircleCheck },
  rejected: { bg: "#FEE2E2", fg: "#DC2626", Icon: CircleX },
  published: { bg: "#DCFCE7", fg: "#16A34A", Icon: Send },
};

function StatusGlyph({
  status,
  daySelected,
}: {
  status: PostStatus;
  daySelected: boolean;
}) {
  const conf = STATUS_ICON_STYLE[status] ?? {
    bg: "#F4F4F5",
    fg: "#71717A",
    Icon: CircleDashed,
  };
  const Icon = conf.Icon;
  return (
    <span
      title={STATUS_LABEL[status]}
      className={cn(
        "flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
        daySelected && "ring-1 ring-white/80",
      )}
      style={
        daySelected
          ? { backgroundColor: "rgba(255,255,255,0.95)", color: conf.fg }
          : { backgroundColor: conf.bg, color: conf.fg }
      }
    >
      <Icon className="h-2.5 w-2.5" strokeWidth={2.5} />
    </span>
  );
}

/** Âncora estável (meio-dia) evita mismatch de fuso SSR ↔ client. */
function calendarToday() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d;
}

export default function CalendarioPage() {
  const posts = useMarketingStore((s) => s.posts);
  const employees = useMarketingStore((s) => s.employees);

  const [ready, setReady] = useState(false);
  const [cursor, setCursor] = useState(calendarToday);
  const [selectedDay, setSelectedDay] = useState(calendarToday);
  const [filters, setFilters] = useState<CalendarFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [form, setForm] = useState<FormState>({ mode: "closed" });
  const [preview, setPreview] = useState<Post | null>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const today = calendarToday();
    setCursor(today);
    setSelectedDay(today);
    setReady(true);
  }, []);

  const defaultAccount: AccountKey =
    filters.account === "mg_cnh" ? "mg_cnh" : "franquias";
  const hasActiveFilters = filtersActive(filters);

  const weekDays = useMemo(() => {
    const start = startOfWeek(selectedDay, { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end: addDays(start, 5) });
  }, [selectedDay]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [cursor]);

  const visiblePosts = useMemo(
    () => posts.filter((p) => matchesFilters(p, filters)).sort(byScheduledAt),
    [posts, filters],
  );

  useEffect(() => {
    if (!filtersOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (!filterRef.current?.contains(e.target as Node)) setFiltersOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setFiltersOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [filtersOpen]);

  const weekPosts = useMemo(
    () => visiblePosts.filter((p) => weekDays.some((d) => isSameDay(p.scheduledAt, d))),
    [visiblePosts, weekDays],
  );

  const selectedPosts = useMemo(
    () => visiblePosts.filter((p) => isSameDay(p.scheduledAt, selectedDay)).sort(byScheduledAt),
    [visiblePosts, selectedDay],
  );

  const selectedCol = weekDays.findIndex((d) => isSameDay(d, selectedDay));

  const postsInWeek = weekPosts.length;
  const approvedWeek = weekPosts.filter((p) => p.status === "approved").length;
  const rejectedWeek = weekPosts.filter((p) => p.status === "rejected").length;
  const publishedWeek = weekPosts.filter((p) => p.status === "published").length;

  const weekEndLabel = format(weekDays[weekDays.length - 1], "dd 'de' MMMM 'de' yyyy", {
    locale: ptBR,
  }).replace(/ de ([a-zà-ú])/i, (_, c: string) => ` de ${c.toUpperCase()}`);
  const weekLabel = `${format(weekDays[0], "dd", { locale: ptBR })} – ${weekEndLabel}`;

  function selectDay(day: Date) {
    setSelectedDay(day);
    if (!isSameMonth(day, cursor)) setCursor(day);
  }

  function openNew(day?: Date, hour = 10) {
    const d = day || selectedDay;
    setForm({
      mode: "new",
      initial: {
        scheduledAt: setHours(startOfDay(d), hour).toISOString(),
        account: defaultAccount,
        format: filters.format === "all" ? "feed" : filters.format,
      },
    });
  }

  function openPreview(post: Post) {
    setPreview(posts.find((p) => p.id === post.id) || post);
  }

  function openEdit(post: Post) {
    setPreview(null);
    setForm({ mode: "edit", post: posts.find((p) => p.id === post.id) || post });
  }

  const previewPost = preview ? posts.find((p) => p.id === preview.id) || preview : null;

  if (!ready) {
    return (
      <div className="flex min-h-[70vh] w-full min-w-0 flex-col gap-4 sm:gap-5">
        <div className="h-16 animate-pulse rounded-2xl bg-panel" />
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[72px] animate-pulse rounded-2xl bg-panel" />
          ))}
        </div>
        <div className="min-h-[420px] flex-1 animate-pulse rounded-3xl bg-panel" />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-col gap-4 sm:gap-5">
      {/* Teto: título + KPIs */}
      <section className="relative overflow-hidden rounded-3xl border border-line bg-panel px-4 py-4 sm:px-6 sm:py-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-10 h-56 w-56 rounded-full bg-[#baff23]/[0.06] blur-2xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 right-0 select-none text-[140px] leading-none font-black text-[#baff23]/[0.05] sm:text-[180px]"
        >
          N
        </div>

        <header className="relative mb-4 flex flex-wrap items-start justify-between gap-3 sm:mb-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-1 hidden h-10 w-1.5 shrink-0 rounded-full bg-[#baff23] sm:block" />
            <div className="min-w-0">
              <h1 className="text-xl font-extrabold leading-tight tracking-tight text-foreground sm:text-2xl xl:text-[29px]">
                Calendário de Postagem
              </h1>
              <p className="mt-0.5 text-[11px] font-medium text-muted sm:text-xs xl:text-[13.5px]">
                Planeje, acompanhe e organize os conteúdos das franquias e do App MG CNH.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button type="button" className="relative rounded-full p-1.5 text-muted" aria-label="Notificações">
              <Bell className="h-5 w-5 sm:h-[21px] sm:w-[21px]" />
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full border-2 border-panel bg-[#baff23] sm:h-2.5 sm:w-2.5" />
            </button>
            <button type="button" className="rounded-full p-1.5 text-muted" aria-label="Ajuda">
              <HelpCircle className="h-5 w-5 sm:h-[21px] sm:w-[21px]" />
            </button>
          </div>
        </header>

        <div className="relative grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
          <Kpi
            value={postsInWeek}
            label="Posts da semana"
            icon={<Layers className="h-5 w-5 sm:h-[22px] sm:w-[22px]" />}
            tone="posts"
          />
          <Kpi
            value={approvedWeek}
            label="Aprovados"
            icon={<CheckCircle2 className="h-5 w-5 sm:h-[22px] sm:w-[22px]" />}
            tone="approved"
          />
          <Kpi
            value={rejectedWeek}
            label="Reprovados"
            icon={<CircleX className="h-5 w-5 sm:h-[22px] sm:w-[22px]" />}
            tone="rejected"
          />
          <Kpi
            value={publishedWeek}
            label="Publicados"
            icon={<Send className="h-4.5 w-4.5 sm:h-5 sm:w-5" />}
            tone="published"
          />
        </div>
      </section>

      <section className="grid min-h-0 grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Mini mês */}
        <div className="xl:col-span-2">
          <div className="card-shadow rounded-3xl border border-line bg-panel p-4 xl:p-5">
            <div className="mb-3 flex items-center justify-between px-1">
              <button
                type="button"
                aria-label="Mês anterior"
                onClick={() => setCursor(addMonths(cursor, -1))}
                className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground"
              >
                <ChevronLeft className="h-3.5 w-3.5" strokeWidth={3} />
              </button>
              <span className="text-[13px] font-bold capitalize text-foreground">
                {format(cursor, "MMMM yyyy", { locale: ptBR })}
              </span>
              <button
                type="button"
                aria-label="Próximo mês"
                onClick={() => setCursor(addMonths(cursor, 1))}
                className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground"
              >
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={3} />
              </button>
            </div>
            <div className="mb-2 grid grid-cols-7 text-center text-[9.5px] font-bold tracking-wider text-muted">
              {["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 items-center gap-y-1 text-center text-[11.5px] font-semibold text-foreground">
              {monthDays.map((day) => {
                const inMonth = isSameMonth(day, cursor);
                const selected = isSameDay(day, selectedDay);
                const inWeek = weekDays.some((d) => isSameDay(d, day));
                const hasPosts = visiblePosts.some((p) => isSameDay(p.scheduledAt, day));
                if (!inMonth) return <div key={day.toISOString()} className="py-1" />;
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => selectDay(day)}
                    className={cn(
                      "relative flex flex-col items-center justify-center py-1",
                      inWeek && "bg-[#f0f9dd] dark:bg-[#baff23]/10",
                      inWeek && isSameDay(day, weekDays[0]) && "rounded-l-lg",
                      inWeek && isSameDay(day, weekDays[5]) && "rounded-r-lg",
                    )}
                  >
                    {selected ? (
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#baff23] font-bold text-[#0a0e06] shadow-sm">
                        {format(day, "d")}
                      </span>
                    ) : (
                      <span className={cn(inWeek && "text-foreground")}>{format(day, "d")}</span>
                    )}
                    {hasPosts && !selected ? (
                      <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-[#baff23]" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Grade semanal */}
        <div className="card-shadow flex min-h-[520px] min-w-0 flex-col overflow-hidden rounded-3xl border border-line bg-panel xl:col-span-7 sm:min-h-[640px]">
          {/* Setas + período + filtro */}
          <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
            <button
              type="button"
              aria-label="Semana anterior"
              onClick={() => selectDay(addWeeks(selectedDay, -1))}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-panel text-muted hover:bg-background"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
            </button>
            <button
              type="button"
              aria-label="Próxima semana"
              onClick={() => selectDay(addWeeks(selectedDay, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-panel text-muted hover:bg-background"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
            </button>
            <span className="min-w-0 truncate text-[13px] font-bold text-foreground sm:text-[15px]">
              {weekLabel}
            </span>

            <div className="relative ml-auto shrink-0" ref={filterRef}>
              <button
                type="button"
                aria-label="Filtros"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((o) => !o)}
                className={cn(
                  "relative flex h-9 w-9 items-center justify-center rounded-full border transition",
                  filtersOpen || hasActiveFilters
                    ? "border-[#a2d741]/50 bg-[#f0f9dd] text-[#456f08] dark:bg-[#baff23]/10 dark:text-[#baff23]"
                    : "border-line bg-panel text-foreground hover:bg-background",
                )}
              >
                <ListFilter className="h-[17px] w-[17px]" />
                {hasActiveFilters ? (
                  <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#baff23]" />
                ) : null}
              </button>

              {filtersOpen ? (
                <div className="card-shadow absolute right-0 z-40 mt-2 w-[min(300px,calc(100vw-2rem))] rounded-2xl border border-line bg-panel p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[13px] font-extrabold text-foreground">Filtros</span>
                    <button
                      type="button"
                      onClick={() => setFilters(DEFAULT_FILTERS)}
                      className="text-[11px] font-semibold text-muted hover:text-[#baff23]"
                    >
                      Limpar
                    </button>
                  </div>

                  <FilterGroup label="Instagram">
                    {(
                      [
                        { value: "all", label: "Todos" },
                        { value: "franquias", label: "Franquias" },
                        { value: "mg_cnh", label: "App MG CNH" },
                      ] as const
                    ).map((opt) => (
                      <FilterChip
                        key={opt.value}
                        active={filters.account === opt.value}
                        label={opt.label}
                        onClick={() =>
                          setFilters((f) => ({ ...f, account: opt.value }))
                        }
                      />
                    ))}
                  </FilterGroup>

                  <FilterGroup label="Status">
                    <FilterChip
                      active={filters.status === "all"}
                      label="Todos"
                      onClick={() => setFilters((f) => ({ ...f, status: "all" }))}
                    />
                    {STATUS_ORDER.map((status) => (
                      <FilterChip
                        key={status}
                        active={filters.status === status}
                        label={STATUS_LABEL[status]}
                        onClick={() => setFilters((f) => ({ ...f, status }))}
                      />
                    ))}
                  </FilterGroup>

                  <FilterGroup label="Formato" last>
                    <FilterChip
                      active={filters.format === "all"}
                      label="Todos"
                      onClick={() => setFilters((f) => ({ ...f, format: "all" }))}
                    />
                    {(["stories", "carrossel", "reels", "feed"] as PostFormat[]).map(
                      (fmt) => (
                        <FilterChip
                          key={fmt}
                          active={filters.format === fmt}
                          label={FORMAT_FILTER_LABEL[fmt]}
                          onClick={() => setFilters((f) => ({ ...f, format: fmt }))}
                        />
                      ),
                    )}
                  </FilterGroup>
                </div>
              ) : null}
            </div>
          </div>

          {/* Cabeçalho dos dias */}
          <div className="flex border-b border-line">
            <div className="w-[60px] shrink-0 border-r border-line bg-background" />
            <div className="grid flex-1 grid-cols-6 items-center">
              {weekDays.map((day) => {
                const selected = isSameDay(day, selectedDay);
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => selectDay(day)}
                    className={cn(
                      "flex justify-center border-l border-line py-2.5 transition-colors",
                      selected
                        ? "bg-[#f0f9dd] dark:bg-[#baff23]/10"
                        : "bg-background hover:bg-panel",
                    )}
                  >
                    {selected ? (
                      <span className="rounded-full bg-[#baff23] px-3.5 py-1 text-[11px] font-bold tracking-wide text-[#0a0e06] shadow-sm">
                        {format(day, "EEE", { locale: ptBR }).toUpperCase().slice(0, 3)}{" "}
                        <span className="text-[12.5px]">{format(day, "dd")}</span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-muted">
                        {format(day, "EEE", { locale: ptBR }).toUpperCase().slice(0, 3)}{" "}
                        <span className="text-[13px] text-foreground">{format(day, "dd")}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Corpo */}
          <div className="relative min-h-0 flex-1 overflow-auto">
            <div className="relative flex min-h-[600px] min-w-[720px]">
              <div className="flex w-[52px] shrink-0 flex-col border-r border-line bg-panel pt-2 pr-2 text-right text-[10px] font-semibold text-muted sm:w-[60px] sm:pr-3 sm:text-[11px]">
                {HOURS.map((h) => (
                  <div key={h} style={{ height: HOUR_PX }}>
                    {String(h).padStart(2, "0")}:00
                  </div>
                ))}
              </div>

              <div
                className="calendar-grid relative min-h-[600px] flex-1"
                style={{ backgroundSize: `calc(100% / 6) ${HOUR_PX}px` }}
              >
                {selectedCol >= 0 ? (
                  <div
                    className="pointer-events-none absolute inset-y-0"
                    style={{
                      left: `${(selectedCol / 6) * 100}%`,
                      width: `${100 / 6}%`,
                      background: "var(--day-wash)",
                    }}
                  />
                ) : null}

                {weekDays.map((day, dayIdx) =>
                  HOURS.map((hour) => (
                    <button
                      key={`${day.toISOString()}-${hour}`}
                      type="button"
                      aria-label={`Novo post ${format(day, "d/M")} ${hour}h`}
                      className="absolute z-0"
                      style={{
                        top: (hour - 9) * HOUR_PX,
                        left: `${(dayIdx / 6) * 100}%`,
                        width: `${100 / 6}%`,
                        height: HOUR_PX,
                      }}
                      onClick={() => selectDay(day)}
                    />
                  )),
                )}

                {weekPosts.map((post) => {
                  const d = new Date(post.scheduledAt);
                  const dayIdx = weekDays.findIndex((wd) => isSameDay(wd, d));
                  if (dayIdx < 0) return null;
                  const hour = getHours(d) + getMinutes(d) / 60;
                  const top = Math.max(2, (hour - 9) * HOUR_PX + 2);
                  const daySelected = isSameDay(d, selectedDay);
                  const theme = cardTheme(post, daySelected);
                  const assignee = employees.find((e) => e.id === post.assigneeId);

                  return (
                    <div
                      key={post.id}
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectDay(d);
                        openPreview(post);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          selectDay(d);
                          openPreview(post);
                        }
                      }}
                      className={cn(
                        "absolute z-20 flex cursor-pointer flex-col justify-center gap-1 rounded-xl px-2 py-1.5 text-left sm:px-2.5",
                        theme.box,
                      )}
                      style={{
                        top,
                        left: `${(dayIdx / 6) * 100 + 0.7}%`,
                        width: `${100 / 6 - 1.4}%`,
                        height: CARD_H,
                        borderLeftWidth: theme.borderLeft ? 3 : undefined,
                        borderLeftColor: theme.borderLeft,
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <EmployeeAvatar
                          name={assignee?.name || "?"}
                          color={assignee?.color}
                          photoUrl={assignee?.photoUrl}
                          size="sm"
                          rounded="full"
                          className="!h-5 !w-5"
                        />
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                            theme.accountChip,
                          )}
                          title={accountLabel(post)}
                        >
                          <AccountGlyph account={post.account} />
                        </span>
                        <StatusGlyph status={post.status} daySelected={daySelected} />
                        <MoreHorizontal
                          className={cn(
                            "ml-auto h-3.5 w-3.5 shrink-0",
                            theme.dots,
                          )}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(post);
                          }}
                        />
                      </div>
                      <p
                        className={cn(
                          "truncate text-[10px] font-bold leading-tight sm:text-[11px]",
                          theme.title,
                        )}
                      >
                        {cardTitle(post)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Painel do dia */}
        <aside className="card-shadow flex min-h-[420px] flex-col rounded-3xl border border-line bg-panel p-4 sm:min-h-[520px] sm:p-5 xl:col-span-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f0f9dd] text-[#baff23] dark:bg-[#baff23]/20 dark:text-[#baff23]">
              <CalendarDays className="h-[19px] w-[19px]" />
            </div>
            <div>
              <h2 className="text-[14.5px] font-extrabold leading-snug text-foreground">
                {format(selectedDay, "EEEE, d 'de' MMMM", { locale: ptBR })
                  .split(" ")
                  .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                  .join(" ")}
              </h2>
              <p className="text-[11.5px] font-medium text-muted">
                {selectedPosts.length === 1
                  ? "1 post programado"
                  : `${selectedPosts.length} posts programados`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openNew(selectedDay)}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-background py-2.5 text-[12px] font-bold text-foreground transition hover:bg-panel"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={3} />
            Adicionar post
          </button>

          <div className="mt-4 flex flex-1 flex-col gap-3.5 overflow-y-auto">
            {selectedPosts.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-line p-6 text-center text-muted">
                <p className="text-xs font-semibold text-foreground/70">Nenhum post neste dia</p>
                <p className="mt-0.5 text-[11px]">Clique em “Adicionar post” ou num horário vazio.</p>
              </div>
            ) : (
              selectedPosts.map((post) => {
                const assignee = employees.find((e) => e.id === post.assigneeId);
                const isApp = post.account === "mg_cnh";
                const statusColor = STATUS_COLOR[post.status];
                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => openPreview(post)}
                    className="rounded-2xl border border-line bg-panel p-4 text-left transition hover:border-soft hover:bg-background/80"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-bold tabular-nums text-foreground">
                        {format(new Date(post.scheduledAt), "HH:mm")}
                      </span>
                      <span
                        className={cn(
                          "flex h-5 w-5 items-center justify-center rounded-full",
                          isApp
                            ? "bg-[#e6f4ef] text-[#39704b] dark:bg-[#76bd94]/15 dark:text-[#9be1ae]"
                            : "bg-[#f0f9dd] text-[#456f08] dark:bg-[#baff23]/10 dark:text-[#baff23]",
                        )}
                        title={accountLabel(post)}
                      >
                        <AccountGlyph account={post.account} />
                      </span>
                      <span
                        className="ml-auto rounded-md px-2 py-0.5 text-[11px] font-extrabold tracking-wide uppercase"
                        style={{
                          color: statusColor,
                          backgroundColor: `${statusColor}18`,
                        }}
                      >
                        {STATUS_LABEL[post.status]}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-[13px] font-extrabold text-foreground">{post.title}</h3>
                    <div className="mt-3 flex items-center gap-2 border-t border-line pt-2.5 text-[11px]">
                      <span className="font-medium text-muted">Responsável:</span>
                      {assignee ? (
                        <>
                          <EmployeeAvatar
                            name={assignee.name}
                            color={assignee.color}
                            photoUrl={assignee.photoUrl}
                            size="sm"
                            rounded="full"
                            className="!h-5 !w-5"
                          />
                          <span className="font-semibold text-foreground">{assignee.name}</span>
                        </>
                      ) : (
                        <span className="text-muted">Sem responsável</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      </section>

      <PostPreviewCard
        post={previewPost}
        onClose={() => setPreview(null)}
        onEdit={(post) => openEdit(post)}
      />

      <PostFormModal
        open={form.mode !== "closed"}
        onClose={() => setForm({ mode: "closed" })}
        editId={form.mode === "edit" ? form.post.id : null}
        initial={
          form.mode === "edit"
            ? form.post
            : form.mode === "new"
              ? form.initial
              : null
        }
      />
    </div>
  );
}

function Kpi({
  value,
  label,
  icon,
  tone,
}: {
  value: number;
  label: string;
  icon: React.ReactNode;
  tone: "posts" | "approved" | "rejected" | "published";
}) {
  if (tone === "approved") {
    return (
      <div className="relative flex min-w-0 items-center gap-2.5 overflow-hidden rounded-2xl bg-[#10A342] p-3 shadow-[0_10px_24px_-8px_rgba(16,163,66,0.4)] sm:gap-3.5 sm:p-3.5 sm:px-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-6 -bottom-10 h-28 w-28 rounded-full bg-[#0c8a36]/55"
        />
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-white sm:h-11 sm:w-11">
          {icon}
        </div>
        <div className="relative min-w-0">
          <div className="text-lg font-extrabold leading-none text-white sm:text-[21px]">{value}</div>
          <div className="mt-1 truncate text-[10px] font-medium text-white/90 sm:text-xs">{label}</div>
        </div>
      </div>
    );
  }
  if (tone === "rejected") {
    return (
      <div className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-[#baff23]/35 bg-[#f0f9dd] p-3 dark:border-[#baff23]/45 dark:bg-[#25350e] sm:gap-3.5 sm:p-3.5 sm:px-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#dff6ac] text-[#365800] dark:bg-[#baff23]/15 dark:text-[#baff23] sm:h-11 sm:w-11">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-lg font-extrabold leading-none text-foreground sm:text-[21px]">{value}</div>
          <div className="mt-1 truncate text-[10px] font-medium text-muted sm:text-xs">{label}</div>
        </div>
      </div>
    );
  }
  if (tone === "published") {
    return (
      <div className="card-shadow relative flex min-w-0 items-center gap-2.5 overflow-hidden rounded-2xl border border-line bg-panel p-3 sm:gap-3.5 sm:p-3.5 sm:px-5">
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 bottom-0 h-16 w-20 rounded-tl-[40px] bg-[#baff23]/[0.08]"
        />
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f0f9dd] text-[#baff23] dark:bg-[#baff23]/20 dark:text-[#baff23] sm:h-11 sm:w-11">
          {icon}
        </div>
        <div className="relative min-w-0">
          <div className="text-lg font-extrabold leading-none text-foreground sm:text-[21px]">{value}</div>
          <div className="mt-1 truncate text-[10px] font-medium text-muted sm:text-xs">{label}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="card-shadow flex min-w-0 items-center gap-2.5 rounded-2xl border border-line bg-panel p-3 sm:gap-3.5 sm:p-3.5 sm:px-5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f0f9dd] text-[#baff23] dark:bg-[#baff23]/20 dark:text-[#baff23] sm:h-11 sm:w-11">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-lg font-extrabold leading-none text-foreground sm:text-[21px]">{value}</div>
        <div className="mt-1 truncate text-[10px] font-medium text-muted sm:text-xs">{label}</div>
      </div>
    </div>
  );
}

function FilterGroup({
  label,
  children,
  last,
}: {
  label: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div className={cn(!last && "mb-3.5 border-b border-line pb-3.5")}>
      <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted">
        {label}
      </p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
        active
          ? "bg-[#27272a] text-white dark:bg-white dark:text-zinc-900"
          : "bg-background text-muted hover:bg-panel hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}
