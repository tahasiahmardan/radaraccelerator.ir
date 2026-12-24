import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { BRAND_FONT_MAX_MB, BRAND_FONT_MIMES, BRAND_LOGO_MAX_MB, cleanFileName, FILE_KIND_LABELS, kindOfMime, type FileKind, type FileMeta } from '@radar/contracts';
import type { Prisma } from '@radar/db';
import { fileTypeFromBuffer } from 'file-type';
import { APP_CONFIG, type AppConfig } from '../../core/config.js';
import { PrismaService } from '../../core/prisma.service.js';
import { createStorage, type ByteRange, type FileStorage } from './storage.js';
import { isStaticLogoSvg } from './logo-svg.js';

/** Company files belong to one company; library files to the shared educational library (6.2a, P-45). */
export type FileOwner = { type: 'company'; id: string } | { type: 'library'; id: typeof LIBRARY_OWNER_ID } | { type: 'partners'; id: typeof PARTNERS_OWNER_ID } | { type: 'crm'; id: string } | { type: 'brand'; id: typeof BRAND_OWNER_ID } | { type: 'featured'; id: typeof FEATURED_OWNER_ID };
export const FEATURED_OWNER_ID = '00000000-0000-4000-8000-00000000000d';
export const FEATURED_OWNER = { type: 'featured', id: FEATURED_OWNER_ID } as const;
export const BRAND_OWNER_ID = '00000000-0000-4000-8000-00000000000c';
export const BRAND_OWNER = { type: 'brand', id: BRAND_OWNER_ID } as const;
export const LIBRARY_OWNER_ID = '00000000-0000-4000-8000-00000000000a';
export const LIBRARY_OWNER = { type: 'library', id: LIBRARY_OWNER_ID } as const;
/** Partner logos (6.4b, P-50). */
export const PARTNERS_OWNER_ID = '00000000-0000-4000-8000-00000000000b';
export const PARTNERS_OWNER = { type: 'partners', id: PARTNERS_OWNER_ID } as const;

/** Parses a single "bytes=a-b" Range header against a file size; null when absent or unusable (send the whole file). */
export function parseRange(header: string | undefined, size: number): ByteRange | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '');
  if (!m || (!m[1] && !m[2]) || size <= 0) return null;
  let start: number;
  let end: number;
  if (!m[1]) {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  }
  return start <= end && start < size ? { start, end } : null;
}
type Row = Prisma.StoredFileGetPayload<object>;

/** Malware scanning hook (global spec: "malware-scan hook"). No scanner is connected yet (P-35). */
export interface FileScanner {
  scan(body: Buffer, mime: string): Promise<'clean' | 'infected' | 'skipped'>;
}
export const FILE_SCANNER = Symbol('FILE_SCANNER');
export const noScanner: FileScanner = { scan: async () => 'skipped' };

const toMeta = (r: Row): FileMeta => ({ id: r.id, name: r.name, kind: kindOfMime(r.mime) ?? 'pdf', size: r.size, createdAt: r.createdAt.toISOString() });
const mb = (n: number) => n.toLocaleString('fa-IR');

/**
 * Public service of the files module. Other modules decide *who* may upload or read; this service checks
 * what a file is (from its bytes), stores it under a generated key and keeps the metadata.
 */
