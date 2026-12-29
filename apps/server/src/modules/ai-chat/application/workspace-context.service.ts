import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { excerptAround, scoreTexts, searchTerms } from '../../../common/utils/text-rank.util';

export type WorkspaceSource = {
  type: 'project' | 'task' | 'document' | 'chat';
  id: string;
  title: string;
  href: string;
  /** Shown to the user under the title. */
  excerpt: string;
  /** What the AI reads. */
  context: string;
  /** Shares words with the question, rather than being general background. */
  matched: boolean;
};

const MAX_TASKS = 40;
const MAX_CHUNKS = 6;
const MAX_CANDIDATE_CHUNKS = 200;

/** Collects the workspace records an AI answer should be based on. */
@Injectable()
export class WorkspaceContextService {
  constructor(private readonly prisma: PrismaService) {}

  async gather(workspaceId: string, userId: string, question: string): Promise<WorkspaceSource[]> {
    const terms = searchTerms(question);
    const [documents, tasks, projects, chats] = await Promise.all([
      this.documents(workspaceId, terms),
      this.tasks(workspaceId, terms),
      this.projects(workspaceId, terms),
      this.chats(workspaceId, userId, terms),
    ]);
    return [...documents, ...tasks, ...projects, ...chats];
  }

  private async documents(workspaceId: string, terms: string[]): Promise<WorkspaceSource[]> {
    const chunks = terms.length ? await this.candidateChunks(workspaceId, terms) : [];
    const scores = scoreTexts(chunks.map((c) => `${c.title}\n${c.content}`), terms);
    const best = chunks
      .map((chunk, i) => ({ ...chunk, score: scores[i]! }))
      .filter((chunk) => chunk.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_CHUNKS);

    if (best.length > 0) {
      // One source per document, whose first piece is the best match.
      const byDocument = new Map<string, typeof best>();
      for (const chunk of best) {
        byDocument.set(chunk.documentId, [...(byDocument.get(chunk.documentId) ?? []), chunk]);
      }
      return [...byDocument.values()].map((pieces) =>
        documentSource(
          { id: pieces[0]!.documentId, title: pieces[0]!.title },
          excerptAround(pieces[0]!.content, terms),
          pieces.map((p) => p.content).join('\n…\n'),
          true,
        ),
      );
    }

    // Nothing in common with the question, which may be in another language.
    const recent = await this.prisma.document.findMany({
      where: { workspaceId, deletedAt: null, summary: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, title: true, summary: true },
    });
    return recent.map((doc) =>
      documentSource(doc, clip(doc.summary, 240), `Summary: ${clip(doc.summary, 800)}`, false),
    );
  }

  /** The pieces of text containing the most search terms, across all documents. */
  private candidateChunks(workspaceId: string, terms: string[]) {
    // Terms contain only letters and digits, so there are no LIKE wildcards to escape.
    const hits = Prisma.join(
      terms.map(
        (term) =>
          Prisma.sql`(CASE WHEN c."content" ILIKE ${`%${term}%`} OR d."title" ILIKE ${`%${term}%`} THEN 1 ELSE 0 END)`,
      ),
      ' + ',
    );
    return this.prisma.$queryRaw<Array<{ documentId: string; title: string; content: string }>>`
      SELECT * FROM (
        SELECT c."documentId", d."title", c."content", c."chunkIndex", (${hits}) AS hits
        FROM "document_chunks" c
        JOIN "documents" d ON d."id" = c."documentId"
        WHERE d."workspaceId" = ${workspaceId} AND d."deletedAt" IS NULL
      ) found
      WHERE hits > 0
      ORDER BY hits DESC, "documentId", "chunkIndex"
      LIMIT ${MAX_CANDIDATE_CHUNKS}`;
  }

