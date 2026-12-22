import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ChallengeDetail, LadderDetail, LadderLiveChallenge } from '@library/services/ladderService';
import * as api from '../../../../../api/src/modules/core/ladder/ladderRules';
import * as apiScore from '../../../../../api/src/modules/core/matchResults/matchResultRules';
import { alertTarget } from '../alertTarget';
import {
    CONFIRM_HOURS, DEFAULT_LADDER_RULES, LADDER_RANGES, MAX_TIMES, activeMine, agreedTime, challengeActions, challengeBookingPreset, challengePlaces, challengeRefusal,
    challengeTargets, emptyLadder, inRange, ladderBody, ladderFormSteps, ladderRefusal, ladderStepReason, movePlaces, nextTime, parseSets, resultBody, resultCheck,
    resultSteps, scoreCheck, targetLine, timesReason, timesRefusal, waitsFor, waitsWords, type ResultDraft,
} from '../ladderView';

/**
 * Task 73 (PLAN §4.20): "Moje" ☰ › Rang-lista (my place on top, whom I may challenge, my challenges with what each waits for, a player's
 * results), a challenge's page (Prihvaćam with times / Odbijam, Rezerviraj teren, Upiši rezultat, Potvrđujem / Ne slažem se, the board's
 * Odluči) and "Klub" ☰ › Rang-liste (the disputes, the ladders, Nova rang-lista, the move by hand). THE RULES THE APP OFFERS ARE THE API'S:
 * ladderView's copies of ladderRules.ts and matchResultRules.ts are run against the API's own files on the same random input. Then the
 * page's rules, the words in HR and EN, and the sources (no chat, each write once, the blocks only).
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8');
const locale = (l: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${l}.json`), 'utf8')) as Record<string, unknown>;
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    assert.equal(typeof v, 'string', `the text ${key}`);
    return String(v).replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars?.[k] ?? `{{${k}}}`));
};
const tr = trOf(HR);
const en = trOf(EN);

/** mulberry32: the same random cases every run. */
function rng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const SCREENS = ['screens/LadderScreen/index.tsx', 'screens/ChallengeScreen/index.tsx', 'screens/KlubLadderScreen/index.tsx'];

