export const APP_NAME = 'AI Workspace Pro';

export const WORKSPACE_ROLES = ['OWNER', 'MANAGER', 'MEMBER', 'GUEST'] as const;

export const PLATFORM_ROLES = ['USER', 'ADMIN', 'SUPER_ADMIN'] as const;

export const PLAN_TIERS = ['FREE', 'PRO', 'ENTERPRISE'] as const;

/** Permission codes checked by RBAC guards */
export const PERMISSIONS = {
  WORKSPACE_READ: 'workspace:read',
  WORKSPACE_UPDATE: 'workspace:update',
  WORKSPACE_DELETE: 'workspace:delete',
  WORKSPACE_INVITE: 'workspace:invite',
  WORKSPACE_BILLING: 'workspace:billing',
  WORKSPACE_TRANSFER: 'workspace:transfer',
  PROJECT_CREATE: 'project:create',
  PROJECT_UPDATE: 'project:update',
  PROJECT_DELETE: 'project:delete',
  TASK_CREATE: 'task:create',
  TASK_UPDATE: 'task:update',
  TASK_DELETE: 'task:delete',
  DOCUMENT_READ: 'document:read',
  DOCUMENT_WRITE: 'document:write',
  DOCUMENT_DELETE: 'document:delete',
  CHAT_READ: 'chat:read',
  CHAT_WRITE: 'chat:write',
  CHAT_DELETE: 'chat:delete',
  ADMIN_ACCESS: 'admin:access',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** Default role → permissions matrix */
export const ROLE_PERMISSIONS: Record<
  (typeof WORKSPACE_ROLES)[number],
  readonly Permission[]
> = {
  OWNER: Object.values(PERMISSIONS).filter((p) => p !== PERMISSIONS.ADMIN_ACCESS),
  MANAGER: [
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.WORKSPACE_UPDATE,
    PERMISSIONS.WORKSPACE_INVITE,
    PERMISSIONS.PROJECT_CREATE,
    PERMISSIONS.PROJECT_UPDATE,
    PERMISSIONS.PROJECT_DELETE,
    PERMISSIONS.TASK_CREATE,
    PERMISSIONS.TASK_UPDATE,
    PERMISSIONS.TASK_DELETE,
    PERMISSIONS.DOCUMENT_READ,
    PERMISSIONS.DOCUMENT_WRITE,
    PERMISSIONS.DOCUMENT_DELETE,
    PERMISSIONS.CHAT_READ,
    PERMISSIONS.CHAT_WRITE,
    PERMISSIONS.CHAT_DELETE,
  ],
  MEMBER: [
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.PROJECT_CREATE,
    PERMISSIONS.PROJECT_UPDATE,
    PERMISSIONS.TASK_CREATE,
    PERMISSIONS.TASK_UPDATE,
    PERMISSIONS.DOCUMENT_READ,
    PERMISSIONS.DOCUMENT_WRITE,
    PERMISSIONS.CHAT_READ,
    PERMISSIONS.CHAT_WRITE,
  ],
  GUEST: [
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.DOCUMENT_READ,
    PERMISSIONS.CHAT_READ,
  ],
};

/** Plan quotas (baseline; overridable per workspace) */
export const PLAN_LIMITS = {
  FREE: {
    members: 3,
    workspaces: 1,
    aiTokensPerMonth: 50_000,
    storageMb: 500,
    projects: 5,
  },
  PRO: {
    members: 25,
    workspaces: 10,
    aiTokensPerMonth: 2_000_000,
    storageMb: 50_000,
    projects: 100,
  },
  ENTERPRISE: {
    members: Infinity,
    workspaces: Infinity,
    aiTokensPerMonth: Infinity,
    storageMb: Infinity,
    projects: Infinity,
  },
} as const;

export const API_VERSION = 'v1';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const ALLOWED_UPLOAD_MIME = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
