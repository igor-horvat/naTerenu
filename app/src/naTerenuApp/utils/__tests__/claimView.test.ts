import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { CLAIM_RELATIONS, type ClaimCheck, type ClaimRelation } from '@library/services/membersService';
import {
    CLAIM_WHAT_IS, canGuardianOf, canSelfOf, claimAsk, claimCall, claimReason, claimSteps, isMineOf, mayGoOn, memberNoteKey, nextClaimStep, presetAs,
    showClaimed, type ClaimAs, type ClaimStep,
} from '../claimView';

/**
 * Task 60 (docs/LAYOUT-ONE-HAND.md §2 "Kod za povezivanje", §6 24, Appendix A.25 items 238–242): the claim as utils/claimView.ts
 * works it out, held against THE OLD SCREEN (screens/ClaimScreen before task 60, its rules copied below): which ways are offered
 * (the API's CanGuardian, CanSelf, Mine, matches), what was preselected (now: that step skipped), the refusals, and **THE CALL =
 * THE OLD ONE** (random answers). The steps walk one question per screen to THE QUESTION ON THE PAGE before the tie. And the
 * sources: Poveži se is the only way to the call, the claim-* testIDs, the scanner on the blocks.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);

let seed = 600;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];

type Claim = ClaimCheck['claim'];
const randomCheck = (): ClaimCheck => ({
    claim: {
        ClubName: 'NK Primjer', Name: 'Luka', Surname: pick(['Horvat', '']), BirthDate: pick([null, '2015-03-04']),
        CanSelf: pick([0, 1]), CanGuardian: pick([0, 1]), Claimed: pick([0, 1]), Mine: rnd() < 0.15 ? 1 : 0,
    },
    matches: Array.from({ length: pick([0, 0, 1, 2]) }, (_, i) => ({ PersonID: 10 + i, Name: `Dijete ${i}`, Surname: 'H', BirthDate: null })),
});

// ── the old screen's rules, copied (screens/ClaimScreen before task 60) ─────────────────────────────────────────────────
const oldPreset = (c: Claim): ClaimAs | null =>
    (Number(c.CanGuardian) === 1 && Number(c.CanSelf) !== 1 ? 'guardian' : Number(c.CanSelf) === 1 && Number(c.CanGuardian) !== 1 ? 'self' : null);
const oldConfirm = (code: string, as: ClaimAs | null, relation: ClaimRelation | null, samePerson: number | null, matches: ClaimCheck['matches']) => {
    if (!as) return { error: 'app:claim.errAs' };
    if (as === 'guardian' && !relation) return { error: 'app:claim.errRelation' };
    if (as === 'guardian' && matches.length > 0 && samePerson === null) return { error: 'app:claim.errSame' };
    const personID = as === 'guardian' && samePerson ? samePerson : undefined;
    return { call: [code, as, as === 'guardian' ? relation ?? undefined : undefined, personID] };
};
/** What the old card showed: the choices card (and Potvrdite) only when not mine and a way is open; the rest of its parts. */
const oldShown = (c: Claim) => {
    const mine = Number(c.Mine) === 1;
    const canGuardian = Number(c.CanGuardian) === 1;
    const canSelf = Number(c.CanSelf) === 1;
    return {
        choiceCard: !mine && (canGuardian || canSelf),
        guardianChip: canGuardian, selfChip: canSelf,
        nobody: !mine && !canGuardian && !canSelf,
        claimed: !mine && Number(c.Claimed) === 1 && canGuardian,
        note: canGuardian ? 'app:claim.checkChild' : 'app:claim.checkSelf',
    };
};

describe('the ways the API allows, as before', () => {
    it('3 000 random checks: the preselected way is the skipped "Tko ste?", the choices and the notes are the old card\'s', () => {
        for (let i = 0; i < 3000; i++) {
            const { claim: c, matches } = randomCheck();
            const old = oldShown(c);
            assert.equal(presetAs(c), oldPreset(c));
            assert.equal(mayGoOn(c), old.choiceCard, 'a step after the member exactly when the card offered Potvrdite');
            assert.equal(canGuardianOf(c), old.guardianChip);
            assert.equal(canSelfOf(c), old.selfChip);
            assert.equal(!isMineOf(c) && !mayGoOn(c), old.nobody);
            assert.equal(showClaimed(c), old.claimed);
            assert.equal(memberNoteKey(c), old.note);
            const steps = claimSteps(c, matches, presetAs(c));
            assert.equal(steps.includes('who'), old.guardianChip && old.selfChip && old.choiceCard, '"Tko ste?" only when both ways are open');
            if (!old.choiceCard) assert.deepEqual(steps, ['member'], 'tied already, or nobody may: the member and nothing more');
        }
    });
});

