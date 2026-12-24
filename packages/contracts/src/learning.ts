import { z } from 'zod';
import { DOCUMENT_FILE_KINDS, MAX_UPLOAD_MB, type FileKind, type FileMeta } from './files.js';

// ── Learning center (Company spec §13.3 B/C, Admin spec §4.3 C and §4.4, Files spec §6–7; 6.2a, P-45) ──

export const LEARNING_LIMITS = {
  titleMax: 120,
  summaryMax: 600,
  objectivesMax: 10,
  objectiveMax: 200,
  programsMax: 50,
  lessonsMax: 60,
  bodyMax: 20000,
  resourcesPerLesson: 10,
  minutesMax: 600,
  categoryMax: 60,
  descriptionMax: 600,
} as const;

/** The library stores office documents and images up to the usual ceiling, and videos up to VIDEO_MAX_MB. */
export const LIBRARY_KINDS: readonly FileKind[] = [...DOCUMENT_FILE_KINDS, 'video'];
export const LIBRARY_DOC_MAX_MB = MAX_UPLOAD_MB;
export const VIDEO_MAX_MB = 200;

export const COURSE_STATUSES = ['draft', 'published', 'archived'] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];
export const COURSE_STATUS_LABELS: Record<CourseStatus, string> = { draft: 'پیش‌نویس', published: 'منتشرشده', archived: 'بایگانی' };

const text = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} را وارد کنید.`)
    .max(max, `${label} حداکثر ${max.toLocaleString('fa-IR')} نویسه است.`);
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} حداکثر ${max.toLocaleString('fa-IR')} نویسه است.`)
    .transform((v) => (v ? v : null))
    .nullable();
const uuid = z.string().uuid();

// ── Library ──────────────────────────────────────────────────────────────────

export const libraryResourceSchema = z.object({
  title: text(LEARNING_LIMITS.titleMax, 'عنوان'),
  description: optionalText(LEARNING_LIMITS.descriptionMax, 'توضیح'),
  category: text(LEARNING_LIMITS.categoryMax, 'دسته'),
  available: z.boolean(),
});
export type LibraryResourceInput = z.input<typeof libraryResourceSchema>;

export interface ResourceUsage {
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
}

export interface LibraryResourceView {
  id: string;
  title: string;
  description: string | null;
  category: string;
  available: boolean;
  file: FileMeta;
  usage: ResourceUsage[];
  createdAt: string;
  updatedAt: string;
}

export interface LibraryView {
  editable: boolean;
  resources: LibraryResourceView[];
  categories: string[];
}

/** What a lesson editor may pick from the library. */
export interface LibraryPick {
  id: string;
  title: string;
  category: string;
  kind: FileKind;
  size: number;
  available: boolean;
}

// ── Courses (admin) ──────────────────────────────────────────────────────────

export const courseInfoSchema = z.object({
  coverFileId: z.uuid().nullable().optional(),
  title: text(LEARNING_LIMITS.titleMax, 'عنوان دوره'),
  summary: text(LEARNING_LIMITS.summaryMax, 'معرفی دوره'),
  objectives: z.array(text(LEARNING_LIMITS.objectiveMax, 'هدف')).max(LEARNING_LIMITS.objectivesMax, `حداکثر ${LEARNING_LIMITS.objectivesMax.toLocaleString('fa-IR')} هدف.`),
  status: z.enum(COURSE_STATUSES),
  programIds: z.array(uuid).max(LEARNING_LIMITS.programsMax),
  /** null when creating; the version the editor saw when updating (stale → 409). */
  version: z.number().int().min(0).nullable(),
});
export type CourseInfoInput = z.input<typeof courseInfoSchema>;

// ── Quizzes (6.2b, P-46) ─────────────────────────────────────────────────────

export const QUIZ_LIMITS = { questionsMax: 20, optionsMin: 2, optionsMax: 6, textMax: 300, passMin: 50, passMax: 100, passDefault: 70 } as const;
const qid = z.string().regex(/^[a-z0-9]{1,20}$/, 'شناسه نامعتبر است.');

export const quizQuestionSchema = z
  .object({
    id: qid,
    text: text(QUIZ_LIMITS.textMax, 'متن پرسش'),
    /** true: several options may be right and the learner picks all of them. */
    multiple: z.boolean(),
    options: z
      .array(z.object({ id: qid, text: text(QUIZ_LIMITS.textMax, 'متن گزینه'), correct: z.boolean() }))
      .min(QUIZ_LIMITS.optionsMin, `دست‌کم ${QUIZ_LIMITS.optionsMin.toLocaleString('fa-IR')} گزینه لازم است.`)
      .max(QUIZ_LIMITS.optionsMax, `حداکثر ${QUIZ_LIMITS.optionsMax.toLocaleString('fa-IR')} گزینه.`),
  })
  .superRefine((q, ctx) => {
    const right = q.options.filter((o) => o.correct).length;
    if (!right) ctx.addIssue({ code: 'custom', path: ['options'], message: 'دست‌کم یک گزینه‌ی درست را مشخص کنید.' });
    else if (!q.multiple && right > 1) ctx.addIssue({ code: 'custom', path: ['options'], message: 'پرسش تک‌پاسخی فقط یک گزینه‌ی درست دارد.' });
    if (new Set(q.options.map((o) => o.id)).size !== q.options.length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'شناسه‌ی گزینه‌ها تکراری است.' });
  });
