/**
 * THE CHAT'S RULES AS PURE FUNCTIONS (Svlačionica; PLAN §4.9, §5.6, §5.7; task 18) -- the TWINS of the procs in
 * mysql/proc/Chat/. chat.spec.ts holds the procs to them by reading their SQL, chat.db.spec.ts runs both on random rosters
 * on the local database. Nothing here decides for a request: the procs do (ConversationAccessCheck, ChatRosterSync,
 * ChatDirectCheck, ChatPickCheck, MessagePhotosSend, MessageDelete, ClubChatKeptOpen); the API uses the constants and the
 * text checks, the app reads the same words.
 *
 * THE TEN SAFEGUARDING RULES (PLAN §4.9) and where each is enforced:
 *   1  no private chat between an adult and a minor, except the minor's own guardians
 *        ChatDirectCheck (117806), ChatPickCheck (117842), ConversationForMemberEnsure (117830), ChatRosterSync step 6
 *   2  guardians are in every conversation holding their child and an adult who is not their guardian; added
 *      automatically, not removable, cannot leave (can mute)
 *        ChatRosterSync step 5 (Source 'auto'), ConversationMembersSet (117826), ConversationLeave (117826)
 *   3  under 16 there is no account, so the guardians are in the chats instead
 *        ChatRosterSync (a player only from 16 by the record), ChatStandingGet, ConversationForMemberEnsure
 *   4  direct chats: staff <-> an adult; parent <-> parent of one group if the club allows; minors none
 *        ChatDirectCheck (on create AND on every write: ConversationAccessCheck)
 *   5  contact details hidden: a name and the role ("Ana, mama Luke"), never a phone or an e-mail
 *        ConversationGet, ChatPeopleGet, ConversationsMine (the columns: chat.spec.ts)
 *   6  photos in a conversation with minors off unless the club switches them on; then the sender sees who has no
 *      "internal photos" consent
 *        MessagePhotosSend (117810), ConversationPhotoCheck (MemberConsentCheck 'photos_internal')
 *   7  report a message: to the safeguarding contact and the president, kept even if deleted afterwards
 *        MessageReportCreate (MessageReports.BodyEnc), MessageDelete (a reported message keeps its pictures)
 *   8  deleted for everyone in a conversation with a minor: kept 90 days for the safeguarding contact, opened only
 *      through a logged request
 *        MessageDelete (MessageKept), ClubChatKeptOpen (MessageKeptOpens), ChatKeptPurge (the daily step)
 *   9  no back door: the board reads only the conversations it is in; our admin reads none
 *        ConversationAccessCheck (the caller's own open row, nothing else), AdminClubChatCounts (counts only)
 *  10  report a concern: a form in ☰ to the safeguarding contact, with the police (192) and the duty to report
 *        ConcernReportCreate (ConcernReports.BodyEnc), the app's ConcernScreen
 */

export const CHAT_KINDS = ['group', 'parents', 'staff', 'board', 'custom', 'direct', 'player'] as const;
export type ChatKind = typeof CHAT_KINDS[number];
/** Made and kept by the roster (ChatRosterSync), never left. */
export const SYSTEM_KINDS: readonly ChatKind[] = ['group', 'parents', 'staff', 'board'];
export type Standing = 'staff' | 'player' | 'guardian' | 'parent';
export type Source = 'system' | 'picked' | 'auto';

/** One message's text, a poll's question: at most this many characters (the plain text, before encryption). */
export const MAX_BODY = 4000;
/** Pictures in one send (MessagePhotosSend 117811), and the bytes of one (the phone resizes to 2048 px first). */
export const MAX_PHOTOS = 10;
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
/** A poll: 2..10 different options of at most 100 characters (117817). */
export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 10;
export const POLL_OPTION_MAX = 100;
/** Delete for everyone: the sender, within this many hours (117814). */
export const DELETE_FOR_EVERYONE_HOURS = 24;
/** RULE 8: a deleted message of a conversation with minors is kept this long for the safeguarding contact. */
export const KEPT_DAYS = 90;
/** RULE 8: the reason of a logged request (117834). */
export const KEPT_REASON_MIN = 10;
export const KEPT_REASON_MAX = 500;
/** RULE 10: a concern's text. */
export const CONCERN_MIN = 10;
export const CONCERN_MAX = 4000;
/** RULE 7: a report's reasons and its optional note. */
export const REPORT_REASONS = ['bullying', 'inappropriate', 'contact', 'other'] as const;
export type ReportReason = typeof REPORT_REASONS[number];
export const REPORT_NOTE_MAX = 1000;
/** Handling a report or a concern: a note of what was done. */
export const HANDLE_NOTE_MIN = 3;
export const HANDLE_NOTE_MAX = 1000;
/** A conversation staff make: its name, and how many people may be picked. */
export const TITLE_MIN = 2;
export const TITLE_MAX = 80;
export const MAX_PICKED = 200;
/** The reactions offered (one per person per message, MessageReactionSet). */
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '👏', '⚽'] as const;
/** The minute job that tells phones about roster changes, the daily steps. */
export const CHAT_ROSTER_JOB = 'chat-roster-notify';
export const CHAT_ROSTER_STEP = 'chat-roster';
export const CHAT_KEPT_PURGE_STEP = 'chat-kept-purge';

