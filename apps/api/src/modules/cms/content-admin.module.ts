import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Module, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, Req } from '@nestjs/common';
import {
  BRAND_LOGO_SLOTS,
  BRAND_FONT_WEIGHTS,
  CONTENT_BLOCK_KEYS,
  articleQuerySchema,
  contactMessageSchema,
  createArticleSchema,
  messageQuerySchema,
  reorderSchema,
  saveBrandSchema,
  saveFaqSchema,
  saveResourceSchema,
  updateArticleSchema,
  updateMessageSchema,
  type ContentBlockKey,
} from '@radar/contracts';
import { z } from 'zod';
import { clientIp, CurrentUser, Public, type RadarRequest, type SessionUser } from '../../core/http.js';
import { AccessModule } from '../access/access.module.js';
import { RequireCapability } from '../access/capability.guard.js';
import { BrandingModule } from '../branding/branding.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { FilesModule } from '../files/files.module.js';
import { PublishingController, PublishingGuard } from './publishing.controller.js';
import { CmsModule } from './cms.module.js';
import { ContentAdminService, type Actor } from './content-admin.service.js';
import { ContactDashboardWidget } from './dashboard-widget.js';

const actor = (user: SessionUser, req: RadarRequest): Actor => ({ id: user.id, ip: clientIp(req) });
const blockKey = (key: string): ContentBlockKey => {
  if (!(CONTENT_BLOCK_KEYS as string[]).includes(key)) throw new NotFoundException('این بخش محتوا وجود ندارد.');
  return key as ContentBlockKey;
};
const logoVersion = z.union([z.literal('none'), z.iso.datetime({ offset: true })]);
const logoUploadQuery = z.object({ name: z.string().min(1).max(200), expectedUpdatedAt: logoVersion });
const logoRemoveQuery = z.object({ expectedUpdatedAt: logoVersion });
const logoSlot = z.enum(BRAND_LOGO_SLOTS);
const parseSlot = (slot: string) => {
  const v = logoSlot.safeParse(slot);
  if (!v.success) throw new NotFoundException('جایگاه لوگو وجود ندارد.');
  return v.data;
};
const fontQuery = z.object({ name: z.string().min(1).max(200), variable: z.enum(['true', 'false']), weight: z.enum(BRAND_FONT_WEIGHTS).optional(), reset: z.enum(['true', 'false']).optional(), expectedUpdatedAt: z.union([z.literal('none'), z.iso.datetime({ offset: true })]) });
const versionQuery = z.object({ version: z.coerce.number().int().min(1).optional() });

/** Admin › Website & Content. Reads need content.view (the nav item); the service checks every change. */
@Controller('admin/content')
@RequireCapability('admin.content')
export class ContentAdminController {
  constructor(private readonly content: ContentAdminService) {}

  @Get('blocks')
  blocks() {
    return this.content.blocks();
  }

  /** `?version=n` loads an older version into the editor (saving it makes a new version). */
  @Get('blocks/:key')
  block(@Param('key') key: string, @Query({ schema: versionQuery }) q: z.output<typeof versionQuery>) {
    return this.content.block(blockKey(key), q.version);
  }

  @Get('articles')
  articles(@Query({ schema: articleQuerySchema }) q: z.output<typeof articleQuerySchema>) {
    return this.content.articles(q);
  }

  @Get('articles/:id')
  article(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.article(id);
  }

