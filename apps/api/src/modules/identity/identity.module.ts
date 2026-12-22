import { Module } from '@nestjs/common';
import { UsersImportTarget } from './import-target.js';
import { AccessModule } from '../access/access.module.js';
import { CompaniesModule } from '../companies/companies.service.js';
import { AuthController } from './auth.controller.js';
import { PasswordService } from './password.service.js';
import { OtpService } from './otp.service.js';
import { RegistrationService } from './registration.service.js';
import { UserDirectoryService } from './user-directory.service.js';
import { UsersAdminController } from './users-admin.controller.js';
import { UsersAdminService } from './users-admin.service.js';
import { SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';
import { createSmsSender, SmsSender } from './sms.adapter.js';
import { APP_CONFIG, type AppConfig } from '../../core/config.js';

@Module({
  imports: [AccessModule, CompaniesModule],
  controllers: [AuthController, UsersAdminController],
  // Real SMS is selected explicitly from server-side environment configuration.
  providers: [OtpService, PasswordService, RegistrationService, UsersAdminService, UsersImportTarget, UserDirectoryService, SessionService, SessionGuard, { provide: SmsSender, inject: [APP_CONFIG], useFactory: (config: AppConfig) => createSmsSender(config) }],
  exports: [SessionService, SessionGuard, UserDirectoryService, SmsSender],
})
export class IdentityModule {}