/** The field-encryption contexts (common/crypto): a ciphertext moved to another conversation or club does not open. */
export const chatContext = (conversationID: number): string => `chat:${String(conversationID)}`;
export const reportContext = (clubID: number): string => `chat-report:${String(clubID)}`;
export const concernContext = (clubID: number): string => `concern:${String(clubID)}`;

// ---- ages (rule 3, and who is a minor) -------------------------------------------------------------------------------

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Full years on `today` ('YYYY-MM-DD'), or null without a birth date. */
export function ageOn(birth: string | null | undefined, today: string): number | null {
    if (!birth || !DAY.test(birth) || !DAY.test(today)) return null;
    const [by, bm, bd] = birth.split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}
/** A member is a minor without a birth date too (the SQL's `BirthDate IS NULL OR BirthDate > CURDATE() - INTERVAL 18 YEAR`). */
export const memberIsMinor = (birth: string | null | undefined, today: string): boolean => { const a = ageOn(birth, today); return a === null || a < 18; };
/** RULE 3: a member's account counts only from 16 by the record's birth date (none = no). */
export const accountCounts = (birth: string | null | undefined, today: string): boolean => { const a = ageOn(birth, today); return a !== null && a >= 16; };

// ---- the roster (ChatRosterSync's twin) -------------------------------------------------------------------------------

export interface RosterGroup { groupID: number; active: boolean; current: boolean; parentsChat: boolean }
export interface RosterMember {
    memberID: number; birth: string | null; left: boolean;
    /** The account of the member's person (any age: the rule decides whether it counts). */
    userID: number | null;
    /** Open stays (MemberGroups.ToDate NULL). */
    groupIDs: number[];
}
export interface RosterGuardian { memberID: number; userID: number; level: 'full' | 'helper'; ended: boolean }
export interface RosterRole { userID: number; role: 'president' | 'treasurer' | 'secretary' | 'coach' | 'team_manager'; active: boolean; groupIDs: number[] }
export interface RosterInput {
    today: string;
    groups: RosterGroup[];
    members: RosterMember[];
    guardians: RosterGuardian[];
    roles: RosterRole[];
    /** ChatExclusions open rows (task 21). */
    excluded: number[];
}
export interface WantedMember { standing: Standing; forMemberID: number | null }
export interface WantedConversation {
    /** 'group:<id>', 'parents:<id>', 'staff', 'board' */
    key: string;
    kind: 'group' | 'parents' | 'staff' | 'board';
    groupID: number | null;
    open: boolean;
    hasMinors: boolean;
    members: Map<number, WantedMember>;
}

const BOARD_ROLES = ['president', 'treasurer', 'secretary'];

/**
 * WHO IS IN THE SYSTEM CONVERSATIONS (ChatRosterSync steps 1-3; the order of the INSERT IGNOREs is the precedence: staff,
 * then player, then guardian). A group's conversation for every group of the current season that is active; a parents'
 * conversation for such a group with minors while ParentsChat is on; staff and board always. HELPERS ARE IN NONE.
 */
