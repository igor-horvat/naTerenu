import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { CLUB_FEATURES, SPORT_KINDS, clubFeatures } from './clubRules';

/** The racket six (tasks 70-74) and the team's matches (task 79): which kind offers which. */
const RACKET = CLUB_FEATURES.filter((f) => f.kinds.includes('racket'));
const TEAM = CLUB_FEATURES.filter((f) => f.kinds.includes('team'));

const API_ROOT = join(__dirname, '../../../..');

/**
 * TASK 69 ON THE REAL DATABASE (PLAN §4.17): the sports list and what each sport switches on.
 *
 *   npx jest sports.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 *
 *  1. ClubFeaturesGet (ClubFeaturesFill) against clubFeatures() for EVERY MIX of the four kinds (active sections; an inactive
 *     section of the others) and EVERY SET of switched-off features; ClubFeatureCheck's codes; ClubFeatureSet's rules.
 *  2. The demo: TK Primjer (a Tenis section) is offered the six racket features, each "comes with task N"; NK Primjer none.
 *  3. ClubSectionSave with a sport of the list, with Ostalo and its name, by a name alone (old clients), and its refusals.
 *  4. A club request with sports (ClubRequestCreate -> AdminClubRequestApprove): the sections made with the default interval;
 *     our admin's new club (AdminClubCreate) the same.
 *  5. THE TRANSFORM (ver20_to_ver21.sql) on sections without a sport: the mapping by the folded name, the rest under Ostalo
 *     with their text, the demo's sections untouched, run twice (idempotent). Its DDL commits: it runs last.
 * The database is thrown away with the run; the throw-away clubs stay in it until then.
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

/** An OIB with a valid check digit (ISO 7064, MOD 11,10) from ten digits. */
const oibOf = (ten: string): string => {
    let a = 10;
    for (let i = 0; i < 10; i++) {
        a = (a + Number(ten[i])) % 10;
        if (a === 0) a = 10;
        a = (a * 2) % 11;
    }
    return ten + String((11 - a) % 10);
};

