/**
 * The chat's pure model (task 18; weAndMe's messagesModel without the household and the reminders) -- no React, no i18n:
 * the system lines the procs write, the ✓ / ✓✓ of a direct chat, who may delete what for everyone, a poll's tally and the
 * next choice, the day lines of a thread, the reactions' summary, what a conversation and a member are called.
 *
 * Times: SentAt arrives as an ISO instant; a poll's CloseAt / ClosedAt as ISO strings ending in Z. Both parse with `new Date`.
 */
import type { ChatConversation, ChatMember, ChatMessage, ChatPoll, ChatReadMark } from '@library/services/chatService';
import { CHAT_LIMITS } from '@library/services/chatService';

export const DELETE_FOR_EVERYONE_HOURS = CHAT_LIMITS.deleteHours;
export const MAX_PHOTOS = CHAT_LIMITS.photos;
export const POLL_MIN_OPTIONS = CHAT_LIMITS.pollMin;
export const POLL_MAX_OPTIONS = CHAT_LIMITS.pollMax;

export const toDate = (s: string | null | undefined): Date | null => {
    if (!s) return null;
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
};

/** 'YYYY-MM-DD' of the phone's own day. */
export const localDayKey = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 'HH:MM' on the phone's clock. */
export const hhmm = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** A thread shows a day line before the first message of each day. */
export const startsNewDay = (prev: ChatMessage | undefined, cur: ChatMessage): boolean => {
    const a = toDate(prev?.SentAt);
    const b = toDate(cur.SentAt);
    if (!b) return false;
    return !a || localDayKey(a) !== localDayKey(b);
};

// ---- system lines (the procs write 'created', 'added:<names>', 'removed:<names>', 'left', 'renamed:<title>') --------------

export type SystemEvent =
    | { event: 'created' }
    | { event: 'renamed'; title: string }
    | { event: 'added'; names: string }
    | { event: 'removed'; names: string }
    | { event: 'left' }
    | { event: 'unknown' };

/** Split on the FIRST colon: a name or a title may hold one. */
export const parseSystem = (body: string): SystemEvent => {
    const i = body.indexOf(':');
    const event = i < 0 ? body : body.slice(0, i);
    const payload = i < 0 ? '' : body.slice(i + 1);
    switch (event) {
        case 'created': return { event: 'created' };
        case 'renamed': return { event: 'renamed', title: payload };
        case 'added': return { event: 'added', names: payload };
        case 'removed': return { event: 'removed', names: payload };
        case 'left': return { event: 'left' };
        default: return { event: 'unknown' };
    }
};

// ---- what I may do with a message -----------------------------------------------------------------------------------------

export const canDeleteForEveryone = (m: ChatMessage, myID: number, now: Date = new Date()): boolean => {
    if (m.FromUserID !== myID || m.Kind === 'system' || Number(m.IsDeleted ?? 0) === 1) return false;
    const sent = toDate(m.SentAt);
    return !!sent && now.getTime() - sent.getTime() < DELETE_FOR_EVERYONE_HOURS * 3600 * 1000;
};
/** Reply, copy, react and report need a message that is there. */
export const canReply = (m: ChatMessage): boolean => m.Kind !== 'system' && Number(m.IsDeleted ?? 0) !== 1 && m.Body !== null;
export const canCopy = (m: ChatMessage): boolean => canReply(m) && String(m.Body ?? '').trim() !== '';
/** RULE 7: anybody reports a message of somebody else that is still there. */
export const canReport = (m: ChatMessage, myID: number): boolean => m.Kind !== 'system' && Number(m.IsDeleted ?? 0) !== 1 && m.FromUserID !== myID;

/** ✓ / ✓✓ -- in a direct chat only, on my own messages. */
export const tickFor = (m: ChatMessage, myID: number, kind: string, reads: ChatReadMark[]): '' | 'sent' | 'read' => {
    if (kind !== 'direct' || m.FromUserID !== myID || m.Kind === 'system' || Number(m.IsDeleted ?? 0) === 1) return '';
    const other = reads.find((r) => r.UserID !== myID);
    return other && other.LastReadMessageID >= m.MessageID ? 'read' : 'sent';
};

/** The reactions under a bubble: each emoji with its count and whether one of them is mine. */
export const reactionSummary = (m: ChatMessage, myID: number): Array<{ emoji: string; count: number; mine: boolean }> => {
    const by = new Map<string, { count: number; mine: boolean }>();
    for (const r of m.Reactions ?? []) {
        const x = by.get(r.Emoji) ?? { count: 0, mine: false };
        by.set(r.Emoji, { count: x.count + 1, mine: x.mine || r.UserID === myID });
    }
    return [...by.entries()].map(([emoji, x]) => ({ emoji, ...x }));
};
export const myReaction = (m: ChatMessage, myID: number): string => (m.Reactions ?? []).find((r) => r.UserID === myID)?.Emoji ?? '';

