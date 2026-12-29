import { API_URL, ApiError, apiClient } from '@/lib/api-client';
import type { PublicUser, WorkspaceSummary } from '@ai-workspace/shared';

export interface AuthResponse {
  accessToken: string;
  refreshToken?: string;
  tokenType: string;
  expiresIn: number;
  user: PublicUser;
}

export interface TwoFactorChallenge {
  requires2fa: true;
  challengeToken: string;
}

export const authApi = {
  login: (email: string, password: string, totpCode?: string) =>
    apiClient<AuthResponse | TwoFactorChallenge>('/auth/login', {
      method: 'POST',
      body: { email, password, totpCode },
      skipAuth: true,
    }),

  complete2fa: (challengeToken: string, code: string) =>
    apiClient<AuthResponse>('/auth/2fa/challenge', {
      method: 'POST',
      body: { challengeToken, code },
      skipAuth: true,
    }),

  register: (name: string, email: string, password: string) =>
    apiClient<AuthResponse>('/auth/register', {
      method: 'POST',
      body: { name, email, password },
      skipAuth: true,
    }),

  me: () => apiClient<PublicUser>('/auth/me'),

  forgotPassword: (email: string) =>
    apiClient<{ success: boolean; devToken?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      skipAuth: true,
    }),

  resetPassword: (token: string, password: string) =>
    apiClient<{ success: boolean }>('/auth/reset-password', {
      method: 'POST',
      body: { token, password },
      skipAuth: true,
    }),

  refresh: () =>
    apiClient<AuthResponse>('/auth/refresh', { method: 'POST', body: {}, skipAuth: true }),

  providers: () =>
    apiClient<{ google: boolean; github: boolean }>('/auth/providers', { skipAuth: true }),

  sendVerification: () =>
    apiClient<{ success: boolean; devToken?: string }>('/auth/verify-email/send', {
      method: 'POST',
    }),

  verifyEmail: (token: string) =>
    apiClient<{ success: boolean }>('/auth/verify-email', {
      method: 'POST',
      body: { token },
      skipAuth: true,
    }),

  setup2fa: () =>
    apiClient<{ secret: string; qrCodeDataUrl: string }>('/auth/2fa/setup', { method: 'POST' }),

  enable2fa: (code: string) =>
    apiClient<{ success: boolean }>('/auth/2fa/enable', { method: 'POST', body: { code } }),

  disable2fa: (code: string) =>
    apiClient<{ success: boolean }>('/auth/2fa/disable', { method: 'POST', body: { code } }),

  sessions: () =>
    apiClient<
      Array<{
        id: string;
        current: boolean;
        ipAddress: string | null;
        userAgent: string | null;
        createdAt: string;
      }>
    >('/auth/sessions'),

  revokeSession: (id: string) => apiClient(`/auth/sessions/${id}`, { method: 'DELETE' }),

  logoutAll: () => apiClient('/auth/logout-all', { method: 'POST' }),

  logout: () => apiClient<{ success: boolean }>('/auth/logout', { method: 'POST' }),
};

