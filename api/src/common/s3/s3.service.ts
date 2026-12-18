import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'stream';
import { S3Client, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command, GetObjectCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
import { IEnvConfigDir, IEnvConfigS3 } from '../../configs/configEnv.interface';
import { DiskStore, isSafeKey } from './diskStore';

/**
 * naTerenu's file storage: private objects under a key (`avatars/<uuid>.<ext>`), read only
 * through the API after its permission check.
 *
 * Two backends behind the same methods:
 *   - S3, when AWS_S3_BUCKET is set: naTerenu's OWN bucket (dev and prod each their own),
 *     never another project's -- a shared bucket lets either one's orphan sweep delete
 *     the other's files.
 *   - the local disk, under api/uploads/ (git-ignored), when no bucket is set in the
 *     local `code` profile, so uploads and the sweep can be tried on the Mac. Never on
 *     the server: a deploy replaces working/, and the files would go with it, so a
 *     server with no bucket simply has no storage (isEnabled() false, avatars refused).
 */
@Injectable()
export class S3Service {
    private readonly logger = new Logger(S3Service.name);
    private readonly client: S3Client | null;
    private readonly disk: DiskStore | null;
    private readonly cfg: IEnvConfigS3;

    constructor(configService: ConfigService) {
        const cfg = configService.get<IEnvConfigS3>('s3');
        this.cfg = cfg ?? { region: '', bucket: '', accessKeyId: '', secretAccessKey: '', publicBaseUrl: '' };
        this.disk = null;
        // Bucket name is the one thing AWS can never auto-discover, so it's the only hard requirement.
        // Region can come from env, from the shared config file, or IMDS on EC2.
        // Credentials can come from env, the shared config file, an IAM role on EC2, etc.
        if (this.cfg.bucket) {
            const hasExplicitCreds = !!(this.cfg.accessKeyId && this.cfg.secretAccessKey);
            this.client = new S3Client({
                // If region is blank, the SDK falls back to AWS_REGION / shared config / IMDS.
                ...(this.cfg.region ? { region: this.cfg.region } : {}),
                // Only pin credentials when both are set explicitly. Otherwise let the SDK
                // walk its default chain (env → shared config → SSO → IAM role on EC2).
                ...(hasExplicitCreds ? {
                    credentials: {
                        accessKeyId: this.cfg.accessKeyId,
                        secretAccessKey: this.cfg.secretAccessKey,
                    },
                } : {}),
            });
            const credSource = hasExplicitCreds ? 'env credentials' : 'SDK default chain (env / shared config / IAM role)';
            const regionLabel = this.cfg.region || '<discovered>';
            this.logger.log({ requestID: 0, message: `S3 enabled for bucket "${this.cfg.bucket}" in ${regionLabel}, using ${credSource}` });
        } else {
            this.client = null;
            const local = configService.get<string>('config') === 'code';
            const root = configService.get<IEnvConfigDir>('directorys')?.rootOfApp;
            if (local && root) {
                // UPLOADS_DIR (the code profile only): another folder -- the rehearsal's throwaway API (bin/rehearsal.sh) keeps
                // its files apart, so its sweep can never take the local database's files for orphans.
                const own = (process.env.UPLOADS_DIR ?? '').trim();
                this.disk = new DiskStore(own || `${root.replace(/\/+$/, '')}/uploads`);
                this.logger.log({ requestID: 0, message: `S3 not configured: files go to the local disk under ${this.disk.root}` });
            } else {
                this.logger.log({ requestID: 0, message: 'File storage disabled (AWS_S3_BUCKET is not set)' });
            }
        }
    }

    public isEnabled(): boolean {
        return this.client !== null || this.disk !== null;
    }

    /** Which backend holds the files: 's3', 'disk' (local only) or 'off'. */
    public backend(): 's3' | 'disk' | 'off' {
        return this.client ? 's3' : this.disk ? 'disk' : 'off';
    }

    /**
     * Store a PRIVATE object under an exact key the caller chose (avatars:
     * avatars/<uuid>.<ext>). No public URL is made or returned — these files
     * are read through the API, after its permission check. Returns false when S3 is
     * not configured or the PUT failed; never throws.
     */
    public async putPrivate(
        key: string, buffer: Buffer, contentType: string, requestID?: string | number,
    ): Promise<boolean> {
        if (!isSafeKey(key)) {
            this.logger.error({ requestID, message: `Storage PUT refused: unsafe key ${JSON.stringify(key)}` });
            return false;
        }
        if (this.disk) { return this.disk.put(key, buffer, requestID, this.logger); }
        if (!this.client) { return false; }
        try {
            await this.client.send(new PutObjectCommand({
                Bucket: this.cfg.bucket, Key: key, Body: buffer, ContentType: contentType,
                CacheControl: 'private, max-age=3600',
            }));
            this.logger.log({ requestID, message: `S3 PUT ok key=${key} size=${buffer.length}` });
            return true;
        } catch (err) {
            this.logger.error({ requestID, message: `S3 PUT failed key=${key}: ${(err as Error).message}` });
            return false;
        }
    }

    /** A private object as a stream, for the API to pass on. Null when missing or S3 is off. */
    public async getStream(key: string, requestID?: string | number): Promise<Readable | null> {
        if (!isSafeKey(key)) { return null; }
        if (this.disk) { return this.disk.stream(key); }
        if (!this.client) { return null; }
        try {
            const out = await this.client.send(new GetObjectCommand({ Bucket: this.cfg.bucket, Key: key }));
            return (out.Body as Readable | undefined) ?? null;
        } catch (err) {
            this.logger.warn({ requestID, message: `S3 GET failed key=${key}: ${(err as Error).message}` });
            return null;
        }
    }

    /**
     * The console's health check (GET /admin/health): a HEAD on the bucket. Reads nothing,
     * writes nothing; needs s3:ListBucket, which the orphan sweep needs anyway.
     */
    public async healthCheck(): Promise<{ ok: boolean; detail: string }> {
        if (this.disk) return this.disk.health();
        if (!this.client) return { ok: false, detail: 'S3 is not configured' };
        try {
            await this.client.send(new HeadBucketCommand({ Bucket: this.cfg.bucket }));
            return { ok: true, detail: `Bucket ${this.cfg.bucket} (${this.cfg.region}) answered` };
        } catch (err) {
            const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
            return { ok: false, detail: `${e.name ?? 'Error'}${e.$metadata?.httpStatusCode ? ` (${e.$metadata.httpStatusCode})` : ''} on bucket ${this.cfg.bucket}` };
        }
    }

    /** The base the public URLs are built on, for turning a stored URL back into a key. */
    public publicBase(): string {
        if (this.disk) return 'file://uploads';
        return this.cfg.publicBaseUrl || `https://${this.cfg.bucket}.s3.${this.cfg.region}.amazonaws.com`;
    }

    /**
     * Every object under `prefix`, paged through ListObjectsV2. THROWS on failure (no
     * permission, no network): the orphan sweep must stop rather than act on a partial
     * listing. Needs s3:ListBucket on the bucket, which the upload/delete permissions
     * alone do not give.
     */
    public async listObjects(prefix: string): Promise<Array<{ key: string; size: number; lastModified: Date }>> {
        if (this.disk) { return this.disk.list(prefix); }
        if (!this.client) { return []; }
        const out: Array<{ key: string; size: number; lastModified: Date }> = [];
        let token: string | undefined;
        do {
            const page = await this.client.send(new ListObjectsV2Command({
                Bucket: this.cfg.bucket, Prefix: prefix, ContinuationToken: token, MaxKeys: 1000,
            }));
            for (const o of page.Contents ?? []) {
                if (o.Key) { out.push({ key: o.Key, size: Number(o.Size ?? 0), lastModified: o.LastModified ?? new Date() }); }
            }
            token = page.IsTruncated ? page.NextContinuationToken : undefined;
        } while (token);
        return out;
    }

    // Best-effort delete of an object by its KEY (Users.ProfilePicture holds keys,
    // not URLs). Never throws. Used by the account erase, after its commit.
    public async deleteByKey(key: string | null | undefined, requestID?: string | number): Promise<void> {
        if (!key || !isSafeKey(key)) return;
        if (this.disk) { await this.disk.remove(key, requestID, this.logger); return; }
        if (!this.client) return;
        try {
            await this.client.send(new DeleteObjectCommand({ Bucket: this.cfg.bucket, Key: key }));
            this.logger.log({ requestID, message: `S3 DELETE ok key=${key}` });
        } catch (err) {
            this.logger.warn({ requestID, message: `S3 DELETE failed key=${key}: ${(err as Error).message}` });
        }
    }

    // Best-effort delete; never throws (orphaned objects are cheap, broken saves are not).
    public async deleteByUrl(url: string | null | undefined, requestID?: string | number): Promise<void> {
        if (!url) return;
        if (this.disk) {
            const prefix = this.publicBase() + '/';
            if (url.startsWith(prefix)) { await this.deleteByKey(url.slice(prefix.length), requestID); }
            return;
        }
        if (!this.client) return;
        const base = this.cfg.publicBaseUrl
            || `https://${this.cfg.bucket}.s3.${this.cfg.region}.amazonaws.com`;
        const prefix = base.replace(/\/+$/, '') + '/';
        if (!url.startsWith(prefix)) return; // not one of ours
        const key = url.slice(prefix.length);
        try {
            await this.client.send(new DeleteObjectCommand({ Bucket: this.cfg.bucket, Key: key }));
            this.logger.log({ requestID, message: `S3 DELETE ok key=${key}` });
        } catch (err) {
            this.logger.warn({ requestID, message: `S3 DELETE failed key=${key}: ${(err as Error).message}` });
        }
    }
}
