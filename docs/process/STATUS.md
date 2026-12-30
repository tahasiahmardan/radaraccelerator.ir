# وضعیت فعلی پروژه

> **هر جلسه‌ی کار (انسان یا هوش مصنوعی) از این فایل شروع می‌شود.** آخرین به‌روزرسانی: 2026-12-28 (تراز نشانگر مسیر صادرات)

## کجا هستیم

> 2026-12-30: مسیر اختیاری ورود یک‌بارهٔ ۱۴ کاربر نمایشی ابتدا غیرفعال، ۴ شرکت، ۴ برنامه و ۸ فرم به Production؛ محتوای سایت و امنیت OTP بدون تغییر. فعال‌سازی پس از پشتیبان با متغیر اختصاصی سرویس API و بررسی لاگ. تعیین رمز اختصاصی برای حساب‌های غیرمدیریتی توسط مدیر ارشد و ورود از /login?demo=1؛ ورود عادی و MFA بدون تغییر.

> نشانگر نارنجی مسیر صادرات در مرکز افقی ریل فیروزه‌ای قرار گرفت؛ حرکت عمودی و عرض قبلی حفظ شد. گام بعد: بررسی آزمون مرورگر و بازبینی ظاهری پیش از ادغام.
> تأکید رنگی اقدام‌های اصلی صفحات عمومی و فرم‌های ورود، حذف فلش عنوان خدمات و کوچک‌سازی آیکن‌های نقشهٔ راه روی شاخهٔ بازبینی؛ نیازمند تأیید مرورگر.

> بازگردانی تغییر رنگ و ظاهر دکمه‌های CTA در شاخهٔ بازبینی: هر هشت فایل تغییر 2d812842 از نسخهٔ 5887e4c8 بازیابی شدند. گام بعد: بررسی CI و تأیید پیش از ادغام. استقرار انجام نشده است.

> مسیر صادرات در خانه: متن تمام قدم‌ها همیشه دیده می‌شود، آیکون با اسکرول فعال می‌شود. ستون و نشانگر یک‌پنجم عرض قبلی‌اند و فاصله‌های دو طرف رابط دو برابر شده‌اند. گام بعد: بازبینی ظاهری توسط مالک پروژه.

> چهار جایگاه لوگو (افقی، عمودی، نوشتاری، نشانه) اکنون در هویت بصری قابل بارگذاری، جایگزینی و حذف هستند؛ مسیرهای نمایش واقعی هدر/فوتر/ورود/پنل و favicon متصل شدند. PNG/JPEG/WebP و SVG ایستا تا ۲ مگابایت؛ SVG با XML parser و فهرست مجاز بررسی می‌شود، محتوای فعال یا منابع خارجی رد می‌شوند. مجوز content.brand، ذخیره پایدار و audit حفظ شدند؛ بدون migration. بررسی طراحی برنامه و دوره: قلم/رنگ/لوگو/کاور اختصاصی ندارد؛ نوع رویداد فقط شش رنگ توکنی دارد. CI نسخه پیشین موفق؛ CI لوگو هنوز تأیید نشده است.

> افزودن قلم سفارشی در هویت بصری: یک فایل WOFF2/WOFF/TTF/OTF حداکثر ۲ مگابایت (قلم عادی یا متغیر)، ذخیره در زیرساخت فایل‌ها و فعال‌سازی روی همه صفحات، امکان بازگشت به وزیرمتن. مجوز content.brand، کنترل نوع فایل از بایت‌ها و مسیر عمومی محدود به فایل فعلی؛ بدون migration. CI این تغییر هنوز تأیید نشده است. بارگذاری لوگو هنوز پیاده‌سازی نشده.

> کاربر موفقیت ورود نسخه Production پس از PR #4 را تایید کرد. سه اصلاح رابط کاربری در شاخه بازبینی: هدر عمومی موبایل (ورود کنار ثبت نام)، حذف توضیح اضافه داشبورد و شمارش معکوس OTP بر مبنای شماره و زمان واقعی. آزمون مرورگر اضافه شده؛ نتیجه CI هنوز تایید نشده است. منطق محدودیت امنیتی API و schema تغییر نکرده‌اند.

> ورود رمزدار PR #3 با CI موفق در main ادغام شد (fe2cca5)؛ طبق گزارش گردو API روی این کامیت، health 200 و ۴۵ migration به‌روز است؛ Web دوباره مستقر شد و پاسخ ۲۰۰ داد. اصلاحات بازبینی کاربر: حداقل رمز ۸، دکمه مستقل چشم و RTL رمز، تأیید کد در مرحله مستقل پیش از تعریف/بازیابی رمز، عدم نمایش مجدد تعیین رمز، و ورود دومرحله‌ای مدیر با هر دو ترتیب. CI اصلاحات منتظر است؛ schema و داده‌های موجود تغییر نمی‌کنند. پس از CI و تایید، استقرار API سپس Web.

> اتصال فراز اس‌ام‌اس در `main` ادغام شد؛ CI کامل موفق بود و طبق گزارش کاربر ارسال OTP واقعی در Production پس از اصلاح نام متغیر پترن موفق است. کاربر هنگام ورود باگ انتقال فوکوس کادرهای کد را گزارش کرد. اصلاح همراه تست مرورگر در main ادغام شده و تست دستی Production موفق بوده است. جهت LTR و ظاهر کادرها تغییر نکرده‌اند.

| مورد | مقدار |
| --- | --- |
| فاز | ۸: آمادگی راه‌اندازی |
| وضعیت | همه‌ی امکانات فاز ۰ تا ۷ ساخته و ادغام شده‌اند (آخرین: PR #43). از فاز ۸، بخش‌های ۸.۱الف تا ۸.۱د ساخته شده‌اند: امنیت، دسترس‌پذیری، تست بار، و راهنمای اجرا و استقرار. داشبورد کامل مدیر هم ساخته شد (۸.۲الف، P-74). خروجی نهایی نسخه‌ی `v1.0.0-rc.1` است. |
| شاخه / PR | `claude/project-thread-wz8ob1` / PR فاز ۸ |
| نقطه‌ی بعدی | ۱) hamed پروژه‌ی گردو را بسازد و staging را طبق `docs/deployment/gerdoo.md` بالا بیاورد. ۲) آزمون با کوچ‌ها و مدیران واقعی روی staging (۸.۱ه). ۳) بستن ورودی‌های باز در `inputs-needed.md`: سرویس پیامک (بدون آن روی Production ورود ممکن نیست)، درگاه، مالیات، مشخصات فروشنده، پشتیبان بیرونی و `ADMIN_MOBILE`. ۴) تگ `v1.0.0` و انتشار روی Production (۸.۲). |
| استقرار | ساخت سرویس `radar-accelerator` در `pnpm install --frozen-lockfile` با خطای `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH` متوقف می‌شد، چون سازنده‌ی سرور با pnpm 9 نصب می‌کند و pnpm 9 بخش `overrides` را از `pnpm-workspace.yaml` نمی‌خواند. `overrides` به `package.json` (`pnpm.overrides`) منتقل شد و نصب با pnpm 9 و 10 آزموده شد. بعد از ادغام، استقرار دوباره اجرا شود. |
| میزبانی | گردو کلاد + radaraccelerator.ir (D-11). Dockerfileها و راهنما آماده‌اند، ولی پروژه‌ی گردو هنوز ساخته نشده است. |

## اسناد راه‌اندازی

- `docs/launch/security-audit.md`: بررسی امنیت (۸.۱الف)
- `docs/launch/accessibility-audit.md`: بررسی دسترس‌پذیری (۸.۱ب)
- `docs/launch/load-test.md` و `loadtest/radar.js`: تست بار (۸.۱ج)
- `docs/launch/runbook.md`: راهنمای اجرا و نگهداری (۸.۱د)
- `docs/deployment/gerdoo.md`: استقرار قدم‌به‌قدم روی گردو (۸.۱د)

## آن‌چه در فاز ۸ ساخته شد

- **داشبورد مدیر (۸.۲الف):** `reporting/dashboard-widgets.ts` (رجیستری)، `reporting/admin-dashboard.service.ts` (`GET /admin/dashboard`، قابلیت `admin.dashboard`)، و یک `dashboard-widget.ts` در هر ماژول. وب: `components/admin/dashboard/view.tsx` و `app/(workspaces)/admin/page.tsx`.

- **امنیت:** آزمون `apps/api/test/route-access.test.ts` تضمین می‌کند هر مسیر API دسترسی‌اش را اعلام کرده باشد. مسیر درخواست اطلاعات کوچ `coach.admission` گرفت. وب سربرگ‌های CSP، HSTS (فقط در production) و Permissions-Policy دارد. API دیگر `X-Powered-By` نمی‌فرستد. `overrides` در `pnpm-workspace.yaml` وابستگی‌ها را به‌روز می‌کند.
- **دسترس‌پذیری:** آزمون `apps/web/e2e/a11y.spec.ts` (پروژه‌ی `a11y`، در CI) همه‌ی صفحه‌های بدون پارامتر را در هر دو تم اسکن می‌کند. تغییرها:
  - رنگ لینک `#0C7685` شد.
  - تقویم ماهانه ردیف‌های ARIA گرفت.
  - ورودی فایل پیوست برچسب گرفت.
  - منوی کناری نام «منوی اصلی» گرفت.
  - عنوان `StatePanel` و عنوان کارت منتورها h2 شدند.
- **راه‌اندازی:** `packages/db/src/baseline.ts` (برند و پروفایل‌های مجوز) و `packages/db/src/bootstrap.ts` (پایه + مدیر ارشد اول از `ADMIN_MOBILE`) در `apps/api/start.sh` اجرا می‌شوند. `pnpm --filter @radar/db bootstrap` هم همین کار را می‌کند.
- **CI:** pg_dump و pg_restore از image `postgres:16-alpine` اجرا می‌شوند. پروژه‌ی Playwright `a11y` کنار `flows` اجرا می‌شود.

## آن‌چه در ۷.۴ج ساخته شد

- قراردادها: `announcementSchema`، `AdminAnnouncementsView`، `CompanyAnnouncementsView`؛ قالب‌های `announcement.published` و `evaluation.requested` (۱۸ رخداد).
- داده: `announcements` و `announcement_recipients` (تغییرناپذیر با trigger). Migration `20261219460000_announcements`.
- API: `AnnouncementsService`، `AdminAnnouncementsController` (`/admin/announcements`)، `CompanyAnnouncementsController` (`/workspace/company/announcements`)؛ `EvaluationsService.requestCurrentStage` که پس از ارسال درخواست، ثبت ارزیابی و ادامه‌ی مرحله‌ی نگه‌داشته‌شده صدا زده می‌شود.
- وب: `components/support/announcement-pages.tsx` و `announcement-form.tsx`؛ زبانه‌ی «اطلاعیه‌ها» در پشتیبانی ادمین و در ارتباطات شرکت.
- تست: «announcements…(P-71)» و بررسی تازه در تست ارزیابی کوچ (P-38)، `e2e/announcements.spec.ts`، تصاویر در `docs/reviews/7.4c/`. اطلاعیه‌های محلی پاک نمی‌شوند (تغییرناپذیرند).

## آن‌چه در ۷.۴ب ساخته شد

- قراردادها: `notificationSettingSchema`، `NotificationSettingsView`، `NotificationHistoryView`، کانال‌ها و وضعیت‌های ارسال؛ گروه `notification` در تاریخچه‌ی فعالیت.
- داده: `notification_settings` و `notification_deliveries`. Migration `20261219440000_notification_settings`.
- API: `NotificationsAdminService` و `NotificationsAdminController` (`/admin/notifications/settings`، `settings/:type`، `history`)؛ `NotificationsService.setting/send`؛ `email.adapter.ts` (`EmailSender`، `LogEmailSender`)؛ `SmsSender.sendText`؛ `UserDirectoryService.channels`.
- وب: `components/support/notification-forms.tsx`، `notification-pages.tsx`، `notification-filter.tsx`؛ زبانه‌ی «اعلان‌ها» در پشتیبانی.
- تست: «admins change wording and channels…(P-70)»، `e2e/notification-settings.spec.ts` (پایانش متن پیش‌فرض را برمی‌گرداند)، تصاویر در `docs/reviews/7.4b/`.

## آن‌چه در ۷.۴الف ساخته شد

- هسته: `core/events.ts` (`DomainEvents`: `publish`، `on`) در `CoreModule`.
- قراردادها (`notifications.ts`): `NOTIFICATION_TEMPLATES` (۱۶ رخداد با متن پیش‌فرض)، `NotificationView`، `NotificationSummary`، `NotificationPage`، `notificationQuerySchema`.
- داده: `notifications.prisma` (`notifications`). Migration `20261219420000_notifications`.
- API: ماژول `notifications` (`NotificationsService.deliver/summary/page/markRead/markAllRead`، `NotificationsController` روی `/me/notifications`، `summary`، `read-all`، `:id/read`). ناشرها: `tasks.service` و `reports.service` (companies)، `evaluations.service` (درخواست اطلاعات)، `admission-decisions.service` (اعلام نتیجه)، `calendar.service` و `support.service` (پل از شنونده‌های قبلی)، `orders.service` و `orders-admin.service` (پرداخت و بازپرداخت).
- وب: `components/notifications/` (`bell.tsx` در `shell.tsx`، `page.tsx`، `page-actions.tsx`، `paths.ts` با `notificationTarget`)؛ مسیر `notifications` در هر پنج فضا.
- تست: «in-app notifications (P-69)»، `e2e/notifications.spec.ts` (پروژه‌ی `crm`)، تصاویر در `docs/reviews/7.4a/`. پاک‌سازی محلی پیش از تصاویر: `delete from notifications`.

## آن‌چه در ۷.۳و ساخته شد

- قراردادها (`system.ts`): `SystemStatusView`، `IntegrationView`، `SecretPresence`، برچسب‌های وضعیت و محیط.
- API: `SystemStatusService` در ماژول reporting (از راه سرویس‌های عمومی `FinanceAdminService.gateway`، `BackupService.status` و `SmsSender.describe`)، مسیر GET `/admin/reports/system`، فقط `system.manage`.
- وب: `components/system/system.tsx`، مسیر `/admin/reports/system`، کارت فعال در گزارش‌ها.
- تست: «system settings and integrations (P-68)» (بررسی می‌کند مقدار کلیدها در پاسخ نباشد)، `e2e/system.spec.ts`، تصاویر در `docs/reviews/7.3f/`.

## آن‌چه در ۷.۳ه ساخته شد

- قراردادها (`backup.ts`): انواع و وضعیت‌ها، `backupSettingsSchema`، `backupRunSchema`، `restoreSchema` (واژه‌ی تأیید `RESTORE_CONFIRM_PHRASE`)، نماهای `BackupRunView`، `RestoreRunView`، `BackupCenterView`. گروه `backup` در تاریخچه‌ی فعالیت.
- داده: `backup.prisma` (`backup_runs`، `restore_runs`، `backup_settings`). Migration `20261219400000_backup`.
- API: ماژول `backup` (`BackupService` با زمان‌بند ۱۰ دقیقه‌ای، `MaintenanceMiddleware`، `BackupController`: GET `/admin/backup`، POST `runs`، PUT `settings`، POST `runs/:id/restore`). `FilesService.exportAll/importMissing` و `FileStorage.exists`. پیکربندی `BACKUP_DIR` و `BACKUP_SCHEDULER`. Dockerfile: `postgresql16-client`. CI نسخه‌ی `pg_dump` را بررسی می‌کند.
- وب: `components/system/backup.tsx` و `backup-forms.tsx`؛ مسیر `/admin/reports/backup`؛ کارت فعال در گزارش‌ها.
- تست: «backup and recovery (P-67)» در تست‌های API (با `BACKUP_DIR` موقت)، `e2e/backup.spec.ts` (پروژه‌ی `crm`؛ بازیابی فقط در تست API اجرا می‌شود)، تصاویر در `docs/reviews/7.3e/`. پوشه‌ی محلی پشتیبان‌ها: `apps/api/.data/backups`.

