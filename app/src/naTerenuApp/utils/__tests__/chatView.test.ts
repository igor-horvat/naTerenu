import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ChatConversation, ChatMessage } from '@library/services/chatService';
import {
    SYSTEM_KEYS, SYSTEM_VARS, clubChoices, clubRowTitle, conversationRow, lastLine, listState, messageText, previewText, reactionsLine,
    systemText, typingEndsIn, typingNow, unreadChats,
} from '../chatView';

/**
 * Task 54 (docs/LAYOUT-ONE-HAND.md §2 "Poruke", §7.1 found 3 and 4): Poruke' words, from utils/chatView.ts. The system lines
 * showed raw keys (`chat.sysAdded` was in no locale): every key systemText builds is in HR and EN with the variables it is
 * handed. A conversation's row says its flags in words and its unread count with its words; a failed read is a retry row and
 * never "Još nema razgovora."; the reactions are text; "… piše" has an end. Who is on the list is the API's (rule 9): nothing
 * here filters.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
/** i18next's interpolation over a locale file; a missing key comes back raw, as on screen. */
const tr = (loc: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(loc, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const varsOf = (text: string): string[] => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

const ME = 7;
const msg = (p: Partial<ChatMessage> = {}): ChatMessage => ({
    MessageID: 1, ConversationID: 3, FromUserID: 9, FromName: 'Iva Trenerica', Kind: 'text', Body: 'Trening sutra', SentAt: '2026-12-08T16:00:00.000Z', ...p,
});
const conv = (p: Partial<ChatConversation> = {}): ChatConversation => ({
    ConversationID: 3, ClubID: 1, ClubName: 'NK Primjer', Kind: 'group', Title: 'U11', DisplayName: 'U11', GroupID: 4, ForMemberID: null,
    HasMinors: 1, Closed: 0, LastMessageAt: '2026-12-08T16:00:00.000Z', IsMuted: 0, MyStanding: 'guardian', OtherUserID: null, MemberCount: 12,
    UnreadCount: 0, LastMessageID: 40, LastKind: 'text', LastBody: 'Trening sutra', LastFromUserID: 9, LastFromName: 'Iva', LastIsDeleted: 0, ...p,
});

describe('the system lines in words (§7.1 found 3: raw keys until task 54)', () => {
    it('every key systemText may build is in HR and EN, with only the variables it is handed; "mine" takes no {{who}}', () => {
        for (const [event, keys] of Object.entries(SYSTEM_KEYS) as [keyof typeof SYSTEM_KEYS, readonly [string, string]][]) {
            for (const [i, key] of keys.entries()) {
                for (const [lang, loc] of [['HR', HR], ['EN', EN]] as const) {
                    const text = lookup(loc, key);
                    assert.equal(typeof text, 'string', `${lang} ${key}`);
                    for (const v of varsOf(text as string)) assert.ok(SYSTEM_VARS[event].includes(v), `${lang} ${key}: {{${v}}}`);
                    if (i === 1) assert.ok(!varsOf(text as string).includes('who'), `${lang} ${key} says "vi"`);
                    else assert.ok(varsOf(text as string).includes('who'), `${lang} ${key} names who did it`);
                }
                // HR and EN fill the same variables.
                assert.deepEqual(varsOf(lookup(HR, key) as string), varsOf(lookup(EN, key) as string), key);
            }
        }
    });

    it('it builds exactly those keys, for each event the procs write, mine and somebody else\'s', () => {
        const asked: string[] = [];
        const spy = (key: string) => { asked.push(key); return key; };
        for (const body of ['created', 'renamed:Turnir', 'added:Dino Marić', 'removed:Dino Marić', 'left']) {
            systemText(msg({ Kind: 'system', Body: body }), ME, spy);
            systemText(msg({ Kind: 'system', Body: body, FromUserID: ME }), ME, spy);
        }
        assert.deepEqual(asked.sort(), Object.values(SYSTEM_KEYS).flat().sort());
    });

    it('what they say, in HR and EN; never a raw key', () => {
        const t = tr(HR);
        assert.equal(systemText(msg({ Kind: 'system', Body: 'created' }), ME, t), 'Iva Trenerica otvara razgovor');
        assert.equal(systemText(msg({ Kind: 'system', Body: 'created', FromUserID: ME }), ME, t), 'Otvorili ste razgovor');
        assert.equal(systemText(msg({ Kind: 'system', Body: 'added:Dino Marić, Ivana Marić' }), ME, t), 'Iva Trenerica dodaje u razgovor: Dino Marić, Ivana Marić');
        assert.equal(systemText(msg({ Kind: 'system', Body: 'removed:Dino Marić', FromUserID: ME }), ME, t), 'Uklonili ste iz razgovora: Dino Marić');
        assert.equal(systemText(msg({ Kind: 'system', Body: 'left' }), ME, t), 'Iva Trenerica izlazi iz razgovora');
        // A title may hold a colon: only the first one splits.
        assert.equal(systemText(msg({ Kind: 'system', Body: 'renamed:Turnir: Poreč' }), ME, t), 'Iva Trenerica mijenja naziv razgovora u „Turnir: Poreč”');
        assert.equal(systemText(msg({ Kind: 'system', Body: 'added:Dino Marić' }), ME, tr(EN)), 'Iva Trenerica added to the conversation: Dino Marić');
        // No sender's name: "Netko".
        assert.equal(systemText(msg({ Kind: 'system', Body: 'left', FromName: '' }), ME, t), 'Netko izlazi iz razgovora');
        for (const body of ['created', 'renamed:X', 'added:A', 'removed:A', 'left']) {
            for (const loc of [HR, EN]) assert.doesNotMatch(systemText(msg({ Kind: 'system', Body: body }), ME, tr(loc)), /chat\.|\{\{/);
        }
        // An event this app does not know shows nothing (as before).
        assert.equal(systemText(msg({ Kind: 'system', Body: 'photo:x' }), ME, t), '');
    });

    it('the screens take them from here: no key is built in a screen any more', () => {
        const bubble = code('screens/MessagesScreen/MessageBubble.tsx');
        assert.match(bubble, /import \{ previewText, reactionsLine, systemText \} from '\.\.\/\.\.\/utils\/chatView';/);
        assert.doesNotMatch(bubble, /`chat\.\$\{/);
        assert.doesNotMatch(code('screens/MessagesScreen/index.tsx'), /const lastLine|systemText\(/);
    });
});

describe('a conversation\'s row (§2: a Row, the flags in words, bold while unread, the count a badge with its words)', () => {
    const t = tr(HR);
    it('the title as before, the last message its line ("Vi: …", "Iva: …", a private chat without a name)', () => {
        assert.deepEqual(conversationRow(conv(), ME, false, t), { title: 'U11', line: 'Iva: Trening sutra', strong: false, badge: null });
        assert.equal(conversationRow(conv({ LastFromUserID: ME }), ME, false, t).line, 'Vi: Trening sutra');
        assert.equal(conversationRow(conv({ Kind: 'direct', DisplayName: 'Iva Trenerica' }), ME, false, t).line, 'Trening sutra');
        assert.equal(conversationRow(conv({ Kind: 'parents' }), ME, false, t).title, 'U11 · roditelji');
        assert.equal(conversationRow(conv({ Kind: 'staff' }), ME, false, t).title, 'Stožer');
        assert.equal(conversationRow(conv({ Kind: 'player', DisplayName: 'Dino Marić' }), ME, false, t).title, 'Dino Marić i roditelji');
    });
    it('"🔕 utišan" and "🔒 samo čitanje" in words, then the club (Moje, every club shown), then the message', () => {
        assert.equal(conversationRow(conv({ IsMuted: 1, Closed: 1 }), ME, true, t).line, '🔕 utišan · 🔒 samo čitanje · NK Primjer · Iva: Trening sutra');
        assert.equal(conversationRow(conv({ IsMuted: 1 }), ME, false, tr(EN)).line, '🔕 muted · Iva: Trening sutra');
        assert.doesNotMatch(conversationRow(conv(), ME, false, t).title, /🔕|🔒/, 'no bare glyph on the title any more');
    });
    it('unread: bold, the count as a badge with its words ("nepročitano: 3"), grey when muted (it still counts)', () => {
        assert.deepEqual(conversationRow(conv({ UnreadCount: 3 }), ME, false, t).badge, { count: 3, label: 'nepročitano: 3', muted: false });
        assert.equal(conversationRow(conv({ UnreadCount: 3 }), ME, false, t).strong, true);
        assert.deepEqual(conversationRow(conv({ UnreadCount: 2, IsMuted: 1 }), ME, false, tr(EN)).badge, { count: 2, label: '2 unread', muted: true });
    });
    it('the last line: deleted, unreadable, a photo, a poll, a system line in words; nothing before the first message', () => {
        assert.equal(lastLine(conv({ LastIsDeleted: 1 }), ME, t), 'Iva: Poruka je obrisana');
        assert.equal(lastLine(conv({ LastBody: null }), ME, t), 'Iva: Poruku nije moguće pročitati.');
        assert.equal(lastLine(conv({ LastKind: 'photos', LastBody: '' }), ME, t), 'Iva: 📷 Fotografija');
        assert.equal(lastLine(conv({ LastKind: 'poll', LastBody: 'Tko dolazi?' }), ME, t), 'Iva: 📊 Tko dolazi?');
        assert.equal(lastLine(conv({ LastKind: 'system', LastBody: 'added:Dino Marić', LastFromName: 'Iva Trenerica' }), ME, t), 'Iva Trenerica dodaje u razgovor: Dino Marić');
        assert.equal(lastLine(conv({ LastMessageID: null }), ME, t), null);
    });
    it('"Razgovori (n)": the unread conversations that are not muted, as before', () => {
        assert.equal(unreadChats([conv({ UnreadCount: 2 }), conv({ UnreadCount: 1, IsMuted: 1 }), conv()]), 1);
    });
});

describe('the list\'s states (§7.1 found 4: a failure had no retry and said "Još nema razgovora.")', () => {
    it('a failed read is a retry row, never the empty text; the spinner only on the first read; empty only after an empty read', () => {
        assert.deepEqual(listState(false, true, 0), { failed: true, spinner: false, empty: false });
        assert.deepEqual(listState(true, false, 0), { failed: false, spinner: true, empty: false });
        assert.deepEqual(listState(false, false, 0), { failed: false, spinner: false, empty: true });
        // A later re-read that failed: the row above the rows it left.
        assert.deepEqual(listState(false, true, 4), { failed: true, spinner: false, empty: false });
        assert.deepEqual(listState(true, false, 4), { failed: false, spinner: false, empty: false });
    });
    it('the screen draws the retry row with the app\'s "Pokušajte ponovno" and the empty text a helper sees', () => {
        const src = code('screens/MessagesScreen/index.tsx');
        assert.match(src, /state\.failed \? <Row title=\{listFailed \?\? t\('chat\.loadFailed'\)\} line=\{t\('schedule\.retry'\)\} wrap onPress=\{retryList\} testID="chat-list-error" \/>/);
        assert.match(src, /state\.empty \? <Text style=\{styles\.empty\}>\{t\('chat\.empty'\)\}<\/Text>/);
    });
});

describe('Klub: Svi klubovi -> Koji klub? ("Moje" with several clubs; the 31.6 pt chips went)', () => {
    const t = tr(HR);
    const clubs = [{ ClubID: 1, ShortName: 'NK Primjer' }, { ClubID: 2, ShortName: 'KK Primjer' }];
    it('Svi klubovi first, then the clubs as they come; the row names the choice', () => {
        assert.deepEqual(clubChoices(clubs, t), [{ ClubID: 0, label: 'Svi klubovi' }, { ClubID: 1, label: 'NK Primjer' }, { ClubID: 2, label: 'KK Primjer' }]);
        assert.equal(clubRowTitle(0, clubs, t), 'Klub: Svi klubovi');
        assert.equal(clubRowTitle(2, clubs, t), 'Klub: KK Primjer');
        assert.equal(clubRowTitle(2, clubs, tr(EN)), 'Club: KK Primjer');
    });
    it('the choices keep `chat-filter-<club>`; the row shows only in "Moje" with more than one club, as the chips did', () => {
        const src = code('screens/MessagesScreen/index.tsx');
        assert.match(src, /testID=\{`chat-filter-\$\{c\.ClubID\}`\}/);
        assert.match(src, /\{mode === 'moje' && clubs\.length > 1 \? \(\s*<Row title=\{clubRowTitle\(clubFilter, clubs, t\)\}/);
    });
});

describe('the segments (§7.1 found 4: they stacked) and ✏️', () => {
    it('one Segment of three, the counts in their words as before, `messages-segment-*` kept', () => {
        const src = code('screens/MessagesScreen/index.tsx');
        assert.match(src, /<Segment\s+options=\{\[\s*\['chats', /);
        assert.match(src, /testID="messages-segment"/);
        assert.doesNotMatch(src, /filterRow|styles\.chip\b/);
        // Each part as wide as its words (English "Announcements (1)" broke inside the word in equal thirds); others stay equal.
        assert.match(src, /fit="words"/);
        const seg = code('components/Segment/index.tsx');
        assert.match(seg, /fit = 'equal' \}: SegmentProps<T>\)/);
        assert.match(seg, /\[styles\.part, fit === 'words' && styles\.partWords,/);
        assert.match(code('components/Segment/styles.ts'), /partWords: \{ flexBasis: 'auto' \},/);
    });
    it('✏️ always opens Nova poruka (it opened a writer\'s form on Obavijesti / Ankete, or switched anybody else away)', () => {
        const src = code('screens/MessagesScreen/index.tsx');
        assert.match(src, /if \(key === 'new'\) \{ setError\(null\); setSegment\('chats'\); setPanel\(true\); \}/);
        assert.doesNotMatch(src, /key === 'new' && segment/);
    });
});

describe('under a bubble and in the thread', () => {
    it('the reactions as text: each with its count, "i vi" when one is mine; none, or a deleted message, nothing', () => {
        const t = tr(HR);
        const m = msg({ Reactions: [{ UserID: 1, Emoji: '👍' }, { UserID: 2, Emoji: '👍' }, { UserID: ME, Emoji: '👍' }, { UserID: 4, Emoji: '❤️' }] });
        assert.deepEqual(reactionsLine(m, ME, t), { text: '👍 3 · ❤️ 1 · i vi', said: 'Reakcije: 👍 3 · ❤️ 1 · i vi' });
        assert.deepEqual(reactionsLine(msg({ Reactions: [{ UserID: 1, Emoji: '⚽' }] }), ME, tr(EN)), { text: '⚽ 1', said: 'Reactions: ⚽ 1' });
        assert.equal(reactionsLine(msg(), ME, t), null);
        assert.equal(reactionsLine(msg({ IsDeleted: 1, Reactions: [{ UserID: 1, Emoji: '👍' }] }), ME, t), null);
    });
    it('the bubble draws them as text, no chip, no target', () => {
        const bubble = code('screens/MessagesScreen/MessageBubble.tsx');
        assert.match(bubble, /<Text style=\{\[styles\.reactionsText, mine \? styles\.reactionsTextMine : null\]\} accessibilityLabel=\{reactions\.said\}/);
        assert.doesNotMatch(bubble, /reactionChip|onReact/);
    });
    it('"… piše": only the ones whose 4 s have not run out, and when the next one stops', () => {
        const typing = { 3: 10_000, 4: 12_000, 5: 9_000 };
        assert.deepEqual(typingNow(typing, 9_500), [3, 4]);
        assert.equal(typingEndsIn(typing, 9_500), 500);
        assert.deepEqual(typingNow(typing, 12_000), []);
        assert.equal(typingEndsIn(typing, 12_000), null);
        assert.equal(typingEndsIn({}, 0), null);
    });
    it('the message on its page: a text in full, the rest as their preview', () => {
        const t = tr(HR);
        assert.equal(messageText(msg({ Body: 'Prvi red\nDrugi red' }), t), 'Prvi red\nDrugi red');
        assert.equal(messageText(msg({ Kind: 'photos', Body: '' }), t), '📷 Fotografija');
        assert.equal(messageText(msg({ Kind: 'poll', Body: 'Tko dolazi?' }), t), '📊 Tko dolazi?');
        assert.equal(messageText(msg({ IsDeleted: 1, Body: '' }), t), 'Poruka je obrisana');
        assert.equal(messageText(msg({ Body: null }), t), 'Poruku nije moguće pročitati.');
        assert.equal(previewText('text', '  a\n  b ', false, t), 'a b');
    });
});