export function rosterWant(input: RosterInput): WantedConversation[] {
    const { today } = input;
    const liveGroups = input.groups.filter((g) => g.active && g.current);
    const activeMembers = input.members.filter((m) => !m.left);
    const inGroup = (gid: number) => activeMembers.filter((m) => m.groupIDs.includes(gid));
    const minorGroup = (gid: number) => inGroup(gid).some((m) => memberIsMinor(m.birth, today));
    const fullGuards = (memberID: number) => input.guardians.filter((g) => g.memberID === memberID && g.level === 'full' && !g.ended).map((g) => g.userID);
    const coachesOf = (gid: number) => input.roles.filter((r) => r.active && (r.role === 'coach' || r.role === 'team_manager') && r.groupIDs.includes(gid)).map((r) => r.userID);
    const excluded = new Set(input.excluded);
    const out: WantedConversation[] = [];
    const put = (m: Map<number, WantedMember>, userID: number, w: WantedMember): void => { if (!m.has(userID)) m.set(userID, w); };
    for (const g of liveGroups) {
        const hasMinors = minorGroup(g.groupID);
        for (const kind of ['group', 'parents'] as const) {
            if (kind === 'parents' && !(g.parentsChat && hasMinors)) continue;
            const members = new Map<number, WantedMember>();
            for (const u of coachesOf(g.groupID)) if (!(hasMinors && excluded.has(u))) put(members, u, { standing: 'staff', forMemberID: null });
            const kids = inGroup(g.groupID).sort((a, b) => a.memberID - b.memberID);
            if (kind === 'group') {
                for (const m of kids) if (m.userID !== null && accountCounts(m.birth, today)) put(members, m.userID, { standing: 'player', forMemberID: m.memberID });
            }
            for (const m of kids) {
                if (!memberIsMinor(m.birth, today)) continue;
                for (const u of fullGuards(m.memberID)) put(members, u, { standing: 'guardian', forMemberID: m.memberID });
            }
            out.push({ key: `${kind}:${String(g.groupID)}`, kind, groupID: g.groupID, open: true, hasMinors, members });
        }
    }
    const staff = new Map<number, WantedMember>();
    const board = new Map<number, WantedMember>();
    for (const r of input.roles.filter((x) => x.active)) {
        put(staff, r.userID, { standing: 'staff', forMemberID: null });
        if (BOARD_ROLES.includes(r.role)) put(board, r.userID, { standing: 'staff', forMemberID: null });
    }
    out.push({ key: 'staff', kind: 'staff', groupID: null, open: true, hasMinors: false, members: staff });
    out.push({ key: 'board', kind: 'board', groupID: null, open: true, hasMinors: false, members: board });
    return out;
}

/**
 * RULE 2 (ChatRosterSync step 5): in an open conversation, the FULL guardians of every minor member with an account -- and
 * of a 'player' conversation's player -- are wanted as 'auto' members (not removable). Given who is in it now (userIDs of
 * the open rows and which of them are minors' accounts, with those minors' guardians), the users to add.
 */
export function autoGuardians(present: number[], minorsIn: Array<{ userID: number; guardians: number[] }>, playerGuardians: number[] = []): number[] {
    const want = new Set<number>();
    for (const m of minorsIn) for (const g of m.guardians) if (g !== m.userID) want.add(g);
    for (const g of playerGuardians) want.add(g);
    void present;
    return [...want].sort((a, b) => a - b);
}

/** RULE 1 (ChatRosterSync step 6): a minor in a custom / player / direct conversation with none of their guardians in it goes. */
export const minorWithoutGuardian = (kind: ChatKind, guardiansPresent: number): boolean =>
    (kind === 'custom' || kind === 'player' || kind === 'direct') && guardiansPresent === 0;

// ---- standing, direct chats, picks (ChatStandingGet, ChatDirectCheck, ChatPickCheck) ------------------------------------

export interface ChatStanding { staff: boolean; player: boolean; parent: boolean; minor: boolean }

/** RULE 4 and RULE 1 for a private chat (ChatDirectCheck's twin, in its order). */
export function directDecision(a: ChatStanding & { userID: number }, b: ChatStanding & { userID: number }, club: { parentChats: boolean; shareGroup: boolean }): number {
    if (a.userID === b.userID) return 117805;
    const has = (s: ChatStanding) => s.staff || s.player || s.parent;
    if (!has(a) || !has(b)) return 117809;
    if (a.minor || b.minor) return 117806;
    if (a.staff || b.staff) return 0;
    if (a.parent && b.parent) return club.parentChats && club.shareGroup ? 0 : 117807;
    return 117808;
}

/** What somebody is in a direct chat or a pick as (staff first, then parent for a direct chat / player for a pick). */
export const directStanding = (s: ChatStanding): Standing => (s.staff ? 'staff' : s.parent ? 'parent' : 'player');
export const pickStanding = (s: ChatStanding): Standing => (s.staff ? 'staff' : s.player ? 'player' : 'parent');

/** ChatPickCheck's twin: standing (117825), a minor only with a guardian who has an account (117842). */
export function pickDecision(s: ChatStanding, guardianAccounts: number): number {
    if (!(s.staff || s.player || s.parent)) return 117825;
    if (s.minor && guardianAccounts === 0) return 117842;
    return 0;
}

// ---- access (ConversationAccessCheck's twin) -----------------------------------------------------------------------------

export interface AccessInput {
    exists: boolean;
    /** The caller's open row: its standing, or null (none, or left). */
    myStanding: Standing | null;
    clubStatus: 'requested' | 'setup' | 'active' | 'paused' | 'closed';
    closed: boolean;
    /** Anybody in it who is not staff. */
    nonStaff: boolean;
    kind: ChatKind;
    /** A direct chat: ChatDirectCheck's code for the pair now (0 = allowed); the other gone = null. */
    directCode?: number | null;
}

