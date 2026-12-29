import { BadRequestException, StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import { BRAND_FONT_MAX_MB, BRAND_LOGO_MAX_MB, FEATURED_IMAGE_MAX_MB, MAX_UPLOAD_MB, VIDEO_MAX_MB } from '@radar/contracts';
import cookieParser from 'cookie-parser';
import { json, raw } from 'express';

/** Shared by main.ts and tests so both run the exact same pipeline. */
export function configureApp(app: INestApplication): INestApplication {
  app.use(cookieParser());
  // One 512 KiB cover (base64) plus the article. Keep the global JSON ceiling unchanged.
  // Nest detects an existing global JSON parser by function name, even on a mounted path.
  const publishingJson = json({ limit: '850kb', inflate: false });
  app.use('/v1/content/articles', publishingJson.bind(null));
  // File uploads arrive as a raw application/octet-stream body (P-35); JSON routes are unaffected.
  // The learning library also takes videos, so its uploads get a larger ceiling (6.2a, P-45).
  app.use('/admin/learning/library', raw({ type: 'application/octet-stream', limit: `${VIDEO_MAX_MB + 1}mb` }));
  app.use('/admin/content/brand/logo', raw({ type: 'application/octet-stream', limit: `${BRAND_LOGO_MAX_MB}mb` }));
  app.use('/admin/content/featured-images', raw({ type: 'application/octet-stream', limit: `${FEATURED_IMAGE_MAX_MB}mb` }));
  app.use('/admin/featured-images', raw({ type: 'application/octet-stream', limit: `${FEATURED_IMAGE_MAX_MB}mb` }));
  app.use('/admin/content/brand/font', raw({ type: 'application/octet-stream', limit: `${BRAND_FONT_MAX_MB}mb` }));
  app.use(raw({ type: 'application/octet-stream', limit: `${MAX_UPLOAD_MB + 1}mb` }));
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      // One readable Persian message for the form, plus per-field messages.
      exceptionFactory: (issues) => {
        const fields: Record<string, string> = {};
        for (const i of issues) {
          const key = (i.path ?? []).map((p) => (typeof p === 'object' ? String(p.key) : String(p))).join('.') || '_';
          fields[key] ??= i.message;
        }
        return new BadRequestException({ statusCode: 400, message: issues[0]?.message ?? 'ورودی نامعتبر است.', fields });
      },
    }),
  );
  app.enableShutdownHooks();
  return app;
}
