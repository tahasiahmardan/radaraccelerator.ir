import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ADMIN_USERS_PAGE_SIZE,
  PRIVILEGED_ROLES,
  toAsciiDigits,
  normalizeMobile,
  isDemoLoginId,
  type ActivityEntry,
  type AdminUserDetail,
  type AdminUserPage,
  type AdminUserRow,
  type AssignableRole,
  type Role,
  type UserQuery,
  type UserStatus,
} from '@radar/contracts';
import { Prisma } from '@radar/db';
import { PrismaService } from '../../core/prisma.service.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CompaniesService } from '../companies/companies.service.js';
import { SessionService } from './session.service.js';
import { hashPassword } from './password.service.js';

type Actor = { id: string; ip: string | null };

const FORBIDDEN = 'برای این کار مجوز ندارید.';

/**
 * Users & Access Management (Admin spec §5). Identity owns accounts; roles and permission profiles
 * belong to the access module and company membership to companies, reached only through their services.
 * Every rule is checked here, in the backend; the interface only mirrors it.
 */
@Injectable()
export class UsersAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly companies: CompaniesService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async list(query: UserQuery): Promise<AdminUserPage> {
    const where: Prisma.UserWhereInput = {};
    if (query.status !== 'all') where.status = query.status;
    if (query.role !== 'all') where.id = { in: await this.access.userIdsWithRole(query.role) };
    const q = query.q.trim();
    if (q) {
      const digits = toAsciiDigits(q).replace(/[\s\-()+]/g, '');
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        ...(/^\d{3,}$/.test(digits) ? [{ mobile: { contains: digits.replace(/^98/, '0') } }] : []),
      ];
    }
    const admins = new Set([...(await this.access.userIdsWithRole('admin')), ...(await this.access.userIdsWithRole('super_admin'))]);
    const [total, users, all] = await Promise.all([
      this.prisma.client.user.count({ where }),
      this.prisma.client.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * ADMIN_USERS_PAGE_SIZE,
        take: ADMIN_USERS_PAGE_SIZE,
      }),
      this.prisma.client.user.count(),
    ]);
    return { items: await this.rows(users), total, page: query.page, pageSize: ADMIN_USERS_PAGE_SIZE, counts: { all, admins: admins.size } };
  }

  async detail(id: string): Promise<AdminUserDetail> {
    const user = await this.prisma.client.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('این کاربر وجود ندارد.');
    const [row] = await this.rows([user]);
    const log = await this.audit.forUser(id);
    const actorIds = [...new Set(log.map((l) => l.actorId).filter((a): a is string => !!a))];
    const actors = new Map((await this.prisma.client.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } })).map((a) => [a.id, a]));
    const activity: ActivityEntry[] = log.map((l) => ({
      id: l.id,
      at: l.at.toISOString(),
      action: l.action,
      actor: l.actorId ? (actors.get(l.actorId) ?? null) : null,
      onThisUser: l.entityType === 'user' && l.entityId === id && l.actorId !== id,
      data: l.data,
    }));
    return { ...row!, permissions: await this.access.effectivePermissions(id), activity };
  }

  async create(actor: Actor, input: { fullName: string; mobile: string; email: string | null; roles: AssignableRole[]; adminMfaEnabled?: boolean }): Promise<AdminUserDetail> {
    await this.access.require(actor.id, 'users.manage');
    await this.checkRoleChange(actor.id, [], input.roles);
    const admin = input.roles.some(role => PRIVILEGED_ROLES.includes(role));
    if (!admin && input.adminMfaEnabled !== undefined) throw new BadRequestException('این تنظیم فقط برای مدیران است.');
    const adminMfaEnabled = input.adminMfaEnabled ?? true;
    const exists = await this.prisma.client.user.findUnique({ where: { mobile: input.mobile }, select: { id: true } });
    if (exists) throw this.mobileTaken();
    let id: string;
    try {
      id = await this.prisma.client.$transaction(async (tx) => {
        const user = await tx.user.create({ data: { fullName: input.fullName, mobile: input.mobile, email: input.email, adminMfaEnabled }, select: { id: true } });
        await this.access.replaceRoles(tx, user.id, input.roles);
        return user.id;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw this.mobileTaken();
      throw e;
    }
    await this.audit.record({ actorId: actor.id, action: 'user.created', entityType: 'user', entityId: id, ip: actor.ip, data: { fullName: input.fullName, mobile: input.mobile, roles: input.roles, ...(admin ? { adminMfaEnabled } : {}) } });
    return this.detail(id);
  }

  async update(actor: Actor, id: string, input: { fullName: string; email: string | null }): Promise<AdminUserDetail> {
    await this.access.require(actor.id, 'users.manage');
    const before = await this.target(id);
    await this.guardPrivilegedTarget(actor.id, id);
    await this.prisma.client.user.update({ where: { id }, data: input });
    await this.audit.record({
      actorId: actor.id, action: 'user.updated', entityType: 'user', entityId: id, ip: actor.ip,
      data: { before: { fullName: before.fullName, email: before.email }, after: input },
    });
    return this.detail(id);
  }

  async setStatus(actor: Actor, id: string, status: UserStatus): Promise<AdminUserDetail> {
    await this.access.require(actor.id, 'users.manage');
    if (id === actor.id) throw new BadRequestException('وضعیت حساب خودتان را نمی‌توانید تغییر دهید.');
    const before = await this.target(id);
    await this.guardPrivilegedTarget(actor.id, id);
    if (status === 'active' && before.mobile.startsWith('demo-user-') && !normalizeMobile(before.mobile)) {
      throw new BadRequestException('حساب نمایشی فقط از مسیر تعیین رمز آزمایشی قابل فعال‌سازی است.');
    }
    if (before.status === status) return this.detail(id);
    if (status !== 'active') await this.guardLastSuperAdmin(id);
    await this.prisma.client.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { status } });
      if (status !== 'active') await this.sessions.revokeAll(id, tx);
    });
    await this.audit.record({ actorId: actor.id, action: 'user.status_changed', entityType: 'user', entityId: id, ip: actor.ip, data: { before: before.status, after: status } });
    return this.detail(id);
  }

  /** Only a signed-in real super administrator can activate/rotate a known demo credential. */
  async setDemoPassword(actor: Actor, id: string, password: string): Promise<{ ok: true }> {
    await this.access.require(actor.id, 'users.permissions');
    const admin = await this.prisma.client.user.findUnique({ where: { id: actor.id }, select: {
      mobile: true, status: true, roles: { select: { role: true } },
    } });
    if (!admin || admin.status !== 'active' || !normalizeMobile(admin.mobile) || !admin.roles.some(r => r.role === 'super_admin')) {
      throw new ForbiddenException('فقط مدیر ارشد واقعی می‌تواند رمز آزمایشی تعیین کند.');
    }
    const target = await this.target(id);
    if (!isDemoLoginId(target.mobile) || target.status === 'archived' || await this.access.isAdministrator(id)) {
      throw new BadRequestException('برای این حساب امکان ورود آزمایشی وجود ندارد.');
    }
    const hash = await hashPassword(password);
    await this.prisma.client.$transaction(async tx => {
      const updated = await tx.user.updateMany({
        where: { id, mobile: target.mobile, status: { not: 'archived' }, roles: { none: { role: { in: [...PRIVILEGED_ROLES] } } } },
        data: { status: 'active' },
      });
      if (updated.count !== 1) throw new ConflictException('وضعیت حساب تغییر کرده؛ دوباره تلاش کنید.');
      await tx.passwordCredential.upsert({ where: { userId: id }, create: { userId: id, hash }, update: { hash } });
      await this.sessions.revokeAll(id, tx);
      await tx.auditLog.create({ data: {
        actorId: actor.id, action: 'user.demo_password_set', entityType: 'user', entityId: id, ip: actor.ip,
      } });
    });
    return { ok: true };
  }

  async setRoles(actor: Actor, id: string, roles: AssignableRole[]): Promise<AdminUserDetail> {
    await this.access.require(actor.id, 'users.manage');
    if (id === actor.id) throw new BadRequestException('نقش‌های خودتان را نمی‌توانید تغییر دهید.');
    const target = await this.target(id);
    if (isDemoLoginId(target.mobile) && roles.some(r => PRIVILEGED_ROLES.includes(r))) throw new BadRequestException('حساب آزمایشی رمزی نمی‌تواند نقش مدیریتی داشته باشد.');
    const current = (await this.access.rolesAndProfiles([id])).get(id)!.roles;
    await this.checkRoleChange(actor.id, current, roles);
    const next = [...new Set(roles)];
    if (current.includes('super_admin') && !next.includes('super_admin')) await this.guardLastSuperAdmin(id);
    if (!next.length && !current.includes('company_member')) throw new BadRequestException('حساب بدون نقش به هیچ فضای کاری راه ندارد. اگر نباید وارد شود، آن را غیرفعال کنید.');
    await this.prisma.client.$transaction((tx) => this.access.replaceRoles(tx, id, next));
    const after = (await this.access.rolesAndProfiles([id])).get(id)!.roles;
    await this.audit.record({ actorId: actor.id, action: 'user.roles_changed', entityType: 'user', entityId: id, ip: actor.ip, data: { before: current, after } });
    return this.detail(id);
  }

  async setProfiles(actor: Actor, id: string, profileIds: string[]): Promise<AdminUserDetail> {
    await this.access.require(actor.id, 'users.permissions');
    if (id === actor.id) throw new BadRequestException('مجوزهای خودتان را نمی‌توانید تغییر دهید.');
    await this.target(id);
    const { roles, profiles } = (await this.access.rolesAndProfiles([id])).get(id)!;
    if (!roles.includes('admin')) throw new BadRequestException('پروفایل مجوز فقط به کاربری با نقش «مدیر» داده می‌شود.');
    const unique = [...new Set(profileIds)];
    const found = await this.access.countProfiles(unique);
    if (found !== unique.length) throw new BadRequestException('یکی از پروفایل‌های انتخاب‌شده وجود ندارد.');
    await this.prisma.client.$transaction((tx) => this.access.replaceProfiles(tx, id, unique));
    const after = (await this.access.rolesAndProfiles([id])).get(id)!.profiles;
    await this.audit.record({
      actorId: actor.id, action: 'user.profiles_changed', entityType: 'user', entityId: id, ip: actor.ip,
      data: { before: profiles.map((p) => p.name), after: after.map((p) => p.name) },
    });
    return this.detail(id);
  }

  // ── rules ────────────────────────────────────────────────────────────────

  /** Adding or removing admin needs users.permissions; super admin can be given or taken only by a super admin. */
  private async checkRoleChange(actorId: string, before: readonly Role[], after: readonly Role[]) {
    const changed = (r: Role) => before.includes(r) !== after.includes(r);
    if (PRIVILEGED_ROLES.some(changed)) await this.access.require(actorId, 'users.permissions');
    if (changed('super_admin')) {
      const actorRoles = (await this.access.rolesAndProfiles([actorId])).get(actorId)!.roles;
      if (!actorRoles.includes('super_admin')) throw new ForbiddenException('فقط مدیر کل می‌تواند نقش مدیر کل را بدهد یا بگیرد.');
    }
  }

  /** Changing an admin's account (status, details) needs users.permissions; a super admin's, a super admin. */
  private async guardPrivilegedTarget(actorId: string, targetId: string) {
    const map = await this.access.rolesAndProfiles([actorId, targetId]);
    const target = map.get(targetId)!.roles;
    if (target.includes('super_admin') && !map.get(actorId)!.roles.includes('super_admin')) throw new ForbiddenException('حساب مدیر کل را فقط مدیر کل تغییر می‌دهد.');
    if (target.includes('admin')) await this.access.require(actorId, 'users.permissions');
  }

  private async guardLastSuperAdmin(id: string) {
    const supers = await this.access.userIdsWithRole('super_admin');
    if (!supers.includes(id)) return;
    const active = await this.prisma.client.user.count({ where: { id: { in: supers }, status: 'active' } });
    if (active <= 1) throw new ConflictException('این آخرین مدیر کل فعال است. اول مدیر کل دیگری تعیین کنید.');
  }

  private async target(id: string) {
    const user = await this.prisma.client.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('این کاربر وجود ندارد.');
    return user;
  }

  private mobileTaken() {
    return new ConflictException({ statusCode: 409, message: 'این شماره‌ی موبایل حساب دیگری دارد.', fields: { mobile: 'این شماره‌ی موبایل حساب دیگری دارد.' } });
  }

  private async rows(users: { id: string; fullName: string; mobile: string; email: string | null; status: string; createdAt: Date }[]): Promise<AdminUserRow[]> {
    const ids = users.map((u) => u.id);
    const [access, companies, seen] = await Promise.all([
      this.access.rolesAndProfiles(ids),
      this.companies.membershipsFor(ids),
      this.prisma.client.session.groupBy({ by: ['userId'], where: { userId: { in: ids } }, _max: { lastSeenAt: true } }),
    ]);
    const lastSeen = new Map(seen.map((s) => [s.userId, s._max.lastSeenAt]));
    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      mobile: u.mobile,
      email: u.email,
      status: u.status as UserStatus,
      roles: access.get(u.id)!.roles,
      profiles: access.get(u.id)!.profiles,
      company: companies.get(u.id) ?? null,
      lastSeenAt: lastSeen.get(u.id)?.toISOString() ?? null,
      createdAt: u.createdAt.toISOString(),
    }));
  }
}
