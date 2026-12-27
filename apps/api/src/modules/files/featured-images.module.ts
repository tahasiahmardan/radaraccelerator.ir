import { BadRequestException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, Res, StreamableFile } from '@nestjs/common';
import { homeContentSchema, FEATURED_IMAGE_MAX_MB, FILE_KIND_MIMES, PUBLIC_PROGRAM_STATUSES } from '@radar/contracts';
import type { Response } from 'express';
import { CurrentUser, Public, type RadarRequest, type SessionUser } from '../../core/http.js';
import { PrismaService } from '../../core/prisma.service.js';
import { AccessModule } from '../access/access.module.js';
import { AccessService } from '../access/access.service.js';
import { RequireCapability } from '../access/capability.guard.js';
import { FilesModule } from './files.module.js';
import { FEATURED_OWNER, FilesService } from './files.service.js';

const PURPOSE = 'featured_image';
export const ARTICLE_IMAGE_PURPOSE = 'article_featured_image';

/** A reference can only target a live raster image uploaded through this module. Undefined preserves the current cover. */
export async function validateFeaturedImage(prisma: PrismaService, id?: string | null, purpose = PURPOSE): Promise<void> {
  if (!id) return;
  const row = await prisma.client.storedFile.findFirst({ where: {
    id, ownerType: FEATURED_OWNER.type, ownerId: FEATURED_OWNER.id, purpose,
    deletedAt: null, mime: { in: [...FILE_KIND_MIMES.image] },
  }, select: { id: true } });
  if (!row) throw new BadRequestException('تصویر شاخص معتبر نیست.');
}

export async function streamImage(prisma: PrismaService, files: FilesService, id: string, res: Response, purpose = PURPOSE) {
  await validateFeaturedImage(prisma, id, purpose).catch(() => { throw new NotFoundException('تصویر پیدا نشد.'); });
  const image = await files.open(FEATURED_OWNER, id);
  res.setHeader('Content-Type', image.mime);
  res.setHeader('Content-Length', String(image.meta.size));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  return new StreamableFile(image.stream);
}

@Controller('admin/featured-images')
@RequireCapability('admin.programs')
class AdminFeaturedImagesController {
  constructor(private readonly files: FilesService, private readonly access: AccessService, private readonly prisma: PrismaService) {}

  @Post()
  async upload(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Query('name') name: string) {
    await this.access.require(user.id, 'programs.manage');
    const body = (req as unknown as { body: unknown }).body;
    if (!Buffer.isBuffer(body)) throw new BadRequestException('فایل دریافت نشد.');
    return this.files.store({ owner: FEATURED_OWNER, purpose: PURPOSE, name: String(name ?? 'image'), body, kinds: ['image'], maxMb: FEATURED_IMAGE_MAX_MB, actorId: user.id });
  }

  @Get(':id')
  image(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    return streamImage(this.prisma, this.files, id, res);
  }
}

@Controller('admin/content/featured-images')
@RequireCapability('admin.content')
class ContentFeaturedImagesController {
  constructor(private readonly files: FilesService, private readonly access: AccessService, private readonly prisma: PrismaService) {}

  @Post()
  async upload(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Query('name') name: string) {
    await this.access.require(user.id, 'content.manage');
    const body = (req as unknown as { body: unknown }).body;
    if (!Buffer.isBuffer(body)) throw new BadRequestException('فایل دریافت نشد.');
    return this.files.store({ owner: FEATURED_OWNER, purpose: ARTICLE_IMAGE_PURPOSE, name: String(name ?? 'image'), body, kinds: ['image'], maxMb: FEATURED_IMAGE_MAX_MB, actorId: user.id });
  }

  @Get(':id')
  image(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    return streamImage(this.prisma, this.files, id, res, ARTICLE_IMAGE_PURPOSE);
  }
}

@Controller('featured-images')
class PublicFeaturedImagesController {
  constructor(private readonly files: FilesService, private readonly prisma: PrismaService) {}

  // Only promotional images attached to published records are public; not source files, drafts or archived records.
  @Public()
  @Get(':id')
  async image(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    const [program, course, article] = await Promise.all([
      this.prisma.client.program.findFirst({ where: { coverFileId: id, status: { in: [...PUBLIC_PROGRAM_STATUSES] } }, select: { id: true } }),
      this.prisma.client.course.findFirst({ where: { coverFileId: id, status: 'published' }, select: { id: true } }),
      this.prisma.client.article.findFirst({ where: { coverFileId: id, status: 'published', publishedAt: { lte: new Date() } }, select: { id: true } }),
    ]);
    if (article) return streamImage(this.prisma, this.files, id, res, ARTICLE_IMAGE_PURPOSE);
    if (program || course) return streamImage(this.prisma, this.files, id, res);

    // Check only the current, valid home block. History and unsubmitted uploads stay private.
    const home = await this.prisma.client.contentBlock.findUnique({ where: { key: 'home' }, select: { data: true } });
    const parsed = homeContentSchema.safeParse(home?.data);
    const journey = parsed.success ? parsed.data.journey : null;
    if (journey?.desktopFileId === id || journey?.mobileFileId === id) {
      return streamImage(this.prisma, this.files, id, res, ARTICLE_IMAGE_PURPOSE);
    }
    throw new NotFoundException('تصویر پیدا نشد.');
  }
}

@Module({ imports: [FilesModule, AccessModule], controllers: [AdminFeaturedImagesController, ContentFeaturedImagesController, PublicFeaturedImagesController] })
export class FeaturedImagesModule {}
