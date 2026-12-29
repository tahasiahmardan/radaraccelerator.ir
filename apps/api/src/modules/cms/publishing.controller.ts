import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Body, Controller, ForbiddenException, Inject, Injectable, Post, Put, Req, UnauthorizedException, UseGuards,
  type CanActivate, type ExecutionContext,
} from '@nestjs/common';
import { articleInputSchema } from '@radar/contracts';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../../core/config.js';
import { clientIp, Public, type RadarRequest } from '../../core/http.js';
import { PrismaService } from '../../core/prisma.service.js';
import { AccessService } from '../access/access.service.js';
import { allows } from '../access/capability-engine.js';
import { ContentAdminService, type Actor } from './content-admin.service.js';

type PublishingRequest = RadarRequest & { publisher: Actor & { source: 'automation' | 'import' } };

export function matchesPublisherKey(header: string, digest: string): boolean {
  const match = /^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(header);
  if (!match || !/^[a-f0-9]{64}$/i.test(digest)) return false;
  return timingSafeEqual(createHash('sha256').update(match[1]!).digest(), Buffer.from(digest, 'hex'));
}

/** Only these two handlers accept an integration credential. It is never a Radar session. */
@Injectable()
export class PublishingGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<PublishingRequest>();
    const auth = req.headers.authorization;
    const key = this.config.contentPublisher;
    let id: string;
    if (auth !== undefined) {
      // An invalid Authorization header must never fall back to a cookie.
      if (req.user || !key || !matchesPublisherKey(auth, key.keyHash)) throw new UnauthorizedException();
      const user = await this.prisma.client.user.findUnique({ where: { id: key.actorId }, select: { status: true } });
      if (user?.status !== 'active') throw new UnauthorizedException();
      id = key.actorId;
    } else {
      if (!req.user) throw new UnauthorizedException();
      id = req.user.id;
    }
    const nav = await this.access.navigation(id, 'admin');
    const item = nav.items.find((i) => i.key === 'admin.content');
    if (!item || !allows(item.state, 'active')) throw new ForbiddenException();
    await this.access.require(id, 'content.manage');
    req.publisher = { id, ip: clientIp(req), source: auth === undefined ? 'import' : 'automation' };
    return true;
  }
}

// Never accept a file UUID from the caller: upload actual bytes via Radar's file service.
const submission = z.object({
  article: articleInputSchema,
  cover: z.object({ name: z.string().trim().min(1).max(180), base64: z.string().min(4).max(699052).pipe(z.base64()) }).strict().optional(),
}).strict().refine((value) => value.article.coverFileId === undefined, { message: 'تصویر را همراه متن بفرستید.' });
const revision = z.object({ input: submission, expectedUpdatedAt: z.iso.datetime({ offset: true }) }).strict();

// Public skips ONLY the global session requirement. PublishingGuard always authenticates before validation.
@Controller('v1/content/articles')
@Public()
@UseGuards(PublishingGuard)
export class PublishingController {
  constructor(private readonly content: ContentAdminService) {}

  @Post()
  create(@Req() req: PublishingRequest, @Body({ schema: submission }) body: z.output<typeof submission>) {
    return this.content.publishFromApi(req.publisher, body.article, body.cover);
  }

  @Put()
  revise(@Req() req: PublishingRequest, @Body({ schema: revision }) body: z.output<typeof revision>) {
    return this.content.publishFromApi(req.publisher, body.input.article, body.input.cover, body.expectedUpdatedAt);
  }
}
