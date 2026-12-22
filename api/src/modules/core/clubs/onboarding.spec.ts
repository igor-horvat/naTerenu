import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readFileSync } from 'fs';
import { join } from 'path';

import { isValidOib } from '../../../common/validation/oib';
import { MAIL_KINDS } from '../../../common/mails/mailLog';
import { AccountRateLimit } from './accountRateLimit';
import { FISCAL_NOTICE, LEGAL_FORMS, STATUS_STEPS, canSwitchStatus, taxSwitches, type TaxProfile } from './clubRules';
import { AdminRequestRefuseDto, ClubRequestDto, PlaceDto, RnoApplyDto, RnoLookupParam, SafeguardingDto, SectionDto } from './dto';
import {
    CHECKLIST_LINES, LOOKUPS_PER_MINUTE, MAX_OPEN_REQUESTS, PLACE_KINDS, REQUEST_ROLES, REQUEST_STATUSES, canDecideRequest, canGoActive,
    foldText, isMedicalMonths, legalFormOfRno, lineBlocks, lineState, type ChecklistLine,
} from './onboardingRules';
import { RnoCsvError, decodeCsv, parseRnoCsv, splitCsv } from './rnoCsv';

const API = join(__dirname, '../../../..');
const proc = (dir: string, name: string): string => readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8');
const table = (name: string): string => readFileSync(join(API, 'mysql/tables', name), 'utf8');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const codes = (o: object): string[] => validateSync(o).flatMap((e) => Object.values(e.constraints ?? {}));
const SAMPLE = readFileSync(join(API, 'docs/samples/rno-sample.csv'));

const goodRequest = {
    Oib: '99000001003', LegalName: 'Nogometni klub Primjer Zaprešić', LegalForm: 'udruga', InVat: 0, ProfitTaxPayer: 0,
    Bookkeeping: 'single', FoundedYear: 1998, RoleClaimed: 'president',
};

