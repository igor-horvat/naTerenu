/**
 * Poruke' words and states (task 54; docs/LAYOUT-ONE-HAND.md §2 "Poruke", §7.1 found 3 and 4), pure so they can be tested:
 * what a conversation's row says (the flags in words, the last line, the unread count with its words), a system line in
 * words (`chat.sys*`: raw keys on screen until task 54, they were in no locale), a message's one-line preview, the reactions
 * under a bubble as text, who is still typing and when the next "… piše" goes, the Koji klub? choices.
 *
 * Nothing here decides who sees what: the list is what the API says I am in (rule 9), a row only says what arrived.
 */
import type { ChatConversation, ChatMessage } from '@library/services/chatService';
import { conversationTitle, parseSystem, reactionSummary } from '../screens/MessagesScreen/messagesModel';

type Tr = (key: string, options?: Record<string, unknown>) => string;

// ---- a system line (the procs write 'created', 'renamed:<title>', 'added:<names>', 'removed:<names>', 'left') --------------

/**
 * Every key a system line may use, written out whole (bin/CheckI18nCodeKeys.sh reads them), [someone else's, mine]. The
 * "mine" ones say "vi" and take no {{who}}.
 */
export const SYSTEM_KEYS = {
    created: ['chat.sysCreated', 'chat.sysCreatedMe'],
    renamed: ['chat.sysRenamed', 'chat.sysRenamedMe'],
    added: ['chat.sysAdded', 'chat.sysAddedMe'],
    removed: ['chat.sysRemoved', 'chat.sysRemovedMe'],
    left: ['chat.sysLeft', 'chat.sysLeftMe'],
} as const;

/** The variables systemText hands each event's texts. */
export const SYSTEM_VARS: Record<keyof typeof SYSTEM_KEYS, readonly string[]> = {
    created: ['who'],
    renamed: ['who', 'title'],
    added: ['who', 'names'],
    removed: ['who', 'names'],
    left: ['who'],
};

/** What a system line says ("Iva Trenerica dodaje u razgovor: Dino Marić"); '' for an event this app does not know. */
export const systemText = (m: Pick<ChatMessage, 'FromUserID' | 'FromName' | 'Body'>, myID: number, t: Tr): string => {
    const e = parseSystem(String(m.Body ?? ''));
    if (e.event === 'unknown') return '';
    const [other, mine] = SYSTEM_KEYS[e.event];
    const vars: Record<string, string> = { who: m.FromName || t('chat.someone') };
    if (e.event === 'renamed') vars.title = e.title;
    if (e.event === 'added' || e.event === 'removed') vars.names = e.names;
    return t(m.FromUserID === myID ? mine : other, vars);
};

/** One line about a message: the reply bar, a quote, the list's last message, the message's page. */
export const previewText = (kind: string | null | undefined, body: string | null | undefined, isDeleted: boolean, t: Tr): string => {
    if (isDeleted) return t('chat.deleted');
    if (body === null) return t('chat.unreadable');
    const text = String(body ?? '').replace(/\s+/g, ' ').trim();
    switch (kind) {
        case 'photos': return `📷 ${text || t('chat.photo')}`;
        case 'poll': return `📊 ${text}`;
        default: return text;
    }
};

/** The message on its page (task 54): a text in full (never cut to one line), the rest as their preview. */
export const messageText = (m: Pick<ChatMessage, 'Kind' | 'Body' | 'IsDeleted'>, t: Tr): string => {
    const deleted = Number(m.IsDeleted ?? 0) === 1;
    if (deleted || m.Body === null || m.Kind !== 'text') return previewText(m.Kind, m.Body, deleted, t);
    return String(m.Body ?? '');
};

// ---- a conversation's row --------------------------------------------------------------------------------------------------

/** The list's second line: who wrote the last message and what ("Vi: …", "Ana: …", a system line in words). */
export const lastLine = (c: ChatConversation, myID: number, t: Tr): string | null => {
    if (!c.LastMessageID) return null;
    if (c.LastKind === 'system') {
        return systemText({ FromUserID: c.LastFromUserID, FromName: c.LastFromName ?? '', Body: c.LastBody }, myID, t) || null;
    }
    const text = previewText(c.LastKind, c.LastBody, Number(c.LastIsDeleted ?? 0) === 1, t);
    if (c.LastFromUserID === myID) return `${t('chat.you')}: ${text}`;
    return c.Kind === 'direct' || !c.LastFromName ? text : `${c.LastFromName}: ${text}`;
};

