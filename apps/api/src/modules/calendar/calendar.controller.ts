import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post, Put, Query, Req, Res } from '@nestjs/common';
import {
  calendarQuerySchema,
  eventCancelSchema,
  eventCompleteSchema,
  eventInputSchema,
  eventTypeInputSchema,
  type CalendarEventDetail,
  type CalendarEventItem,
  type CalendarView,
  type EventFormOptions,
  type EventTypeView,
  meetingActionStatusSchema,
  meetingRecordSaveSchema,
  type MeetingRecordState,
  type MeetingRecordsView,
} from '@radar/contracts';
import type { Response } from 'express';
import type { z } from 'zod';
import { clientIp, CurrentUser, type RadarRequest, type SessionUser } from '../../core/http.js';
import { AccessService } from '../access/access.service.js';
import { RequireCapability } from '../access/capability.guard.js';
import { CompaniesService } from '../companies/companies.service.js';
import { ProgramsService } from '../programs/programs.module.js';
import { CalendarService, type CalendarScope } from './calendar.service.js';
import { MeetingRecordsService } from './meeting-records.service.js';

const actor = (user: SessionUser, req: RadarRequest) => ({ id: user.id, ip: clientIp(req) });

/** Builds the viewer's scope from their role in the workspace they call from (P-47). */
@Injectable()
export class CalendarScopes {
  constructor(
    private readonly access: AccessService,
    private readonly programs: ProgramsService,
    private readonly companies: CompaniesService,
  ) {}

  async admin(userId: string): Promise<CalendarScope> {
    return { kind: 'admin', userId, manage: await this.access.can(userId, 'programs.manage') };
  }

  async coach(userId: string): Promise<CalendarScope> {
    return { kind: 'coach', userId, programIds: (await this.programs.staffPrograms(userId, 'coach')).map((p) => p.id) };
  }

  /** Mentors, evaluators and council members: the programs they serve in under these roles. */
  async staff(userId: string, roles: ('mentor' | 'evaluator' | 'council')[]): Promise<CalendarScope> {
    const lists = await Promise.all(roles.map((r) => this.programs.staffPrograms(userId, r)));
    return { kind: 'staff', userId, programIds: [...new Set(lists.flat().map((p) => p.id))] };
  }

  /** Company member: their company and current program; planning only while «ارتباطات و منتورینگ» is active (participant). */
  async member(userId: string): Promise<CalendarScope> {
    const [{ enrollment }, nav, companies] = await Promise.all([this.access.context(userId, 'company'), this.access.navigation(userId, 'company'), this.companies.membershipsFor([userId])]);
    const company = companies.get(userId);
    const state = nav.items.find((i) => i.key === 'company.communication')?.state;
    return { kind: 'member', userId, companyIds: company ? [company.id] : [], programIds: enrollment ? [enrollment.programId] : [], write: state === 'active' };
  }
}

/**
 * Admin › Programs & activities › Calendar (Admin §4.3 F, §11.2; calendar spec §7.5). Reading needs
 * programs.view (the nav capability); creating and changing events or types needs programs.manage.
 */
@Controller('admin/calendar')
@RequireCapability('admin.programs')
export class AdminCalendarController {
  constructor(
    private readonly calendar: CalendarService,
    private readonly scopes: CalendarScopes,
    private readonly access: AccessService,
    private readonly records_: MeetingRecordsService,
  ) {}

  @Get()
  async view(@CurrentUser() user: SessionUser, @Query({ schema: calendarQuerySchema }) q: z.output<typeof calendarQuerySchema>): Promise<CalendarView> {
    return this.calendar.view(await this.scopes.admin(user.id), q);
  }

  @Get('options')
  async options(@CurrentUser() user: SessionUser): Promise<EventFormOptions> {
    return this.calendar.options(await this.scopes.admin(user.id));
  }

  @Get('types')
  types(): Promise<EventTypeView[]> {
    return this.calendar.types();
  }