export const workspaceApi = {
  list: () => apiClient<WorkspaceSummary[]>('/workspaces'),
  create: (name: string, slug?: string) =>
    apiClient<WorkspaceSummary>('/workspaces', { method: 'POST', body: { name, slug } }),
  get: (id: string) => apiClient<Record<string, unknown>>(`/workspaces/${id}`),
  invite: (workspaceId: string, email: string, role = 'MEMBER') =>
    apiClient<{ id: string; email: string; emailSent: boolean; inviteUrl?: string }>(
      `/workspaces/${workspaceId}/invites`,
      { method: 'POST', body: { email, role } },
    ),
  listInvites: (workspaceId: string) =>
    apiClient<
      Array<{ id: string; email: string; role: string; status: string; expiresAt: string }>
    >(`/workspaces/${workspaceId}/invites`),
  acceptInvite: (token: string) =>
    apiClient<{ workspaceId: string; workspaceName: string; role: string }>(
      '/workspaces/invites/accept',
      { method: 'POST', body: { token } },
    ),
  aiProfile: (workspaceId: string) =>
    apiClient<{ instructions: string; defaultModel: string }>(
      `/workspaces/${workspaceId}/ai-profile`,
    ),
  updateAiProfile: (workspaceId: string, data: { instructions?: string; defaultModel?: string }) =>
    apiClient<{ instructions: string; defaultModel: string }>(
      `/workspaces/${workspaceId}/ai-profile`,
      { method: 'PATCH', body: data },
    ),
  activity: (workspaceId: string) =>
    apiClient<
      Array<{
        id: string;
        verb: string;
        summary: string;
        createdAt: string;
        actor: { id: string; name: string; avatarUrl: string | null } | null;
        project: { id: string; name: string } | null;
        task: { id: string; title: string } | null;
      }>
    >(`/workspaces/${workspaceId}/activity?take=50`),
  members: (workspaceId: string) =>
    apiClient<
      Array<{
        role: string;
        user: { id: string; name: string; email: string; avatarUrl: string | null };
      }>
    >(`/workspaces/${workspaceId}/members`),
  updateMemberRole: (workspaceId: string, userId: string, role: string) =>
    apiClient(`/workspaces/${workspaceId}/members/${userId}`, { method: 'PATCH', body: { role } }),
  removeMember: (workspaceId: string, userId: string) =>
    apiClient(`/workspaces/${workspaceId}/members/${userId}`, { method: 'DELETE' }),
};

export type CalendarTask = {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueAt: string | null;
  project: { id: string; name: string };
  assignee: { id: string; name: string } | null;
};

/** First part of the query keys that hold calendar tasks. */
export const CALENDAR_QUERIES = ['calendar', 'calendar-overdue', 'calendar-unscheduled'];