describe('the RNO register: the public CSV, parsed (PLAN §3.1 step 1, §5.3)', () => {
    it('the sample file: 16 made-up organisations, every OIB with a valid check digit, columns found by header', () => {
        const p = parseRnoCsv(SAMPLE);
        expect(p.rows).toHaveLength(16);
        expect(p.bad).toEqual({ oib: 0, name: 0, duplicate: 0 });
        expect(p.separator).toBe(';');
        expect(p.encoding).toBe('utf-8');
        expect(p.columns.sort()).toEqual(['a', 'c', 'f', 'n', 'o', 'p', 'r']);
        for (const r of p.rows) expect(isValidOib(r.o)).toBe(true);
        expect(p.rows[0]).toEqual({ o: p.rows[0].o, r: '900100', n: 'Nogometni klub Primjer Zaprešić', a: 'Ulica Sportova 1', p: '10290', c: 'Zaprešić', f: 'Udruga' });
        expect(goodRequest.Oib).toBe(p.rows[0].o);
    });

    it('a row with a wrong checksum, with no name, or with a repeated OIB is refused and counted, never stored', () => {
        const csv = 'OIB;Naziv\n99000001003;Klub A\n99000001004;Krivi kontrolni broj\n99000001003;Ponovljen\n;Bez OIB-a\n99000001378;\n';
        const p = parseRnoCsv(Buffer.from(csv));
        expect(p.rows.map((r) => r.n)).toEqual(['Klub A']);
        expect(p.bad).toEqual({ oib: 2, name: 1, duplicate: 1 });
    });

    it('tolerant of the file\'s shape: commas, quotes, a BOM, Windows-1250, other header words, columns in any order', () => {
        const comma = parseRnoCsv(Buffer.from('\uFEFF"Naziv organizacije","OIB","Sjedište"\r\n"Klub ""Primjer"", Zagreb","99000001003","Zagreb"\r\n'));
        expect(comma.separator).toBe(',');
        expect(comma.rows[0]).toMatchObject({ n: 'Klub "Primjer", Zagreb', o: '99000001003', c: 'Zagreb', r: '' });
        // "Š" in Windows-1250 is one byte (0x8A), which is not valid UTF-8
        const win = Buffer.concat([Buffer.from('OIB;Naziv\n99000001003;'), Buffer.from([0x8a]), Buffer.from('ibenik\n')]);
        expect(decodeCsv(win).encoding).toBe('windows-1250');
        expect(parseRnoCsv(win).rows[0].n).toBe('Šibenik');
        // an OIB that lost its leading zero in a spreadsheet
        expect(parseRnoCsv(Buffer.from('oib\tnaziv\n' + '00000000001'.slice(1) + '\tX\n')).bad.oib + parseRnoCsv(Buffer.from('oib\tnaziv\n' + '00000000001'.slice(1) + '\tX\n')).rows.length).toBe(1);
        expect(splitCsv('a;b\r\n\r\nc;"d\ne"\n', ';')).toEqual([['a', 'b'], ['c', 'd\ne']]);
        expect(foldText('Poštanski broj')).toBe('postanskibroj');
    });

    it('a file without an OIB or a name column is refused, as is one with no rows', () => {
        expect(() => parseRnoCsv(Buffer.from('Naziv;Mjesto\nKlub;Zagreb\n'))).toThrow(RnoCsvError);
        expect(() => parseRnoCsv(Buffer.from('OIB;Naziv\n'))).toThrow(RnoCsvError);
    });

    it('the register\'s legal form as ours: udruga and ustanova are known, the rest is picked by the asker', () => {
        expect(legalFormOfRno('Udruga')).toBe('udruga');
        expect(legalFormOfRno('SAVEZ UDRUGA')).toBe('udruga');
        expect(legalFormOfRno('Ustanova')).toBe('ustanova');
        expect(legalFormOfRno('Zaklada')).toBeNull();
        expect(legalFormOfRno('')).toBeNull();
        for (const r of parseRnoCsv(SAMPLE).rows) expect(LEGAL_FORMS).toContain(legalFormOfRno(r.f));
    });

    it('dry run, then apply: the diff changes nothing, gone rows are marked and never deleted, only our admin, by hand', () => {
        const diff = strip(proc('Rno', 'AdminRnoLoadDiff'));
        expect(diff).not.toMatch(/\b(INSERT INTO|UPDATE|DELETE FROM) `RnoRegistry`/);
        // byte for byte: "Š" is not "S" under utf8mb4_unicode_ci
        expect(diff).toMatch(/r\.`Name` COLLATE utf8mb4_bin <> s\.`Name`/);
        const apply = strip(proc('Rno', 'AdminRnoLoadApply'));
        expect(apply).toMatch(/SET r\.`Status` = 'gone', r\.`GoneAt` = NOW\(\)/);
        expect(apply).not.toMatch(/DELETE FROM `RnoRegistry`/);
        expect(apply).toMatch(/START TRANSACTION;[\s\S]*COMMIT;/);
        for (const name of ['AdminRnoLoadStart', 'AdminRnoStageAdd', 'AdminRnoLoadDiff', 'AdminRnoLoadApply', 'AdminRnoStatusGet']) {
            expect(strip(proc('Rno', name))).toMatch(/mysysrole IS NULL OR mysysrole <> 0 THEN\s+SELECT 115203 AS exit_code/);
        }
        // a staged load is the admin's own, and applying needs it still staged
        expect(apply).toMatch(/l\.`Token` = _Token AND l\.`Status` = 'staged' AND l\.`LoadedByUserID` = _AdminUserID/);
        // no job fetches the file (PLAN §9 question 18)
        expect(readFileSync(join(API, 'src/common/jobs/jobs.service.ts'), 'utf8')).not.toMatch(/rno/i);
        expect(codes(plainToInstance(RnoApplyDto, { Token: 'x' }))).toContain('42049');
    });
});

