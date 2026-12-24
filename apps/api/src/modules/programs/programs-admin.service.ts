import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ADMIN_PROGRAMS_PAGE_SIZE,
  EMPTY_PROGRAM_PUBLIC_INFO,
  PROGRAM_STAFF_ROLES,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUSES,
  PROGRAM_TRANSITIONS,
  PUBLIC_PROGRAM_STATUSES,
  STAFF_ROLE_REQUIRES,
  programPublicInfoSchema,
  tehranDayEnd,
  tehranDayStart,
  tehranYmd,
  type AdminProgramDetail,
  type AdminProgramPage,
  type AdminProgramRow,
  type PersonRef,
  type ProgramQuery,
  type ProgramStaffMember,
  type ProgramStaffRole,
  type ProgramStatus,
  type ReadinessItem,
  type StaffCandidate,
} from '@radar/contracts';
import { Prisma } from '@radar/db';
import { PrismaService } from '../../core/prisma.service.js';
import { AccessService } from '../access/access.service.js';
import { validateFeaturedImage } from '../files/featured-images.module.js';
import { AuditService } from '../audit/audit.service.js';
import { UserDirectoryService } from '../identity/user-directory.service.js';

type Actor = { id: string; ip: string | null };
type ProgramRecord = Prisma.ProgramGetPayload<{ include: { staff: true } }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const dayDate = (ymd: string | null) => (ymd ? new Date(`${ymd}T00:00:00.000Z`) : null);
const STALE = 'این برنامه در این فاصله تغییر کرده است. صفحه را دوباره باز کنید تا آخرین نسخه را ببینید.';

/**
 * Programs & Activities (Admin spec §4.1–4.2): list, guided builder and lifecycle.
 * Reads need programs.view (the nav item, checked by the guard); every write needs programs.manage.
 * People come from identity and their roles from access, both through their public services.
 */
