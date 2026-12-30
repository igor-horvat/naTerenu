import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readFileSync } from 'fs';
import { join } from 'path';
import { CLUB_FEATURES, CLUB_FEATURE_KEYS, SPORT_KINDS, clubFeatures, isClubFeature, sportDefaultMonths } from './clubRules';
import { foldText } from './onboardingRules';
import { ClubRequestDto, FeatureParam, SectionDto, sportsJson } from './dto/clubs.dto';

/**
 * Task 69 (PLAN §4.17): THE SPORTS LIST AND WHAT EACH SPORT SWITCHES ON, held together without a database:
 *  - clubFeatures() / CLUB_FEATURES (clubRules.ts) = the list in ClubFeaturesFill between its markers = the library's twin
 *    (app/src/library/services/clubsService.ts; the app's clubRequestView.test.ts runs the library's against this one too);
 *  - the seed of 199_Sports.sql = the transform's = the task's list (kinds, the Pravilnik's classes and intervals);
 *  - the SQL fold (SportOfName, SportsPick, the transform's mapping) = foldText for Croatian text;
 *  - the DTOs. sports.db.spec.ts runs the procs themselves on a throwaway MySQL.
 */
const API = join(__dirname, '../../../..');
const read = (rel: string): string => readFileSync(join(API, rel), 'utf8');
const between = (text: string, begin: string, end: string): string => {
    const i = text.indexOf(begin);
    const j = text.indexOf(end, i);
    if (i < 0 || j < 0) throw new Error(`markers ${begin} / ${end} not found`);
    return text.slice(i + begin.length, j);
};
const codes = (o: object): string[] => validateSync(o).flatMap(function flat(e): string[] {
    return [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
});

/** The features as ClubFeaturesFill lists them: [Feature, Kinds, Task, SortOrder]. */
const sqlFeatures = (): Array<{ key: string; kinds: string[]; task: number; order: number }> => {
    const block = between(read('mysql/proc/Clubs/ClubFeaturesFill.sql'), '-- CLUB-FEATURES-BEGIN', '-- CLUB-FEATURES-END');
    return [...block.matchAll(/SELECT '(\w+)'(?: AS `Feature`)?, '([\w,]+)'(?: AS `Kinds`)?, (\d+)(?: AS `Task`)?, (\d+)/g)]
        .map((m) => ({ key: m[1], kinds: m[2].split(','), task: Number(m[3]), order: Number(m[4]) }));
};

/** The seed rows: Code, NameHr, NameEn, Kind, MedicalMonths, MedicalClass, ClassConfirmed, Aliases, SortOrder. */
interface SeedRow { code: string; hr: string; en: string; kind: string; months: number; cls: string; confirmed: number; aliases: string; order: number }
const seedRows = (sql: string): SeedRow[] => {
    const block = between(sql, '-- SPORTS-SEED-BEGIN', '-- SPORTS-SEED-END');
    const q = "'([^']*)'(?: AS `\\w+`)?";
    const n = '(\\d+)(?: AS `\\w+`)?';
    const re = new RegExp(`SELECT ${q}, ${q}, ${q}, ${q}, ${n}, ${q}, ${n}, ${q}, ${n}`, 'g');
    return [...block.matchAll(re)].map((m) => ({
        code: m[1], hr: m[2], en: m[3], kind: m[4], months: Number(m[5]), cls: m[6], confirmed: Number(m[7]), aliases: m[8], order: Number(m[9]),
    }));
};

/** THE SQL FOLD, as the procs write it, done in TypeScript (what MySQL does with it on utf8mb4 text). */
const SQL_FOLD = /REGEXP_REPLACE\(REPLACE\(REPLACE\(REPLACE\(REPLACE\(REPLACE\(LOWER\((?:TRIM\()?[^)]*\)\)?, 'č', 'c'\), 'ć', 'c'\), 'đ', 'd'\), 'š', 's'\), 'ž', 'z'\), '\[\^a-z0-9\]\+', ''\)/g;
const sqlFold = (s: string): string =>
    s.trim().toLowerCase().replace(/č/g, 'c').replace(/ć/g, 'c').replace(/đ/g, 'd').replace(/š/g, 's').replace(/ž/g, 'z').replace(/[^a-z0-9]+/g, '');

