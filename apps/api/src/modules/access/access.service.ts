import { ForbiddenException, Injectable } from '@nestjs/common';
import { PRIVILEGED_ROLES, type AssignableRole } from '@radar/contracts';
import {
  ADMIN_PERMISSIONS,
  DEFAULT_PREFERENCES,
  type AdminPermission,
  type LifecyclePosition,
  type Me,
  type Role,
  type WorkspaceKey,
  type WorkspaceNavigation,
} from '@radar/contracts';
import type { Prisma } from '@radar/db';
import { PrismaService } from '../../core/prisma.service.js';
import { RegistryService } from '../registry/registry.service.js';
import { buildNavigation, canEnterWorkspace, effectiveAdminPermissions, workspacesFor, type AccessContext, hasAdminPermission } from './capability-engine.js';

interface CompanyEnrollment {
  enrollmentId: string;
  programId: string;
  programTitle: string;
  position: LifecyclePosition;
}

function positionOf(level: string, subStatus: string): LifecyclePosition {
  if (level === 'accepted') return subStatus === 'graduated' ? 'graduated' : 'participant';
  if (level === 'applicant') return 'applicant';
  return 'registered';
}

const POSITION_RANK: Record<LifecyclePosition, number> = { registered: 0, applicant: 1, graduated: 2, participant: 3 };

