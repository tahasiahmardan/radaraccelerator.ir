import { Controller, Get, Injectable, Module, NotFoundException, Param, Query } from '@nestjs/common';
import {
  EMPTY_PROGRAM_PUBLIC_INFO,
  featuredImageUrl,
  programPublicInfoSchema,
  type PublicProgram,
  type PublicProgramDetail,
  type ProgramStatus,
  type PublicProgramStatus,
} from '@radar/contracts';
import { Public } from '../../core/http.js';
import { PrismaService } from '../../core/prisma.service.js';
import { AccessModule } from '../access/access.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { ProgramsAdminController } from './programs-admin.controller.js';
import { ProgramsAdminService } from './programs-admin.service.js';
import { ProgramsDashboardWidget } from './dashboard-widget.js';

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Visitors see upcoming and ongoing programs; completed ones stay visible as a record. Drafts and archived never. */
const CURRENT: PublicProgramStatus[] = ['upcoming', 'ongoing'];
const ALL: PublicProgramStatus[] = ['upcoming', 'ongoing', 'completed'];

type ProgramRow = {
  id: string;
  slug: string | null;
  title: string;
  summary: string | null;
  status: string;
  startsOn: Date | null;
  endsOn: Date | null;
  applyFrom: Date | null;
  applyUntil: Date | null;
  capacity: number | null;
  publicInfo: unknown;
  coverFileId?: string | null;
};

/** Public service of the programs module. */
@Injectable()
export class ProgramsService {
  constructor(private readonly prisma: PrismaService) {}

  private toPublic(p: ProgramRow, now: Date): PublicProgram {
    return {
      id: p.id,
      path: p.slug ?? p.id,
      title: p.title,
      ...(p.coverFileId ? { coverImageUrl: featuredImageUrl(p.coverFileId) } : {}),
      summary: p.summary,
      status: p.status as PublicProgramStatus,
      startsOn: day(p.startsOn),
      endsOn: day(p.endsOn),
      applyFrom: p.applyFrom?.toISOString() ?? null,
      applyUntil: p.applyUntil?.toISOString() ?? null,
      capacity: p.capacity,
      applicationOpen: p.status !== 'completed' && !!p.applyUntil && p.applyUntil > now && (!p.applyFrom || p.applyFrom <= now),
    };
  }

  /** Title, status and staff of one program, for modules that configure things inside it. */
  async adminSummary(id: string): Promise<{ id: string; title: string; status: string; staff: { userId: string; role: string }[] } | null> {
    const p = await this.prisma.client.program.findUnique({ where: { id }, include: { staff: true } });
    return p ? { id: p.id, title: p.title, status: p.status, staff: p.staff.map((s) => ({ userId: s.userId, role: s.staffRole })) } : null;
  }

  /** Programs (id, title) where this user is on the staff in the given role (D-06: a coach sees only these). */
  async staffPrograms(userId: string, role: 'coach' | 'mentor' | 'evaluator' | 'council' | 'admin'): Promise<{ id: string; title: string }[]> {
    const rows = await this.prisma.client.programStaff.findMany({ where: { userId, staffRole: role }, include: { program: { select: { id: true, title: true, createdAt: true } } } });
    return rows.map((r) => r.program).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map((p) => ({ id: p.id, title: p.title }));
  }

  /** Staff of these programs (null = every program), one row per program and role. */
  async staffOf(programIds: string[] | null): Promise<{ userId: string; programId: string; role: string }[]> {
    if (programIds && !programIds.length) return [];
    const rows = await this.prisma.client.programStaff.findMany({ where: programIds ? { programId: { in: programIds } } : {}, select: { userId: true, programId: true, staffRole: true } });
    return rows.map((r) => ({ userId: r.userId, programId: r.programId, role: r.staffRole }));
  }

