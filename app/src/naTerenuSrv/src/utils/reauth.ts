/**
 * The step-up PROOF the API issued for the operator's password, and how long it is good.
 *
 * Ported from busLineSrv (2026-10-13). The password check is the SERVER's: POST
 * /admin/reauth verifies the password and returns a signed proof (five minutes, this
 * admin, this session); every endpoint behind a password prompt refuses without it
 * (46901), with one that is not valid for this session (46902) or one that is out of
 * date (46903).
 *
 * Five minutes, and in memory only. The point of the step-up is that the person at the
 * keyboard is the one who signed in; an operator working through three requests in a
 * row should not type their password three times, and one who walks away should not
 * find the window still open when they come back.
 *
 * NOT persisted, deliberately. In localStorage it would survive a closed tab, which is
 * the state this exists to distrust -- and anything running on the page could read it.
 */

/** The header the API reads it from (ReauthGuard). */
export const REAUTH_PROOF_HEADER = 'X-Reauth-Proof';

/**
 * The server's refusals that mean "confirm your password again": none sent, not valid
 * for this session, out of date. ActionButton re-prompts once on any of them.
 */
export const REAUTH_REFUSAL_CODES: ReadonlySet<string> = new Set(['46901', '46902', '46903']);

/** For the "not asking again" line. The server's figure; the proof itself says when. */
export const reauthGraceMinutes = 5;

/**
 * Stop trusting a proof this long before the server would. A click a second before
 * expiry would otherwise reach the API a second after it.
 */
const SAFETY_MS = 15 * 1000;

let current: { proof: string; until: number } | null = null;

/** The proof to send, or null when there is none still in date. */
export const currentReauthProof = (): string | null =>
    current !== null && Date.now() < current.until ? current.proof : null;

export const isReauthFresh = (): boolean => currentReauthProof() !== null;

/**
 * Keeps what /admin/reauth returned. Timed from `expiresInSeconds` on THIS clock rather
 * than from the server's ExpiresAt, so a laptop clock that is minutes off cannot make a
 * dead proof look alive (or the reverse).
 */
export const storeReauthProof = (proof: string, expiresInSeconds: number): void => {
    const ms = Math.max(0, Number(expiresInSeconds) * 1000 - SAFETY_MS);
    current = proof && ms > 0 ? { proof, until: Date.now() + ms } : null;
};

/** Signing out (or in) must not leave a live proof behind for the next person. */
export const clearReauth = (): void => { current = null; };

/** Request headers carrying a proof, or undefined to send none. */
export const reauthHeaders = (proof?: string): Record<string, string> | undefined =>
    proof ? { [REAUTH_PROOF_HEADER]: proof } : undefined;
