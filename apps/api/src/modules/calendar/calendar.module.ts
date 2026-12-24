import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { CalendarReportSource } from './report-source.js';
import { AccelerationModule } from '../acceleration/acceleration.module.js';
import { AccessModule } from '../access/access.module.js';
import { CompaniesModule } from '../companies/companies.service.js';
import { IdentityModule } from '../identity/identity.module.js';
import { ProgramsModule } from '../programs/programs.module.js';
import { AdminCalendarController, CalendarScopes, CoachCalendarController, CompanyCalendarController, CouncilCalendarController, MentorCalendarController } from './calendar.controller.js';
import { CalendarService } from './calendar.service.js';
import { MeetingRecordsService } from './meeting-records.service.js';
import { CalendarDashboardWidget } from './dashboard-widget.js';

/** Unified calendar (6.3, P-47): one event store for every workspace. Other modules schedule through CalendarService. */
@Module({
  imports: [FilesModule, AccessModule, ProgramsModule, IdentityModule, CompaniesModule, AccelerationModule],
  controllers: [AdminCalendarController, CoachCalendarController, MentorCalendarController, CouncilCalendarController, CompanyCalendarController],
  providers: [CalendarService, CalendarScopes, MeetingRecordsService, CalendarReportSource, CalendarDashboardWidget],
  exports: [CalendarService],
})
export class CalendarModule {}