describe('the lookup by OIB (PLAN §3.1 step 1)', () => {
    it('the checksum first, in the DTO and in the proc', () => {
        expect(codes(plainToInstance(RnoLookupParam, { Oib: '99000001003' }))).toEqual([]);
        expect(codes(plainToInstance(RnoLookupParam, { Oib: '99000001004' }))).toContain('42034');
        expect(codes(plainToInstance(RnoLookupParam, { Oib: '123' }))).toContain('42034');
        const c = strip(proc('Rno', 'RnoLookup'));
        expect(c).toMatch(/CALL `OibCheck`\(_Oib, myvalid\);\s+IF myvalid = 0 THEN\s+SELECT 117011 AS exit_code/);
    });

    it('a club that is in Na Terenu is refused ("ask your president"), a waiting request too; only listed rows are found', () => {
        const c = strip(proc('Rno', 'RnoLookup'));
        expect(c).toMatch(/IF mystate = 'requested' THEN\s+SELECT 117022 AS exit_code; LEAVE MyProc;\s+ELSEIF mystate IS NOT NULL THEN\s+SELECT 117021 AS exit_code/);
        expect(c).toMatch(/LEFT JOIN `RnoRegistry` r ON r\.`Oib` = _Oib AND r\.`Status` = 'listed'/);
        // it answers a "not found" row (Found 0), not an error: the fields are then typed by hand
        expect(c).toMatch(/IF\(r\.`Oib` IS NULL, 0, 1\) AS `Found`/);
    });

    it('limited per account: ten a minute, another account is not affected, and the window slides', () => {
        expect(LOOKUPS_PER_MINUTE).toBe(10);
        const limit = new AccountRateLimit(LOOKUPS_PER_MINUTE, 60_000);
        for (let i = 0; i < 10; i++) expect(limit.take(7, 1000 + i)).toBe(true);
        expect(limit.take(7, 2000)).toBe(false);
        expect(limit.take(8, 2000)).toBe(true);
        expect(limit.take(7, 60_999)).toBe(false);      // the first hit (t = 1000) is still inside the minute
        expect(limit.take(7, 61_000)).toBe(true);       // a minute later it is out
        const ctrl = readFileSync(join(__dirname, 'clubRequests.controller.ts'), 'utf8');
        expect(ctrl).toMatch(/if \(!this\.lookups\.take\(uid\(res\)\)\) throw new HttpException\('117032', HttpStatus\.TOO_MANY_REQUESTS\)/);
    });
});