export interface ConversationRowView {
    title: string;
    /** "🔕 utišan · 🔒 samo čitanje · NK Primjer · Ana: …" -- the flags in words first, then the club, then the last message. */
    line: string | null;
    /** Bold while unread (Row's `strong`); its word is the badge's. */
    strong: boolean;
    /** The unread count as a badge, with its words for VoiceOver ("nepročitano: 3"); grey when muted (it still counts). */
    badge: { count: number; label: string; muted: boolean } | null;
}

/** A conversation as a Row (§2: the title bold while unread, "🔕 utišan" and "🔒 samo čitanje" in words, the count a badge). */
export const conversationRow = (c: ChatConversation, myID: number, showClub: boolean, t: Tr): ConversationRowView => {
    const muted = Number(c.IsMuted ?? 0) === 1;
    const unread = Number(c.UnreadCount ?? 0);
    const line = [
        muted ? t('chat.mutedWord') : '',
        Number(c.Closed) === 1 ? t('chat.readOnlyWord') : '',
        showClub ? c.ClubName : '',
        lastLine(c, myID, t) ?? '',
    ].filter(Boolean).join(' · ');
    return {
        title: conversationTitle(c, t),
        line: line || null,
        strong: unread > 0,
        badge: unread > 0 ? { count: unread, label: t('chat.unreadCount', { n: unread }), muted } : null,
    };
};

/** "Razgovori (n)": the conversations with something unread that are not muted (as before). */
export const unreadChats = (rows: ChatConversation[]): number =>
    rows.reduce((n, c) => n + (Number(c.UnreadCount) > 0 && Number(c.IsMuted ?? 0) !== 1 ? 1 : 0), 0);

/**
 * What the Razgovori list draws besides its rows (§7.1 found 4: a failed read said "Još nema razgovora." under the error and
 * had no retry): a failed read is a "Pokušajte ponovno" row (above the rows a later re-read left, if any); the spinner only
 * on the first read; the empty text only when the read came back with nothing.
 */
export const listState = (loading: boolean, failed: boolean, count: number): { failed: boolean; spinner: boolean; empty: boolean } => ({
    failed,
    spinner: loading && !failed && count === 0,
    empty: !loading && !failed && count === 0,
});

// ---- Klub: Svi klubovi -> Koji klub? ("Moje" with several clubs) -------------------------------------------------------

export interface ClubChoice { ClubID: number; label: string }

/** Svi klubovi first (0), then each club by name, as the chips were. */
export const clubChoices = (clubs: Array<{ ClubID: number; ShortName: string }>, t: Tr): ClubChoice[] =>
    [{ ClubID: 0, label: t('chat.allClubs') }, ...clubs.map((c) => ({ ClubID: c.ClubID, label: c.ShortName }))];

/** The row's title, "Klub: Svi klubovi" / "Klub: NK Primjer". */
export const clubRowTitle = (clubFilter: number, clubs: Array<{ ClubID: number; ShortName: string }>, t: Tr): string =>
    t('chat.clubRow', { club: clubs.find((c) => c.ClubID === clubFilter)?.ShortName ?? t('chat.allClubs') });

// ---- under a bubble ----------------------------------------------------------------------------------------------------------

/** The reactions as text, "👍 3 · ❤️ 1 · i vi" (§2: no chips; they change on the message's page); null with none. */
export const reactionsLine = (m: ChatMessage, myID: number, t: Tr): { text: string; said: string } | null => {
    if (Number(m.IsDeleted ?? 0) === 1) return null;
    const summary = reactionSummary(m, myID);
    if (summary.length === 0) return null;
    const parts = summary.map((r) => `${r.emoji} ${r.count}`);
    if (summary.some((r) => r.mine)) parts.push(t('chat.reactionsYou'));
    const text = parts.join(' · ');
    return { text, said: t('chat.reactionsSaid', { list: text }) };
};

// ---- "… piše" (the socket's 'conversation:typing'; useChatStore keeps user -> until, 4 s on) -----------------------------

/** Who is typing now: the ones whose 4 s have not run out. */
export const typingNow = (typing: Record<number, number>, now: number): number[] =>
    Object.entries(typing).filter(([, until]) => until > now).map(([u]) => Number(u));

/** In how many ms the next one stops (the thread re-draws then, so the line goes: §7.1 found 4); null when nobody types. */
export const typingEndsIn = (typing: Record<number, number>, now: number): number | null => {
    const left = Object.values(typing).filter((until) => until > now).map((until) => until - now);
    return left.length > 0 ? Math.min(...left) : null;
};
