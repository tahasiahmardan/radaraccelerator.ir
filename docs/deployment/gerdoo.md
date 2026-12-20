# استقرار روی گردو کلاد (D-11)

دامنه: `radaraccelerator.ir`. دو محیط جدا داریم:
- **Staging** برای بازبینی و آزمون با کاربران.
- **Production** برای انتشار نهایی.

راهنمای نگهداری روزانه، به‌روزرسانی، بازگشت به نسخه‌ی قبل و رخدادها در `docs/launch/runbook.md` است.

## رفع خطای نصب pnpm در گردو

**نوع سرویس Static / Static Site مناسب این ریپو نیست.** وب با Next.js در حالت standalone اجرا می‌شود و API نیز NestJS و PostgreSQL لازم دارد؛ خروجی صرفاً HTML نیست.

اگر لاگ عبارت `Using Gerdoo static builder` یا خطای
`ERR_PNPM_CONFIG_CONFLICT_BUILT_DEPENDENCIES` را دارد، ساخت خودکار گردو در حال اجرای
`pnpm install --frozen-lockfile --config.dangerously-allow-all-builds=true` است.
در pnpm 10.28.0 این پرچم به‌صورت داخلی `neverBuiltDependencies` را مقداردهی می‌کند
و با `onlyBuiltDependencies` در workspace تداخل دارد. حذف allowlist یا فعال کردن
اجرای اسکریپت تمام وابستگی‌ها راه‌حل امن نیست.

در پنل گردو از نوع اپلیکیشن / ساخت با Dockerfile استفاده کنید، نه Static و نه ساخت خودکار
با دستور بالا. برای web مسیر Dockerfile برابر `apps/web/Dockerfile` و برای API برابر
`apps/api/Dockerfile` است؛ در هر دو سرویس context برابر ریشه ریپو (`.`) است.
Dockerfileهای پروژه با نسخه pnpm مشخص‌شده در package.json و با frozen lockfile نصب می‌کنند
و اجرای نامحدود build script را صراحتاً غیرفعال می‌کنند. اگر امکان تنظیم mirror مورد اعتماد
به‌عنوان build argument وجود دارد، `NPM_REGISTRY` را برای هر دو سرویس تنظیم کنید (اختیاری؛
مثلاً `https://mirrors.gerdoo.cloud/npm/`). اطلاعات محرمانه را در build argument وارد نکنید.

برای بررسی تنظیمات نصب و lockfile بدون اجرای اسکریپت‌های وابستگی‌ها:
```bash
corepack enable
pnpm install --frozen-lockfile --lockfile-only --ignore-scripts --config.dangerously-allow-all-builds=false
```

پس از تغییر نوع سازنده و استقرار مجدد، لاگ نباید از Gerdoo static builder استفاده کند.
اگر سرویس قبلی Static بوده و امکان تغییر نوع ندارد، سرویس اپلیکیشن جدید بسازید؛
پیش از انتقال دامنه، سلامت API و صفحه login وب را بررسی کنید.

## ۱. سرویس‌ها در هر محیط

| سرویس | نوع در گردو | ساخت | پورت | منابع پیشنهادی (Production) | دامنه (Staging / Production) |
| --- | --- | --- | --- | --- | --- |
| web | اپلیکیشن از Git | `apps/web/Dockerfile` (context: ریشه‌ی ریپو) | 3000 | ۲ نمونه، هر کدام ۱ هسته و ۱ گیگابایت | `staging.radaraccelerator.ir` / `radaraccelerator.ir` و `www` |
| api | اپلیکیشن از Git | `apps/api/Dockerfile` (context: ریشه‌ی ریپو) | 4000 | ۱ نمونه، ۲ هسته و ۱ گیگابایت، دیسک ماندگار برای فایل‌ها و پشتیبان‌ها | فقط داخلی؛ web به آن وصل می‌شود |
| postgres | دیتابیس مدیریت‌شده PostgreSQL **16** | — | 5432 | ۲ هسته و ۴ گیگابایت | داخلی |

- شاخه‌ها: Staging از `main` ساخته می‌شود و Production از تگ‌های انتشار (`v*`، مثلاً `v1.0.0`).
- Redis فعلاً لازم نیست.
- اندازه‌ها بر اساس تست بار انتخاب شده‌اند (`docs/launch/load-test.md`).

## ۲. متغیرها

### api