describe('one question per screen, ending in the question on the page', () => {
    it('3 000 random walks: member → (who) → (relation → (same)) → ask, and the walk sends the old call', () => {
        for (let i = 0; i < 3000; i++) {
            const { claim: c, matches } = randomCheck();
            if (!mayGoOn(c)) continue;
            let as = presetAs(c);
            let relation: ClaimRelation | null = null;
            let samePerson: number | null = null;
            let s: ClaimStep | null = 'member';
            const walked: ClaimStep[] = [];
            while (s) {
                walked.push(s);
                if (s === 'who') as = pick(['guardian', 'self'] as const);
                if (s === 'relation') relation = pick(CLAIM_RELATIONS);
                if (s === 'same') samePerson = pick([0, ...matches.map((m) => m.PersonID)]);
                if (s === 'ask') break;
                s = nextClaimStep(claimSteps(c, matches, as), s);
            }
            assert.equal(walked[walked.length - 1], 'ask', walked.join(' → '));
            assert.equal(walked.includes('relation'), as === 'guardian');
            assert.equal(walked.includes('same'), as === 'guardian' && matches.length > 0);
            // At the question every answer the old Potvrdite needed is there: no refusal, the old call.
            assert.equal(claimReason(as, relation, samePerson, matches), null);
            const old = oldConfirm('K7M2P-XQ4RT', as, relation, samePerson, matches);
            assert.ok('call' in old);
            assert.deepEqual(claimCall('K7M2P-XQ4RT', as as ClaimAs, relation, samePerson), old.call);
        }
    });

    it('5 000 random answers: the refusals and the call are the old Potvrdite\'s', () => {
        for (let i = 0; i < 5000; i++) {
            const { matches } = randomCheck();
            const as = pick([null, 'guardian', 'self'] as const);
            const relation = pick([null, ...CLAIM_RELATIONS]);
            const samePerson = pick([null, 0, 10, 11]);
            const old = oldConfirm('ABCDE-23456', as, relation, samePerson, matches);
            const reason = claimReason(as, relation, samePerson, matches);
            if ('error' in old) { assert.equal(reason, old.error); continue; }
            assert.equal(reason, null);
            assert.deepEqual(claimCall('ABCDE-23456', as as ClaimAs, relation, samePerson), old.call);
        }
    });

    it('the question\'s words: the member, the club, the code used once, who can end the link', () => {
        const c = randomCheck().claim;
        c.Name = 'Luka'; c.Surname = 'Horvat';
        const g = claimAsk(c, 'guardian', tr);
        assert.equal(g.question, 'Povezati se s članom Luka Horvat (NK Primjer)?');
        assert.match(g.body, /Kod vrijedi jednom; vezu može ukinuti tajnik kluba\./);
        assert.ok(g.body.startsWith(tr('claim.guardianHint')));
        assert.ok(claimAsk(c, 'self', tr).body.startsWith(tr('claim.selfHint')));
        assert.match(trOf(EN)('claim.askBody'), /once/);
        for (const k of ['claim.askTitle', 'claim.askBody', 'claim.connect', ...CLAIM_WHAT_IS.map((x) => x.replace('app:', ''))]) {
            for (const set of [HR, EN]) assert.equal(typeof lookup(set, k), 'string', k);
        }
    });
});

describe('the sources: the claim screen and the scanner', () => {
    const claim = code('screens/ClaimScreen/index.tsx');
    const scanner = code('components/CodeScanner.tsx');

    it('the tie happens only from the question\'s Poveži se (claim-confirm), with the old call', () => {
        assert.equal((claim.match(/api\.claim\(/g) ?? []).length, 1);
        assert.match(claim, /const res = await api\.claim\(\.\.\.claimCall\(code, as, relation, samePerson\)\);/);
        assert.match(claim, /\{ label: t\('claim\.connect'\), busy, disabled: isOffline, onPress: \(\) => \{ void confirm\(\); \}, testID: 'claim-confirm' \}/);
        assert.match(claim, /<Ask[^]*question=\{w\.question\} body=\{w\.body\}/);
        assert.doesNotMatch(claim, /TouchableOpacity|appAlert|fontSize|height:/);
    });

    it('the claim-* testIDs stay on what does the same', () => {
        for (const id of ['claim-screen', 'claim-code', 'claim-check', 'claim-scan', 'claim-error', 'claim-member', 'claim-member-name', 'claim-member-birth',
            'claim-mine', 'claim-open-clubs', 'claim-claimed', 'claim-choice', 'claim-as-guardian', 'claim-as-self', 'claim-matches', 'claim-same-no',
            'claim-confirm', 'claim-nobody', 'claim-done', 'claim-consents-missing', 'claim-open-consents', 'claim-open-membership', 'claim-another']) {
            assert.ok(claim.includes(`'${id}'`) || claim.includes(`"${id}"`), id);
        }
        assert.match(claim, /testID=\{`claim-rel-\$\{r\}`\}/);
        assert.match(claim, /testID=\{`claim-same-\$\{m\.PersonID\}`\}/);
    });

    it('the scanner follows Veličina: its fonts in a themed sheet, its buttons the blocks\' heights (44 pt and more)', () => {
        assert.match(scanner, /const styles = useThemedStyles\(makeStyles\);/);
        assert.match(scanner, /const sizes = useSizes\(\);/);
        assert.match(scanner, /width: sizes\.heights\.roundButton, height: sizes\.heights\.roundButton/);
        assert.equal((scanner.match(/minHeight: sizes\.heights\.bottomButton/g) ?? []).length, 2);
        assert.doesNotMatch(scanner, /TouchableOpacity|fontSize: \d/);
        // Still the camera's only user, and nothing on the web.
        assert.match(code('components/CodeScanner.web.tsx'), /return null;/);
    });
});