export const projectApi = {
  list: (workspaceId: string) =>
    apiClient<Array<{
        id: string;
        name: string;
        description: string | null;
        isArchived: boolean;
        _count: { tasks: number };
      }>
    >(
      `/workspaces/${workspaceId}/projects`,
    ),
  create: (workspaceId: string, name: string, description?: string) =>
    apiClient(`/workspaces/${workspaceId}/projects`, {
      method: 'POST',
      body: { name, description },
    }),
  get: (workspaceId: string, projectId: string) =>
    apiClient<{
      id: string;
      name: string;
      description: string | null;
      isArchived: boolean;
      tasks: Array<{
        id: string;
        title: string;
        description: string | null;
        status: string;
        priority: string;
        dueAt: string | null;
        assignee: { id: string; name: string } | null;
        sprint: { id: string; name: string } | null;
        labels: Array<{ label: { id: string; name: string; color: string } }>;
        _count: { comments: number; timeEntries: number };
      }>;
      sprints: Array<{
        id: string;
        name: string;
        goal: string | null;
        isActive: boolean;
        startDate: string | null;
        endDate: string | null;
      }>;
    }>(`/workspaces/${workspaceId}/projects/${projectId}`),
  update: (
    workspaceId: string,
    projectId: string,
    data: { name?: string; description?: string; isArchived?: boolean },
  ) => apiClient(`/workspaces/${workspaceId}/projects/${projectId}`, { method: 'PATCH', body: data }),
  remove: (workspaceId: string, projectId: string) =>
    apiClient(`/workspaces/${workspaceId}/projects/${projectId}`, { method: 'DELETE' }),
  createTask: (
    workspaceId: string,
    projectId: string,
    data: { title: string; dueAt?: string; sprintId?: string },
  ) =>
    apiClient(`/workspaces/${workspaceId}/projects/${projectId}/tasks`, {
      method: 'POST',
      body: data,
    }),
  updateTask: (workspaceId: string, taskId: string, data: Record<string, unknown>) =>
    apiClient(`/workspaces/${workspaceId}/tasks/${taskId}`, {
      method: 'PATCH',
      body: data,
    }),
  removeTask: (workspaceId: string, taskId: string) =>
    apiClient(`/workspaces/${workspaceId}/tasks/${taskId}`, { method: 'DELETE' }),
  listLabels: (workspaceId: string, projectId?: string) => {
    const qs = projectId ? `?projectId=${projectId}` : '';
    return apiClient<Array<{ id: string; name: string; color: string }>>(
      `/workspaces/${workspaceId}/labels${qs}`,
    );
  },
  createLabel: (workspaceId: string, data: { name: string; color?: string; projectId?: string }) =>
    apiClient<{ id: string; name: string; color: string }>(`/workspaces/${workspaceId}/labels`, {
      method: 'POST',
      body: data,
    }),
  setTaskLabels: (workspaceId: string, taskId: string, labelIds: string[]) =>
    apiClient(`/workspaces/${workspaceId}/tasks/${taskId}/labels`, {
      method: 'POST',
      body: { labelIds },
    }),
  listComments: (workspaceId: string, taskId: string) =>
    apiClient<
      Array<{
        id: string;
        body: string;
        createdAt: string;
        author: { id: string; name: string };
      }>
    >(`/workspaces/${workspaceId}/tasks/${taskId}/comments`),
  addComment: (workspaceId: string, taskId: string, body: string) =>
    apiClient(`/workspaces/${workspaceId}/tasks/${taskId}/comments`, {
      method: 'POST',
      body: { body },
    }),
  listSprints: (workspaceId: string, projectId: string) =>
    apiClient<
      Array<{ id: string; name: string; isActive: boolean; _count: { tasks: number } }>
    >(`/workspaces/${workspaceId}/projects/${projectId}/sprints`),
  createSprint: (workspaceId: string, projectId: string, name: string, goal?: string) =>
    apiClient(`/workspaces/${workspaceId}/projects/${projectId}/sprints`, {
      method: 'POST',
      body: { name, goal, isActive: true },
    }),
  activateSprint: (workspaceId: string, projectId: string, sprintId: string) =>
    apiClient(`/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprintId}`, {
      method: 'PATCH',
      body: { isActive: true },
    }),
  calendar: (workspaceId: string, from: string, to: string, projectId?: string) => {
    const qs = new URLSearchParams({ from, to });
    if (projectId) qs.set('projectId', projectId);
    return apiClient<CalendarTask[]>(`/workspaces/${workspaceId}/calendar/tasks?${qs}`);
  },
  unscheduled: (workspaceId: string, projectId?: string) => {
    const qs = projectId ? `?projectId=${projectId}` : '';
    return apiClient<CalendarTask[]>(`/workspaces/${workspaceId}/calendar/unscheduled${qs}`);
  },
  startTimer: (workspaceId: string, taskId: string) =>
    apiClient(`/workspaces/${workspaceId}/tasks/${taskId}/time-entries/start`, {
      method: 'POST',
      body: {},
    }),
  stopTimer: (workspaceId: string, taskId: string) =>
    apiClient(`/workspaces/${workspaceId}/tasks/${taskId}/time-entries/stop`, {
      method: 'POST',
      body: {},
    }),
  listTimeEntries: (workspaceId: string, taskId: string) =>
    apiClient<
      Array<{
        id: string;
        startedAt: string;
        endedAt: string | null;
        durationMin: number | null;
        note: string | null;
      }>
    >(`/workspaces/${workspaceId}/tasks/${taskId}/time-entries`),
};

export const chatApi = {
  list: (workspaceId: string) =>
    apiClient<
      Array<{
        id: string;
        title: string;
        isPinned: boolean;
        folderId: string | null;
        lastMessageAt: string | null;
      }>
    >(`/workspaces/${workspaceId}/chats`),
  create: (
    workspaceId: string,
    data?: { title?: string; folderId?: string; systemPrompt?: string },
  ) =>
    apiClient<{ id: string; title: string }>(`/workspaces/${workspaceId}/chats`, {
      method: 'POST',
      body: data ?? {},
    }),
  get: (workspaceId: string, chatId: string) =>
    apiClient<{
      id: string;
      title: string;
      model: string | null;
      systemPrompt: string | null;
      folderId: string | null;
      messages: Array<{ id: string; role: string; content: string; createdAt: string }>;
    }>(`/workspaces/${workspaceId}/chats/${chatId}`),
  update: (workspaceId: string, chatId: string, data: Record<string, unknown>) =>
    apiClient(`/workspaces/${workspaceId}/chats/${chatId}`, {
      method: 'PATCH',
      body: data,
    }),
  pin: (workspaceId: string, chatId: string, pinned: boolean) =>
    apiClient(`/workspaces/${workspaceId}/chats/${chatId}/pin`, {
      method: pinned ? 'POST' : 'DELETE',
    }),
  move: (workspaceId: string, chatId: string, folderId: string | null) =>
    apiClient(`/workspaces/${workspaceId}/chats/${chatId}/move`, {
      method: 'POST',
      body: { folderId },
    }),
  export: (workspaceId: string, chatId: string) =>
    apiClient<{ title: string; filename: string; markdown: string }>(
      `/workspaces/${workspaceId}/chats/${chatId}/export`,
    ),
  send: (workspaceId: string, chatId: string, content: string) =>
    apiClient(`/workspaces/${workspaceId}/chats/${chatId}/messages`, {
      method: 'POST',
      body: { content },
    }),
};

