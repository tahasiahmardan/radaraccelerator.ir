/** Existing CMS blocks can still have the original default copy. Preserve custom labels. */
export function ctaLabel({ label, href }: { label: string; href: string }) {
  const path = href.split(/[?#]/, 1)[0]?.replace(/\/$/, '');
  const text = label.trim().replace(/[‌\s]+/g, ' ');
  if (path === '/register' && /^ثبت ?نام شرکت$/.test(text)) return 'ثبت نام';
  if (path === '/contact' && /^صفحه(?: ی|ٔ)? تماس(?: با ما)?$/.test(text)) return 'تماس با ما';
  return label;
}