export type QuizQuestion = z.output<typeof quizQuestionSchema>;

export const quizSchema = z
  .object({
    passPercent: z.number().int().min(QUIZ_LIMITS.passMin, `حد قبولی دست‌کم ${QUIZ_LIMITS.passMin.toLocaleString('fa-IR')}٪ است.`).max(QUIZ_LIMITS.passMax),
    questions: z.array(quizQuestionSchema).min(1, 'آزمون دست‌کم یک پرسش لازم دارد.').max(QUIZ_LIMITS.questionsMax, `حداکثر ${QUIZ_LIMITS.questionsMax.toLocaleString('fa-IR')} پرسش.`),
  })
  .superRefine((q, ctx) => {
    if (new Set(q.questions.map((x) => x.id)).size !== q.questions.length) ctx.addIssue({ code: 'custom', path: ['questions'], message: 'شناسه‌ی پرسش‌ها تکراری است.' });
  });
export type Quiz = z.output<typeof quizSchema>;

export const quizAnswerSchema = z.object({
  /** question id → chosen option ids */
  answers: z.record(z.string().max(20), z.array(z.string().max(20)).max(QUIZ_LIMITS.optionsMax)),
});

/** Scores answers: a question counts only when the chosen set equals the right set exactly. */
export function scoreQuiz(quiz: Quiz, answers: Record<string, string[]>): { score: number; correct: Record<string, boolean> } {
  const correct: Record<string, boolean> = {};
  for (const q of quiz.questions) {
    const right = new Set(q.options.filter((o) => o.correct).map((o) => o.id));
    const chosen = new Set((answers[q.id] ?? []).filter((id) => q.options.some((o) => o.id === id)));
    correct[q.id] = chosen.size === right.size && [...chosen].every((id) => right.has(id));
  }
  const n = Object.values(correct).filter(Boolean).length;
  return { score: quiz.questions.length ? Math.round((n / quiz.questions.length) * 100) : 0, correct };
}

/** What a learner sees of a quiz: never which options are right. */
export interface QuizForLearner {
  passPercent: number;
  questions: { id: string; text: string; multiple: boolean; options: { id: string; text: string }[] }[];
  attempts: number;
  /** The latest attempt: score, whether each question was right, and the learner's own choices. */
  last: QuizAttemptView | null;
}

export interface QuizAttemptView {
  score: number;
  passed: boolean;
  at: string;
  by: string;
  correct: Record<string, boolean>;
  answers: Record<string, string[]>;
}

export const lessonInputSchema = z
  .object({
    /** null for a new lesson. */
    id: uuid.nullable(),
    title: text(LEARNING_LIMITS.titleMax, 'عنوان درس'),
    body: z.string().trim().max(LEARNING_LIMITS.bodyMax, `متن درس حداکثر ${LEARNING_LIMITS.bodyMax.toLocaleString('fa-IR')} نویسه است.`),
    videoResourceId: uuid.nullable(),
    resourceIds: z.array(uuid).max(LEARNING_LIMITS.resourcesPerLesson, `حداکثر ${LEARNING_LIMITS.resourcesPerLesson.toLocaleString('fa-IR')} منبع برای هر درس.`),
    minutes: z.number().int().min(1, 'مدت باید دست‌کم ۱ دقیقه باشد.').max(LEARNING_LIMITS.minutesMax).nullable(),
    /** Optional end-of-lesson quiz; when present, passing it marks the lesson done (P-46). */
    quiz: quizSchema.nullable().default(null),
  })
  .superRefine((l, ctx) => {
    if (!l.body && !l.videoResourceId && !l.resourceIds.length && !l.quiz) ctx.addIssue({ code: 'custom', path: ['body'], message: 'درس باید متن، ویدئو یا دست‌کم یک منبع داشته باشد.' });
    if (new Set(l.resourceIds).size !== l.resourceIds.length) ctx.addIssue({ code: 'custom', path: ['resourceIds'], message: 'یک منبع دو بار انتخاب شده است.' });
  });
export type LessonInput = z.input<typeof lessonInputSchema>;

export const courseLessonsSchema = z.object({
  lessons: z.array(lessonInputSchema).max(LEARNING_LIMITS.lessonsMax, `حداکثر ${LEARNING_LIMITS.lessonsMax.toLocaleString('fa-IR')} درس.`),
  version: z.number().int().min(0),
});
export type CourseLessonsInput = z.input<typeof courseLessonsSchema>;

export interface AdminCourseRow {
  id: string;
  title: string;
  status: CourseStatus;
  lessons: number;
  programs: { id: string; title: string }[];
  updatedAt: string;
}

