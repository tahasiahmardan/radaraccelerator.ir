import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  courseStatus,
  featuredImageUrl,
  scoreQuiz,
  type LearningSummary,
  type Quiz,
  type QuizAttemptView,
  type QuizForLearner,
  type StaffLearningCourse,
  LIBRARY_DOC_MAX_MB,
  LIBRARY_KINDS,
  VIDEO_MAX_MB,
  type AdminCourseRow,
  type AdminCourseView,
  type CompanyCourseView,
  type CompanyLearningView,
  type CompanyLessonView,
  type CompanyResourcesView,
  type CourseCard,
  type CourseStatus,
  type FileMeta,
  type LearningState,
  type LibraryPick,
  type LibraryResourceView,
  type LessonResourceItem,
  type ResourceUsage,
} from '@radar/contracts';
import { Prisma } from '@radar/db';
import type { z } from 'zod';
import type { courseInfoSchema, courseLessonsSchema, libraryResourceSchema } from '@radar/contracts';
import { PrismaService } from '../../core/prisma.service.js';
import { validateFeaturedImage } from '../files/featured-images.module.js';
import { FilesService, LIBRARY_OWNER } from '../files/files.service.js';
import { UserDirectoryService } from '../identity/user-directory.service.js';

/** Who is learning: one company enrollment in one program, at a lifecycle position (P-45). */
export interface Learner {
  /** Whose progress: the enrollment for program courses, the company for courses it bought (P-57). */
  enrollmentId: string;
  programId: string;
  programTitle: string | null;
  state: LearningState;
  /** Courses the learner may open besides the program's (bought outside the program). */
  courseIds?: string[];
}

type Info = z.output<typeof courseInfoSchema>;
type Lessons = z.output<typeof courseLessonsSchema>['lessons'];
type ResourceMeta = z.output<typeof libraryResourceSchema>;

const LIBRARY_PURPOSE = 'library';
const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, 'fa');
const stale = () => new ConflictException({ message: 'این دوره در این فاصله تغییر کرده است. صفحه را دوباره باز کنید.', code: 'stale' });

/**
 * Public service of the learning module (6.2a, P-45): the shared educational library (Files spec §6–7), courses with
 * lessons (Admin spec §4.4) and each company's progress (Company spec §13.3 B/C). Who the learner is and at which
 * lifecycle position is decided by the companies module, which owns enrollments.
 */