describe('the app offers exactly what the API takes (ladderRules.ts and matchResultRules.ts, imported)', () => {
    it('the defaults, the ranges and the 48 hours are the API\'s', () => {
        assert.deepEqual({ ...DEFAULT_LADDER_RULES }, { ...api.DEFAULT_LADDER_RULES });
        assert.deepEqual({ ...LADDER_RANGES }, { ...api.LADDER_RANGES });
        assert.equal(CONFIRM_HOURS, api.CONFIRM_HOURS);
        assert.deepEqual(DEFAULT_LADDER_RULES, { RangeUp: 3, AnswerDays: 7, PlayDays: 14, Unanswered: 'loss', SafeDays: 7, DropPlaces: 0, DropDays: 30 });
    });
    it('the range and the challenge\'s refusals agree on 3 000 random asks', () => {
        const r = rng(73);
        let free = 0;
        for (let i = 0; i < 3000; i++) {
            const from = Math.floor(r() * 12) + 1;
            const to = Math.floor(r() * 12) + 1;
            const rangeUp = Math.floor(r() * 5) + 1;
            assert.equal(inRange(from, to, rangeUp), api.inRange(from, to, rangeUp));
            assert.deepEqual(challengePlaces(from, rangeUp), api.challengePlaces(from, rangeUp));
            const ask = {
                ladderOpen: r() > 0.05, challengerPos: r() < 0.05 ? null : from, challengedPos: r() < 0.05 ? null : to, rangeUp,
                challengerBusy: r() < 0.15, challengedBusy: r() < 0.15, safeUntil: r() < 0.3 ? `2026-12-${String(15 + Math.floor(r() * 15)).padStart(2, '0')}` : null,
                today: '2026-12-22',
            };
            const a = api.challengeRefusal(ask);
            assert.equal(challengeRefusal(ask), a, JSON.stringify(ask));
            if (a === null) free++;
        }
        assert.ok(free > 200, `enough free asks: ${String(free)}`);
    });
    it('the proposed times, what a challenge waits for and LadderSave\'s checks agree on random input', () => {
        const r = rng(731);
        const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
        for (let i = 0; i < 2000; i++) {
            const n = Math.floor(r() * 5);
            const times = Array.from({ length: n }, () => (r() < 0.05 ? 'nope' : `2027-01-${String(1 + Math.floor(r() * 20)).padStart(2, '0')} ${pick(['09:00', '17:15', '18:00'])}`));
            const now = pick(['2026-12-31 10:00', '2027-01-05 17:15', '2027-01-10 08:00']);
            const last = pick(['2027-01-08', '2027-01-15', '2027-01-20']);
            assert.equal(timesRefusal(times, now, last), api.timesRefusal(times, now, last), `${times.join(',')} ${now} ${last}`);
            const c = { Status: pick(['open', 'accepted', 'played', 'void']), PickedTime: pick([null, 1, 2]), Times: Math.floor(r() * 4), ResultStatus: pick([null, 'pending', 'disputed', 'void']) };
            assert.equal(waitsFor(c), api.waitsFor(c));
            const l = {
                Name: pick(['', 'M', 'Muški singl', 'x'.repeat(61)]), JoinScope: pick(['all', 'groups', 'any']), GroupIDs: pick([[], [3], Array.from({ length: 21 }, (_, j) => j + 1)]),
                RangeUp: Math.floor(r() * 13) - 1, AnswerDays: Math.floor(r() * 33), PlayDays: Math.floor(r() * 63), Unanswered: pick(['loss', 'nothing', 'win']) as 'loss',
                SafeDays: Math.floor(r() * 63) - 1, DropPlaces: Math.floor(r() * 12), DropDays: Math.floor(r() * 400),
            };
            assert.equal(ladderRefusal(l), api.ladderRefusal(l), JSON.stringify(l));
        }
    });
    it('scoreCheck and parseSets agree on 3 000 random results (sets, super tie-breaks, walkovers, retirements)', () => {
        const r = rng(7373);
        const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
        const set = (): number[] => (r() < 0.7 ? pick([[6, 4], [4, 6], [7, 5], [7, 6], [6, 7], [6, 0], [3, 6], [6, 5], [8, 6]]) : [Math.floor(r() * 12), Math.floor(r() * 12)]);
        let ok = 0;
        for (let i = 0; i < 3000; i++) {
            const kind = pick(['sets', 'sets', 'sets', 'walkover', 'retired', 'other']);
            const sets = Array.from({ length: Math.floor(r() * 4) }, (_, j) => (j === 2 && r() < 0.5 ? pick([[10, 8], [8, 10], [11, 9], [10, 9], [12, 10]]) : set()));
            const input = { kind, sets, winnerSide: pick([null, 1, 2, 3]), retiredSide: pick([null, 1, 2]) };
            const a = apiScore.scoreCheck(input);
            assert.deepEqual(scoreCheck(input), a, JSON.stringify(input));
            if (a.ok) ok++;
            const line = sets.map(([x, y]) => `${String(x)}${pick([':', '-', '/'])}${String(y)}`).join(pick([' ', ', ']));
            assert.deepEqual(parseSets(line), apiScore.parseSets(line), line);
        }
        assert.ok(ok > 250, `enough results: ${String(ok)}`);
        assert.deepEqual(scoreCheck({ kind: 'sets', sets: [[6, 4], [3, 6], [10, 8]] }), { ok: true, winnerSide: 1, text: '6:4 3:6 10:8', sets: [[6, 4], [3, 6], [10, 8]] });
        assert.equal(scoreCheck({ kind: 'sets', sets: [[6, 6], [6, 3]] }).ok, false);
    });
});

