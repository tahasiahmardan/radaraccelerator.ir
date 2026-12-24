import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CoreModule } from './core/core.module.js';
import { Public } from './core/http.js';
import { OriginGuard } from './core/origin.guard.js';
import { PrismaService } from './core/prisma.service.js';
import { AccessModule } from './modules/access/access.module.js';
import { CapabilityGuard } from './modules/access/capability.guard.js';
import { AuditModule } from './modules/audit/audit.service.js';
import { ReportingModule } from './modules/reporting/reporting.module.js';
import { ReportSourcesModule } from './modules/reporting/report-sources.js';
import { FeaturedImagesModule } from './modules/files/featured-images.module.js';
import { BrandingModule } from './modules/branding/branding.module.js';
import { CmsModule } from './modules/cms/cms.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { AccelerationModule } from './modules/acceleration/acceleration.module.js';
import { AdmissionModule } from './modules/admission/admission.module.js';
import { ContentAdminModule } from './modules/cms/content-admin.module.js';
import { CompaniesAdminModule } from './modules/companies/companies-admin.module.js';
import { CompanyWorkspaceModule } from './modules/companies/company-workspace.module.js';
import { FinanceModule } from './modules/finance/finance.module.js';
import { FormsModule } from './modules/forms/forms.module.js';
import { LearningModule } from './modules/learning/learning.module.js';
import { CalendarModule } from './modules/calendar/calendar.module.js';
import { MentorshipModule } from './modules/mentorship/mentorship.module.js';
import { PartnersModule } from './modules/partners/partners.module.js';
import { CrmModule } from './modules/crm/crm.module.js';
import { BackupModule } from './modules/backup/backup.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ProgramsModule } from './modules/programs/programs.module.js';
import { SessionGuard } from './modules/identity/session.guard.js';
import { RegistryModule } from './modules/registry/registry.module.js';
import { SupportModule } from './modules/support/support.module.js';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async health() {
    await this.prisma.client.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}

@Module({
  imports: [CoreModule, AuditModule, ReportSourcesModule, RegistryModule, IdentityModule, AccessModule, BrandingModule, FeaturedImagesModule, CmsModule, ProgramsModule, FormsModule, AdmissionModule, AccelerationModule, LearningModule, CalendarModule, MentorshipModule, PartnersModule, CrmModule, BackupModule, NotificationsModule, FinanceModule, SupportModule, ReportingModule, CompaniesAdminModule, CompanyWorkspaceModule, ContentAdminModule],
  controllers: [HealthController],
  providers: [
    // Order matters: origin check, then session, then module capability.
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useExisting: SessionGuard },
    { provide: APP_GUARD, useExisting: CapabilityGuard },
  ],
})
export class AppModule {}