@Injectable()
export class FilesService {
  private readonly storage: FileStorage;
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) config: AppConfig,
    @Inject(FILE_SCANNER) private readonly scanner: FileScanner,
  ) {
    this.storage = createStorage(config.files);
  }

  async store(input: { owner: FileOwner; purpose: string; name: string; body: Buffer; kinds: readonly FileKind[]; maxMb: number; actorId: string }): Promise<FileMeta> {
    if (!input.body.length) throw new BadRequestException({ message: 'فایل خالی است.', code: 'empty' });
    if (input.body.length > input.maxMb * 1024 * 1024) throw new BadRequestException({ message: `حجم فایل بیشتر از ${mb(input.maxMb)} مگابایت است.`, code: 'too_large' });
    const type = await fileTypeFromBuffer(input.body);
    const kind = type ? kindOfMime(type.mime) : null;
    if (!type || !kind || !input.kinds.includes(kind)) {
      throw new BadRequestException({ message: `این نوع فایل پذیرفته نیست. فقط ${input.kinds.map((k) => FILE_KIND_LABELS[k]).join('، ')}.`, code: 'type' });
    }
    return toMeta(await this.persist(input, type.mime));
  }

  /** Font uploads are only reachable from the authorized brand editor, never general company uploads. */
  async storeBrandFont(input: { name: string; body: Buffer; actorId: string }): Promise<{ id: string; name: string }> {
    if (!input.body.length || input.body.length > BRAND_FONT_MAX_MB * 1024 * 1024) {
      throw new BadRequestException('حجم قلم باید بین صفر و ۲ مگابایت باشد.');
    }
    const type = await fileTypeFromBuffer(input.body).catch(() => undefined);
    if (!type || !(BRAND_FONT_MIMES as readonly string[]).includes(type.mime)) {
      throw new BadRequestException('فقط فایل قلم WOFF2، WOFF، TTF یا OTF پذیرفته می‌شود.');
    }
    const row = await this.persist({ ...input, owner: BRAND_OWNER, purpose: 'brand_font' }, type.mime);
    return { id: row.id, name: row.name };
  }

  async storeBrandLogo(input: { name: string; body: Buffer; actorId: string }): Promise<{ id: string; name: string }> {
    if (!input.body.length || input.body.length > BRAND_LOGO_MAX_MB * 1024 * 1024) {
      throw new BadRequestException('حجم لوگو باید حداکثر ۲ مگابایت باشد.');
    }
    const type = await fileTypeFromBuffer(input.body).catch(() => undefined);
    const mime = type && ['image/png', 'image/jpeg', 'image/webp'].includes(type.mime)
      ? type.mime
      : isStaticLogoSvg(input.body) ? 'image/svg+xml' : null;
    if (!mime) throw new BadRequestException('فقط PNG، JPEG، WebP یا SVG ساده و بدون اسکریپت، استایل و منابع خارجی پذیرفته می‌شود.');
    const row = await this.persist({ ...input, owner: BRAND_OWNER, purpose: 'brand_logo' }, mime);
    return { id: row.id, name: row.name };
  }

  async openBrandLogo(id: string): Promise<{ mime: string; size: number; stream: Readable }> {
    const row = await this.row(BRAND_OWNER, id);
    if (row.purpose !== 'brand_logo' || !['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(row.mime)) {
      throw new NotFoundException('لوگو پیدا نشد.');
    }
    return { mime: row.mime, size: row.size, stream: await this.storage.get(row.storageKey) };
  }

  private async persist(input: { owner: FileOwner; purpose: string; name: string; body: Buffer; actorId: string }, mime: string): Promise<Row> {
    const scan = await this.scanner.scan(input.body, mime);
    if (scan === 'infected') throw new BadRequestException({ message: 'این فایل پذیرفته نشد.', code: 'infected' });
    const id = randomUUID();
    const storageKey = `${input.owner.type}/${input.owner.id}/${id}`;
    await this.storage.put(storageKey, input.body, mime);
    const row = await this.prisma.client.storedFile.create({
      data: {
        id,
        ownerType: input.owner.type,
        ownerId: input.owner.id,
        purpose: input.purpose,
        name: cleanFileName(input.name),
        mime,
        size: input.body.length,
        sha256: createHash('sha256').update(input.body).digest('hex'),
        storageKey,
        scanStatus: scan,
        uploadedById: input.actorId,
      },
    });
    return row;
  }

  async openBrandFont(id: string): Promise<{ mime: string; size: number; stream: Readable }> {
    const row = await this.row(BRAND_OWNER, id);
    if (row.purpose !== 'brand_font' || !(BRAND_FONT_MIMES as readonly string[]).includes(row.mime)) {
      throw new NotFoundException('قلم پیدا نشد.');
    }
    return { mime: row.mime, size: row.size, stream: await this.storage.get(row.storageKey) };
  }

  /** Metadata of files that belong to this owner (deleted ones left out unless linked to a final record). */
  async owned(owner: FileOwner, ids: readonly string[], purpose?: string): Promise<Map<string, FileMeta>> {
    const unique = [...new Set(ids)].filter((x) => /^[0-9a-f-]{36}$/.test(x));
    if (!unique.length) return new Map();
    const rows = await this.prisma.client.storedFile.findMany({
      where: { id: { in: unique }, ownerType: owner.type, ownerId: owner.id, ...(purpose ? { purpose } : {}), OR: [{ deletedAt: null }, { linkedId: { not: null } }] },
    });
    return new Map(rows.map((r) => [r.id, toMeta(r)]));
  }

  /** Attaches files to a final record, inside the caller's transaction. Linked files can no longer be deleted. */
  async link(tx: Prisma.TransactionClient, owner: FileOwner, ids: readonly string[], record: { type: string; id: string }): Promise<void> {
    if (!ids.length) return;
    await tx.storedFile.updateMany({ where: { id: { in: [...ids] }, ownerType: owner.type, ownerId: owner.id, linkedId: null }, data: { linkedType: record.type, linkedId: record.id } });
  }

  /** Every live file of an owner, newest first, with what the caller needs to place it (P-36). */
  async list(owner: FileOwner): Promise<(FileMeta & { purpose: string; uploadedById: string; linked: { type: string; id: string } | null })[]> {
    const rows = await this.prisma.client.storedFile.findMany({
      where: { ownerType: owner.type, ownerId: owner.id, OR: [{ deletedAt: null }, { linkedId: { not: null } }] },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    return rows.map((r) => ({ ...toMeta(r), purpose: r.purpose, uploadedById: r.uploadedById, linked: r.linkedType && r.linkedId ? { type: r.linkedType, id: r.linkedId } : null }));
  }

  /** Soft delete (global spec: soft delete by default). A file linked to a final record cannot be removed. */
  async remove(owner: FileOwner, id: string): Promise<void> {
    const n = await this.prisma.client.storedFile.updateMany({ where: { id, ownerType: owner.type, ownerId: owner.id, deletedAt: null, linkedId: null }, data: { deletedAt: new Date() } });
    if (!n.count) throw new NotFoundException('فایل پیدا نشد یا قابل حذف نیست.');
  }

  /** Opens a file for an authorized download. The caller has already decided the reader may see this owner's files. */
  async open(owner: FileOwner, id: string): Promise<{ meta: FileMeta; mime: string; stream: Readable }> {
    const row = await this.row(owner, id);
    return { meta: toMeta(row), mime: row.mime, stream: await this.storage.get(row.storageKey) };
  }

  /** Like open, for media players: honours one byte range (HTTP 206) so a video can seek without downloading it all. */
  async openRange(owner: FileOwner, id: string, rangeHeader: string | undefined): Promise<{ meta: FileMeta; mime: string; stream: Readable; range: ByteRange | null }> {
    const row = await this.row(owner, id);
    const range = parseRange(rangeHeader, row.size);
    return { meta: toMeta(row), mime: row.mime, range, stream: await this.storage.get(row.storageKey, range ?? undefined) };
  }

  /** Metadata of one file of an owner, or null. */
  async meta(owner: FileOwner, id: string): Promise<FileMeta | null> {
    const row = await this.prisma.client.storedFile.findFirst({ where: { id, ownerType: owner.type, ownerId: owner.id } });
    return row ? toMeta(row) : null;
  }

  private async row(owner: FileOwner, id: string): Promise<Row> {
    const row = await this.prisma.client.storedFile.findFirst({ where: { id, ownerType: owner.type, ownerId: owner.id, OR: [{ deletedAt: null }, { linkedId: { not: null } }] } });
    if (!row) throw new NotFoundException('فایل پیدا نشد.');
    return row;
  }

  // ─── Backup and recovery (7.3e, P-67) ─────────────────────────────────────────

  /**
   * Copies the bytes of every stored file (deleted ones too: a restored database may still point at them) into
   * `dir`, keeping the storage keys as paths. Returns how many files and bytes were copied.
   */
  async exportAll(dir: string): Promise<{ count: number; bytes: number }> {
    let count = 0;
    let bytes = 0;
    let cursor: string | undefined;
    for (;;) {
      const rows = await this.prisma.client.storedFile.findMany({ select: { id: true, storageKey: true }, orderBy: { id: 'asc' }, take: 500, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
      if (!rows.length) break;
      for (const r of rows) {
        if (!(await this.storage.exists(r.storageKey))) continue;
        const target = path.join(dir, ...r.storageKey.split('/'));
        await mkdir(path.dirname(target), { recursive: true });
        await pipeline(await this.storage.get(r.storageKey), createWriteStream(target, { flags: 'wx' }));
        bytes += (await stat(target)).size;
        count++;
      }
      cursor = rows[rows.length - 1]!.id;
    }
    return { count, bytes };
  }

  /** Puts back every file of a backup folder that storage no longer has; existing files are never overwritten. */
  async importMissing(dir: string): Promise<number> {
    let restored = 0;
    const walk = async (rel: string[]): Promise<void> => {
      const entries = await readdir(path.join(dir, ...rel), { withFileTypes: true }).catch(() => []);
      for (const e of entries) {
        if (e.isDirectory()) await walk([...rel, e.name]);
        else if (e.isFile()) {
          const key = [...rel, e.name].join('/');
          if (await this.storage.exists(key)) continue;
          const row = await this.prisma.client.storedFile.findFirst({ where: { storageKey: key }, select: { mime: true } });
          if (!row) continue;
          await this.storage.put(key, await readFile(path.join(dir, ...rel, e.name)), row.mime);
          restored++;
        }
      }
    };
    await walk([]);
    return restored;
  }
}