/** TK Primjer's demo ladder as LadderGet answers it to Boris (5th): Ivan, Marko, Tea, Petar, Boris, Nika. */
function ladder(over: Partial<LadderDetail['ladder']> = {}): LadderDetail {
    const names = ['Ivan Forić', 'Marko Bekić', 'Tea Kovač', 'Petar Gemić', 'Boris Lobić', 'Nika Ritić'];
    return {
        ladder: {
            LadderID: 1, ClubID: 2, ClubName: 'TK Primjer', ClubStatus: 'active', Name: 'Seniori - singl', SectionID: 4, Sport: 'Tenis', Status: 'open', JoinScope: 'all',
            Players: 6, CanEdit: 0, Staff: 0, Today: '2026-12-22', ...DEFAULT_LADDER_RULES, ...over,
        },
        groups: [],
        players: names.map((Name, i) => ({ LadderPlayerID: 10 + i, Position: i + 1, Name, Mine: i === 4 ? 1 : 0, Busy: 0, Played: 0, Won: 0, LastPlayed: null })),
        mine: [{ LadderPlayerID: 14, LadderID: 1, MemberID: 3, Name: 'Boris Lobić', Position: 5, Level: 'own', Busy: 0 }],
        safe: [], joinable: [], challenges: [], results: [],
    };
}

describe('the ladder\'s page', () => {
    it('Koga možete izazvati: the 5th with a range of 3 sees the 4th, 3rd and 2nd; busy and safe ones say why', () => {
        const d = ladder();
        assert.deepEqual(challengeTargets(d, 14).map((r) => [r.player.Name, r.code]), [['Petar Gemić', null], ['Tea Kovač', null], ['Marko Bekić', null]]);
        d.players[2].Busy = 1;
        d.safe = [{ ChallengerID: 14, ChallengedID: 11, SafeUntil: '2026-12-25' }];
        const rows = challengeTargets(d, 14);
        assert.deepEqual(rows.map((r) => r.code), [null, 118114, 118115]);
        assert.equal(targetLine(rows[1], tr, 'hr'), 'U izazovu je');
        assert.equal(targetLine(rows[2], tr, 'hr'), 'Zaštićen od vas do 25. 12.');
        assert.equal(targetLine(rows[2], en, 'en'), 'Safe from you until 25/12');
        assert.deepEqual(challengeTargets(ladder(), 99), [], 'not mine: nothing to challenge');
        assert.deepEqual(challengeTargets(ladder({ Status: 'closed' }), 14).map((r) => r.code), [118110, 118110, 118110]);
        assert.equal(activeMine(d).length, 1);
    });
    it('a challenge waits for whom: the challenged side is asked, the challenger is told; the result is the other side\'s to confirm', () => {
        const c: LadderLiveChallenge = {
            ChallengeID: 5, Status: 'open', ChallengerID: 14, ChallengedID: 12, ChallengerName: 'Boris Lobić', ChallengedName: 'Tea Kovač', ChallengerPos: 5, ChallengedPos: 3,
            AnswerBy: '2026-12-29', PlayBy: null, Times: 0, PickedTime: null, ResultStatus: null, EnteredSide: null, MySides: 2,
        };
        assert.deepEqual(waitsWords(c, tr, 'hr'), { word: 'Čeka vaš odgovor do 29. 12.', tone: 'warn', mine: true });
        assert.equal(waitsWords({ ...c, MySides: 1 }, tr, 'hr').word, 'Čeka odgovor do 29. 12.');
        assert.equal(waitsWords({ ...c, Status: 'accepted', Times: 2, MySides: 1 }, tr, 'hr').word, 'Odaberite termin');
        assert.equal(waitsWords({ ...c, Status: 'accepted', Times: 2, PickedTime: 1, PlayBy: '2027-01-05', MySides: 1 }, tr, 'hr').word, 'Odigrajte do 5. 1.');
        assert.equal(waitsWords({ ...c, Status: 'accepted', ResultStatus: 'pending', EnteredSide: 1, MySides: 2 }, tr, 'hr').word, 'Potvrdite rezultat');
        assert.equal(waitsWords({ ...c, Status: 'accepted', ResultStatus: 'pending', EnteredSide: 1, MySides: 1 }, tr, 'hr').word, 'Čeka potvrdu rezultata');
        assert.equal(waitsWords({ ...c, Status: 'accepted', ResultStatus: 'disputed', MySides: 0 }, en, 'en').word, 'Disputed: the board decides');
    });
});

