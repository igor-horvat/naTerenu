import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * Persons and guardian links (api/src/modules/core/persons; PLAN §2.1, §3.2 steps 4-5, §8 decision 9): "Moja djeca".
 * My own person, the children I am tied to, a child's other adults, the invitations, the levels. Pure fetch.
 *
 * THERE IS NO FAMILY: each adult is tied to each child separately, and two adults of one child share only that child
 * (the API never sends another adult's contact). NOTHING IS DECIDED HERE: the procs check the caller's link on every
 * call; the helpers below only shape the screens and say what the API's personRules.ts says.
 */

export type Relation = 'mother' | 'father' | 'legal_guardian' | 'grandmother' | 'grandfather' | 'other';
export const RELATIONS: readonly Relation[] = ['mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other'];
/** Only these may add a child: whoever adds a child is its first guardian. */
export const GUARDIAN_RELATIONS: readonly Relation[] = ['mother', 'father', 'legal_guardian'];

/** full = guardian (roditelj, skrbnik); helper = pratnja. */
export type GuardianLevel = 'full' | 'helper';
export const LEVELS: readonly GuardianLevel[] = ['full', 'helper'];
export const defaultLevel = (relation: Relation): GuardianLevel => (GUARDIAN_RELATIONS.includes(relation) ? 'full' : 'helper');

/** At most this many adults per child. */
export const MAX_ADULTS_PER_CHILD = 6;
/** A child gets an own account only from this age. */
export const OWN_ACCOUNT_MIN_AGE = 16;

export interface MyPerson {
    PersonID: number;
    Name: string;
    Surname: string | null;
    BirthDate: string | null;
    Sex: string | null;
    HasPhoto: number;
    /** The rule at 18 (task 10; only on `me`): 1 = I said my guardians stay after I turn 18; Adults = how many adults are tied to me. */
    KeepGuardians?: number;
    Adults?: number;
}

/** A child I am tied to, with my own link to it. */
export interface MyChild extends MyPerson {
    Age: number | null;
    /** 1 = the child has an own account (from 16). */
    HasAccount: number;
    /** My link. */
    GuardianID: number;
    Relation: Relation;
    Level: GuardianLevel;
    /** How many adults the child has now. */
    Adults: number;
}

export interface MyPersons {
    me: MyPerson | null;
    children: MyChild[];
}

export interface PersonDetail extends MyPerson {
    Age: number | null;
    HasAccount: number;
    MyLevel: 'own' | GuardianLevel;
}

/** A child's adult: the name, the relation and the level, and nothing else. */
export interface ChildAdult {
    GuardianID: number;
    Name: string;
    Surname: string | null;
    Relation: Relation;
    Level: GuardianLevel;
    IsMe: number;
}

/** A pending invitation for a child (a guardian sees them). The e-mail only on the ones I sent. */
export interface ChildInvite {
    InviteID: number;
    Kind: 'guardian' | 'own_account';
    Name: string | null;
    Relation: Relation | null;
    Level: GuardianLevel | null;
    ExpiresAt: string;
    Email: string | null;
    IsMine: number;
}

export interface PersonGetReturn {
    person: PersonDetail | null;
    adults: ChildAdult[];
    invites: ChildInvite[];
}

/** An invitation waiting for me (sent to my verified e-mail). */
export interface ReceivedInvite {
    InviteID: number;
    Kind: 'guardian' | 'own_account';
    Relation: Relation | null;
    Level: GuardianLevel | null;
    InviterName: string | null;
    /** The children's first names, 'Ema, Filip'. */
    Children: string | null;
    ExpiresAt: string;
}

export interface AddChildInput {
    Name: string;
    Surname?: string;
    /** 'YYYY-MM-DD' */
    BirthDate: string;
    Sex?: '' | 'm' | 'f';
    Relation: 'mother' | 'father' | 'legal_guardian';
}

export interface GuardianInviteInput {
    Kind?: 'guardian' | 'own_account';
    Email: string;
    Name?: string;
    Relation?: Relation;
    Level?: GuardianLevel;
    ChildIDs: number[];
}

export interface GuardianInviteResult {
    InviteID: number;
    Kind: 'guardian' | 'own_account';
    Relation: Relation | null;
    Level: GuardianLevel | null;
    /** 1 = that address has an account: it got an alert and confirms in the app. */
    HasAccount: number;
    ExpiresAt: string;
}

export const usePersonsService = () => {
    const api = useApiClient();
    const base = '/api/v1/persons';

    const mine = (): Promise<ApiResponse<MyPersons>> => api.get<MyPersons>(base);
    const childAdd = (body: AddChildInput): Promise<ApiResponse<{ PersonID: number; GuardianID: number }>> => api.post(`${base}/children`, body);
    const get = (personID: number): Promise<ApiResponse<PersonGetReturn>> => api.get<PersonGetReturn>(`${base}/${personID}`);

    const invitesReceived = (): Promise<ApiResponse<{ received: ReceivedInvite[] }>> => api.get(`${base}/invites/received`);
    const invite = (body: GuardianInviteInput): Promise<ApiResponse<GuardianInviteResult>> => api.post(`${base}/invites`, body);
    const inviteDecide = (inviteID: number, accept: boolean): Promise<ApiResponse<{ InviteID: number; Kind: string; Accepted: number; Attached: number }>> =>
        api.post(`${base}/invites/${inviteID}/decide`, { Accept: accept ? 1 : 0 });
    const inviteRevoke = (inviteID: number): Promise<ApiResponse<{ InviteID: number }>> => api.delete(`${base}/invites/${inviteID}`);

    /** A guardian changes a helper's level. */
    const guardianLevel = (guardianID: number, Level: GuardianLevel): Promise<ApiResponse<{ GuardianID: number; Level: GuardianLevel }>> =>
        api.put(`${base}/guardians/${guardianID}`, { Level });
    /** End a link: myself, or (a guardian) a helper. */
    const guardianRemove = (guardianID: number): Promise<ApiResponse<{ GuardianID: number; PersonID: number; Self: number; PersonErased: number }>> =>
        api.delete(`${base}/guardians/${guardianID}`);

    return { mine, childAdd, get, invitesReceived, invite, inviteDecide, inviteRevoke, guardianLevel, guardianRemove };
};
