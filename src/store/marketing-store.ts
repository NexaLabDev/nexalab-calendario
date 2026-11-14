"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ADMIN_EMPLOYEE_ID } from "@/lib/seed";
import { deleteMediaBlobs } from "@/lib/media-db";
import { notifyWindows } from "@/lib/notifications";
import { polishTitle } from "@/lib/title-polish";
import type {
  AccountKey,
  DiverseIdea,
  Employee,
  Idea,
  IdeaTarget,
  MediaAsset,
  Post,
  PostFormat,
  PostStatus,
  SessionUser,
  Task,
  TaskStatus,
} from "@/lib/types";
import {
  EMPLOYEE_COLORS,
  normalizeAccountKey,
  normalizePostStatus,
  normalizeTaskStatus,
} from "@/lib/types";
import {
  cloudRemove,
  cloudSaveSettings,
  cloudUpsert,
  COLLECTIONS,
} from "@/lib/firebase/persist";
import { deleteMediaFromCloud } from "@/lib/media-cloud";
import { uid, uniqueTags } from "@/lib/utils";

type NewIdea = {
  title: string;
  link?: string;
  note?: string;
  tags?: string[];
  target: IdeaTarget;
};

type NewPost = {
  account: AccountKey;
  title: string;
  caption?: string;
  format: PostFormat;
  status?: PostStatus;
  scheduledAt: string;
  ideaId?: string;
  media?: MediaAsset[];
  assigneeId?: string;
  rejectionReason?: string;
  polishTitleOnSave?: boolean;
};

type NewTask = {
  title: string;
  note?: string;
  assigneeId: string;
  dueAt?: string;
  postId?: string;
  status?: TaskStatus;
};

type NewDiverseIdea = {
  title: string;
  kind: DiverseIdea["kind"];
  note?: string;
  tags?: string[];
  media?: MediaAsset[];
};

function normalizeDiverse(item: DiverseIdea): DiverseIdea {
  return {
    ...item,
    kind: item.kind === "video" ? "video" : "post",
    media: Array.isArray(item.media) ? item.media : [],
    note: item.note || item.description || "",
    tags: Array.isArray(item.tags) ? item.tags : [],
  };
}

function normalizePost(post: Post): Post {
  const rawStatus = post.status as string;
  const status = normalizePostStatus(rawStatus);
  const rawFormat = post.format as string;
  return {
    ...post,
    account: normalizeAccountKey(post.account as string),
    format: rawFormat === "reels" ? "reels" : "feed",
    status,
    media: Array.isArray(post.media) ? post.media : [],
    rejectionReason: post.rejectionReason || "",
    publishError:
      post.publishError || (rawStatus === "rejected" ? post.rejectionReason : undefined),
    approvedAt:
      post.approvedAt ||
      (status === "published" ? post.createdAt : undefined),
  };
}

function withApprovalStamp(prev: Post, patch: Partial<Post>): Partial<Post> {
  const nextStatus = patch.status ?? prev.status;
  const becomingApproved =
    nextStatus === "publishing" &&
    prev.status !== "publishing" &&
    prev.status !== "published";
  let next = { ...patch };
  if (becomingApproved && !prev.approvedAt && !patch.approvedAt) {
    next = { ...next, approvedAt: new Date().toISOString() };
  }
  if (patch.status === "published" && !prev.approvedAt && !patch.approvedAt) {
    next = { ...next, approvedAt: new Date().toISOString() };
  }
  if (nextStatus === "error") {
    // mantém o motivo; se saiu de reprovado, limpa
  } else if (patch.status && patch.status !== "error") {
    next = { ...next, rejectionReason: "" };
  }
  return next;
}

function employeeById(employees: Employee[], id?: string) {
  if (!id) return undefined;
  return employees.find((e) => e.id === id);
}

