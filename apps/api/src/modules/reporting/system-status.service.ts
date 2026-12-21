import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { IntegrationView, SecretPresence, SystemStatusView } from '@radar/contracts';
import { APP_CONFIG, type AppConfig } from '../../core/config.js';
import { AccessService } from '../access/access.service.js';
import { BackupService } from '../backup/backup.service.js';
import { FinanceAdminService } from '../finance/finance-admin.service.js';
import { SmsSender } from '../identity/sms.adapter.js';
import { EmailSender } from '../notifications/email.adapter.js';

const STARTED_AT = new Date();
const presence = (names: string[]): SecretPresence[] => names.map((name) => ({ name, set: !!process.env[name]?.trim() }));
const fa = (n: number) => n.toLocaleString('fa-IR');

/**
 * Admin › Reports & system › System settings and integrations (Admin §10.6; 7.3f, P-68). Read-only and
 * system.manage only. Secrets are reported by name and presence; their values never leave the server.
 */
@Injectable()
export class SystemStatusService {
  constructor(
    private readonly access: AccessService,
    private readonly sms: SmsSender,
    private readonly email: EmailSender,
    private readonly finance: FinanceAdminService,
    private readonly backup: BackupService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async view(userId: string): Promise<SystemStatusView> {
    if (!(await this.access.can(userId, 'system.manage'))) throw new ForbiddenException('دیدن تنظیمات سیستم مجوز «مدیریت سیستم» می‌خواهد.');
    const [gateway, backup] = await Promise.all([this.finance.gateway(), this.backup.status()]);
    const prod = this.config.env === 'production';
    const sms = this.sms.describe();
    const email = this.email.describe();
    const files = this.config.files;

    const integrations: IntegrationView[] = [
      {
        key: 'sms',
        title: 'پیامک',
        status: sms.live ? 'ready' : prod ? 'missing' : 'test',
        provider: sms.provider,
        detail: sms.live ? 'تنظیمات ارسال کد ورود و ثبت‌نام با پیامک کامل است؛ تحویل واقعی نیاز به آزمون دارد.' : 'ارسال واقعی پیامک فعال نیست؛ در محیط اصلی کد ورود در لاگ ثبت نمی‌شود.',
        configuredIn: 'env',
        manage: null,
        secrets: presence(sms.secrets),
      },
      {
        key: 'email',
        title: 'ایمیل',
        status: email.live ? 'ready' : 'missing',
        provider: email.provider,
        detail: email.live ? 'اعلان‌هایی که مدیر برایشان ایمیل را روشن کرده با ایمیل هم فرستاده می‌شوند.' : 'هنوز سرویس ایمیل انتخاب نشده است؛ نسخه‌ی ایمیلی اعلان‌ها فرستاده نمی‌شود و در سابقه‌ی ارسال «فرستاده نشد» ثبت می‌شود.',
        configuredIn: 'env',
        manage: null,
        secrets: [],
      },
      {
        key: 'payment',
        title: 'درگاه پرداخت',
        status: gateway.value.provider === 'test' ? (this.config.payments.testGatewayAllowed ? 'test' : 'missing') : 'ready',
        provider: gateway.value.provider === 'test' ? 'درگاه آزمایشی (بدون جابه‌جایی پول)' : gateway.value.provider,
        detail: this.config.payments.testGatewayAllowed
          ? 'پرداخت‌ها با درگاه آزمایشی شبیه‌سازی می‌شوند. ارائه‌دهنده‌ی واقعی پس از انتخاب در تنظیمات مالی فعال می‌شود.'
          : 'درگاه آزمایشی در محیط اصلی بسته است و ارائه‌دهنده‌ی واقعی هنوز وصل نشده؛ پرداخت آنلاین ممکن نیست.',
        configuredIn: 'panel',
        manage: 'finance-settings',
        secrets: [],
      },
      files.driver === 's3'
        ? {
            key: 'files',
            title: 'ذخیره‌ی فایل',
            status: 'ready',
            provider: 'فضای ذخیره‌ی S3',
            detail: 'فایل‌ها در فضای ذخیره‌ی سازگار با S3 نگه داشته می‌شوند.',
            configuredIn: 'env',
            manage: null,
            secrets: presence(['FILES_S3_BUCKET', 'FILES_S3_ACCESS_KEY_ID', 'FILES_S3_SECRET_ACCESS_KEY']),
          }
        : {
            key: 'files',
            title: 'ذخیره‌ی فایل',
            status: process.env.FILES_DIR?.trim() ? 'ready' : prod ? 'missing' : 'test',
            provider: 'دیسک سرور',
            detail: 'فایل‌ها در پوشه‌ای روی دیسک سرور نگه داشته می‌شوند؛ در محیط اصلی این پوشه باید حجم ماندگار باشد.',
            configuredIn: 'env',
            manage: null,
            secrets: presence(['FILES_DIR']),
          },
      {
        key: 'backup',
        title: 'پشتیبان‌گیری',
        status: !backup.schedulerOn || !backup.dailyEnabled ? 'off' : backup.dirFromEnv ? 'ready' : 'test',
        provider: 'پوشه‌ی پشتیبان سرور',
        detail: backup.schedulerOn && backup.dailyEnabled
          ? `روزانه ساعت ${fa(backup.hour)} به وقت تهران؛ ${fa(backup.keep)} نسخه‌ی آخر نگه داشته می‌شود.`
          : 'پشتیبان خودکار روزانه خاموش است؛ پشتیبان دستی همچنان ممکن است.',
        configuredIn: 'panel',
        manage: 'backup',
        secrets: presence(['BACKUP_DIR']),
      },
    ];

    return {
      general: {
        env: this.config.env,
        timezone: 'Asia/Tehran',
        calendar: 'هجری شمسی',
        currency: 'ذخیره به ریال، نمایش به تومان',
        webOrigin: this.config.webOrigin,
        version: process.env.APP_VERSION?.trim() || null,
        schemaVersion: backup.schemaVersion || null,
        startedAt: STARTED_AT.toISOString(),
      },
      integrations,
    };
  }
}