function challenge(sides: number, can: Partial<ChallengeDetail['my']> = {}): ChallengeDetail {
    return {
        challenge: {
            ChallengeID: 5, LadderID: 1, LadderName: 'Seniori - singl', ClubID: 2, ClubName: 'TK Primjer', SectionID: 4, Sport: 'Tenis', Status: 'accepted', Live: 1, Outcome: '', Moved: 0,
            Unanswered: 'loss', PlayDays: 14, ChallengerID: 14, ChallengedID: 12, ChallengerName: 'Boris Lobić', ChallengedName: 'Tea Kovač', ChallengerPos: 5, ChallengedPos: 3,
            ChallengerNow: 5, ChallengedNow: 3, ChallengerMemberID: 3, ChallengedMemberID: 1, AnswerBy: '2026-12-29', PlayBy: '2027-01-05', Time1: '2026-12-27 10:00',
            Time2: '2026-12-28 11:00', Time3: null, PickedTime: 2, BookingID: null, CreatedByName: 'Boris Lobić', CreatedAt: '2026-12-22T09:00:00Z', AnsweredByName: 'Tea Kovač',
            AnsweredAt: '2026-12-22T10:00:00Z', ClosedAt: null, Today: '2026-12-22',
        },
        my: { Sides: sides, Board: 0, Staff: 0, CanAnswer: 0, CanPick: 0, CanWithdraw: 0, CanBook: 1, CanEnter: 1, CanConfirm: 0, CanDispute: 0, CanDecide: 0, ...can },
        result: null, booking: null,
    };
}

describe('a challenge\'s page', () => {
    it('offers exactly the API\'s my.Can*, the first as the bottom button', () => {
        assert.deepEqual(challengeActions(challenge(1).my), ['book', 'enter']);
        assert.deepEqual(challengeActions(challenge(2, { CanAnswer: 1, CanBook: 0, CanEnter: 0 }).my), ['answer']);
        assert.deepEqual(challengeActions(challenge(2, { CanConfirm: 1, CanDispute: 1, CanBook: 0, CanEnter: 0 }).my), ['confirm']);
        assert.deepEqual(challengeActions(challenge(0, { CanBook: 0, CanEnter: 0 }).my), [], 'a coach reads it, nothing to do');
    });
    it('Rezerviraj teren: for my side\'s player with the other side beside them, on the agreed day; never for staff', () => {
        assert.equal(agreedTime(challenge(1).challenge), '2026-12-28 11:00');
        assert.deepEqual(challengeBookingPreset(challenge(1)), { clubID: 2, forMemberID: 3, playerMemberID: 1, playerName: 'Tea Kovač', day: '2026-12-28', start: '2026-12-28 11:00' });
        assert.deepEqual(challengeBookingPreset(challenge(2))?.forMemberID, 1);
        assert.deepEqual(challengeBookingPreset(challenge(2))?.playerName, 'Boris Lobić');
        assert.equal(challengeBookingPreset(challenge(0)), null);
        assert.equal(challengeBookingPreset(challenge(1, { CanBook: 0 })), null);
    });
    it('Prihvaćam: up to three times, each later than now and by the last day to play (the API\'s check)', () => {
        const last = '2027-01-05';
        const t1 = nextTime([], '2026-12-22', last);
        assert.equal(t1, '2026-12-23 18:00');
        assert.equal(nextTime([t1], '2026-12-22', last), '2026-12-24 18:00');
        assert.equal(nextTime(['2027-01-05 10:00'], '2026-12-22', last), '2027-01-05 10:00', 'never past the last day');
        assert.equal(timesReason([t1], '2026-12-22 12:00', last, tr), null);
        assert.equal(timesReason([], '2026-12-22 12:00', last, tr), 'Predložite barem jedan termin.');
        assert.equal(timesReason([t1, t1], '2026-12-22 12:00', last, tr), 'Termini moraju biti u budućnosti, različiti i u roku za igru.');
        assert.equal(MAX_TIMES, 3);
    });
    it('Upiši rezultat: one question a page, and Spremi sends what MatchScoreCheck takes', () => {
        assert.deepEqual(resultSteps('sets'), ['kind', 'score', 'summary']);
        assert.deepEqual(resultSteps('walkover'), ['kind', 'side', 'summary']);
        assert.deepEqual(resultSteps('retired'), ['kind', 'score', 'side', 'summary']);
        const d = (p: Partial<ResultDraft>): ResultDraft => ({ kind: 'sets', line: '', winnerSide: 0, retiredSide: 0, ...p });
        assert.deepEqual(resultBody(d({ line: '6:4 6:3' })), { Kind: 'sets', Sets: [[6, 4], [6, 3]] });
        assert.deepEqual(resultBody(d({ line: '6-4, 3-6, 10-8' })), { Kind: 'sets', Sets: [[6, 4], [3, 6], [10, 8]] });
        assert.equal(resultBody(d({ line: '6:6 6:3' })), null);
        assert.deepEqual(resultBody(d({ kind: 'walkover', winnerSide: 2 })), { Kind: 'walkover', WinnerSide: 2 });
        assert.deepEqual(resultBody(d({ kind: 'retired', line: '6:4 2:1', retiredSide: 2 })), { Kind: 'retired', Sets: [[6, 4], [2, 1]], RetiredSide: 2 });
        assert.deepEqual(resultBody(d({ kind: 'retired', line: '', retiredSide: 1 })), { Kind: 'retired', Sets: [], RetiredSide: 1 });
        const c = resultCheck(d({ line: '4:6 3:6' }));
        assert.ok(c.ok && c.winnerSide === 2, 'the challenged won');
    });
});

