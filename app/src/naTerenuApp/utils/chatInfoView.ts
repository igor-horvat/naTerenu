/**
 * O razgovoru (task 55; docs/LAYOUT-ONE-HAND.md §2 "O razgovoru", §7.1 found 2, Appendix A.17 items 159–163), pure so it can be
 * tested: which rows the page has and in which order, the pages under it (the members, a member's page, Dodajte osobe, the
 * name, the questions) and the way back from each, what a member's row says, whom Ukloni and Dodajte osobe offer.
 *
 * WHO SEES EACH ROW IS EXACTLY THE OLD PANEL'S RULE (screens/MessagesScreen/ChatInfoPanel.tsx before task 55; the API decides
 * every one of them again): U razgovoru and Utišaj razgovor everybody in it; Dodajte osobe and Naziv razgovora `my.CanManage`
 * (a conversation staff made, my staff standing, WriteCode 0); Ukloni on another member's page `my.CanManage`, never myself and
 * never a guardian rule 2 added (`Source 'auto'`, 🔒); Izađi iz razgovora `my.CanLeave`; Obriši razgovor kod mene a direct, a
 * custom or a player conversation where I am not an auto guardian. A member is a name and why (rule 5), never a contact.
 */
import type { ChatConversationView, ChatMember, ChatPerson } from '@library/services/chatService';
import { memberLabel } from '../screens/MessagesScreen/messagesModel';

type Tr = (key: string, options?: Record<string, unknown>) => string;

/** O razgovoru's rows, in §2's order. */
export const INFO_ROWS = ['members', 'add', 'mute', 'rename', 'leave', 'hide'] as const;
export type InfoRow = (typeof INFO_ROWS)[number];

/** May I manage it (name, people)? The view's `my.CanManage`, as the old panel read it. */
export const mayManage = (view: Pick<ChatConversationView, 'my'>): boolean => Number(view.my.CanManage) === 1;

/** The rows O razgovoru shows, in order. */
export const infoRows = (view: ChatConversationView): InfoRow[] => {
    const c = view.conversation;
    const manage = mayManage(view);
    const shown: Record<InfoRow, boolean> = {
        members: true,
        add: manage,
        mute: true,
        rename: manage,
        leave: Number(view.my.CanLeave) === 1,
        hide: !!c && ['direct', 'custom', 'player'].includes(c.Kind) && view.my.Source !== 'auto',
    };
    return INFO_ROWS.filter((r) => shown[r]);
};

/** The roster's own conversations carry the rule they follow as text (A.17, 160): their i18n keys, written out whole. */
export const ROSTER_HINT_KEYS: Record<string, string> = {
    group: 'chat.rosterHint.group',
    parents: 'chat.rosterHint.parents',
    staff: 'chat.rosterHint.staff',
    board: 'chat.rosterHint.board',
};

// ---- the pages under O razgovoru -------------------------------------------------------------------------------------------

/**
 * Where O razgovoru is: the page itself ('info'), U razgovoru's list ('members'), a member's page, its Ukloni question,
 * Dodajte osobe and its question, the name, and the two questions of Izađi and Obriši (each a level, so ‹ Natrag, the edge
 * swipe, Android back, Esc and VoiceOver's Z go back one).
 */
export type InfoStep = 'info' | 'members' | 'member' | 'removeAsk' | 'add' | 'addAsk' | 'rename' | 'leaveAsk' | 'hideAsk';

/** One level back; null = the thread. */
export const infoBack = (s: InfoStep): InfoStep | null => {
    switch (s) {
        case 'info': return null;
        case 'member': return 'members';
        case 'removeAsk': return 'member';
        case 'addAsk': return 'add';
        default: return 'info';
    }
};

/** The levels drawn, bottom first: ['info', 'members', 'member', 'removeAsk']. */
export const infoLevels = (s: InfoStep): InfoStep[] => {
    const out: InfoStep[] = [];
    for (let x: InfoStep | null = s; x; x = infoBack(x)) out.unshift(x);
    return out;
};

/** Where a row of O razgovoru leads (Utišaj razgovor is a switch: it leads nowhere). */
export const rowStep = (r: InfoRow): InfoStep | null => {
    switch (r) {
        case 'members': return 'members';
        case 'add': return 'add';
        case 'rename': return 'rename';
        case 'leave': return 'leaveAsk';
        case 'hide': return 'hideAsk';
        default: return null;
    }
};

// ---- the members -----------------------------------------------------------------------------------------------------------

/** A guardian rule 2 put in: not removable, cannot leave, can mute (🔒, said in words). */
export const isAutoGuardian = (m: Pick<ChatMember, 'Source'>): boolean => m.Source === 'auto';

/** A member's row: "Ana Horvat (Vi)", "mama · Luka · 🔒 dodan sam" (rule 5: the name and why, never a contact). */
export const memberRow = (m: ChatMember, t: Tr): { title: string; line: string | null } => {
    const title = `${m.Name}${Number(m.IsMe) === 1 ? ` (${t('chat.you')})` : ''}`;
    const line = [memberLabel(m, t), isAutoGuardian(m) ? t('chat.autoAddedWord') : ''].filter(Boolean).join(' · ');
    return { title, line: line || null };
};

/** Ukloni on a member's page: I manage it, it is not me, and rule 2 did not put them in (the old ✕'s rule). */
export const mayRemove = (view: ChatConversationView, m: ChatMember): boolean =>
    mayManage(view) && Number(m.IsMe) !== 1 && !isAutoGuardian(m);

// ---- Dodajte osobe ---------------------------------------------------------------------------------------------------------

/** The club's people I may add who are not in it yet (`chat.people`, as the old panel filtered them). */
export const addCandidates = (view: ChatConversationView, people: ChatPerson[]): ChatPerson[] => {
    const inIDs = new Set(view.members.map((m) => m.UserID));
    return people.filter((p) => !inIDs.has(p.UserID));
};

/** Why a person is offered, as the old panel said it: "roditelj · Luka · U11 · maloljetan". */
export const addPersonLine = (p: ChatPerson, t: Tr): string | null =>
    [p.Children ? `${t('chat.relation.parent')} · ${p.Children}` : '', p.Groups ?? '', Number(p.Minor) === 1 ? t('chat.minor') : '']
        .filter(Boolean).join(' · ') || null;

/** A tap on a person: picked or not, the order kept. */
export const togglePick = (picked: number[], userID: number): number[] =>
    (picked.includes(userID) ? picked.filter((x) => x !== userID) : [...picked, userID]);

// ---- Naziv razgovora ---------------------------------------------------------------------------------------------------------

/** The API's lengths (CHAT_LIMITS.titleMin / titleMax: 117824). */
export const TITLE_MIN = 2;
export const TITLE_MAX = 80;

/**
 * Spremi on the name's page: on only for a new name of 2 to 80 characters (as the old top bar's Spremi), else the reason
 * above it ("Upišite novi naziv." when nothing changed, the API's 117824 sentence when it is too short).
 */
export const renameState = (typed: string, current: string): { canSave: boolean; reasonKey: string | null } => {
    const name = typed.trim();
    if (name.length < TITLE_MIN) return { canSave: false, reasonKey: 'errorcode.117824' };
    if (name === current) return { canSave: false, reasonKey: 'chat.titleSame' };
    return { canSave: true, reasonKey: null };
};