@Injectable()
export class LearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly users: UserDirectoryService,
  ) {}

  // ─── Library ───────────────────────────────────────────────────────────────

  private async fileMetas(ids: string[]): Promise<Map<string, FileMeta>> {
    return this.files.owned(LIBRARY_OWNER, ids);
  }

  async library(): Promise<{ resources: LibraryResourceView[]; categories: string[] }> {
    const rows = await this.prisma.client.libraryResource.findMany({ where: { archivedAt: null }, orderBy: [{ category: 'asc' }, { createdAt: 'desc' }] });
    const [metas, usage] = await Promise.all([this.fileMetas(rows.map((r) => r.fileId)), this.usage(rows.map((r) => r.id))]);
    const resources = rows.flatMap((r) => {
      const file = metas.get(r.fileId);
      return file ? [{ id: r.id, title: r.title, description: r.description, category: r.category, available: r.available, file, usage: usage.get(r.id) ?? [], createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() }] : [];
    });
    return { resources, categories: [...new Set(rows.map((r) => r.category))].sort((a, b) => a.localeCompare(b, 'fa')) };
  }

  /** Where each resource is used: lessons (not removed) that attach it or play it as their video. */
  private async usage(ids: string[]): Promise<Map<string, ResourceUsage[]>> {
    const out = new Map<string, ResourceUsage[]>();
    if (!ids.length) return out;
    const lessons = await this.prisma.client.lesson.findMany({
      where: { archivedAt: null, OR: [{ videoResourceId: { in: ids } }, { resources: { some: { resourceId: { in: ids } } } }] },
      select: { id: true, title: true, videoResourceId: true, course: { select: { id: true, title: true } }, resources: { where: { resourceId: { in: ids } }, select: { resourceId: true } } },
      orderBy: [{ courseId: 'asc' }, { position: 'asc' }],
    });
    for (const l of lessons) {
      const used = new Set([...(l.videoResourceId ? [l.videoResourceId] : []), ...l.resources.map((x) => x.resourceId)]);
      for (const id of used) {
        if (!ids.includes(id)) continue;
        const list = out.get(id) ?? [];
        list.push({ courseId: l.course.id, courseTitle: l.course.title, lessonId: l.id, lessonTitle: l.title });
        out.set(id, list);
      }
    }
    return out;
  }

  /** Large bodies can only be videos; everything else follows the usual document ceiling. */
  private async storeLibraryFile(actorId: string, name: string, body: Buffer, only?: 'video' | 'document'): Promise<FileMeta> {
    const big = body.length > LIBRARY_DOC_MAX_MB * 1024 * 1024;
    const kinds = only === 'video' || big ? (['video'] as const) : only === 'document' ? LIBRARY_KINDS.filter((k) => k !== 'video') : LIBRARY_KINDS;
    const maxMb = kinds.includes('video') ? VIDEO_MAX_MB : LIBRARY_DOC_MAX_MB;
    if (big && only === 'document') throw new BadRequestException({ message: `حجم فایل بیشتر از ${LIBRARY_DOC_MAX_MB.toLocaleString('fa-IR')} مگابایت است.`, code: 'too_large' });
    return this.files.store({ owner: LIBRARY_OWNER, purpose: LIBRARY_PURPOSE, name, body, kinds, maxMb, actorId });
  }

  async upload(actorId: string, input: { name: string; body: Buffer; title: string; category: string }): Promise<string> {
    const file = await this.storeLibraryFile(actorId, input.name, input.body);
    const title = input.title.trim().slice(0, 120) || file.name.replace(/\.[^.]+$/, '').slice(0, 120) || file.name;
    const category = input.category.trim().slice(0, 60) || 'عمومی';
    const row = await this.prisma.client.libraryResource.create({ data: { fileId: file.id, title, category, createdById: actorId } });
    return row.id;
  }

  private async resource(id: string) {
    const r = await this.prisma.client.libraryResource.findFirst({ where: { id, archivedAt: null } });
    if (!r) throw new NotFoundException('این منبع پیدا نشد.');
    return r;
  }

  async updateResource(id: string, input: ResourceMeta) {
    const before = await this.resource(id);
    await this.prisma.client.libraryResource.update({ where: { id }, data: { title: input.title, description: input.description, category: input.category, available: input.available } });
    return { before: { title: before.title, description: before.description, category: before.category, available: before.available }, after: input };
  }

  /** New file, same resource: every lesson that references it now serves the new file. The old file stays stored. */
  async replaceFile(actorId: string, id: string, input: { name: string; body: Buffer }) {
    const r = await this.resource(id);
    const old = await this.files.meta(LIBRARY_OWNER, r.fileId);
    const file = await this.storeLibraryFile(actorId, input.name, input.body, old?.kind === 'video' ? 'video' : 'document');
    await this.prisma.client.libraryResource.update({ where: { id }, data: { fileId: file.id } });
    return { before: old, after: file };
  }

  /** Withdraws a resource. Lessons that reference it keep the reference and show it as unavailable (Files spec §7). */
  async archiveResource(id: string) {
    const r = await this.resource(id);
    const usage = (await this.usage([id])).get(id) ?? [];
    await this.prisma.client.libraryResource.update({ where: { id }, data: { archivedAt: new Date(), available: false } });
    return { title: r.title, usedBy: usage.length };
  }

  async openLibraryFile(id: string, range?: string) {
    const r = await this.prisma.client.libraryResource.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('این منبع پیدا نشد.');
    return this.files.openRange(LIBRARY_OWNER, r.fileId, range);
  }

  private async picks(): Promise<LibraryPick[]> {
    const rows = await this.prisma.client.libraryResource.findMany({ where: { archivedAt: null }, orderBy: [{ category: 'asc' }, { title: 'asc' }] });
    const metas = await this.fileMetas(rows.map((r) => r.fileId));
    return rows.flatMap((r) => {
      const f = metas.get(r.fileId);
      return f ? [{ id: r.id, title: r.title, category: r.category, kind: f.kind, size: f.size, available: r.available }] : [];
    });
  }

  // ─── Courses (admin) ───────────────────────────────────────────────────────

  async courses(programTitles: (ids: string[]) => Promise<Map<string, string>>): Promise<AdminCourseRow[]> {
    const rows = await this.prisma.client.course.findMany({
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      include: { programs: true, _count: { select: { lessons: { where: { archivedAt: null } } } } },
    });
    const titles = await programTitles([...new Set(rows.flatMap((r) => r.programs.map((p) => p.programId)))]);
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      lessons: r._count.lessons,
      programs: r.programs.map((p) => ({ id: p.programId, title: titles.get(p.programId) ?? '—' })).sort(byTitle),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async course(id: string, programs: { id: string; title: string }[]): Promise<Omit<AdminCourseView, 'editable'>> {
    const c = await this.prisma.client.course.findUnique({
      where: { id },
      include: {
        programs: true,
        lessons: { where: { archivedAt: null }, orderBy: { position: 'asc' }, include: { resources: { orderBy: { position: 'asc' } }, _count: { select: { completions: true, attempts: true } } } },
      },
    });
    if (!c) throw new NotFoundException('این دوره پیدا نشد.');
    const lessonIds = c.lessons.map((l) => l.id);
    const progress = lessonIds.length ? await this.prisma.client.lessonCompletion.groupBy({ by: ['enrollmentId'], where: { lessonId: { in: lessonIds } }, _count: { _all: true } }) : [];
    const assigned = new Set(c.programs.map((p) => p.programId));
    return {
      id: c.id,
      title: c.title,
      ...(c.coverFileId ? { coverFileId: c.coverFileId } : {}),
      summary: c.summary,
      objectives: (c.objectives as string[]) ?? [],
      status: c.status,
      programIds: [...assigned],
      version: c.version,
      lessons: c.lessons.map((l) => ({ id: l.id, title: l.title, body: l.body, minutes: l.minutes, videoResourceId: l.videoResourceId, resourceIds: l.resources.map((x) => x.resourceId), quiz: (l.quiz as Quiz | null) ?? null, completions: l._count.completions, attempts: l._count.attempts })),
      programs,
      library: await this.picks(),
      learners: { started: progress.length, completed: progress.filter((p) => p._count._all >= lessonIds.length).length },
      updatedAt: c.updatedAt.toISOString(),
    };
  }

  async createCourse(input: Info): Promise<string> {
    await validateFeaturedImage(this.prisma, input.coverFileId);
    const c = await this.prisma.client.course.create({
      data: { title: input.title, summary: input.summary, ...(input.coverFileId !== undefined ? { coverFileId: input.coverFileId } : {}), objectives: input.objectives, status: input.status, programs: { create: input.programIds.map((programId) => ({ programId })) } },
    });
    return c.id;
  }

  async updateCourse(id: string, input: Info) {
    const before = await this.prisma.client.course.findUnique({ where: { id }, include: { programs: true } });
    if (!before) throw new NotFoundException('این دوره پیدا نشد.');
    if (input.version !== before.version) throw stale();
    await validateFeaturedImage(this.prisma, input.coverFileId);
    await this.prisma.client.$transaction(async (tx) => {
      const n = await tx.course.updateMany({ where: { id, version: before.version }, data: { title: input.title, summary: input.summary, ...(input.coverFileId !== undefined ? { coverFileId: input.coverFileId } : {}), objectives: input.objectives, status: input.status, version: { increment: 1 } } });
      if (!n.count) throw stale();
      await tx.courseProgram.deleteMany({ where: { courseId: id, programId: { notIn: input.programIds } } });
      await tx.courseProgram.createMany({ data: input.programIds.map((programId) => ({ courseId: id, programId })), skipDuplicates: true });
    });
    return {
      before: { title: before.title, summary: before.summary, ...(input.coverFileId !== undefined ? { coverFileId: before.coverFileId } : {}), objectives: before.objectives, status: before.status, programIds: before.programs.map((p) => p.programId) },
      after: { title: input.title, summary: input.summary, ...(input.coverFileId !== undefined ? { coverFileId: input.coverFileId } : {}), objectives: input.objectives, status: input.status, programIds: input.programIds },
    };
  }

  /**
   * Replaces the lesson list. Lessons keep their ids; a removed lesson that some company completed is archived (kept as
   * history), otherwise deleted. Resources must be live library items; a lesson may keep a withdrawn one it already had.
   */
  async saveLessons(id: string, lessons: Lessons, version: number) {
    const c = await this.prisma.client.course.findUnique({ where: { id }, include: { lessons: { where: { archivedAt: null }, include: { resources: true, _count: { select: { completions: true, attempts: true } } } } } });
    if (!c) throw new NotFoundException('این دوره پیدا نشد.');
    if (c.version !== version) throw stale();
    const current = new Map(c.lessons.map((l) => [l.id, l]));
    for (const [i, l] of lessons.entries()) if (l.id && !current.has(l.id)) throw new BadRequestException({ message: 'یکی از درس‌ها پیدا نشد. صفحه را دوباره باز کنید.', fields: { [`lessons.${i}.id`]: 'پیدا نشد.' } });

    const wanted = [...new Set(lessons.flatMap((l) => [...l.resourceIds, ...(l.videoResourceId ? [l.videoResourceId] : [])]))];
    const rows = wanted.length ? await this.prisma.client.libraryResource.findMany({ where: { id: { in: wanted } } }) : [];
    const metas = await this.fileMetas(rows.map((r) => r.fileId));
    const res = new Map(rows.map((r) => [r.id, { live: !r.archivedAt && r.available, kind: metas.get(r.fileId)?.kind ?? null }]));
    const fields: Record<string, string> = {};
    lessons.forEach((l, i) => {
      const had = l.id ? current.get(l.id) : undefined;
      const hadIds = new Set([...(had?.resources.map((x) => x.resourceId) ?? []), ...(had?.videoResourceId ? [had.videoResourceId] : [])]);
      const ok = (rid: string) => {
        const r = res.get(rid);
        return !!r && (r.live || hadIds.has(rid));
      };
      if (l.videoResourceId && (!ok(l.videoResourceId) || res.get(l.videoResourceId)?.kind !== 'video')) fields[`lessons.${i}.videoResourceId`] = 'ویدئوی انتخاب‌شده در کتابخانه در دسترس نیست.';
      l.resourceIds.forEach((rid) => {
        if (!ok(rid)) fields[`lessons.${i}.resourceIds`] = 'یکی از منابع انتخاب‌شده در کتابخانه در دسترس نیست.';
        else if (res.get(rid)?.kind === 'video') fields[`lessons.${i}.resourceIds`] = 'ویدئو را در بخش «ویدئوی درس» انتخاب کنید، نه در منابع.';
      });
    });
    if (Object.keys(fields).length) throw new BadRequestException({ message: 'برخی درس‌ها منبع نامعتبر دارند.', fields });

    const kept = new Set(lessons.flatMap((l) => (l.id ? [l.id] : [])));
    const removed = c.lessons.filter((l) => !kept.has(l.id));
    await this.prisma.client.$transaction(async (tx) => {
      const n = await tx.course.updateMany({ where: { id, version }, data: { version: { increment: 1 } } });
      if (!n.count) throw stale();
      const now = new Date();
      for (const l of removed) {
        if (l._count.completions || l._count.attempts) await tx.lesson.update({ where: { id: l.id }, data: { archivedAt: now, position: 10_000 + l.position } });
        else await tx.lesson.delete({ where: { id: l.id } });
      }
      for (const [position, l] of lessons.entries()) {
        const data = { position, title: l.title, body: l.body, minutes: l.minutes, videoResourceId: l.videoResourceId, quiz: l.quiz ?? Prisma.DbNull };
        const lessonId = l.id ? (await tx.lesson.update({ where: { id: l.id }, data })).id : (await tx.lesson.create({ data: { ...data, courseId: id } })).id;
        await tx.lessonResource.deleteMany({ where: { lessonId } });
        if (l.resourceIds.length) await tx.lessonResource.createMany({ data: l.resourceIds.map((resourceId, i) => ({ lessonId, resourceId, position: i })) });
      }
    });
    return {
      before: c.lessons.map((l) => ({ id: l.id, title: l.title })),
      after: lessons.map((l) => ({ id: l.id, title: l.title })),
      archived: removed.filter((l) => l._count.completions || l._count.attempts).map((l) => l.id),
    };
  }

  /** Every course that is not archived, plus the given ones, for modules that refer to courses (finance pricing). */
  async courseRefs(include: readonly string[] = []): Promise<{ id: string; title: string; status: CourseStatus }[]> {
    return this.prisma.client.course.findMany({
      where: { OR: [{ status: { not: 'archived' } }, ...(include.length ? [{ id: { in: [...include] } }] : [])] },
      select: { id: true, title: true, status: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Published courses of a program (included in it, so its participants never pay for them; P-57). */
  async programCourseIds(programId: string): Promise<string[]> {
    const rows = await this.prisma.client.courseProgram.findMany({ where: { programId, course: { status: 'published' } }, select: { courseId: true } });
    return rows.map((r) => r.courseId);
  }

  /** Shop cards: title, summary, lesson count and minutes of the given courses. */
  async courseCards(ids: readonly string[]): Promise<{ id: string; title: string; summary: string; status: CourseStatus; lessons: number; minutes: number; coverImageUrl?: string }[]> {
    if (!ids.length) return [];
    const rows = await this.prisma.client.course.findMany({ where: { id: { in: [...ids] } }, include: { lessons: { where: { archivedAt: null }, select: { minutes: true } } }, orderBy: { createdAt: 'asc' } });
    return rows.map((c) => ({ id: c.id, title: c.title, summary: c.summary, ...(c.status === 'published' && c.coverFileId ? { coverImageUrl: featuredImageUrl(c.coverFileId) } : {}), status: c.status, lessons: c.lessons.length, minutes: c.lessons.reduce((s, l) => s + (l.minutes ?? 0), 0) }));
  }

  async courseStatusOf(id: string): Promise<{ title: string; status: CourseStatus } | null> {
    return this.prisma.client.course.findUnique({ where: { id }, select: { title: true, status: true } });
  }

  // ─── Company ───────────────────────────────────────────────────────────────

  /**
   * Courses a learner sees: published courses assigned to the program. A graduated company also keeps courses it
   * learned from, even if they were archived or unassigned later (read-only history, Company spec §13.3 Level 3).
   */
  private async visibleCourses(l: Learner) {
    const learned = l.state === 'archived' ? await this.prisma.client.lessonCompletion.findMany({ where: { enrollmentId: l.enrollmentId }, select: { lesson: { select: { courseId: true } } } }) : [];
    const learnedIds = [...new Set(learned.map((x) => x.lesson.courseId))];
    return this.prisma.client.course.findMany({
      where: { OR: [{ status: 'published', programs: { some: { programId: l.programId } } }, ...(learnedIds.length ? [{ id: { in: learnedIds } }] : []), ...(l.courseIds?.length ? [{ id: { in: l.courseIds } }] : [])] },
      orderBy: [{ createdAt: 'asc' }],
      include: { lessons: { where: { archivedAt: null }, orderBy: { position: 'asc' }, include: { _count: { select: { resources: true } } } } },
    });
  }

  private async doneMap(enrollmentId: string, lessonIds: string[]) {
    if (!lessonIds.length) return new Map<string, { at: Date; userId: string }>();
    const rows = await this.prisma.client.lessonCompletion.findMany({ where: { enrollmentId, lessonId: { in: lessonIds } } });
    return new Map(rows.map((r) => [r.lessonId, { at: r.completedAt, userId: r.userId }]));
  }

  private card(c: Awaited<ReturnType<LearningService['visibleCourses']>>[number], done: Map<string, unknown>, preview: boolean): CourseCard {
    const doneCount = c.lessons.filter((l) => done.has(l.id)).length;
    const next = c.lessons.find((l) => !done.has(l.id)) ?? c.lessons[0];
    return {
      id: c.id,
      title: c.title,
      ...(c.status === 'published' && c.coverFileId ? { coverImageUrl: featuredImageUrl(c.coverFileId) } : {}),
      summary: c.summary,
      lessons: c.lessons.length,
      done: doneCount,
      minutes: c.lessons.reduce((s, l) => s + (l.minutes ?? 0), 0),
      hasVideo: c.lessons.some((l) => l.videoResourceId),
      status: courseStatus(c.lessons.length, doneCount),
      nextLessonId: preview ? null : (next?.id ?? null),
    };
  }

  async learning(l: Learner): Promise<CompanyLearningView> {
    const courses = await this.visibleCourses(l);
    const done = l.state === 'preview' ? new Map() : await this.doneMap(l.enrollmentId, courses.flatMap((c) => c.lessons.map((x) => x.id)));
    const cards = courses.map((c) => this.card(c, done, l.state === 'preview'));
    const resources = l.state === 'preview' ? 0 : (await this.companyResources(l)).resources.length;
    return {
      state: l.state,
      programTitle: l.programTitle,
      courses: cards,
      totals: { courses: cards.length, completed: cards.filter((c) => c.status === 'completed').length, lessons: cards.reduce((s, c) => s + c.lessons, 0), done: cards.reduce((s, c) => s + c.done, 0) },
      resources,
      purchased: [],
    };
  }

  private async visibleCourse(l: Learner, courseId: string) {
    if (l.state === 'preview') throw new ForbiddenException('دوره‌ها بعد از پذیرش در برنامه باز می‌شوند.');
    const c = (await this.visibleCourses(l)).find((x) => x.id === courseId);
    if (!c) throw new NotFoundException('این دوره پیدا نشد.');
    return c;
  }

  private async names(ids: string[]) {
    return this.users.basics(ids);
  }

  async companyCourse(l: Learner, courseId: string): Promise<CompanyCourseView> {
    const c = await this.visibleCourse(l, courseId);
    const done = await this.doneMap(l.enrollmentId, c.lessons.map((x) => x.id));
    const names = await this.names([...done.values()].map((d) => d.userId));
    const card = this.card(c, done, false);
    return {
      state: l.state,
      programTitle: l.programTitle,
      course: { id: c.id, title: c.title, ...(c.status === 'published' && c.coverFileId ? { coverImageUrl: featuredImageUrl(c.coverFileId) } : {}), summary: c.summary, objectives: (c.objectives as string[]) ?? [] },
      lessons: c.lessons.map((x) => {
        const d = done.get(x.id);
        return { id: x.id, title: x.title, minutes: x.minutes, hasVideo: !!x.videoResourceId, resources: x._count.resources, hasQuiz: !!x.quiz, done: d ? { at: d.at.toISOString(), by: names.get(d.userId)?.fullName ?? '—' } : null };
      }),
      done: card.done,
      status: card.status,
      nextLessonId: card.nextLessonId,
    };
  }

  async companyLesson(l: Learner, courseId: string, lessonId: string): Promise<CompanyLessonView> {
    const c = await this.visibleCourse(l, courseId);
    const i = c.lessons.findIndex((x) => x.id === lessonId);
    if (i < 0) throw new NotFoundException('این درس پیدا نشد.');
    const lesson = await this.prisma.client.lesson.findUniqueOrThrow({ where: { id: lessonId }, include: { resources: { orderBy: { position: 'asc' }, include: { resource: true } } } });
    const video = lesson.videoResourceId ? await this.prisma.client.libraryResource.findUnique({ where: { id: lesson.videoResourceId } }) : null;
    const liveVideo = video && !video.archivedAt && video.available ? video : null;
    const metas = await this.fileMetas([...lesson.resources.map((x) => x.resource.fileId), ...(liveVideo ? [liveVideo.fileId] : [])]);
    const done = (await this.doneMap(l.enrollmentId, [lessonId])).get(lessonId);
    const by = done ? (await this.names([done.userId])).get(done.userId)?.fullName ?? '—' : null;
    const resources: LessonResourceItem[] = lesson.resources.map(({ resource: r }) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      file: !r.archivedAt && r.available ? (metas.get(r.fileId) ?? null) : null,
    }));
    const videoMeta = liveVideo ? metas.get(liveVideo.fileId) : undefined;
    const ref = (x: (typeof c.lessons)[number] | undefined) => (x ? { id: x.id, title: x.title } : null);
    const quiz = (lesson.quiz as Quiz | null) ?? null;
    return {
      state: l.state,
      course: { id: c.id, title: c.title },
      lesson: { id: lesson.id, title: lesson.title, body: lesson.body, minutes: lesson.minutes, position: i + 1, total: c.lessons.length },
      video: liveVideo && videoMeta ? { resourceId: liveVideo.id, title: liveVideo.title, size: videoMeta.size } : null,
      videoUnavailable: !!lesson.videoResourceId && !(liveVideo && videoMeta),
      resources,
      done: done && by ? { at: done.at.toISOString(), by } : null,
      canComplete: l.state === 'active' && !done && !quiz,
      quiz: quiz ? await this.quizFor(l, lessonId, quiz) : null,
      canAttempt: l.state === 'active' && !done && !!quiz,
      prev: ref(c.lessons[i - 1]),
      next: ref(c.lessons[i + 1]),
    };
  }

  /** Marks a lesson done for the company. Idempotent; only participants (P-45). Returns whether it was new and if the course is now complete. */
  async complete(l: Learner, userId: string, courseId: string, lessonId: string): Promise<{ created: boolean; courseCompleted: boolean; courseTitle: string; lessonTitle: string }> {
    if (l.state !== 'active') throw new ForbiddenException('ثبت پیشرفت فقط در دوره‌ی مشارکت فعال ممکن است.');
    const c = await this.visibleCourse(l, courseId);
    const lesson = c.lessons.find((x) => x.id === lessonId);
    if (!lesson) throw new NotFoundException('این درس پیدا نشد.');
    if (lesson.quiz) throw new BadRequestException({ message: 'این درس با قبولی در آزمون پایانش تمام می‌شود.', code: 'quiz' });
    const r = await this.prisma.client.lessonCompletion.createMany({ data: [{ enrollmentId: l.enrollmentId, lessonId, userId }], skipDuplicates: true });
    const done = await this.doneMap(l.enrollmentId, c.lessons.map((x) => x.id));
    return { created: r.count > 0, courseCompleted: r.count > 0 && c.lessons.every((x) => done.has(x.id)), courseTitle: c.title, lessonTitle: lesson.title };
  }

  private async quizFor(l: Learner, lessonId: string, quiz: Quiz): Promise<QuizForLearner> {
    const [attempts, last] = await Promise.all([
      this.prisma.client.quizAttempt.count({ where: { enrollmentId: l.enrollmentId, lessonId } }),
      this.prisma.client.quizAttempt.findFirst({ where: { enrollmentId: l.enrollmentId, lessonId }, orderBy: { createdAt: 'desc' } }),
    ]);
    let lastView: QuizAttemptView | null = null;
    if (last) {
      const by = (await this.names([last.userId])).get(last.userId)?.fullName ?? '—';
      lastView = { score: last.score, passed: last.passed, at: last.createdAt.toISOString(), by, correct: last.correct as Record<string, boolean>, answers: last.answers as Record<string, string[]> };
    }
    return {
      passPercent: quiz.passPercent,
      // Which options are right is never sent to learners.
      questions: quiz.questions.map((q) => ({ id: q.id, text: q.text, multiple: q.multiple, options: q.options.map((o) => ({ id: o.id, text: o.text })) })),
      attempts,
      last: lastView,
    };
  }

  /**
   * One quiz attempt (P-46): frozen with the quiz as it is now. Passing marks the lesson done for the company.
   * A lesson already done takes no more attempts.
   */
  async attempt(l: Learner, userId: string, courseId: string, lessonId: string, answers: Record<string, string[]>) {
    if (l.state !== 'active') throw new ForbiddenException('آزمون فقط در دوره‌ی مشارکت فعال ممکن است.');
    const c = await this.visibleCourse(l, courseId);
    const lesson = c.lessons.find((x) => x.id === lessonId);
    if (!lesson) throw new NotFoundException('این درس پیدا نشد.');
    const quiz = (lesson.quiz as Quiz | null) ?? null;
    if (!quiz) throw new BadRequestException({ message: 'این درس آزمون ندارد.', code: 'no_quiz' });
    const missing = quiz.questions.filter((q) => !(answers[q.id] ?? []).length);
    if (missing.length) {
      throw new BadRequestException({ message: 'به همه‌ی پرسش‌ها پاسخ دهید.', code: 'incomplete', fields: Object.fromEntries(missing.map((q) => [q.id, 'پاسخی انتخاب نشده است.'])) });
    }
    for (const q of quiz.questions) if (!q.multiple && (answers[q.id] ?? []).length > 1) throw new BadRequestException({ message: 'برای پرسش تک‌پاسخی فقط یک گزینه انتخاب کنید.', fields: { [q.id]: 'فقط یک گزینه.' } });
    const clean = Object.fromEntries(quiz.questions.map((q) => [q.id, [...new Set((answers[q.id] ?? []).filter((id) => q.options.some((o) => o.id === id)))]]));
    const { score, correct } = scoreQuiz(quiz, clean);
    const passed = score >= quiz.passPercent;
    const result = await this.prisma.client.$transaction(async (tx) => {
      const done = await tx.lessonCompletion.findUnique({ where: { enrollmentId_lessonId: { enrollmentId: l.enrollmentId, lessonId } } });
      if (done) throw new ConflictException({ message: 'این درس قبلاً تمام شده است.', code: 'done' });
      await tx.quizAttempt.create({ data: { enrollmentId: l.enrollmentId, lessonId, userId, quiz, answers: clean, correct, score, passed } });
      if (passed) await tx.lessonCompletion.create({ data: { enrollmentId: l.enrollmentId, lessonId, userId } });
      return passed;
    });
    const doneMap = result ? await this.doneMap(l.enrollmentId, c.lessons.map((x) => x.id)) : new Map();
    return { score, passed, courseCompleted: result && c.lessons.every((x) => doneMap.has(x.id)), courseTitle: c.title, lessonTitle: lesson.title };
  }

  /** Progress of one learner over its visible courses, with the next lesson in course order. */
  async summary(l: Learner): Promise<LearningSummary> {
    const courses = await this.visibleCourses(l);
    const done = await this.doneMap(l.enrollmentId, courses.flatMap((c) => c.lessons.map((x) => x.id)));
    let next: LearningSummary['next'] = null;
    if (l.state === 'active') {
      for (const c of courses) {
        const x = c.lessons.find((y) => !done.has(y.id));
        if (x) {
          next = { courseId: c.id, courseTitle: c.title, lessonId: x.id, lessonTitle: x.title };
          break;
        }
      }
    }
    const cards = courses.map((c) => this.card(c, done, false));
    return { courses: cards.length, completed: cards.filter((c) => c.status === 'completed').length, lessons: cards.reduce((s, c) => s + c.lessons, 0), done: cards.reduce((s, c) => s + c.done, 0), next };
  }

  /** Lessons done of all lessons in each enrollment's program courses (coach monitoring list). */
  async progressOf(rows: { enrollmentId: string; programId: string }[]): Promise<Map<string, { done: number; lessons: number }>> {
    const out = new Map<string, { done: number; lessons: number }>();
    if (!rows.length) return out;
    const programIds = [...new Set(rows.map((r) => r.programId))];
    const links = await this.prisma.client.courseProgram.findMany({
      where: { programId: { in: programIds }, course: { status: 'published' } },
      select: { programId: true, course: { select: { lessons: { where: { archivedAt: null }, select: { id: true } } } } },
    });
    const byProgram = new Map<string, string[]>();
    for (const x of links) byProgram.set(x.programId, [...(byProgram.get(x.programId) ?? []), ...x.course.lessons.map((y) => y.id)]);
    const all = [...new Set([...byProgram.values()].flat())];
    const done = all.length ? await this.prisma.client.lessonCompletion.findMany({ where: { enrollmentId: { in: rows.map((r) => r.enrollmentId) }, lessonId: { in: all } }, select: { enrollmentId: true, lessonId: true } }) : [];
    for (const r of rows) {
      const lessons = new Set(byProgram.get(r.programId) ?? []);
      out.set(r.enrollmentId, { lessons: lessons.size, done: done.filter((d) => d.enrollmentId === r.enrollmentId && lessons.has(d.lessonId)).length });
    }
    return out;
  }

  /** The program's coaches see each course and lesson with who finished it and quiz results (P-46). */
  async staffCourses(l: Learner): Promise<StaffLearningCourse[]> {
    const courses = await this.visibleCourses(l);
    const ids = courses.flatMap((c) => c.lessons.map((x) => x.id));
    const done = await this.doneMap(l.enrollmentId, ids);
    const attempts = ids.length ? await this.prisma.client.quizAttempt.findMany({ where: { enrollmentId: l.enrollmentId, lessonId: { in: ids } }, select: { lessonId: true, score: true, passed: true } }) : [];
    const names = await this.names([...done.values()].map((d) => d.userId));
    return courses.map((c) => ({
      ...this.card(c, done, false),
      lessonsList: c.lessons.map((x) => {
        const d = done.get(x.id);
        const mine = attempts.filter((a) => a.lessonId === x.id);
        const quiz = (x.quiz as Quiz | null) ?? null;
        return {
          id: x.id,
          title: x.title,
          done: d ? { at: d.at.toISOString(), by: names.get(d.userId)?.fullName ?? '—' } : null,
          quiz: quiz ? { attempts: mine.length, best: mine.length ? Math.max(...mine.map((a) => a.score)) : null, passed: mine.some((a) => a.passed), passPercent: quiz.passPercent } : null,
        };
      }),
    }));
  }

  async companyResources(l: Learner): Promise<CompanyResourcesView> {
    if (l.state === 'preview') throw new ForbiddenException('منابع آموزشی بعد از پذیرش در برنامه باز می‌شوند.');
    const courses = await this.visibleCourses(l);
    const lessonIds = courses.flatMap((c) => c.lessons.map((x) => x.id));
    const links = lessonIds.length ? await this.prisma.client.lessonResource.findMany({ where: { lessonId: { in: lessonIds } }, include: { resource: true, lesson: { select: { courseId: true } } } }) : [];
    const live = links.filter((x) => !x.resource.archivedAt && x.resource.available);
    const metas = await this.fileMetas(live.map((x) => x.resource.fileId));
    const byId = new Map<string, CompanyResourcesView['resources'][number]>();
    const title = new Map(courses.map((c) => [c.id, c.title]));
    for (const x of live) {
      const file = metas.get(x.resource.fileId);
      if (!file) continue;
      const item = byId.get(x.resourceId) ?? { id: x.resourceId, title: x.resource.title, description: x.resource.description, category: x.resource.category, file, courses: [] };
      if (!item.courses.some((c) => c.id === x.lesson.courseId)) item.courses.push({ id: x.lesson.courseId, title: title.get(x.lesson.courseId) ?? '—' });
      byId.set(x.resourceId, item);
    }
    const resources = [...byId.values()].sort(byTitle);
    return { state: l.state, resources, categories: [...new Set(resources.map((r) => r.category))].sort((a, b) => a.localeCompare(b, 'fa')) };
  }

  /** A library file the learner may open: live, and attached to (or the video of) a lesson of a course they see. */
  async openForLearner(l: Learner, resourceId: string, range?: string) {
    if (l.state === 'preview') throw new ForbiddenException('منابع آموزشی بعد از پذیرش در برنامه باز می‌شوند.');
    const courses = await this.visibleCourses(l);
    const lessons = courses.flatMap((c) => c.lessons);
    const attached = lessons.some((x) => x.videoResourceId === resourceId) || (lessons.length ? (await this.prisma.client.lessonResource.count({ where: { resourceId, lessonId: { in: lessons.map((x) => x.id) } } })) > 0 : false);
    const r = attached ? await this.prisma.client.libraryResource.findUnique({ where: { id: resourceId } }) : null;
    if (!r || r.archivedAt || !r.available) throw new NotFoundException('این منبع در دسترس نیست.');
    return this.files.openRange(LIBRARY_OWNER, r.fileId, range);
  }
}