describe('"Klub" › Rang-liste: the form and the hand move', () => {
    it('Nova rang-lista: one question a page, the defaults, and the body LadderSave takes', () => {
        assert.deepEqual(ladderFormSteps(1, 'all'), ['name', 'scope', 'summary']);
        assert.deepEqual(ladderFormSteps(2, 'groups'), ['name', 'sport', 'scope', 'groups', 'summary']);
        const d = { ...emptyLadder([{ SectionID: 4, Sport: 'Tenis' }]), Name: 'Juniori do 14', JoinScope: 'groups' as const, GroupIDs: [11] };
        assert.equal(ladderStepReason({ ...d, Name: 'J' }, 'name', tr), 'Upišite naziv (2 do 60 znakova).');
        assert.equal(ladderStepReason({ ...d, GroupIDs: [] }, 'groups', tr), 'Odaberite barem jednu grupu.');
        assert.equal(ladderStepReason(d, 'summary', tr), null);
        assert.deepEqual(ladderBody(d), {
            SectionID: 4, Name: 'Juniori do 14', JoinScope: 'groups', GroupIDs: [11], Status: 'open',
            RangeUp: 3, AnswerDays: 7, PlayDays: 14, Unanswered: 'loss', SafeDays: 7, DropPlaces: 0, DropDays: 30,
        });
        assert.equal(api.ladderRefusal({ ...ladderBody(d), GroupIDs: ladderBody(d).GroupIDs ?? [] }), null, 'the API takes what the form sends');
        assert.deepEqual(movePlaces(4, 2), [1, 3, 4]);
    });
});

