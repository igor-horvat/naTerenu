import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { AnnouncementRow } from '@library/services/clubAnnouncementsService';
import type { PollRow } from '@library/services/glasService';
import { ANNOUNCE_ROLES, announcementRow, mayAnnounce, pollRow, segmentAction } from '../messagesSegments';

/**
 * Task 55 (docs/LAYOUT-ONE-HAND.md §2 "Poruke", §7.1 found 4 and 7, Appendix A.17 items 168–171): Poruke' Obavijesti and Ankete,
 * from utils/messagesSegments.ts. ＋ Nova obavijest / ＋ Nova anketa are each segment's bottom button for exactly the old writers;
 * the rows say in words what the 12 pt ● and the 20 pt emoji said ("Novo", "Važno", "čeka vaš odgovor"); "savjetodavno" on every
 * poll row (§4). A failed read is a retry row (the stores' `failed`), never an empty text.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const tr = (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(HR, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const ann = (p: Partial<AnnouncementRow> = {}): AnnouncementRow => ({
    AnnouncementID: 4, ClubID: 1, ClubName: 'NK Primjer', Title: 'Roditeljski sastanak', Excerpt: 'U srijedu  u 18:30', IsImportant: 0,
    AuthorName: 'Ana Horvat', AuthorRole: 'coach', SentAt: '2026-12-08T13:05:00.000Z', CorrectedAt: null, WithdrawnAt: null, Files: 0,
    IsMine: 0, IsRecipient: 1, SeenAt: null, Kinds: 'parent', Via: [], Recipients: null, Seen: null, ...p,
});
const poll = (p: Partial<PollRow> = {}): PollRow => ({
    PollID: 9, ClubID: 1, ClubName: 'NK Primjer', Question: 'Koji termin?', Multiple: 0, Anonymous: 0, ResultsWhen: 'closed',
    ClosesAt: '2026-12-10T10:00:00.000Z', ClosedAt: null, IsClosed: 0, CreatedAt: '2026-12-08T10:00:00.000Z', AuthorName: 'Tanja Tajnica',
    AuthorRole: 'secretary', IsRecipient: 1, IsMine: 0, AnsweredAt: null, Kinds: 'parent', Via: [], Recipients: null, Answered: null, ...p,
});

describe('the writers and the bottom button', () => {
    it('the old rule: "Klub" mode and an active-club role PR SE C TM; never the treasurer, never in "Moje"', () => {
        assert.deepEqual([...ANNOUNCE_ROLES], ['president', 'secretary', 'coach', 'team_manager']);
        for (const r of ['president', 'secretary', 'coach', 'team_manager']) {
            assert.equal(mayAnnounce('klub', [r]), true, r);
            assert.equal(mayAnnounce('moje', [r]), false, r);
        }
        assert.equal(mayAnnounce('klub', ['treasurer']), false);
        assert.equal(mayAnnounce('klub', []), false);
        assert.equal(mayAnnounce('klub', ['treasurer', 'coach']), true);
    });
    it('＋ Nova obavijest on Obavijesti, ＋ Nova anketa on Ankete, nothing on Razgovori or for anybody else', () => {
        assert.equal(segmentAction('announcements', true), 'announcement');
        assert.equal(segmentAction('polls', true), 'poll');
        assert.equal(segmentAction('chats', true), null);
        for (const s of ['chats', 'announcements', 'polls'] as const) assert.equal(segmentAction(s, false), null);
    });
});

describe('an announcement\'s row', () => {
    it('unopened: bold, "Novo" in words; the excerpt under the details', () => {
        const r = announcementRow(ann(), false, tr);
        assert.equal(r.icon, '📣');
        assert.equal(r.title, 'Roditeljski sastanak');
        assert.equal(r.strong, true);
        assert.equal(r.value, 'Novo');
        assert.match(String(r.line), /^Ana Horvat · .+\nU srijedu u 18:30$/);
    });
    it('important: "❗ Važno" in the danger tone, and "Novo" under it while unopened', () => {
        const r = announcementRow(ann({ IsImportant: 1 }), false, tr);
        assert.deepEqual([r.value, r.valueTone, r.valueLine], ['❗ Važno', 'bad', 'Novo']);
        const seen = announcementRow(ann({ IsImportant: 1, SeenAt: '2026-12-08T14:00:00.000Z' }), false, tr);
        assert.deepEqual([seen.value, seen.valueLine, seen.strong], ['❗ Važno', null, false]);
    });
    it('mine: 📤 and "otvorilo 12/14"; 📎; ispravljeno; withdrawn: povučeno and no excerpt; the club with several', () => {
        const mine = announcementRow(ann({ IsMine: 1, IsRecipient: 0, Recipients: 14, Seen: 12, Files: 2 }), true, tr);
        assert.equal(mine.icon, '📤');
        assert.equal(mine.title, 'Roditeljski sastanak 📎');
        assert.match(String(mine.line), /^otvorilo 12\/14 · NK Primjer · Ana Horvat · .+\n/);
        assert.equal(mine.value, null);
        const gone = announcementRow(ann({ WithdrawnAt: '2026-12-08T15:00:00.000Z', CorrectedAt: '2026-12-08T14:00:00.000Z' }), false, tr);
        assert.match(String(gone.line), /^ispravljeno · povučeno · Ana Horvat · /);
        assert.doesNotMatch(String(gone.line), /srijedu/);
        assert.equal(gone.strong, false, 'a withdrawn one is not unread');
    });
});

describe('a poll\'s row', () => {
    it('waiting for me: bold and "čeka vaš odgovor"; "savjetodavno" always (§4)', () => {
        const r = pollRow(poll(), false, tr);
        assert.deepEqual([r.icon, r.title, r.strong, r.value], ['🗳️', 'Koji termin?', true, null]);
        assert.match(String(r.line), /^čeka vaš odgovor · Tanja Tajnica · otvorena do .+ · savjetodavno$/);
        assert.match(code('components/PollRows/index.tsx'), /^\s*wrap$/m, 'the line whole: the notice is never cut');
    });
    it('answered, closed, mine with its count, the club with several', () => {
        assert.match(String(pollRow(poll({ AnsweredAt: '2026-12-08T11:00:00.000Z' }), false, tr).line), /odgovorili ste · savjetodavno$/);
        const closed = pollRow(poll({ IsClosed: 1 }), false, tr);
        assert.deepEqual([closed.strong, closed.value], [false, null]);
        assert.match(String(closed.line), /zatvorena/);
        const mine = pollRow(poll({ IsMine: 1, IsRecipient: 0, Recipients: 14, Answered: 9 }), true, tr);
        assert.equal(mine.icon, '📤');
        assert.match(String(mine.line), /^NK Primjer · Tanja Tajnica · .+ · odgovorilo 9 od 14 · savjetodavno$/);
    });
});

describe('the segments on the screen', () => {
    const screen = code('screens/MessagesScreen/index.tsx');
    it('each segment\'s bottom button for the writers (the testIDs kept), not in the list any more', () => {
        assert.match(screen, /const mayAnnounce = mayAnnounceIn\(mode, rolesOf\(\{ Roles: activeRolesRaw \}\)\);/);
        assert.match(screen, /<BottomButton label=\{`＋ \$\{t\('ann\.new'\)\}`\} onPress=\{onOpenAnnouncementForm\} testID="messages-announcement-new" \/>/);
        assert.match(screen, /<BottomButton label=\{`＋ \$\{t\('polls\.new'\)\}`\} onPress=\{onOpenPollForm\} testID="messages-poll-new" \/>/);
        assert.match(screen, /<Page inTab bottom=\{segmentBottom\}>/);
        assert.doesNotMatch(screen, /secondaryButton/);
    });
    it('a loading and a failure state for both, the retry reads again; the poll notice the segment\'s line', () => {
        assert.match(screen, /const annState = listState\(annLoading, annFailed !== null, annListed\.length\);/);
        assert.match(screen, /const pollState = listState\(pollLoading, pollFailed !== null, pollListed\.length\);/);
        assert.ok(screen.includes('testID="messages-announcements-failed"'));
        assert.ok(screen.includes('testID="messages-polls-failed"'));
        assert.match(screen, /<Text style=\{styles\.segmentNotice\} testID="messages-polls-notice">\{t\('polls\.notice'\)\}<\/Text>/);
    });
    it('the stores remember a failed read and clear it on the next good one (and at a sign-out)', () => {
        for (const f of ['stores/useClubAnnouncementsStore.ts', 'stores/usePollsStore.ts']) {
            const s = code(f);
            assert.match(s, /loading: false, failed: null, revision: s\.revision \+ 1/, f);
            assert.match(s, /setFailed: \(failed\) => set\(\{ loading: false, failed \}\)/, f);
            assert.match(s, /clear: \(\) => set\(\{[^}]*loading: false, failed: null/, f);
        }
        assert.match(code('hooks/useClubAnnouncements.ts'), /else store\.setFailed\(res\.error \?\? ''\);/);
        assert.match(code('hooks/usePolls.ts'), /else store\.setFailed\(res\.error \?\? ''\);/);
    });
    it('the rows are Row blocks: no ListRow, no inline font size, the testIDs ann-row-<id> and poll-row-<id> kept', () => {
        for (const f of ['components/AnnouncementRows/index.tsx', 'components/PollRows/index.tsx']) {
            const s = code(f);
            assert.doesNotMatch(s, /ListRow|fontSize/, f);
            assert.match(s, /<Row\b/, f);
        }
        assert.match(code('components/AnnouncementRows/index.tsx'), /testIDPrefix = 'ann-row'/);
        assert.match(code('components/PollRows/index.tsx'), /testIDPrefix = 'poll-row'/);
        for (const k of ['ann.listFailed', 'polls.listFailed']) {
            assert.equal(typeof lookup(locale('HR'), k), 'string', k);
            assert.equal(typeof lookup(locale('EN'), k), 'string', k);
        }
    });
});