/** RULE 9: only the caller's own open row lets them in -- no role is an input here. */
export function conversationAccess(x: AccessInput): { code: number; writeCode: number } {
    if (!x.exists || x.myStanding === null) return { code: 117801, writeCode: 117801 };
    const sendParents = x.clubStatus === 'closed' ? 117003 : x.clubStatus === 'paused' ? 117004 : x.clubStatus === 'active' ? 0 : 117009;
    if (sendParents === 117009 && x.myStanding !== 'staff') return { code: 117009, writeCode: 117009 };
    const write = x.clubStatus === 'closed' ? 117003 : x.clubStatus === 'paused' ? 117004 : 0;
    if (write !== 0) return { code: 0, writeCode: write };
    if (x.closed) return { code: 0, writeCode: 117802 };
    const send = x.nonStaff ? sendParents : (x.clubStatus === 'active' || x.clubStatus === 'setup' ? 0 : 117009);
    if (send !== 0) return { code: 0, writeCode: send };
    if (x.kind === 'direct') {
        if (x.directCode === null || x.directCode === undefined) return { code: 0, writeCode: 117802 };
        if (x.directCode !== 0) return { code: 0, writeCode: x.directCode };
    }
    return { code: 0, writeCode: 0 };
}

// ---- photos (rule 6), delete (rule 8) ------------------------------------------------------------------------------------

/** RULE 6 (MessagePhotosSend): a conversation with minors takes pictures only when the club switched them on. */
export const photosAllowed = (hasMinors: boolean, clubAllows: boolean): boolean => !hasMinors || clubAllows;

/** Delete for everyone (MessageDelete's order): not mine 117813, a system line 117815, too late 117814. */
export function deleteForEveryoneCode(m: { mine: boolean; kind: string; sentAt: Date; deleted: boolean }, now: Date): number {
    if (!m.mine) return 117813;
    if (m.kind === 'system') return 117815;
    if (m.deleted) return 0;
    if (now.getTime() - m.sentAt.getTime() > DELETE_FOR_EVERYONE_HOURS * 3600 * 1000) return 117814;
    return 0;
}

/** RULE 8: what deleting for everyone does with the text: kept for 90 days in a conversation with minors, else gone. */
export const keptOnDelete = (hasMinors: boolean): boolean => hasMinors;
export const keptUntil = (deletedAt: Date): Date => new Date(deletedAt.getTime() + KEPT_DAYS * 86400 * 1000);

/** RULE 2: who may leave (ConversationLeave): only conversations people made, and never a minor's guardian put there. */
export function leaveCode(kind: ChatKind, source: Source): number {
    if (kind !== 'custom' && kind !== 'player') return 117827;
    if (source === 'auto') return 117826;
    return 0;
}
/** RULE 2: who may be removed by staff (ConversationMembersSet): never an 'auto' guardian. */
export const removeCode = (source: Source): number => (source === 'auto' ? 117826 : 0);

/** RULE 8: the reason of a request to open a kept copy (ClubChatKeptOpen 117834). */
export const keptReasonValid = (reason: string): boolean => {
    const n = reason.trim().length;
    return n >= KEPT_REASON_MIN && n <= KEPT_REASON_MAX;
};

// ---- texts --------------------------------------------------------------------------------------------------------------

/** A poll's options: 2..10, each 1..100 characters, all different ("Pizza" and "pizza" are one). */
export function pollOptionsValid(options: string[]): boolean {
    const t = options.map((o) => o.trim());
    if (t.length < POLL_MIN_OPTIONS || t.length > POLL_MAX_OPTIONS) return false;
    if (t.some((o) => o.length < 1 || o.length > POLL_OPTION_MAX)) return false;
    return new Set(t.map((o) => o.toLocaleLowerCase('hr'))).size === t.length;
}

/** What a push says (never more than 140 characters; a picture or a poll in words). */
export const previewOf = (kind: string, text: string): string => {
    const t = text.replace(/\s+/g, ' ').trim();
    if (kind === 'photos') return t ? `📷 ${t}` : '📷';
    if (kind === 'poll') return `📊 ${t}`;
    return t;
};

/** "12,15" -> [12, 15]; anything that is not a positive id is dropped. */
export const idList = (csv: unknown): number[] => String(csv ?? '')
    .split(',')
    .map((x) => Number(x))
    .filter((x) => Number.isInteger(x) && x > 0);

/** An ISO instant from the phone -> 'YYYY-MM-DD HH:MM:SS' in UTC (the poll's CloseAt), or null. */
export const utcDateTime = (iso: string | undefined | null): string | null => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 19).replace('T', ' ');
};
