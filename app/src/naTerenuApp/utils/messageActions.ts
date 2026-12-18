/**
 * The message's page (task 54; docs/LAYOUT-ONE-HAND.md §2 "A conversation", §6 14–16, §7.1 found 1 and 2), pure so it can be
 * tested: which rows a message offers, in which order, and what each one asks. A tap on a bubble opens it (the long press
 * still does: R13), so nothing in the chat is behind a gesture any more; it replaces the long-press sheet.
 *
 * WHO SEES EACH ROW IS EXACTLY TODAY'S RULE (screens/MessagesScreen/messagesModel.ts and the conversation's `my.WriteCode`;
 * the API decides every one of them again): Reakcija while the conversation may be written and the message is there, Odgovori
 * the same but only once the view says so, Kopiraj a message with text, Zatvori anketu my open poll, Prijavi poruku somebody
 * else's message that is there (rule 7, everybody), Obriši za mene always, Obriši za sve mine for 24 hours (rule 8: the copy
 * is kept where minors are, and the question says so). A chat poll's vote is offered only while the conversation may be
 * written (§2: the options were tappable in a read-only one and the API refused).
 */
import { CHAT_REACTIONS, REPORT_REASONS, type ChatMessage, type ChatPoll, type ReportReason } from '@library/services/chatService';
import { canCopy, canDeleteForEveryone, canReply, canReport, myReaction, pollIsOpen } from '../screens/MessagesScreen/messagesModel';

/** The rows of the message's page, in §2's order. */
export const MESSAGE_ACTIONS = ['react', 'reply', 'copy', 'closePoll', 'report', 'deleteMe', 'deleteAll'] as const;
export type MessageAction = (typeof MESSAGE_ACTIONS)[number];

/**
 * The conversation's `my.WriteCode` as the thread has it: a number once the view came, null before (or when it failed).
 * 0 = I may write.
 */
export type WriteCode = number | null;

/**
 * May I react or vote? Today's sheet: `Number(view?.my.WriteCode ?? 0) === 0` -- with no view yet the reactions were offered,
 * as the composer is (it shows unless the view says the conversation is read only).
 */
export const mayReact = (writeCode: WriteCode): boolean => (writeCode ?? 0) === 0;

/** May I reply? Today's sheet: `Number(view?.my.WriteCode ?? 1) === 0` -- only once the view says so. */
export const mayReply = (writeCode: WriteCode): boolean => writeCode === 0;

/** Which rows the message's page shows, in order (today's sheet, plus Reakcija as a row where the picker was). */
export const messageActions = (m: ChatMessage, myID: number, writeCode: WriteCode, now: Date = new Date()): MessageAction[] => {
    const shown: Record<MessageAction, boolean> = {
        react: canReply(m) && mayReact(writeCode),
        reply: canReply(m) && mayReply(writeCode),
        copy: canCopy(m),
        closePoll: m.Kind === 'poll' && m.FromUserID === myID && !!m.Poll && pollIsOpen(m.Poll, now),
        report: canReport(m, myID),
        deleteMe: true,
        deleteAll: canDeleteForEveryone(m, myID, now),
    };
    return MESSAGE_ACTIONS.filter((a) => shown[a]);
};

/** Each row's glyph, words and testID (the sheet's `sheet-<key>` kept on the row that does the same; Reakcija is new). */
export const ACTION_ROW: Record<MessageAction, { icon: string; labelKey: string; testID: string; danger: boolean }> = {
    react: { icon: '🙂', labelKey: 'chat.react', testID: 'sheet-react', danger: false },
    reply: { icon: '↩️', labelKey: 'chat.reply', testID: 'sheet-reply', danger: false },
    copy: { icon: '📋', labelKey: 'chat.copy', testID: 'sheet-copy', danger: false },
    closePoll: { icon: '🔒', labelKey: 'chat.pollClose', testID: 'sheet-closePoll', danger: true },
    report: { icon: '🚩', labelKey: 'chat.report', testID: 'sheet-report', danger: false },
    deleteMe: { icon: '🗑️', labelKey: 'chat.deleteForMe', testID: 'sheet-deleteMe', danger: true },
    deleteAll: { icon: '🚫', labelKey: 'chat.deleteForEveryone', testID: 'sheet-deleteAll', danger: true },
};

// ---- Reakcija -> the eight -------------------------------------------------------------------------------------------------

