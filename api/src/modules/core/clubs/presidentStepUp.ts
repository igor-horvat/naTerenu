import { Request, Response } from 'express';

import { ReauthRefusedException, ReauthService } from '../../../common/auth/reauth/reauth.service';
import { REAUTH_PROOF_HEADER } from '../../../common/auth/reauth/reauthProof';
import { AuditService } from '../audit/audit.service';

/**
 * CHANGING THE PRESIDENT NEEDS THE PASSWORD STEP-UP (PLAN §2.5).
 *
 * Giving the role is `@RequireReauth({ ..., when: givesPresident })` on the two invite routes: the role is in the body.
 *
 * Taking it away is different: the route names a ClubRoleID and only the proc knows whether that row is a president's.
 * So the route checks a step-up WHEN ONE WAS SENT (X-Reauth-Proof; a bad or expired one is refused here, as the guard
 * would) and tells ClubRoleRemove whether it was done; the proc answers 46901 for a president's row without it, and the
 * console then asks for the password and repeats the call. A coach's row never asks.
 */
export const PRESIDENT_ACTION = 'club.president';

/** For @RequireReauth's `when`: the raw body gives the president's role. Anything odd counts as "yes". */
export const givesPresident = (body: Record<string, unknown>): boolean =>
    typeof body['Role'] !== 'string' || body['Role'].trim().toLowerCase() === 'president';

/**
 * THE PASSWORD BEFORE A ROLE THAT OPENS MONEY OR SENSITIVE DATA (task 32; the owner, 2026-11-19, on staff grants: "same
 * thing ask for pass"). PLAN §2.1's roles, and what each opens:
 *   * president  -- everything in the club (PLAN §2.5 already wanted the password for it);
 *   * treasurer  -- THE MONEY: fee plans and charges, slips, statements, cash, the treasury, the books;
 *   * secretary  -- THE SENSITIVE DATA: the members' records with their OIBs, medical certificates, the coach register.
 * A coach and a team manager do NOT ask: they see one icon per own player for the fees ("paid / not", never an amount)
 * and, the coach only, a valid / expiring / expired dot for the medical certificate (never the certificate, a date or an
 * OIB; each look logged by the proc), and the secretary gives them per group every season.
 *
 * On both invite routes (the board's POST /clubs/:id/roles/invite, our admin's POST /clubs/admin/:id/roles/invite): the
 * role is in the body, so @RequireReauth's `when` decides. Anything odd counts as "yes".
 */
export const STEP_UP_ROLES: readonly string[] = ['president', 'treasurer', 'secretary'];
/** The audit action a refused grant is written as: the console's own action for a role given by e-mail. */
export const ROLE_GRANT_ACTION = 'club.role-invite';
export const givesStepUpRole = (body: Record<string, unknown>): boolean =>
    typeof body['Role'] !== 'string' || STEP_UP_ROLES.includes(body['Role'].trim().toLowerCase());

/**
 * The safeguarding contact (PUT /clubs/:id/safeguarding) reads the chat's reports, the kept copies of deleted messages
 * and the concerns about a child: naming somebody wants the password; `UserID 0` (nobody) does not. Odd = yes.
 */
export const namesSafeguardingContact = (body: Record<string, unknown>): boolean => {
    const id = body['UserID'];
    return !(id === 0 || id === '0');
};

export async function stepUpIfSent(
    reauth: ReauthService, audit: AuditService, requestID: string, req: Request, res: Response, clubRoleID: number,
): Promise<0 | 1> {
    const proof = req.headers[REAUTH_PROOF_HEADER];
    if (proof === undefined || proof === '') return 0;
    const decoded = ((res.locals as { decoded?: Record<string, unknown> }).decoded ?? {});
    const actorUserID = Number(decoded['userID'] ?? 0);
    try {
        await reauth.stepUp(requestID, { actorUserID, sessionJti: decoded['jti'], proof, password: undefined });
        return 1;
    } catch (error) {
        if (error instanceof ReauthRefusedException) {
            await audit.logRefusal(requestID, { actorUserID, action: PRESIDENT_ACTION, targetType: 'club', targetID: 0 },
                error.message, { reauth: error.reason, clubRoleID });
        }
        throw error;
    }
}