export const chatFolderApi = {
  list: (workspaceId: string) =>
    apiClient<Array<{ id: string; name: string; _count: { chats: number } }>>(
      `/workspaces/${workspaceId}/chat-folders`,
    ),
  create: (workspaceId: string, name: string) =>
    apiClient<{ id: string; name: string }>(`/workspaces/${workspaceId}/chat-folders`, {
      method: 'POST',
      body: { name },
    }),
  remove: (workspaceId: string, folderId: string) =>
    apiClient(`/workspaces/${workspaceId}/chat-folders/${folderId}`, { method: 'DELETE' }),
};

export const promptTemplateApi = {
  list: (workspaceId: string) =>
    apiClient<
      Array<{
        id: string;
        name: string;
        description: string | null;
        content: string;
        category: string | null;
      }>
    >(`/workspaces/${workspaceId}/prompt-templates`),
  create: (
    workspaceId: string,
    data: { name: string; content: string; description?: string; category?: string },
  ) =>
    apiClient(`/workspaces/${workspaceId}/prompt-templates`, {
      method: 'POST',
      body: data,
    }),
  remove: (workspaceId: string, templateId: string) =>
    apiClient(`/workspaces/${workspaceId}/prompt-templates/${templateId}`, {
      method: 'DELETE',
    }),
};

export const aiApi = {
  generate: (
    workspaceId: string,
    mode: 'summary' | 'email' | 'blog' | 'code',
    input: string,
  ) =>
    apiClient<{
      mode: string;
      content: string;
      model: string;
      provider: string;
      notice?: string;
      usage: { promptTokens: number; completionTokens: number; totalTokens: number };
    }>(`/workspaces/${workspaceId}/ai/generate`, {
      method: 'POST',
      body: { mode, input },
    }),
  createTasks: (workspaceId: string, text: string, projectId?: string) =>
    apiClient<{
      project: { id: string; name: string };
      tasks: Array<{ id: string; title: string; projectId: string }>;
      notice?: string;
      model: string;
    }>(`/workspaces/${workspaceId}/ai/tasks`, {
      method: 'POST',
      body: { text, projectId },
    }),
  ask: (workspaceId: string, question: string) =>
    apiClient<{
      answer: string;
      model: string;
      notice?: string;
      sources: Array<{
        /** Matches [1], [2] in the answer. */
        number: number;
        type: 'project' | 'task' | 'document' | 'chat';
        id: string;
        title: string;
        href: string;
        excerpt: string;
      }>;
    }>(`/workspaces/${workspaceId}/ai/ask`, {
      method: 'POST',
      body: { question },
    }),
};

export const messageApi = {
  channels: (workspaceId: string) =>
    apiClient<
      Array<{
        id: string;
        name: string;
        description: string | null;
        _count: { messages: number; members: number };
      }>
    >(`/workspaces/${workspaceId}/channels`),
  createChannel: (workspaceId: string, name: string) =>
    apiClient<{ id: string; name: string }>(`/workspaces/${workspaceId}/channels`, {
      method: 'POST',
      body: { name },
    }),
  messages: (workspaceId: string, channelId: string) =>
    apiClient<{
      items: Array<{
        id: string;
        body: string;
        createdAt: string;
        author: { id: string; name: string };
      }>;
    }>(`/workspaces/${workspaceId}/channels/${channelId}/messages`),
  post: (workspaceId: string, channelId: string, body: string) =>
    apiClient(`/workspaces/${workspaceId}/channels/${channelId}/messages`, {
      method: 'POST',
      body: { body },
    }),
};

