import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import * as api from '../../../../../api/src/modules/core/votes/voteRules';
import { VOTE_LIMITS } from '../../services/votesService';
import {
    CALL_LIMITS, type VoteCallKind, type VoteProposalDraft, callTimesProblem, emptyProposal, optionLines, proposalsBody, proposalsProblem,
} from '../voteCall';

/**
 * Task 81 (PLAN §4.26 step 1): the console's check of a call, HELD TO THE API'S OWN TWINS (voteRules.ts `proposalsRefusal`,
 * `callTimesRefusal`, imported) on random forms: the console names a rule exactly where ClubVoteCreate would refuse, and its limits
 * are the API's. The console's two screens use it (their sources read).
 */
let seed = Number(process.env.VOTE_CALL_SEED ?? 81);
const rnd = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)] as T;
const word = (n: number): string => 'abcčdefgh '.repeat(Math.ceil(n / 10) + 1).slice(0, n);

const randomDraft = (): VoteProposalDraft => {
    const kind = pick<VoteCallKind>(['yes_no', 'choice', 'election']);
    const lines = rnd() < 0.1 ? Math.floor(rnd() * 34) : Math.floor(rnd() * 6);
    const options = Array.from({ length: lines }, () => (rnd() < 0.85 ? pick(['Ana', 'Ivo Glas', ' Eva ', word(120)]) : pick(['', '  ', word(119), word(121)]))).join('\n');
    return {
        Title: rnd() < 0.8 ? pick(['abc', 'Godišnje izvješće', word(200), '   abc   ']) : pick(['', 'ab', ' ab ', word(201)]),
        Text: rnd() < 0.9 ? pick(['', 'tekst', word(5000)]) : word(5001),
        Kind: kind,
        Seats: rnd() < 0.8 ? pick([1, 2, 3]) : pick([0, 5, 31, -1]),
        Options: kind === 'yes_no' && rnd() < 0.5 ? '' : options,
    };
};