  @Post('types')
  async createType(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: eventTypeInputSchema }) body: z.output<typeof eventTypeInputSchema>): Promise<EventTypeView[]> {
    await this.access.require(user.id, 'programs.manage');
    return this.calendar.createType(actor(user, req), body);
  }

  @Put('types/:id')
  async updateType(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: eventTypeInputSchema }) body: z.output<typeof eventTypeInputSchema>): Promise<EventTypeView[]> {
    await this.access.require(user.id, 'programs.manage');
    return this.calendar.updateType(actor(user, req), id, body);
  }

  @Get('events/:id')
  async detail(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string): Promise<CalendarEventDetail> {
    return this.calendar.detail(await this.scopes.admin(user.id), id);
  }

  @Get('events/:id/cover')
  async cover(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    return this.calendar.cover(await this.scopes.admin(user.id), id, res);
  }

  @Post('events')
  async create(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: eventInputSchema }) body: z.output<typeof eventInputSchema>): Promise<CalendarEventDetail> {
    return this.calendar.create(await this.scopes.admin(user.id), actor(user, req), body);
  }

  @Put('events/:id')
  async update(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: eventInputSchema }) body: z.output<typeof eventInputSchema>): Promise<CalendarEventDetail> {
    return this.calendar.update(await this.scopes.admin(user.id), actor(user, req), id, body);
  }

  @Post('events/:id/cancel')
  @HttpCode(200)
  async cancel(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: eventCancelSchema }) body: z.output<typeof eventCancelSchema>): Promise<CalendarEventDetail> {
    return this.calendar.cancel(await this.scopes.admin(user.id), actor(user, req), id, body);
  }

  @Post('events/:id/complete')
  @HttpCode(200)
  async complete(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: eventCompleteSchema }) body: z.output<typeof eventCompleteSchema>): Promise<CalendarEventDetail> {
    return this.calendar.complete(await this.scopes.admin(user.id), actor(user, req), id, body);
  }

  // Meeting records (6.4d, P-52): who may write is decided by MeetingRecordsService from the scope.
  @Get('records')
  async records(@CurrentUser() user: SessionUser): Promise<MeetingRecordsView> {
    return this.records_.list(await this.scopes.admin(user.id));
  }

  @Get('events/:id/record')
  async record(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string): Promise<MeetingRecordState> {
    return this.records_.state(await this.scopes.admin(user.id), id);
  }

  @Put('events/:id/record')
  async saveRecord(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: meetingRecordSaveSchema }) body: z.output<typeof meetingRecordSaveSchema>): Promise<MeetingRecordState> {
    return this.records_.save(await this.scopes.admin(user.id), actor(user, req), id, body);
  }

  @Post('events/:id/record/actions/:actionId')
  @HttpCode(200)
  async action(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Param('actionId', ParseUUIDPipe) actionId: string, @Body({ schema: meetingActionStatusSchema }) body: z.output<typeof meetingActionStatusSchema>): Promise<MeetingRecordState> {
    return this.records_.setActionDone(await this.scopes.admin(user.id), actor(user, req), id, actionId, body.done);
  }

}

/**
 * The same event routes for every workspace that is not admin; each subclass says which capability opens it
 * and whose scope it reads with. Seeing an event never means being able to change it (spec §8).
 */
@Injectable()
abstract class WorkspaceCalendar {
  constructor(
    protected readonly calendar: CalendarService,
    protected readonly scopes: CalendarScopes,
    protected readonly records_: MeetingRecordsService,
  ) {}

  protected abstract scope(userId: string): Promise<CalendarScope>;

  @Get()
  async view(@CurrentUser() user: SessionUser, @Query({ schema: calendarQuerySchema }) q: z.output<typeof calendarQuerySchema>): Promise<CalendarView> {
    return this.calendar.view(await this.scope(user.id), q);
  }

  @Get('upcoming')
  async upcoming(@CurrentUser() user: SessionUser): Promise<CalendarEventItem[]> {
    return this.calendar.upcoming(await this.scope(user.id));
  }

  @Get('options')
  async options(@CurrentUser() user: SessionUser): Promise<EventFormOptions> {
    return this.calendar.options(await this.scope(user.id));
  }