export const notificationApi = {
  list: () =>
    apiClient<{
      items: Array<{
        id: string;
        title: string;
        body: string | null;
        type: string;
        readAt: string | null;
        createdAt: string;
        workspaceId: string | null;
        data: { href?: string } | null;
      }>;
    }>('/notifications?pageSize=50'),
  unreadCount: () => apiClient<{ count: number }>('/notifications/unread-count'),
  preferences: () =>
    apiClient<{
      emailEnabled: boolean;
      pushEnabled: boolean;
      inAppEnabled: boolean;
      marketingEnabled: boolean;
      mutedTypes: string[];
    }>('/notifications/preferences'),
  updatePreferences: (data: Record<string, unknown>) =>
    apiClient('/notifications/preferences', { method: 'PATCH', body: data }),
  markAllRead: () => apiClient('/notifications/read-all', { method: 'PATCH' }),
  markRead: (id: string) => apiClient(`/notifications/${id}/read`, { method: 'PATCH' }),
};

/** The API returns a relative URL when files are stored on its own disk. */
function storageUrl(url: string): string {
  return url.startsWith('/') ? `${API_URL}${url}` : url;
}

/** Browsers leave `type` empty for extensions they do not know, such as .md. */
function mimeTypeOf(file: File): string {
  const byExtension: Record<string, string> = {
    md: 'text/markdown',
    csv: 'text/csv',
    txt: 'text/plain',
  };
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return byExtension[extension] ?? file.type;
}

export const documentApi = {
  list: (workspaceId: string) =>
    apiClient<
      Array<{
        id: string;
        title: string;
        fileName: string;
        mimeType: string;
        status: string;
        sizeBytes: string;
        summary?: string | null;
        createdAt: string;
      }>
    >(`/workspaces/${workspaceId}/documents`),
  get: (workspaceId: string, documentId: string) =>
    apiClient<{
      id: string;
      title: string;
      fileName: string;
      status: string;
      errorMessage: string | null;
      mimeType: string;
      summary: string | null;
      keywords: string[];
      searchText: string | null;
      chunks: Array<{ id: string; chunkIndex: number; content: string }>;
    }>(`/workspaces/${workspaceId}/documents/${documentId}`),
  /** Uploads the file, creates the document, and resolves before any indexing. */
  upload: async (workspaceId: string, file: File) => {
    const mimeType = mimeTypeOf(file);
    const target = await apiClient<{
      uploadUrl: string;
      storageKey: string;
      headers: Record<string, string>;
    }>(`/workspaces/${workspaceId}/documents/presign`, {
      method: 'POST',
      body: { fileName: file.name, mimeType, sizeBytes: file.size },
    });

    // Goes straight to storage: the signed URL is the credential, so no auth header.
    const put = await fetch(storageUrl(target.uploadUrl), {
      method: 'PUT',
      headers: target.headers,
      body: file,
    });
    if (!put.ok) throw new ApiError(put.status, null, 'Upload failed. Please try again.');

    return apiClient<{ id: string; canExtractText: boolean }>(
      `/workspaces/${workspaceId}/documents/confirm`,
      {
        method: 'POST',
        body: { storageKey: target.storageKey, title: file.name, fileName: file.name, mimeType },
      },
    );
  },
  downloadUrl: async (workspaceId: string, documentId: string) => {
    const { url } = await apiClient<{ url: string }>(
      `/workspaces/${workspaceId}/documents/${documentId}/download`,
    );
    return storageUrl(url);
  },
  remove: (workspaceId: string, documentId: string) =>
    apiClient(`/workspaces/${workspaceId}/documents/${documentId}`, { method: 'DELETE' }),
  /** Without `text`, the server reads the uploaded file. */
  index: (workspaceId: string, documentId: string, text?: string, sync = true) =>
    apiClient<{ status: string; notice?: string }>(`/workspaces/${workspaceId}/documents/${documentId}/index`, {
      method: 'POST',
      body: { text, sync },
    }),
  ask: (workspaceId: string, documentId: string, question: string) =>
    apiClient<{
      answer: string;
      model: string;
      notice?: string;
      citations: Array<{ chunkIndex: number; excerpt: string }>;
    }>(`/workspaces/${workspaceId}/documents/${documentId}/ask`, {
      method: 'POST',
      body: { question },
    }),
};