type MarketingState = {
  user: SessionUser | null;
  ideas: Idea[];
  diverseIdeas: DiverseIdea[];
  posts: Post[];
  employees: Employee[];
  tasks: Task[];
  allowedEmails: string[];
  approvedTotal: number;
  hydrated: boolean;
  setHydrated: (v: boolean) => void;
  applyRemoteSnapshot: (partial: {
    employees?: Employee[];
    ideas?: Idea[];
    diverseIdeas?: DiverseIdea[];
    posts?: Post[];
    tasks?: Task[];
    allowedEmails?: string[];
    approvedTotal?: number;
  }) => void;
  loginDemo: () => void;
  loginWithEmail: (input: { id: string; email: string; name?: string }) => boolean;
  logout: () => void;
  isAdmin: () => boolean;
  addIdea: (input: NewIdea) => Idea;
  updateIdea: (id: string, patch: Partial<Idea>) => void;
  removeIdea: (id: string) => Idea | undefined;
  restoreIdea: (idea: Idea) => void;
  addDiverseIdea: (input: NewDiverseIdea) => DiverseIdea;
  updateDiverseIdea: (id: string, patch: Partial<DiverseIdea>) => void;
  removeDiverseIdea: (id: string) => void;
  addPost: (input: NewPost) => Post;
  updatePost: (id: string, patch: Partial<Post> & { polishTitleOnSave?: boolean }) => void;
  removePost: (id: string) => Post | undefined;
  restorePost: (post: Post) => void;
  toggleChecklist: (id: string) => void;
  setAllowedEmails: (emails: string[]) => void;
  addEmployee: (input: { name: string; email: string; role?: "admin" | "editor" }) => Employee | null;
  updateEmployee: (id: string, patch: Partial<Employee>) => void;
  removeEmployee: (id: string) => void;
  addTask: (input: NewTask) => Task | null;
  updateTask: (id: string, patch: Partial<Task>) => void;
  removeTask: (id: string) => void;
};