## آن‌چه در ۷.۳د۲ ساخته شد

- قراردادها (`issues.ts`): `adminIssueQuerySchema`، `AdminIssueRow`، `AdminIssuesView`، `ADMIN_ISSUES_PAGE_SIZE`.
- API: `IssueService.search` و `totals` (acceleration)؛ `CompanyIssuesService.adminList` و `AdminIssuesController` (GET `/admin/issues`، قابلیت `admin.companies`).
- وب: `components/issues/admin-issues.tsx`؛ مسیر `/admin/companies/issues`؛ زبانه‌ی «مشکلات و ریسک‌ها» در `AdminCompaniesTabs`.
- تست: بخش مدیر در تست API «issues and corrective actions (P-55)»، `e2e/admin-issues.spec.ts` (پروژه‌ی `crm`)، تصاویر در `docs/reviews/7.3d2/`.

## آن‌چه در ۷.۳د ساخته شد

- قراردادها (`crm.ts`): دسته‌ها، وضعیت‌ها، نوع ثبت‌ها، `crmRecordSchema`، `crmContactSchema`، `crmEntrySchema`، `crmListQuerySchema`، نماهای `CrmListView` و `CrmRecordView`. گروه `crm` در تاریخچه‌ی فعالیت.
- داده: `crm.prisma` (`crm_records`، `crm_contacts`، `crm_entries`). Migration `20261219380000_crm` با trigger افزودنی‌بودن `crm_entries`. صاحب فایل تازه‌ی `crm` در `FileOwner`.
- API: ماژول `crm` (`CrmService`، `CrmModule`)؛ مسیرهای یکسان زیر `/admin/crm` (قابلیت `admin.companies`) و `/coach/crm` (قابلیت `coach.companies`): فهرست، ساخت، جزئیات، ویرایش (version)، مخاطبان، ثبت تاریخچه، سند (بارگذاری خام) و دریافت فایل.
- وب: `components/crm/` (`paths.ts`، `pages.tsx`، `forms.tsx`)؛ مسیرهای `/admin/companies/crm`، `/new`، `/<id>` و همان‌ها زیر `/coach/companies/crm`؛ زبانه‌ی «CRM داخلی» در شرکت‌های مدیر و کوچ.
- تست: «internal CRM (P-65)» در تست‌های API، `e2e/crm.spec.ts` (پروژه‌ی `crm`)، تصاویر در `docs/reviews/7.3d/`. داده‌ی نمونه با «[آزمایشی]» نام‌گذاری شده و چون تاریخچه حذف‌شدنی نیست، تست به‌جای پاک‌کردن، رابطه‌ی موجود را دوباره به کار می‌برد.

## آن‌چه در ۷.۳ج ساخته شد

- قراردادها (`data-import.ts`): `IMPORT_LIMITS`، تعریف فیلد هدف، وضعیت‌ها، `suggestMapping`، `mappingProblems`، `parseCsv`، `splitList`، `latinDigits`، نماهای `ImportJobView` و `DataCenterView`. تست `data-import.test.ts`.
- داده: `import_jobs`. Migration `20261219360000_import_jobs`. وابستگی تازه‌ی API: `exceljs`.
- API: `ImportTargetRegistry` (کنار `ReportSourceRegistry`)، هدف‌های `identity/import-target.ts` (کاربران) و `partners/import-target.ts` (شرکا)، `reporting/spreadsheet.ts` (خواندن CSV/xlsx، نوشتن xlsx)، `DataImportService`؛ مسیرهای `/admin/reports/data`، `imports` (POST بارگذاری خام)، `imports/template`، `imports/:id`، `:id/mapping`، `:id/commit`، `:id/cancel`، `:id/problems`؛ `builder/export?format=xlsx`.
- وب: `components/system/data.tsx` و `import-forms.tsx`؛ مسیرهای `/admin/reports/data` و `/admin/reports/data/imports/<id>`؛ دکمه‌ی «خروجی اکسل» در گزارش‌ساز؛ کارت «ورود و خروج داده» فعال شد.
- تست: «data import and export (P-64)» در تست‌های API، `e2e/data-import.spec.ts` (پروژه‌ی `data-import`)، تصاویر در `docs/reviews/7.3c/`. پاک‌سازی محلی پیش از تصویر: `delete from import_jobs;`.

## آن‌چه در ۷.۳ب ساخته شد

- قراردادها (`report-builder.ts`): نوع ستون‌ها و شرط‌ها (`REPORT_OPS_BY_TYPE`)، `reportDefinitionSchema`، `reportDefinitionProblems`، موتور خالص `applyReport` (فیلتر، جست‌وجو، مرتب‌سازی)، `reportCellText`، `reportCsvCell/Header`، `savedReportSchema`، نماهای `ReportSourceView`، `ReportResult`، `ReportBuilderHome`. تست `report-builder.test.ts`.
- داده: `saved_reports` (`reporting.prisma`). Migration `20261219340000_saved_reports`.
- API: `ReportSourcesModule` سراسری با `ReportSourceRegistry`؛ هر ماژول یک `report-source.ts` دارد (companies، admission، acceleration دو منبع، learning، calendar، mentorship، finance، support). سرویس عمومی تازه `CompaniesService.enrollmentRows`. `ReportBuilderService` و مسیرهای `/admin/reports/builder`، `builder/run`، `builder/export`، `saved` (POST/PUT/DELETE).
- وب: `components/system/builder.tsx`، `builder-editor.tsx`، `builder-saved.tsx`؛ مسیر `/admin/reports/builder`؛ کارت «گزارش‌ساز» در `/admin/reports` فعال شد.
- تست: «report builder (P-63)» در تست‌های API، `e2e/builder.spec.ts`، تصاویر در `docs/reviews/7.3b/`. گزارش‌های ذخیره‌شده‌ی «[آزمایشی]» را خود تست پاک می‌کند.

## آن‌چه در ۷.۳الف ساخته شد

- قراردادها (`audit.ts`): `AUDIT_GROUP_LABELS`، `auditGroupOf/Label`، `auditQuerySchema`، نماهای `AuditRow`، `AuditPage`.
- داده: Migration `20261219320000_audit_append_only` (trigger رد UPDATE/DELETE/TRUNCATE روی `audit_logs`).
- API: `AuditService.search` (ماژول audit مالک جدول است)؛ ماژول تازه‌ی `reporting` (`ReportingModule`، `ActivityService`، GET `/admin/reports/activity`، مجوز `system.manage`).
- وب: `components/system/` (`paths.ts`، `activity.tsx`، `activity-filters.tsx`)؛ مسیر `/admin/reports/activity`؛ کارت «تاریخچه‌ی فعالیت» در `/admin/reports` فعال شد.
- تست: «activity history (P-62)» در تست‌های API، `e2e/activity.spec.ts` (پروژه‌ی `activity`)، تصاویر در `docs/reviews/7.3a/`.

## آن‌چه در ۷.۲ب ساخته شد

- قراردادها (`support.ts`): `cannedResponseSchema`، `ticketCategorySchema`/`MoveSchema`، `SUPPORT_WEEKDAYS`، `supportHoursSchema`، `SUPPORT_HOURS_TEMPLATE` (فقط پیشنهاد فرم)، `supportAvailability` (وقت تهران، تعطیلات)، `supportReportQuerySchema`، نمای `SupportReport`، `formatDuration`؛ `CompanyTicketsView.availability`، `AdminTicketView.canned`. تست `support.test.ts`.
- داده: `ticket_canned_responses`، `support_settings`، ستون‌های `support_tickets.outsideHours/firstResponderId`. Migration `20261219300000_support_desk`.
- API: `SupportDeskService` و `SupportReportsService`؛ `AdminSupportDeskController` زیر `/admin/support`: GET `report`، GET/PUT `hours`، GET/POST `categories`، PUT `categories/:id`، POST `categories/:id/move`، GET/POST `responses`، PUT `responses/:id`.
- وب: `components/support/desk-forms.tsx` و `desk-pages.tsx`؛ مسیرهای `/admin/support/report|responses|categories|hours`؛ زبانه‌های پشتیبانی (`SupportHeader`)؛ `ReportFilters` مالی عمومی شد (`selects`).
- تست: سناریوی P-61 در تست‌های API، `e2e/support-desk.spec.ts`، تصاویر در `docs/reviews/7.2b/`. پاک‌سازی محلی را خود تست تصویر انجام می‌دهد.

## آن‌چه در ۷.۲الف ساخته شد

- قراردادها (`support.ts`): `SUPPORT_LIMITS`، اولویت‌ها و وضعیت‌ها (برچسب کارکنان و برچسب شرکت)، `TICKET_STAFF_STATUSES`، دسته‌های پیش‌فرض، `ticketCreateSchema`/`ticketReplySchema`/`staffReplySchema`/`ticketUpdateSchema`/`ticketClose|Reopen|RateSchema`، `ticketNumber`، نماهای `TicketRow`، `CompanyTicketView`، `AdminTicketView`، `CompanyTicketsView`، `AdminTicketsPage`، فیلترها و `adminTicketQuerySchema`.
- داده (`support.prisma`): `ticket_categories`، `support_tickets`، `ticket_messages`، `ticket_events`. Migration `20261219280000_support_tickets`. Seed: پروفایل «کارشناس پشتیبانی» و کاربر `09000000024`. دسته‌های پیش‌فرض هنگام شروع API ساخته می‌شوند.
- API: ماژول `support` (`SupportService`، `CompanySupportController` زیر `/workspace/company/support` با حداقل سطح «بایگانی»، `AdminSupportController` زیر `/admin/support/tickets`). سرویس عمومی تازه: `AccessService.userIdsWithPermission`. رویدادها: `ticket.created`، `ticket.replied`، `ticket.closed`.
- وب: `components/support/` (`paths.ts`، `bits.tsx`، `company-forms.tsx`، `company-pages.tsx`، `admin-forms.tsx`، `admin-pages.tsx`)؛ مسیرهای `/workspace/support` (+ `new`، `<id>`) و `/admin/support` (+ `<id>`)؛ «راهنما و پشتیبانی» در منوی کاربر شرکت فعال شد. `AttachmentPicker` حالا `max` می‌گیرد.
- تست: سناریوی P-60 در تست‌های API (۱۴۰/۱۴۰)، `e2e/support.spec.ts` (پروژه‌ی `support`)، تصاویر در `docs/reviews/7.2a/`. پاک‌سازی محلی پیش از تصویر (خود تست انجام می‌دهد): `delete from ticket_events; delete from ticket_messages; delete from support_tickets;`.

## آن‌چه در ۷.۱د ساخته شد

- قراردادها (`finance.ts`): `FINANCE_REPORT_MAX_DAYS` (۷۳۱)، `FINANCE_EXPORT_MAX_ROWS`، پیش‌تنظیم‌های بازه (`financeReportPreset`)، `financeReportQuerySchema`/`financeExportQuerySchema`، دسته‌بندی نمودار (`financeBuckets`، `financeBucketOf`، `financeBucketLabel`)، نمای `FinanceReport`، `csvCell`/`toCsv` (BOM، CRLF، خنثی‌سازی فرمول). مجوز تازه‌ی `finance.export` در `access.ts` (ردیف اضافه‌ی بخش مالی).
- داده: Migration `20261219260000_finance_export` (فقط افزودن `finance.export` به پروفایل‌های `full_admin` و `financial_admin`). Seed هم به‌روز شد.
- API: `FinanceReportsService` (`reports.service.ts`)؛ مسیرها زیر `/admin/finance`: GET `reports` (finance.view)، GET `reports/export?kind=orders|payments|refunds` (finance.export، CSV). Audit: `finance.exported`.
- وب: `components/finance/reports.tsx` و `report-filters.tsx`؛ مسیر `/admin/finance/reports`؛ زبانه‌ی «گزارش‌ها»؛ کارت خلاصه‌ی مالی حالا به گزارش‌ها می‌رود؛ پیوند «گزارش مالی شرکت» در سابقه‌ی مالی. `BarChart` در `packages/ui` برچسب‌های محور را وقتی زیادند یکی‌درمیان نشان می‌دهد.
- تست: سناریوی P-59 در تست‌های API (۱۳۹/۱۳۹)، contracts ۷۳/۷۳، `e2e/finance-report.spec.ts` (پروژه‌ی `finance`)، اسکرین‌شات‌ها در `docs/reviews/7.1d/`. تصویرها با `DATABASE_URL` تاریخ سفارش‌های آزمایشی را با psql به عقب می‌برند تا نمودار یک ماه واقعی نشان دهد. پاک‌سازی محلی پیش از تصویر مثل ۷.۱ج.

## آن‌چه در ۷.۱ج ساخته شد

- قراردادها: `finance.refund` در `ADMIN_PERMISSIONS` و `PERMISSION_AREAS[].extra` (اقدام حساس اضافه‌ی هر بخش)؛ در `finance.ts`: `refundSchema`، `REFUND_STATUSES`، `refundNumber`، فیلترها و `adminOrderQuerySchema`/`adminPaymentQuerySchema`، نماهای `AdminOrdersPage`، `AdminOrderView`، `AdminPaymentView`، `RefundView`، `AdminPaymentsPage`؛ `OrderView.refunds` برای شرکت.
- داده: `refunds`، `test_gateway_refunds`، ستون‌های `orders.refundedIrr`، `payment_transactions.duplicate/refundedIrr`. Migration `20261219240000_refunds`. Seed: `finance.refund` برای «مدیر کامل» و «مدیر مالی» (محلی با SQL).
- API: `OrdersAdminService` (فهرست، جزئیات، استرداد، تراکنش‌ها، استعلام)؛ `PaymentGateway.refund`؛ مسیرها زیر `/admin/finance`: GET `orders`، GET `orders/:id`، POST `orders/:id/payments/:paymentId/refund|verify`، GET `payments`.
- وب: `components/finance/admin-orders.tsx` و `admin-order-forms.tsx`؛ زبانه‌های «سفارش‌ها» و «تراکنش‌ها»؛ دکمه‌ی «سابقه‌ی مالی» در پرونده‌ی شرکت مدیر؛ کارت «استردادها» در صفحه‌ی سفارش شرکت؛ ردیف‌های اقدام حساس اضافه در ماتریس مجوزها.
- تست: سناریوی P-58 در تست‌های API (۱۳۸/۱۳۸)، `e2e/refunds.spec.ts`، اسکرین‌شات‌ها در `docs/reviews/7.1c/`. پاک‌سازی محلی پیش از تصویر: `delete from refunds; delete from test_gateway_refunds;` و بعد پاک‌سازی ۷.۱ب.

