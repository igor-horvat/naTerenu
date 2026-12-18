import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { CHAT_REACTIONS, type ChatMessage, type ChatPoll } from '@library/services/chatService';
import {
    ACTION_ROW, MESSAGE_ACTIONS, REPORT_CHOICES, askOf, draftWaiting, levelsOf, mayReact, mayReply, messageActions, pollOffered,
    reactionAfter, reactionChoices, stepBack, stepOf, threadBack, type AskKind, type MessageAction,
} from '../messageActions';

/**
 * Task 54 (docs/LAYOUT-ONE-HAND.md §2 "A conversation", §6 14–16, §7.1 found 1 and 2): the message's page, from
 * utils/messageActions.ts. A tap on a bubble opens it (every action was behind a 350 ms long press, which the web hardly has);
 * the long press still does. EACH ROW SHOWS TO EXACTLY WHOM TODAY'S SHEET SHOWED IT (messagesModel.ts' rules and the
 * conversation's `my.WriteCode`, written out below from the sheet's code as it was on 2026-12-08); the reactions and a chat
 * poll's votes only while the conversation may be written. The report asks before it sends; leaving with a draft asks.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');

const ME = 7;
const NOW = new Date('2026-12-08T18:00:00.000Z');
const HOURS_AGO = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString();
const poll = (p: Partial<ChatPoll> = {}): ChatPoll => ({
    PollID: 5, IsMultiple: 0, CloseAt: null, ClosedAt: null, IsOpen: 1,
    Options: [{ OptionID: 1, Text: 'Da', VoterIDs: [ME] }, { OptionID: 2, Text: 'Ne', VoterIDs: [] }], ...p,
});
const msg = (p: Partial<ChatMessage> = {}): ChatMessage => ({
    MessageID: 11, ConversationID: 3, FromUserID: 9, FromName: 'Ana Horvat', Kind: 'text', Body: 'Trening sutra', SentAt: HOURS_AGO(1), ...p,
});

/**
 * Today's sheet (screens/MessagesScreen/index.tsx `messageActions` and the ActionSheet's reaction picker, until task 54),
 * with `view` null standing for "the view did not come": the picker when `canReply(m) && Number(view?.my.WriteCode ?? 0) ===
 * 0`, Odgovori when `canReply(m) && Number(view?.my.WriteCode ?? 1) === 0`, then Kopiraj, Zatvori anketu, Prijavi, Obriši za
 * mene (always), Obriši za sve.
 */
const CASES: Array<[string, ChatMessage, number | null, MessageAction[]]> = [
    ['somebody\'s text, may write', msg(), 0, ['react', 'reply', 'copy', 'report', 'deleteMe']],
    ['my text, an hour old', msg({ FromUserID: ME }), 0, ['react', 'reply', 'copy', 'deleteMe', 'deleteAll']],
    ['my text, 25 hours old: no Obriši za sve', msg({ FromUserID: ME, SentAt: HOURS_AGO(25) }), 0, ['react', 'reply', 'copy', 'deleteMe']],
    ['somebody\'s text, read only (117802)', msg(), 117802, ['copy', 'report', 'deleteMe']],
    ['my text, a paused club (117004)', msg({ FromUserID: ME }), 117004, ['copy', 'deleteMe', 'deleteAll']],
    ['somebody\'s text, the view not there: the reactions as before, no reply', msg(), null, ['react', 'copy', 'report', 'deleteMe']],
    ['a deleted message: only for me', msg({ IsDeleted: 1, Body: '' }), 0, ['deleteMe']],
    ['my deleted message: only for me', msg({ FromUserID: ME, IsDeleted: 1, Body: '' }), 0, ['deleteMe']],
    ['an unreadable one: report it, delete it for me', msg({ Body: null }), 0, ['report', 'deleteMe']],
    ['photos without a caption: nothing to copy', msg({ Kind: 'photos', Body: '', Photos: [{ PhotoID: 1, SortOrder: 0 }] }), 0, ['react', 'reply', 'report', 'deleteMe']],
    ['my open poll', msg({ FromUserID: ME, Kind: 'poll', Body: 'Tko dolazi?', Poll: poll() }), 0, ['react', 'reply', 'copy', 'closePoll', 'deleteMe', 'deleteAll']],
    ['my open poll, read only: Zatvori anketu stays (it never read WriteCode)', msg({ FromUserID: ME, Kind: 'poll', Body: 'Tko dolazi?', Poll: poll() }), 117802, ['copy', 'closePoll', 'deleteMe', 'deleteAll']],
    ['my closed poll', msg({ FromUserID: ME, Kind: 'poll', Body: 'Tko dolazi?', Poll: poll({ IsOpen: 0, ClosedAt: HOURS_AGO(1) }) }), 0, ['react', 'reply', 'copy', 'deleteMe', 'deleteAll']],
    ['my poll past its CloseAt', msg({ FromUserID: ME, Kind: 'poll', Body: 'Tko dolazi?', Poll: poll({ CloseAt: HOURS_AGO(1) }) }), 0, ['react', 'reply', 'copy', 'deleteMe', 'deleteAll']],
    ['somebody\'s open poll: never Zatvori anketu', msg({ Kind: 'poll', Body: 'Tko dolazi?', Poll: poll() }), 0, ['react', 'reply', 'copy', 'report', 'deleteMe']],
    ['a system line (never a bubble)', msg({ Kind: 'system', Body: 'created' }), 0, ['deleteMe']],
];