export const useMarketingStore = create<MarketingState>()(
  persist(
    (set, get) => ({
      user: null,
      ideas: [],
      diverseIdeas: [],
      posts: [],
      employees: [],
      tasks: [],
      allowedEmails: [],
      approvedTotal: 0,
      hydrated: false,
      setHydrated: (v) => set({ hydrated: v }),
      applyRemoteSnapshot: (partial) => {
        const next: Partial<MarketingState> = {};
        if (partial.employees) next.employees = partial.employees;
        if (partial.ideas) next.ideas = partial.ideas;
        if (partial.diverseIdeas) next.diverseIdeas = partial.diverseIdeas;
        if (partial.posts) next.posts = partial.posts.map(normalizePost);
        if (partial.tasks) {
          next.tasks = partial.tasks.map((t) => ({
            ...t,
            status: normalizeTaskStatus(t.status as string),
          }));
        }
        if (partial.allowedEmails) next.allowedEmails = partial.allowedEmails;
        if (typeof partial.approvedTotal === "number") {
          next.approvedTotal = partial.approvedTotal;
        }
        set(next);
      },
      isAdmin: () => get().user?.role === "admin",
      loginDemo: () =>
        set({
          user: {
            id: ADMIN_EMPLOYEE_ID,
            name: "Admin",
            email: "marketing@mgmultas.com.br",
            role: "admin",
            employeeId: ADMIN_EMPLOYEE_ID,
          },
        }),
      loginWithEmail: ({ id, email, name }) => {
        const normalized = email.trim().toLowerCase();
        const emp = get().employees.find((e) => e.email === normalized && e.active);
        const allowlisted = get().allowedEmails.includes(normalized);
        if (!emp && !allowlisted) return false;
        set({
          user: {
            id: emp?.id || id,
            email: normalized,
            name: emp?.name || name || normalized.split("@")[0],
            role: emp?.role || "editor",
            employeeId: emp?.id,
          },
        });
        return true;
      },
      logout: () => set({ user: null }),
      addIdea: (input) => {
        const idea: Idea = {
          id: uid("idea"),
          title: input.title.trim(),
          link: input.link?.trim() || "",
          note: input.note?.trim() || "",
          tags: uniqueTags(input.tags || []),
          target: input.target,
          createdAt: new Date().toISOString(),
          createdBy: get().user?.id || "anon",
        };
        set({ ideas: [idea, ...get().ideas] });
        void cloudUpsert(COLLECTIONS.ideas, idea.id, idea);
        return idea;
      },
      updateIdea: (id, patch) => {
        set({
          ideas: get().ideas.map((i) =>
            i.id === id
              ? {
                  ...i,
                  ...patch,
                  title: (patch.title ?? i.title).trim(),
                  tags: patch.tags ? uniqueTags(patch.tags) : i.tags,
                }
              : i,
          ),
        });
        const idea = get().ideas.find((i) => i.id === id);
        if (idea) void cloudUpsert(COLLECTIONS.ideas, id, idea);
      },
      removeIdea: (id) => {
        const removed = get().ideas.find((i) => i.id === id);
        set({ ideas: get().ideas.filter((i) => i.id !== id) });
        void cloudRemove(COLLECTIONS.ideas, id);
        return removed;
      },
      restoreIdea: (idea) => {
        if (get().ideas.some((i) => i.id === idea.id)) return;
        set({ ideas: [idea, ...get().ideas] });
        void cloudUpsert(COLLECTIONS.ideas, idea.id, idea);
      },
      addDiverseIdea: (input) => {
        const item: DiverseIdea = {
          id: uid("div"),
          title: input.title.trim(),
          kind: input.kind,
          note: input.note?.trim() || "",
          tags: uniqueTags(input.tags || []),
          media: input.media ?? [],
          createdAt: new Date().toISOString(),
          createdBy: get().user?.id || "anon",
        };
        set({ diverseIdeas: [item, ...get().diverseIdeas] });
        void cloudUpsert(COLLECTIONS.diverseIdeas, item.id, item);
        return item;
      },
      updateDiverseIdea: (id, patch) => {
        set({
          diverseIdeas: get().diverseIdeas.map((i) =>
            i.id === id
              ? {
                  ...i,
                  ...patch,
                  tags: patch.tags ? uniqueTags(patch.tags) : i.tags,
                  media: patch.media ?? i.media,
                }
              : i,
          ),
        });
        const item = get().diverseIdeas.find((i) => i.id === id);
        if (item) void cloudUpsert(COLLECTIONS.diverseIdeas, id, item);
      },
      removeDiverseIdea: (id) => {
        const removed = get().diverseIdeas.find((i) => i.id === id);
        set({ diverseIdeas: get().diverseIdeas.filter((i) => i.id !== id) });
        void cloudRemove(COLLECTIONS.diverseIdeas, id);
        if (removed?.media?.length) {
          void deleteMediaBlobs(removed.media.map((m) => m.id));
          for (const m of removed.media) void deleteMediaFromCloud(m.url || m.storagePath);
        }
      },
      addPost: (input) => {
        const status = input.status || "scheduled";
        const title =
          input.polishTitleOnSave === false
            ? input.title.trim()
            : polishTitle(input.title);
        const post: Post = {
          id: uid("post"),
          account: input.account,
          title,
          caption: input.caption?.trim() || "",
          format: input.format,
          status,
          scheduledAt: input.scheduledAt,
          ideaId: input.ideaId,
          checklistDone: false,
          createdAt: new Date().toISOString(),
          createdBy: get().user?.id || "anon",
          media: input.media ?? [],
          assigneeId: input.assigneeId,
          rejectionReason:
            status === "error" ? input.rejectionReason?.trim() || "" : "",
          approvedAt:
            status === "publishing" || status === "published"
              ? new Date().toISOString()
              : undefined,
        };
        const approvedTotal = get().approvedTotal + (post.approvedAt ? 1 : 0);
        set({
          posts: [post, ...get().posts],
          approvedTotal,
        });
        void cloudUpsert(COLLECTIONS.posts, post.id, post);
        void cloudSaveSettings({ approvedTotal });

        if (post.assigneeId) {
          const who = employeeById(get().employees, post.assigneeId);
          void notifyWindows({
            title: "Post atribuído",
            body: `${post.title} → ${who?.name || "funcionário"}`,
            tag: `post-assign-${post.id}`,
          });
        }
        if (post.approvedAt) {
          void notifyWindows({
            title: "Post aprovado",
            body: post.title,
            tag: `post-approved-${post.id}`,
          });
        }
        if (post.status === "error") {
          void notifyWindows({
            title: "Post reprovado",
            body: post.rejectionReason || post.title,
            tag: `post-rejected-${post.id}`,
          });
        }
        return post;
      },
      updatePost: (id, patch) => {
        const prev = get().posts.find((p) => p.id === id);
        if (!prev) return;
        const { polishTitleOnSave, ...rest } = patch;
        const stamped = withApprovalStamp(prev, rest);
        if (typeof stamped.title === "string" && polishTitleOnSave !== false) {
          stamped.title = polishTitle(stamped.title);
        }
        const next = { ...prev, ...stamped };
        const newlyApproved =
          Boolean(stamped.approvedAt) &&
          !prev.approvedAt &&
          (next.status === "publishing" || next.status === "published");
        const newlyRejected =
          next.status === "error" && prev.status !== "error";
        const assigneeChanged =
          typeof stamped.assigneeId !== "undefined" &&
          stamped.assigneeId !== prev.assigneeId &&
          Boolean(stamped.assigneeId);

        const approvedTotal = get().approvedTotal + (newlyApproved ? 1 : 0);
        set({
          posts: get().posts.map((p) => (p.id === id ? next : p)),
          approvedTotal,
        });
        // Only the patched fields go to Firestore: writing the whole local post
        // could overwrite fresher server-side state (e.g. status set by the cron).
        void cloudUpsert(COLLECTIONS.posts, id, stamped, { clearUndefined: true });
        if (newlyApproved) void cloudSaveSettings({ approvedTotal });

        if (newlyApproved) {
          void notifyWindows({
            title: "Post aprovado",
            body: next.title,
            tag: `post-approved-${next.id}`,
          });
        }
        if (newlyRejected) {
          void notifyWindows({
            title: "Post reprovado",
            body: next.rejectionReason || next.title,
            tag: `post-rejected-${next.id}`,
          });
        }
        if (assigneeChanged) {
          const who = employeeById(get().employees, next.assigneeId);
          void notifyWindows({
            title: "Post atribuído",
            body: `${next.title} → ${who?.name || "funcionário"}`,
            tag: `post-assign-${next.id}`,
          });
        }
      },
      removePost: (id) => {
        const removed = get().posts.find((p) => p.id === id);
        set({ posts: get().posts.filter((p) => p.id !== id) });
        void cloudRemove(COLLECTIONS.posts, id);
        if (removed?.media?.length) {
          void deleteMediaBlobs(removed.media.map((m) => m.id));
          for (const m of removed.media) void deleteMediaFromCloud(m.url || m.storagePath);
        }
        return removed;
      },
      restorePost: (post) => {
        if (get().posts.some((p) => p.id === post.id)) return;
        const normalized = normalizePost(post);
        set({ posts: [normalized, ...get().posts] });
        void cloudUpsert(COLLECTIONS.posts, normalized.id, normalized);
      },
      toggleChecklist: (id) => {
        set({
          posts: get().posts.map((p) =>
            p.id === id ? { ...p, checklistDone: !p.checklistDone } : p,
          ),
        });
        const post = get().posts.find((p) => p.id === id);
        if (post) {
          void cloudUpsert(COLLECTIONS.posts, id, { checklistDone: post.checklistDone });
        }
      },
      setAllowedEmails: (emails) => {
        const allowedEmails = Array.from(
          new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean)),
        );
        set({ allowedEmails });
        void cloudSaveSettings({ allowedEmails });
      },
      addEmployee: (input) => {
        if (!get().isAdmin()) return null;
        const email = input.email.trim().toLowerCase();
        if (!email || get().employees.some((e) => e.email === email)) return null;
        const emp: Employee = {
          id: uid("emp"),
          name: input.name.trim(),
          email,
          role: input.role || "editor",
          active: true,
          color: EMPLOYEE_COLORS[get().employees.length % EMPLOYEE_COLORS.length],
        };
        const allowedEmails = Array.from(new Set([...get().allowedEmails, email]));
        set({
          employees: [...get().employees, emp],
          allowedEmails,
        });
        void cloudUpsert(COLLECTIONS.employees, emp.id, emp);
        void cloudSaveSettings({ allowedEmails });
        return emp;
      },
      updateEmployee: (id, patch) => {
        const me = get().user;
        const isSelf = me?.employeeId === id || me?.id === id;
        const onlyPhotoOrName =
          Object.keys(patch).every((k) => k === "photoUrl" || k === "name");
        if (!get().isAdmin() && !(isSelf && onlyPhotoOrName)) return;
        // Não remove o papel de admin do dono
        if (id === ADMIN_EMPLOYEE_ID && patch.role && patch.role !== "admin") {
          patch = { ...patch, role: "admin" };
        }
        set({
          employees: get().employees.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        });
        const emp = get().employees.find((e) => e.id === id);
        if (emp) void cloudUpsert(COLLECTIONS.employees, id, emp);
        if (isSelf && (patch.name || patch.photoUrl !== undefined) && me) {
          set({
            user: {
              ...me,
              name: patch.name || me.name,
            },
          });
        }
      },
      removeEmployee: (id) => {
        const target = get().employees.find((e) => e.id === id);
        if (!get().isAdmin() || !target || target.role === "admin" || id === ADMIN_EMPLOYEE_ID) {
          return;
        }
        const removed = target;
        const affectedPostIds = get()
          .posts.filter((p) => p.assigneeId === id)
          .map((p) => p.id);
        const posts = get().posts.map((p) =>
          p.assigneeId === id ? { ...p, assigneeId: undefined } : p,
        );
        set({
          employees: get().employees.filter((e) => e.id !== id),
          tasks: get().tasks.filter((t) => t.assigneeId !== id),
          posts,
        });
        void cloudRemove(COLLECTIONS.employees, id);
        if (removed?.email) {
          const allowedEmails = get().allowedEmails.filter((e) => e !== removed.email);
          set({ allowedEmails });
          void cloudSaveSettings({ allowedEmails });
        }
        for (const postId of affectedPostIds) {
          void cloudUpsert(
            COLLECTIONS.posts,
            postId,
            { assigneeId: undefined },
            { clearUndefined: true },
          );
        }
      },
      addTask: (input) => {
        if (!get().isAdmin()) return null;
        const task: Task = {
          id: uid("task"),
          title: input.title.trim(),
          note: input.note?.trim() || "",
          assigneeId: input.assigneeId,
          status: input.status || "cadastrado",
          dueAt: input.dueAt,
          postId: input.postId,
          createdAt: new Date().toISOString(),
          createdBy: get().user?.id || "anon",
        };
        set({ tasks: [task, ...get().tasks] });
        void cloudUpsert(COLLECTIONS.tasks, task.id, task);
        const who = employeeById(get().employees, task.assigneeId);
        void notifyWindows({
          title: "Nova tarefa atribuída",
          body: `${task.title} → ${who?.name || "funcionário"}`,
          tag: `task-${task.id}`,
        });
        return task;
      },
      updateTask: (id, patch) => {
        const prev = get().tasks.find((t) => t.id === id);
        set({
          tasks: get().tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        });
        const next = get().tasks.find((t) => t.id === id);
        if (next) void cloudUpsert(COLLECTIONS.tasks, id, next);
        if (
          prev &&
          typeof patch.assigneeId === "string" &&
          patch.assigneeId !== prev.assigneeId
        ) {
          const who = employeeById(get().employees, patch.assigneeId);
          void notifyWindows({
            title: "Tarefa reatribuída",
            body: `${prev.title} → ${who?.name || "funcionário"}`,
            tag: `task-reassign-${id}`,
          });
        }
      },
      removeTask: (id) => {
        set({ tasks: get().tasks.filter((t) => t.id !== id) });
        void cloudRemove(COLLECTIONS.tasks, id);
      },
    }),
    {
      name: "mg-marketing-interno-v2",
      version: 7,
      migrate: (persisted, fromVersion) => {
        const state = (persisted || {}) as {
          user?: SessionUser | null;
          ideas?: Idea[];
          diverseIdeas?: DiverseIdea[];
          posts?: Post[];
          employees?: Employee[];
          tasks?: Task[];
          allowedEmails?: string[];
          approvedTotal?: number;
        };
        // v7: remove dados de demonstração — painel começa limpo (Firestore é a fonte).
        if (fromVersion < 7) {
          return {
            user: state.user ?? null,
            ideas: [],
            diverseIdeas: [],
            posts: [],
            employees: [],
            tasks: [],
            allowedEmails: [],
            approvedTotal: 0,
          };
        }
        return {
          user: state.user ?? null,
          ideas: state.ideas ?? [],
          diverseIdeas: (state.diverseIdeas || []).map(normalizeDiverse),
          posts: (state.posts || []).map(normalizePost),
          employees: state.employees ?? [],
          tasks: (state.tasks || []).map((t) => ({
            ...t,
            status: normalizeTaskStatus(t.status as string),
          })),
          allowedEmails: state.allowedEmails ?? [],
          approvedTotal: state.approvedTotal || 0,
        };
      },
      partialize: (s) => ({
        user: s.user,
        ideas: s.ideas,
        diverseIdeas: s.diverseIdeas,
        posts: s.posts,
        employees: s.employees,
        tasks: s.tasks,
        allowedEmails: s.allowedEmails,
        approvedTotal: s.approvedTotal,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.posts = (state.posts || []).map(normalizePost);
          state.diverseIdeas = (state.diverseIdeas || []).map(normalizeDiverse);
          state.employees = state.employees || [];
          state.tasks = (state.tasks || []).map((t) => ({
            ...t,
            status: normalizeTaskStatus(t.status as string),
          }));
          state.setHydrated(true);
        }
      },
    },
  ),
);
