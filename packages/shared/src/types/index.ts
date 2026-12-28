/** Workspace membership roles (tenant-scoped) */
export type WorkspaceRole = 'OWNER' | 'MANAGER' | 'MEMBER' | 'GUEST';

/** Platform-wide role (orthogonal to workspace roles) */
export type PlatformRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN';

export type PlanTier = 'FREE' | 'PRO' | 'ENTERPRISE';

export type SubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'CANCELED'
  | 'INCOMPLETE'
  | 'UNPAID';

export type TaskPriority = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type TaskStatus = 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'CANCELED';

export type DocumentStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'PUSH';

export interface ApiErrorBody {
  type: string;
  title: string;
  status: number;
  detail?: string;
  traceId?: string;
  errors?: Record<string, string[]>;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface OffsetPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  platformRole: PlatformRole;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  plan: PlanTier;
  role: WorkspaceRole;
}
