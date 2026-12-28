import { buttonVariants, Card, StatePanel } from '@radar/ui';
import { BookOpen, Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminProgramsTabs, CourseStatusBadge, n } from '@/components/learning/bits';
import { ADMIN_COURSES, adminCourseHref } from '@/components/learning/paths';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatJalaliDate } from '@/lib/format';
import { getAdminCourses } from '@/lib/server-api';

export const metadata: Metadata = { title: 'دوره‌های آموزشی' };

const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });

/** Admin › Programs & activities › courses (Admin spec §4.3 C, §4.4, P-45). */
export default async function AdminCoursesPage() {
  await requireModule('admin', 'admin.programs');
  const data = await getAdminCourses().catch(() => null);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold md:text-[28px]">برنامه‌ها و فعالیت‌ها</h1>
          <p className="mt-1 text-muted">دوره‌ها مستقل ساخته می‌شوند و به یک یا چند برنامه داده می‌شوند؛ شرکت‌های پذیرفته‌شده‌ی آن برنامه‌ها یاد می‌گیرند.</p>
        </div>
        {data?.editable ? (
          <Link href={`${ADMIN_COURSES}/new`} className={buttonVariants({ variant: data.courses.length ? 'accent' : 'primary' })}><Plus aria-hidden /> دوره‌ی جدید</Link>
        ) : null}
      </div>
      <AdminProgramsTabs active="courses" />
      {!data ? (
        <Card role="alert" className="px-6 py-14 text-center"><div className="font-semibold text-text-strong">دوره‌ها بارگذاری نشد</div><p className="mt-1 text-sm text-muted">اتصال را بررسی کنید و صفحه را دوباره باز کنید.</p></Card>
      ) : data.courses.length ? (
        <Card className="min-w-0 overflow-hidden p-0">
          <ul className="divide-y divide-border">
            {data.courses.map((c) => (
              <li key={c.id}>
                <Link href={adminCourseHref(c.id)} className="flex flex-col gap-2 p-4 hover:bg-surface-2 md:flex-row md:items-center md:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-text-strong">{c.title}</span>
                      <CourseStatusBadge status={c.status} />
                    </div>
                    <p className="mt-1 text-[13.5px] text-muted">{c.programs.length ? c.programs.map((p) => p.title).join('، ') : 'هنوز به برنامه‌ای داده نشده'}</p>
                  </div>
                  <div className="flex shrink-0 gap-4 text-[13px] text-muted">
                    <span className="tabular">{`${n(c.lessons)} درس`}</span>
                    <span>{`به‌روز در ${day(c.updatedAt)}`}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card className="min-w-0">
          <StatePanel
            icon={<BookOpen aria-hidden />}
            title="هنوز دوره‌ای ساخته نشده"
            description="دوره بسازید، درس‌ها و ویدئوها را از کتابخانه‌ی منابع به آن اضافه کنید و آن را به برنامه‌ها بدهید."
            action={data.editable ? <Link href={`${ADMIN_COURSES}/new`} className={buttonVariants({ variant: 'accent' })}><Plus aria-hidden /> دوره‌ی جدید</Link> : undefined}
          />
        </Card>
      )}
    </div>
  );
}
