import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { InviteSignUpDto } from './swaggerTypes';

/**
 * An invitation by its mailed token (api/src/modules/core/clubs/invites.controller.ts; PLAN §1.5, §3.1, §3.2):
 * the site's /invite/<token> reads it and signs the new person up with NO session (both routes
 * @Public and throttled, 117111); the app accepts it signed in. Pure fetch: the app and
 * the Vite apps (deep import) share it. Revoking a club-role invitation by id is clubsService.inviteRevoke.
 *
 * ONE LINK SHAPE for a club role and for a guardian link or a child's own account. The token is a
 * UUIDv4; the API keeps only its SHA-256. Unknown, used, revoked and expired are the same 117101.
 * IT ATTACHES ONLY ON A VERIFIED E-MAIL: the sign-up here proves the address (the token was mailed
 * to it); accepting signed in works only for the account whose verified e-mail is the invitation's
 * (117103 / 117104). A child's own account only from 16 (117307).
 */

/**
 * club_role = a role in a club; guardian = a link to one or several children; own_account = a child's own account (16+);
 * member = A CLUB'S INVITATION TO CLAIM A MEMBER RECORD (task 10): `Children` is the member as 'Luka H.', `Relation` what
 * the club's record says the address is (mother | father | legal_guardian | other, or 'self' = the member's own).
 */
export type InviteKind = 'club_role' | 'member' | 'guardian' | 'own_account';

/** GET /invites/:token -- only what the invitee needs (InviteGetByToken). */
export interface InvitePublic {
    Kind: InviteKind;
    ClubName: string | null;
    ClubCity: string | null;
    /** president | treasurer | secretary | coach | team_manager (club_role only). */
    Role: string | null;
    /** A coach's or a team manager's groups, 'U9, U11'. */
    GroupNames: string | null;
    /** The children's first names, 'Ema, Filip' (guardian, own_account). */
    Children: string | null;
    /** mother | father | legal_guardian | grandmother | grandfather | other (guardian only). */
    Relation: string | null;
    /** full | helper (guardian only). */
    Level: string | null;
    Email: string;
    /** 1 = the address has an account: sign in and accept (117102 on a sign-up). */
    EmailHasAccount: number;
    InviterFirstName: string | null;
    ExpiresAt: string;
    /** 1 = the club is closed or paused: the invitation can't be used now. */
    Blocked: number;
}

export interface InviteSignUpResult {
    UserID: number;
    Email: string;
    Kind: InviteKind;
    ClubID: number | null;
    /** How many invitations attached (this one and any other pending one for the address). */
    Attached: number;
}

export interface InviteAcceptResult {
    Kind: InviteKind;
    ClubID: number | null;
    ClubName: string | null;
    Role: string | null;
    Attached: number;
    /** Kind member: the claimed member record. */
    MemberID?: number | null;
}

export const useInvitesService = () => {
    const { get, post } = useApiClient();

    const read = (token: string): Promise<ApiResponse<InvitePublic>> =>
        get<InvitePublic>(`/api/v1/invites/${encodeURIComponent(token)}`);

    const signUp = (token: string, body: InviteSignUpDto): Promise<ApiResponse<InviteSignUpResult>> =>
        post<InviteSignUpResult>(`/api/v1/invites/${encodeURIComponent(token)}/signup`, body);

    /** Signed in (the app): attaches if the caller's verified e-mail is the invitation's. */
    /**
     * `claim` only for Kind member: who I am (mother | father | legal_guardian; absent = what the club's record says) and,
     * for a record nobody claimed, a child of mine it is (PersonID).
     */
    const accept = (token: string, claim?: { Relation?: 'mother' | 'father' | 'legal_guardian'; PersonID?: number }): Promise<ApiResponse<InviteAcceptResult>> =>
        post<InviteAcceptResult>(`/api/v1/invites/${encodeURIComponent(token)}/accept`, claim ?? {});

    return { read, signUp, accept };
};