  /** Titles of several programs; archived included (history must stay readable). */
  async titles(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows = await this.prisma.client.program.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, title: true } });
    return new Map(rows.map((r) => [r.id, r.title]));
  }

  /** Dates and public path of one program, for the company workspace. */
  async brief(id: string): Promise<{ id: string; title: string; path: string; startsOn: string | null; endsOn: string | null; applyUntil: string | null } | null> {
    const p = await this.prisma.client.program.findUnique({ where: { id }, select: { id: true, title: true, slug: true, startsOn: true, endsOn: true, applyUntil: true } });
    return p ? { id: p.id, title: p.title, path: p.slug ?? p.id, startsOn: day(p.startsOn), endsOn: day(p.endsOn), applyUntil: p.applyUntil?.toISOString() ?? null } : null;
  }

  /** Application window of one program, any status (a closed call must still show on an old draft). */
  async applicationWindow(id: string, now = new Date()): Promise<{ id: string; title: string; path: string; applyUntil: string | null; applicationOpen: boolean } | null> {
    const p = await this.prisma.client.program.findUnique({ where: { id } });
    if (!p) return null;
    const pub = this.toPublic(p, now);
    return { id: p.id, title: p.title, path: pub.path, applyUntil: pub.applyUntil, applicationOpen: (ALL as readonly string[]).includes(p.status) && pub.applicationOpen };
  }

  /** Programs in the given states, for dashboards (8.2a). */
  async withStatus(statuses: ProgramStatus[]): Promise<{ id: string; title: string; status: ProgramStatus }[]> {
    return this.prisma.client.program.findMany({ where: { status: { in: statuses } }, select: { id: true, title: true, status: true }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  /** Every program for filters, newest first. */
  async options(): Promise<{ id: string; title: string }[]> {
    return this.prisma.client.program.findMany({ select: { id: true, title: true }, orderBy: { createdAt: 'desc' }, take: 200 });
  }

  /** Each program's fee (P-20), for the finance module's pricing overview. */
  async prices(): Promise<{ id: string; title: string; priceIrr: number | null }[]> {
    const rows = await this.prisma.client.program.findMany({ select: { id: true, title: true, priceIrr: true }, orderBy: { createdAt: 'desc' }, take: 200 });
    return rows.map((r) => ({ id: r.id, title: r.title, priceIrr: r.priceIrr === null ? null : Number(r.priceIrr) }));
  }

  async publicPrograms(scope: 'current' | 'all' = 'current', now = new Date()): Promise<PublicProgram[]> {
    const rows = await this.prisma.client.program.findMany({
      where: { status: { in: scope === 'all' ? ALL : CURRENT } },
      orderBy: [{ applyUntil: { sort: 'asc', nulls: 'last' } }, { startsOn: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      take: scope === 'all' ? 60 : 12,
    });
    const list = rows.map((p) => this.toPublic(p, now));
    // Open calls first, then upcoming, ongoing, completed.
    const rank = (p: PublicProgram) => (p.applicationOpen ? 0 : ALL.indexOf(p.status) + 1);
    return list.sort((a, b) => rank(a) - rank(b));
  }

  /** By slug, or by id for programs without one. Null for drafts, archived or unknown programs. */
  async publicProgram(path: string, now = new Date()): Promise<PublicProgramDetail | null> {
    const or = [{ slug: path }, ...(UUID.test(path) ? [{ id: path }] : [])];
    const p = await this.prisma.client.program.findFirst({ where: { OR: or, status: { in: ALL } } });
    if (!p) return null;
    // Stored info is re-validated; anything that no longer matches the schema is left out rather than shown half-broken.
    const info = programPublicInfoSchema.safeParse(p.publicInfo ?? EMPTY_PROGRAM_PUBLIC_INFO);
    return { ...this.toPublic(p, now), ...(info.success ? info.data : EMPTY_PROGRAM_PUBLIC_INFO) };
  }
}

@Controller('programs')
export class ProgramsController {
  constructor(private readonly programs: ProgramsService) {}

  /** `?scope=all` adds completed programs (the public programs page); the default is what the home page shows. */
  @Public()
  @Get('public')
  list(@Query('scope') scope?: string): Promise<PublicProgram[]> {
    return this.programs.publicPrograms(scope === 'all' ? 'all' : 'current');
  }

  @Public()
  @Get('public/:path')
  async one(@Param('path') path: string): Promise<PublicProgramDetail> {
    const p = await this.programs.publicProgram(path);
    if (!p) throw new NotFoundException('این برنامه پیدا نشد.');
    return p;
  }
}

@Module({
  imports: [AccessModule, IdentityModule],
  controllers: [ProgramsController, ProgramsAdminController],
  providers: [ProgramsService, ProgramsAdminService, ProgramsDashboardWidget],
  exports: [ProgramsService],
})
export class ProgramsModule {}