// ---- polls ----------------------------------------------------------------------------------------------------------------

export interface PollTallyRow { OptionID: number; Text: string; Count: number; Percent: number; VoterIDs: number[]; Mine: boolean }

export const pollTally = (poll: ChatPoll, myID: number): { rows: PollTallyRow[]; voters: number } => {
    const voters = new Set<number>();
    poll.Options.forEach((o) => o.VoterIDs.forEach((v) => voters.add(v)));
    const n = voters.size;
    return {
        voters: n,
        rows: poll.Options.map((o) => ({
            OptionID: o.OptionID, Text: o.Text ?? '…', Count: o.VoterIDs.length,
            Percent: n > 0 ? Math.round((o.VoterIDs.length * 100) / n) : 0, VoterIDs: o.VoterIDs, Mine: o.VoterIDs.includes(myID),
        })),
    };
};
export const myChoice = (poll: ChatPoll, myID: number): number[] => poll.Options.filter((o) => o.VoterIDs.includes(myID)).map((o) => o.OptionID);
/** The whole choice after tapping an option: single = that one (again = take it back), multiple = toggle. */
export const nextChoice = (poll: ChatPoll, current: number[], optionID: number): number[] => {
    if (Number(poll.IsMultiple) === 1) return current.includes(optionID) ? current.filter((x) => x !== optionID) : [...current, optionID];
    return current.length === 1 && current[0] === optionID ? [] : [optionID];
};
export const pollIsOpen = (poll: ChatPoll, now: Date = new Date()): boolean => {
    if (Number(poll.IsOpen) !== 1 || poll.ClosedAt) return false;
    const closeAt = toDate(poll.CloseAt);
    return !closeAt || closeAt.getTime() > now.getTime();
};
/** Two to ten different, non-empty options (the API's rule; case and spaces ignored). */
export const pollOptionsValid = (options: string[]): boolean => {
    const clean = options.map((o) => o.trim()).filter((o) => o !== '');
    const distinct = new Set(clean.map((o) => o.toLowerCase()));
    return clean.length >= POLL_MIN_OPTIONS && clean.length <= POLL_MAX_OPTIONS && distinct.size === clean.length && clean.every((o) => o.length <= CHAT_LIMITS.pollOption);
};

// ---- names (rule 5: a name and why, never a contact) ---------------------------------------------------------------------

/** The i18n key of a conversation kind's own name (staff / board have no title of their own). */
export const KIND_KEY: Record<string, string> = {
    group: 'app:chat.kind.group', parents: 'app:chat.kind.parents', staff: 'app:chat.kind.staff', board: 'app:chat.kind.board',
    custom: 'app:chat.kind.custom', direct: 'app:chat.kind.direct', player: 'app:chat.kind.player',
};
export const ROLE_KEY: Record<string, string> = {
    president: 'app:chat.role.president', treasurer: 'app:chat.role.treasurer', secretary: 'app:chat.role.secretary',
    coach: 'app:chat.role.coach', team_manager: 'app:chat.role.team_manager',
};
export const RELATION_KEY: Record<string, string> = {
    mother: 'app:chat.relation.mother', father: 'app:chat.relation.father', legal_guardian: 'app:chat.relation.legal_guardian',
    grandmother: 'app:chat.relation.other', grandfather: 'app:chat.relation.other', other: 'app:chat.relation.other',
};

type Tr = (key: string, options?: Record<string, unknown>) => string;

/** What a conversation is called on the list and in the header. */
export const conversationTitle = (c: Pick<ChatConversation, 'Kind' | 'DisplayName' | 'Title'>, t: Tr): string => {
    if (c.Kind === 'staff') return t('app:chat.kind.staff');
    if (c.Kind === 'board') return t('app:chat.kind.board');
    if (c.Kind === 'parents') return t('app:chat.parentsOf', { group: c.DisplayName || c.Title });
    if (c.Kind === 'player') return t('app:chat.playerAndParents', { name: c.DisplayName });
    return c.DisplayName || c.Title || t('app:chat.conversation');
};

/** "Ana Horvat · mama · Luka", "Toni Trener · trener" -- the person and why they are in it (rule 5). */
export const memberLabel = (m: ChatMember, t: Tr): string => {
    const roles = String(m.Roles ?? '').split(',').filter(Boolean).map((r) => (ROLE_KEY[r] ? t(ROLE_KEY[r]) : r));
    const parts: string[] = [];
    if (roles.length > 0) parts.push(roles.join(', '));
    if (m.Standing === 'guardian' || m.Standing === 'parent') {
        const rel = m.Relation ? t(RELATION_KEY[m.Relation] ?? 'app:chat.relation.other') : t('app:chat.relation.parent');
        parts.push(m.Children ? `${rel} · ${m.Children}` : rel);
    }
    if (m.Standing === 'player') parts.push(t('app:chat.standing.player'));
    return parts.join(' · ');
};