  /** Open tasks by due date, for questions like "what is overdue?", plus any that match. */
  private async tasks(workspaceId: string, terms: string[]): Promise<WorkspaceSource[]> {
    const where = { workspaceId, deletedAt: null, project: { deletedAt: null } };
    const select = {
      id: true,
      title: true,
      description: true,
      status: true,
      priority: true,
      dueAt: true,
      projectId: true,
      project: { select: { name: true } },
      assignee: { select: { name: true } },
    } as const;
    const [open, found] = await Promise.all([
      this.prisma.task.findMany({
        where: {
          ...where,
          project: { deletedAt: null, isArchived: false },
          status: { notIn: ['DONE', 'CANCELED'] },
        },
        orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { updatedAt: 'desc' }],
        take: MAX_TASKS,
        select,
      }),
      terms.length
        ? this.prisma.task.findMany({
            where: {
              ...where,
              OR: terms.flatMap((term) => [
                { title: { contains: term, mode: 'insensitive' as const } },
                { description: { contains: term, mode: 'insensitive' as const } },
              ]),
            },
            orderBy: { updatedAt: 'desc' },
            take: 20,
            select,
          })
        : [],
    ]);

    const tasks = [...new Map([...found, ...open].map((task) => [task.id, task])).values()];
    const scores = scoreTexts(tasks.map((t) => `${t.title} ${t.description ?? ''}`), terms);
    const today = new Date(new Date().toISOString().slice(0, 10));
    return tasks.map((task, i) => {
      const due = task.dueAt?.toISOString().slice(0, 10);
      const closed = task.status === 'DONE' || task.status === 'CANCELED';
      const facts = [
        `project ${task.project.name}`,
        `status ${task.status}`,
        task.priority === 'NONE' ? '' : `priority ${task.priority}`,
        `assigned to ${task.assignee?.name ?? 'nobody'}`,
        due ? `due ${due}${!closed && task.dueAt! < today ? ' (OVERDUE)' : ''}` : 'no due date',
        scores[i]! > 0 ? clip(task.description, 300) : '',
      ];
      return {
        type: 'task',
        id: task.id,
        title: task.title,
        href: `/projects/${task.projectId}`,
        excerpt: [task.project.name, task.assignee?.name, due && `due ${due}`].filter(Boolean).join(' · '),
        context: facts.filter(Boolean).join('; '),
        matched: scores[i]! > 0,
      };
    });
  }

  private async projects(workspaceId: string, terms: string[]): Promise<WorkspaceSource[]> {
    const projects = await this.prisma.project.findMany({
      where: { workspaceId, deletedAt: null, isArchived: false },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      select: { id: true, name: true, description: true },
    });
    const scores = scoreTexts(projects.map((p) => `${p.name} ${p.description ?? ''}`), terms);
    return projects.map((project, i) => ({
      type: 'project',
      id: project.id,
      title: project.name,
      href: `/projects/${project.id}`,
      excerpt: clip(project.description, 240),
      context: clip(project.description, 300),
      matched: scores[i]! > 0,
    }));
  }

  /** Only the asker's own chats: they are private. */
  private async chats(workspaceId: string, userId: string, terms: string[]): Promise<WorkspaceSource[]> {
    if (!terms.length) return [];
    const chats = await this.prisma.chat.findMany({
      where: {
        workspaceId,
        ownerId: userId,
        deletedAt: null,
        OR: terms.map((term) => ({ title: { contains: term, mode: 'insensitive' as const } })),
      },
      orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
      take: 5,
      select: { id: true, title: true },
    });
    const scores = scoreTexts(chats.map((c) => c.title), terms);
    return chats
      .filter((_, i) => scores[i]! > 0)
      .map((chat) => ({
        type: 'chat',
        id: chat.id,
        title: chat.title,
        href: `/chat/${chat.id}`,
        excerpt: '',
        context: '',
        matched: true,
      }));
  }
}

function documentSource(
  doc: { id: string; title: string },
  excerpt: string,
  context: string,
  matched: boolean,
): WorkspaceSource {
  return {
    type: 'document',
    id: doc.id,
    title: doc.title,
    href: `/documents/${doc.id}`,
    excerpt,
    context,
    matched,
  };
}

function clip(value: string | null | undefined, max: number): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}