/** The eight as Choice buttons, mine chosen (one per person, as the API keeps it). */
export const reactionChoices = (m: ChatMessage, myID: number): Array<{ emoji: string; chosen: boolean }> => {
    const mine = myReaction(m, myID);
    return CHAT_REACTIONS.map((emoji) => ({ emoji, chosen: emoji === mine }));
};

/** What a tap sends: another emoji becomes mine; mine again takes it back ('' = none), as the chips and the sheet did. */
export const reactionAfter = (m: ChatMessage, myID: number, emoji: string): string => (myReaction(m, myID) === emoji ? '' : emoji);

// ---- a chat poll --------------------------------------------------------------------------------------------------------------

/** Its options take a vote while it is open AND the conversation may be written (today the API refused a read-only one). */
export const pollOffered = (poll: ChatPoll, writeCode: WriteCode, now: Date = new Date()): boolean => pollIsOpen(poll, now) && mayReact(writeCode);

// ---- the page's levels and the questions it asks -----------------------------------------------------------------------------

/**
 * Where the message's page is: its rows ('actions'), Reakcija's eight, Zašto prijavljujete poruku? and then its question, or
 * one of the questions a row asks (each a level over the rows, so Back, the edge swipe, Android back, Esc and VoiceOver's Z
 * go back one).
 */
export type MessageStep = 'actions' | 'react' | 'reportWhy' | 'reportAsk' | 'closePoll' | 'deleteMe' | 'deleteAll';

/** Where a row leads; null = it acts at once and the thread comes back (Odgovori, Kopiraj). */
export const stepOf = (a: MessageAction): MessageStep | null => {
    switch (a) {
        case 'react': return 'react';
        case 'report': return 'reportWhy';
        case 'closePoll': case 'deleteMe': case 'deleteAll': return a;
        default: return null;
    }
};

/** One level back; null = the thread. */
export const stepBack = (s: MessageStep): MessageStep | null => {
    if (s === 'actions') return null;
    if (s === 'reportAsk') return 'reportWhy';
    return 'actions';
};

/** The levels drawn, bottom first: ['actions', 'reportWhy', 'reportAsk']. */
export const levelsOf = (s: MessageStep): MessageStep[] => {
    const out: MessageStep[] = [];
    for (let x: MessageStep | null = s; x; x = stepBack(x)) out.unshift(x);
    return out;
};

/** The four reasons, as the sheet had them (`sheet-<reason>`). */
export const REPORT_CHOICES: readonly ReportReason[] = REPORT_REASONS;

export type AskKind = 'closePoll' | 'deleteMe' | 'deleteAll' | 'reportAsk' | 'discard';

/**
 * A question asked on the page (R12): today's alert's words, written out (bin/CheckI18nCodeKeys.sh reads them). Delete for
 * everyone says the 90-day copy where the conversation has minors (`HasMinors` of the view; without the view, as before, the
 * plain sentence). The report's question is new (§6, 15: the reason sent at once); so is the draft's (§7.1 found 2).
 */
export const askOf = (kind: AskKind, hasMinors: boolean): { question: string; body: string; action: string } => {
    switch (kind) {
        case 'closePoll': return { question: 'chat.pollClose', body: 'chat.pollCloseConfirm', action: 'chat.pollClose' };
        case 'deleteMe': return { question: 'chat.deleteForMe', body: 'chat.deleteForMeConfirm', action: 'chat.delete' };
        case 'deleteAll': return {
            question: 'chat.deleteForEveryone',
            body: hasMinors ? 'chat.deleteForEveryoneKept' : 'chat.deleteForEveryoneConfirm',
            action: 'chat.delete',
        };
        case 'reportAsk': return { question: 'chat.reportAskTitle', body: 'chat.reportAskBody', action: 'chat.reportSend' };
        case 'discard': return { question: 'chat.discardTitle', body: 'chat.discardBody', action: 'chat.discardOk' };
    }
};

// ---- the composer's draft ----------------------------------------------------------------------------------------------------

/** Something would be lost: a text or a picked photo (the restart's hold reads the same, Composer's useHoldRestart). */
export const draftWaiting = (draft: string, staged: number): boolean => draft.trim() !== '' || staged > 0;

/** ‹ Natrag (the swipe, Android back, Esc, VoiceOver's Z) on a thread: asks "Odbaciti poruku?" with a draft, else leaves. */
export const threadBack = (draft: string, staged: number): 'ask' | 'leave' => (draftWaiting(draft, staged) ? 'ask' : 'leave');