describe('the club request and its states (PLAN §3.1 steps 1-3)', () => {
    it('the asker holds a board role; the request is open, approved, refused (or withdrawn with an erased account)', () => {
        expect(REQUEST_ROLES).toEqual(['president', 'treasurer', 'secretary']);
        expect(REQUEST_STATUSES).toEqual(['open', 'approved', 'refused', 'withdrawn']);
        expect(REQUEST_STATUSES.filter(canDecideRequest)).toEqual(['open']);
        const t = table('213_ClubRequests.sql');
        expect(t).toMatch(/`RoleClaimed`\s+enum\('president','treasurer','secretary'\)/);
        expect(t).toMatch(/`Status`\s+enum\('open','approved','refused','withdrawn'\)/);
    });

    it('the DTO: the OIB\'s checksum, the whole tax profile, the role; the president\'s e-mail when the asker is somebody else', () => {
        expect(codes(plainToInstance(ClubRequestDto, goodRequest))).toEqual([]);
        expect(codes(plainToInstance(ClubRequestDto, { ...goodRequest, Oib: '99000001004' }))).toContain('42034');
        expect(codes(plainToInstance(ClubRequestDto, { ...goodRequest, FoundedYear: undefined }))).toContain('42018');
        expect(codes(plainToInstance(ClubRequestDto, { ...goodRequest, LegalForm: 'zadruga' }))).toContain('42014');
        expect(codes(plainToInstance(ClubRequestDto, { ...goodRequest, Bookkeeping: undefined }))).toContain('42016');
        expect(codes(plainToInstance(ClubRequestDto, { ...goodRequest, InVat: undefined }))).toContain('42015');
        expect(codes(plainToInstance(ClubRequestDto, { ...goodRequest, RoleClaimed: 'coach' }))).toContain('42042');
        expect(codes(plainToInstance(ClubRequestDto, { ...goodRequest, RoleClaimed: 'secretary' }))).toContain('42043');
        expect(codes(plainToInstance(ClubRequestDto, { ...goodRequest, RoleClaimed: 'secretary', PresidentEmail: 'P@Klub.hr' }))).toEqual([]);
        expect(plainToInstance(ClubRequestDto, { ...goodRequest, RoleClaimed: 'secretary', PresidentEmail: 'P@Klub.hr' }).PresidentEmail).toBe('p@klub.hr');
    });

    it('ClubRequestCreate: a club that exists is refused, the club row is made in `requested` with nobody in it', () => {
        const c = strip(proc('ClubRequests', 'ClubRequestCreate'));
        expect(c).toMatch(/CALL `OibCheck`\(_Oib, myvalid\);\s+IF myvalid = 0 THEN\s+SELECT 117011/);
        expect(c).toMatch(/IF mystate = 'requested' THEN\s+SELECT 117022 AS exit_code; LEAVE MyProc;\s+ELSEIF mystate IS NOT NULL THEN\s+SELECT 117021 AS exit_code/);
        expect(c).toMatch(new RegExp(`q\\.\`Status\` = 'open'\\) >= ${String(MAX_OPEN_REQUESTS)} THEN\\s+SELECT 117029`));
        expect(c).toMatch(/NULLIF\(IFNULL\(_FoundedYear, 0\), 0\), 'requested', _UserID\)/);
        expect(c).not.toMatch(/ClubRoleAdd|INSERT INTO `ClubRoles`/);
        expect(c).toMatch(/IFNULL\(_RoleClaimed, ''\) NOT IN \('president', 'treasurer', 'secretary'\)/);
        // the asker sees only their own
        expect(strip(proc('ClubRequests', 'ClubRequestsMine'))).toMatch(/WHERE q\.`UserID` = _UserID/);
    });

    it('a requested club is not switched by hand: approved or refused through its request', () => {
        expect(STATUS_STEPS.requested).toEqual([]);
        expect(canSwitchStatus('requested', 'setup')).toBe(false);
        expect(strip(proc('Clubs', 'AdminClubStatusSet'))).toMatch(/WHEN myold = 'requested' THEN 0/);
    });
});

