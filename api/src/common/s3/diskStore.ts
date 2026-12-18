import { Logger } from '@nestjs/common';
import { createReadStream, promises as fs } from 'fs';
import { dirname, join, relative, sep } from 'path';
import { Readable } from 'stream';

/**
 * A key as the storage layer accepts it: `prefix/name.ext`, made of plain characters,
 * no `..`, no leading slash. Keys are made by the API (`avatars/<uuid>.<ext>`), never
 * taken from a client -- this is the net under that rule, and on the disk backend it is
 * what keeps a key from naming a file outside the uploads directory.
 */
export const isSafeKey = (key: unknown): key is string =>
    typeof key === 'string'
    && key.length > 0 && key.length <= 500
    && /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/.test(key)
    && !key.split('/').some((part) => part === '.' || part === '..');

/**
 * The local stand-in for the bucket (S3Service, `code` profile with no AWS_S3_BUCKET):
 * one file per key under `root`, e.g. api/uploads/avatars/<uuid>.jpg. The file's mtime
 * is its LastModified, which is what the orphan sweep's 24-hour grace reads.
 */
export class DiskStore {
    constructor(public readonly root: string) { }

    private pathOf(key: string): string {
        const full = join(this.root, ...key.split('/'));
        // Belt and braces after isSafeKey: the path must stay inside the root.
        const rel = relative(this.root, full);
        if (rel === '' || rel.startsWith('..') || rel.includes(`..${sep}`)) {
            throw new Error(`key outside the uploads directory: ${key}`);
        }
        return full;
    }

    public async put(key: string, buffer: Buffer, requestID: string | number | undefined, logger: Logger): Promise<boolean> {
        try {
            const file = this.pathOf(key);
            await fs.mkdir(dirname(file), { recursive: true });
            await fs.writeFile(file, buffer);
            logger.log({ requestID, message: `Disk PUT ok key=${key} size=${buffer.length}` });
            return true;
        } catch (err) {
            logger.error({ requestID, message: `Disk PUT failed key=${key}: ${(err as Error).message}` });
            return false;
        }
    }

    public async stream(key: string): Promise<Readable | null> {
        try {
            const file = this.pathOf(key);
            await fs.access(file);
            return createReadStream(file);
        } catch {
            return null;
        }
    }

    public async remove(key: string, requestID: string | number | undefined, logger: Logger): Promise<void> {
        try {
            await fs.unlink(this.pathOf(key));
            logger.log({ requestID, message: `Disk DELETE ok key=${key}` });
        } catch (err) {
            const code = (err as { code?: string }).code;
            if (code !== 'ENOENT') { logger.warn({ requestID, message: `Disk DELETE failed key=${key}: ${(err as Error).message}` }); }
        }
    }

    /** Every file under `prefix` (e.g. 'avatars/'), like ListObjectsV2. Throws when it cannot read. */
    public async list(prefix: string): Promise<Array<{ key: string; size: number; lastModified: Date }>> {
        const out: Array<{ key: string; size: number; lastModified: Date }> = [];
        const start = join(this.root, ...prefix.split('/').filter(Boolean));
        const walk = async (dir: string): Promise<void> => {
            let entries: import('fs').Dirent[];
            try {
                entries = await fs.readdir(dir, { withFileTypes: true });
            } catch (err) {
                if ((err as { code?: string }).code === 'ENOENT') return;   // nothing stored yet
                throw err;
            }
            for (const e of entries) {
                const full = join(dir, e.name);
                if (e.isDirectory()) { await walk(full); continue; }
                if (!e.isFile()) continue;
                const st = await fs.stat(full);
                out.push({ key: relative(this.root, full).split(sep).join('/'), size: st.size, lastModified: st.mtime });
            }
        };
        await walk(start);
        return out;
    }

    public async health(): Promise<{ ok: boolean; detail: string }> {
        try {
            await fs.mkdir(this.root, { recursive: true });
            await fs.access(this.root, (await import('fs')).constants.W_OK);
            return { ok: true, detail: `Local disk (no bucket configured): ${this.root}` };
        } catch (err) {
            return { ok: false, detail: `Local disk ${this.root}: ${(err as Error).message}` };
        }
    }
}