// The task's list (task 69 point 1): the kinds, and at least these sports.
const TASK_SPORTS: Record<string, string[]> = {
    team: ['Nogomet', 'Futsal', 'Rukomet', 'Košarka', 'Odbojka', 'Vaterpolo'],
    racket: ['Tenis', 'Padel', 'Stolni tenis', 'Badminton', 'Squash'],
    individual: ['Atletika', 'Plivanje', 'Gimnastika', 'Judo', 'Karate'],
    other: ['Ostalo'],
};

describe('what each sport switches on: clubFeatures() and its twins (task 69, PLAN §4.17)', () => {
    it('the list: six racket features and the team one, each with the task that builds it (0 = built: courts and booking since task 70, the prices since 71, the lessons since 72, the ladder since 73, the tournaments since 74, a team\'s matches since 79: all seven built)', () => {
        expect(CLUB_FEATURES.map((f) => [f.key, [...f.kinds], f.task])).toEqual([
            ['courts', ['racket'], 0], ['booking', ['racket'], 0], ['courtPrices', ['racket'], 0],
            ['lessons', ['racket'], 0], ['ladder', ['racket'], 0], ['tournaments', ['racket'], 0],
            ['matches', ['team'], 0],
        ]);
        expect([...CLUB_FEATURE_KEYS]).toEqual(CLUB_FEATURES.map((f) => f.key));
        expect([...SPORT_KINDS]).toEqual(['team', 'racket', 'individual', 'other']);
        for (const f of CLUB_FEATURES) expect(isClubFeature(f.key)).toBe(true);
        for (const x of ['', 'Courts', 'fees', 'tennis']) expect(isClubFeature(x)).toBe(false);
    });

    it('THE SQL TWIN: ClubFeaturesFill lists the same features, kinds and tasks in the same order', () => {
        const sql = sqlFeatures();
        expect(sql.map((f) => ({ key: f.key, kinds: f.kinds, task: f.task })))
            .toEqual(CLUB_FEATURES.map((f) => ({ key: f.key, kinds: [...f.kinds], task: f.task })));
        expect(sql.map((f) => f.order)).toEqual([...sql.map((f) => f.order)].sort((a, b) => a - b));
        const fill = read('mysql/proc/Clubs/ClubFeaturesFill.sql');
        // offered = an ACTIVE section of a kind that offers it; on = offered, built, not switched off (no row = on)
        expect(fill).toMatch(/s\.`ClubID` = c\.`ClubID` AND s\.`Active` = 1 AND FIND_IN_SET\(sp\.`Kind`, f\.`Kinds`\) > 0\), 1, 0\)/);
        expect(fill).toMatch(/IFNULL\(w\.`Enabled`, 1\)/);
        expect(fill).toMatch(/SET `IsOn` = IF\(`Offered` = 1 AND `Task` = 0 AND `Enabled` = 1, 1, 0\)/);
    });

    it('THE LIBRARY TWIN: app/src/library/services/clubsService.ts carries the same list and the same rule', () => {
        const lib = readFileSync(join(API, '../app/src/library/services/clubsService.ts'), 'utf8');
        const block = between(lib, 'export const CLUB_FEATURES', '\n];');
        const rows = [...block.matchAll(/\{ key: '(\w+)', kinds: \[([^\]]*)\], task: (\d+) \}/g)]
            .map((m) => ({ key: m[1], kinds: m[2].split(',').map((k) => k.trim().replace(/'/g, '')).filter(Boolean), task: Number(m[3]) }));
        expect(rows).toEqual(CLUB_FEATURES.map((f) => ({ key: f.key, kinds: [...f.kinds], task: f.task })));
        expect(lib).toMatch(/export type SportKind = 'team' \| 'racket' \| 'individual' \| 'other';/);
        expect(lib).toMatch(/on: offered && built && enabled/);
    });

    it('every mix of kinds and switches: offered when a kind offers it, on only when offered, built and not switched off', () => {
        const kinds = [...SPORT_KINDS];
        for (let mask = 0; mask < 1 << kinds.length; mask++) {
            const have = kinds.filter((_, i) => (mask & (1 << i)) !== 0);
            for (let off = 0; off < 1 << CLUB_FEATURES.length; off++) {
                const offKeys = CLUB_FEATURES.filter((_, i) => (off & (1 << i)) !== 0).map((f) => f.key);
                const got = clubFeatures({ kinds: have, off: offKeys });
                expect(got.map((f) => f.key)).toEqual(CLUB_FEATURES.map((f) => f.key));
                for (const f of got) {
                    const def = CLUB_FEATURES.find((x) => x.key === f.key)!;
                    expect(f.offered).toBe(def.kinds.some((k) => have.includes(k)));
                    expect(f.built).toBe(def.task === 0);
                    expect(f.enabled).toBe(!offKeys.includes(f.key));
                    expect(f.on).toBe(f.offered && f.built && f.enabled);
                }
            }
        }
        // the two clubs of the demo: a tennis club is offered the six racket ones (courts and booking on since task 70, the prices
        // since 71, the lessons since 72, the ladder since 73, the tournaments since 74), a football club a team's matches (task 79)
        expect(clubFeatures({ kinds: ['racket'] }).filter((f) => f.offered).map((f) => f.task)).toEqual([0, 0, 0, 0, 0, 0]);
        expect(clubFeatures({ kinds: ['team'] }).filter((f) => f.offered).map((f) => f.key)).toEqual(['matches']);
        expect(clubFeatures({ kinds: ['team', 'racket'] }).filter((f) => f.on).map((f) => f.key)).toEqual(['courts', 'booking', 'courtPrices', 'lessons', 'ladder', 'tournaments', 'matches']);
        expect(clubFeatures({ kinds: ['racket'], off: ['booking'] }).filter((f) => f.on).map((f) => f.key)).toEqual(['courts', 'courtPrices', 'lessons', 'ladder', 'tournaments']);
        expect(clubFeatures({ kinds: ['team'] }).filter((f) => f.on).map((f) => f.key)).toEqual(['matches']);
        expect(clubFeatures({ kinds: ['individual', 'other'] }).filter((f) => f.offered)).toEqual([]);
    });

    it('a feature is switched by its key only (FeatureParam): an unknown one is 42206', () => {
        expect(codes(plainToInstance(FeatureParam, { ClubID: 3, Feature: 'ladder' }))).toEqual([]);
        expect(codes(plainToInstance(FeatureParam, { ClubID: 3, Feature: 'fees' }))).toContain('42206');
    });
});

describe('the sports list: the seed, the Pravilnik\'s intervals, the transform (task 69 points 1-2)', () => {
    const table = read('mysql/tables/199_Sports.sql');
    const rows = seedRows(table);

    it('the seed holds the task\'s sports with their kinds, in the list\'s order, Ostalo last', () => {
        for (const [kind, names] of Object.entries(TASK_SPORTS)) {
            for (const name of names) expect({ name, kind: rows.find((r) => r.hr === name)?.kind }).toEqual({ name, kind });
        }
        expect(rows.length).toBe(Object.values(TASK_SPORTS).flat().length);
        expect(rows.map((r) => r.order)).toEqual([...rows.map((r) => r.order)].sort((a, b) => a - b));
        expect(rows[rows.length - 1]).toMatchObject({ code: 'ostalo', kind: 'other' });
        expect(rows.filter((r) => r.kind === 'other').map((r) => r.code)).toEqual(['ostalo']);
        for (const r of rows) expect(SPORT_KINDS as readonly string[]).toContain(r.kind);
    });

    it('A CODE IS ITS CROATIAN NAME FOLDED (the transform maps today\'s sections by it); names and aliases are unique', () => {
        for (const r of rows) {
            expect({ code: r.code, folded: foldText(r.hr) }).toEqual({ code: r.code, folded: r.code });
            for (const a of r.aliases.split(',').filter(Boolean)) expect(foldText(a)).toBe(a);
        }
        const keys = rows.flatMap((r) => [r.code, foldText(r.en), ...r.aliases.split(',').filter(Boolean)]);
        const byKey = new Map<string, string>();
        for (const r of rows) for (const k of [r.code, foldText(r.en), ...r.aliases.split(',').filter(Boolean)]) {
            expect({ key: k, sport: byKey.get(k) ?? r.code }).toEqual({ key: k, sport: r.code });
            byKey.set(k, r.code);
        }
        expect(keys.length).toBeGreaterThan(rows.length);
    });

    it('THE INTERVALS (Pravilnik NN 27/2026, čl. 6): class IA every 24 months, every other class 12; a sport not in Prilog I 12, unconfirmed', () => {
        expect(table).toMatch(/NN 27\/2026/);
        expect(table).toMatch(/čl\. 6/);
        for (const r of rows) {
            if (r.confirmed === 1) {
                expect(r.cls).toMatch(/^(IA|IB|IC|IIA|IIB|IIC|IIIA|IIIB|IIIC)$/);
                expect({ code: r.code, months: r.months }).toEqual({ code: r.code, months: r.cls === 'IA' ? 24 : 12 });
            } else {
                expect({ code: r.code, cls: r.cls, months: r.months }).toEqual({ code: r.code, cls: '', months: 12 });
            }
            expect(sportDefaultMonths({ MedicalMonths: r.months })).toBe(r.months);
        }
        expect([sportDefaultMonths(null), sportDefaultMonths({ MedicalMonths: 0 }), sportDefaultMonths({ MedicalMonths: 30 })]).toEqual([12, 12, 12]);
        // the two the Pravilnik does not name (the task's result says so)
        expect(rows.filter((r) => r.confirmed === 0).map((r) => r.code)).toEqual(['futsal', 'ostalo']);
    });

    it('the transform seeds the same rows and is folded back into tables/ (Sections.SportID NOT NULL, its key and foreign key)', () => {
        const tr = read('mysql/transform/ver20_to_ver21.sql');
        expect(seedRows(tr)).toEqual(rows);
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(21);   // 22 since task 70
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(20\),\s*\(21\)/);
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\)[\s\S]*21/);
        const sections = read('mysql/tables/205_Sections.sql');
        expect(sections).toMatch(/`SportID`\s+int(\(11\))? UNSIGNED NOT NULL/i);
        expect(sections).toMatch(/KEY `IX_Sections_SportID` \(`SportID`, `Active`\)/);
        expect(sections).toMatch(/CONSTRAINT `FK_Sections_Sports`\s+FOREIGN KEY \(`SportID`\) REFERENCES `Sports` \(`SportID`\)/);
        // the column is made NOT NULL only after every row has a sport, and only once
        expect(tr.indexOf('-- SECTION-FOLD-END')).toBeLessThan(tr.indexOf('MODIFY COLUMN `SportID`'));
        expect(tr).toMatch(/COLUMN_NAME = 'SportID' AND IS_NULLABLE = 'YES'/);
    });

    it('THE SQL FOLD is one expression in SportOfName, SportsPick and the transform, and folds Croatian text as foldText does', () => {
        for (const f of ['mysql/proc/Sports/SportOfName.sql', 'mysql/proc/Sports/SportsPick.sql', 'mysql/transform/ver20_to_ver21.sql']) {
            expect({ f, uses: (read(f).match(SQL_FOLD) ?? []).length > 0 }).toEqual({ f, uses: true });
        }
        const samples = ['Nogomet', 'KOŠARKA', ' Stolni  tenis ', 'Vaterpolo!', 'Škola tenisa U-10', 'Đakovo', 'Žnj-ć', 'šah 2', 'Mali nogomet', 'Ping-pong',
            'Odbojka na pijesku', 'ČĆĐŠŽ čćđšž', ''];
        for (const s of samples) expect({ s, sql: sqlFold(s) }).toEqual({ s, sql: foldText(s) });
        // the transform's mapping on today's typed names (the demo's, the e2e scripts', a coach's typing)
        const map = (name: string): string => {
            const f = sqlFold(name);
            const hit = rows.find((r) => r.kind !== 'other' && f !== '' && (r.code === f || sqlFold(r.en) === f || r.aliases.split(',').includes(f)));
            return hit ? hit.code : 'ostalo';
        };
        expect(['Nogomet', 'nogomet', 'NOGOMET ', 'Football', 'soccer', 'Mali nogomet', 'Košarka', 'Kosarka', 'Stolni tenis', 'ping pong', 'Šah', 'Spec', 'e2e-ready', 'Tenis', 'tennis']
            .map((n) => [n, map(n)])).toEqual([
            ['Nogomet', 'nogomet'], ['nogomet', 'nogomet'], ['NOGOMET ', 'nogomet'], ['Football', 'nogomet'], ['soccer', 'nogomet'],
            ['Mali nogomet', 'futsal'], ['Košarka', 'kosarka'], ['Kosarka', 'kosarka'], ['Stolni tenis', 'stolnitenis'], ['ping pong', 'stolnitenis'],
            ['Šah', 'ostalo'], ['Spec', 'ostalo'], ['e2e-ready', 'ostalo'], ['Tenis', 'tenis'], ['tennis', 'tenis'],
        ]);
    });
});

