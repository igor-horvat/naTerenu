import { createHmac, randomUUID } from 'crypto';
import { JwtService } from '@nestjs/jwt';

/**
 * The step-up PROOF (ported from busLineApi, 2026-10-13): what POST /admin/reauth hands
 * back after it has checked the operator's password, and what every endpoint behind
 * @RequireReauth() accepts in place of the password itself.
 *
 * Without it, an admin token alone was enough for the irreversible routes -- an
 * unattended console, a leaked token, anything inside the eight-hour window.
 *
 * A JWT, HS256, with these claims and nothing else:
 *   pur  'reauth' -- what it is for; an access token never carries it
 *   uid  the admin it was issued to; a proof is refused for anybody else
 *   sid  the access token's own `jti` (DB 21 sessions). A refresh keeps the jti, so the
 *        proof survives one; a new sign-in does not, and a revoked session is refused by
 *        AuthGuard first.
 *   aud  'naterenuadmin-reauth:<config>' -- code / dev / prod, so a proof from one
 *        environment is not good in another even if they share a secret
 *   jti  a fresh UUID, so two proofs are never the same string
 *   exp  five minutes
 *
 * NOT signed with the access-token secret itself. The key is HMAC-SHA256(secret,
 * PROOF_KEY_LABEL): no new environment variable, but a proof cannot be presented as an
 * access token (wrong key -- AuthGuard refuses it), and an access token cannot be
 * presented as a proof (wrong key AND no `pur`). Algorithms are pinned on both sides.
 *
 * Not single-use, deliberately: it IS the grace window. An operator working through
 * three requests confirms once. A stolen proof is worth five minutes on the session it
 * was issued to, and to use it the thief also needs that session's access token.
 */

/** The header the console sends it in. Express lower-cases incoming header names. */
export const REAUTH_PROOF_HEADER = 'x-reauth-proof';

/** How long a proof is good for. The console shows "confirmed in the last 5 minutes". */
export const REAUTH_PROOF_TTL_SECONDS = 300;

/** A proof is a few hundred bytes; anything far longer is not one of ours. */
export const REAUTH_PROOF_MAX_LENGTH = 2048;

const PROOF_KEY_LABEL = 'naterenu:admin-reauth-proof:v1';
const PURPOSE = 'reauth';

/** Why a proof was not accepted. Goes into the audit row, never the proof itself. */
export type ReauthProofRefusal = 'missing' | 'malformed' | 'expired' | 'invalid' | 'other_admin' | 'other_session';

export type ReauthProofCheck =
    | { ok: true; proofID: string; expiresAt: number }
    | { ok: false; reason: ReauthProofRefusal };

/** The signing key: derived from the access-token secret, never equal to it. */
export const deriveReauthProofKey = (tokenSecret: string): Buffer => {
    if (typeof tokenSecret !== 'string' || tokenSecret.length === 0) {
        // Fail closed: without a secret every proof would be signed with the same
        // public key material. Nothing can be issued or accepted.
        throw new Error('admin reauth proof: tokens.secret is not configured');
    }
    return createHmac('sha256', tokenSecret).update(PROOF_KEY_LABEL).digest();
};

export const reauthProofAudience = (configName: string): string =>
    `naterenuadmin-reauth:${String(configName || 'code')}`;

/** Normalises an access token's jti the way it is stored in the proof. */
const sessionOf = (jti: unknown): string | null =>
    typeof jti === 'string' && jti.length > 0 ? jti : null;

// A private instance, NOT the injected one: AuthModule provides JwtService as
// CustomJwtService, whose setType() flips a shared field between the access and the
// refresh secret. Every call here passes its own key explicitly.
const jwt = new JwtService({});

export interface IssuedReauthProof {
    proof: string;
    expiresInSeconds: number;
    /** ISO-8601, for display only -- the console times the window from expiresInSeconds. */
    expiresAt: string;
}

export const signReauthProof = (
    key: Buffer, audience: string, userID: number, sessionJti: unknown, nowMs: number = Date.now(),
): IssuedReauthProof => {
    const iat = Math.floor(nowMs / 1000);
    const proof = jwt.sign(
        { pur: PURPOSE, uid: userID, sid: sessionOf(sessionJti), iat, exp: iat + REAUTH_PROOF_TTL_SECONDS },
        { secret: key, algorithm: 'HS256', audience, jwtid: randomUUID() },
    );
    return {
        proof,
        expiresInSeconds: REAUTH_PROOF_TTL_SECONDS,
        expiresAt: new Date((iat + REAUTH_PROOF_TTL_SECONDS) * 1000).toISOString(),
    };
};

/**
 * Checks a presented proof against the CALLER: their UserID and their session's jti.
 * Never throws; the guard turns the refusal into an error code and an audit row.
 */
export const checkReauthProof = (
    key: Buffer, audience: string, presented: unknown, userID: number, sessionJti: unknown,
): ReauthProofCheck => {
    if (presented === undefined || presented === null || presented === '') return { ok: false, reason: 'missing' };
    // Two X-Reauth-Proof headers arrive joined by ', ' or as an array: not a proof.
    if (typeof presented !== 'string' || presented.length > REAUTH_PROOF_MAX_LENGTH) {
        return { ok: false, reason: 'malformed' };
    }
    let claims: Record<string, unknown>;
    try {
        claims = jwt.verify<Record<string, unknown>>(presented, { secret: key, algorithms: ['HS256'], audience });
    } catch (error) {
        const name = (error as { name?: string } | null)?.name;
        return { ok: false, reason: name === 'TokenExpiredError' ? 'expired' : 'invalid' };
    }
    if (claims.pur !== PURPOSE || typeof claims.exp !== 'number' || typeof claims.jti !== 'string') {
        return { ok: false, reason: 'invalid' };
    }
    if (!Number.isFinite(userID) || claims.uid !== userID) return { ok: false, reason: 'other_admin' };
    if ((claims.sid ?? null) !== sessionOf(sessionJti)) return { ok: false, reason: 'other_session' };
    return { ok: true, proofID: claims.jti, expiresAt: claims.exp * 1000 };
};