## آن‌چه در ۷.۱ب ساخته شد

- قراردادها (`finance.ts`): وضعیت سفارش و پرداخت، `ORDER_TTL_HOURS`، `orderQuoteSchema`/`orderCreateSchema`/`orderPaySchema`/`orderCancelSchema`/`testGatewaySchema`، نماهای `OrderQuote`، `ShopCourse`، `OrderRow`، `PaymentView`، `OrderView`، `CompanyFinanceView`، شماره‌ها (`orderNumber`، `proformaNumber`، `invoiceNumber`). `CompanyLearningView.purchased`.
- داده (`finance.prisma`): `orders`، `invoices`، `payment_transactions`، `entitlements`، `test_gateway_payments`. Migration `20261219220000_orders_payments`.
- API: `OrdersService`، `PaymentGateway` + `TestGateway` (`gateway.ts`)، `EntitlementsService` (ماژول جدای `FinanceEntitlementsModule` برای جلوگیری از وابستگی چرخه‌ای). مسیرها زیر `/workspace/company/finance`: GET، GET `quote/:courseId`، POST `quote`، POST `orders`، GET `orders/:id`، POST `orders/:id/cancel|pay`، POST `orders/:id/payments/:paymentId/verify`؛ عمومی: GET `/payments/callback/test`، GET/POST `/payments/test-gateway/:authority`. مرکز آموزش شرکت دوره‌های خریداری‌شده را با «یادگیرنده‌ی شرکت» (بدون ثبت‌نام برنامه) باز می‌کند؛ مسیرهای دوره و درس حالا از سطح پیش‌نمایش باز هستند و سرویس برای هر دوره تصمیم می‌گیرد. سرویس‌های عمومی تازه: `CompaniesService.billing`، `LearningService.programCourseIds/courseCards`.
- وب: `components/finance/company-forms.tsx` و `company-pages.tsx`؛ مسیرهای `/workspace/company/finance` (+ `courses/<id>`، `orders/<id>`، `orders/<id>/proforma`، `orders/<id>/invoice`) و صفحه‌ی عمومی `/pay/test/<authority>`. زبانه‌ی «خرید و پرداخت» در پروفایل شرکت؛ پوسته‌ی فضای کاری هنگام چاپ پنهان می‌شود.
- تست: سناریوی P-57 در تست‌های API (۱۳۷/۱۳۷)، `e2e/orders.spec.ts` (در پروژه‌ی Playwright `finance`)، اسکرین‌شات‌ها در `docs/reviews/7.1b/`. پاک‌سازی محلی پیش از تصویر: `delete from entitlements; delete from invoices; delete from payment_transactions; delete from test_gateway_payments; delete from orders;`.

## آن‌چه در ۷.۱الف ساخته شد

- قراردادها (`finance.ts`): `CURRENCY`، `FINANCE_LIMITS`، وضعیت فروش، `offeringSaveSchema`، `chargesSaveSchema`، `gatewaySaveSchema`، `discountCodeSchema`، `discountState`، `discountValueLabel`، `priceBreakdown` (محاسبه‌ی مشترک: پایه − تخفیف + مالیات‌ها)، نماهای `FinanceOverview`، `FinancePricingView`، `FinanceSettingsView`، `AdminDiscountsView`. مجوز تازه‌ی `finance.configure` در `access.ts`.
- داده (`finance.prisma`): `offerings`، `offering_changes`، `finance_settings` (نسخه‌دار)، `discount_codes`. Migration `20261219200000_finance_core`. Seed: `finance.configure` به پروفایل‌های «مدیر کامل» و «مدیر مالی» (پروفایل‌های موجود با seed به‌روز نمی‌شوند؛ محلی با SQL اضافه شد).
- API: ماژول `finance` (`FinanceAdminService`، `FinanceAdminController` زیر `/admin/finance`: GET خلاصه، `pricing` + PUT `pricing/:courseId`، `settings` + PUT `settings/charges` و `settings/gateway`، `discounts` + POST، GET/PUT `discounts/:id`). سرویس‌های عمومی تازه: `LearningService.courseRefs`، `ProgramsService.prices`، `CompaniesService.directory`. `AppConfig.payments.testGatewayAllowed`.
- وب: `components/finance/` (`paths.ts`، `bits.tsx`، `forms.tsx`، `pages.tsx`) و مسیرهای `/admin/finance` (+ `pricing`، `discounts`، `discounts/new`، `discounts/<id>`، `settings`).
- تست: سناریوی P-56 در تست‌های API (۱۳۶/۱۳۶)، `finance.test.ts` در contracts، پروژه‌ی Playwright `finance`، اسکرین‌شات‌ها در `docs/reviews/7.1a/`. پاک‌سازی محلی پیش از تصویر: `delete from discount_codes; delete from offering_changes; delete from offerings; delete from finance_settings;`.

## آن‌چه در ۶.۵ج ساخته شد

- قراردادها (`issues.ts`): `ISSUE_LIMITS`، نوع (اجرایی، تأخیر، مانع، ریسک)، شدت، وضعیت (باز/حل‌شده)، `issueCreateSchema`/`UpdateSchema`/`ResolveSchema`/`ReopenSchema`، `correctiveStatusSchema`، نماهای `IssueView`، `CorrectiveActionView`، `PerformanceIndicators`، `CoachIssuesView`. `MonitoringRow.openIssues`.
- داده (`acceleration.prisma`): `company_issues` و `corrective_actions`. Migration `20261219180000_issues`.
- API: `IssueService` (ماژول شتاب‌دهی) و `CompanyIssuesService` (ماژول شرکت‌ها: دامنه‌ی کوچ و شاخص‌ها). مسیرها زیر `/coach/monitoring/:companyId/issues`: GET، POST، PUT `:id`، POST `:id/resolve`، `:id/reopen`، `:id/actions`، `:id/actions/:actionId`.
- وب: `components/issues/` (شاخص‌ها، تخته‌ی مشکلات، ردیف اقدام‌ها)، زبانه‌ی «عملکرد و مشکلات» در `/coach/monitoring/<id>/issues`، نشان «N مشکل باز» در فهرست پایش.
- تست: سناریوی P-55 در تست‌های API (۱۳۵/۱۳۵)، پروژه‌ی Playwright `issues`، اسکرین‌شات‌ها در `docs/reviews/6.5c/`. پاک‌سازی محلی پیش از تصویر: `delete from corrective_actions; delete from company_issues;`.

## آن‌چه در ۶.۵ب ساخته شد

- قراردادها (`project-evaluations.ts`): `PROJECT_EVALUATION_LIMITS`، وضعیت‌ها (باز/نتیجه‌دار/لغو)، `projectEvaluationFormSchema`، `projectEvaluationRequestSchema`، `projectEvaluationCancelSchema`/`CloseSchema`، `projectReviewSaveSchema`/`SubmitSchema`، صف‌ها، نماهای `ProjectEvaluationRow`، `ProjectEvaluationDetail`، `ProjectReviewView`، `CoachProjectEvaluationsView`، `ProgramProjectEvaluationsView`.
- داده (`acceleration.prisma`): `project_evaluation_settings`، `project_evaluations` (نسخه‌ی فرم، نتیجه: میانگین‌ها و امتیاز)، `project_reviews`. Migration `20261219160000_project_evaluations`. Seed: فرم آزمایشی «ارزیابی پروژه و عملکرد» (به برنامه وصل نیست؛ مدیر انتخاب می‌کند).
- API: `ProjectEvaluationService` (ماژول شتاب‌دهی: فرم، درخواست، ارزیابی هر عضو، نتیجه) و `ProjectEvaluationsWorkspaceService` (ماژول شرکت‌ها: چه کسی کدام را می‌بیند). مسیرها: `/coach/monitoring/:companyId/evaluations` (GET، POST، GET `:id`، POST `:id/cancel`)؛ `/council/projects` (GET، GET `:id`، POST `:id/review`، GET/PUT `reviews/:id`، POST `reviews/:id/submit|discard`)؛ `/admin/programs/:programId/evaluations` (GET، PUT `form`، GET `:id`، POST `:id/cancel|close`).
- وب: `components/project-evaluations/` (`paths.ts`، فهرست، پرونده، ویرایشگر ارزیابی، فرم درخواست، انتخاب فرم، دکمه‌های لغو/بستن). مسیرها: `/council/projects` (+ `<id>`، `reviews/<id>`)، زبانه‌ی «ارزیابی پروژه» در `/coach/monitoring/<id>/evaluations` (+ `<id>`)، `/admin/programs/<id>/evaluations` (+ `<id>`) و کارت آن در صفحه‌ی برنامه. فیلتر صف شورا (`ApplicantFilters`) حالا زبانه‌های دلخواه می‌گیرد.
- تست: سناریوی P-54 در تست‌های API (۱۳۴/۱۳۴)، پروژه‌ی Playwright `project-evaluation`، اسکرین‌شات‌ها در `docs/reviews/6.5b/`. پاک‌سازی محلی پیش از تصویر: `delete from project_reviews; delete from project_evaluations;`.

## آن‌چه در ۶.۵الف ساخته شد

- قراردادها (`performance.ts`): `GRADUATION_LIMITS`، `graduateSchema`، `GRADUATION_REASON`، `LIFECYCLE_REASON_LABELS`، `GraduationView`، `CompanyPerformanceView`. `AdminEnrollmentDetail.graduation/canGraduate`.
- داده (`companies.prisma`): `graduation_records` (یکی برای هر Enrollment). Migration `20261219140000_graduation`.
- API: `POST /admin/companies/enrollments/:enrollmentId/graduate` (companies.manage، کنترل `expectedUpdatedAt`)؛ `GET /workspace/company/performance` (company.performance، حداقل archived). دلیل‌های تاریخچه در پرونده‌ی مدیر حالا برچسب فارسی دارند.
- وب: `components/admin/companies/graduation.tsx` (پنل و پنجره‌ی تأیید در کارت برنامه‌ی پرونده)؛ `components/company/performance.tsx` و مسیر `/workspace/performance`؛ پیوند «عملکرد و سوابق» در داشبورد فارغ‌التحصیل.
- تست: سناریوی P-53 در تست‌های API (۱۳۳/۱۳۳)، پروژه‌ی Playwright `graduation`، اسکرین‌شات‌ها در `docs/reviews/6.5a/`.

## آن‌چه در ۶.۴د ساخته شد

- قراردادها (`meeting-records.ts`): `MEETING_RECORD_LIMITS`، مسئول اقدام (شرکت/تیم)، وضعیت اقدام (باز/انجام شد/لغو شد)، `meetingRecordSaveSchema` (با `share` و `version`)، `meetingActionStatusSchema`، نماهای `MeetingRecordState`، `MeetingRecordView`، `MeetingAction`، `MeetingRecordsView`.
- داده (`calendar.prisma`): `meeting_records` (یکی برای هر رویداد) و `meeting_actions`. Migration `20261219120000_meeting_records`.
- API: `MeetingRecordsService` در ماژول تقویم (`visible` و `names` در `CalendarService` عمومی شدند). روی همه‌ی کنترلرهای تقویم: `GET records`، `GET/PUT events/:id/record`، `POST events/:id/record/actions/:actionId`. Audit: `meeting_record.created/updated/shared`، `meeting_action.done/reopened`.
- وب: `components/calendar/meeting-record.tsx` (کارت صورت‌جلسه، ویرایشگر، فهرست اقدام‌ها) و `records-pages.tsx`. کارت صورت‌جلسه زیر جزئیات هر جلسه در همه‌ی فضاها؛ ویرایشگر در `/coach/meetings/<id>/record` و `/admin/programs/calendar/<id>/record`؛ فهرست‌ها `/coach/meetings/records` و `/workspace/communication/records`.
- تست: سناریوی P-52 در تست‌های API، پروژه‌ی Playwright `meeting-records`، اسکرین‌شات‌ها در `docs/reviews/6.4d/`. پاک‌سازی محلی پیش از تصویر: `delete from meeting_actions; delete from meeting_records;` و سپس رویدادهای `[آزمایشی]`.

## آن‌چه در ۶.۴ج ساخته شد

- قراردادها (`mentorship.ts`): `CONVERSATION_LIMITS`، `conversationStartSchema`، `conversationMessageSchema`، `conversationStatusSchema`، وضعیت باز/حل شد، نماهای `ConversationRow`، `ConversationMessage`، `ConversationView`، `CoachCard`، `CompanyCoachView`.
- داده (`mentorship.prisma`): `coach_conversations` و `coach_messages` (فقط افزودنی). Migration `20261219100000_coach_conversations`.
- API: `ConversationsService` در `MentorshipModule`؛ از companies: `taggedCoaches`. مسیرها: `/workspace/company/coach` (GET، POST `conversations`، GET `conversations/:id`، POST `conversations/:id/messages`) و `/coach/conversations` (GET با `filter` و `company`، `awaiting`، GET/PUT `profile`، POST، GET `:id`، POST `:id/messages`، POST `:id/status`). Audit: `conversation.started/message/resolved/reopened`.
- وب: `components/mentorship/conversation.tsx` (کلاینت) و `conversation-pages.tsx`؛ مسیرها: شرکت `/workspace/communication/coach` (+ `<id>`)؛ کوچ `/coach/meetings/messages` (+ `<id>`، `new`) و `/coach/meetings/profile`. مسیرها در `paths.ts` است (ثابت صادرشده از ماژول کلاینت در سرور undefined می‌شود).
- تست: سناریوی P-51 در تست‌های API، پروژه‌ی Playwright `conversations`، اسکرین‌شات‌ها در `docs/reviews/6.4c/`. پاک‌سازی محلی: `delete from coach_messages; delete from coach_conversations;`.

## آن‌چه در ۶.۴ب ساخته شد

- قراردادها (`partners.ts`): `PARTNER_LIMITS`، `DEFAULT_PARTNER_CATEGORIES`، `partnerCategorySchema`، `partnerSchema` (وضعیت پیش‌نویس/منتشرشده/بایگانی، برنامه‌ها)، `partnerRequestSchema` (معرفی/هماهنگی تماس)، `partnerRequestUpdateSchema` (پیام برای شرکت، یادداشت داخلی)، نماهای `PartnerCard`، `PartnerView`، `AdminPartnersView`، `AdminPartnerView`، `PartnerRequestView`، `CompanyPartnersView`.
- داده (`partners.prisma`): `partner_categories`، `partners` (با `version`)، `partner_requests`، `partner_request_entries`. Migration `20261219080000_partners`. لوگو در ماژول فایل‌ها با مالک `partners`.
- API: `PartnersModule` (`PartnersService`). `/admin/partners` (GET، POST، `categories`، `requests`، `requests/:id`، `:id`، `:id/logo`، `:id/logo/remove`) و `/workspace/company/partners` (GET با `q`، `category`، `country`؛ `:id`؛ `:id/logo`؛ POST `requests`؛ `requests/:id`).
- وب: `components/partners/` (`paths.ts`، `bits.tsx`، `forms.tsx`، `pages.tsx`). مسیرها: شرکت `/workspace/communication/partners` (+ `<id>`، `requests/<id>`)؛ مدیر `/admin/companies/partners` (+ `new`، `<id>`، `requests`، `requests/<id>`). زبانه‌ی «شرکا و خدمات» در ارتباطات شرکت و زبانه‌های «شرکت‌ها / شرکا / درخواست‌های معرفی» در مدیر.
- تست: سناریوی P-50 در تست‌های API (۱۳۰/۱۳۰)، پروژه‌ی Playwright `partners` (لوگوی جای‌گذار `e2e/fixtures/partner-logo.png`)، اسکرین‌شات‌ها در `docs/reviews/6.4b/`. پاک‌سازی محلی: `delete from partner_request_entries; delete from partner_requests; delete from partners where name like '[آزمایشی]%';`.

