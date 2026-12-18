import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'crypto';

/**
 * FIELD ENCRYPTION (PLAN §5.7; after iZgrada's chat/chatCrypto.ts): a value that must not sit readable in the database --
 * a member's OIB (task 08), a partner's OIB on a treasury entry (task 22), a chat message's text (task 18) -- is encrypted
 * HERE, in the API, before the proc, and decrypted after it. The procs store and compare only ciphertext and keyed hashes.
 * NOTHING IS ENCRYPTED YET: task 02 builds and tests the helper; the tasks above use it.
 *
 *   * THE VALUE -- AES-256-GCM, a random 12-byte IV per value, the 16-byte tag, and a CONTEXT as the additional data (which
 *     column of which row it belongs to: 'member-oib:<ClubID>', 'chat:<ConversationID>'), so a ciphertext copied into
 *     another row or column does not open. Stored as text: 'v<keyID>:' + base64(IV | tag | ciphertext). The key's id
 *     travels with the value, so a key can be replaced without a column for it.
 *   * EQUALITY -- a KEYED HASH (HMAC-SHA256, hex) beside the ciphertext, for "is this OIB already a member here?" and the
 *     import's duplicate check, and later "one person, one vote" (Phase 3). The hash has its own key (derived from the
 *     field key, so one secret per profile is enough) and a SCOPE: the same OIB hashes differently per purpose
 *     ('member-oib'), so two tables' hashes cannot be joined. Without the key a hash is not a dictionary lookup -- an
 *     OIB has only 10^10 values, so an UNKEYED hash would be one.
 *   * THE KEY -- FIELD_ENCRYPTION_KEY in .env, 64 hex characters = 32 bytes, with its id FIELD_ENCRYPTION_KEY_ID (default
 *     1); FIELD_ENCRYPTION_KEYS_OLD "id:hex,id:hex" are older keys that still READ while a re-encryption runs. One key
 *     per profile (bin/ensureSecrets.sh makes it; never in the code, never logged). LOSING IT LOSES THE DATA:
 *     docs/RUNBOOK-environments.md says where the copy is kept (PLAN §9 question 25: the owner's password manager; a KMS
 *     key when Phase 2 brings payment credentials). The HMAC key is derived from the CURRENT key's id-1 ancestor:
 *     FIELD_HASH_KEY when set, else HMAC(field key #1, 'naTerenu:field-hash:v1') -- so rotating the encryption key does
 *     not change the hashes already stored.
 */

export interface FieldKeys {
    /** The key new values are written with. */
    current: { id: number; key: Buffer } | null;
    /** Every key that still READS (the current one too), by id. */
    readers: Map<number, Buffer>;
    /** The equality hashes' key. */
    hash: Buffer | null;
}

const HEX64 = /^[0-9a-fA-F]{64}$/;
const ENC_RE = /^v(\d{1,5}):([A-Za-z0-9+/]+={0,2})$/;
const HASH_LABEL = 'naTerenu:field-hash:v1';

const keyOf = (v: string | undefined): Buffer | null => (v && HEX64.test(v.trim()) ? Buffer.from(v.trim(), 'hex') : null);
const validID = (n: number): boolean => Number.isInteger(n) && n > 0 && n < 65536;
const aad = (context: string): Buffer => Buffer.from(`naTerenu-field:v1:${context}`, 'utf8');

/** The keys as the environment has them (every call reads it again: the tests set their own). */
export function loadFieldKeys(env: NodeJS.ProcessEnv = process.env): FieldKeys {
    const readers = new Map<number, Buffer>();
    for (const part of (env.FIELD_ENCRYPTION_KEYS_OLD ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
        const [id, hex] = part.split(':');
        const k = keyOf(hex);
        const n = Number(id);
        if (k && validID(n)) readers.set(n, k);
    }
    const key = keyOf(env.FIELD_ENCRYPTION_KEY);
    const id = Number(env.FIELD_ENCRYPTION_KEY_ID ?? 1) || 1;
    const current = key && validID(id) ? { id, key } : null;
    if (current) readers.set(current.id, current.key);
    // The hash key: its own secret when given, else derived from key #1 (the first key a profile ever had), so a
    // rotation -- which keeps #1 among the readers until every row is re-encrypted, and FIELD_HASH_KEY after it -- never
    // changes a stored hash.
    const explicit = keyOf(env.FIELD_HASH_KEY);
    const first = readers.get(1) ?? null;
    const hash = explicit ?? (first ? createHmac('sha256', first).update(HASH_LABEL, 'utf8').digest() : null);
    return { current, readers, hash };
}

/** May values be written now (a current key and a hash key)? */
export const fieldKeysReady = (k: FieldKeys): boolean => !!k.current && !!k.hash;

/**
 * One value, encrypted for its context: 'v<keyID>:<base64(IV | tag | ciphertext)>'. The context names where the value
 * lives (e.g. `member-oib:${clubID}`) and must be given again to read it. Throws without a key: a caller must never
 * fall back to storing the plain value.
 */
export function encryptField(keys: FieldKeys, context: string, plain: string): string {
    if (!keys.current) throw new Error('field encryption key missing');
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', keys.current.key, iv);
    c.setAAD(aad(context));
    const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return `v${String(keys.current.id)}:${Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64')}`;
}

/**
 * The value back, or null: nothing stored, not our format, a key the server no longer has, a ciphertext changed or moved
 * to another context (the tag fails). Never throws: a screen shows "nije moguće pročitati" for that one field.
 */
export function decryptField(keys: FieldKeys, context: string, enc: unknown): string | null {
    if (typeof enc !== 'string') return null;
    const m = ENC_RE.exec(enc);
    if (!m) return null;
    const key = keys.readers.get(Number(m[1]));
    if (!key) return null;
    try {
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length < 28) return null;
        const d = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
        d.setAAD(aad(context));
        d.setAuthTag(buf.subarray(12, 28));
        return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
    } catch {
        return null;
    }
}

/** Is this string one of ours (so a column can be checked for a value that was stored plain by mistake)? */
export const isEncryptedField = (v: unknown): boolean => typeof v === 'string' && ENC_RE.test(v);

/** Which key wrote it (for a re-encryption run), or null. */
export const fieldKeyID = (enc: unknown): number | null => {
    const m = typeof enc === 'string' ? ENC_RE.exec(enc) : null;
    return m ? Number(m[1]) : null;
};

/**
 * The keyed hash for equality checks: HMAC-SHA256 (hex, 64 characters) of `<scope>\0<normalised value>`. The same value
 * in the same scope always gives the same hash (that is what a UNIQUE key or a duplicate check needs); another scope,
 * another hash. Normalise before calling when the value has spellings (an OIB: digits only -- `oibHash`).
 */
export function hashField(keys: FieldKeys, scope: string, value: string): string {
    if (!keys.hash) throw new Error('field hash key missing');
    return createHmac('sha256', keys.hash).update(`${scope}\u0000${value}`, 'utf8').digest('hex');
}

/** An OIB's hash in a scope: spaces and separators dropped first, so '123 456 789 01' and '12345678901' are one. */
export const oibHash = (keys: FieldKeys, scope: string, oib: string): string =>
    hashField(keys, scope, String(oib).replace(/\D/g, ''));