/** Loads everything the capability engine needs for a user. The engine itself stays pure. */
@Injectable()
export class AccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: RegistryService,
  ) {}

  /** Grants a platform-wide role. Public so sign-up can give a new user the company role. */
  async grantRole(tx: Prisma.TransactionClient, userId: string, role: Role) {
    await tx.roleAssignment.create({ data: { userId, role, scopeType: 'platform' } });
  }

  /** Throws 403 unless the user holds the admin permission. */
  async require(userId: string, perm: AdminPermission): Promise<void> {
    if (!(await this.can(userId, perm))) throw new ForbiddenException('برای این کار مجوز ندارید.');
  }

  async effectivePermissions(userId: string): Promise<AdminPermission[]> {
    const { ctx } = await this.context(userId);
    return effectiveAdminPermissions(ctx);
  }

  /** Recovery restrictions depend on the role even if the owner opted out of MFA. */
  async isAdministrator(userId: string): Promise<boolean> {
    return !!(await this.prisma.client.roleAssignment.findFirst({
      where: { userId, role: { in: [...PRIVILEGED_ROLES] } },
      select: { id: true },
    }));
  }

  async requiresMfa(userId: string): Promise<boolean> {
    return !!(await this.prisma.client.roleAssignment.findFirst({
      where: { userId, role: { in: [...PRIVILEGED_ROLES] }, user: { adminMfaEnabled: true } },
      select: { id: true },
    }));
  }

  /** Platform roles and permission profiles of several users at once (for lists). */
  async rolesAndProfiles(userIds: string[]) {
    const [roles, grants] = await Promise.all([
      this.prisma.client.roleAssignment.findMany({ where: { userId: { in: userIds } }, select: { userId: true, role: true } }),
      this.prisma.client.adminPermissionGrant.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, profile: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const out = new Map<string, { roles: Role[]; profiles: { id: string; name: string }[] }>(userIds.map((id) => [id, { roles: [], profiles: [] }]));
    for (const r of roles) if (!out.get(r.userId)!.roles.includes(r.role as Role)) out.get(r.userId)!.roles.push(r.role as Role);
    for (const g of grants) out.get(g.userId)!.profiles.push(g.profile);
    return out;
  }

  /** Active admins who hold an admin permission (through a profile) and every active super admin; e.g. support agents. */
  async userIdsWithPermission(perm: AdminPermission): Promise<string[]> {
    const [grants, supers] = await Promise.all([
      this.prisma.client.adminPermissionGrant.findMany({ where: { profile: { permissions: { has: perm } }, user: { status: 'active', roles: { some: { role: 'admin' } } } }, select: { userId: true } }),
      this.prisma.client.roleAssignment.findMany({ where: { role: 'super_admin', user: { status: 'active' } }, select: { userId: true } }),
    ]);
    return [...new Set([...grants, ...supers].map((r) => r.userId))];
  }

  async userIdsWithRole(role: Role): Promise<string[]> {
    const rows = await this.prisma.client.roleAssignment.findMany({ where: { role }, select: { userId: true }, distinct: ['userId'] });
    return rows.map((r) => r.userId);
  }

  /**
   * Sets the assignable platform roles, keeping the company role (it follows company membership).
   * Losing the admin role also drops the user's permission profiles.
   */
  async replaceRoles(tx: Prisma.TransactionClient, userId: string, roles: readonly AssignableRole[]) {
    const current = await tx.roleAssignment.findMany({ where: { userId, scopeType: 'platform' }, select: { id: true, role: true } });
    const keep = new Set<Role>([...roles, 'company_member']);
    const drop = current.filter((r) => !keep.has(r.role as Role));
    if (drop.length) await tx.roleAssignment.deleteMany({ where: { id: { in: drop.map((r) => r.id) } } });
    const have = new Set(current.map((r) => r.role as Role));
    for (const role of roles) if (!have.has(role)) await tx.roleAssignment.create({ data: { userId, role, scopeType: 'platform' } });
    // A previous opt-out must not carry over to a future admin appointment.
    if (current.some(r => PRIVILEGED_ROLES.includes(r.role as Role)) && !roles.some(r => PRIVILEGED_ROLES.includes(r))) {
      await tx.user.update({ where: { id: userId }, data: { adminMfaEnabled: true } });
    }
    if (!roles.some((r) => PRIVILEGED_ROLES.includes(r))) await tx.adminPermissionGrant.deleteMany({ where: { userId } });
  }

  async countProfiles(ids: readonly string[]): Promise<number> {
    return this.prisma.client.permissionProfile.count({ where: { id: { in: [...ids] } } });
  }

  async replaceProfiles(tx: Prisma.TransactionClient, userId: string, profileIds: readonly string[]) {
    await tx.adminPermissionGrant.deleteMany({ where: { userId, profileId: { notIn: [...profileIds] } } });
    for (const profileId of profileIds) {
      await tx.adminPermissionGrant.upsert({ where: { userId_profileId: { userId, profileId } }, create: { userId, profileId }, update: {} });
    }
  }

  private async loadUser(userId: string) {
    return this.prisma.client.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        roles: true,
        preference: true,
        permissionGrants: { include: { profile: true } },
        companyMembers: {
          where: { inviteStatus: 'active' },
          include: { company: { include: { enrollments: { include: { program: { select: { title: true } } } } } } },
        },
      },
    });
  }

  /**
   * The enrollment the company workspace shows. With several programs, the most advanced active one
   * (a program switcher arrives with multi-program companies).
   */
  private currentEnrollment(user: Awaited<ReturnType<AccessService['loadUser']>>): CompanyEnrollment | null {
    const member = user.companyMembers[0];
    if (!member) return null;
    const live = member.company.enrollments
      .filter((e) => e.subStatus !== 'rejected' && e.subStatus !== 'withdrawn')
      .map((e) => ({
        enrollmentId: e.id,
        programId: e.programId,
        programTitle: e.program.title,
        position: positionOf(e.level, e.subStatus),
        updatedAt: e.updatedAt,
      }))
      .sort((a, b) => POSITION_RANK[b.position] - POSITION_RANK[a.position] || b.updatedAt.getTime() - a.updatedAt.getTime());
    return live[0] ?? null;
  }

  async context(userId: string, ws?: WorkspaceKey) {
    const user = await this.loadUser(userId);
    const roles = new Set<Role>(user.roles.map((r) => r.role as Role));
    const adminPermissions = new Set<AdminPermission>(
      user.permissionGrants
        .flatMap((g) => g.profile.permissions)
        .filter((p): p is AdminPermission => (ADMIN_PERMISSIONS as readonly string[]).includes(p)),
    );
    const enrollment = this.currentEnrollment(user);
    const ctx: AccessContext = {
      roles,
      adminPermissions,
      lifecycle: enrollment?.position ?? (roles.has('company_member') ? 'registered' : null),
      disabledModules: ws ? await this.registry.disabledModules(ws, enrollment?.programId ?? null) : new Set(),
    };
    return { user, ctx, enrollment };
  }

  /** Public service for other modules: does the user hold this admin permission (manage implies view)? */
  async can(userId: string, perm: AdminPermission): Promise<boolean> {
    const { ctx } = await this.context(userId);
    return hasAdminPermission(ctx, perm);
  }

  async me(userId: string): Promise<Me> {
    const { user, ctx } = await this.context(userId);
    const p = user.preference;
    const company = user.companyMembers[0]?.company;
    return {
      id: user.id,
      fullName: user.fullName,
      mobile: user.mobile,
      roles: [...ctx.roles],
      workspaces: workspacesFor(ctx),
      company: company ? { id: company.id, name: company.name } : null,
      adminPermissions: effectiveAdminPermissions(ctx),
      preferences: p
        ? { theme: p.theme, density: p.density, fontSize: p.fontSize, sidebarCollapsed: p.sidebarCollapsed, calendar: p.calendar }
        : DEFAULT_PREFERENCES,
    };
  }

  async navigation(userId: string, ws: WorkspaceKey): Promise<WorkspaceNavigation> {
    const { ctx, enrollment } = await this.context(userId, ws);
    if (!canEnterWorkspace(ctx, ws)) throw new ForbiddenException('به این فضای کاری دسترسی ندارید.');
    return {
      workspace: ws,
      items: buildNavigation(this.registry.registry, ws, ctx),
      lifecycle: ws === 'company' ? ctx.lifecycle : null,
      program: ws === 'company' && enrollment ? { id: enrollment.programId, title: enrollment.programTitle } : null,
    };
  }
}