## آن‌چه در ۶.۴الف ساخته شد

- قراردادها (`mentorship.ts`): `MENTORSHIP_LIMITS`، `mentorProfileSchema`، وضعیت‌ها و منبع درخواست (شرکت/کوچ)، `mentorshipRequestSchema`، `mentorshipRecommendSchema`، `mentorshipDecisionSchema` (رد با دلیل)، `mentorshipSessionSchema`، `MENTORSHIP_REPORT_FIELDS` و `mentorshipReportSchema`، نماهای `MentorCard`، `MentorshipRequestRow/View`، `MentorCompanyView`، `MentorshipSummary`، `CompanyMentorshipView`.
- داده (`mentorship.prisma`): `mentor_profiles`، `mentorship_requests` (با `version`)، `mentorship_reports` (یکتا برای هر رویداد). Migration `20261219060000_mentorship`.
- API: `MentorshipModule` (`MentorshipService`)؛ از companies: `participation`، `briefing`، `participants`؛ از calendar: `schedule` و `bySource`. مسیرها: `/workspace/company/mentorship` (GET، POST `requests`، GET `requests/:id`)، `/mentor/mentorship` (`profile`، `summary`، `requests`، `companies`، `requests/:id`، `decision`، `sessions`، `sessions/:eventId/report`)، `/coach/mentorship` (`requests`، `mentors`، `companies`، `recommendations`، `requests/:id`، `recommend`، `decision`، `sessions`).
- وب: `components/mentorship/` (`paths.ts`، `tabs.tsx`، `bits.tsx`، `forms.tsx`، `request-detail.tsx`، `pages.tsx`). مسیرها: شرکت `/workspace/communication/mentors` و `/workspace/communication/mentorship` (+ `<id>`)؛ منتور `/mentor/sessions/requests` (+ `<id>`)، `/mentor/companies`، `/mentor/profile`؛ کوچ `/coach/meetings/mentorship` (+ `<id>`، `new`)، `/coach/meetings/mentors`. زبانه‌ها روی تقویم هر سه فضا؛ کارت «منتورینگ» در داشبورد منتور.
- تست: سناریوی P-49 در تست‌های API (۱۲۹/۱۲۹)، پروژه‌ی Playwright `mentorship`، اسکرین‌شات‌ها در `docs/reviews/6.4a/`. پاک‌سازی محلی پیش از تصویر: `delete from mentorship_reports; delete from mentorship_requests;`.

## آن‌چه در ۶.۳ب ساخته شد

- API: دامنه‌های `staff` (با `programIds`) و `member` (با `programIds` و `write` از وضعیت «ارتباطات و منتورینگ») در `CalendarService`؛ `upcoming()`؛ گزینه‌های فرم شرکت (`memberOptions`)؛ پنهان شدن هم‌پوشانی، نام افراد شرکت‌های دیگر و سطرهای حساس سابقه برای شرکت. کنترلرها روی کلاس پایه‌ی `WorkspaceCalendar`: `/coach/calendar`، `/mentor/calendar` (قابلیت `mentor.dashboard`)، `/council/calendar` (`council.dashboard`)، `/workspace/company/calendar` (`company.communication`، حداقل `limited`)؛ هر کدام با `upcoming`.
- وب: نوع‌های `mentor`، `council`، `company` در `components/calendar/` (`paths.ts`، `pages.tsx`)؛ `tones.ts` (رنگ‌ها جدا از کامپوننت کلاینت)؛ `upcoming.tsx` (کارت جلسات پیش رو)؛ مسیرهای `/workspace/communication`، `/mentor/sessions`، `/council/calendar` (+ `new`، `<id>`، `<id>/edit`)؛ کارت در داشبوردهای شرکت، کوچ، منتور و شورا.
- تست: سناریوی P-48 در تست‌های API؛ `e2e/workspace-calendar.spec.ts` و `e2e/calendar-helpers.ts`؛ اسکرین‌شات‌ها در `docs/reviews/6.3b/`.

## آن‌چه در ۶.۳الف ساخته شد

- قراردادها (`calendar.ts`): `CALENDAR_LIMITS`، منطقه‌های زمانی و `zonedInstant`/`zonedParts`، `SYSTEM_EVENT_TYPES` (ده نوع مشخصات)، `EVENT_TONES`، `eventInputSchema` (با `acknowledgeConflicts`، `reason`، `version`)، `eventCancelSchema`، `eventCompleteSchema`، `calendarQuerySchema` و نماهای `CalendarView`، `CalendarEventDetail`، `EventFormOptions`.
- داده (`calendar.prisma`): `event_types`، `calendar_events` (با `version`، `rescheduled`، `source`)، `event_participants` (فرد یا شرکت)، `event_changes`. Migration `20261219040000_calendar`. نوع‌های اصلی هنگام راه‌اندازی API ساخته می‌شوند.
- API: `CalendarModule` با `CalendarService` (دامنه‌ی دید `admin`/`coach`/`staff`/`member`، بازه با پرچم هم‌پوشانی و مهلت وظایف از `TaskService.dueBetween`، جزئیات، گزینه‌های فرم، ساخت/ویرایش/تغییر زمان/لغو/برگزاری با کنترل نسخه، `subscribe` برای اعلان‌ها). مسیرها `/admin/calendar` و `/coach/calendar`. سرویس‌های عمومی تازه: `CompaniesService.names/enrolled/members/companiesOf`، `ProgramsService.staffOf`. Audit: `event.*`، `event_type.*`.
- وب: `components/calendar/` (`board.tsx`، `event-form.tsx`، `event-detail.tsx`، `types-manager.tsx`، `dates.ts`، `pages.tsx`). مسیرها `/admin/programs/calendar` (+ `new`، `<id>`، `<id>/edit`، `types`) و `/coach/meetings` (+ `new`، `<id>`، `<id>/edit`).
- تست: سناریوی P-47 در تست‌های API، پروژه‌ی Playwright `calendar`، اسکرین‌شات‌ها در `docs/reviews/6.3/`. پاک‌سازی محلی: `delete from calendar_events where title like '[آزمایشی]%'`.

## آن‌چه در ۶.۲ب ساخته شد

- قراردادها (`learning.ts`): `QUIZ_LIMITS` (تا ۲۰ پرسش، ۲ تا ۶ گزینه، حد قبولی ۵۰ تا ۱۰۰، پیش‌فرض ۷۰)، `quizQuestionSchema` (یک یا چند گزینه‌ی درست)، `quizSchema`، `quizAnswerSchema`، `scoreQuiz` (پرسش وقتی درست است که مجموعه‌ی انتخاب‌ها دقیقاً همان گزینه‌های درست باشد)، `QuizForLearner` (بدون گزینه‌ی درست)، `QuizAttemptView`، `LearningSummary`، `StaffLearningView`. `lessonInputSchema.quiz`، `CompanyLessonView.quiz/canAttempt`، `CompanyDashboard.learning`، `MonitoringRow.learning`.
- داده: `lessons.quiz` (JSON) و جدول `quiz_attempts` (هر تلاش با نسخه‌ی ثابت آزمون، پاسخ‌ها، درستی هر پرسش، نمره و قبولی). Migration `20261219020000_quizzes`.
- API: `POST /workspace/company/learning/courses/:courseId/lessons/:lessonId/quiz` (فقط شرکت‌کننده؛ قبولی درس را تمام می‌کند، بعد از قبولی ۴۰۹)، `complete` برای درس آزمون‌دار ۴۰۰ می‌دهد. `GET /coach/monitoring/:companyId/learning` (کوچ برنامه). خلاصه‌ی آموزش در داشبورد شرکت و فهرست پایش. Audit: `quiz.attempted`.
- وب: ویرایشگر آزمون در هر درس (`quiz-editor.tsx`)، پنل آزمون درس برای شرکت با نتیجه‌ی هر پرسش و ارسال دوباره (`quiz-panel.tsx`)، نشان «آزمون» در فهرست درس‌ها، کارت «آموزش» در داشبورد، زبانه‌ی «آموزش» در پایش هر شرکت (`/coach/monitoring/<companyId>/learning`) و پیشرفت آموزشی در فهرست پایش.
- تست: سناریوی P-46 در تست‌های API، سناریوهای `quizzes` (۲ سناریو + تصویرها)، کمک‌های مشترک `e2e/learning-helpers.ts`، اسکرین‌شات‌ها در `docs/reviews/6.2b/`. نکته‌ی نوشتاری: نقطه‌ی میانی «·» کنار رقم فارسی شبیه «۰» دیده می‌شود؛ کنار عدد از «،» استفاده کن.

## آن‌چه در ۶.۲الف ساخته شد

- قراردادها: `learning.ts` (`LEARNING_LIMITS`، `LIBRARY_KINDS`، `VIDEO_MAX_MB`=۲۰۰، وضعیت دوره پیش‌نویس/منتشرشده/بایگانی، `libraryResourceSchema`، `courseInfoSchema`، `lessonInputSchema`، `courseLessonsSchema`، نماهای `LibraryView`، `AdminCoursesView`، `AdminCourseView`، `CompanyLearningView`، `CompanyCourseView`، `CompanyLessonView`، `CompanyResourcesView`). `files.ts`: نوع فایل «video» (MP4، WebM) فقط برای کتابخانه؛ فرم‌ها و مدارک شرکت با `DOCUMENT_FILE_KINDS` می‌مانند.
- داده (`learning.prisma`): `library_resources` (فایل در ماژول فایل‌ها با مالک «library»؛ جایگزینی فایل شناسه را نگه می‌دارد، برداشتن نرم است)، `courses` (با `version`)، `course_programs`، `lessons` (درس دارای پیشرفت بایگانی می‌شود نه حذف)، `lesson_resources`، `lesson_completions` (برای هر Enrollment، با عضوی که ثبت کرد). Migration `20261219000000_learning`.
- API: ماژول `LearningModule` با `LearningService` (سرویس عمومی) و `/admin/learning/library` (GET، POST بارگذاری تا ۲۰۰ مگابایت برای ویدئو، PUT `:id`، POST `:id/file` جایگزینی، POST `:id/archive`، GET `:id/file`) و `/admin/learning/courses` (GET، POST، GET/PUT `:id`، PUT `:id/lessons`). در companies: `CompanyLearningService` و `/workspace/company/learning` (GET، `resources`، `resources/:id/file`، `courses/:courseId`، `courses/:courseId/lessons/:lessonId`، POST `.../complete`). فایل‌ها با `sendStored` و Range (۲۰۶) برای جابه‌جایی در ویدئو؛ پراکسی وب سرآیندهای Range را عبور می‌دهد. Audit: `library.*`، `course.created/updated/lessons_updated`، `lesson.completed`، `course.completed`.
- وب: زبانه‌های «برنامه‌ها / دوره‌های آموزشی / کتابخانه‌ی منابع» در مدیریت؛ `/admin/programs/learning` (+ `new` و `<courseId>`)، `/admin/programs/library`. شرکت: «مرکز آموزش» در `/workspace/program` (پیش‌نمایش فهرست دوره‌ها قبل از پذیرش)، `/workspace/program/courses/<id>`، `/workspace/program/courses/<id>/<lessonId>` (ویدئو، متن، منابع، «این درس را تمام کردم»)، `/workspace/program/resources`.
- تست: سناریوی کامل P-45 در تست‌های API (۱۲۵/۱۲۵)، سناریوهای `learning` (۳ سناریو + تصویرها، ویدئوی آزمایشی `apps/web/e2e/fixtures/sample-video.mp4`)، اسکرین‌شات‌ها در `docs/reviews/6.2a/`. ۶.۲ به دو نقطه تقسیم شد: آزمون‌ها در ۶.۲ب.

## آن‌چه در ۶.۱ج ساخته شد

- قراردادها: `reports.ts` (ارسال‌کننده، تکرار هفتگی/ماهانه/فصلی شمسی، `reportPeriods`، `reportRemindersSchema` و `reminderOffsets`، `reportActivitySchema`، `programReportsSchema`، `reportSaveSchema`، `reportReviewSchema`، نماهای `ReportRow`، `ReportView`، `CompanyReportsView`، `CompanyReportDetail`، `StaffReportsView`، `StaffReportDetail`، کلید گزارش `activityId~dueOn`). `TaskAwaitingReview` حالا `kind` و `id` دارد و صف بررسی کوچ وظایف و گزارش‌ها را با هم نشان می‌دهد (`mergeReviewQueues`). `MonitoringRow.overdueReports`، `CompanyDashboard.reports`، منبع مدرک «report».
- داده (`acceleration.prisma`): `report_activities` (بایگانی به‌جای حذف)، `company_reports` (یکتا برای فعالیت × عضویت × مهلت؛ نسخه‌ی فرم هنگام شروع ثابت می‌شود)، `report_submissions`. Migration `20261218230000_reports`. Seed یک فرم آزمایشی «گزارش شرکت» دارد.
- API: `ReportService` (سرویس عمومی acceleration) و `ProgramReportsAdminService`: `GET/PUT /admin/programs/:id/reports`. در companies: `CompanyReportsService`، `report-helpers.ts` (روز شروع بدهی گزارش از تاریخچه‌ی چرخه‌ی عمر، صف مشترک بررسی). کوچ: `GET /coach/monitoring/:companyId/reports`، `GET .../:key`، `POST .../:key/review`، `GET .../:key/files/:fileId`. شرکت: `GET /workspace/company/reports`، `GET/PUT /workspace/company/reports/:key`، `POST .../:key/files?field=`، `POST .../:key/submit`. Audit: `report.submitted`، `report.reviewed`، `program.reports_updated`.
- وب: `/admin/programs/<id>/reports` و کارت «گزارش‌های دوره‌ای»؛ زبانه‌ی «گزارش‌ها» در پایش هر شرکت (`/coach/monitoring/<companyId>/reports` و جزئیات با بررسی)؛ زبانه‌های «وظایف / گزارش‌های دوره‌ای» برای شرکت‌کننده، `/workspace/tasks/reports` و `/workspace/tasks/reports/<key>` (فرم با پیش‌نویس، ارسال، اصلاح، سابقه). گزارش بعدی در کارت وظایف داشبورد.
- تست: سناریوی کامل P-44 در تست‌های API، `reports.test.ts` در قراردادها، سناریوهای `reports` (۳ سناریو + تصویرها)، اسکرین‌شات‌ها در `docs/reviews/6.1c/`.

## آن‌چه در ۶.۱ب ساخته شد

