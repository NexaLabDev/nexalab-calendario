export type AccountKey = "franquias" | "mg_cnh";
export type IdeaTarget = AccountKey | "both";
export type PostFormat = "reels" | "carrossel" | "stories" | "feed";
export type PostStatus = "draft" | "approved" | "rejected" | "published";

export type Account = {
  key: AccountKey;
  name: string;
  handle: string;
  color: string;
};

export type Idea = {
  id: string;
  title: string;
  link: string;
  note: string;
  tags: string[];
  target: IdeaTarget;
  createdAt: string;
  createdBy: string;
};

export type MediaKind = "image" | "video" | "document";

/** Metadados da mídia; arquivo preferencialmente no Vercel Blob (url). */
export type MediaAsset = {
  id: string;
  name: string;
  mime: string;
  kind: MediaKind;
  size: number;
  createdAt: string;
  /** URL pública no Vercel Blob (ou object URL local). */
  url?: string;
  /** URL/caminho para exclusão no Blob. */
  storagePath?: string;
};

export type Post = {
  id: string;
  account: AccountKey;
  title: string;
  caption: string;
  format: PostFormat;
  status: PostStatus;
  scheduledAt: string;
  ideaId?: string;
  checklistDone: boolean;
  createdAt: string;
  createdBy: string;
  /** Fotos/vídeos anexados ao post. */
  media: MediaAsset[];
  /** Preenchido na primeira vez que o status vira `approved`. */
  approvedAt?: string;
  /** Motivo obrigatório quando status = `rejected`. */
  rejectionReason?: string;
  /** Funcionário responsável pelo post. */
  assigneeId?: string;
};

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "editor";
  /** Liga ao cadastro de funcionários, quando existir. */
  employeeId?: string;
};

export type Employee = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "editor";
  active: boolean;
  color: string;
  /** Foto de perfil (Vercel Blob) — miniatura no calendário, tarefas, etc. */
  photoUrl?: string;
};

export type TaskStatus = "cadastrado" | "em_producao" | "feito" | "revisar";

export type Task = {
  id: string;
  title: string;
  note: string;
  assigneeId: string;
  status: TaskStatus;
  dueAt?: string;
  postId?: string;
  createdAt: string;
  createdBy: string;
};

export type DiverseKind = "post" | "video";

/** Posts e vídeos diversos (não é banco de links). */
export type DiverseIdea = {
  id: string;
  title: string;
  kind: DiverseKind;
  note: string;
  tags: string[];
  media: MediaAsset[];
  createdAt: string;
  createdBy: string;
  /** Campos legados de versões antigas (opcionais). */
  link?: string;
  description?: string;
  imageUrl?: string;
  siteName?: string;
};

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  cadastrado: "Cadastrado",
  em_producao: "Em produção",
  feito: "Feito",
  revisar: "Revisar",
};

/** Ordem das fases no quadro. */
export const TASK_STATUS_ORDER: TaskStatus[] = [
  "cadastrado",
  "em_producao",
  "feito",
  "revisar",
];

export function normalizeTaskStatus(status: string | undefined): TaskStatus {
  if (status === "todo") return "cadastrado";
  if (status === "doing") return "em_producao";
  if (status === "done") return "feito";
  if (
    status === "cadastrado" ||
    status === "em_producao" ||
    status === "feito" ||
    status === "revisar"
  ) {
    return status;
  }
  return "cadastrado";
}

export const EMPLOYEE_COLORS = [
  "#BAFF23",
  "#0F766E",
  "#2563EB",
  "#D97706",
  "#7C3AED",
  "#DB2777",
  "#0891B2",
  "#4B5563",
];

export const ACCOUNTS: Account[] = [
  {
    key: "franquias",
    name: "Franquias",
    handle: "@mgmultas.franquias",
    color: "#BAFF23",
  },
  {
    key: "mg_cnh",
    name: "App MG CNH",
    handle: "@app.mgcnh",
    color: "#76BD94",
  },
];

export const STATUS_LABEL: Record<PostStatus, string> = {
  draft: "Rascunho",
  approved: "Aprovado",
  rejected: "Reprovado",
  published: "Publicado",
};

export const FORMAT_LABEL: Record<PostFormat, string> = {
  reels: "Reels",
  carrossel: "Carrossel",
  stories: "Stories",
  feed: "Feed",
};

export const STATUS_ORDER: PostStatus[] = [
  "draft",
  "approved",
  "rejected",
  "published",
];

/** Cor do indicador de status (ponto ao lado do rótulo). */
export const STATUS_COLOR: Record<PostStatus, string> = {
  draft: "#D97706",
  approved: "#2563EB",
  rejected: "#B4111F",
  published: "#16A34A",
};

export const DIVERSE_KIND_LABEL: Record<DiverseKind, string> = {
  post: "Post",
  video: "Vídeo",
};

export function getAccount(key: AccountKey): Account {
  return ACCOUNTS.find((a) => a.key === key) ?? ACCOUNTS[0];
}

export function targetLabel(target: IdeaTarget) {
  if (target === "both") return "Ambos";
  return getAccount(target).name;
}

export function targetColor(target: IdeaTarget) {
  if (target === "both") return "#95a88a";
  return getAccount(target).color;
}

/** Limite de caracteres de legenda do Instagram. */
export const CAPTION_LIMIT = 2200;