  @Post('articles')
  createArticle(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: createArticleSchema }) body: z.output<typeof createArticleSchema>) {
    return this.content.createArticle(actor(user, req), body);
  }

  @Put('articles/:id')
  updateArticle(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateArticleSchema }) body: z.output<typeof updateArticleSchema>) {
    return this.content.updateArticle(actor(user, req), id, body.article, body.expectedUpdatedAt);
  }

  @Get('resources')
  resources() {
    return this.content.resources();
  }

  @Post('resources')
  createResource(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: saveResourceSchema }) body: z.output<typeof saveResourceSchema>) {
    return this.content.saveResource(actor(user, req), null, body.resource);
  }

  @Put('resources/order')
  orderResources(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: reorderSchema }) body: z.output<typeof reorderSchema>) {
    return this.content.reorder(actor(user, req), 'resources', body.ids);
  }

  @Put('resources/:id')
  updateResource(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: saveResourceSchema }) body: z.output<typeof saveResourceSchema>) {
    return this.content.saveResource(actor(user, req), id, body.resource, body.expectedUpdatedAt);
  }

  @Get('faq')
  faq() {
    return this.content.faq();
  }

  @Post('faq')
  createFaq(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: saveFaqSchema }) body: z.output<typeof saveFaqSchema>) {
    return this.content.saveFaq(actor(user, req), null, body.item);
  }

  @Put('faq/order')
  orderFaq(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: reorderSchema }) body: z.output<typeof reorderSchema>) {
    return this.content.reorder(actor(user, req), 'faq', body.ids);
  }

  @Put('faq/:id')
  updateFaq(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: saveFaqSchema }) body: z.output<typeof saveFaqSchema>) {
    return this.content.saveFaq(actor(user, req), id, body.item, body.expectedUpdatedAt);
  }

  @Get('messages')
  messages(@Query({ schema: messageQuerySchema }) q: z.output<typeof messageQuerySchema>) {
    return this.content.messages(q);
  }

  /** Opening a message marks it read for those who may manage the inbox. */
  @Post('messages/:id/open')
  @HttpCode(200)
  openMessage(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.content.openMessage(actor(user, req), id);
  }

  @Put('messages/:id')
  updateMessage(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateMessageSchema }) body: z.output<typeof updateMessageSchema>) {
    return this.content.updateMessage(actor(user, req), id, body);
  }

  @Get('brand')
  brand() {
    return this.content.brand();
  }

  @Post('brand/logo/:slot')
  uploadLogo(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('slot') slot: string, @Query({ schema: logoUploadQuery }) q: z.output<typeof logoUploadQuery>) {
    if (!Buffer.isBuffer(req.body)) throw new BadRequestException('فایل لوگو را انتخاب کنید.');
    return this.content.uploadLogo(actor(user, req), parseSlot(slot), { name: q.name, body: req.body }, q.expectedUpdatedAt === 'none' ? null : q.expectedUpdatedAt);
  }

  @Delete('brand/logo/:slot')
  removeLogo(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('slot') slot: string, @Query({ schema: logoRemoveQuery }) q: z.output<typeof logoRemoveQuery>) {
    return this.content.removeLogo(actor(user, req), parseSlot(slot), q.expectedUpdatedAt === 'none' ? null : q.expectedUpdatedAt);
  }

  @Post('brand/font')
  uploadFont(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Query({ schema: fontQuery }) q: z.output<typeof fontQuery>) {
    if (!Buffer.isBuffer(req.body)) throw new BadRequestException('فایل قلم را انتخاب کنید.');
    return this.content.uploadFont(actor(user, req), { name: q.name, body: req.body, variable: q.variable === 'true', weight: q.weight, reset: q.reset === 'true' }, q.expectedUpdatedAt === 'none' ? null : q.expectedUpdatedAt);
  }

  @Put('brand')
  saveBrand(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: saveBrandSchema }) body: z.output<typeof saveBrandSchema>) {
    return this.content.saveBrand(actor(user, req), body.brand, body.expectedUpdatedAt);
  }
}

/** Public: the contact form on /contact (D-13). */
@Controller('contact')
export class ContactController {
  constructor(private readonly content: ContentAdminService) {}

  @Public()
  @Post()
  @HttpCode(201)
  submit(@Req() req: RadarRequest, @Body({ schema: contactMessageSchema }) body: z.output<typeof contactMessageSchema>) {
    return this.content.submitMessage(body, clientIp(req));
  }
}

/** Separate from CmsModule so it can use identity (names of editors) without an import cycle. */
@Module({
  imports: [AccessModule, IdentityModule, CmsModule, BrandingModule, FilesModule],
  controllers: [PublishingController, ContentAdminController, ContactController],
  providers: [PublishingGuard, ContentAdminService, ContactDashboardWidget],
})
export class ContentAdminModule {}