- قراردادها: `tasks.ts` (اولویت، وضعیت‌ها و برچسب‌ها، نوع برنامه/کوچ، `programTasksSchema`، `taskCreateSchema`، `taskUpdateSchema` با دلیل تغییر مهلت، `taskReviewSchema`، `taskCloseSchema`، `taskSubmitSchema`، نماهای `TaskRow`، `TaskView`، `CompanyTasksView` (با `AdmissionWorkItem` برای متقاضی)، `StaffTasksView`، `StaffTaskDetail`، `TaskAwaitingReview`، `taskOverdue`، `sortTasks`، `countTasks`). `MonitoringRow.awaitingReview/overdueTasks`، `MonitoringPage.awaitingReview`، `CoachDashboard.awaitingReview/reviewCount`، `CompanyDashboard.tasks`؛ منبع مدرک «task».
- داده (`acceleration.prisma`): `program_tasks` (بایگانی به‌جای حذف)، `tasks`، `task_submissions` (یکتا برای وظیفه × شماره)، `task_events`. Migration `20261218210000_tasks`.
- API: `TaskService` (سرویس عمومی acceleration) و `ProgramTasksAdminService`: `GET/PUT /admin/programs/:id/tasks`. در companies: `CompanyTasksService` و مسیرهای `GET/POST /coach/monitoring/:companyId/tasks`، `POST .../tasks/files`، `GET/PUT .../tasks/:taskId`، `POST .../review`، `.../complete`، `.../cancel`، `GET .../files/:fileId`؛ شرکت: `GET /workspace/company/tasks`، `GET /workspace/company/tasks/:id`، `POST .../:id/files`، `POST .../:id/submit`. فایل‌ها مال شرکت‌اند (`task_resource`، `task_submission`) و دانلود شرکت از `/workspace/company/files/:id`. Audit: `task.assigned/updated/submitted/reviewed/completed/cancelled`، `program.tasks_updated`.
- وب: `/admin/programs/<id>/tasks` و کارت «وظایف برنامه»؛ زبانه‌های «نقشه‌ی راه / وظایف» در پایش هر شرکت، `/coach/monitoring/<companyId>/tasks` و `/tasks/<taskId>` (بررسی ارسال، ویرایش، انجام‌شده، لغو، سابقه)؛ «تحویل‌های در انتظار بررسی» در داشبورد و پایش کوچ؛ `/workspace/tasks` و `/workspace/tasks/<id>` برای شرکت؛ کارت وظایف در داشبورد شرکت‌کننده. مسیرهای وظایف در `components/tasks/paths.ts` است چون `bits.tsx` ماژول کلاینت است و کامپوننت سرور نمی‌تواند تابعش را صدا بزند.
- تست: ۱۲۳ تست API (یک سناریوی کامل P-43)، سناریوهای `tasks` (۳ سناریو + تصویرها)، اسکرین‌شات‌ها در `docs/reviews/6.1b/`. پاک کردن داده‌ی محلی: `tasks` و `program_tasks` آزمایشی را هم پاک کنید. نکته‌ی اجرا: پردازه‌ی وب standalone با نام `next-server` دیده می‌شود، نه `server.js`.

## آن‌چه در ۶.۱الف ساخته شد

- قراردادها: `roadmap.ts` (الگو: `programRoadmapSchema`، `ProgramRoadmapView`، `RoadmapPreview`؛ نقشه‌ی راه شرکت: `CompanyRoadmapView`، فاز/هدف/نقطه‌ی عطف، `roadmapProgress`؛ ویرایش کوچ: `roadmapEditSchema` با عملیات `phase.*`، `objective.*`، `milestone.*`، `start`؛ `StaffRoadmapView`، `MonitoringPage`، `CompanyProgramView`). `CompanyDashboard.roadmap`.
- داده (`acceleration.prisma`): `program_phases`، `company_roadmaps` (یکی برای هر Enrollment)، `roadmap_phases`، `roadmap_objectives`، `roadmap_milestones` (حذف نرم) و `roadmap_changes`. Migration `20261218190000_roadmaps`.
- API: ماژول `AccelerationModule` با `RoadmapService` (سرویس عمومی: الگو، ساخت نسخه‌ی شرکت از الگو، ویرایش با کنترل نسخه و سابقه) و `GET/PUT /admin/programs/:id/roadmap`. در companies: `CompanyRoadmapsService` و `GET /coach/monitoring`، `GET /coach/monitoring/:companyId`، `POST /coach/monitoring/:companyId/roadmap`، `GET /workspace/company/program`.
- وب: `/admin/programs/<id>/roadmap` (ویرایشگر الگو) و کارت آن در صفحه‌ی برنامه؛ `/coach/monitoring` و `/coach/monitoring/<companyId>` (نقشه‌ی راه، ویرایش با پنجره‌ها، سابقه) و دکمه‌ی «نقشه‌ی راه» در پرونده‌ی شرکت؛ `/workspace/program` (نقشه‌ی راه شرکت، پیش‌نمایش برای سطح ۱ و ۲، فقط‌خواندنی برای فارغ‌التحصیل) و کارت نقشه‌ی راه در داشبورد شرکت‌کننده.
- تست: ۱۲۲ تست API (یک سناریوی P-42)، سناریوهای `roadmap` (۳ سناریو + تصویرها)، ۲۸ اسکرین‌شات در `docs/reviews/6.1/`. کمک‌های مشترک e2e پذیرش در `apps/web/e2e/admission-helpers.ts`. پاک کردن داده‌ی محلی: `company_roadmaps` بدون شرکت را هم پاک کنید.

## آن‌چه در ۵.۵ ساخته شد

- قراردادها: `decisions.ts` (وضعیت و فیلتر متقاضی، `AdminApplicantsPage`، `AdminApplicantDetail`، `DecisionView`، شرط‌ها و وضعیتشان، `heldDecisionSchema`، `announceSchema`، `closeCouncilSchema`، `conditionSubmitSchema`، `conditionReviewSchema`، پیام‌های پیش‌فرض و برچسب سابقه). `ApplicationDetail.decision`، `CompanyDashboard.decision`، `CoachAdmissionView.decision`؛ منبع مدرک «شرط پذیرش».
- داده (`admission.prisma`): `held_stage_decisions`، `admission_decisions` (یکی برای هر درخواست) و `admission_conditions`. Migration `20261218170000_admission_decisions`.
- API: `DecisionsService` (سرویس عمومی admission: تصمیم زیر حد نصاب، اعلام، شرط‌ها، فایل شرط) و `CouncilService.close`. `AdmissionDecisionsService` در companies (چرخه‌ی عمر و سابقه). مسیرها: `GET /admin/programs/:id/applicants`، `GET .../:applicationId`، `GET .../files/:fileId`، `POST .../held`، `.../close-council`، `.../announce`؛ `POST /workspace/company/conditions/:id/files` و `POST /workspace/company/conditions/:id`؛ `POST /coach/admission/applications/:id/conditions/:conditionId/review`.
- وب: `/admin/programs/<id>/applicants` و پرونده‌ی تصمیم؛ کارت «متقاضیان و پذیرش» در صفحه‌ی برنامه؛ کارت نتیجه و شرط‌ها در صفحه‌ی درخواست و داشبورد شرکت؛ بررسی شرط‌ها در پرونده‌ی کوچ؛ `CouncilResultCard` مشترک.
- تست: ۶۳ تست contracts، ۱۲۱ تست API (سه سناریوی P-41)، سناریوهای `admission-decision` (۳ سناریو + تصویرها)، ۴۶ اسکرین‌شات در `docs/reviews/5.5/`. پاک کردن داده‌ی محلی: پیش از `applications`، ردیف‌های `admission_conditions`، `admission_decisions` و `held_stage_decisions` بدون شرکت را پاک کنید.

## آن‌چه در ۵.۴ ساخته شد

- قراردادها: `council.ts` (`councilOutcome`، `averageAnswers`، وضعیت عضو، `CouncilResultView`، فیلترهای صف، `CouncilAdmissionPage`، `CouncilApplicantDetail`، `CouncilDashboard`). در `evaluations.ts`: `ScoredStage` (شامل council)، `EvaluationDetail.thresholds`، `StageProgress.council`.
- داده (`admission.prisma`): `council_evaluations` (یکتا برای درخواست × عضو) و `council_results` (یکی برای هر درخواست: میانگین معیارها، امتیاز، آستانه‌های ثابت، نتیجه). Migration `20261218150000_council_evaluations`. بذر: فرم آزمایشی «ارزیابی نهایی شورا» (چهار معیار، پذیرفته از ۴، مشروط از ۳) روی برنامه‌ی باز و عضو دوم شورا (۰۹۰۰۰۰۰۰۰۱۵).
- API: `CouncilService` (سرویس عمومی admission): وضعیت شورا، اعضا از کادر برنامه، شروع/ذخیره/ثبت/کنار گذاشتن و `settle` که بعد از ثبت آخرین عضو نتیجه را می‌سازد (Audit `council.result_computed`). `CouncilWorkspaceService` و مسیرهای `GET /council/dashboard`، `GET /council/admission`، `GET /council/admission/applications/:id`، `POST .../evaluation`، `GET .../files/:fileId`، `GET/PUT /council/admission/evaluations/:id`، `POST .../submit`، `POST .../discard`. مرحله‌ی شورا با نتیجه «انجام شد» است، اما برای شرکت تا ۵.۵ «در حال بررسی» می‌ماند.
- وب: `/council` (داشبورد)، `/council/admission` (صف با فیلتر)، `/council/admission/<id>` (پرونده، اعضا، نتیجه)، `/council/admission/evaluations/<id>` (همان ویرایشگر با کارت آستانه‌ها). `ProfileFacts` مشترک شد. پنل پذیرش کوچ پیشرفت و نتیجه‌ی شورا را نشان می‌دهد.
- تست: ۶۳ تست contracts، ۱۱۸ تست API (یک تست P-40)، سناریوهای `council-evaluation` (۲ سناریو)، ۳۴ اسکرین‌شات در `docs/reviews/5.4/`. پاک کردن داده‌ی محلی: `council_evaluations` و `council_results` بدون شرکت را هم پاک کنید.

## آن‌چه در ۵.۳ ساخته شد

- قراردادها (`evaluations.ts`): `MENTOR_WORKSPACE_ROLES`، `MentorAssignment` (وضعیت new/draft/taken/submitted)، `mentorEvaluationQuerySchema` (در انتظار/ثبت‌شده، برنامه، جست‌وجو)، `MentorEvaluationsPage`، `MentorDashboard`.
- API: `EvaluationsService.ofEvaluator` و `openApplicationFile`. `MentorEvaluationsService` در companies (نقش‌ها از کادر برنامه: منتور و/یا ارزیاب): `GET /mentor/dashboard`، `GET /mentor/evaluations`، `POST /mentor/evaluations/applications/:id` (شروع)، `GET /mentor/evaluations/applications/:id/files/:fileId`، `GET/PUT /mentor/evaluations/:id`، `POST .../submit`، `POST .../discard`. فقط ارزیابی خود کاربر باز می‌شود؛ بقیه 404 (P-39).
- وب: `/mentor` (داشبورد)، `/mentor/evaluations` (صف و ثبت‌شده‌ها، جدول و فهرست موبایل)، `/mentor/evaluations/<id>`. ویرایشگر ارزیابی به `components/evaluation/evaluation-editor.tsx` رفت و مسیرها را از هر فضا می‌گیرد (`EvaluationRoutes`؛ فقط رشته، چون تابع به کامپوننت کلاینت نمی‌رود). مسیر جای‌گذار منتور از `[[...slug]]` به `[...slug]` تغییر کرد. «شرکت‌ها و تخصیص‌ها» به ۶.۴ منتقل شد.
- بذر: فرم‌های آزمایشی «ارزیابی زبان» و «دانش کسب‌وکار» (حد نصاب ۳) روی برنامه‌ی باز فعال شدند؛ منتور و ارزیاب آزمایشی عضو کادر برنامه‌ی باز هم هستند. برنامه‌ی باز حالا شش مرحله دارد.
- تست: ۱۱۷ تست API (دو تست P-39)، سناریوهای `mentor-evaluation` (۲ سناریو)، ۴۸ اسکرین‌شات در `docs/reviews/5.3/`.

## آن‌چه در ۵.۲ ساخته شد

- قراردادها: `evaluations.ts` (`EVALUATED_STAGES`، `stageStates` و `companyStageState`، `evaluationProblems`، `evaluationScore`، `keepEvaluationAnswers`، اسکیماهای شروع/ذخیره/ثبت/کنار گذاشتن، `InfoRequest` و اسکیماهای درخواست و پاسخ، نماهای `CoachAdmissionPage`، `CoachAdmissionView`، `EvaluationDetail`). `ApplicationDetail.stages` و `CompanyDashboard.stages` حالا `state` دارند؛ `ApplicationDetail.requests` و `CompanyDashboard.openRequests` اضافه شد؛ `CoachCompanyDetail.admission`.
- داده (`admission.prisma`): `evaluations` (یکتا برای درخواست × مرحله؛ نسخه‌ی فرم، ارزیاب، پاسخ‌ها، جمع‌بندی، امتیاز، حد نصاب و نتیجه‌ی ثابت) و `info_requests`. Migration `*_admission_evaluations`. بذر: فرم‌های آزمایشی «بررسی رزومه» (حد نصاب ۳) و «مصاحبه‌ی اولیه» روی برنامه‌ی باز.
- API: `EvaluationsService` (سرویس عمومی admission، برای ۵.۳ هم): پیکربندی مراحل، وضعیت مراحل، شروع فقط مرحله‌ی فعلی و نقش درست، ذخیره با 409، ثبت ثابت، کنار گذاشتن پیش‌نویس، درخواست‌های تکمیلی. `CoachAdmissionService` در companies: `GET /coach/admission` (صف‌ها و شمارش)، `POST /coach/admission/applications/:id/evaluations`، `GET/PUT /coach/admission/evaluations/:id`، `POST .../submit`، `POST .../discard`، `POST /coach/admission/applications/:id/requests`، `POST .../requests/:requestId/close`. شرکت: `POST /workspace/company/application/requests/:requestId/reply`. همه با Audit.
- وب: `/coach/admission` (کاشی‌ها، صف «کار کوچ‌ها/همه/نزد نقش‌های دیگر/زیر حد نصاب»، فقط شرکت‌های من، پیش‌نویس‌های من)، `/coach/admission/evaluations/<id>` (ویرایشگر ارزیابی)، بخش «پذیرش و ارزیابی» در `/coach/companies/<id>`، `StageSteps` و `InfoRequests` برای شرکت (درخواست و داشبورد). `submittedCompany` به `e2e/company-helpers.ts` رفت.
- تست: ۶۱ تست contracts، ۱۱۵ تست API (چهار تست P-38)، سناریوهای `coach-evaluation` (۳ سناریو)، ۳۶ اسکرین‌شات در `docs/reviews/5.2/`. پاک کردن داده‌ی محلی پیش از عکس: `evaluations` و `info_requests` بدون شرکت را هم پاک کنید.

## آن‌چه در ۵.۱ ساخته شد