  @Get('events/:id')
  async detail(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string): Promise<CalendarEventDetail> {
    return this.calendar.detail(await this.scope(user.id), id);
  }

  @Get('events/:id/cover')
  async cover(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    return this.calendar.cover(await this.scope(user.id), id, res);
  }

  @Post('events')
  async create(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: eventInputSchema }) body: z.output<typeof eventInputSchema>): Promise<CalendarEventDetail> {
    return this.calendar.create(await this.scope(user.id), actor(user, req), body);
  }

  @Put('events/:id')
  async update(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: eventInputSchema }) body: z.output<typeof eventInputSchema>): Promise<CalendarEventDetail> {
    return this.calendar.update(await this.scope(user.id), actor(user, req), id, body);
  }

  @Post('events/:id/cancel')
  @HttpCode(200)
  async cancel(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: eventCancelSchema }) body: z.output<typeof eventCancelSchema>): Promise<CalendarEventDetail> {
    return this.calendar.cancel(await this.scope(user.id), actor(user, req), id, body);
  }

  @Post('events/:id/complete')
  @HttpCode(200)
  async complete(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: eventCompleteSchema }) body: z.output<typeof eventCompleteSchema>): Promise<CalendarEventDetail> {
    return this.calendar.complete(await this.scope(user.id), actor(user, req), id, body);
  }

  // Meeting records (6.4d, P-52): who may write is decided by MeetingRecordsService from the scope.
  @Get('records')
  async records(@CurrentUser() user: SessionUser): Promise<MeetingRecordsView> {
    return this.records_.list(await this.scope(user.id));
  }

  @Get('events/:id/record')
  async record(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string): Promise<MeetingRecordState> {
    return this.records_.state(await this.scope(user.id), id);
  }

  @Put('events/:id/record')
  async saveRecord(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: meetingRecordSaveSchema }) body: z.output<typeof meetingRecordSaveSchema>): Promise<MeetingRecordState> {
    return this.records_.save(await this.scope(user.id), actor(user, req), id, body);
  }

  @Post('events/:id/record/actions/:actionId')
  @HttpCode(200)
  async action(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Param('actionId', ParseUUIDPipe) actionId: string, @Body({ schema: meetingActionStatusSchema }) body: z.output<typeof meetingActionStatusSchema>): Promise<MeetingRecordState> {
    return this.records_.setActionDone(await this.scope(user.id), actor(user, req), id, actionId, body.done);
  }

}

/** Coach › Meetings & coordination › Calendar (Coach §3.5 A; calendar spec §7.2). */
@Controller('coach/calendar')
@RequireCapability('coach.meetings')
export class CoachCalendarController extends WorkspaceCalendar {
  protected scope(userId: string) {
    return this.scopes.coach(userId);
  }
}

/**
 * Mentor & evaluator calendar (Mentor §3.3; calendar spec §7.3). Mentors and evaluators share the workspace, so it opens
 * with the dashboard capability; mentors find it under «منتورینگ و جلسات», evaluators from their dashboard (P-48).
 */
@Controller('mentor/calendar')
@RequireCapability('mentor.dashboard')
export class MentorCalendarController extends WorkspaceCalendar {
  protected scope(userId: string) {
    return this.scopes.staff(userId, ['mentor', 'evaluator']);
  }
}

/** Strategic council calendar (calendar spec §7.4), opened from the council dashboard; no extra module (P-48). */
@Controller('council/calendar')
@RequireCapability('council.dashboard')
export class CouncilCalendarController extends WorkspaceCalendar {
  protected scope(userId: string) {
    return this.scopes.staff(userId, ['council']);
  }
}

/**
 * Company › Communication & mentoring › Meetings (Company §13.5 E; calendar spec §7.1). Applicants and
 * graduates read (limited); participants also plan their own company's events.
 */
@Controller('workspace/company/calendar')
@RequireCapability('company.communication', 'limited')
export class CompanyCalendarController extends WorkspaceCalendar {
  protected scope(userId: string) {
    return this.scopes.member(userId);
  }
}
