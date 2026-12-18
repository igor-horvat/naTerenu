import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { HttpException, Logger } from '@nestjs/common';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { DatabaseService } from '../../../common/database';
import { exitCodeStatus } from '../../../common/database/exitStatus';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { kindVisible } from '../obligations/obligationRules';
import { HomeService } from './home.service';
import type { Row } from './homeRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * HOME, THE CHILD'S PAGE AND DANAS ON THE DEMO CLUB (task 25's checks: "what each role's Home returns, a helper's Home"; the mother's
 * Home shows Luka's training, an open fee and an expiring certificate; the grandmother's the training only). THE REAL HomeService over
 * the real procs (a small adapter in place of the pool: the same result-set handling and exit codes as procedureExecute). Read-only:
 * it changes nothing. Needs the demo data (bin/seedDemo.sh, with task 25's demoHome.sql).
 *
 *   npx jest home.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 */
describeWithMysql('Home, the child\'s page and Danas on the demo club', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let svc: HomeService;
    const u: Record<string, number> = {};
    let club = 0;
    let luka = 0;
    let ema = 0;
    let lukaMember = 0;

    beforeAll(async () => {
        Logger.overrideLogger(false);
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, multipleStatements: false, dateStrings: ['DATE'], charset: 'utf8mb4', timezone: 'local',
        });
        // procedureExecute's shape: every SELECT a data set (an empty one too), the exit code apart, > 9 an HttpException
        const db = {
            procedureExecute: async (_requestID: string, sql: string, params: unknown[]): Promise<ReturnData> => {
                const [res] = await conn.query<RowDataPacket[][]>(sql, params);
                const out = new ReturnData();
                for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
                    if (!Array.isArray(rs)) continue;
                    const first = rs[0] as Row | undefined;
                    if (first && 'exit_code' in first) { out.exitCode = Number(first['exit_code']); continue; }
                    out.data.push(rs as unknown[]);
                }
                if (out.exitCode > 9) throw new HttpException(String(out.exitCode), exitCodeStatus(out.exitCode));
                return out;
            },
        } as unknown as DatabaseService;
        svc = new HomeService(db);
        const one = async (sql: string, p: unknown[]): Promise<number> => Number(Object.values((await conn.query<RowDataPacket[]>(sql, p))[0][0] ?? {})[0] ?? 0);
        for (const k of ['mama.horvat', 'tata.horvat', 'baka.horvat', 'mama.kovac', 'trener1', 'trener2', 'predsjednik', 'tajnik', 'blagajnik', 'dino.maric']) {
            u[k] = await one('SELECT `UserID` FROM `Users` WHERE `Email` = ?', [`${k}@naterenu.test`]);
        }
        club = await one("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer'", []);
        lukaMember = await one('SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = ? AND `MemberNo` = 5', [club]);
        luka = await one('SELECT `PersonID` FROM `ClubMembers` WHERE `MemberID` = ?', [lukaMember]);
        ema = await one('SELECT `PersonID` FROM `ClubMembers` WHERE `ClubID` = ? AND `MemberNo` = 6', [club]);
        if (!u['mama.horvat'] || !club || !luka) throw new Error('the demo data is not loaded (bin/seedDemo.sh)');
    }, 240000);
    afterAll(async () => { if (conn) await conn.end(); await mysqlServer?.stop(); }, 60000);

    const lukas = (rows: readonly Row[]): Row[] => rows.filter((r) => (r['PersonIDs'] as number[] | undefined)?.includes(luka));

    it('THE MOTHER (full): Luka\'s training, an open fee ("Plati"), his certificate RUNNING OUT; an open poll', async () => {
        const h = await svc.mine('spec', u['mama.horvat']);
        expect(h.people.find((p) => p.PersonID === luka)?.Level).toBe('full');
        expect(lukas(h.events).some((e) => e['Kind'] === 'training')).toBe(true);
        expect(lukas(h.fees).length).toBe(1);
        expect(Number(lukas(h.fees)[0]['OpenCents'])).toBeGreaterThan(0);
        const w = lukas(h.warnings).filter((x) => x['Kind'] === 'medical');
        expect(w.map((x) => x['Status'])).toEqual(['expiring']);
        expect(Number(w[0]['DaysLeft'])).toBeLessThanOrEqual(30);
        expect(Number(w[0]['Unconfirmed'])).toBe(1);
        expect(h.polls.length).toBeGreaterThan(0);
    });

    it('THE GRANDMOTHER (helper of Luka): the training only -- no fee, no warning, no poll', async () => {
        const h = await svc.mine('spec', u['baka.horvat']);
        expect(h.people.find((p) => p.PersonID === luka)?.Level).toBe('helper');
        expect(lukas(h.events).some((e) => e['Kind'] === 'training')).toBe(true);
        expect([h.fees, h.warnings, h.polls]).toEqual([[], [], []]);
        // nothing of Luka's medical data reached the answer by any part
        expect(JSON.stringify(h)).not.toMatch(/FitUntil|"expiring"|Unconfirmed/);
    });

    it('THE FATHER (full, the named payer): the fee and the warning too', async () => {
        const h = await svc.mine('spec', u['tata.horvat']);
        expect(lukas(h.fees).length).toBe(1);
        expect(lukas(h.warnings).some((x) => x['Kind'] === 'medical')).toBe(true);
    });

    it('A PLAYER WITH HIS OWN ACCOUNT (Dino, 16): his own events, his own fees / warnings tagged with himself', async () => {
        const h = await svc.mine('spec', u['dino.maric']);
        const me = h.people.find((p) => p.Key === 'me');
        expect(me?.Level).toBe('own');
        for (const part of [h.events, h.fees, h.warnings]) for (const r of part) expect(r['PersonIDs']).toEqual([me?.PersonID]);
    });

    it('A COACH with no child: an empty Home, no error', async () => {
        const h = await svc.mine('spec', u['trener1']);
        expect([h.fees, h.warnings]).toEqual([[], []]);
    });

    it('THE CHILD\'S PAGE: the mother gets every part and the other adults; the grandmother the schedule and attendance only', async () => {
        const m = await svc.child('spec', u['mama.horvat'], luka);
        const mc = (m['clubs'] as Row[]).find((c) => c['MemberID'] === lukaMember) as Row;
        expect((mc['events'] as Row[]).length).toBeGreaterThan(0);
        expect(mc['attendance']).not.toBeNull();
        expect(Number((mc['fees'] as Row)['OpenCount'])).toBeGreaterThan(0);
        expect((mc['medical'] as Row)['Status']).toBe('expiring');
        expect(mc['consents']).not.toBeNull();
        const adults = m['adults'] as Row[];
        expect(adults.map((a) => a['Relation']).sort()).toEqual(expect.arrayContaining(['father', 'grandmother']));
        for (const a of adults) expect(Object.keys(a).sort()).toEqual(['Level', 'Name', 'Relation', 'Surname']);

        const b = await svc.child('spec', u['baka.horvat'], luka);
        expect(b['level']).toBe('helper');
        const bc = (b['clubs'] as Row[]).find((c) => c['MemberID'] === lukaMember) as Row;
        expect((bc['events'] as Row[]).length).toBeGreaterThan(0);
        expect(bc['attendance']).not.toBeNull();
        expect([bc['fees'], bc['medical'], bc['consents'], b['adults']]).toEqual([null, null, null, null]);
    });

    it('a child that is not mine: "not found" (117301, a 403) -- the grandmother asking for Ema', async () => {
        await expect(svc.child('spec', u['baka.horvat'], ema)).rejects.toMatchObject({ message: '117301' });
        await expect(svc.child('spec', u['trener1'], luka)).rejects.toMatchObject({ message: '117301' });
    });

    it('DANAS per role: the coach his groups; the secretary the count of debtors and no criminal-record line; the treasurer the money; the president everything', async () => {
        const coach = await svc.today('spec', u['trener1'], club, false);
        expect(Object.keys(coach).sort()).toEqual(['groups', 'my']);
        expect((coach['groups'] as Row[]).length).toBeGreaterThan(0);

        const sec = await svc.today('spec', u['tajnik'], club, false);
        expect(Object.keys(sec).sort()).toEqual(['debtors', 'my', 'obligations', 'proposals', 'requests', 'signups']);
        expect((sec['debtors'] as Row)['OverdueCents']).toBeNull();
        expect(Number((sec['debtors'] as Row)['Count'])).toBeGreaterThan(0);
        expect((sec['obligations'] as Row[]).filter((o) => o['Sensitive'] === 'background')).toEqual([]);
        for (const o of sec['obligations'] as Row[]) expect(kindVisible(String(o['Kind']), { secretary: true })).toBe(true);

        const tre = await svc.today('spec', u['blagajnik'], club, false);
        expect(Object.keys(tre).sort()).toEqual(['debtors', 'lastRun', 'money', 'my', 'obligations']);
        expect((tre['debtors'] as Row)['OverdueCents']).not.toBeNull();
        for (const o of tre['obligations'] as Row[]) expect(kindVisible(String(o['Kind']), { treasurer: true })).toBe(true);

        const pres = await svc.today('spec', u['predsjednik'], club, true);
        expect(Object.keys(pres).sort()).toEqual(['debtors', 'events', 'lastRun', 'money', 'my', 'obligations', 'proposals', 'requests', 'signups']);
        const kinds = (pres['obligations'] as Row[]).map((o) => String(o['Kind']));
        expect(kinds).toEqual(expect.arrayContaining(['medical_expired', 'background_check']));
        for (const o of pres['obligations'] as Row[]) expect(Object.keys(o).filter((k) => /Name|MemberID|PersonID|UserID/.test(k))).toEqual([]);

        await expect(svc.today('spec', u['mama.horvat'], club, false)).rejects.toMatchObject({ message: '117001' });
    });
});
