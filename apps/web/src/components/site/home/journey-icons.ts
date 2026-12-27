import type { JourneyIcon } from '@radar/contracts';
import {
  ChartNoAxesCombined, ClipboardCheck, ContactRound, Earth, FileText,
  GraduationCap, Handshake, MessagesSquare, Package, Target, type LucideIcon,
} from 'lucide-react';

export const journeyIcons: Record<JourneyIcon, { Icon: LucideIcon; label: string }> = {
  contact: { Icon: ContactRound, label: 'پروفایل شرکت' },
  assessment: { Icon: ClipboardCheck, label: 'ارزیابی' },
  messages: { Icon: MessagesSquare, label: 'گفت‌وگو' },
  earth: { Icon: Earth, label: 'بازار جهانی' },
  target: { Icon: Target, label: 'هدف' },
  package: { Icon: Package, label: 'بسته‌بندی' },
  chart: { Icon: ChartNoAxesCombined, label: 'رشد' },
  documents: { Icon: FileText, label: 'اسناد' },
  handshake: { Icon: Handshake, label: 'همکاری' },
  training: { Icon: GraduationCap, label: 'آموزش' },
};