describe('the DTOs: a section by its sport, a request\'s sports (task 69)', () => {
    it('a section: a SportID, Ostalo\'s name with it, or the name alone as before; the months optional (the sport\'s default)', () => {
        expect(codes(plainToInstance(SectionDto, { SportID: 7 }))).toEqual([]);
        expect(codes(plainToInstance(SectionDto, { SportID: 17, Sport: 'Šah', MedicalMonths: 24 }))).toEqual([]);
        expect(codes(plainToInstance(SectionDto, { Sport: 'Nogomet', MedicalMonths: 12 }))).toEqual([]);
        expect(codes(plainToInstance(SectionDto, { SportID: -1 }))).toContain('42204');
        expect(codes(plainToInstance(SectionDto, {}))).toContain('42045');
        expect(codes(plainToInstance(SectionDto, { SportID: 7, MedicalMonths: 25 }))).toContain('42046');
    });

    it('a request\'s sports: at most 10, each a positive SportID (Ostalo with its name); sent to the proc as JSON', () => {
        const base = { Oib: '48273159607', LegalName: 'Teniski klub Proba', ShortName: 'TK Proba', RoleClaimed: 'president' };
        const sportsCodes = (Sports: unknown) => codes(plainToInstance(ClubRequestDto, { ...base, Sports })).filter((c) => c === '42205');
        expect(sportsCodes([{ SportID: 7 }, { SportID: 17, Name: 'Šah' }])).toEqual([]);
        expect(sportsCodes(undefined)).toEqual([]);
        expect(sportsCodes([{ SportID: 0 }])).toEqual(['42205']);
        expect(sportsCodes('tenis')).toEqual(['42205']);
        expect(sportsCodes(Array.from({ length: 11 }, (_, i) => ({ SportID: i + 1 })))).toEqual(['42205']);
        expect(sportsJson(undefined)).toBeNull();
        expect(JSON.parse(sportsJson([{ SportID: 7 }, { SportID: 17, Name: ' Šah ' }]) ?? '')).toEqual([{ SportID: 7, Name: '' }, { SportID: 17, Name: 'Šah' }]);
    });

    it('GET /clubs/sports is declared before GET /clubs/:ClubID (a path parameter would catch it)', () => {
        const ctl = read('src/modules/core/clubs/clubs.controller.ts');
        expect(ctl.indexOf("@Get('/sports')")).toBeGreaterThan(0);
        expect(ctl.indexOf("@Get('/sports')")).toBeLessThan(ctl.indexOf("@Get('/:ClubID')"));
    });
});