export const billingApi = {
  usage: (workspaceId: string) =>
    apiClient<{
      plan: string;
      members: number;
      projects: number;
      limits: {
        members: number | null;
        projects: number | null;
        aiTokensPerMonth: number | null;
        storageBytes: number | null;
      };
      storageUsedBytes: string;
      aiTokensUsedMonth: string;
      stripeConfigured?: boolean;
    }>(`/workspaces/${workspaceId}/billing/usage`),
  invoices: (workspaceId: string) =>
    apiClient<
      Array<{
        id: string;
        number: string | null;
        amountDueCents: number;
        currency: string;
        status: string;
        hostedInvoiceUrl: string | null;
        createdAt: string;
      }>
    >(`/workspaces/${workspaceId}/billing/invoices`),
  payments: (workspaceId: string) =>
    apiClient<
      Array<{
        id: string;
        description: string | null;
        amountCents: number;
        currency: string;
        status: string;
        createdAt: string;
      }>
    >(`/workspaces/${workspaceId}/billing/payments`),
  checkout: (workspaceId: string, plan: 'PRO' | 'ENTERPRISE') =>
    apiClient<{ url: string | null; sessionId: string }>(
      `/workspaces/${workspaceId}/billing/checkout`,
      { method: 'POST', body: { plan } },
    ),
  portal: (workspaceId: string) =>
    apiClient<{ url: string }>(`/workspaces/${workspaceId}/billing/portal`, {
      method: 'POST',
    }),
};

export interface DashboardOverview {
  workspace: { id: string; name: string; slug: string; plan: string };
  counts: {
    projects: number;
    tasks: number;
    openTasks: number;
    chats: number;
    documents: number;
    members: number;
  };
  week: {
    chatsCreated: number;
    documentsAdded: number;
    tasksCompleted: number;
  };
  tasksByStatus: Record<string, number>;
  usage: {
    plan: string;
    aiTokensUsedMonth: number;
    aiTokensLimit: number | null;
    storageUsedBytes: number;
    storageLimitBytes: number | null;
    usagePeriodStart: string;
  };
  aiUsageSeries: Array<{ date: string; tokens: number }>;
  recentProjects: Array<{
    id: string;
    name: string;
    updatedAt: string;
    _count: { tasks: number };
  }>;
  recentChats: Array<{
    id: string;
    title: string;
    lastMessageAt: string | null;
    updatedAt: string;
  }>;
  recentDocuments: Array<{
    id: string;
    title: string;
    fileName: string;
    status: string;
    updatedAt: string;
  }>;
  myTasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    dueAt: string | null;
    project: { id: string; name: string };
  }>;
  activity: Array<{
    id: string;
    verb: string;
    summary: string;
    createdAt: string;
    projectId: string | null;
    taskId: string | null;
    actor: { id: string; name: string; avatarUrl: string | null } | null;
  }>;
  unreadNotifications: number;
}

export const dashboardApi = {
  overview: (workspaceId: string) =>
    apiClient<DashboardOverview>(`/workspaces/${workspaceId}/dashboard`),
};