describe('our admin\'s approval (PLAN §3.1 step 3)', () => {
    const approve = strip(proc('ClubRequests', 'AdminClubRequestApprove'));
    const refuse = strip(proc('ClubRequests', 'AdminClubRequestRefuse'));

    it('only our admin, only an open request of a requested club', () => {
        for (const c of [approve, refuse, strip(proc('ClubRequests', 'AdminClubRequestGet')), strip(proc('ClubRequests', 'AdminClubRequestsList'))]) {
            expect(c).toMatch(/mysysrole IS NULL OR mysysrole <> 0 THEN\s+SELECT 115203 AS exit_code/);
        }
        expect(approve).toMatch(/INNER JOIN `Clubs` c ON c\.`ClubID` = q\.`ClubID` AND c\.`Status` = 'requested'\s+WHERE q\.`RequestID` = _RequestID AND q\.`Status` = 'open'/);
        expect(refuse).toMatch(/WHERE q\.`RequestID` = _RequestID AND q\.`Status` = 'open'/);
    });

    it('approval needs the contract record with the signed DPA and its PDF', () => {
        expect(approve).toMatch(/k\.`Kind` = 'dpa' AND k\.`Status` = 'signed'\s+AND k\.`SignedOn` IS NOT NULL AND k\.`FileS3Key` IS NOT NULL\) THEN\s+SELECT 117024 AS exit_code/);
        // ... checked before anything is written
        expect(approve.indexOf('117024')).toBeLessThan(approve.indexOf('START TRANSACTION'));
    });

    it('then the club is setup, the asker gets the role through ClubRoleAdd, and the president is invited when it is somebody else', () => {
        expect(approve).toMatch(/UPDATE `Clubs` SET `Status` = 'setup', `StatusAt` = NOW\(\) WHERE `ClubID` = myclub;\s+CALL `ClubRoleAdd`\(myclub, myuser, myrole, '', _AdminUserID, myroleid, mynew\);/);
        expect(approve).toMatch(/SET `Status` = 'approved', `DecidedByUserID` = _AdminUserID/);
        expect(approve).toMatch(/'club_request_approved', myclub/);
        const ctrl = readFileSync(join(__dirname, 'clubsOnboardingAdmin.controller.ts'), 'utf8');
        expect(ctrl).toMatch(/if \(cellText\(row\['Role'\]\) !== 'president'\)/);
        expect(ctrl).toMatch(/this\.clubs\.roleInvite\(requestID, actor, clubID, presidentEmail, cellText\(row\['PresidentName'\]\), 'president', \[\], hash, INVITE_EXPIRES_DAYS, 1\)/);
    });

    it('a refusal has a reason, deletes only a club still `requested`, and frees the OIB', () => {
        expect(codes(plainToInstance(AdminRequestRefuseDto, { Reason: '  ' }))).toContain('42044');
        expect(codes(plainToInstance(AdminRequestRefuseDto, { Reason: 'Niste u Registru udruga.' }))).toEqual([]);
        expect(refuse).toMatch(/DELETE FROM `Clubs` WHERE myclub IS NOT NULL AND `ClubID` = myclub AND `Status` = 'requested'/);
        expect(table('213_ClubRequests.sql')).toMatch(/REFERENCES `Clubs` \(`ClubID`\) ON DELETE SET NULL/);
        expect(refuse).toMatch(/'club_request_refused', _RequestID/);
    });

    it('audited: every decision and every read of a request runs inside runAudited', () => {
        const ctrl = readFileSync(join(__dirname, 'clubsOnboardingAdmin.controller.ts'), 'utf8');
        for (const action of ['rno.dry-run', 'rno.apply', 'club-request.view', 'club-request.approve', 'club-request.refuse']) {
            expect(ctrl).toMatch(new RegExp(`runAudited\\(requestID,\\s+\\{ actorUserID: actor, action: '${action}'`));
        }
        // the reason is the asker's to read: it is not copied into the audit's summary
        expect(ctrl).not.toMatch(/summary: `[^`]*\$\{body\.Reason/);
        expect(MAIL_KINDS).toEqual(expect.arrayContaining(['club_request_approved', 'club_request_refused']));
    });

    it('this controller is registered before ClubsAdminController, or "rno" and "requests" would be read as a ClubID', () => {
        const m = readFileSync(join(__dirname, 'clubs.module.ts'), 'utf8');
        expect(m).toMatch(/controllers: \[ClubsOnboardingAdminController, ClubsAdminController, ClubRequestsController, ClubsController, InvitesController\]/);
    });
});