describe('the call\'s check = ClubVoteCreate\'s twins', () => {
    it('the limits are the API\'s (and the library\'s VOTE_LIMITS)', () => {
        assert.equal(CALL_LIMITS.proposalsMax, api.PROPOSALS_MAX);
        assert.equal(CALL_LIMITS.titleMin, api.PROPOSAL_TITLE_MIN);
        assert.equal(CALL_LIMITS.titleMax, api.PROPOSAL_TITLE_MAX);
        assert.equal(CALL_LIMITS.textMax, api.PROPOSAL_TEXT_MAX);
        assert.equal(CALL_LIMITS.optionsMax, api.OPTIONS_MAX);
        assert.equal(CALL_LIMITS.optionMax, api.OPTION_LABEL_MAX);
        assert.equal(CALL_LIMITS.startMaxDays, api.START_MAX_DAYS);
        assert.equal(CALL_LIMITS.endMinHours, api.END_MIN_HOURS);
        assert.equal(CALL_LIMITS.endMaxDays, api.END_MAX_DAYS);
        assert.equal(VOTE_LIMITS.proposalsMax, api.PROPOSALS_MAX);
        assert.equal(VOTE_LIMITS.noticeDaysMax, api.NOTICE_DAYS_MAX);
        assert.equal(VOTE_LIMITS.minSecret, api.MIN_SECRET);
        assert.equal(VOTE_LIMITS.filesMax, api.VOTE_FILES_MAX);
        assert.equal(VOTE_LIMITS.remindGapHours, api.REMIND_GAP_HOURS);
    });
    it('3 000 random forms: a problem named exactly where proposalsRefusal refuses what the form sends', () => {
        let ok = 0;
        for (let i = 0; i < 3000; i++) {
            const ps = Array.from({ length: rnd() < 0.1 ? Math.floor(rnd() * 12) : 1 + Math.floor(rnd() * 3) }, randomDraft);
            const body = proposalsBody(ps);
            const refused = api.proposalsRefusal(body) !== '';
            assert.equal(proposalsProblem(ps) !== null, refused, JSON.stringify(ps).slice(0, 300));
            if (!refused) ok++;
        }
        assert.ok(ok > 300, `only ${ok} sendable`);
    });
    it('what is sent: yes / no no options, a choice one seat, an election its seats; the options one per line, blanks left out', () => {
        assert.deepEqual(optionLines(' Ana \n\n Ivo\n  \n'), ['Ana', 'Ivo']);
        assert.deepEqual(proposalsBody([
            { Title: ' Izvješće ', Text: ' t ', Kind: 'yes_no', Seats: 4, Options: 'x' },
            { Title: 'Boja', Text: '', Kind: 'choice', Seats: 3, Options: 'Plava\nCrvena' },
            { Title: 'Odbor', Text: '', Kind: 'election', Seats: 2, Options: 'Ana\nIvo\nEva' },
        ]), [
            { Title: 'Izvješće', Text: 't', Kind: 'yes_no', Seats: 0, Options: [] },
            { Title: 'Boja', Text: '', Kind: 'choice', Seats: 1, Options: ['Plava', 'Crvena'] },
            { Title: 'Odbor', Text: '', Kind: 'election', Seats: 2, Options: ['Ana', 'Ivo', 'Eva'] },
        ]);
        assert.deepEqual(proposalsProblem([]), { key: 'none', vars: {} });
        assert.deepEqual(proposalsProblem([emptyProposal()]), { key: 'title', vars: { no: 1, min: 3, max: 200 } });
        assert.deepEqual(proposalsProblem([{ ...emptyProposal('election'), Title: 'Odbor', Options: 'Ana', Seats: 2 }]), { key: 'seats', vars: { no: 1, n: 1 } });
        assert.equal(proposalsProblem([{ ...emptyProposal('choice'), Title: 'Boja', Options: 'Plava\nCrvena' }]), null);
    });
    it('5 000 random times: a problem exactly where callTimesRefusal refuses, the same one', () => {
        const now = new Date('2027-01-10T12:00:00Z');
        const h = 3_600_000;
        const codeOf: Record<string, string> = { startRange: '118230', notice: '118246', endRange: '118247' };
        for (let i = 0; i < 5000; i++) {
            const start = new Date(now.getTime() + Math.round((rnd() * 200 - 5) * 24) * h + pick([0, 1, -1]) * 1000);
            const end = new Date(start.getTime() + Math.round((rnd() * 33 - 1) * 24) * h + pick([0, 1, -1, h]));
            const notice = pick([0, 1, 7, 8, 15, 30, 90]);
            const got = callTimesProblem(start, end, notice, now);
            const want = api.callTimesRefusal(start, end, notice, now);
            assert.equal(got ? codeOf[got] : '', want, `${start.toISOString()} ${end.toISOString()} ${notice}`);
        }
        assert.equal(callTimesProblem(null, new Date(), 0, now), 'startMissing');
        assert.equal(callTimesProblem(new Date('2027-02-01T10:00:00Z'), null, 0, now), 'endMissing');
        assert.equal(callTimesProblem(new Date('x'), new Date(), 0, now), 'startMissing');
    });
    it('the console calls through it (its two screens read)', () => {
        const srv = join(__dirname, '..', '..', '..', 'naTerenuSrv', 'src', 'screens', 'club');
        const votes = readFileSync(join(srv, 'VotesScreen.tsx'), 'utf8');
        assert.match(votes, /proposalsProblem\(proposals\)/);
        assert.match(votes, /callTimesProblem\(/);
        assert.match(votes, /Proposals: proposalsBody\(proposals\)/);
        assert.match(votes, /EndsAt: endIso/);
        const one = readFileSync(join(srv, 'VoteScreen.tsx'), 'utf8');
        for (const call of ['svc.remind(', 'svc.decision(', 'svc.chain(', 'files.addFiles(']) assert.ok(one.includes(call), call);
    });
});