- قراردادها: `coach.ts` (`coachStatusOf`، دسته‌های وضعیت، `coachCompanyQuerySchema`، `CoachDashboard`، `CoachCompanyPage`، `CoachCompanyDetail`، `noteSchema`، `PersonalNote`، `CompanyNote`).
- داده (`coaching.prisma`): `personal_notes` و `company_notes` (حذف نرم). Migration `*_coach_notes`. بذر: کوچ آزمایشی (۰۹۰۰۰۰۰۰۰۱۱) کوچ برنامه‌ی باز هم هست تا درخواست‌های آزمایشی به کوچ برسند.
- API: `CoachWorkspaceService` در ماژول companies؛ مسیرهای `GET /coach/dashboard`، `POST/PUT/DELETE /coach/notes`، `GET /coach/companies` (جست‌وجو، وضعیت، برنامه، شرکت‌های من، ترتیب، شمارش هر وضعیت)، `GET /coach/companies/:id`، `POST/DELETE /coach/companies/:id/notes`، `GET /coach/companies/:id/files/:fileId`. `ProgramsService.staffPrograms`، `ApplicationsService.recentSubmitted`، `CompanyDocumentsService.documentsOf` (بدون پیش‌نویس برای کادر).
- وب: `/coach` (آمار قابل کلیک، درخواست‌های تازه، شرکت‌های من، دسترسی سریع، یادداشت‌های من)، `/coach/companies` (فیلترها در URL، جدول و فهرست موبایل)، `/coach/companies/<id>` (سربرگ وضعیت و کوچ‌ها، پاسخ‌های درخواست با فایل، پروفایل، مدارک، یادداشت داخلی، اعضا با تلفن، فعالیت). مسیر جای‌گذار کوچ از `[[...slug]]` به `[...slug]` تغییر کرد. `AnswerList` حالا export است و مسیر دانلود را می‌گیرد. حروف اول `Avatar` کروشه و گیومه را نادیده می‌گیرد.
- تست: ۱۱۱ تست API (دو تست P-37)، سناریوهای `coach-workspace` (۴ سناریو)، ۲۴ اسکرین‌شات در `docs/reviews/5.1/`.

## آن‌چه در ۴.۳ ساخته شد

- قراردادها: `COMPANY_DOC_KINDS`، `COMPANY_DOC_MAX_MB`، `CompanyDocument`، `CompanyDocumentsView` در `files.ts`.
- API: `FilesService.list` و `remove` (حذف نرم، فایل پیوندخورده حذف نمی‌شود). `CompanyDocumentsService` و مسیرهای `GET/POST /workspace/company/documents` و `DELETE /workspace/company/documents/:id` با ثبت در لاگ ممیزی. فایل درخواست تا وقتی در پیش‌نویس است «پیش‌نویس درخواست» و بعد از ارسال «درخواست ارسال‌شده» نشان داده می‌شود؛ فایل جایگزین‌شده نمایش داده نمی‌شود (P-36).
- وب: زبانه‌ی «مدارک» (`/workspace/company/documents`) با فیلتر، بارگذاری با انتخاب یا رها کردن، دانلود، حذف با تأیید، حالت خالی و فقط‌خواندنی. صفحه‌ی قفل (`GatePage`) جعبه‌ی «قدم بعدی شما» و دکمه‌ی قدم واقعی را از گام‌های داشبورد می‌گیرد. کمک‌های مشترک e2e در `e2e/company-helpers.ts`.
- پیگیری وضعیت درخواست از ۴.۲ سر جایش است (مراحل پذیرش، سابقه، پاسخ‌ها). وضعیت هر مرحله و «درخواست مدرک تکمیلی» به کار ارزیاب بستگی دارد و با فاز ۵ می‌آید.
- تست: ۱۰۹ تست API، سناریوهای `company-documents` (بارگذاری، رد فایل جعلی، حذف، فارغ‌التحصیل فقط‌خواندنی، دکمه‌ی قفل برای سه سطح)، ۲۴ اسکرین‌شات در `docs/reviews/4.3/`.

## آن‌چه در ۴.۲ب ساخته شد

- قراردادها: `packages/contracts/src/files.ts` (نوع‌های فایل و MIMEها، پسوندهای پیشنهادی، `cleanFileName`، `FileMeta`، سقف ۲۵ و پیش‌فرض ۱۰ مگابایت). نوع پرسش `file` در `forms.ts` با `fileKinds`، `maxFiles`، `maxSizeMb`؛ `validateAnswers` تعداد را بررسی می‌کند. `answerFileIds` و `ApplicationDetail.files`.
- داده (`files.prisma`): جدول `files` (مالک، کاربرد، نام، MIME تشخیص‌داده‌شده، حجم، sha256، کلید ذخیره، وضعیت اسکن، بارگذارنده، پیوند به رکورد نهایی، حذف نرم). Migration `*_files`.
- API: ماژول `files` (`FilesService`: `store` با `file-type`، `owned`، `link`، `open`؛ `storage.ts` با `DiskStorage` و `S3Storage`؛ `FILE_SCANNER` با پیاده‌سازی خالی). پیکربندی `FILES_DRIVER`، `FILES_DIR`، `FILES_S3_*` (در production بدون محل ذخیره API بالا نمی‌آید). بدنه‌ی `application/octet-stream` با `express.raw`. مسیرها: `POST /workspace/company/application/:id/files?field&name`، `GET /workspace/company/files/:id` (دانلود با `Content-Disposition`). ذخیره‌ی پیش‌نویس فقط فایل‌های همان شرکت را نگه می‌دارد؛ ارسال فایل‌ها را به درخواست پیوند می‌دهد.
- وب: `FormRenderer` پرسش فایل دارد (فهرست فایل‌ها با حجم و دانلود، برداشتن، کشیدن و رها کردن، بررسی حجم پیش از ارسال، پیام خطای سرور). فرم‌ساز: گروه «مدرک» با تنظیم نوع‌ها، تعداد و حجم. `apiUpload` در `client-api.ts`، `formatBytes` در `format.ts`. پروکسی `/api` حالا `Content-Disposition` را هم برمی‌گرداند.
- تست: ۵۵ تست contracts، ۱۰۸ تست API، سناریوهای `company-application` با بارگذاری و رد فایل جعلی، ۴۲ اسکرین‌شات در `docs/reviews/4.2b/`.

## آن‌چه در ۴.۲ ساخته شد

- قراردادها: `packages/contracts/src/applications.ts`: `applicantForm` (حذف پرسش‌های امتیاز و بخش‌های خالی‌شده)، `keepFormAnswers`، `applicationProgress` (پیشرفت هر بخش)، `submitBlockers`، اسکیماهای شروع/ذخیره/ارسال، نماهای `ApplicationPage` و `ApplicationDetail`. پیام‌های خطای فرم‌ها ارقام فارسی دارند.
- داده (`admission.prisma`): جدول `applications` (شرکت × برنامه یکتا، نسخه‌ی فرم، پاسخ‌ها JSON، وضعیت پیش‌نویس/ارسال‌شده، `profileSnapshot`، ارسال‌کننده و زمان، `enrollmentId`). Migration `20261217204839_applications`. Seed: قالب آزمایشی «فرم درخواست پذیرش» (سه بخش، یک پرسش امتیاز برای ارزیاب) روی مرحله‌ی درخواست برنامه‌ی در حال ثبت‌نام.
- API: `ApplicationsService` (سرویس عمومی admission، مالک جدول)، `FormsService.version`، `ProgramsService.applicationWindow`. `CompanyApplicationService` در companies تصمیم می‌گیرد چه کسی می‌تواند کار کند و در یک تراکنش عضویت را به متقاضی می‌برد (`lifecycle_history` با دلیل `application.submitted`). مسیرها: `GET/POST /workspace/company/application`، `PUT /workspace/company/application/:id` (ذخیره‌ی خودکار، 409)، `POST .../:id/submit`، `POST .../:id/discard`. Audit: شروع، ارسال، حذف پیش‌نویس. قدم «درخواست» داشبورد حالا پیش‌نویس را ادامه می‌دهد.
- وب: `/workspace/company/application` (`components/company/application.tsx`): انتخاب برنامه با هشدار پروفایل ناقص؛ ویرایشگر بخش‌به‌بخش با `FormRenderer` (شماره‌گذاری پیوسته)، وضعیت ذخیره، کارت پیشرفت، حذف پیش‌نویس؛ بازبینی با فهرست موانع، خلاصه‌ی پروفایل و تیم و همه‌ی پاسخ‌ها با «ویرایش»؛ پنجره‌ی تأیید ارسال؛ نمای ارسال‌شده با مراحل پذیرش، پاسخ‌ها، سابقه و پروفایل در زمان ارسال؛ حالت متقاضیِ بدون درخواست. `Dialog` در `packages/ui` حالا شناسه‌ی عنوان یکتا دارد (چند پنجره در یک صفحه).
- تست: ۵۴ تست contracts (+۴)، ۱۰۷ تست API (+۳)، ۳ سناریوی Playwright در پروژه‌ی `company-application`، ۳۴ اسکرین‌شات در `docs/reviews/4.2/`.
- پاک کردن داده‌ی آزمایشی محلی پیش از عکس: علاوه بر شرکت‌های «[آزمایشی] شرکت تازه…» و «شرکت تست…»، ردیف‌های `applications` بدون شرکت را هم پاک کنید.

## آن‌چه در ۴.۱ ساخته شد

- قراردادها: `packages/contracts/src/company-workspace.ts`: `companyProfileSchema` (نام، نوع حقوقی شرکت/تیم، شناسه‌ی ملی ۱۱ رقمی، شماره‌ی ثبت، سال شروع شمسی، شهر، صنعت، محصولات، مدل کسب‌وکار، بازار داخلی، سابقه‌ی صادرات سه‌حالته مثل طرح ۱.۳، کشورهای مقصد، تلفن، ایمیل، وب‌سایت، نشانی، رابط شرکت از اعضای تیم؛ ارقام فارسی پذیرفته می‌شود)، `profileCompletion` (چهار بخش، P-31)، `PROFILE_CONTACT_FIELDS`، `addMemberSchema`، نماهای تیم و داشبورد.
- داده: `companies.updatedById`، `company_members.title` و `addedById` (migration `company_profile`). نام، شناسه‌ی ملی و صنعت در ستون‌ها، بقیه در `companies.profile` (JSON اعتبارسنجی‌شده).
- API (`CompanyWorkspaceModule` در ماژول companies): `GET /workspace/company/dashboard`، `GET/PUT /workspace/company/profile` (409، شناسه‌ی ملی تکراری 400، Audit با قبل/بعد)، `GET/POST /workspace/company/team`، `PUT/DELETE /workspace/company/team/:id`. همه فقط روی شرکت خود کاربر؛ وضعیت بخش از همان موتور قابلیت (`company.profile` حداقل limited). سرویس‌های عمومی تازه: `UserDirectoryService.findOrCreate/signedIn`، `ProgramsService.brief`، `AdmissionService.enabledStages` (فقط نام و ترتیب مراحل).
- وب: `/workspace/dashboard` با چهار حالت (ثبت‌نام‌شده: سه قدم و برنامه‌های در حال ثبت‌نام؛ متقاضی: مراحل پذیرش برنامه بدون امتیاز، کوچ، سابقه؛ شرکت‌کننده: زمان برنامه، کوچ، سابقه؛ فارغ‌التحصیل: خلاصه و تاریخ پایان)، `/workspace/company` (پروفایل با درصد تکمیل و حالت فقط‌تماس)، `/workspace/company/team` (افزودن با موبایل، نقش، برداشتن با پنجره‌ی تأیید). `requireModule` حالا حالت‌های مجاز را می‌گیرد.
- تست: ۵۰ تست contracts (+۴)، ۱۰۴ تست API (+۳)، کل Playwright سبز (+۴ سناریو در `company-workspace`)، ۳۹ اسکرین‌شات در `docs/reviews/4.1/`.

## آن‌چه در ۳.۵ ساخته شد

- قراردادها: `packages/contracts/src/admin-content.ts`: کلیدها و معرفی بلوک‌های صفحه (`CONTENT_BLOCK_META`)، اسکیمای مقاله (نوع، عنوان، نشانی یکتا، خلاصه، متن، برچسب‌ها ≤۸، ویژه، وضعیت پیش‌نویس/منتشرشده/بایگانی، زمان انتشار؛ آینده = زمان‌بندی‌شده)، منبع، سؤال (دسته‌ی خالی = بدون دسته)، `reorderSchema`، فرم تماس (`contactMessageSchema`: ایمیل یا موبایل لازم، ارقام فارسی، فیلد تله‌ی `website`)، وضعیت پیام‌ها، `brandInputSchema` و `contrastRatio`/`BRAND_PAIRS`/`brandProblems` (هر جفت متن و زمینه ≥ ۴.۵:۱). `DEFAULT_BRAND_TOKENS` در `branding.ts`. مجوز تازه‌ی `content.brand` = سطح «اقدام حساس» بخش محتوا (P-29).
- داده (`cms.prisma`): `articles.featured`، `articles.tags`، وضعیت `archived`؛ جدول `contact_messages` (نام، ایمیل؟، موبایل؟، موضوع، پیام، وضعیت، یادداشت داخلی، رسیدگی‌کننده، IP). Migration `20261217200721_content_admin`.
- API: `ContentAdminModule` (`/admin/content/...` با گارد `admin.content`): بلوک‌ها و نسخه‌هایشان، مقاله‌ها (فهرست با شمارش وضعیت‌ها، ساخت، ویرایش با 409، نشانی تکراری 400)، منابع و سؤالات (ساخت، ویرایش، `PUT .../order` با 409 اگر فهرست عوض شده باشد)، پیام‌ها (فهرست با فیلتر «بی‌پاسخ»، باز کردن = خوانده‌شده، تغییر وضعیت و یادداشت)، هویت بصری (`GET/PUT brand`، رد جفت‌های کم‌کنتراست با خطای هر فیلد، لوگو دست نمی‌خورد). نوشتن با `content.manage` و برند با `content.brand`. `POST /contact` عمومی: تله‌ی ربات بی‌صدا دور ریخته می‌شود، ۵ پیام در ساعت برای هر IP (P-30). همه در Audit Log. اخبار عمومی اول مطلب‌های ویژه را نشان می‌دهد.
- وب (`app/(workspaces)/admin/content/`، `components/admin/content/`): زبانه‌های صفحه‌ها، اخبار و بلاگ، منابع، سؤالات متداول، پیام‌ها (با شمارنده‌ی تازه)، هویت بصری. ویرایشگر فرم‌محور هر بلوک (خانه، درباره، خدمات، تماس، فوتر) با سئو، اعتبارسنجی کنار فیلد، «انتشار» = نسخه‌ی تازه، تاریخچه‌ی نسخه‌ها و بازگرداندن نسخه‌ی قبلی. ویرایشگر مقاله با پیش‌نمایش متن، زمان‌بندی شمسی به وقت تهران، ویژه و برچسب. مرتب‌سازی سؤالات و منابع با دکمه‌ی بالا/پایین. صندوق پیام دوستونه (در موبایل یکی‌یکی). هویت بصری با انتخاب رنگ، پیش‌نمایش زنده، بررسی خوانایی و نمایش فقط‌خواندنی لوگوها. فرم تماس عمومی در `/contact` (`components/site/contact-form.tsx`).
- تست: ۱۰۱ تست API (+۴)، ۵ سناریوی Playwright در پروژه‌ی `admin-content` (کل مجموعه سبز)، ۵۶ اسکرین‌شات در `docs/reviews/3.5/`.

## آن‌چه در ۳.۴ ساخته شد