describe('the tax profile and what it switches: one function (PLAN §3.1 step 2)', () => {
    const t = (o: Partial<TaxProfile>): TaxProfile => ({ legalForm: 'udruga', inVat: false, profitTaxPayer: false, bookkeeping: 'single', ...o });

    it('the plain case: everything works, the books are offered, no notice', () => {
        expect(taxSwitches(t({}))).toEqual({ plainCase: true, offersBooks: true, fiscalNotice: false });
    });

    it('double-entry bookkeeping: no books offered (they are single-entry books); still the plain case', () => {
        expect(taxSwitches(t({ bookkeeping: 'double' }))).toEqual({ plainCase: true, offersBooks: false, fiscalNotice: false });
    });

    it('in VAT, a profit-tax payer, or not an udruga: every money screen carries the notice', () => {
        expect(taxSwitches(t({ inVat: true }))).toEqual({ plainCase: false, offersBooks: true, fiscalNotice: true });
        expect(taxSwitches(t({ profitTaxPayer: true })).fiscalNotice).toBe(true);
        for (const f of LEGAL_FORMS) expect(taxSwitches(t({ legalForm: f })).fiscalNotice).toBe(f !== 'udruga');
        expect(taxSwitches(t({ legalForm: 'doo', bookkeeping: 'double' }))).toEqual({ plainCase: false, offersBooks: false, fiscalNotice: true });
        expect(FISCAL_NOTICE.hr).toBe('Na Terenu ne izdaje fiskalizirane račune ni eRačune.');
    });

    it('the procs\' twin says the same, and ClubGet hands it to the board only', () => {
        const c = strip(proc('Clubs', 'ClubTaxSwitchesGet'));
        expect(c).toMatch(/IF\(c\.`LegalForm` = 'udruga' AND c\.`InVat` = 0 AND c\.`ProfitTaxPayer` = 0, 1, 0\),\s+IF\(c\.`Bookkeeping` = 'single', 1, 0\),\s+IF\(c\.`LegalForm` = 'udruga' AND c\.`InVat` = 0 AND c\.`ProfitTaxPayer` = 0, 0, 1\)\s+INTO _PlainCase, _OffersBooks, _FiscalNotice/);
        const get = strip(proc('Clubs', 'ClubGet'));
        expect(get).toMatch(/CALL `ClubTaxSwitchesGet`\(_ClubID, myplain, mybooks, mynotice\);\s+SELECT 'tax' AS _set, myplain AS `PlainCase`, mybooks AS `OffersBooks`, mynotice AS `FiscalNotice`\s+FROM DUAL WHERE myboard = 1;/);
    });
});

describe('club data: sports with the medical interval, places, the safeguarding contact (PLAN §3.1 steps 4-5)', () => {
    it('a medical interval is 12 or 24 months, or shorter', () => {
        for (const n of [1, 6, 12, 24]) expect(isMedicalMonths(n)).toBe(true);
        for (const n of [0, 25, 36, 1.5, '12']) expect(isMedicalMonths(n)).toBe(false);
        expect(codes(plainToInstance(SectionDto, { Sport: 'Nogomet', MedicalMonths: 12 }))).toEqual([]);
        expect(codes(plainToInstance(SectionDto, { Sport: 'Nogomet', MedicalMonths: 36 }))).toContain('42046');
        expect(codes(plainToInstance(SectionDto, { Sport: ' ', MedicalMonths: 12 }))).toContain('42045');
        // task 69: the months are the sport's default when none is sent (0), and stay 1..24
        expect(codes(plainToInstance(SectionDto, { SportID: 7 }))).toEqual([]);
        expect(codes(plainToInstance(SectionDto, { SportID: 0 }))).toContain('42204');
        expect(strip(proc('Clubs', 'ClubSectionSave'))).toMatch(/SET mymonths = IF\(IFNULL\(_MedicalMonths, 0\) = 0, mydefault, _MedicalMonths\);\s+IF mymonths < 1 OR mymonths > 24 THEN\s+SELECT 117006/);
    });

    it('places: a field, a hall or another place; an id is of this club or refused', () => {
        expect(PLACE_KINDS).toEqual(['field', 'hall', 'other']);
        // Task 70: a court is a place of its own kind, kept on Tereni (ClubCourtSave); Postavke' places stay the three.
        expect(table('214_Places.sql')).toMatch(/enum\('field','hall','other','court'\)/);
        expect(codes(plainToInstance(PlaceDto, { Name: 'Glavno igralište', Kind: 'field' }))).toEqual([]);
        expect(codes(plainToInstance(PlaceDto, { Name: 'Bazen', Kind: 'pool' }))).toContain('42047');
        expect(strip(proc('Clubs', 'ClubPlaceSave'))).toMatch(/p\.`PlaceID` = myid AND p\.`ClubID` = _ClubID AND p\.`Kind` <> 'court'\) THEN\s+SELECT 117019/);
        expect(strip(proc('Clubs', 'ClubSectionSave'))).toMatch(/s\.`SectionID` = myid AND s\.`ClubID` = _ClubID LIMIT 1;\s+IF IFNULL\(myhad, 0\) = 0 THEN\s+SELECT 117019/);
    });

    it('the safeguarding contact: named by the president, and somebody with an active role in THIS club', () => {
        const c = strip(proc('Clubs', 'ClubSafeguardingSet'));
        expect(c).toMatch(/IF mypres = 0 THEN\s+SELECT 117002 AS exit_code/);
        expect(c).toMatch(/r\.`ClubID` = _ClubID AND r\.`UserID` = mytarget AND r\.`Active` = 1\) THEN\s+SELECT 117027 AS exit_code/);
        expect(codes(plainToInstance(SafeguardingDto, { UserID: -1 }))).toContain('42048');
    });

    it('sports and places: the president or the secretary, never the treasurer or a coach', () => {
        for (const name of ['ClubSectionSave', 'ClubPlaceSave']) {
            expect(strip(proc('Clubs', name))).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code/);
        }
    });
});

