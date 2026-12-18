import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    MAX_TILES, clockOf, dayWord, hasOpenFees, homeTiles, nextOccurrences, occurrenceState, personPickView, pickNoteKey, tileKey,
    warningsView, type HomeTilesInput,
} from '../homeTiles';

/**
 * Task 48 (docs/LAYOUT-ONE-HAND.md §2 "Početna", §6 questions 5–7): Početna's tiles as `utils/homeTiles.ts` orders them -- the
 * notices first, the next occurrence (at most two tiles), Za platiti per member, Treba vas, Klub, Imam kod; at most five; what
 * does not fit is a row; the person pick; the occurrence's words. Who sees a part is the API's (GET /home/mine), not these
 * rules: they only place what arrived.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const none: HomeTilesInput = {
    consent: false, announcement: false, update: false, clubInvites: [], childInvites: 0, events: 0, fees: [], warnings: 0, klub: false, noClub: false,
};
const keys = (v: ReturnType<typeof homeTiles>['tiles']) => v.map(tileKey);

describe('Početna\'s tiles (task 48)', () => {
    it('the parent\'s everyday case: the next two occurrences first, then Za platiti, Treba vas; nothing under Više', () => {
        const v = homeTiles({ ...none, events: 3, fees: [{ MemberID: 7, OpenCount: 1 }], warnings: 2 });
        assert.deepEqual(keys(v.tiles), ['event-0', 'event-1', 'fees-7', 'warnings']);
        // The third occurrence is a row.
        assert.deepEqual(v.eventRows, [2]);
        assert.deepEqual(v.more, []);
    });

    it('the notices come first, only while needed, one Poziv kluba per invitation', () => {
        const v = homeTiles({ ...none, consent: true, announcement: true, update: true, clubInvites: [11, 12], childInvites: 1, events: 1 });
        assert.deepEqual(keys(v.tiles), ['consent', 'announcement', 'update', 'clubInvite-11', 'clubInvite-12']);
        // At most five (R1): the sixth and the occurrence move. The occurrence becomes a row of the occurrences, the rest Više.
        assert.equal(v.tiles.length, MAX_TILES);
        assert.deepEqual(v.eventRows, [0]);
        assert.deepEqual(keys(v.more), ['childInvites']);
    });

    it('in order: occurrences, Za platiti per member with something open, Treba vas, Klub, Imam kod; the rest under Više', () => {
        const v = homeTiles({ ...none, events: 2, fees: [{ MemberID: 1, OpenCount: 2 }, { MemberID: 2, OpenCount: '0' }, { MemberID: 3, OpenCount: '1' }], warnings: 1, klub: true, noClub: true });
        assert.deepEqual(keys(v.tiles), ['event-0', 'event-1', 'fees-1', 'fees-3', 'warnings']);
        assert.deepEqual(keys(v.more), ['klub', 'claim']);
        assert.deepEqual(v.eventRows, []);
    });

    it('a coach with no children and no events: Klub; a person with no club: Imam kod', () => {
        assert.deepEqual(keys(homeTiles({ ...none, klub: true }).tiles), ['klub']);
        assert.deepEqual(keys(homeTiles({ ...none, noClub: true }).tiles), ['claim']);
        assert.deepEqual(homeTiles(none), { tiles: [], eventRows: [], more: [] });
    });

    it('never more than MAX_NEXT occurrences, at most two as tiles', () => {
        const v = homeTiles({ ...none, events: 9 });
        assert.deepEqual(keys(v.tiles), ['event-0', 'event-1']);
        assert.deepEqual(v.eventRows, [2]);
    });

    it('a fee row with nothing open is no tile ("Sve je podmireno." stays in Članarine i uplate)', () => {
        assert.equal(hasOpenFees({ MemberID: 1, OpenCount: 0 }), false);
        assert.equal(hasOpenFees({ MemberID: 1, OpenCount: '3' }), true);
        assert.deepEqual(homeTiles({ ...none, fees: [{ MemberID: 1, OpenCount: 0 }] }).tiles, []);
    });

    it('the next occurrences: not over yet, in the API\'s order, three at most (today\'s rule, moved)', () => {
        const now = Date.parse('2026-12-08T12:00:00Z');
        const rows = ['2026-12-08T11:00:00Z', '2026-12-08T17:30:00Z', '2026-12-09T17:30:00Z', '2026-12-10T17:30:00Z', '2026-12-11T17:30:00Z'].map((EndUtc, i) => ({ EndUtc, i }));
        assert.deepEqual(nextOccurrences(rows, now).map((r) => r.i), [1, 2, 3]);
    });
});

describe('Za koga (§6, 5)', () => {
    it('no child: nothing (Svi and Ja would show the same); one child: a Segment of three; more: a row → Za koga?', () => {
        assert.deepEqual(personPickView([]), { kind: 'none' });
        assert.deepEqual(personPickView([{ PersonID: 5, Name: 'Luka' }]), { kind: 'segment', choices: ['all', 5, 'me'] });
        assert.deepEqual(personPickView([{ PersonID: 6, Name: 'Ema' }, { PersonID: 5, Name: 'Luka' }]), { kind: 'row', choices: ['all', 6, 5, 'me'] });
    });
    it('the note\'s key per pick (today\'s "Prikazano: …")', () => {
        assert.equal(pickNoteKey('all'), 'home.forAll');
        assert.equal(pickNoteKey('me'), 'home.forMe');
        assert.equal(pickNoteKey(5), 'home.forChild');
    });
});

describe('the next occurrence\'s words', () => {
    const r = { Cancelled: 0, RsvpOn: 1, Answer: null, CanAnswer: 1 } as const;
    it('the state in words: cancelled, coming, not coming, no answer (open or closed), no RSVP', () => {
        assert.equal(occurrenceState({ ...r, Cancelled: 1, Answer: 'yes' }), 'cancelled');
        assert.equal(occurrenceState({ ...r, Answer: 'yes' }), 'yes');
        assert.equal(occurrenceState({ ...r, Answer: 'no' }), 'no');
        assert.equal(occurrenceState(r), 'open');
        assert.equal(occurrenceState({ ...r, CanAnswer: 0 }), 'closed');
        assert.equal(occurrenceState({ ...r, RsvpOn: 0, Answer: 'yes' }), 'noRsvp');
    });
    it('the day: DANAS, SUTRA, the weekday within the week, else the date; across a month\'s and a year\'s end', () => {
        assert.equal(dayWord('2026-12-08', '2026-12-08'), 'today');
        assert.equal(dayWord('2026-12-09', '2026-12-08'), 'tomorrow');
        assert.equal(dayWord('2026-12-14', '2026-12-08'), 'week');
        assert.equal(dayWord('2026-12-15', '2026-12-08'), 'later');
        assert.equal(dayWord('2027-01-01', '2026-12-31'), 'tomorrow');
        assert.equal(dayWord('2026-12-01', '2026-11-30'), 'tomorrow');
    });
    it('the time as the API wrote it (Zagreb\'s wall clock)', () => {
        assert.equal(clockOf('2026-12-08 17:00'), '17:00');
        assert.equal(clockOf(''), '');
    });
});

describe('Treba vas', () => {
    it('the medical states once each, in order, under one name; the consents once; one warning opens its own place, more a page of rows', () => {
        const med = { Kind: 'medical', MemberID: 1, Status: 'expiring' } as const;
        assert.deepEqual(warningsView([med]), { medical: ['expiring'], consent: false, single: med });
        const v = warningsView([med, { Kind: 'consent', MemberID: 1 }, { Kind: 'medical', MemberID: 2, Status: 'expiring' }, { Kind: 'medical', MemberID: 3, Status: 'expired' }]);
        assert.deepEqual(v.medical, ['expiring', 'expired']);
        assert.equal(v.consent, true);
        assert.equal(v.single, null);
        assert.deepEqual(warningsView([{ Kind: 'consent', MemberID: 4 }]).medical, []);
    });
});

describe('HomeScreen draws what homeTiles says (read as text)', () => {
    const home = code('screens/HomeScreen/index.tsx');
    it('the tiles from homeTiles, the pick from personPickView, the occurrences from nextOccurrences; ONE answer (no new API call)', () => {
        assert.match(home, /homeTiles\(\{/);
        assert.match(home, /personPickView\(children\)/);
        assert.match(home, /nextOccurrences\(forPick\(home\?\.events \?\? \[\], selected, myPID\), Date\.now\(\)\)/);
        // The parts of Početna's one answer, each by the pick; no service but the ones it always called.
        for (const part of ['fees', 'announcements', 'polls', 'warnings']) assert.match(home, new RegExp(`forPick\\(home\\?\\.${part} \\?\\? \\[\\], selected, myPID\\)`), part);
        const services = [...home.matchAll(/\buse(\w+)Service\(\)/g)].map((m) => m[1]).sort();
        assert.deepEqual(services, ['Announcements', 'Consents']);
    });
    it('the testIDs the e2e scripts drive stay on what does the same', () => {
        for (const id of ['home-events', 'home-announcements', 'home-polls', 'home-klub-switch', 'home-claim', 'home-child-page', 'home-people', 'home-for', 'home-invites', 'home-greeting']) {
            assert.ok(home.includes(`"${id}"`) || home.includes(`'${id}'`), id);
        }
        for (const id of ['home-ann-', 'home-poll-', 'home-fees-', 'home-medical-', 'home-consents-', 'person-chip']) assert.ok(home.includes(id), id);
    });
    it('Početna\'s notice pages and Treba vas\' page are inner levels (SwipeBackWrapper), each with VoiceOver\'s way back', () => {
        assert.match(home, /<SwipeBackWrapper parent=\{homeLevel\} onBack=\{closePage\}>/);
        assert.match(home, /onAccessibilityEscape=\{closePage\}/);
    });
});
