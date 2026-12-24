import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common';
import {
  CALENDAR_LIMITS,
  PROGRAM_STAFF_LABELS,
  SYSTEM_EVENT_TYPES,
  tehranDayEnd,
  tehranDayStart,
  type CalendarEventDetail,
  type CalendarEventItem,
  type CalendarQuery,
  type CalendarView,
  type EventChangeDetail,
  type EventChangeKind,
  type EventConflictView,
  type EventFormOptions,
  type EventInput,
  type EventStatus,
  type EventTone,
  type EventTypeView,
  type NamedRef,
  type ProgramStaffRole,
  type TimeZone,
} from '@radar/contracts';
import type { Response } from 'express';
import { FilesService } from '../files/files.service.js';
import { streamImage, validateFeaturedImage } from '../files/featured-images.module.js';
import type { Prisma } from '@radar/db';
import { DomainEvents } from '../../core/events.js';
import { PrismaService } from '../../core/prisma.service.js';
import { TaskService } from '../acceleration/task.service.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CompaniesService } from '../companies/companies.service.js';
import { UserDirectoryService } from '../identity/user-directory.service.js';
import { ProgramsService } from '../programs/programs.module.js';

/**
 * Who is looking at the calendar (P-47). Visibility and management are separate: seeing an event never
 * means being able to change it.
 * - admin: every event; `manage` (programs.manage) creates and changes any event.
 * - coach: events of their programs (other coaches' too) and platform-wide events; changes what they organize or lead.
 * - staff (mentor, evaluator, council): events they organize, lead or attend; plan staff-only events in their programs (P-48).
 * - member (company): events of their company or that invite them; sees only their own company's people.
 *   `write` (communication module active, i.e. participant) lets them plan their own company's events (P-48).
 */
export type CalendarScope =
  | { kind: 'admin'; userId: string; manage: boolean }
  | { kind: 'coach'; userId: string; programIds: string[] }
  | { kind: 'staff'; userId: string; programIds: string[] }
  | { kind: 'member'; userId: string; companyIds: string[]; programIds: string[]; write: boolean };

export type Actor = { id: string; ip: string | null };

/** Integration point for notifications (Global spec §10): listeners hear every change after it is saved. */
export interface CalendarChange {
  kind: EventChangeKind;
  eventId: string;
  title: string;
  actorId: string;
  /** People and companies the event concerns after the change. */
  userIds: string[];
  companyIds: string[];
}
export type CalendarListener = (change: CalendarChange) => void | Promise<void>;

type EventRow = Prisma.CalendarEventGetPayload<{ include: { type: true; participants: true } }>;

const DAY = 86_400_000;
const ADMIN_LABEL = 'مدیر';
const MEMBER_LABEL = 'عضو شرکت';
/** History lines a company never sees: internal notes and lists that can name other companies or their people. */
const MEMBER_HIDDEN_DETAILS = new Set(['یادداشت', 'شرکت', 'شرکت‌کنندگان', 'شرکت‌های دعوت‌شده']);

const uniq = <T>(xs: Iterable<T>) => [...new Set(xs)];
const short = (s: string) => (s.length > 200 ? `${s.slice(0, 200)}…` : s);

/** Public service of the calendar module: the one store of events (Global spec «Unified Calendar» §2, §11). */
@Injectable()
export class CalendarService implements OnModuleInit {
  private readonly listeners: CalendarListener[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly programs: ProgramsService,
    private readonly companies: CompaniesService,
    private readonly users: UserDirectoryService,
    private readonly access: AccessService,
    private readonly tasks: TaskService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
    private readonly files: FilesService,
  ) {}

  /** System types from the spec exist in every environment; their labels and tones stay as admins left them. */
  async onModuleInit() {
    for (const [i, t] of SYSTEM_EVENT_TYPES.entries()) {
      await this.prisma.client.eventType.upsert({ where: { key: t.key }, create: { key: t.key, label: t.label, tone: t.tone, sortOrder: i }, update: {} });
    }
  }

  /** Notifications and other modules subscribe here instead of the calendar sending anything itself. */
  subscribe(listener: CalendarListener) {
    this.listeners.push(listener);
  }

  // ─── Types ─────────────────────────────────────────────────────────────────

