import { describe, expect, it } from '@jest/globals';
import { keyFromReference, planSweep, refuseReason, type BucketObject } from './s3Sweep';

const BASE = 'https://staronaut-naterenu.s3.eu-central-1.amazonaws.com';
const now = new Date('2026-10-11T12:00:00Z');
const old = new Date('2026-10-01T12:00:00Z');
const obj = (key: string, lastModified: Date = old): BucketObject => ({ key, size: 10, lastModified });

describe('keyFromReference', () => {
    it('takes the key out of a URL', () => {
        expect(keyFromReference({ Ref: `${BASE}/avatars/a.jpg`, RefKind: 'url', Source: 'x' }, BASE)).toBe('avatars/a.jpg');
    });
    it('matches on the key, so a renamed bucket or a CDN host still matches', () => {
        expect(keyFromReference({ Ref: 'https://cdn.example.com/avatars/a.jpg', RefKind: 'url', Source: 'x' }, BASE)).toBe('avatars/a.jpg');
    });
    it('strips a CDN path prefix given in publicBaseUrl', () => {
        expect(keyFromReference({ Ref: 'https://cdn.example.com/files/avatars/a.jpg', RefKind: 'url', Source: 'x' },
            'https://cdn.example.com/files/')).toBe('avatars/a.jpg');
    });
    it('ignores the query string and decodes the path', () => {
        expect(keyFromReference({ Ref: `${BASE}/avatars/a%20b.jpg?v=2`, RefKind: 'url', Source: 'x' }, BASE)).toBe('avatars/a b.jpg');
    });
    it('passes a key through', () => {
        expect(keyFromReference({ Ref: '/journal/1/x.jpg', RefKind: 'key', Source: 'x' }, BASE)).toBe('journal/1/x.jpg');
    });
    it('returns null for empty or unparseable values', () => {
        expect(keyFromReference({ Ref: '', RefKind: 'url', Source: 'x' }, BASE)).toBeNull();
        expect(keyFromReference({ Ref: 'not a url', RefKind: 'url', Source: 'x' }, BASE)).toBeNull();
    });
});

describe('planSweep', () => {
    it('finds only unreferenced, old objects under swept prefixes', () => {
        const plan = planSweep(
            [obj('avatars/keep.jpg'), obj('avatars/orphan.jpg'), obj('avatars/new.jpg', new Date('2026-10-11T11:00:00Z')),
                obj('invoices/1.pdf'), obj('random.txt')],
            new Set(['avatars/keep.jpg']), now,
        );
        expect(plan.orphans.map((o) => o.key)).toEqual(['avatars/orphan.jpg']);
        expect(plan.referenced).toBe(1);
        expect(plan.tooYoung).toBe(1);
        expect(plan.scanned).toBe(5);
    });
    it('leaves the console\'s folder markers alone', () => {
        const plan = planSweep([obj('avatars/'), obj('journal/'), obj('avatars/x.jpg')], new Set(), now);
        expect(plan.orphans.map((o) => o.key)).toEqual(['avatars/x.jpg']);
    });
    it('never touches a prefix it does not own', () => {
        const plan = planSweep([obj('invoices/1.pdf'), obj('avatarsX/1.jpg')], new Set(), now);
        expect(plan.orphans).toHaveLength(0);
    });
});

describe('refuseReason', () => {
    it('allows a normal run', () => {
        const plan = planSweep([obj('avatars/a.jpg'), obj('avatars/b.jpg')], new Set(['avatars/a.jpg']), now);
        expect(refuseReason(plan, 1)).toBeNull();
    });
    it('refuses when the database references nothing', () => {
        const plan = planSweep([obj('avatars/a.jpg')], new Set(), now);
        expect(refuseReason(plan, 0)).toMatch(/references no S3 objects/);
    });
    it('refuses to delete most of the bucket', () => {
        const objects = Array.from({ length: 30 }, (_, i) => obj(`avatars/${i}.jpg`));
        const plan = planSweep(objects, new Set(['avatars/0.jpg']), now);
        expect(refuseReason(plan, 1)).toMatch(/more than half/);
    });
    it('lets a small cleanup through even when it is most of a tiny bucket', () => {
        const plan = planSweep([obj('avatars/a.jpg'), obj('avatars/b.jpg'), obj('avatars/c.jpg')], new Set(['avatars/a.jpg']), now);
        expect(refuseReason(plan, 1)).toBeNull();
    });
});