export interface AdminCoursesView {
  editable: boolean;
  courses: AdminCourseRow[];
  /** Programs a new course can be assigned to. */
  programs: { id: string; title: string }[];
}

export interface AdminLesson {
  id: string;
  title: string;
  body: string;
  minutes: number | null;
  videoResourceId: string | null;
  resourceIds: string[];
  quiz: Quiz | null;
  /** Companies that marked it done; a lesson with completions is archived, never deleted, when removed. */
  completions: number;
  /** Quiz attempts by all companies. */
  attempts: number;
}

export interface AdminCourseView {
  coverFileId?: string | null;
  id: string;
  title: string;
  summary: string;
  objectives: string[];
  status: CourseStatus;
  programIds: string[];
  version: number;
  editable: boolean;
  lessons: AdminLesson[];
  programs: { id: string; title: string }[];
  library: LibraryPick[];
  /** Companies of assigned programs that started or finished the course. */
  learners: { started: number; completed: number };
  updatedAt: string;
}

// ── Company ──────────────────────────────────────────────────────────────────

export type LearningState = 'preview' | 'active' | 'archived';
export type CourseProgressStatus = 'not_started' | 'in_progress' | 'completed';
export const COURSE_PROGRESS_LABELS: Record<CourseProgressStatus, string> = { not_started: 'شروع نشده', in_progress: 'در حال یادگیری', completed: 'تکمیل‌شده' };

export interface CourseCard {
  coverImageUrl?: string | null;
  id: string;
  title: string;
  summary: string;
  lessons: number;
  done: number;
  minutes: number;
  hasVideo: boolean;
  status: CourseProgressStatus;
  /** The first lesson not done yet, else the first lesson. null in preview. */
  nextLessonId: string | null;
}

export interface CompanyLearningView {
  state: LearningState;
  programTitle: string | null;
  courses: CourseCard[];
  totals: { courses: number; completed: number; lessons: number; done: number };
  resources: number;
  /** Courses the company bought outside its program (7.1b, P-57); open whatever its level. */
  purchased: CourseCard[];
}

export interface LessonRow {
  id: string;
  title: string;
  minutes: number | null;
  hasVideo: boolean;
  resources: number;
  hasQuiz: boolean;
  done: { at: string; by: string } | null;
}

export interface CompanyCourseView {
  state: LearningState;
  programTitle: string | null;
  course: { id: string; title: string; summary: string; objectives: string[]; coverImageUrl?: string | null };
  lessons: LessonRow[];
  done: number;
  status: CourseProgressStatus;
  nextLessonId: string | null;
}

export interface LessonResourceItem {
  id: string;
  title: string;
  description: string | null;
  /** null when the library resource was withdrawn: shown as unavailable, never broken (Files spec §7). */
  file: FileMeta | null;
}

export interface CompanyLessonView {
  state: LearningState;
  course: { id: string; title: string };
  lesson: { id: string; title: string; body: string; minutes: number | null; position: number; total: number };
  video: { resourceId: string; title: string; size: number } | null;
  /** The lesson has a video that is no longer available. */
  videoUnavailable: boolean;
  resources: LessonResourceItem[];
  done: { at: string; by: string } | null;
  /** Mark done by hand; false when the lesson has a quiz (passing it marks it done). */
  canComplete: boolean;
  quiz: QuizForLearner | null;
  /** May send a quiz attempt now (participant, lesson not done yet). */
  canAttempt: boolean;
  prev: { id: string; title: string } | null;
  next: { id: string; title: string } | null;
}

export interface CompanyResourceItem {
  id: string;
  title: string;
  description: string | null;
  category: string;
  file: FileMeta;
  courses: { id: string; title: string }[];
}

export interface CompanyResourcesView {
  state: LearningState;
  resources: CompanyResourceItem[];
  categories: string[];
}

export function courseStatus(lessons: number, done: number): CourseProgressStatus {
  if (lessons > 0 && done >= lessons) return 'completed';
  return done > 0 ? 'in_progress' : 'not_started';
}

export function percent(done: number, total: number): number {
  return total > 0 ? Math.round((Math.min(done, total) / total) * 100) : 0;
}

// ── Progress summaries (6.2b, P-46) ─────────────────────────────────────────

/** Learning progress of one company, for its dashboard and for the program's coaches. */
export interface LearningSummary {
  courses: number;
  completed: number;
  lessons: number;
  done: number;
  /** The next lesson to learn, in course order. */
  next: { courseId: string; courseTitle: string; lessonId: string; lessonTitle: string } | null;
}

export interface StaffLearningCourse extends CourseCard {
  lessonsList: { id: string; title: string; done: { at: string; by: string } | null; quiz: { attempts: number; best: number | null; passed: boolean; passPercent: number } | null }[];
}

export interface StaffLearningView {
  companyId: string;
  companyName: string;
  programTitle: string;
  graduated: boolean;
  courses: StaffLearningCourse[];
  summary: LearningSummary;
}