export const adminApi = {
  dashboard: () =>
    apiClient<{
      users: number;
      workspaces: number;
      subscriptions: number;
      activeSubs: number;
      chats: number;
      documents: number;
      aiTokensUsedMonth: number;
      plans: Record<string, number>;
      last30Days: { newUsers: number; newWorkspaces: number };
      signupSeries: Array<{ date: string; count: number }>;
    }>('/admin/dashboard'),

  analytics: () =>
    apiClient<{
      users: number;
      workspaces: number;
      plans: Record<string, number>;
      signupSeries: Array<{ date: string; count: number }>;
      topWorkspacesByTokens: Array<{
        id: string;
        name: string;
        slug: string;
        aiTokensUsedMonth: number;
        plan: string;
      }>;
      aiTokensUsedMonth: number;
      last30Days: { newUsers: number; newWorkspaces: number };
    }>('/admin/analytics'),

  users: (params?: { page?: number; pageSize?: number; q?: string; role?: string }) => {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.pageSize) sp.set('pageSize', String(params.pageSize));
    if (params?.q) sp.set('q', params.q);
    if (params?.role) sp.set('role', params.role);
    const qs = sp.toString();
    return apiClient<{
      items: Array<{
        id: string;
        email: string;
        name: string;
        platformRole: string;
        emailVerifiedAt: string | null;
        twoFactorEnabled: boolean;
        createdAt: string;
        lastLoginAt: string | null;
        _count: { memberships: number };
      }>;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    }>(`/admin/users${qs ? `?${qs}` : ''}`);
  },

  updateUserRole: (userId: string, platformRole: string) =>
    apiClient(`/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: { platformRole },
    }),

  deleteUser: (userId: string) =>
    apiClient(`/admin/users/${userId}`, { method: 'DELETE' }),

  workspaces: (params?: { page?: number; pageSize?: number; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.pageSize) sp.set('pageSize', String(params.pageSize));
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return apiClient<{
      items: Array<{
        id: string;
        name: string;
        slug: string;
        planOverride: string | null;
        effectivePlan: string;
        aiTokensUsedMonth: string;
        storageUsedBytes: string;
        createdAt: string;
        owner: { id: string; email: string; name: string };
        subscription: { plan: string; status: string; seats: number } | null;
        _count: { members: number; projects: number; chats: number };
      }>;
      page: number;
      total: number;
      totalPages: number;
    }>(`/admin/workspaces${qs ? `?${qs}` : ''}`);
  },

  updateWorkspacePlan: (workspaceId: string, planOverride: string | null) =>
    apiClient(`/admin/workspaces/${workspaceId}/plan`, {
      method: 'PATCH',
      body: { planOverride },
    }),

  featureFlags: () =>
    apiClient<
      Array<{
        id: string;
        key: string;
        description: string | null;
        enabled: boolean;
        rolloutPct: number;
        updatedAt: string;
      }>
    >('/admin/feature-flags'),

  updateFeatureFlag: (flagId: string, data: { enabled?: boolean; rolloutPct?: number }) =>
    apiClient(`/admin/feature-flags/${flagId}`, { method: 'PATCH', body: data }),

  announcements: () =>
    apiClient<
      Array<{
        id: string;
        title: string;
        body: string;
        isActive: boolean;
        audience: string;
        createdAt: string;
      }>
    >('/admin/announcements'),

  createAnnouncement: (data: { title: string; body: string; audience?: string }) =>
    apiClient('/admin/announcements', { method: 'POST', body: data }),

  updateAnnouncement: (id: string, data: { title?: string; body?: string; isActive?: boolean }) =>
    apiClient(`/admin/announcements/${id}`, { method: 'PATCH', body: data }),

  subscriptions: (page = 1) =>
    apiClient<{
      items: Array<{
        id: string;
        plan: string;
        status: string;
        seats: number;
        workspace: { id: string; name: string; slug: string };
        updatedAt: string;
      }>;
      total: number;
    }>(`/admin/subscriptions?page=${page}`),

  payments: (page = 1) =>
    apiClient<{
      items: Array<{
        id: string;
        amountCents: number;
        currency: string;
        status: string;
        description: string | null;
        createdAt: string;
        workspace: { id: string; name: string; slug: string };
      }>;
      total: number;
    }>(`/admin/payments?page=${page}`),

  logs: (page = 1) =>
    apiClient<{
      items: Array<{
        id: string;
        action: string;
        resource: string;
        resourceId: string | null;
        createdAt: string;
        actor: { id: string; name: string; email: string } | null;
        workspace: { id: string; name: string; slug: string } | null;
      }>;
      total: number;
      totalPages: number;
    }>(`/admin/logs?page=${page}&pageSize=50`),
};

export const searchApi = {
  search: (workspaceId: string, q: string) =>
    apiClient(`/workspaces/${workspaceId}/search?q=${encodeURIComponent(q)}`),
};
