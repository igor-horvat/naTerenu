/**
 * THE PHONE APP SELLS NOTHING (task 84, PLAN §4.29): no price of Na Terenu, no plan of the club, no trial, no "buy" and no
 * link to any of them; the stores' rules on payments inside an app never apply to it. A part that takes no new entry says so
 * in one neutral sentence (utils/readOnlyNote.ts). Read from the sources: every text the phone's bundle carries (app, help and
 * the shared file with the error codes, hr and en), then the app's and the library's code.
 * What the CLUB charges its members is another thing and stays: a member's credit ("pretplata"), a pack of lessons
 * ("paket"), a fee plan ("plan članarine"), the court price list ("cjenik"), and "nadogradnja" is the app's own new version.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { readOnlyNote, type ReadOnlyContext } from '../utils/readOnlyNote';

const appDir = join(__dirname, '..');
const i18n = join(appDir, '..', 'assets', 'i18n');

const texts = (o: unknown, path = ''): [string, string][] => typeof o === 'string' ? [[path, o]]
    : Object.entries((o ?? {}) as Record<string, unknown>).flatMap(([k, v]) => texts(v, path ? `${path}.${k}` : k));

/** Words that would speak of what the club pays us for. */
const SELLS: readonly RegExp[] = [
    /pretplat\p{L}* (kluba|na |za aplikacij|za klub)/iu, /klupsk\p{L}* pretplat/iu, /plan\p{L}* kluba/iu, /(cijen|cjenik)\p{L}* (aplikacij|Na Terenu|programa)/iu,
    /probn\p{L}* (razdoblj|rok|period|mjesec)/iu, /\bpilot/iu, /besplatn\p{L}* (razdoblj|dan|mjesec|do\b)/iu, /nadogradi\p{L}* (plan|klub|paket)/iu,
    /(kupi|platite?|aktiviraj|otključaj)\p{L}* (plan|uprav|teren|dodatak|aplikacij|pristup)/iu, /\b(19|29|49)(,00)? ?€/u,
    /subscription/iu, /\b(free )?trial\b/iu, /(club'?s?|your) plan\b/iu, /upgrade (the|your) (plan|club)/iu, /pricing|premium/iu, /(buy|unlock|activate) (the|a|your) (plan|add-on|access|app)/iu,
];
/** Addresses and sections that lead to it: the console's page, the API's routes, the texts of both consoles. */
const LEADS: readonly RegExp[] = [/\/subscription/u, /\/club\/plan\b/u, /\bclubPlan\b/u, /subscriptionsAdmin/u, /clubSubscriptionService/u];

function sources(dir: string): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
        if (['node_modules', 'ios', 'android', 'dist', 'dist-update', '.expo', '__tests__'].includes(name)) continue;
        const full = join(dir, name);
        if (statSync(full).isDirectory()) out.push(...sources(full));
        else if (/\.tsx?$/.test(name)) out.push(full);
    }
    return out;
}

describe('the phone app sells nothing', () => {
    for (const file of ['HR.json', 'EN.json', 'app/HR.json', 'app/EN.json', 'help/HR.json', 'help/EN.json']) {
        it(`${file}: no price, plan, trial or purchase of Na Terenu`, () => {
            const rows = texts(JSON.parse(readFileSync(join(i18n, file), 'utf8')));
            assert.ok(rows.length > 50, `${file} was read`);
            const bad = rows.flatMap(([k, v]) => SELLS.filter((re) => re.test(v)).map((re) => `${k}: "${v}" (${String(re)})`));
            assert.deepEqual(bad, []);
        });
    }

    it('the search finds what it is for', () => {
        for (const s of ['Pretplata kluba je istekla', 'Plan kluba: Uprava', 'Kupite dodatak Tereni', '19 € mjesečno', 'Probno razdoblje', "The club's plan", 'Start your free trial', 'Upgrade your plan'])
            assert.ok(SELLS.some((re) => re.test(s)), s);
        for (const s of ['Kupite paket 5 × Sat s trenerom', 'Kome ide pretplata?', 'Taj plan članarine ne postoji.', 'Potrebna nadogradnja', 'Buy a pack of 5 × Lesson'])
            assert.ok(!SELLS.some((re) => re.test(s)), s);
    });

    it('no code of the app or the library leads to the plan or its price', () => {
        const files = [...sources(appDir), ...sources(join(appDir, '..', 'library'))];
        assert.ok(files.length > 200);
        const bad = files.flatMap((f) => { const s = readFileSync(f, 'utf8'); return LEADS.filter((re) => re.test(s)).map((re) => `${relative(appDir, f)} ${String(re)}`); });
        assert.deepEqual(bad, []);
    });
});

describe('the read-only sentence', () => {
    const ctx = (over: Partial<ReadOnlyContext> = {}): ReadOnlyContext => ({
        mode: 'klub', activeClubID: 1, activeRoles: ['president'], names: new Map([[1, 'NK Primjer'], [2, 'TK Primjer']]),
        rows: [{ ClubID: 1, Feature: 'treasury' }, { ClubID: 2, Feature: 'ladder' }], ...over,
    });

    it('"Klub": the board reads that the console edits it, a coach the neutral one; only the active club counts', () => {
        assert.deepEqual(readOnlyNote(ctx(), 'treasury'), { key: 'klub.readOnlyBoard' });
        assert.deepEqual(readOnlyNote(ctx({ activeRoles: ['coach'] }), 'treasury'), { key: 'klub.readOnly' });
        assert.equal(readOnlyNote(ctx(), 'ladder'), null);
        assert.equal(readOnlyNote(ctx({ activeClubID: null }), 'treasury'), null);
    });

    it('"Moje": the page\'s own club, or the clubs by name on a page of several', () => {
        const moje = ctx({ mode: 'moje', activeRoles: [] });
        assert.deepEqual(readOnlyNote(moje, 'ladder', 2), { key: 'klub.readOnly' });
        assert.equal(readOnlyNote(moje, 'ladder', 1), null);
        assert.deepEqual(readOnlyNote(moje, 'ladder'), { key: 'klub.readOnlyIn', clubs: 'TK Primjer' });
        assert.equal(readOnlyNote(moje, 'booking'), null);
    });

    it('an older API sends nothing: no note', () => assert.equal(readOnlyNote(ctx({ rows: undefined }), 'treasury'), null));

    it('every gated page of the app draws it', () => {
        const pages: Record<string, string> = {
            KlubMedicalScreen: 'medical', KlubCoachProfileScreen: 'coaches', KlubTreasuryScreen: 'treasury', KlubCourtsScreen: 'booking', KlubLessonsScreen: 'lessons',
            KlubLadderScreen: 'ladder', KlubTournamentsScreen: 'tournaments', BookCourtScreen: 'booking', LessonsScreen: 'lessons', LadderScreen: 'ladder',
            TournamentsScreen: 'tournaments', VolunteeringScreen: 'volunteers',
        };
        for (const [screen, feature] of Object.entries(pages))
            assert.match(readFileSync(join(appDir, 'screens', screen, 'index.tsx'), 'utf8'), new RegExp(`<ReadOnlyNote feature="${feature}"`), screen);
    });
});