describe('the message\'s page: each row for exactly whom today\'s sheet showed it', () => {
    for (const [name, m, writeCode, want] of CASES) {
        it(name, () => assert.deepEqual(messageActions(m, ME, writeCode, NOW), want));
    }
    it('in §2\'s order: Reakcija, Odgovori, Kopiraj, Zatvori anketu, Prijavi poruku, Obriši za mene, Obriši za sve', () => {
        assert.deepEqual([...MESSAGE_ACTIONS], ['react', 'reply', 'copy', 'closePoll', 'report', 'deleteMe', 'deleteAll']);
    });
    it('the write code as today read it: reactions with no view yet (as the composer), a reply only once the view says 0', () => {
        assert.equal(mayReact(null), true);
        assert.equal(mayReact(0), true);
        assert.equal(mayReact(117802), false);
        assert.equal(mayReply(null), false);
        assert.equal(mayReply(0), true);
        assert.equal(mayReply(117806), false);
    });
    it('the screen asks the rule with the view\'s WriteCode, or null before it came', () => {
        const src = code('screens/MessagesScreen/index.tsx');
        assert.match(src, /const writeCode = view \? Number\(view\.my\.WriteCode \?\? 0\) : null;/);
        assert.match(src, /messageActions\(m, myID, writeCode\)\.map\(\(a\) =>/);
        // The read-only notice replaces the composer, as before (the API's sentence).
        assert.match(src, /\{view && writeCode !== 0 \? \(\s*<View style=\{styles\.notice\} testID="chat-readonly"><Text style=\{styles\.noticeText\}>\{t\(`errorcode\.\$\{String\(writeCode\)\}`\)\}/);
    });
});

describe('each row: its glyph, its words, its testID (the sheet\'s kept on the row that does the same)', () => {
    it('sheet-reply, sheet-copy, sheet-closePoll, sheet-report, sheet-deleteMe, sheet-deleteAll; Reakcija sheet-react', () => {
        assert.deepEqual(Object.fromEntries(MESSAGE_ACTIONS.map((a) => [a, ACTION_ROW[a].testID])), {
            react: 'sheet-react', reply: 'sheet-reply', copy: 'sheet-copy', closePoll: 'sheet-closePoll', report: 'sheet-report',
            deleteMe: 'sheet-deleteMe', deleteAll: 'sheet-deleteAll',
        });
    });
    it('the words are the sheet\'s (and "Reakcija"), in HR and EN; the ones that delete or close in the danger look', () => {
        for (const a of MESSAGE_ACTIONS) for (const loc of [HR, EN]) assert.equal(typeof lookup(loc, ACTION_ROW[a].labelKey), 'string', a);
        assert.equal(lookup(HR, ACTION_ROW.report.labelKey), 'Prijavi poruku');
        assert.equal(lookup(HR, ACTION_ROW.react.labelKey), 'Reakcija');
        assert.deepEqual(MESSAGE_ACTIONS.filter((a) => ACTION_ROW[a].danger), ['closePoll', 'deleteMe', 'deleteAll']);
    });
    it('where each leads: Odgovori and Kopiraj act at once, the rest open their page or question', () => {
        assert.deepEqual(MESSAGE_ACTIONS.map(stepOf), ['react', null, null, 'closePoll', 'reportWhy', 'deleteMe', 'deleteAll']);
    });
});

describe('Reakcija: the eight as Choice buttons, mine chosen and said', () => {
    it('one per person: mine chosen; another becomes mine; mine again takes it back', () => {
        const m = msg({ Reactions: [{ UserID: ME, Emoji: '❤️' }, { UserID: 2, Emoji: '👍' }] });
        const choices = reactionChoices(m, ME);
        assert.deepEqual(choices.map((c) => c.emoji), [...CHAT_REACTIONS]);
        assert.deepEqual(choices.filter((c) => c.chosen).map((c) => c.emoji), ['❤️']);
        assert.equal(reactionAfter(m, ME, '👍'), '👍');
        assert.equal(reactionAfter(m, ME, '❤️'), '');
        assert.deepEqual(reactionChoices(msg(), ME).filter((c) => c.chosen), []);
    });
    it('the choices keep `chat-react-<emoji>`; the chosen one says "Vaša reakcija" in words', () => {
        const src = code('screens/MessagesScreen/index.tsx');
        assert.match(src, /testID=\{`chat-react-\$\{r\.emoji\}`\}/);
        assert.match(src, /line=\{r\.chosen \? t\('chat\.reactionYours'\) : null\} chosen=\{r\.chosen\}/);
    });
});

describe('a chat poll: votes offered only while it is open and the conversation may be written (§2)', () => {
    it('open and writable yes; closed, past its time or read only no; before the view came yes (the composer shows too)', () => {
        assert.equal(pollOffered(poll(), 0, NOW), true);
        assert.equal(pollOffered(poll(), null, NOW), true);
        assert.equal(pollOffered(poll(), 117802, NOW), false);
        assert.equal(pollOffered(poll({ IsOpen: 0 }), 0, NOW), false);
        assert.equal(pollOffered(poll({ CloseAt: HOURS_AGO(1) }), 0, NOW), false);
    });
    it('the options are chosen Rows (56 pt) that vote at once, a second tap on my single choice takes it back; "Anketa: savjetodavno" on it', () => {
        const bubble = code('screens/MessagesScreen/MessageBubble.tsx');
        assert.match(bubble, /offered=\{pollOffered\(m\.Poll, writeCode\)\}/);
        assert.match(bubble, /chosen=\{r\.Mine\}\s+disabled=\{!offered\}\s+onPress=\{\(\) => onVote\(poll, nextChoice\(poll, myChoice\(poll, myID\), r\.OptionID\)\)\}/);
        assert.match(bubble, /testID=\{`chat-poll-option-\$\{r\.OptionID\}`\}/);
        assert.match(bubble, /testID="chat-poll-notice">\{t\('polls\.notice'\)\}/);
        assert.doesNotMatch(bubble, /pollOption\b|cardButton/);
    });
});

describe('the questions on the page (R12): today\'s words; the report asks now (§6 15); a draft asks (§7.1 found 2)', () => {
    it('Zatvori anketu, Obriši za mene and Obriši za sve with the alerts\' words; the 90-day sentence where minors are', () => {
        assert.deepEqual(askOf('closePoll', false), { question: 'chat.pollClose', body: 'chat.pollCloseConfirm', action: 'chat.pollClose' });
        assert.deepEqual(askOf('deleteMe', true), { question: 'chat.deleteForMe', body: 'chat.deleteForMeConfirm', action: 'chat.delete' });
        assert.deepEqual(askOf('deleteAll', false), { question: 'chat.deleteForEveryone', body: 'chat.deleteForEveryoneConfirm', action: 'chat.delete' });
        assert.deepEqual(askOf('deleteAll', true), { question: 'chat.deleteForEveryone', body: 'chat.deleteForEveryoneKept', action: 'chat.delete' });
        assert.match(lookup(HR, 'chat.deleteForEveryoneKept') as string, /kopija se čuva 90 dana za osobu za zaštitu djece/);
    });
    it('the report: "Prijaviti poruku?" · who gets it · Odustani · Prijavi; the draft: "Odbaciti poruku?" · Odbaci', () => {
        const words = (k: AskKind, loc: Record<string, unknown>) => Object.values(askOf(k, false)).map((key) => lookup(loc, key));
        assert.deepEqual(words('reportAsk', HR), ['Prijaviti poruku?', 'Prijava ide osobi za zaštitu djece u klubu i predsjedniku. Poruka je sačuvana i ako je pošiljatelj obriše.', 'Prijavi']);
        assert.deepEqual(words('discard', HR), ['Odbaciti poruku?', 'Poruka koju ste započeli neće se poslati.', 'Odbaci']);
        for (const k of ['closePoll', 'deleteMe', 'deleteAll', 'reportAsk', 'discard'] as const) {
            for (const loc of [HR, EN]) for (const w of words(k, loc)) assert.equal(typeof w, 'string', k);
        }
    });
    it('the four reasons as they were (`sheet-<reason>`), then the question; nothing is sent on the reason', () => {
        assert.deepEqual([...REPORT_CHOICES], ['bullying', 'inappropriate', 'contact', 'other']);
        const src = code('screens/MessagesScreen/index.tsx');
        assert.match(src, /testID=\{`sheet-\$\{r\}`\}/);
        assert.match(src, /onPress=\{\(\) => \{ setPageError\(null\); setMsgPage\(\(p\) => \(p \? \{ \.\.\.p, step: 'reportAsk', reason: r \} : p\)\); \}\}/);
        assert.match(src, /case 'reportAsk':\s+return askLevel\('reportAsk', back\.onPress, \(\) => answer\(m, 'reportAsk'\), 'chat-report-ask', 'chat-report-send'\);/);
        // What the alert's OK closed is a line on the thread now (no tap): `chat-reported`, the same words.
        assert.match(src, /void runAsk\(\(\) => chat\.reportMessage\(m\.MessageID, reason\), \(\) => setReported\(true\)\);/);
        assert.match(src, /testID="chat-reported">\s*<Text style=\{styles\.reportedTitle\}>✓ \{t\('chat\.reportedTitle'\)\}<\/Text>\s*<Text style=\{styles\.reportedBody\}>\{t\('chat\.reportedBody'\)\}<\/Text>/);
        assert.doesNotMatch(src, /appAlert\(t\('chat\.reportedTitle'\)/);
    });
});

describe('the levels: Back, the swipe, Android back, Esc and VoiceOver\'s Z go back one', () => {
    it('one step at a time to the thread', () => {
        assert.deepEqual(levelsOf('actions'), ['actions']);
        assert.deepEqual(levelsOf('react'), ['actions', 'react']);
        assert.deepEqual(levelsOf('reportAsk'), ['actions', 'reportWhy', 'reportAsk']);
        assert.deepEqual(levelsOf('deleteAll'), ['actions', 'deleteAll']);
        assert.equal(stepBack('actions'), null);
        assert.equal(stepBack('reportAsk'), 'reportWhy');
        assert.equal(stepBack('closePoll'), 'actions');
    });
});

describe('a tap on a bubble opens the message\'s page; the long press stays (R13; §7.1 found 1)', () => {
    it('the bubble: onPress and onLongPress both open it; a poll\'s options and the photos keep the long press', () => {
        const bubble = code('screens/MessagesScreen/MessageBubble.tsx');
        assert.match(bubble, /onPress=\{\(\) => onOpen\(m\)\}\s+onLongPress=\{\(\) => onOpen\(m\)\}\s+delayLongPress=\{350\}\s+accessibilityRole="button"\s+accessibilityHint=\{t\('chat\.tapHint'\)\}\s+testID=\{`chat-bubble-\$\{m\.MessageID\}`\}/);
        assert.match(bubble, /<Photos m=\{m\} onOpen=\{onOpenPhotos\} onLongPress=\{onOpen\} styles=\{styles\} \/>/);
        assert.match(code('screens/MessagesScreen/index.tsx'), /onOpen=\{openMessage\}/);
    });
    it('no sheet is left (the attach sheet is a page of three rows with the sheet\'s testIDs)', () => {
        const src = code('screens/MessagesScreen/index.tsx');
        assert.doesNotMatch(src + code('screens/MessagesScreen/Composer.tsx'), /ActionSheet|<Modal/);
        for (const id of ['sheet-camera', 'sheet-gallery', 'sheet-poll']) assert.match(src, new RegExp(`testID="${id}"`));
    });
    it('e2eTask18ui reports from a tap and answers the new question (the hold it dispatched is gone)', () => {
        const script = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask18ui.sh'), 'utf8');
        assert.match(script, /\$\(c "chat-bubble-\$MB"\),\$\(w sheet-report 10000\),\$\(c sheet-report\),\$\(w sheet-inappropriate 10000\),\$\(c sheet-inappropriate\),\$\(w chat-report-send 10000\)/);
        assert.match(script, /\$\(c chat-report-send\),\$\(w chat-reported 20000\)/);
        assert.doesNotMatch(script, /PointerEvent\('pointerdown'/);
    });
});

describe('the composer (§2): 44 pt round buttons, the field at least the bottom button, a draft asks before it goes', () => {
    it('＋ and ↑, the reply bar\'s ✕ and a picked picture\'s ✕ are RoundButtons; the field\'s height is the blocks\'', () => {
        const src = code('screens/MessagesScreen/Composer.tsx');
        assert.match(src, /<RoundButton glyph="\+" label=\{t\('chat\.attach'\)\} onPress=\{onOpenAttach\} disabled=\{busy\} testID="chat-attach" \/>/);
        assert.match(src, /<RoundButton glyph="↑" label=\{t\('chat\.send'\)\} onPress=\{onSend\} filled busy=\{busy\} disabled=\{!canSend\} testID="chat-send" \/>/);
        assert.match(src, /<RoundButton glyph="✕" label=\{t\('chat\.replyCancel'\)\} onPress=\{onClearReply\} testID="chat-reply-cancel" \/>/);
        assert.match(src, /<RoundButton glyph="✕" label=\{t\('chat\.photoRemove'\)\} onPress=\{\(\) => onUnstage\(i\)\} testID=\{`chat-photo-remove-\$\{i\}`\} \/>/);
        assert.match(src, /style=\{\[styles\.composerInput, \{ minHeight: sizes\.heights\.bottomButton \}\]\}/);
        assert.match(src, /testID="chat-input"/);
        // Rule 6's notice word for word, where it was.
        assert.match(src, /testID="chat-photo-consent">\s*<Text style=\{styles\.noticeText\}>\{t\('chat\.photoConsentMissing', \{ names: missing\.join\(', '\) \}\)\}/);
        assert.match(lookup(HR, 'chat.photoConsentMissing') as string, /^Bez privole za interne fotografije: \{\{names\}\}\. Ne šaljite fotografije na kojima su\.$/);
    });
    it('a draft is a text or a picked picture; Back on a thread with one asks, without one leaves', () => {
        assert.equal(draftWaiting('  ', 0), false);
        assert.equal(draftWaiting('Bok', 0), true);
        assert.equal(draftWaiting('', 1), true);
        assert.equal(threadBack('', 0), 'leave');
        assert.equal(threadBack('Sutra?', 0), 'ask');
        const src = code('screens/MessagesScreen/index.tsx');
        assert.match(src, /if \(threadBack\(draft, staged\.length\) === 'ask'\) \{ Keyboard\.dismiss\(\); setSub\('leave'\); return; \}/);
        // A level over the thread lets go of the keyboard, as a push does: nothing is typed into the covered composer.
        assert.match(src, /Keyboard\.dismiss\(\);\s+setPageError\(null\); setPageBusy\(false\); setReported\(false\);\s+setMsgPage\(\{ id: m\.MessageID, step: 'actions', reason: null \}\);/);
        assert.match(src, /onOpenAttach=\{\(\) => \{ Keyboard\.dismiss\(\); setError\(null\); setSub\('attach'\); \}\}/);
        assert.match(src, /sub === 'leave' \? askLevel\('discard', \(\) => setSub\(null\), closeThread, 'chat-discard-ask', 'chat-discard-yes'\)/);
    });
    it('rule 6 before the picker: the check first, then the picker (it moved to the thread with the draft)', () => {
        const src = code('screens/MessagesScreen/index.tsx');
        assert.match(src, /const check = await photoCheck\(\);\s+if \(!check\) return;\s+setMissing\(check\.missing\);\s+setPicking\(true\);\s+const res = await pickPhotos\(source, room\);/);
    });
    it('the thread\'s ⓘ is a 44 pt round button `chat-info` with "O razgovoru" (e2eTask18ui finds it by that label)', () => {
        assert.match(code('screens/MessagesScreen/index.tsx'), /\{ kind: 'icon', id: 'info', icon: 'ⓘ', accessibilityLabel: t\('chat\.info'\), onPress: openInfo, testID: 'chat-info' \}/);
        assert.equal(lookup(HR, 'chat.info'), 'O razgovoru');
        // Pressed before the view came, O razgovoru shows as soon as it does (the script presses it as the thread appears).
        assert.match(code('screens/MessagesScreen/index.tsx'), /: sub === 'info' && view \? \(\s*<ChatInfoPanel/);
    });
});