| متغیر | Staging | Production | توضیح |
| --- | --- | --- | --- |
| `DATABASE_URL` | آدرس PostgreSQL گردو | آدرس PostgreSQL گردو | اگر گردو SSL می‌خواهد، `?sslmode=require` را آخر آدرس بگذارید |
| `APP_ENV` | `staging` | `production` | |
| `WEB_ORIGIN` | `https://staging.radaraccelerator.ir` | `https://radaraccelerator.ir` | برای جلوگیری از CSRF؛ باید دقیقاً همان آدرس سایت باشد |
| `ADMIN_MOBILE` | شماره‌ی مدیر ارشد | شماره‌ی مدیر ارشد | **فقط برای اولین راه‌اندازی.** اگر هنوز مدیر ارشدی وجود نداشته باشد، یکی با این شماره ساخته می‌شود |
| `ADMIN_NAME` | نام مدیر ارشد | نام مدیر ارشد | اختیاری |
| `OTP_DEV_FIXED_CODE` | `11111` (تا وصل شدن سرویس پیامک) | **تعریف نشود.** اگر تعریف شود، API بالا نمی‌آید | |
| `SEED_ON_START` | `true` (حساب‌های آزمایشی) | **تعریف نشود** | روی Production نادیده گرفته می‌شود |
| `FILES_DRIVER` | `disk` | `s3` اگر فضای ذخیره‌سازی اشیای گردو فعال است؛ وگرنه `disk` | |
| `FILES_DIR` | `/data/files` | با `disk` **لازم است** | روی دیسک ماندگار |
| `FILES_S3_BUCKET`، `FILES_S3_ENDPOINT`، `FILES_S3_REGION`، `FILES_S3_ACCESS_KEY_ID`، `FILES_S3_SECRET_ACCESS_KEY` | — | با `s3` | P-35 |
| `BACKUP_DIR` | `/data/backups` | **لازم است** | روی دیسک ماندگار، جدا از دیتابیس (P-67) |
| `BACKUP_SCHEDULER` | — | — | اگر API بیش از یک نمونه شد، روی بقیه‌ی نمونه‌ها `off` شود |
| `APP_VERSION` | تگ یا commit | تگ انتشار، مثلاً `v1.0.0` | در «تنظیمات سیستم» نمایش داده می‌شود |
| `SESSION_DAYS` | — | — | مدت اعتبار نشست؛ پیش‌فرض ۳۰ روز |

### web

| متغیر | مقدار |
| --- | --- |
| `API_URL` | آدرس داخلی سرویس api در گردو، مثلاً `http://api:4000` |
| `APP_ENV` | `staging` یا `production` |
| `SITE_URL` | `https://staging.radaraccelerator.ir` یا `https://radaraccelerator.ir` (برای لینک‌های کامل و canonical صفحه‌های عمومی) |

کلیدهای محرمانه فقط در بخش متغیرهای گردو نگه داشته می‌شوند و هرگز در ریپو قرار نمی‌گیرند.

## ۳. اولین راه‌اندازی (قدم‌به‌قدم)

1. در گردو یک پروژه بسازید و ریپوی GitHub را به آن وصل کنید.
2. یک PostgreSQL 16 مدیریت‌شده بسازید و `DATABASE_URL` آن را بردارید.
3. سرویس **api** را از `apps/api/Dockerfile` بسازید. context ریشه‌ی ریپو است و پورت 4000. یک دیسک ماندگار در `/data` به آن وصل کنید و متغیرهای جدول بالا را بگذارید، از جمله `ADMIN_MOBILE`.
4. سرویس **web** را از `apps/web/Dockerfile` بسازید. پورت 3000 است و `API_URL` باید به آدرس داخلی api اشاره کند.
5. دامنه را به web وصل کنید و SSL را از گردو فعال کنید.
6. استقرار را شروع کنید. API خودش این کارها را انجام می‌دهد:
   - migrationها را اجرا می‌کند.
   - تنظیمات پایه را می‌سازد: رنگ‌های برند و پروفایل‌های مجوز.
   - با `ADMIN_MOBILE` اولین مدیر ارشد را می‌سازد.
7. آزمون سلامت:
   - `GET /health` روی api باید ۲۰۰ برگرداند.
   - صفحه‌ی `/login` روی web باید باز شود.
   - با شماره‌ی مدیر ارشد وارد شوید.
8. در پنل مدیر، بخش «گزارش‌ها ← تنظیمات سیستم» را باز کنید و ببینید کدام اتصال‌ها هنوز «آزمایشی» یا «وصل‌نشده» هستند.
9. بعد از ورود موفق، `ADMIN_MOBILE` را می‌توانید پاک کنید. وقتی مدیر ارشد وجود داشته باشد، این متغیر دیگر کاری نمی‌کند.

## ۴. پیش از باز کردن Production برای همه

موارد بازِ `docs/process/inputs-needed.md` باید بسته شوند:
- درگاه پرداخت
- نرخ مالیات
- مشخصات حقوقی فروشنده
- سرویس پیامک و ایمیل
- پشتیبان‌گیری گردو و S3

تا وقتی سرویس پیامک وصل نشده، روی Production کسی نمی‌تواند وارد شود، چون کد ورود فرستاده نمی‌شود. این تنها مانع واقعی راه‌اندازی است.