- قراردادها: `packages/contracts/src/admission.ts`: هفت مرحله‌ی پذیرش به ترتیب ثابت (فرم درخواست، بررسی رزومه، مصاحبه‌ی اولیه، زبان، دانش کسب‌وکار، روان‌شناختی، مصاحبه‌ی شورا)، مراحل همیشگی، انجام‌دهنده‌ی پیش‌فرض، `admissionSetupSchema` (قواعد P-25، P-26)، `admissionOutcome`، `admissionMissing`، `thresholdProblems`. `admin-companies.ts`: فهرست و جزئیات شرکت، `canTagCoaches`، `coachTagsSchema`. `PROGRAM_STEPS` شش مرحله شد («مراحل پذیرش» بین کارکنان و بازبینی).
- داده (`admission.prisma`): `admission_stages` (یک ردیف برای هر برنامه × نوع مرحله؛ فرم با شناسه‌ی `FormVersion`، نقش انجام‌دهنده، آستانه‌ها Decimal). تگ کوچ از جدول موجود `coach_assignments` (با `untilAt` برای سابقه).
- API: `GET/PUT /admin/programs/:id/admission` (ماژول admission؛ نوشتن با `programs.manage`، برنامه‌ی بایگانی رد، نسخه = آخرین `updatedAt` مراحل، 409، Audit با برچسب مراحل تغییرکرده). `GET /admin/companies?q&program&page`، `GET /admin/companies/:id`، `PUT /admin/companies/enrollments/:id/coaches` (ماژول تازه‌ی `CompaniesAdminModule`؛ نوشتن با `companies.manage`، فقط کوچ‌های فعال کادر همان برنامه، 409، Audit `enrollment.coaches_changed`). سرویس‌های عمومی تازه: `ProgramsService.adminSummary/titles/options`، `FormsService.choices/refs`، `UserDirectoryService.contacts`.
- وب: مرحله‌ی «مراحل پذیرش» در سازنده (خط زمانی مراحل، روشن/خاموش، انتخاب نسخه‌ی قالب با گروه «پیشنهادی»، انجام‌دهنده، هشدار نبودِ آن نقش در کادر، ارتقا به نسخه‌ی تازه‌تر، حداقل امتیاز، دو آستانه‌ی شورا با نوار سه‌ناحیه‌ای)؛ بخش پذیرش در «بازبینی و انتشار» و کمبودهای آن به‌صورت «پیشنهادی». `/admin/companies` (جست‌وجو، فیلتر برنامه، جدول/کارت) و `/admin/companies/[id]` (اعضا، هر عضویت با وضعیت، کوچ‌ها و پنجره‌ی تگ، مسیر در برنامه، سابقه‌ی کوچ‌ها).
- تست: ۴۶ تست contracts (+۳)، ۹۷ تست API (+۳)، ۵ سناریوی Playwright در پروژه‌ی `admin-admission`، کل مجموعه ۷۰ سناریو سبز، ۲۴ اسکرین‌شات در `docs/reviews/3.4/`.

## آن‌چه در ۳.۳ ساخته شد

- قراردادها: `packages/contracts/src/forms.ts`: کاربردهای قالب (فهرست §۴.۵)، ۹ نوع پرسش، `formDefinitionSchema` (بخش‌ها، پرسش‌ها با شناسه‌ی پایدار، گزینه‌ها، وزن، مقیاس امتیاز؛ شناسه‌ی تکراری و پرسش انتخابی با کمتر از دو گزینه رد می‌شود)، `publishProblems`، `validateAnswers` (اعتبارسنجی پاسخ‌ها برای همه‌ی فرم‌های آینده)، `weightedScore` (میانگین وزنی معیارهای پاسخ‌داده)، اسکیماهای API.
- داده (`packages/db/prisma/forms.prisma`): `form_templates` (پیش‌نویس JSON، وضعیت فعال/بایگانی) و `form_versions` (تعریف ثابت، شماره‌ی یکتا در هر قالب، یادداشت، منتشرکننده به‌صورت شناسه). ماژول‌های دیگر بعداً به `FormVersion.id` اشاره می‌کنند (ERD: FORM_TEMPLATE_VERSION).
- API (`forms/forms-admin.*`، ثبت در `AppModule`): `GET /admin/templates?q&purpose&status`، `GET /admin/templates/:id`، `GET /admin/templates/:id/versions/:n`، `POST /admin/templates` (با `copyOf` برای رونوشت)، `PUT /admin/templates/:id/info|draft|status`، `POST /admin/templates/:id/versions`. گارد ناوبری `admin.reports`؛ خود سرویس `templates.view`/`templates.manage` را بررسی می‌کند. کنترل نسخه با `expectedUpdatedAt` (409). Audit: ساخت، رونوشت، تغییر مشخصات، انتشار، بایگانی، بازگردانی (ذخیره‌ی خودکار پیش‌نویس ثبت نمی‌شود؛ انتشار رویداد ثبت‌شده است).
- وب: `/admin/reports` (فهرست زیربخش‌های §۱۰، P-24)؛ `/admin/reports/templates` (فیلتر کاربرد و وضعیت، جست‌وجو)؛ `/new`؛ `/[id]` فرم‌ساز با چهار زبانه (ساخت، پیش‌نمایش، نسخه‌ها، تنظیمات)؛ `/[id]/versions/[n]` نمای ثابت نسخه. `components/forms/form-renderer.tsx` (`FormRenderer`، `ScoreSummary`) جزء مشترکی است که فرم درخواست ۴.۲ و ارزیابی‌های فاز ۵ هم از آن استفاده می‌کنند.
- تست: ۴۳ تست contracts (+۴)، ۹۴ تست API (+۲)، ۳ سناریوی Playwright در پروژه‌ی `admin-templates`، ۳۳ اسکرین‌شات در `docs/reviews/3.3/`.

## آن‌چه در ۳.۲ ساخته شد

- قراردادها: `packages/contracts/src/admin-programs.ts` (وضعیت‌ها و جابه‌جایی‌های مجاز P-19، نقش‌های کارکنان و نقش پلتفرمی لازم برای هر کدام، پنج مرحله‌ی سازنده، اسکیماهای هر مرحله با `expectedUpdatedAt`، نماهای فهرست و جزئیات با `readiness`) و `jalali.ts` (تبدیل شمسی ⇄ میلادی برای ورود تاریخ، مرز روزهای تهران؛ با Intl برای ۳۰ سال روزبه‌روز آزموده شد).
- داده: ستون `programs.priceIrr` (BigInt، ریال؛ null یعنی تعیین نشده، ۰ یعنی رایگان؛ P-20). Seed: برنامه‌ی پیش‌نویس آزمایشی و مدیر ارشد آزمایشی به‌عنوان مسئول برنامه‌های آزمایشی.
- API (`programs/programs-admin.*`): `GET /admin/programs?q&status&page` (با شمارش هر وضعیت)، `GET /admin/programs/staff-candidates`، `GET /admin/programs/:id` (کارکنان، آمادگی انتشار، ۱۲ رویداد آخر)، `POST /admin/programs`، `PUT /admin/programs/:id/general|schedule|capacity|staff|status`. خواندن با `programs.view` (گارد ناوبری)، نوشتن با `programs.manage`. هر نوشتن فقط اگر نسخه عوض نشده باشد (409)، با Audit Log قبل/بعد. برنامه‌ی منتشرشده نمی‌تواند موارد لازمِ انتشار را از دست بدهد؛ بایگانی‌شده فقط‌خواندنی است (P-19).
- مرز ماژول‌ها: نام و وضعیت افراد از `UserDirectoryService` (سرویس عمومی تازه‌ی identity)، نقش‌ها از `AccessService.userIdsWithRole`، تاریخچه از `AuditService.forEntity`.
- وب (`app/(workspaces)/admin/programs/`، `components/admin/programs/`): فهرست با جست‌وجو و فیلتر وضعیت با شمارش (جدول در دسکتاپ، کارت در موبایل)؛ سازنده‌ی پنج‌مرحله‌ای مطابق طرح ۱.۳ (شِورون‌های قابل کلیک در دسکتاپ، نوار پیشرفت در موبایل، رفتن به مرحله‌ی دیگر اول ذخیره می‌کند، خلاصه و «قبل از انتشار» کنار فرم)؛ ورود تاریخ شمسی با سه فهرست روز/ماه/سال؛ صفحه‌ی مدیریت برنامه (خلاصه، تنظیمات، کارکنان، وضعیت با پنجره‌ی تأیید، تاریخچه).
- تست: ۳۹ تست contracts (+۶)، ۹۲ تست API (+۳)، ۷ سناریوی Playwright در پروژه‌ی `admin-programs`، ۴۸ اسکرین‌شات در `docs/reviews/3.2/`.

## آن‌چه در ۳.۱ ساخته شد

- مجوزها (`packages/contracts/src/access.ts`): فهرست گسترش یافت (`users.permissions`، `reports.export`، `templates.view/manage`، `backup.manage`) و `PERMISSION_AREAS` برای ماتریس بخش × سطح (دیدن، مدیریت، اقدام حساس؛ P-16). `expandPermissions` هر سطح را با «دیدن» همان بخش کامل می‌کند. موتور قابلیت حالا مجوز ادمین را فقط برای دارنده‌ی نقش مدیر حساب می‌کند. `Me.adminPermissions` فهرست مجوزهای مؤثر را به رابط می‌دهد.
- API (`identity/users-admin.*`): `GET /admin/users?q&role&status&page`، `GET /admin/users/:id` (با مجوزهای مؤثر و ۱۲ رویداد اخیر)، `POST /admin/users`، `PATCH /admin/users/:id`، `PUT /admin/users/:id/status|roles|profiles`. پروفایل‌ها (`access/permission-profiles.controller.ts`): `GET/POST /admin/permission-profiles`، `GET/PUT /admin/permission-profiles/:id` با کنترل نسخه (`expectedUpdatedAt`، 409). همه‌ی تغییرات با قبل/بعد در Audit Log. غیرفعال یا بایگانی کردن همه‌ی نشست‌های کاربر را می‌بندد. قواعد حفاظتی P-18.
- مرز ماژول‌ها: identity صاحب حساب‌هاست؛ نقش و پروفایل از `AccessService` (`rolesAndProfiles`، `replaceRoles`، `replaceProfiles`، `require`)، شرکت از `CompaniesService.membershipsFor`، فعالیت از `AuditService.forUser`.
- جدول `permission_profiles`: `key` اختیاری (فقط پروفایل‌های پیش‌فرض)، `description`، `updatedAt` (migration جدید). Seed: پروفایل «مدیر کاربران» و حساب آزمایشی 09000000023.
- وب (`app/(workspaces)/admin/users/`، `components/admin/users/`): فهرست با جدول در دسکتاپ و فهرست کارتی در موبایل، فیلترها در URL، حالت خالی و خطا و اسکلت بارگذاری؛ صفحه‌ی کاربر؛ کاربر جدید؛ پروفایل‌ها و ویرایشگر ماتریس. صفحه‌ها با `requireModule` فقط وقتی بخش برای کاربر فعال است وجود دارند؛ دکمه‌ها از `me.adminPermissions` پیروی می‌کنند و API همان قواعد را دوباره بررسی می‌کند.
- تست: ۳۳ تست contracts (+۷)، ۸۹ تست API (+۱۲)، ۹۱ سناریوی Playwright (+۸ در پروژه‌ی `admin-users`)، ۳۹ اسکرین‌شات.

## آن‌چه در ۲.۴ ساخته شد

- API: `POST /auth/otp/request` حالا `purpose` می‌گیرد (`sign_in` پیش‌فرض فقط به حساب‌های فعال پیامک می‌دهد؛ `register` به شماره‌ی بدون حساب هم؛ حساب غیرفعال هرگز). پاسخ برای همه یکسان است. سقف جدید: ۳۰ درخواست کد در ساعت برای هر IP (`OTP_MAX_PER_IP_HOUR` بیرون از production)، با ایندکس `otp_challenges(ip, createdAt)`.
- `POST /auth/register` (`registerSchema` در `packages/contracts/src/auth.ts`): کد را تأیید می‌کند، بعد در یک تراکنش کاربر، نقش `company_member` و شرکت با مالکیت کاربر را می‌سازد؛ Enrollment ساخته نمی‌شود پس شرکت سطح ۱ است. شماره‌ی دارای حساب فقط وارد می‌شود و هیچ چیز عوض نمی‌شود (`created: false`، P-15). Audit: `user.registered`، `auth.sign_up_failed`.
- مرز ماژول‌ها: `CompaniesService.createWithOwner` (اولین سرویس عمومی ماژول companies) و `AccessService.grantRole`؛ هویت جدول‌های دیگر ماژول‌ها را مستقیم نمی‌نویسد. `RegistrationService` در identity آن‌ها را در یک تراکنش کنار هم می‌گذارد.
- وب: چیدمان `(auth)` با طرح ۱.۳ (پنل آبی شِورونی در دسکتاپ، بازگشت به سایت و انتخاب تم). اجزای مشترک در `components/auth/`: `OtpInput` (۵ کادر، ارقام فارسی، چسباندن، `one-time-code`)، `CodeStep` (شمارش معکوس، ویرایش شماره، ارسال دوباره)، `MobileField`، `FormError`. `/register` دومرحله‌ای با خطای کنار هر فیلد و نام برنامه‌ی باز از `?program=`؛ `/login` بازطراحی شد؛ `/forgot-password` راهنمای بازیابی دسترسی است (P-14). کاربر واردشده از این صفحه‌ها به فضای کاری می‌رود؛ `next=` خارجی نادیده گرفته می‌شود.
- انتخاب برنامه از `?program=` فعلاً فقط نمایش داده می‌شود؛ ثبت درخواست همان برنامه در ۴.۲ (فرم درخواست) ساخته می‌شود.
- تست: ۲۶ تست contracts (+۵)، ۷۷ تست API (+۹، از جمله فایل جدید `test/otp.e2e.test.ts` برای این‌که به چه کسی پیامک می‌رود و سقف IP)، ۸۳ سناریوی Playwright (+۹ سناریوی `auth`)، ۳۴ اسکرین‌شات در `docs/reviews/2.4/`.

## آن‌چه در ۲.۳ ساخته شد

- ماژول cms گسترش یافت: بلوک‌های نسخه‌دار `about`، `services`، `contact`، `site` (طرح‌ها در `packages/contracts/src/pages.ts`) با `GET /content/:key` عمومی و `PUT /content/:key` (مجوز `content.manage`، کنترل نسخه، Audit). جدول‌های `articles` (خبر/بلاگ، پیش‌نویس/منتشرشده، انتشار زمان‌بندی‌شده) و `public_resources`. API: `GET /faq`، `GET /articles?type&page`، `GET /articles/:slug` (با مطالب مرتبط)، `GET /resources?kind`.
- اطلاعات تماس (نشانی، تلفن، ایمیل، ساعت، نقشه) پیش‌فرض `null` است و تا ورود مدیر «[جای‌گذار]» نشان داده می‌شود؛ هرگز ساخته نمی‌شود (تست دارد).
- وب: صفحه‌های `/about`، `/services`، `/resources` (فیلتر نوع)، `/news` (فیلتر خبر/بلاگ، صفحه‌بندی)، `/news/<slug>` (JSON-LD خبر/بلاگ، ۴۰۴ واقعی)، `/faq` (گروه‌بندی، جست‌وجوی فوری، JSON-LD FAQPage)، `/contact`. اجزای مشترک: `PageHero`، `CtaBand`، `RichText` (متن ساده با پاراگراف، میان‌تیتر و فهرست؛ بدون HTML)، `FilterChips`، `ArticleCard`، `pageMetadata`/`jsonLd`. فوتر متن و اطلاعات تماس را از cms می‌خواند.
- فرم تماس ساخته نشد: در مشخصات نیامده که پیام‌ها به کجا بروند (از hamed پرسیده شد).
- Seed: ۴ مطلب، یک پیش‌نویس پنهان، ۴ منبع، ۶ سؤال در دو دسته.
- تست: ۲۱ تست contracts، ۶۸ تست API (+۵)، ۲۹ سناریوی مرورگر در CI (+۵)، ۴۳ اسکرین‌شات.

