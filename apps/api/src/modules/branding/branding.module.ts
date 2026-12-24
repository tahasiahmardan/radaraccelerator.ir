import { BadRequestException, Controller, Get, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Res, StreamableFile } from '@nestjs/common';
import { brandLogoUrl, CUSTOM_BRAND_FONT, DEFAULT_BRAND_TOKENS, staticBrandFontWeights, type BrandFontWeight, type BrandLogoSlot, type BrandFontAsset, type BrandInput, type BrandTokens } from '@radar/contracts';
import type { Response } from 'express';
import { Public } from '../../core/http.js';
import { PrismaService } from '../../core/prisma.service.js';
import { FilesModule } from '../files/files.module.js';
import { BRAND_OWNER, FilesService } from '../files/files.service.js';

/** Public service of the branding module: the one row of brand settings (Admin spec §7.4). */
@Injectable()
export class BrandingService {
  constructor(private readonly prisma: PrismaService, private readonly files: FilesService) {}

  async tokens(): Promise<BrandTokens | null> {
    const row = await this.prisma.client.brandSetting.findUnique({ where: { id: 'default' } });
    return (row?.tokens as unknown as BrandTokens) ?? null;
  }

  fallback(): BrandTokens {
    return DEFAULT_BRAND_TOKENS;
  }

  async row(): Promise<{ tokens: BrandTokens; updatedAt: Date; updatedBy: string | null } | null> {
    const row = await this.prisma.client.brandSetting.findUnique({ where: { id: 'default' } });
    return row ? { tokens: { ...DEFAULT_BRAND_TOKENS, ...(row.tokens as object) } as BrandTokens, updatedAt: row.updatedAt, updatedBy: row.updatedBy } : null;
  }

  /**
   * Saves the editable tokens; logo files are kept as they are (they change only through the files
   * module, never by recolouring). Returns null when someone else saved in between.
   */
  async save(input: BrandInput, actorId: string, expectedUpdatedAt: string | null, customFont?: BrandFontAsset, logo?: BrandTokens['logo']): Promise<true | null> {
    const current = await this.row();
    if ((current?.updatedAt.toISOString() ?? null) !== expectedUpdatedAt) return null;
    const tokens = { ...(current?.tokens ?? DEFAULT_BRAND_TOKENS), ...input, ...(customFont ? { customFont } : {}), ...(logo ? { logo } : {}) } as BrandTokens;
    if (tokens.fontFamily === CUSTOM_BRAND_FONT && !tokens.customFont) throw new BadRequestException('ابتدا فایل قلم را بارگذاری کنید.');
    if (!current) {
      await this.prisma.client.brandSetting.create({ data: { id: 'default', tokens: tokens as object, updatedBy: actorId } });
      return true;
    }
    const { count } = await this.prisma.client.brandSetting.updateMany({ where: { id: 'default', updatedAt: current.updatedAt }, data: { tokens: tokens as object, updatedBy: actorId } });
    return count ? true : null;
  }
  /** Upload and activate a font, retaining the current colours and logos. */
  async uploadFont(input: { name: string; body: Buffer; variable: boolean; weight?: BrandFontWeight; reset?: boolean }, actorId: string, expectedUpdatedAt: string | null): Promise<BrandFontAsset | null> {
    const current = await this.row();
    if ((current?.updatedAt.toISOString() ?? null) !== expectedUpdatedAt) return null;
    const file = await this.files.storeBrandFont({ name: input.name, body: input.body, actorId });
    const previous = current?.tokens.customFont;
    const asset: BrandFontAsset = input.variable
      ? { ...file, variable: true }
      : { ...file, variable: false, weights: { ...(previous && !input.reset ? staticBrandFontWeights(previous) : {}), [input.weight ?? '400']: file } };
    try {
      const result = await this.save({ ...(current?.tokens ?? DEFAULT_BRAND_TOKENS), fontFamily: CUSTOM_BRAND_FONT }, actorId, expectedUpdatedAt, asset);
      if (result) return asset;
    } catch (error) {
      // Only remove the uncommitted upload if the save failed.
      await this.files.remove(BRAND_OWNER, file.id).catch(() => undefined);
      throw error;
    }
    await this.files.remove(BRAND_OWNER, file.id).catch(() => undefined);
    return null;
  }

  /** Replace one slot without changing any other brand setting. */
  async uploadLogo(slot: BrandLogoSlot, input: { name: string; body: Buffer }, actorId: string, expectedUpdatedAt: string | null): Promise<string | null> {
    const current = await this.row();
    if ((current?.updatedAt.toISOString() ?? null) !== expectedUpdatedAt) return null;
    const tokens = current?.tokens ?? DEFAULT_BRAND_TOKENS;
    const file = await this.files.storeBrandLogo({ ...input, actorId });
    const url = brandLogoUrl(file.id);
    try {
      const result = await this.save(tokens as BrandInput, actorId, expectedUpdatedAt, undefined, { ...tokens.logo, [slot]: url });
      if (result) return url;
    } catch (error) {
      await this.files.remove(BRAND_OWNER, file.id).catch(() => undefined);
      throw error;
    }
    await this.files.remove(BRAND_OWNER, file.id).catch(() => undefined);
    return null;
  }

  async removeLogo(slot: BrandLogoSlot, actorId: string, expectedUpdatedAt: string | null): Promise<true | null> {
    const current = await this.row();
    if ((current?.updatedAt.toISOString() ?? null) !== expectedUpdatedAt) return null;
    const tokens = current?.tokens ?? DEFAULT_BRAND_TOKENS;
    if (!tokens.logo[slot]) return true;
    return this.save(tokens as BrandInput, actorId, expectedUpdatedAt, undefined, { ...tokens.logo, [slot]: null });
  }

  async logo(id: string) {
    const tokens = await this.tokens();
    if (!tokens || !Object.values(tokens.logo).includes(brandLogoUrl(id))) throw new NotFoundException('لوگو پیدا نشد.');
    return this.files.openBrandLogo(id);
  }

  /** Only the currently configured brand asset is public, never arbitrary stored files. */
  async font(id: string) {
    const tokens = await this.tokens();
    const font = tokens?.customFont;
    if (!font || (font.variable ? font.id !== id : !Object.values(staticBrandFontWeights(font)).some(face => face?.id === id))) throw new NotFoundException('قلم پیدا نشد.');
    return this.files.openBrandFont(id);
  }
}

@Controller('branding')
export class BrandingController {
  constructor(private readonly branding: BrandingService) {}

  /** Public: every page (including the public site) renders with these tokens. */
  @Public()
  @Get()
  get(): Promise<BrandTokens | null> {
    return this.branding.tokens();
  }

  @Public()
  @Get('logo/:id')
  async logo(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const f = await this.branding.logo(id);
    res.setHeader('Content-Type', f.mime === 'image/svg+xml' ? 'image/svg+xml; charset=utf-8' : f.mime);
    res.setHeader('Content-Length', String(f.size));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    // Defense in depth for direct SVG navigations (the validator already rejects active content).
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; script-src 'none'; style-src 'none'; base-uri 'none'; form-action 'none'");
    return new StreamableFile(f.stream as never);
  }

  @Public()
  @Get('font/:id')
  async font(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const f = await this.branding.font(id);
    res.setHeader('Content-Type', f.mime);
    res.setHeader('Content-Length', String(f.size));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return new StreamableFile(f.stream as never);
  }
}

@Module({ imports: [FilesModule], controllers: [BrandingController], providers: [BrandingService], exports: [BrandingService] })
export class BrandingModule {}