describe('the onboarding checklist and "go active" (PLAN §3.1)', () => {
    const state = strip(proc('Clubs', 'ClubChecklistState'));
    const line = (o: Partial<ChecklistLine>): ChecklistLine => ({ key: 'x', required: true, task: 0, done: false, ...o });

    it('the lines of the plan, in order, with its ● marks; the proc carries the same list', () => {
        expect(CHECKLIST_LINES.map((l) => l.key)).toEqual(['request', 'taxProfile', 'dpa', 'clubData', 'board', 'structure', 'members', 'fees', 'signupForm', 'preview', 'active']);
        expect(CHECKLIST_LINES.filter((l) => l.required).map((l) => l.key)).toEqual(['taxProfile', 'dpa', 'clubData', 'board', 'structure', 'members']);
        CHECKLIST_LINES.forEach((l, i) => {
            expect(state).toMatch(new RegExp(`JSON_OBJECT\\('Ord', ${String(i + 1)},\\s+'Key', '${l.key}',\\s+'Required', ${l.required ? '1' : '0'}, 'Task', ${String(l.task)},`));
        });
    });

    it('a line is done, to do now, or comes with a later task; only a ● line that can be checked now blocks', () => {
        expect(lineState(line({ done: true, task: 8 }))).toBe('done');
        expect(lineState(line({}))).toBe('todo');
        expect(lineState(line({ task: 8 }))).toBe('later');
        expect(lineBlocks(line({}))).toBe(true);
        expect(lineBlocks(line({ done: true }))).toBe(false);
        expect(lineBlocks(line({ task: 8 }))).toBe(false);          // its task is not built: "comes with task 8"
        expect(lineBlocks(line({ required: false }))).toBe(false);
        expect(state).toMatch(/WHERE j\.`Required` = 1 AND j\.`Task` = 0 AND j\.`Done` = 0/);
        expect(strip(proc('Clubs', 'ClubChecklistGet'))).toMatch(/IF\(j\.`Done` = 1, 'done', IF\(j\.`Task` > 0, 'later', 'todo'\)\) AS `State`/);
    });

    it('each line is green from real data', () => {
        expect(state).toMatch(/k\.`Kind` = 'dpa' AND k\.`Status` = 'signed'\s+AND k\.`FileS3Key` IS NOT NULL/);
        expect(state).toMatch(/FROM `ClubBankAccounts` b WHERE b\.`ClubID` = _ClubID AND b\.`Active` = 1/);
        expect(state).toMatch(/FROM `Sections` s WHERE s\.`ClubID` = _ClubID AND s\.`Active` = 1/);
        expect(state).toMatch(/r\.`Role` = 'president' AND r\.`Active` = 1/);
        // the safeguarding contact must still hold a role there
        expect(state).toMatch(/mysafe IS NOT NULL AND EXISTS \(SELECT 1 FROM `ClubRoles` r WHERE r\.`ClubID` = _ClubID AND r\.`UserID` = mysafe AND r\.`Active` = 1\)/);
        expect(state).toMatch(/'Done', IF\(myfounded IS NOT NULL, 1, 0\)/);
    });

    it('go active: only from setup and only with no blocking line', () => {
        const all = CHECKLIST_LINES.map((l) => ({ ...l, done: false }));
        const green = all.map((l) => ({ ...l, done: l.required && l.task === 0 }));
        expect(canGoActive('setup', all)).toBe(false);
        expect(canGoActive('setup', green)).toBe(true);     // structure and members are built (task 08) and are among the green ● lines
        expect(canGoActive('requested', green)).toBe(false);
        expect(canGoActive('active', green)).toBe(false);
        expect(canGoActive('setup', green.map((l) => (l.key === 'dpa' ? { ...l, done: false } : l)))).toBe(false);
    });

    it('ClubGoActive: the president, the status guard, setup, the checklist; our admin\'s switch asks the same checklist', () => {
        const c = strip(proc('Clubs', 'ClubGoActive'));
        expect(c).toMatch(/IF mypres = 0 THEN\s+SELECT 117002 AS exit_code/);
        expect(c).toMatch(/CALL `ClubWriteCheck`\(_ClubID, mycode\)/);
        expect(c).toMatch(/IF mystatus <> 'setup' THEN\s+SELECT 117026 AS exit_code/);
        expect(c).toMatch(/CALL `ClubChecklistState`\(_ClubID, mylines, myblocking\);\s+IF myblocking > 0 THEN\s+SELECT 117025 AS exit_code/);
        expect(c.indexOf('117025')).toBeLessThan(c.indexOf('UPDATE `Clubs`'));
        const admin = strip(proc('Clubs', 'AdminClubStatusSet'));
        expect(admin).toMatch(/IF _Status = 'active' THEN\s+CALL `ClubChecklistState`\(_ClubID, mylines, myblocking\);\s+IF myblocking > 0 THEN\s+SELECT 117025 AS exit_code/);
        expect(admin.indexOf('117025')).toBeLessThan(admin.indexOf('START TRANSACTION'));
    });

    it('the checklist is the board\'s and our admin\'s; "go active" is audited, a refusal too', () => {
        const get = strip(proc('Clubs', 'ClubChecklistGet'));
        expect(get).toMatch(/IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code/);
        expect(get).toMatch(/IF IFNULL\(_ViaConsole, 0\) = 1 THEN[\s\S]*?mysysrole IS NULL OR mysysrole <> 0 THEN\s+SELECT 115203 AS exit_code/);
        const ctrl = readFileSync(join(__dirname, 'clubs.controller.ts'), 'utf8');
        expect(ctrl).toMatch(/action: 'club\.go-active', targetType: 'club', targetID: param\.ClubID \},\s+async \(\) => pickRow\(\(await this\.clubs\.goActive\(/);
    });
});

describe('the new tables are in the export and the erase (PLAN §5.12)', () => {
    it('ClubRequests: exported for the asker, anonymised on erase; an open one is withdrawn and its requested club goes', () => {
        const erase = strip(proc('Users', 'AdminUserErase'));
        expect(erase).toMatch(/WHERE q\.`UserID` = _TargetUserID AND q\.`Status` = 'open' AND c\.`Status` = 'requested'/);
        expect(erase).toMatch(/SET `Status` = IF\(`Status` = 'open', 'withdrawn', `Status`\), `UserID` = NULL, `Note` = ''/);
        expect(strip(proc('Users', 'UserDataExportGet'))).toMatch(/SELECT 'clubRequests' AS _set/);
    });
});