## آن‌چه در ۲.۲ ساخته شد

- برنامه فیلدهای عمومی گرفت: `slug` (نشانی صفحه)، `summary` (خلاصه‌ی یک‌خطی)، `publicInfo` (معرفی و شرایط شرکت‌کنندگان، با طرح `programPublicInfoSchema` در `packages/contracts/src/programs.ts`). ویرایش آن‌ها در سازنده‌ی برنامه‌ی ادمین (فاز ۳) می‌آید.
- API: `GET /programs/public?scope=all` برنامه‌های برگزارشده را هم می‌دهد (پیش‌نویس و بایگانی هرگز)، فراخوان باز اول. `GET /programs/public/:path` با slug یا id؛ داده‌ی نامعتبر نشان داده نمی‌شود.
- وب: `/programs` (هدر جوهری با مسیر صفحه، کارت‌های جاری و پیش رو، فهرست دوره‌های برگزارشده، حالت خالی و خطا)؛ `/programs/<slug>` (معرفی، شرایط، کارت ثبت‌نام با مهلت/شروع/پایان/ظرفیت، دکمه‌ی «شروع درخواست» به `/register?program=…`، برای کاربر واردشده «ادامه در فضای کاری»، JSON-LD از نوع EducationalOccupationalProgram، ۴۰۴ واقعی). کارت‌های خانه حالا به صفحه‌ی هر برنامه می‌روند. در موبایل کارت ثبت‌نام بالای معرفی می‌آید.
- مراحل پذیرش، دوره‌ها و قیمت برنامه عمداً نمایش داده نمی‌شوند تا ماژول‌هایشان ساخته شوند (فاز ۳ و ۷)؛ چیزی ساختگی نشان داده نمی‌شود.
- اسکلت بارگذاری فقط برای خانه و فهرست برنامه‌ها (`(home)/loading.tsx`، `programs/(list)/loading.tsx`) تا صفحه‌ی ناموجود کد ۴۰۴ واقعی بدهد.
- صفحه‌های بازبینی ۱.۱ و کدشان حذف شد (`reviewEnabled` به `components/review/enabled.ts` رفت).
- تست: ۶۳ تست API (+۲)، ۲۴ سناریوی مرورگر در CI (+۳)، ۴۰ اسکرین‌شات.

## آن‌چه در ۲.۱ ساخته شد

- ماژول **cms** (`apps/api/src/modules/cms/`): جدول‌های `content_blocks`، `content_block_versions` و `faq_items`. محتوای خانه با طرح Zod در `packages/contracts/src/content.ts` اعتبارسنجی می‌شود (پیوندها فقط `/...` یا `https://`). `GET /content/home` عمومی است؛ `PUT /content/home` فقط با مجوز `content.manage`، با `expectedVersion` (جلوی بازنویسی هم‌زمان را می‌گیرد، 409)، نسخه‌ی قبلی نگه داشته می‌شود و در Audit Log ثبت می‌شود. رابط ویرایش در ۳.۵ می‌آید.
- ماژول **programs**: `GET /programs/public` فقط برنامه‌های «به‌زودی» و «در حال برگزاری»، با محاسبه‌ی باز بودن ثبت‌نام. سرویس عمومی `AccessService.can()` برای بررسی مجوز ادمین از ماژول‌های دیگر.
- وب: صفحه‌ی خانه از طرح ۱.۳ با داده‌ی زنده (نشان hero از برنامه‌ی باز، کارت برنامه‌ها با تاریخ شمسی، سؤالات متداول، دعوت پایانی)؛ سربرگ با منوی فعال و منوی موبایل (بستن با Escape و کلیک بیرون)؛ فوتر جوهری با انتخاب تم؛ حالت‌های بارگذاری، خالی و خطا؛ متادیتا، Open Graph، canonical و JSON-LD فقط با داده‌ی واقعی برند. متغیر جدید `SITE_URL`.
- Seed: یک برنامه‌ی آزمایشی «به‌زودی» با ثبت‌نام باز و ۴ سؤال متداول جای‌گذار.
- تست: ۶۱ تست API (+۵)، ۲۱ سناریوی مرورگر در CI (+۳)، ۲۱ اسکرین‌شات در `docs/reviews/2.1/`.

## آن‌چه در ۱.۳ ساخته شد

- ۱۲ صفحه‌ی قابل کلیک در `/review/screens` (کد: `apps/web/src/components/review/screens/`): خانه، جزئیات برنامه، ورود دومرحله‌ای، داشبورد شرکت، فرم درخواست مرحله‌ای، وظایف، داشبورد کوچ، ارزیابی منتور، پرونده‌ی متقاضی برای شورا، کاربران و دسترسی‌ها، ساخت برنامه، هویت بصری.
- پوسته‌ی عمومی (سربرگ، منوی موبایل، فوتر جوهری) و پوسته‌ی فضای کاری (سایدبار آرام، نوار منوی موبایل).
- ۷۳ اسکرین‌شات در `docs/reviews/1.3/`؛ تست Playwright برای بیرون‌زدگی افقی و مسیر کلیک بازدیدکننده تا داشبورد.
- اصلاح در `packages/ui`: متن sr-only داخل جدول و مراحل دیگر صفحه را در موبایل عریض نمی‌کند.

## آن‌چه در ۱.۲ ساخته شد

- `DESIGN.md` در ریشه‌ی ریپو: نقش هر رنگ، تایپوگرافی، شکل، کامپوننت‌ها، حرکت.
- توکن‌های جدید: `--color-ink-block`، `--color-on-danger`، `--color-grid`، `--radius-hero`، و رنگ نمودار `--chart-1/2` برای روشن و تیره (با ابزار اعتبارسنجی پالت dataviz بررسی شد: کوررنگی و کنتراست).
- کامپوننت‌های `packages/ui`: Field/Input/Textarea/Select/Checkbox/Radio/Switch، Alert، Dialog (بومی)، Tabs (کلید جهت RTL)، Table، StatTile، Avatar، StatePanel و Skeleton، ProgressBar، PhaseBar، ChevronSteps، ChevronField، BarChart و LineChart (تولتیپ، راهنما، خط هدف، جدول داده)، دکمه‌ی ink.
- صفحه‌ی زنده `/review/design-system` (فقط بیرون از production) و ۸ اسکرین‌شات در `docs/reviews/1.2/`؛ تست Playwright برای تب، پنجره‌ی تأیید و تولتیپ نمودار.

## آن‌چه در ۱.۱ ساخته شد

- سه جهت بصری با همان رنگ‌ها و فونت برند، هر کدام با صفحه‌ی خانه و داشبورد شرکت (داده‌ی نمونه، برچسب‌دار):
  - **الف آرام:** نزدیک‌ترین به TrustVest؛ زمینه‌ی روشن، خطوط نازک، آبی فقط برای اقدام و وضعیت.
  - **ب هندسی:** بلوک بزرگ آبی در hero، مراحل شِورون‌شکل از هندسه‌ی لوگو، دکمه‌های مشکی، نارنجی فقط برای نشانه.
  - **ج رسمی:** hero و سایدبار تیره، شماره‌گذاری سرمقاله‌ای، خطوط باریک آبی؛ حس نهاد رسمی اتاق بازرگانی.
- کد: `apps/web/src/components/review/`، مسیر `/review/directions` (در production غیرفعال و noindex).
- ۳۶ اسکرین‌شات (۳ جهت × ۲ صفحه × ۳ اندازه × روشن/تیره) در `docs/reviews/1.1/`.
- این صفحه‌ها نمونه‌ی بصری‌اند؛ بعد از انتخاب، جهت برنده به توکن‌ها و کامپوننت‌های `packages/ui` منتقل و بقیه حذف می‌شوند.

## آن‌چه در ۰.۲ ساخته شد

- مونوریپو pnpm + Turborepo: `apps/api` (NestJS 12)، `apps/web` (Next.js 16)، `packages/{contracts,db,ui,config}`، `tools/gen-module`.
- Prisma 7: یک فایل schema برای هر ماژول، migration اولیه، seed حساب‌های آزمایشی (`test-accounts.md`).
- ورود با موبایل و کد پیامکی: کد هش‌شده، انقضای ۲ دقیقه، فاصله‌ی ارسال ۶۰ ثانیه، ۵ بار در ساعت، ۵ تلاش؛ نشست قابل ابطال در کوکی HttpOnly؛ پاسخ یکسان برای شماره‌ی ناشناس؛ Audit Log ورود و خروج.
- موتور قابلیت مرکزی (`apps/api/src/modules/access/capability-engine.ts`) و Module Registry: منوی هر فضا، وضعیت فعال/محدود/پیش‌نمایش/قفل/بایگانی، Feature Flag برای هر فضا و برنامه، گارد `@RequireCapability` برای API.
- ۲۱ ماژول با manifest (نقشه‌ی ماژول‌ها)؛ تعداد بخش‌های هر فضا طبق مشخصات: شرکت ۶، کوچ ۵، منتور ۴، شورا ۳، ادمین ۸.
- وب: سایت عمومی اسکلتی، ورود دومرحله‌ای، پنج فضای کاری با سایدبار، کشوی موبایل، تم روشن/تیره/سیستم ذخیره‌شده در حساب، صفحه‌ی قفل با دکمه‌ی قدم بعدی، صفحه‌ی ۴۰۴ و خطا و اسکلت بارگذاری.
- توکن‌های رنگ و فونت از تنظیمات برند در دیتابیس (`GET /branding`).
- تست: ۱۳ تست contracts، ۵۶ تست API (ماتریس دسترسی + یکپارچه)، ۱۸ سناریوی مرورگر؛ ۸۴ اسکرین‌شات در `docs/reviews/0.2/`.
- Dockerfile برای web و api، CI در GitHub Actions، راهنمای استقرار گردو (`docs/deployment/gerdoo.md`).

## قدم بعدی دقیقاً چیست

1. ۷.۲ تیکتینگ را بساز (ماژول `support` که فعلاً فقط manifest دارد): تیکت شرکت (همه‌ی اعضای شرکت تیکت‌های شرکت را می‌بینند)، دسته، اولویت عادی/مهم/فوری، وضعیت باز/در حال بررسی/منتظر کاربر/پاسخ داده شد/بسته، پیوست، سابقه، زمان اولین پاسخ و حل، تخصیص عمومی یا اختصاصی، پاسخ‌های آماده، امتیاز رضایت، ساعات کاری، گزارش عملکرد؛ فقط شرکت و مدیر. بعد ۷.۳ گزارش‌ساز/ورود و خروج/پشتیبان/CRM (نمای مدیر روی مشکلات شرکت‌ها، P-55).
2. اگر hamed پروژه‌ی گردو را ساخت: طبق `docs/deployment/gerdoo.md` محیط Staging را راه بینداز و لینک بده.
3. اگر لوگوی SVG رسید، فایل‌ها با بخش فایل‌ها بارگذاری و در «هویت بصری» نشان داده می‌شوند.

## منتظر hamed

- هزینه‌ی برنامه کِی و چطور از شرکت گرفته شود؟ (پیشنهاد: پس از پذیرش، به‌صورت سفارش در فضای شرکت؛ P-56)
- انتخاب درگاه پرداخت واقعی و نرخ مالیات واقعی (تا آن موقع درگاه آزمایشی).
- نظر روی صفحه‌های ۵.۴، ۵.۳ (PR #21)، ۵.۲ (PR #20)، ۵.۱، ۴.۳، ۴.۲ب، ۴.۲، ۴.۱ و ۳.۵.
- آیا گردو فضای ذخیره‌سازی اشیا (S3) دارد؟ اگر نه، فایل‌ها روی دیسک ماندگار ذخیره می‌شوند (P-35).
- اطلاعات تماس واقعی (تلفن، ایمیل، نشانی، ساعت پاسخ‌گویی): حالا خودِ ادمین از «وب‌سایت و محتوا › صفحه‌ها › تماس» وارد می‌کند.
- فرم‌ها و معیارهای واقعی پذیرش و ارزیابی (اگر وجود دارند) تا به‌صورت قالب وارد شوند.
- روند تغییر شماره‌ی موبایل حساب توسط پشتیبانی (پرسش باز در `decisions.md`).
- انتخاب سرویس پیامک: تا آن موقع کد فقط در لاگ API نوشته می‌شود.
- متن واقعی سایت (درباره، خدمات، تماس، معرفی برنامه) برای فاز ۲.
- دیدن نقطه‌ی ۰.۲ (اسکرین‌شات‌ها در PR).
- پاسخ ۱۳ پرسش باز (پیش‌فرض‌های P-01 تا P-13 در `docs/decisions.md`؛ در چت پرسیده شد).
- ساخت پروژه در گردو و اتصال ریپو (یا اتصال Gerdoo MCP).
- فایل SVG چهار نسخه‌ی لوگو و رفرنس TrustVest (لازم برای فاز ۱).

## نکات فنی برای جلسه‌ی بعد

- Prisma اجازه نمی‌دهد هوش مصنوعی `migrate reset` اجرا کند؛ تست‌ها دیتابیسی را که نامش به `_test` ختم می‌شود خودشان خالی می‌کنند.
- مرورگر Playwright در محیط ابری Claude دانلود نمی‌شود؛ از `PW_CHROME_PATH=/usr/bin/google-chrome` یا (اگر نبود) `PW_CHROME_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` استفاده کن. Postgres محلی: `service postgresql start` و کاربر `radar`.
- قبل از راه‌اندازی دوباره‌ی وب هر دو را ببند: `pkill -f next-server; pkill -f web/server.js`؛ وگرنه سرور قدیمی پورت را نگه می‌دارد و صفحه‌ها «couldn’t load» می‌شوند.
- بعد از `pnpm build` وب: `rm -rf .next/standalone/apps/web/.next/static` و بعد کپی static؛ وگرنه کپی تودرتو می‌شود و chunkها ۴۰۴ می‌دهند. سرور قدیمی با `pkill -f next-server` بسته می‌شود.
- صفحه‌های پنل زیر `admin/loading.tsx` استریم می‌شوند؛ `notFound()` آن‌جا کد ۲۰۰ با صفحه‌ی «پیدا نشد» می‌دهد، پس تست مرورگر متن را بررسی کند نه کد.
- تست‌های e2e فرم تماس با سقف ۵ پیام در ساعت گیر می‌کنند؛ API محلی را با `CONTACT_MAX_PER_IP_HOUR=10000` اجرا کن (در production همیشه ۵).
- پروکسی `/api` در وب یک Route Handler است (نه rewrite) تا `API_URL` در زمان اجرا خوانده شود.