@Injectable()
export class ProgramsAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly users: UserDirectoryService,
    private readonly audit: AuditService,
  ) {}

  // ── reads ────────────────────────────────────────────────────────────────

  async list(query: ProgramQuery): Promise<AdminProgramPage> {
    const where: Prisma.ProgramWhereInput = {};
    if (query.status !== 'all') where.status = query.status;
    const q = query.q.trim();
    if (q) where.OR = [{ title: { contains: q, mode: 'insensitive' } }, { slug: { contains: q.toLowerCase() } }];
    const [total, programs, grouped] = await Promise.all([
      this.prisma.client.program.count({ where }),
      this.prisma.client.program.findMany({
        where,
        include: { staff: true },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * ADMIN_PROGRAMS_PAGE_SIZE,
        take: ADMIN_PROGRAMS_PAGE_SIZE,
      }),
      this.prisma.client.program.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries([...PROGRAM_STATUSES.map((s) => [s, 0]), ['all', 0]]) as AdminProgramPage['counts'];
    for (const g of grouped) {
      counts[g.status as ProgramStatus] = g._count._all;
      counts.all += g._count._all;
    }
    const people = await this.users.basics(programs.flatMap((p) => p.staff.filter((s) => s.staffRole === 'admin').map((s) => s.userId)));
    return { items: programs.map((p) => this.row(p, people)), total, page: query.page, pageSize: ADMIN_PROGRAMS_PAGE_SIZE, counts };
  }

  async detail(id: string): Promise<AdminProgramDetail> {
    const p = await this.load(id);
    const [people, eligible, log] = await Promise.all([
      this.users.basics(p.staff.map((s) => s.userId)),
      this.eligibleIds(),
      this.audit.forEntity('program', id),
    ]);
    const actors = await this.users.basics(log.map((l) => l.actorId).filter((a): a is string => !!a));
    const info = programPublicInfoSchema.safeParse(p.publicInfo ?? EMPTY_PROGRAM_PUBLIC_INFO);
    const { description, eligibility } = info.success ? info.data : EMPTY_PROGRAM_PUBLIC_INFO;
    const staff: ProgramStaffMember[] = p.staff
      .map((s) => ({
        id: s.userId,
        fullName: people.get(s.userId)?.fullName ?? 'حساب حذف‌شده',
        role: s.staffRole as ProgramStaffRole,
        eligible: !!people.get(s.userId)?.active && eligible[s.staffRole as ProgramStaffRole].has(s.userId),
      }))
      .sort((a, b) => PROGRAM_STAFF_ROLES.indexOf(a.role) - PROGRAM_STAFF_ROLES.indexOf(b.role) || a.fullName.localeCompare(b.fullName, 'fa'));
    const priceIrr = p.priceIrr === null ? null : Number(p.priceIrr);
    return {
      ...this.row(p, people),
      summary: p.summary,
      ...(p.coverFileId ? { coverFileId: p.coverFileId } : {}),
      description,
      eligibility,
      priceIrr,
      staff,
      readiness: this.readiness(p, staff, eligibility, description, priceIrr),
      activity: log.map((l) => ({
        id: l.id,
        at: l.at.toISOString(),
        action: l.action,
        actor: l.actorId ? this.person(actors.get(l.actorId)) : null,
        data: l.data,
      })),
    };
  }

  /** Active accounts that can be added as staff, with the staff roles each one can take. */
  async candidates(): Promise<StaffCandidate[]> {
    const eligible = await this.eligibleIds();
    const ids = [...new Set(PROGRAM_STAFF_ROLES.flatMap((r) => [...eligible[r]]))];
    const people = await this.users.basics(ids);
    return ids
      .map((id) => people.get(id))
      .filter((u) => !!u?.active)
      .map((u) => ({ id: u!.id, fullName: u!.fullName, roles: PROGRAM_STAFF_ROLES.filter((r) => eligible[r].has(u!.id)) }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));
  }

  // ── writes ───────────────────────────────────────────────────────────────

  async create(actor: Actor, input: { title: string; slug: string | null; summary: string | null; description: string | null; eligibility: string[]; coverFileId?: string | null }) {
    await this.access.require(actor.id, 'programs.manage');
    this.checkSlug(input.slug);
    await validateFeaturedImage(this.prisma, input.coverFileId);
    let id: string;
    try {
      const created = await this.prisma.client.program.create({
        data: {
          title: input.title,
          slug: input.slug,
          summary: input.summary,
          ...(input.coverFileId !== undefined ? { coverFileId: input.coverFileId } : {}),
          publicInfo: { description: input.description, eligibility: input.eligibility },
          // The creator becomes the first responsible admin; it can be changed in the staff step.
          staff: { create: { userId: actor.id, staffRole: 'admin' } },
        },
        select: { id: true },
      });
      id = created.id;
    } catch (e) {
      throw this.mapUnique(e);
    }
    await this.audit.record({ actorId: actor.id, action: 'program.created', entityType: 'program', entityId: id, ip: actor.ip, data: { title: input.title, ...(input.coverFileId ? { coverFileId: input.coverFileId } : {}) } });
    return this.detail(id);
  }

  async updateGeneral(actor: Actor, id: string, input: { title: string; slug: string | null; summary: string | null; description: string | null; eligibility: string[]; coverFileId?: string | null; expectedUpdatedAt: string }) {
    const before = await this.writable(actor, id);
    this.checkSlug(input.slug);
    await validateFeaturedImage(this.prisma, input.coverFileId);
    const next = { ...before, title: input.title, slug: input.slug, summary: input.summary };
    await this.guardPublished(next, before.staff, { description: input.description, eligibility: input.eligibility });
    await this.save(id, input.expectedUpdatedAt, {
      title: input.title,
      slug: input.slug,
      summary: input.summary,
      ...(input.coverFileId !== undefined ? { coverFileId: input.coverFileId } : {}),
      publicInfo: { description: input.description, eligibility: input.eligibility },
    });
    const info = programPublicInfoSchema.safeParse(before.publicInfo ?? EMPTY_PROGRAM_PUBLIC_INFO);
    await this.record(actor, id, 'program.general_updated', {
      before: { title: before.title, slug: before.slug, summary: before.summary, ...(input.coverFileId !== undefined ? { coverFileId: before.coverFileId } : {}), ...(info.success ? info.data : {}) },
      after: { title: input.title, slug: input.slug, summary: input.summary, ...(input.coverFileId !== undefined ? { coverFileId: input.coverFileId } : {}), description: input.description, eligibility: input.eligibility },
    });
    return this.detail(id);
  }

  async updateSchedule(actor: Actor, id: string, input: { startsOn: string | null; endsOn: string | null; applyFrom: string | null; applyUntil: string | null; expectedUpdatedAt: string }) {
    const before = await this.writable(actor, id);
    const data = {
      startsOn: dayDate(input.startsOn),
      endsOn: dayDate(input.endsOn),
      applyFrom: input.applyFrom ? tehranDayStart(input.applyFrom) : null,
      applyUntil: input.applyUntil ? tehranDayEnd(input.applyUntil) : null,
    };
    await this.guardPublished({ ...before, ...data }, before.staff);
    await this.save(id, input.expectedUpdatedAt, data);
    await this.record(actor, id, 'program.schedule_updated', { before: this.schedule(before), after: this.schedule({ ...before, ...data }) });
    return this.detail(id);
  }

  async updateCapacity(actor: Actor, id: string, input: { capacity: number | null; priceKind: 'unset' | 'free' | 'paid'; priceToman: number | null; expectedUpdatedAt: string }) {
    const before = await this.writable(actor, id);
    const priceIrr = input.priceKind === 'unset' ? null : input.priceKind === 'free' ? 0n : BigInt(input.priceToman!) * 10n;
    await this.guardPublished({ ...before, capacity: input.capacity }, before.staff);
    await this.save(id, input.expectedUpdatedAt, { capacity: input.capacity, priceIrr });
    await this.record(actor, id, 'program.capacity_updated', {
      before: { capacity: before.capacity, priceIrr: before.priceIrr === null ? null : Number(before.priceIrr) },
      after: { capacity: input.capacity, priceIrr: priceIrr === null ? null : Number(priceIrr) },
    });
    return this.detail(id);
  }

  async updateStaff(actor: Actor, id: string, input: { staff: { userId: string; role: ProgramStaffRole }[]; expectedUpdatedAt: string }) {
    const before = await this.writable(actor, id);
    const wanted = [...new Map(input.staff.map((s) => [`${s.role}:${s.userId}`, s])).values()];
    const kept = new Set(before.staff.map((s) => `${s.staffRole}:${s.userId}`));
    // Newly added people must be active and hold the matching platform role. People already on the
    // program stay even if they lost it since (they are flagged), so history is never rewritten silently.
    const added = wanted.filter((s) => !kept.has(`${s.role}:${s.userId}`));
    if (added.length) {
      const [eligible, people] = await Promise.all([this.eligibleIds(), this.users.basics(added.map((s) => s.userId))]);
      const bad = added.find((s) => !people.get(s.userId)?.active || !eligible[s.role].has(s.userId));
      if (bad) throw new BadRequestException({ statusCode: 400, message: 'یکی از افراد انتخاب‌شده فعال نیست یا نقش لازم را ندارد.', fields: { staff: 'یکی از افراد انتخاب‌شده فعال نیست یا نقش لازم را ندارد.' } });
    }
    const nextStaff = wanted.map((s) => ({ userId: s.userId, staffRole: s.role }));
    await this.guardPublished(before, nextStaff);
    await this.prisma.client.$transaction(async (tx) => {
      await this.bump(tx, id, input.expectedUpdatedAt, {});
      await tx.programStaff.deleteMany({ where: { programId: id } });
      if (nextStaff.length) await tx.programStaff.createMany({ data: nextStaff.map((s) => ({ programId: id, ...s })) });
    });
    const names = await this.users.basics([...before.staff.map((s) => s.userId), ...nextStaff.map((s) => s.userId)]);
    const describe = (list: { userId: string; staffRole: string }[]) => list.map((s) => ({ role: s.staffRole, name: names.get(s.userId)?.fullName ?? s.userId }));
    await this.record(actor, id, 'program.staff_changed', { before: describe(before.staff), after: describe(nextStaff) });
    return this.detail(id);
  }

  async setStatus(actor: Actor, id: string, input: { status: ProgramStatus; expectedUpdatedAt: string }) {
    await this.access.require(actor.id, 'programs.manage');
    const before = await this.load(id);
    const from = before.status as ProgramStatus;
    if (from === input.status) return this.detail(id);
    if (!PROGRAM_TRANSITIONS[from].includes(input.status)) {
      throw new BadRequestException(`برنامه‌ی «${PROGRAM_STATUS_LABELS[from]}» را نمی‌توان مستقیم «${PROGRAM_STATUS_LABELS[input.status]}» کرد.`);
    }
    if (input.status === 'upcoming' || input.status === 'ongoing') {
      const detail = await this.detail(id);
      const missing = detail.readiness.filter((r) => r.blocking && !r.ok && (input.status === 'upcoming' || r.key !== 'applyOpen'));
      if (missing.length) throw new BadRequestException(`پیش از انتشار این موارد را کامل کنید: ${missing.map((m) => m.label).join('، ')}.`);
    }
    await this.save(id, input.expectedUpdatedAt, { status: input.status });
    await this.record(actor, id, 'program.status_changed', { before: from, after: input.status });
    return this.detail(id);
  }

  // ── rules ────────────────────────────────────────────────────────────────

  private readiness(
    p: Pick<ProgramRecord, 'summary' | 'startsOn' | 'applyFrom' | 'applyUntil' | 'capacity' | 'status'>,
    staff: { role: ProgramStaffRole; eligible: boolean }[],
    eligibility: string[],
    description: string | null,
    priceIrr: number | null,
  ): ReadinessItem[] {
    const has = (r: ProgramStaffRole) => staff.some((s) => s.role === r && s.eligible);
    const today = tehranYmd(new Date());
    const items: ReadinessItem[] = [
      { key: 'summary', label: 'خلاصه‌ی برنامه', step: 'general', ok: !!p.summary, blocking: true },
      { key: 'description', label: 'توضیح کامل برنامه', step: 'general', ok: !!description, blocking: false },
      { key: 'eligibility', label: 'شرایط شرکت‌کنندگان', step: 'general', ok: eligibility.length > 0, blocking: false },
      { key: 'startsOn', label: 'تاریخ شروع برنامه', step: 'schedule', ok: !!p.startsOn, blocking: true },
      { key: 'applyWindow', label: 'بازه‌ی ثبت‌نام', step: 'schedule', ok: !!p.applyFrom && !!p.applyUntil, blocking: true },
      { key: 'applyOpen', label: 'مهلت ثبت‌نام هنوز نگذشته باشد', step: 'schedule', ok: !p.applyUntil || tehranYmd(p.applyUntil) >= today, blocking: true },
      { key: 'applyBeforeStart', label: 'ثبت‌نام پیش از شروع برنامه بسته شود', step: 'schedule', ok: !p.applyUntil || !p.startsOn || tehranYmd(p.applyUntil) <= day(p.startsOn)!, blocking: false },
      { key: 'capacity', label: 'ظرفیت برنامه', step: 'capacity', ok: !!p.capacity, blocking: true },
      { key: 'price', label: 'قیمت یا رایگان بودن برنامه', step: 'capacity', ok: priceIrr !== null, blocking: false },
      { key: 'lead', label: 'دست‌کم یک مسئول برنامه', step: 'staff', ok: has('admin'), blocking: true },
      { key: 'coach', label: 'دست‌کم یک کوچ', step: 'staff', ok: has('coach'), blocking: false },
      { key: 'staffEligible', label: 'همه‌ی کارکنان هنوز نقش لازم را دارند', step: 'staff', ok: staff.every((s) => s.eligible), blocking: false },
    ];
    return items;
  }

  /**
   * A program visitors can see must stay complete: an edit that would remove something publishing
   * required is refused while the program is public (move it back to draft first).
   */
  private async guardPublished(
    next: Pick<ProgramRecord, 'summary' | 'startsOn' | 'applyFrom' | 'applyUntil' | 'capacity' | 'status'>,
    staff: { userId: string; staffRole: string }[],
    general?: { description: string | null; eligibility: string[] },
  ) {
    if (!PUBLIC_PROGRAM_STATUSES.includes(next.status as ProgramStatus)) return;
    const eligible = await this.eligibleIds();
    const people = await this.users.basics(staff.map((s) => s.userId));
    const members = staff.map((s) => ({ role: s.staffRole as ProgramStaffRole, eligible: !!people.get(s.userId)?.active && eligible[s.staffRole as ProgramStaffRole].has(s.userId) }));
    const missing = this.readiness(next, members, general?.eligibility ?? [], general?.description ?? null, null).filter((r) => r.blocking && !r.ok && r.key !== 'applyOpen');
    if (missing.length) {
      throw new BadRequestException(`این برنامه روی سایت منتشر شده است و نمی‌تواند بدون این موارد بماند: ${missing.map((m) => m.label).join('، ')}. برای تغییرهای بزرگ، اول آن را به پیش‌نویس برگردانید.`);
    }
  }

  /** User ids per staff role: holders of the matching platform role. */
  private async eligibleIds(): Promise<Record<ProgramStaffRole, Set<string>>> {
    const roles = [...new Set(Object.values(STAFF_ROLE_REQUIRES).flat())];
    const byRole = new Map(await Promise.all(roles.map(async (r) => [r, await this.access.userIdsWithRole(r)] as const)));
    return Object.fromEntries(PROGRAM_STAFF_ROLES.map((s) => [s, new Set(STAFF_ROLE_REQUIRES[s].flatMap((r) => byRole.get(r) ?? []))])) as Record<ProgramStaffRole, Set<string>>;
  }

  private async writable(actor: Actor, id: string) {
    await this.access.require(actor.id, 'programs.manage');
    const p = await this.load(id);
    if (p.status === 'archived') throw new BadRequestException('برنامه‌ی بایگانی‌شده فقط‌خواندنی است. برای ویرایش، اول آن را از بایگانی خارج کنید.');
    return p;
  }

  private async load(id: string): Promise<ProgramRecord> {
    const p = await this.prisma.client.program.findUnique({ where: { id }, include: { staff: true } });
    if (!p) throw new NotFoundException('این برنامه وجود ندارد.');
    return p;
  }

  /** Writes only if the row is still at the version the admin edited. */
  private async save(id: string, expectedUpdatedAt: string, data: Prisma.ProgramUpdateManyMutationInput) {
    try {
      await this.prisma.client.$transaction((tx) => this.bump(tx, id, expectedUpdatedAt, data));
    } catch (e) {
      throw this.mapUnique(e);
    }
  }

  private async bump(tx: Prisma.TransactionClient, id: string, expectedUpdatedAt: string, data: Prisma.ProgramUpdateManyMutationInput) {
    const { count } = await tx.program.updateMany({ where: { id, updatedAt: new Date(expectedUpdatedAt) }, data: { ...data, updatedAt: new Date() } });
    if (count === 0) throw new ConflictException({ statusCode: 409, message: STALE, code: 'stale' });
  }

  private checkSlug(slug: string | null) {
    if (slug && UUID.test(slug)) throw new BadRequestException({ statusCode: 400, message: 'این نشانی قابل استفاده نیست.', fields: { slug: 'این نشانی قابل استفاده نیست.' } });
  }

  private mapUnique(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return new ConflictException({ statusCode: 409, message: 'برنامه‌ی دیگری همین نشانی را دارد.', fields: { slug: 'برنامه‌ی دیگری همین نشانی را دارد.' } });
    }
    return e;
  }

  private record(actor: Actor, id: string, action: string, data: Record<string, unknown>) {
    return this.audit.record({ actorId: actor.id, action, entityType: 'program', entityId: id, ip: actor.ip, data });
  }

  private schedule(p: Pick<ProgramRecord, 'startsOn' | 'endsOn' | 'applyFrom' | 'applyUntil'>) {
    return { startsOn: day(p.startsOn), endsOn: day(p.endsOn), applyFrom: p.applyFrom ? tehranYmd(p.applyFrom) : null, applyUntil: p.applyUntil ? tehranYmd(p.applyUntil) : null };
  }

  private person(u: { id: string; fullName: string } | undefined): PersonRef | null {
    return u ? { id: u.id, fullName: u.fullName } : null;
  }

  private row(p: ProgramRecord, people: Map<string, { id: string; fullName: string }>): AdminProgramRow {
    const staffCounts = Object.fromEntries(PROGRAM_STAFF_ROLES.map((r) => [r, p.staff.filter((s) => s.staffRole === r).length])) as AdminProgramRow['staffCounts'];
    return {
      id: p.id,
      title: p.title,
      slug: p.slug,
      status: p.status as ProgramStatus,
      ...this.schedule(p),
      capacity: p.capacity,
      leads: p.staff.filter((s) => s.staffRole === 'admin').map((s) => this.person(people.get(s.userId))).filter((x): x is PersonRef => !!x),
      staffCounts,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }
}
