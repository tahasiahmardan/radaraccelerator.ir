import { z } from 'zod';

/**
 * Public face of a program (Public Website › Programs and Program Details). Admin edits these in the
 * program builder (phase 3). Admission stages, courses and pricing appear here once their modules exist;
 * the public page never shows a stage or course the program has not configured.
 */
export const PROGRAM_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const line = (max: number) => z.string().trim().min(1, 'این فیلد را پر کنید.').max(max, `حداکثر ${max} کاراکتر.`);

export const programPublicInfoSchema = z.object({
  /** Plain text; blank lines separate paragraphs. */
  description: z.string().trim().max(6000, 'حداکثر ۶۰۰۰ کاراکتر.').nullable(),
  /** Who the program is for: short criteria, shown as a checklist. */
  eligibility: z.array(line(200)).max(10, 'حداکثر ۱۰ مورد.'),
});
export type ProgramPublicInfo = z.infer<typeof programPublicInfoSchema>;
export const EMPTY_PROGRAM_PUBLIC_INFO: ProgramPublicInfo = { description: null, eligibility: [] };

export type PublicProgramStatus = 'upcoming' | 'ongoing' | 'completed';

export interface PublicProgram {
  coverImageUrl?: string | null;
  id: string;
  /** Path segment for /programs/<path>: the slug, or the id when no slug is set. */
  path: string;
  title: string;
  summary: string | null;
  status: PublicProgramStatus;
  /** Calendar dates, YYYY-MM-DD. */
  startsOn: string | null;
  endsOn: string | null;
  /** Instants, ISO 8601 UTC. */
  applyFrom: string | null;
  applyUntil: string | null;
  capacity: number | null;
  /** True while now is inside the application window. */
  applicationOpen: boolean;
}

export interface PublicProgramDetail extends PublicProgram, ProgramPublicInfo {}