describe('the words, the alerts and the sources', () => {
    it('every ladder text the screens and the rules name is in HR and EN, with the same variables', () => {
        const files = ['utils/ladderView.ts', ...SCREENS, 'screens/BookCourtScreen/index.tsx'];
        const keys = new Set<string>();
        for (const f of files) for (const m of code(f).matchAll(/'(ladder\.[A-Za-z0-9_.]+)'/g)) keys.add(m[1]);
        for (const k of ['open', 'accepted', 'declined', 'expired', 'played', 'lapsed', 'withdrawn', 'void']) keys.add(`ladder.status.${k}`);
        for (const k of ['sets', 'walkover', 'retired']) { keys.add(`ladder.kind.${k}`); keys.add(`ladder.kindLine.${k}`); }
        for (const k of ['upheld', 'replaced', 'void']) { keys.add(`ladder.decision.${k}`); keys.add(`ladder.decisionLine.${k}`); }
        for (const k of ['player', 'timeout', 'board']) keys.add(`ladder.confirmedHow.${k}`);
        for (const k of ['pending', 'confirmed', 'disputed', 'replaced', 'void']) keys.add(`ladder.result.${k}`);
        for (const k of ['all', 'groups']) { keys.add(`ladder.form.scope_${k}`); keys.add(`ladder.form.scopeLine_${k}`); }
        for (const k of ['RangeUp', 'AnswerDays', 'PlayDays', 'SafeDays', 'DropPlaces', 'DropDays']) keys.add(`ladder.ruleLine.${k}`);
        assert.ok(keys.size > 150, `the texts found: ${String(keys.size)}`);
        const vars = (s: unknown) => [...String(s).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
        for (const k of keys) {
            assert.equal(typeof lookup(HR, k), 'string', `HR ${k}`);
            assert.equal(typeof lookup(EN, k), 'string', `EN ${k}`);
            assert.deepEqual(vars(lookup(HR, k)), vars(lookup(EN, k)), k);
        }
        // The join page says it plainly (the task's words).
        assert.equal(tr('ladder.joinNotice'), 'Na rang-listi se vide ime, mjesto i rezultati. Vide ih članovi kluba na ovoj rang-listi.');
    });
    it('the alerts open the challenge (or the ladder for a hand move)', () => {
        for (const k of ['ladder_challenged', 'ladder_answered', 'ladder_deadline', 'ladder_result', 'ladder_disputed', 'ladder_decided']) {
            assert.deepEqual(alertTarget(k, 9), { push: { screen: 'challenge', challengeID: 9 } }, k);
        }
        assert.deepEqual(alertTarget('ladder_moved', 3), { push: { screen: 'ladder', ladderID: 3 } });
    });
    it('the sources: the blocks only, every question on the page, each write once, A CHALLENGE OPENS NO CHAT', () => {
        for (const f of SCREENS) {
            const s = code(f);
            assert.doesNotMatch(s, /appAlert|Alert\.alert|TouchableOpacity|<Switch/, f);
            assert.doesNotMatch(s, /ChatMemberButton|openConversation|onOpenConversation|chatService|useChatService/, `${f}: no chat`);
        }
        const ladderSrc = code(SCREENS[0]);
        const challengeSrc = code(SCREENS[1]);
        const klubSrc = code(SCREENS[2]);
        assert.equal(ladderSrc.match(/svc\.join\(/g)?.length, 1);
        assert.equal(ladderSrc.match(/svc\.challenge\(/g)?.length, 1);
        assert.equal(ladderSrc.match(/svc\.move\(/g)?.length, 1);
        assert.equal(challengeSrc.match(/svc\.answer\(challengeID, true, times\)/g)?.length, 1);
        assert.equal(challengeSrc.match(/svc\.answer\(challengeID, false\)/g)?.length, 1);
        assert.equal(challengeSrc.match(/svc\.result\(challengeID, body\)/g)?.length, 1);
        assert.equal(challengeSrc.match(/svc\.confirm\(/g)?.length, 1);
        assert.equal(challengeSrc.match(/svc\.dispute\(/g)?.length, 1);
        assert.equal(klubSrc.match(/svc\.save\(clubID, ladderBody\(draft\)\)/g)?.length, 1);
        assert.match(ladderSrc, /t\('ladder\.joinNotice'\)/, 'the join question carries the notice');
        // Rezerviraj teren from a challenge: the booking's walk with its preset, linked once made.
        const book = code('screens/BookCourtScreen/index.tsx');
        assert.match(book, /challengeBookingPreset\(r\.data\)/);
        assert.equal(book.match(/ladderSvc\.booking\(challengeID, Number\(r\.data\.BookingID\)\)/g)?.length, 1);
        // App.tsx's cases, the menu rows with the feature.
        const app = code('App.tsx');
        for (const c of ["case 'ladder':", "case 'challenge':", "case 'klubLadder':"]) assert.ok(app.includes(c), c);
        assert.match(app, /onOpenBookCourt=\{\(p\) => pushScreen\(\{ screen: 'bookCourt', clubID: p\.clubID, challengeID: p\.challengeID \}\)\}/);
        const tabs = code('navigation/appTabs.ts');
        assert.match(tabs, /key: 'ladder', path: '\/rang-lista'.*feature: 'ladder'/);
        assert.match(tabs, /key: 'kLadders', path: '\/klub\/rang-liste'.*feature: 'ladder'/);
        // No type of the ladder's service carries a phone, an e-mail or an OIB: names, places and results only.
        assert.doesNotMatch(readFileSync(join(root, '..', 'library', 'services', 'ladderService.ts'), 'utf8'), /Email|Phone|Oib|Address/);
    });
});