describeWithMysql('the sports list and what each sport switches on, on the real database (task 69)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    const stamp = String(Date.now()).slice(-7);
    let clubNo = 0;
    const sport: Record<string, number> = {};
    let admin = 0;
    const users: number[] = [];

    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const call = async (name: string, params: unknown[]): Promise<Sets> => {
        const [res] = await conn.query<RowDataPacket[][]>(`CALL \`${name}\`(${params.map(() => '?').join(', ')})`, params);
        const out = { exit: -1 } as Sets;
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Row;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const tag = first['_set'];
            const name2 = typeof tag === 'string' ? tag : '';
            if (name2) out[name2] = rs as Row[];
        }
        return out;
    };
    const mkClub = async (status = 'active'): Promise<number> => {
        clubNo += 1;
        return ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [oibOf(`7${stamp}${String(clubNo).padStart(2, '0')}`), `Sport spec ${stamp} ${String(clubNo)}`, `Sport ${String(clubNo)}`, `sport-spec-${stamp}-${String(clubNo)}`, status]);
    };
    const role = (clubID: number, userID: number, r: string): Promise<number> =>
        ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, CURDATE())', [clubID, userID, r]);
    const section = (clubID: number, code: string, name: string, active = 1, months = 12): Promise<number> =>
        ins('INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `MedicalMonths`, `Active`) VALUES (?, ?, ?, ?, ?)', [clubID, sport[code], name, months, active]);
    const features = async (clubID: number): Promise<Row[]> => {
        await conn.query('CALL `ClubFeaturesGet`(?)', [clubID]);
        return rows('SELECT `Feature`, `Task`, `Offered`, `Enabled`, `IsOn` FROM `tmpClubFeatures` WHERE `ClubID` = ? ORDER BY `SortOrder`', [clubID]);
    };
    const featureCheck = async (clubID: number, key: string): Promise<number> => {
        await conn.query('CALL `ClubFeatureCheck`(?, ?, @fc)', [clubID, key]);
        return Number((await rows('SELECT @fc AS c'))[0]['c']);
    };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4' });
        for (const r of await rows('SELECT `SportID`, `Code` FROM `Sports`')) sport[String(r['Code'])] = Number(r['SportID']);
        admin = Number((await rows('SELECT `UserID` FROM `Users` WHERE `Role` = 0 AND `Activity` = 1 AND `DeletedAt` IS NULL ORDER BY `UserID` LIMIT 1'))[0]?.['UserID'] ?? 0);
        for (const r of await rows('SELECT `UserID` FROM `Users` WHERE `Role` = 2 AND `Activity` = 1 AND `DeletedAt` IS NULL ORDER BY `UserID` LIMIT 6')) users.push(Number(r['UserID']));
        if (!admin || users.length < 6) throw new Error('the demo database needs our admin and six accounts');
    });
    afterAll(async () => {
        await conn?.end();
        await server().stop();
    });

    it('the seed is there: 17 sports, Ostalo the one of kind other', async () => {
        const list = await call('SportsList', []);
        expect(list.exit).toBe(0);
        expect(list['sports'].length).toBe(17);
        expect(list['sports'].filter((r) => r['Kind'] === 'other').map((r) => r['Code'])).toEqual(['ostalo']);
        expect(list['sports'].map((r) => r['Code'])).toEqual(expect.arrayContaining(['nogomet', 'futsal', 'tenis', 'padel', 'stolnitenis', 'badminton', 'squash', 'judo']));
    });

    it('CLUBFEATURESFILL = clubFeatures() FOR EVERY MIX of kinds (active sections; the others inactive) and switched-off features', async () => {
        const club = await mkClub();
        const ofKind: Record<string, [string, string]> = { team: ['nogomet', 'Nogomet'], racket: ['tenis', 'Tenis'], individual: ['judo', 'Judo'], other: ['ostalo', 'Šah'] };
        const kinds = [...SPORT_KINDS];
        let compared = 0;
        for (let mask = 0; mask < 1 << kinds.length; mask++) {
            const have = kinds.filter((_, i) => (mask & (1 << i)) !== 0);
            await conn.query('DELETE FROM `Sections` WHERE `ClubID` = ?', [club]);
            // an active section of each kind in the mix, an INACTIVE one of every other kind (it offers nothing)
            for (const k of kinds) await section(club, ofKind[k][0], ofKind[k][1], have.includes(k) ? 1 : 0);
            for (let off = 0; off < 1 << CLUB_FEATURES.length; off++) {
                const offKeys = CLUB_FEATURES.filter((_, i) => (off & (1 << i)) !== 0).map((f) => f.key);
                await conn.query('DELETE FROM `ClubFeatureSwitches` WHERE `ClubID` = ?', [club]);
                // a switched-off feature is a row with Enabled 0; some others a row with Enabled 1 (= no row)
                for (const [i, f] of CLUB_FEATURES.entries()) {
                    if (offKeys.includes(f.key)) await conn.query('INSERT INTO `ClubFeatureSwitches` (`ClubID`, `Feature`, `Enabled`) VALUES (?, ?, 0)', [club, f.key]);
                    else if ((off + i) % 3 === 0) await conn.query('INSERT INTO `ClubFeatureSwitches` (`ClubID`, `Feature`, `Enabled`) VALUES (?, ?, 1)', [club, f.key]);
                }
                const got = (await features(club)).map((r) => ({ key: r['Feature'], task: Number(r['Task']), offered: Number(r['Offered']) === 1, enabled: Number(r['Enabled']) === 1, on: Number(r['IsOn']) === 1 }));
                const want = clubFeatures({ kinds: have, off: offKeys }).map((f) => ({ key: f.key, task: f.task, offered: f.offered, enabled: f.enabled, on: f.on }));
                expect({ have, offKeys, got }).toEqual({ have, offKeys, got: want });
                compared += 1;
            }
        }
        expect(compared).toBe(16 * (1 << CLUB_FEATURES.length));   // 16 * 128 since task 79's seventh
    });

    it('ClubFeatureCheck: 0 only when on; 118035 unknown, 118036 not offered, 118037 offered but off or not built', async () => {
        const tennis = await mkClub();
        await section(tennis, 'tenis', 'Tenis');
        const football = await mkClub();
        await section(football, 'nogomet', 'Nogomet');
        expect(await featureCheck(tennis, 'nonsense')).toBe(118035);
        expect(await featureCheck(football, 'courts')).toBe(118036);
        // offered and on by default: a built one answers 0 (courts and booking since task 70), one still to come 118037; a feature
        // of the other kind 118036 (task 79: the team's matches to a tennis club, the racket six to a football club)
        for (const f of RACKET) expect({ f: f.key, code: await featureCheck(tennis, f.key) }).toEqual({ f: f.key, code: f.task === 0 ? 0 : 118037 });
        for (const f of TEAM) expect({ f: f.key, code: await featureCheck(tennis, f.key) }).toEqual({ f: f.key, code: 118036 });
        for (const f of TEAM) expect({ f: f.key, code: await featureCheck(football, f.key) }).toEqual({ f: f.key, code: 0 });
    });

    it('ClubFeatureSet: the president only, an offered feature only; the row answers what it was; a closed club takes no switch', async () => {
        const club = await mkClub();
        await section(club, 'padel', 'Padel');
        const [pres, sec, outsider] = users;
        await role(club, pres, 'president');
        await role(club, sec, 'secretary');
        expect((await call('ClubFeatureSet', [outsider, club, 'ladder', 0])).exit).toBe(117001);
        expect((await call('ClubFeatureSet', [sec, club, 'ladder', 0])).exit).toBe(117002);
        expect((await call('ClubFeatureSet', [pres, club, 'nonsense', 0])).exit).toBe(118035);
        const off = await call('ClubFeatureSet', [pres, club, 'ladder', 0]);
        expect(off.exit).toBe(0);
        expect(off['feature'][0]).toMatchObject({ Feature: 'ladder', Task: 0, Offered: 1, Enabled: 0, IsOn: 0, Before: 1 });
        const on = await call('ClubFeatureSet', [pres, club, 'ladder', 1]);
        expect(on['feature'][0]).toMatchObject({ Enabled: 1, Before: 0 });
        // a club whose sports do not offer it
        const team = await mkClub();
        await section(team, 'rukomet', 'Rukomet');
        await role(team, pres, 'president');
        expect((await call('ClubFeatureSet', [pres, team, 'courts', 0])).exit).toBe(118036);
        await conn.query("UPDATE `Clubs` SET `Status` = 'closed' WHERE `ClubID` = ?", [club]);
        expect((await call('ClubFeatureSet', [pres, club, 'ladder', 0])).exit).toBe(117003);
    });

    it('THE DEMO: TK Primjer is offered the six racket features (courts and booking on, the rest "dolazi sa zadatkom N"), NK Primjer the team\'s matches (task 79); ClubGet and ClubsMine carry them', async () => {
        const tk = Number((await rows("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer'"))[0]?.['ClubID'] ?? 0);
        const nk = Number((await rows("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer'"))[0]?.['ClubID'] ?? 0);
        expect(tk).toBeGreaterThan(0);
        expect(nk).toBeGreaterThan(0);
        const tkf = (await features(tk)).filter((r) => Number(r['Offered']) === 1);
        expect(tkf.map((r) => [r['Feature'], Number(r['Task']), Number(r['IsOn'])])).toEqual(RACKET.map((f) => [f.key, f.task, f.task === 0 ? 1 : 0]));
        expect((await features(nk)).filter((r) => Number(r['Offered']) === 1).map((r) => [r['Feature'], Number(r['IsOn'])])).toEqual(TEAM.map((f) => [f.key, 1]));
        // the president of each: GET /clubs/:id's `features` (the offered ones), GET /clubs' `features` and `sports`
        const presOf = async (clubID: number): Promise<number> => Number((await rows("SELECT `UserID` FROM `ClubRoles` WHERE `ClubID` = ? AND `Role` = 'president' AND `Active` = 1 LIMIT 1", [clubID]))[0]['UserID']);
        const tkPres = await presOf(tk);
        const got = await call('ClubGet', [tkPres, tk]);
        expect(got.exit).toBe(0);
        expect((got['features'] ?? []).map((r) => r['Feature'])).toEqual(RACKET.map((f) => f.key));
        expect((got['sections'] ?? []).map((r) => [r['SportCode'], r['SportKind'], r['SportNameEn']])).toEqual([['tenis', 'racket', 'Tennis']]);
        const mine = await call('ClubsMine', [tkPres]);
        expect((mine['features'] ?? []).filter((r) => Number(r['ClubID']) === tk).map((r) => r['Feature'])).toEqual(RACKET.map((f) => f.key));
        expect((mine['sports'] ?? []).filter((r) => Number(r['ClubID']) === tk).map((r) => r['Code'])).toEqual(['tenis']);
        const nkPres = await presOf(nk);
        const nkGet = await call('ClubGet', [nkPres, nk]);
        expect((nkGet['features'] ?? []).map((r) => r['Feature'])).toEqual(TEAM.map((f) => f.key));
        expect((nkGet['sections'] ?? []).map((r) => r['SportCode'])).toEqual(['nogomet']);
    });

    it('ClubSectionSave: a sport of the list, Ostalo with its name, a name alone; the default interval; one section per sport (117028)', async () => {
        const club = await mkClub();
        const [pres, sec, treas] = users;
        await role(club, pres, 'president');
        await role(club, sec, 'secretary');
        await role(club, treas, 'treasurer');
        const save = (u: number, id: number, sportID: number, name: string, months: number, active = 1) =>
            call('ClubSectionSave', [u, club, id, sportID, name, months, active]);
        const one = async (id: number): Promise<Row> => (await rows('SELECT s.`SportID`, s.`Sport`, s.`MedicalMonths`, s.`Active` FROM `Sections` s WHERE s.`SectionID` = ?', [id]))[0];

        // a sport of the list, no months: the sport's default (12); its name is the list's whatever was typed
        const t = await save(pres, 0, sport['tenis'], 'whatever', 0);
        expect(t.exit).toBe(0);
        const tID = Number(t['section'][0]['SectionID']);
        expect(await one(tID)).toMatchObject({ SportID: sport['tenis'], Sport: 'Tenis', MedicalMonths: 12, Active: 1 });
        // the months stay editable (1..24); outside: 117006
        expect((await save(sec, tID, sport['tenis'], '', 6)).exit).toBe(0);
        expect((await one(tID))['MedicalMonths']).toBe(6);
        expect((await save(sec, tID, sport['tenis'], '', 25)).exit).toBe(117006);
        // one active section per sport and club
        expect((await save(pres, 0, sport['tenis'], '', 12)).exit).toBe(117028);
        // Ostalo with the club's own name; another Ostalo with another name is fine; the same name again is not
        const o = await save(pres, 0, sport['ostalo'], 'Šah', 24);
        expect(o.exit).toBe(0);
        expect(await one(Number(o['section'][0]['SectionID']))).toMatchObject({ SportID: sport['ostalo'], Sport: 'Šah', MedicalMonths: 24 });
        expect((await save(pres, 0, sport['ostalo'], 'Kriket', 0)).exit).toBe(0);
        expect((await save(pres, 0, sport['ostalo'], 'šah', 12)).exit).toBe(117028);
        expect((await save(pres, 0, sport['ostalo'], 'x', 12)).exit).toBe(118032);
        // Ostalo with a name of the list is that sport
        const k = await save(pres, 0, sport['ostalo'], 'kosarka', 0);
        expect(k.exit).toBe(0);
        expect(await one(Number(k['section'][0]['SectionID']))).toMatchObject({ SportID: sport['kosarka'], Sport: 'Košarka' });
        // A NAME ALONE (an old client: {"Sport":"Nogomet","MedicalMonths":12}): the sport by its name, else Ostalo
        const n = await save(pres, 0, 0, 'Football', 12);
        expect(await one(Number(n['section'][0]['SectionID']))).toMatchObject({ SportID: sport['nogomet'], Sport: 'Nogomet' });
        const h = await save(pres, 0, 0, 'Hokej na travi', 12);
        expect(await one(Number(h['section'][0]['SectionID']))).toMatchObject({ SportID: sport['ostalo'], Sport: 'Hokej na travi' });
        expect((await save(pres, 0, 0, '', 12)).exit).toBe(117006);
        // an unknown sport, an inactive one for a new section (the sections that have it keep it), a role without the right
        expect((await save(pres, 0, 999999, '', 12)).exit).toBe(118031);
        const p = await save(pres, 0, sport['padel'], '', 12);
        await conn.query("UPDATE `Sports` SET `Active` = 0 WHERE `Code` = 'squash'");
        try {
            expect((await save(pres, 0, sport['squash'], '', 12)).exit).toBe(118031);
        } finally {
            await conn.query("UPDATE `Sports` SET `Active` = 1 WHERE `Code` = 'squash'");
        }
        expect((await save(pres, Number(p['section'][0]['SectionID']), sport['padel'], '', 3)).exit).toBe(0);
        expect((await save(treas, 0, sport['judo'], '', 12)).exit).toBe(117002);
        // another club's section id
        const other = await mkClub();
        const theirs = await section(other, 'judo', 'Judo');
        expect((await save(pres, theirs, sport['judo'], '', 12)).exit).toBe(117019);
        // what the club is offered follows its active sections: Tenis (and Padel) offer the racket six; switched off, none
        expect((await features(club)).filter((r) => Number(r['Offered']) === 1).length).toBe(CLUB_FEATURES.length);
        expect((await save(pres, tID, sport['tenis'], '', 6, 0)).exit).toBe(0);
        expect((await features(club)).filter((r) => Number(r['Offered']) === 1).length).toBe(CLUB_FEATURES.length);   // Padel still
        expect((await save(pres, Number(p['section'][0]['SectionID']), sport['padel'], '', 3, 0)).exit).toBe(0);
        // Košarka and Nogomet (above) are still active: the team's matches only (task 79)
        expect((await features(club)).filter((r) => Number(r['Offered']) === 1).map((r) => r['Feature'])).toEqual(TEAM.map((f) => f.key));
        // switched back on: the sport's one active section again
        expect((await save(pres, tID, sport['tenis'], '', 6, 1)).exit).toBe(0);
    });

    it('A CLUB REQUEST WITH SPORTS: kept with the request, our admin sees them, the approval makes the sections with the default interval', async () => {
        const asker = users[3];
        const oib = oibOf(`3${stamp}88`);
        const sports = JSON.stringify([{ SportID: sport['tenis'], Name: '' }, { SportID: sport['ostalo'], Name: 'Pickleball' }, { SportID: sport['tenis'] }]);
        const args = (o: string, s: string | null) => [asker, o, `Teniski klub Proba ${stamp}`, `TK Proba ${stamp}`, `tk-proba-${stamp}`, 'Ulica 1', '10000', 'Zagreb', '',
            'udruga', 0, 0, 'single', 2001, 'president', '', '', '', s];
        // refusals first: not a sport, Ostalo without a name, more than ten, not an array
        expect((await call('ClubRequestCreate', args(oib, JSON.stringify([{ SportID: 999999 }])))).exit).toBe(118031);
        expect((await call('ClubRequestCreate', args(oib, JSON.stringify([{ SportID: sport['ostalo'], Name: 'x' }])))).exit).toBe(118032);
        expect((await call('ClubRequestCreate', args(oib, JSON.stringify(Object.entries(sport).filter(([c]) => c !== 'ostalo').slice(0, 11).map(([, id]) => ({ SportID: id })))))).exit).toBe(118033);
        expect((await call('ClubRequestCreate', args(oib, JSON.stringify({ SportID: sport['tenis'] })))).exit).toBe(118031);
        const made = await call('ClubRequestCreate', args(oib, sports));
        expect(made.exit).toBe(0);
        const req = made['request'][0];
        expect(Number(req['Sports'])).toBe(2);   // Tenis once, Pickleball under Ostalo
        const requestID = Number(req['RequestID']);
        const clubID = Number(req['ClubID']);
        // our admin's view: the request's sports and the list's columns
        const got = await call('AdminClubRequestGet', [admin, requestID]);
        expect((got['sports'] ?? []).map((r) => [r['Code'], r['Name'], Number(r['MedicalMonths'])])).toEqual([['tenis', '', 12], ['ostalo', 'Pickleball', 12]]);
        const list = await call('AdminClubRequestsList', [admin, 'open']);
        expect(list['requests'].find((r) => Number(r['RequestID']) === requestID)).toMatchObject({ SportsHr: 'Tenis, Pickleball', SportsEn: 'Tennis, Pickleball' });
        // the approval needs the signed DPA with its file
        expect((await call('AdminClubRequestApprove', [admin, requestID])).exit).toBe(117024);
        await ins("INSERT INTO `ClubContracts` (`ClubID`, `Kind`, `Status`, `SignedOn`, `FileS3Key`, `FileName`) VALUES (?, 'dpa', 'signed', CURDATE(), ?, 'dpa.pdf')", [clubID, `contracts/${String(clubID)}/spec.pdf`]);
        const ok = await call('AdminClubRequestApprove', [admin, requestID]);
        expect(ok.exit).toBe(0);
        expect((ok['sections'] ?? []).map((r) => [Number(r['SportID']), r['Sport'], Number(r['MedicalMonths'])]))
            .toEqual([[sport['tenis'], 'Tenis', 12], [sport['ostalo'], 'Pickleball', 12]]);
        expect((await rows('SELECT `Status` FROM `Clubs` WHERE `ClubID` = ?', [clubID]))[0]['Status']).toBe('setup');
        // the club is offered the racket six at once (Pickleball under Ostalo offers nothing)
        expect((await features(clubID)).filter((r) => Number(r['Offered']) === 1).map((r) => r['Feature'])).toEqual(RACKET.map((f) => f.key));
        // the list of clubs filters by a sport and names them in both languages
        const clubs = await call('AdminClubsList', [admin, '', '', sport['tenis']]);
        const row = clubs['clubs'].find((r) => Number(r['ClubID']) === clubID);
        expect(row).toMatchObject({ SportsHr: 'Tenis, Pickleball', SportsEn: 'Tennis, Pickleball' });
        expect(clubs['clubs'].every((r) => String(r['SportIDs']).split(',').map(Number).includes(sport['tenis']))).toBe(true);
        // a request without sports still works (the board adds sections later)
        expect((await call('ClubRequestCreate', [asker, oibOf(`4${stamp}77`), `Klub bez sporta ${stamp}`, `KBS ${stamp}`, `kbs-${stamp}`, '', '', '', '',
            'udruga', 0, 0, 'single', null, 'president', '', '', '', null])).exit).toBe(0);
    });

    it('our admin\'s new club asks the same: AdminClubCreate makes the sections in the same transaction', async () => {
        const r = await call('AdminClubCreate', [admin, oibOf(`5${stamp}66`), `Padel klub ${stamp}`, `PK ${stamp}`, `pk-${stamp}`, '', '', '', 'udruga', 0, 0, 'single',
            JSON.stringify([{ SportID: sport['padel'] }, { SportID: sport['plivanje'] }])]);
        expect(r.exit).toBe(0);
        expect(Number(r['club'][0]['Sections'])).toBe(2);
        const clubID = Number(r['club'][0]['ClubID']);
        expect((await rows('SELECT s.`Sport`, s.`MedicalMonths` FROM `Sections` s WHERE s.`ClubID` = ? ORDER BY s.`SectionID`', [clubID])).map((x) => [x['Sport'], x['MedicalMonths']]))
            .toEqual([['Padel', 12], ['Plivanje', 12]]);
        // a refused sport leaves no club behind
        const bad = await call('AdminClubCreate', [admin, oibOf(`6${stamp}55`), `Krivi ${stamp}`, `KR ${stamp}`, `kr-${stamp}`, '', '', '', 'udruga', 0, 0, 'single', JSON.stringify([{ SportID: 999999 }])]);
        expect(bad.exit).toBe(118031);
        expect(await rows('SELECT 1 FROM `Clubs` WHERE `Slug` = ?', [`kr-${stamp}`])).toEqual([]);
    });

    it('AdminSportSave: our admin adds a sport and renames one (its sections follow); Ostalo stays Ostalo; others are refused', async () => {
        const [pres] = users;
        const save = (u: number, id: number, code: string, hr: string, en: string, kind: string, months: number, active = 1) =>
            call('AdminSportSave', [u, id, code, hr, en, kind, months, '', 500, active]);
        expect((await save(pres, 0, 'kriket', 'Kriket', 'Cricket', 'team', 12)).exit).toBe(115203);
        const added = await save(admin, 0, 'kriket', 'Kriket', 'Cricket', 'team', 12);
        expect(added.exit).toBe(0);
        const id = Number(added['sport'][0]['SportID']);
        expect((await save(admin, 0, 'kriket', 'Kriket 2', 'Cricket 2', 'team', 12)).exit).toBe(118034);
        expect((await save(admin, 0, 'golf', 'Golf', 'Golf', 'other', 12)).exit).toBe(118038);
        expect((await save(admin, sport['ostalo'], 'ostalo', 'Ostalo', 'Other', 'team', 12)).exit).toBe(118038);
        expect((await save(admin, 999999, 'nema', 'Nema', 'None', 'team', 12)).exit).toBe(118039);
        // a club's section of it, then the new Croatian name reaches the section
        const club = await mkClub();
        await role(club, pres, 'president');
        const s = await call('ClubSectionSave', [pres, club, 0, id, '', 0, 1]);
        expect(s.exit).toBe(0);
        expect((await save(admin, id, 'kriket', 'Kriket (palica)', 'Cricket', 'racket', 12)).exit).toBe(0);
        expect((await rows('SELECT `Sport` FROM `Sections` WHERE `SectionID` = ?', [Number(s['section'][0]['SectionID'])]))[0]['Sport']).toBe('Kriket (palica)');
        // the kind decides what the club is offered (racket: the six)
        expect((await features(club)).filter((r) => Number(r['Offered']) === 1).length).toBe(RACKET.length);
        const listed = await call('AdminSportsList', [admin]);
        expect(listed['sports'].find((r) => Number(r['SportID']) === id)).toMatchObject({ Sections: 1, Clubs: 1, Kind: 'racket' });
        expect((await call('AdminSportsList', [pres])).exit).toBe(115203);
    });

    it('THE TRANSFORM (ver20_to_ver21.sql) on sections without a sport: by the folded name, else Ostalo with the text; twice = once', async () => {
        const demoBefore = await rows('SELECT `SectionID`, `SportID`, `Sport` FROM `Sections` ORDER BY `SectionID`');
        // the v20 state for a few sections: SportID NULL (DDL: it commits; this test runs last)
        server().sql('ALTER TABLE `Sections` DROP FOREIGN KEY `FK_Sections_Sports`; ALTER TABLE `Sections` MODIFY COLUMN `SportID` int(11) UNSIGNED NULL;');
        const a = await mkClub();
        const b = await mkClub();
        const c = await mkClub();
        const raw = async (clubID: number, name: string, active = 1): Promise<number> =>
            ins('INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `Active`) VALUES (?, NULL, ?, ?)', [clubID, name, active]);
        const want: Array<[number, string, string]> = [];   // section, the sport's code, the name it shows
        want.push([await raw(a, 'Nogomet'), 'nogomet', 'Nogomet']);
        want.push([await raw(a, 'Football', 0), 'ostalo', 'Football']);          // a second Nogomet of the club: the exact name won
        want.push([await raw(a, 'Mali nogomet'), 'futsal', 'Futsal']);
        want.push([await raw(a, 'KOSARKA'), 'kosarka', 'Košarka']);
        want.push([await raw(a, 'Šah'), 'ostalo', 'Šah']);
        want.push([await raw(a, 'Ping-pong'), 'stolnitenis', 'Stolni tenis']);
        want.push([await raw(b, 'soccer'), 'nogomet', 'Nogomet']);
        want.push([await raw(b, 'Tennis'), 'tenis', 'Tenis']);
        want.push([await raw(c, 'soccer', 0), 'ostalo', 'soccer']);              // no exact name: the active one wins
        want.push([await raw(c, 'football'), 'nogomet', 'Nogomet']);
        const transform = readFileSync(join(API_ROOT, 'mysql/transform/ver20_to_ver21.sql'), 'utf8').split('\n').filter((l) => !/^USE /.test(l)).join('\n');
        server().sql(transform);
        server().sql(transform);   // idempotent: the second run changes nothing
        const code = Object.fromEntries(Object.entries(sport).map(([k, v]) => [v, k]));
        for (const [id, sp, name] of want) {
            const r = (await rows('SELECT `SportID`, `Sport` FROM `Sections` WHERE `SectionID` = ?', [id]))[0];
            expect({ id, sport: code[Number(r['SportID'])], name: r['Sport'] }).toEqual({ id, sport: sp, name });
        }
        // the demo's sections (they had a sport) are as they were; the column is NOT NULL again, its key and foreign key back
        const demoAfter = await rows('SELECT `SectionID`, `SportID`, `Sport` FROM `Sections` WHERE `SectionID` IN (?) ORDER BY `SectionID`', [demoBefore.map((r) => r['SectionID'])]);
        expect(demoAfter).toEqual(demoBefore);
        const col = await rows("SELECT `IS_NULLABLE` FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Sections' AND COLUMN_NAME = 'SportID'");
        expect(col[0]['IS_NULLABLE']).toBe('NO');
        expect((await rows("SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Sections' AND CONSTRAINT_NAME = 'FK_Sections_Sports'"))[0]['n']).toBe(1);
        expect((await rows('SELECT COUNT(*) AS n FROM `VersionDB` WHERE `Version` = 21'))[0]['n']).toBe(1);
        expect((await rows('SELECT COUNT(*) AS n FROM `Sports`'))[0]['n']).toBeGreaterThanOrEqual(17);
        expect((await rows("SELECT COUNT(*) AS n FROM `Sports` WHERE `Code` = 'tenis'"))[0]['n']).toBe(1);
    });
});