  async types(): Promise<EventTypeView[]> {
    const rows = await this.prisma.client.eventType.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], include: { _count: { select: { events: true } } } });
    return rows.map((t) => ({ id: t.id, key: t.key, label: t.label, tone: t.tone as EventTone, archived: !!t.archivedAt, system: !!t.key, events: t._count.events }));
  }

  async createType(actor: Actor, input: { label: string; tone: EventTone }): Promise<EventTypeView[]> {
    const count = await this.prisma.client.eventType.count();
    if (count >= CALENDAR_LIMITS.typesMax) throw new BadRequestException({ message: `حداکثر ${CALENDAR_LIMITS.typesMax} نوع رویداد.`, code: 'limit' });
    await this.uniqueLabel(input.label);
    const t = await this.prisma.client.eventType.create({ data: { label: input.label, tone: input.tone, sortOrder: count } });
    await this.audit.record({ actorId: actor.id, action: 'event_type.created', entityType: 'event_type', entityId: t.id, ip: actor.ip, data: input });
    return this.types();
  }

  async updateType(actor: Actor, id: string, input: { label: string; tone: EventTone; archived: boolean }): Promise<EventTypeView[]> {
    const t = await this.prisma.client.eventType.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('این نوع رویداد پیدا نشد.');
    if (t.key && input.archived) throw new BadRequestException({ message: 'نوع‌های اصلی تقویم بایگانی نمی‌شوند؛ فقط نام و رنگشان تغییر می‌کند.', code: 'system' });
    await this.uniqueLabel(input.label, id);
    await this.prisma.client.eventType.update({ where: { id }, data: { label: input.label, tone: input.tone, archivedAt: input.archived ? (t.archivedAt ?? new Date()) : null } });
    await this.audit.record({ actorId: actor.id, action: 'event_type.updated', entityType: 'event_type', entityId: id, ip: actor.ip, data: { before: { label: t.label, tone: t.tone, archived: !!t.archivedAt }, after: input } });
    return this.types();
  }

  private async uniqueLabel(label: string, except?: string) {
    const dup = await this.prisma.client.eventType.findFirst({ where: { label, ...(except ? { id: { not: except } } : {}) } });
    if (dup) throw new BadRequestException({ message: 'نوع رویدادی با همین نام هست.', code: 'invalid', fields: { label: 'این نام تکراری است.' } });
  }

  // ─── Visibility ────────────────────────────────────────────────────────────

  visible(scope: CalendarScope): Prisma.CalendarEventWhereInput {
    const involved: Prisma.CalendarEventWhereInput[] = [{ organizerId: scope.userId }, { responsibleId: scope.userId }, { participants: { some: { userId: scope.userId } } }];
    switch (scope.kind) {
      case 'admin':
        return {};
      case 'coach':
        return { OR: [{ programId: { in: scope.programIds } }, { programId: null }, ...involved] };
      case 'staff':
        return { OR: involved };
      case 'member':
        return { OR: [{ companyId: { in: scope.companyIds } }, { participants: { some: { companyId: { in: scope.companyIds } } } }, ...involved] };
    }
  }

  private canManage(scope: CalendarScope, e: { organizerId: string; responsibleId: string | null; status: string }): boolean {
    if (e.status !== 'scheduled') return false;
    if (scope.kind === 'admin') return scope.manage;
    if (scope.kind === 'member') return scope.write && e.organizerId === scope.userId;
    return e.organizerId === scope.userId || e.responsibleId === scope.userId;
  }

  canCreate(scope: CalendarScope): boolean {
    if (scope.kind === 'admin') return scope.manage;
    if (scope.kind === 'member') return scope.write && scope.companyIds.length > 0 && scope.programIds.length > 0;
    return scope.programIds.length > 0;
  }

  /** Programs the scope works in; null = all. */
  private scopePrograms(scope: CalendarScope): string[] | null {
    if (scope.kind === 'admin') return null;
    return scope.programIds;
  }

  /** The viewer's own scheduled events from now on, soonest first (dashboard cards). */
  async upcoming(scope: CalendarScope, take = 5): Promise<CalendarEventItem[]> {
    const mine: Prisma.CalendarEventWhereInput =
      scope.kind === 'member' ? this.visible(scope) : { OR: [{ organizerId: scope.userId }, { responsibleId: scope.userId }, { participants: { some: { userId: scope.userId } } }] };
    const rows = await this.prisma.client.calendarEvent.findMany({
      where: { AND: [this.visible(scope), mine, { status: 'scheduled', endsAt: { gte: new Date() } }] },
      include: { type: true, participants: true },
      orderBy: { startsAt: 'asc' },
      take,
    });
    const from = rows[0]?.startsAt ?? new Date();
    const to = rows.at(-1)?.endsAt ?? new Date();
    const [conflicted, names] = await Promise.all([
      scope.kind === 'member' ? Promise.resolve(new Set<string>()) : this.conflictedIds(rows, from, to),
      this.names({ programIds: rows.map((r) => r.programId), companyIds: rows.map((r) => r.companyId) }),
    ]);
    return rows.map((r) => this.item(scope, r, conflicted.has(r.id), names));
  }

  // ─── Reading ───────────────────────────────────────────────────────────────

  async view(scope: CalendarScope, q: CalendarQuery): Promise<CalendarView> {
    const from = tehranDayStart(q.from);
    const to = tehranDayEnd(q.to);
    const where: Prisma.CalendarEventWhereInput = {
      AND: [
        this.visible(scope),
        { startsAt: { lte: to }, endsAt: { gte: from } },
        q.programId ? { programId: q.programId } : {},
        q.companyId ? { OR: [{ companyId: q.companyId }, { participants: { some: { companyId: q.companyId } } }] } : {},
        q.typeId ? { typeId: q.typeId } : {},
        q.status ? { status: q.status } : {},
        q.personId ? { OR: [{ organizerId: q.personId }, { responsibleId: q.personId }, { participants: { some: { userId: q.personId } } }] } : {},
      ],
    };
    const programs = this.scopePrograms(scope);
    const eventFilter = !!(q.typeId || q.status || q.personId || q.conflicts);
    const [rows, types, filters, taskRows] = await Promise.all([
      this.prisma.client.calendarEvent.findMany({ where, include: { type: true, participants: true }, orderBy: { startsAt: 'asc' }, take: 1000 }),
      this.types(),
      this.filters(scope),
      q.tasks && !eventFilter && scope.kind !== 'staff'
        ? this.tasks.dueBetween({
            programIds: q.programId ? (programs === null || programs.includes(q.programId) ? [q.programId] : []) : programs,
            companyId: scope.kind === 'member' ? scope.companyIds[0] : q.companyId,
            from: q.from,
            to: q.to,
          })
        : Promise.resolve([]),
    ]);
    // Overlaps are a planning signal for staff; a company is not told about other people's schedules.
    const conflicted = scope.kind === 'member' ? new Set<string>() : await this.conflictedIds(rows, from, to);
    const list = q.conflicts ? rows.filter((r) => conflicted.has(r.id)) : rows;
    const names = await this.names({ programIds: [...list.map((r) => r.programId), ...taskRows.map((t) => t.programId)], companyIds: [...list.map((r) => r.companyId), ...taskRows.map((t) => t.companyId)] });
    return {
      from: q.from,
      to: q.to,
      events: list.map((r) => this.item(scope, r, conflicted.has(r.id), names)),
      tasks: taskRows.map((t) => ({ id: t.id, title: t.title, dueOn: t.dueOn, status: t.status, company: { id: t.companyId, name: names.companies.get(t.companyId) ?? '—' }, program: { id: t.programId, name: names.programs.get(t.programId) ?? '—' } })),
      types,
      filters,
      canCreate: this.canCreate(scope),
      canManageTypes: scope.kind === 'admin' && scope.manage,
    };
  }

  private async filters(scope: CalendarScope): Promise<CalendarView['filters']> {
    if (scope.kind === 'staff' || scope.kind === 'member') return { programs: [], companies: [], people: [] };
    const programIds = this.scopePrograms(scope);
    const [programs, companies, staff] = await Promise.all([
      scope.kind === 'admin' ? this.programs.options() : this.programs.titles(scope.programIds).then((m) => [...m].map(([id, title]) => ({ id, title }))),
      this.companies.enrolled(programIds),
      this.programs.staffOf(programIds),
    ]);
    const people = await this.staffPeople(staff);
    return { programs: programs.map((p) => ({ id: p.id, name: p.title })), companies: companies.map((c) => ({ id: c.id, name: c.name })), people: people.map((p) => ({ id: p.id, name: p.name, roles: p.role })) };
  }

  /** Staff rows → one person each, with their role labels (e.g. «کوچ، منتور»). */
  private async staffPeople(staff: { userId: string; programId: string; role: string }[]) {
    const basics = await this.users.basics(staff.map((s) => s.userId));
    const by = new Map<string, { roles: Set<string>; programIds: Set<string> }>();
    for (const s of staff) {
      const p = by.get(s.userId) ?? { roles: new Set(), programIds: new Set() };
      p.roles.add(PROGRAM_STAFF_LABELS[s.role as ProgramStaffRole]?.one ?? s.role);
      p.programIds.add(s.programId);
      by.set(s.userId, p);
    }
    return [...by]
      .filter(([id]) => basics.get(id)?.active)
      .map(([id, p]) => ({ id, name: basics.get(id)!.fullName, role: [...p.roles].join('، '), programIds: [...p.programIds] }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fa'));
  }

  async names(input: { programIds?: (string | null)[]; companyIds?: (string | null)[]; userIds?: (string | null)[] }) {
    const ids = (xs?: (string | null)[]) => uniq((xs ?? []).filter((x): x is string => !!x));
    const [programs, companies, users] = await Promise.all([this.programs.titles(ids(input.programIds)), this.companies.names(ids(input.companyIds)), this.users.basics(ids(input.userIds))]);
    return { programs, companies, users: new Map([...users].map(([id, u]) => [id, u.fullName])) };
  }

  private item(scope: CalendarScope, r: EventRow, conflict: boolean, names: { programs: Map<string, string>; companies: Map<string, string> }): CalendarEventItem {
    // A company sees its own company on an event, never which other companies take part.
    const company = r.companyId && (scope.kind !== 'member' || scope.companyIds.includes(r.companyId)) ? { id: r.companyId, name: names.companies.get(r.companyId) ?? '—' } : null;
    return {
      id: r.id,
      title: r.title,
      type: { id: r.type.id, label: r.type.label, tone: r.type.tone as EventTone },
      startsAt: r.startsAt.toISOString(),
      endsAt: r.endsAt.toISOString(),
      timezone: r.timezone as TimeZone,
      status: r.status as EventStatus,
      location: r.location,
      meetingUrl: r.meetingUrl,
      program: r.programId ? { id: r.programId, name: names.programs.get(r.programId) ?? '—' } : null,
      company,
      conflict,
      rescheduled: r.rescheduled > 0,
      canManage: this.canManage(scope, r),
    };
  }

  /** People and companies an event ties up, for overlap checks. */
  private ties(e: { responsibleId: string | null; companyId: string | null; participants: { userId: string | null; companyId: string | null }[] }) {
    return {
      users: uniq([e.responsibleId, ...e.participants.map((p) => p.userId)].filter((x): x is string => !!x)),
      companies: uniq([e.companyId, ...e.participants.map((p) => p.companyId)].filter((x): x is string => !!x)),
    };
  }

  /** Ids of scheduled events among `rows` that overlap another scheduled event sharing a person or company (any visibility). */
  private async conflictedIds(rows: EventRow[], from: Date, to: Date): Promise<Set<string>> {
    const live = rows.filter((r) => r.status === 'scheduled');
    if (!live.length) return new Set();
    const pool = await this.prisma.client.calendarEvent.findMany({
      where: { status: 'scheduled', startsAt: { lt: new Date(to.getTime() + CALENDAR_LIMITS.durationDaysMax * DAY) }, endsAt: { gt: new Date(from.getTime() - CALENDAR_LIMITS.durationDaysMax * DAY) } },
      include: { participants: true },
    });
    const tied = pool.map((p) => ({ p, t: this.ties(p) }));
    const out = new Set<string>();
    for (const r of live) {
      const t = this.ties(r);
      if (!t.users.length && !t.companies.length) continue;
      const hit = tied.some(({ p, t: o }) => p.id !== r.id && p.startsAt < r.endsAt && p.endsAt > r.startsAt && (o.users.some((u) => t.users.includes(u)) || o.companies.some((c) => t.companies.includes(c))));
      if (hit) out.add(r.id);
    }
    return out;
  }

  /** Live events overlapping [s, e) that share one of these people or companies. */
  private async overlapping(scope: CalendarScope, s: Date, e: Date, users: string[], companies: string[], except?: string): Promise<EventConflictView[]> {
    if (!users.length && !companies.length) return [];
    const rows = await this.prisma.client.calendarEvent.findMany({
      where: {
        status: 'scheduled',
        ...(except ? { id: { not: except } } : {}),
        startsAt: { lt: e },
        endsAt: { gt: s },
        OR: [
          ...(users.length ? [{ responsibleId: { in: users } }, { participants: { some: { userId: { in: users } } } }] : []),
          ...(companies.length ? [{ companyId: { in: companies } }, { participants: { some: { companyId: { in: companies } } } }] : []),
        ],
      },
      include: { participants: true },
      orderBy: { startsAt: 'asc' },
      take: 20,
    });
    const visible = new Set((await this.prisma.client.calendarEvent.findMany({ where: { AND: [this.visible(scope), { id: { in: rows.map((r) => r.id) } }] }, select: { id: true } })).map((r) => r.id));
    const [names, memberships] = await Promise.all([this.names({ userIds: users, companyIds: companies }), this.companies.membershipsFor(users)]);
    const own = scope.kind === 'member' ? new Set(scope.companyIds) : null;
    // A company never learns the names of other companies' people.
    const shownUser = (u: string) => !own || !memberships.get(u) || own.has(memberships.get(u)!.id);
    return rows.map((r) => {
      const t = this.ties(r);
      const shared = [
        ...t.users.filter((u) => users.includes(u) && shownUser(u)).map((u) => names.users.get(u) ?? '—'),
        ...t.companies.filter((c) => companies.includes(c) && (!own || own.has(c))).map((c) => names.companies.get(c) ?? '—'),
      ];
      // An event the viewer may not open is shown only as busy time.
      return visible.has(r.id)
        ? { id: r.id, title: r.title, startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString(), timezone: r.timezone as TimeZone, shared }
        : { id: '', title: 'رویدادی که به آن دسترسی ندارید', startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString(), timezone: r.timezone as TimeZone, shared };
    });
  }

  async detail(scope: CalendarScope, id: string): Promise<CalendarEventDetail> {
    const r = await this.prisma.client.calendarEvent.findFirst({ where: { AND: [this.visible(scope), { id }] }, include: { type: true, participants: true, changes: { orderBy: { createdAt: 'desc' } } } });
    if (!r) throw new NotFoundException('این رویداد پیدا نشد یا به آن دسترسی ندارید.');
    const people = r.participants.filter((p) => p.userId).map((p) => p.userId!);
    const invited = r.participants.filter((p) => p.companyId).map((p) => p.companyId!);
    const ties = this.ties(r);
    const [names, memberships, staff, conflicts] = await Promise.all([
      this.names({ programIds: [r.programId], companyIds: [r.companyId, ...invited], userIds: [r.organizerId, r.responsibleId, ...people, ...r.changes.map((c) => c.userId)] }),
      this.companies.membershipsFor(people),
      r.programId ? this.programs.staffOf([r.programId]) : Promise.resolve([]),
      r.status === 'scheduled' && (scope.kind !== 'member' || this.canManage(scope, r)) ? this.overlapping(scope, r.startsAt, r.endsAt, ties.users, ties.companies, r.id) : Promise.resolve([]),
    ]);
    const own = scope.kind === 'member' ? new Set(scope.companyIds) : null;
    const roleOf = (userId: string) => {
      const company = memberships.get(userId);
      if (company) return own ? MEMBER_LABEL : `${MEMBER_LABEL} · ${company.name}`;
      const roles = uniq(staff.filter((s) => s.userId === userId).map((s) => PROGRAM_STAFF_LABELS[s.role as ProgramStaffRole]?.one ?? s.role));
      return roles.length ? roles.join('، ') : ADMIN_LABEL;
    };
    // A company sees staff and its own members; other companies' people and names stay hidden (spec §7.1).
    const shownPeople = people.filter((u) => !own || !memberships.get(u) || own.has(memberships.get(u)!.id));
    const shownCompanies = invited.filter((c) => !own || own.has(c));
    const ref = (id: string | null): NamedRef | null => (id ? { id, name: names.users.get(id) ?? '—' } : null);
    return {
      ...this.item(scope, r, conflicts.length > 0, names),
      ...(r.type.key === 'class' && r.coverFileId ? { coverFileId: r.coverFileId } : {}),
      description: r.description,
      notes: own ? '' : r.notes,
      relatedLabel: r.relatedLabel,
      organizer: ref(r.organizerId)!,
      responsible: ref(r.responsibleId),
      participants: { people: shownPeople.map((u) => ({ id: u, name: names.users.get(u) ?? '—', role: roleOf(u) })), companies: shownCompanies.map((c) => ({ id: c, name: names.companies.get(c) ?? '—' })) },
      conflicts,
      history: r.changes.map((c) => {
        const d = (c.data ?? {}) as { details?: EventChangeDetail[] };
        return { at: c.createdAt.toISOString(), by: names.users.get(c.userId) ?? '—', kind: c.kind as EventChangeKind, details: own ? (d.details ?? []).filter((x) => !MEMBER_HIDDEN_DETAILS.has(x.label)) : (d.details ?? []), reason: c.reason };
      }),
      cancelReason: r.cancelReason,
      version: r.version,
      participantIds: shownPeople,
      companyIds: shownCompanies,
      typeId: r.typeId,
    };
  }

  // ─── Form options and validation ──────────────────────────────────────────

  async options(scope: CalendarScope): Promise<EventFormOptions> {
    if (scope.kind === 'member') return this.memberOptions(scope);
    const programIds = this.scopePrograms(scope);
    const [types, programs, companies, staff, admins] = await Promise.all([
      this.types(),
      scope.kind === 'admin' ? this.programs.options() : this.programs.titles(programIds ?? []).then((m) => [...m].map(([id, title]) => ({ id, title }))),
      // Mentors, evaluators and council members plan staff-only events; sessions with companies come from coaches, admins and (6.4) mentorship requests.
      scope.kind === 'staff' ? Promise.resolve([] as { id: string; name: string; programIds: string[] }[]) : this.companies.enrolled(programIds),
      this.programs.staffOf(programIds),
      scope.kind === 'admin' ? this.access.userIdsWithRole('admin') : Promise.resolve([] as string[]),
    ]);
    const members = await this.companies.members(companies.map((c) => c.id));
    const [staffPeople, basics] = await Promise.all([this.staffPeople(staff), this.users.basics([...members.map((m) => m.userId), ...admins])]);
    const programsOf = new Map(companies.map((c) => [c.id, c.programIds]));
    const seen = new Set(staffPeople.map((p) => p.id));
    const people: EventFormOptions['people'] = staffPeople.map((p) => ({ id: p.id, name: p.name, role: p.role, companyId: null, programIds: p.programIds }));
    for (const a of admins) {
      if (seen.has(a) || !basics.get(a)?.active) continue;
      seen.add(a);
      people.push({ id: a, name: basics.get(a)!.fullName, role: ADMIN_LABEL, companyId: null, programIds: [] });
    }
    for (const m of members) {
      if (seen.has(m.userId) || !basics.get(m.userId)?.active) continue;
      seen.add(m.userId);
      people.push({ id: m.userId, name: basics.get(m.userId)!.fullName, role: MEMBER_LABEL, companyId: m.companyId, programIds: programsOf.get(m.companyId) ?? [] });
    }
    return {
      types: types.filter((t) => !t.archived),
      programs: programs.map((p) => ({ id: p.id, name: p.title })),
      companies,
      people,
      programRequired: scope.kind !== 'admin',
    };
  }

  /** A company plans its own events: its own members and the coaches of its program (P-48). */
  private async memberOptions(scope: Extract<CalendarScope, { kind: 'member' }>): Promise<EventFormOptions> {
    const [types, titles, enrolled, staff, members] = await Promise.all([
      this.types(),
      this.programs.titles(scope.programIds),
      this.companies.enrolled(scope.programIds),
      this.programs.staffOf(scope.programIds),
      this.companies.members(scope.companyIds),
    ]);
    const coaches = await this.staffPeople(staff.filter((s) => s.role === 'coach'));
    const basics = await this.users.basics(members.map((m) => m.userId));
    const companies = enrolled.filter((c) => scope.companyIds.includes(c.id));
    const people: EventFormOptions['people'] = coaches.map((p) => ({ id: p.id, name: p.name, role: p.role, companyId: null, programIds: p.programIds }));
    for (const m of members) {
      if (!basics.get(m.userId)?.active || people.some((p) => p.id === m.userId)) continue;
      people.push({ id: m.userId, name: basics.get(m.userId)!.fullName, role: MEMBER_LABEL, companyId: m.companyId, programIds: scope.programIds });
    }
    return {
      types: types.filter((t) => !t.archived),
      programs: [...titles].map(([id, name]) => ({ id, name })),
      companies,
      people,
      programRequired: true,
    };
  }

  /** Checks an input against what this scope may plan; returns the field errors (empty = fine). */
  private async check(scope: CalendarScope, input: EventInput, currentTypeId: string | null): Promise<Record<string, string>> {
    const errors: Record<string, string> = {};
    const opts = await this.options(scope);
    const type = (await this.types()).find((t) => t.id === input.typeId);
    if (!type || (type.archived && type.id !== currentTypeId)) errors.typeId = 'این نوع رویداد در دسترس نیست.';
    if (input.coverFileId) {
      if (type?.key !== 'class' || scope.kind !== 'admin' || !scope.manage) errors.coverFileId = 'تصویر شاخص فقط برای کلاس آموزشی و توسط مدیر مجاز است.';
      else await validateFeaturedImage(this.prisma, input.coverFileId);
    }
    if (input.programId && !opts.programs.some((p) => p.id === input.programId)) errors.programId = 'این برنامه در دسترس شما نیست.';
    if (!input.programId && opts.programRequired) errors.programId = 'برنامه‌ی رویداد را انتخاب کنید.';
    const inProgram = (programIds: string[]) => !input.programId || programIds.includes(input.programId);
    const company = input.companyId ? opts.companies.find((c) => c.id === input.companyId) : null;
    if (input.companyId && (!company || !inProgram(company.programIds))) errors.companyId = 'این شرکت در برنامه‌ی انتخاب‌شده نیست.';
    for (const c of input.companyIds) {
      const x = opts.companies.find((o) => o.id === c);
      if (!x || !inProgram(x.programIds)) errors.companyIds = 'یکی از شرکت‌های دعوت‌شده در این برنامه نیست.';
    }
    const companies = new Set([input.companyId, ...input.companyIds].filter(Boolean));
    const person = (id: string) => opts.people.find((p) => p.id === id);
    for (const u of input.participantIds) {
      const p = person(u);
      if (!p) errors.participantIds = 'یکی از شرکت‌کنندگان در دسترس نیست.';
      else if (p.companyId && !companies.has(p.companyId)) errors.participantIds = 'عضو شرکت فقط وقتی دعوت می‌شود که شرکتش در رویداد باشد.';
      else if (!p.companyId && p.programIds.length && !inProgram(p.programIds) && p.role !== ADMIN_LABEL) errors.participantIds = 'یکی از شرکت‌کنندگان در کادر این برنامه نیست.';
    }
    if (scope.kind === 'member') {
      if (!input.companyId || !scope.companyIds.includes(input.companyId)) errors.companyId = 'رویداد شرکت باید به شرکت خودتان مربوط باشد.';
      if (input.responsibleId) errors.responsibleId = 'مسئول رویداد را کوچ یا مدیر تعیین می‌کند.';
    }
    if (input.responsibleId && !errors.responsibleId) {
      const p = person(input.responsibleId);
      if (!p || p.companyId) errors.responsibleId = 'مسئول رویداد باید از کادر برنامه یا مدیران باشد.';
      else if (p.programIds.length && !inProgram(p.programIds) && p.role !== ADMIN_LABEL) errors.responsibleId = 'مسئول در کادر این برنامه نیست.';
    }
    return errors;
  }

  // ─── Writing ───────────────────────────────────────────────────────────────

  async cover(scope: CalendarScope, id: string, res: Response) {
    const event = await this.prisma.client.calendarEvent.findFirst({ where: { AND: [this.visible(scope), { id, type: { key: 'class' } }] }, select: { coverFileId: true } });
    if (!event?.coverFileId) throw new NotFoundException('تصویر پیدا نشد.');
    return streamImage(this.prisma, this.files, event.coverFileId, res);
  }

  async create(scope: CalendarScope, actor: Actor, input: EventInput): Promise<CalendarEventDetail> {
    if (!this.canCreate(scope)) throw new ForbiddenException('اجازه‌ی ساختن رویداد ندارید.');
    const errors = await this.check(scope, input, null);
    if (Object.keys(errors).length) throw new BadRequestException({ message: 'چند مورد را بررسی کنید.', code: 'invalid', fields: errors });
    const s = new Date(input.startsAt);
    const e = new Date(input.endsAt);
    const ties = this.inputTies(input);
    if (!input.acknowledgeConflicts) await this.refuseOnConflict(scope, s, e, ties.users, ties.companies);
    const id = await this.prisma.client.$transaction(async (tx) => {
      const ev = await tx.calendarEvent.create({
        data: { ...this.fields(input), organizerId: actor.id, participants: { create: [...input.participantIds.map((userId) => ({ userId })), ...input.companyIds.map((companyId) => ({ companyId }))] } },
      });
      await tx.eventChange.create({ data: { eventId: ev.id, userId: actor.id, kind: 'created', data: {} } });
      return ev.id;
    });
    await this.after(actor, 'created', id, input, {});
    return this.detail(scope, id);
  }

  /**
   * For other modules' workflows (e.g. a mentorship session): the caller has already checked who may plan it.
   * Same overlap warning, history and audit as the calendar form; `source` links the event back to its record.
   */
  async schedule(actor: Actor, input: Omit<EventInput, 'typeId'> & { typeKey: string }, source: { module: string; id: string }): Promise<string> {
    const type = await this.prisma.client.eventType.findUnique({ where: { key: input.typeKey } });
    if (!type) throw new BadRequestException('نوع رویداد پیدا نشد.');
    const full: EventInput = { ...input, typeId: type.id };
    const ties = this.inputTies(full);
    if (!full.acknowledgeConflicts) await this.refuseOnConflict({ kind: 'admin', userId: actor.id, manage: true }, new Date(full.startsAt), new Date(full.endsAt), ties.users, ties.companies);
    const id = await this.prisma.client.$transaction(async (tx) => {
      const ev = await tx.calendarEvent.create({
        data: { ...this.fields(full), organizerId: actor.id, source: source as unknown as Prisma.InputJsonValue, participants: { create: [...full.participantIds.map((userId) => ({ userId })), ...full.companyIds.map((companyId) => ({ companyId }))] } },
      });
      await tx.eventChange.create({ data: { eventId: ev.id, userId: actor.id, kind: 'created', data: {} } });
      return ev.id;
    });
    await this.after(actor, 'created', id, full, { source });
    return id;
  }

  /** Events another module scheduled for one of its records, oldest first, as this scope sees them. */
  async bySource(scope: CalendarScope, source: { module: string; id: string }): Promise<CalendarEventItem[]> {
    const rows = await this.prisma.client.calendarEvent.findMany({
      where: { AND: [{ source: { path: ['module'], equals: source.module } }, { source: { path: ['id'], equals: source.id } }] },
      include: { type: true, participants: true },
      orderBy: { startsAt: 'asc' },
    });
    const names = await this.names({ programIds: rows.map((r) => r.programId), companyIds: rows.map((r) => r.companyId) });
    return rows.map((r) => this.item(scope, r, false, names));
  }

  async update(scope: CalendarScope, actor: Actor, id: string, input: EventInput): Promise<CalendarEventDetail> {
    const r = await this.managed(scope, id, input.version);
    // Switching out of the educational class type must clear its cover, even for an older client.
    if (r.coverFileId && input.typeId !== r.typeId && input.coverFileId === undefined) input = { ...input, coverFileId: null };
    const errors = await this.check(scope, input, r.typeId);
    if (Object.keys(errors).length) throw new BadRequestException({ message: 'چند مورد را بررسی کنید.', code: 'invalid', fields: errors });
    const s = new Date(input.startsAt);
    const e = new Date(input.endsAt);
    const ties = this.inputTies(input);
    const moved = s.getTime() !== r.startsAt.getTime() || e.getTime() !== r.endsAt.getTime();
    const before = this.ties(r);
    const newPeople = ties.users.some((u) => !before.users.includes(u)) || ties.companies.some((c) => !before.companies.includes(c));
    if (!input.acknowledgeConflicts && (moved || newPeople)) await this.refuseOnConflict(scope, s, e, ties.users, ties.companies, id);
    if (moved && !input.reason) throw new BadRequestException({ message: 'دلیل تغییر زمان را بنویسید.', code: 'invalid', fields: { reason: 'دلیل تغییر زمان لازم است.' } });
    const details = await this.diff(r, input);
    if (!details.length) return this.detail(scope, id);
    const kind: EventChangeKind = moved ? 'rescheduled' : 'updated';
    await this.prisma.client.$transaction(async (tx) => {
      const n = await tx.calendarEvent.updateMany({ where: { id, version: r.version }, data: { ...this.fields(input), version: { increment: 1 }, ...(moved ? { rescheduled: { increment: 1 } } : {}) } });
      if (!n.count) throw this.stale();
      await tx.eventParticipant.deleteMany({ where: { eventId: id } });
      await tx.eventParticipant.createMany({ data: [...input.participantIds.map((userId) => ({ eventId: id, userId })), ...input.companyIds.map((companyId) => ({ eventId: id, companyId }))] });
      await tx.eventChange.create({ data: { eventId: id, userId: actor.id, kind, data: { details } as unknown as Prisma.InputJsonValue, reason: input.reason || null } });
    });
    await this.after(actor, kind, id, input, { details, reason: input.reason || null });
    return this.detail(scope, id);
  }

  async cancel(scope: CalendarScope, actor: Actor, id: string, input: { reason: string; version: number }): Promise<CalendarEventDetail> {
    const r = await this.managed(scope, id, input.version);
    await this.prisma.client.$transaction(async (tx) => {
      const n = await tx.calendarEvent.updateMany({ where: { id, version: r.version }, data: { status: 'cancelled', cancelReason: input.reason, version: { increment: 1 } } });
      if (!n.count) throw this.stale();
      await tx.eventChange.create({ data: { eventId: id, userId: actor.id, kind: 'cancelled', data: {}, reason: input.reason } });
    });
    await this.afterRow(actor, 'cancelled', r, { reason: input.reason });
    return this.detail(scope, id);
  }

  async complete(scope: CalendarScope, actor: Actor, id: string, input: { version: number }): Promise<CalendarEventDetail> {
    const r = await this.managed(scope, id, input.version);
    if (r.startsAt > new Date()) throw new BadRequestException({ message: 'رویدادی که هنوز شروع نشده برگزارشده ثبت نمی‌شود.', code: 'future' });
    await this.prisma.client.$transaction(async (tx) => {
      const n = await tx.calendarEvent.updateMany({ where: { id, version: r.version }, data: { status: 'completed', version: { increment: 1 } } });
      if (!n.count) throw this.stale();
      await tx.eventChange.create({ data: { eventId: id, userId: actor.id, kind: 'completed', data: {} } });
    });
    await this.afterRow(actor, 'completed', r, {});
    return this.detail(scope, id);
  }

  private stale() {
    return new ConflictException({ message: 'این رویداد در همین فاصله تغییر کرده است. صفحه را دوباره باز کنید.', code: 'stale' });
  }

  private async managed(scope: CalendarScope, id: string, version: number | null) {
    const r = await this.prisma.client.calendarEvent.findFirst({ where: { AND: [this.visible(scope), { id }] }, include: { type: true, participants: true } });
    if (!r) throw new NotFoundException('این رویداد پیدا نشد یا به آن دسترسی ندارید.');
    if (r.status !== 'scheduled') throw new BadRequestException({ message: r.status === 'cancelled' ? 'رویداد لغوشده تغییر نمی‌کند.' : 'رویداد برگزارشده تغییر نمی‌کند.', code: 'closed' });
    if (!this.canManage(scope, r)) throw new ForbiddenException('دیدن این رویداد اجازه‌ی تغییرش را نمی‌دهد؛ فقط برگزارکننده، مسئول یا مدیر تغییرش می‌دهند.');
    if (version !== null && version !== r.version) throw this.stale();
    return r;
  }

  private inputTies(input: EventInput) {
    return { users: uniq([input.responsibleId, ...input.participantIds].filter((x): x is string => !!x)), companies: uniq([input.companyId, ...input.companyIds].filter((x): x is string => !!x)) };
  }

  private async refuseOnConflict(scope: CalendarScope, s: Date, e: Date, users: string[], companies: string[], except?: string) {
    const conflicts = await this.overlapping(scope, s, e, users, companies, except);
    if (conflicts.length) throw new ConflictException({ code: 'conflict', message: 'این زمان با رویدادهای دیگر هم‌پوشانی دارد.', conflicts });
  }

  private fields(input: EventInput) {
    return {
      title: input.title,
      ...(input.coverFileId !== undefined ? { coverFileId: input.coverFileId } : {}),
      description: input.description,
      typeId: input.typeId,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      timezone: input.timezone,
      location: input.location,
      meetingUrl: input.meetingUrl,
      programId: input.programId,
      companyId: input.companyId,
      responsibleId: input.responsibleId,
      relatedLabel: input.relatedLabel,
      notes: input.notes,
    };
  }

  /** Readable before/after of what an edit changes (names resolved now, so history stays readable later). */
  private async diff(r: EventRow, input: EventInput): Promise<EventChangeDetail[]> {
    const beforeUsers = r.participants.filter((p) => p.userId).map((p) => p.userId!);
    const beforeCompanies = r.participants.filter((p) => p.companyId).map((p) => p.companyId!);
    const [names, types] = await Promise.all([
      this.names({ programIds: [r.programId, input.programId], companyIds: [r.companyId, input.companyId, ...beforeCompanies, ...input.companyIds], userIds: [r.responsibleId, input.responsibleId, ...beforeUsers, ...input.participantIds] }),
      this.types(),
    ]);
    const out: EventChangeDetail[] = [];
    const add = (label: string, a: string, b: string) => {
      if (a !== b) out.push({ label, before: a || '—', after: b || '—' });
    };
    const list = (xs: string[], m: Map<string, string>) => xs.map((x) => m.get(x) ?? '—').sort().join('، ');
    add('عنوان', r.title, input.title);
    if (input.coverFileId !== undefined && input.coverFileId !== r.coverFileId) out.push({ label: 'تصویر شاخص', before: r.coverFileId ? 'دارای تصویر' : '—', after: input.coverFileId ? 'تصویر جدید' : '—' });
    add('نوع', r.type.label, types.find((t) => t.id === input.typeId)?.label ?? '—');
    const time = (s: Date | string, e: Date | string) => `${new Date(s).toISOString()}|${new Date(e).toISOString()}`;
    if (time(r.startsAt, r.endsAt) !== time(input.startsAt, input.endsAt)) out.push({ label: 'زمان', before: time(r.startsAt, r.endsAt), after: time(input.startsAt, input.endsAt), time: true });
    add('منطقه‌ی زمانی', r.timezone, input.timezone);
    add('مکان', r.location, input.location);
    add('نشانی جلسه‌ی آنلاین', r.meetingUrl ?? '', input.meetingUrl ?? '');
    add('برنامه', r.programId ? (names.programs.get(r.programId) ?? '—') : '', input.programId ? (names.programs.get(input.programId) ?? '—') : '');
    add('شرکت', r.companyId ? (names.companies.get(r.companyId) ?? '—') : '', input.companyId ? (names.companies.get(input.companyId) ?? '—') : '');
    add('مسئول', r.responsibleId ? (names.users.get(r.responsibleId) ?? '—') : '', input.responsibleId ? (names.users.get(input.responsibleId) ?? '—') : '');
    add('شرکت‌کنندگان', list(beforeUsers, names.users), list(input.participantIds, names.users));
    add('شرکت‌های دعوت‌شده', list(beforeCompanies, names.companies), list(input.companyIds, names.companies));
    add('مورد مرتبط', r.relatedLabel, input.relatedLabel);
    add('شرح', short(r.description), short(input.description));
    add('یادداشت', short(r.notes), short(input.notes));
    return out;
  }

  private async after(actor: Actor, kind: EventChangeKind, id: string, input: EventInput, data: object) {
    const t = this.inputTies(input);
    await this.audit.record({ actorId: actor.id, action: `event.${kind}`, entityType: 'calendar_event', entityId: id, ip: actor.ip, data: { title: input.title, startsAt: input.startsAt, endsAt: input.endsAt, ...data } });
    await this.emit({ kind, eventId: id, title: input.title, actorId: actor.id, userIds: t.users, companyIds: t.companies });
  }

  private async afterRow(actor: Actor, kind: EventChangeKind, r: EventRow, data: object) {
    const t = this.ties(r);
    await this.audit.record({ actorId: actor.id, action: `event.${kind}`, entityType: 'calendar_event', entityId: r.id, ip: actor.ip, data: { title: r.title, ...data } });
    await this.emit({ kind, eventId: r.id, title: r.title, actorId: actor.id, userIds: t.users, companyIds: t.companies });
  }

  private async emit(change: CalendarChange) {
    if (change.kind !== 'completed') {
      await this.events.publish({ type: `event.${change.kind}`, actorId: change.actorId, audience: { userIds: change.userIds, companyIds: change.companyIds }, ref: { kind: 'event', id: change.eventId }, subject: change.title });
    }
    for (const l of this.listeners) {
      try {
        await l(change);
      } catch {
        // A listener failing (e.g. a notification channel) never undoes a saved change.
      }
    }
  }
}
