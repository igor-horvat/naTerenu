import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { inflateSync } from 'zlib';
import { BinaryBitmap, DecodeHintType, HybridBinarizer, PDF417Reader, RGBLuminanceSource } from '@zxing/library';

import { mailLogEntry, stripOneShotLinks } from '../../../common/mails/mailLog';
import { redactLocationParams } from '../../../common/middlewares/startEnd.middleware';
import { pdf417Matrix, pdf417Png } from '../../../common/pdf/pdf417';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { feeReference, isValidHr01, mod11ini, parseFeeReference } from '../fees/feeReference';
import { HUB3_MAX, hub3Bytes, hub3FieldValues, hub3Payload } from './hub3';
import {
    SLIP_PURPOSE_CODE, SLIP_STATES, centsText, isSlipToken, memberShort, newSlipToken, sampleSlipRow, slipAlertMessage, slipCopyValues,
    slipDescription, slipHub3Fields, slipState, slipTokenHash, type SlipStateInput,
} from './slipRules';
import { notOpenCode, slipView } from './slipViews';
import { giveMeMailTemplateSlip, slipMailSubject } from './templates/slipMail.template';

/**
 * HUB-3A SLIPS (task 13; PLAN §4.4, §5.5, §5.12): the payload's lengths and cuts on any input, the description, the copy
 * buttons = the barcode, the PNG decodes, THE TOKEN'S LIFE (made by the worker, stored as a hash only, dead once the
 * charge is paid / cancelled / written off / replaced, and the page says so), and the procedures HELD TO THE RULES by
 * reading their SQL. The specification's worked example and HUB's own barcode image are hub3.spec.ts's; the whole flow
 * through the API is bin/e2eTask13.sh.
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const slipProc = (name: string): string => proc('Slips', name);
const table = (f: string): string => strip(readFileSync(join(API, 'mysql/tables', f), 'utf8'));
const allProcs = (): Array<{ dir: string; name: string; sql: string }> => readdirSync(join(API, 'mysql/proc'))
    .filter((d) => !d.includes('NOT'))
    .flatMap((d) => readdirSync(join(API, 'mysql/proc', d)).filter((f) => f.endsWith('.sql')).map((f) => ({ dir: d, name: f.replace(/\.sql$/, ''), sql: proc(d, f.replace(/\.sql$/, '')) })));

const ROW: Record<string, unknown> = {
    State: 'open', ChargeID: 7, Kind: 'fee', PlanName: 'Trenarina U11', Period: '202703', AmountCents: 3600, PaidCents: 0, OpenCents: 3600,
    DueDate: '2027-03-15', Model: 'HR01', Reference: feeReference(1042, '202703', 3), MemberNo: 1042, MemberName: 'Luka', MemberSurname: 'Horvat',
    ClubName: 'NK Primjer', RecipientName: 'NOGOMETNI KLUB PRIMJER', RecipientStreet: 'Sportska 1', RecipientCity: '10000 Zagreb',
    Iban: 'HR2923600001102345678', PayerName: 'Ana Horvat', PayerStreet: 'Ilica 1', PayerCity: '10000 Zagreb',
};

const rnd = (n: number): number => Math.floor(Math.random() * n);
const ANY = 'aAzZ09 čćđšžČĆĐŠŽ€%;=*&@#"„“–—·\t\n\\|{}[]ßøéüő😀,.:-+?\'/()';
const anyText = (len: number): string => Array.from({ length: len }, () => [...ANY][rnd([...ANY].length)]).join('');

describe('THE PAYLOAD: every field within its length and only allowed characters, whatever the input (HUB3 Tablica 1)', () => {
    it('600 random slips: 14 fields, each within HUB3_MAX in characters, nothing outside the allowed set, cut never wrapped', () => {
        const allowed = /^[0-9A-Za-zČčĆćĐđŠšŽž ,.:\-+?'/()]*$/;
        const lens = [HUB3_MAX.header, HUB3_MAX.currency, HUB3_MAX.amount, HUB3_MAX.payerName, HUB3_MAX.payerStreet, HUB3_MAX.payerCity,
            HUB3_MAX.recipientName, HUB3_MAX.recipientStreet, HUB3_MAX.recipientCity, HUB3_MAX.iban, HUB3_MAX.model, HUB3_MAX.reference,
            HUB3_MAX.purpose, HUB3_MAX.description];
        for (let i = 0; i < 600; i++) {
            const row = {
                ...ROW, OpenCents: rnd(100_000_000), PlanName: anyText(rnd(90)), MemberName: anyText(1 + rnd(40)), MemberSurname: anyText(rnd(40)),
                PayerName: anyText(rnd(80)), PayerStreet: anyText(rnd(80)), PayerCity: anyText(rnd(80)), RecipientName: anyText(rnd(200)),
                RecipientStreet: anyText(rnd(80)), RecipientCity: anyText(rnd(80)), Period: `20${String(10 + rnd(80))}${String(1 + rnd(12)).padStart(2, '0')}`,
            };
            const f = hub3FieldValues(slipHub3Fields(row));
            expect(f).toHaveLength(14);
            f.forEach((v, k) => {
                expect([...v].length).toBeLessThanOrEqual(lens[k]);
                expect(v).not.toMatch(/\n/);
                if (k >= 3 && k !== 9) expect(v).toMatch(allowed);
            });
            expect(f[2]).toMatch(/^\d{15}$/);
            expect(f[12]).toBe('OTHR');
            const payload = hub3Payload(slipHub3Fields(row));
            expect(payload.split('\n')).toHaveLength(15);
            expect(payload.endsWith('\n')).toBe(true);
        }
    });

    it('the purpose code is OTHR (ISO 20022 has no membership code; a service code would claim a tax position)', () => {
        expect(SLIP_PURPOSE_CODE).toBe('OTHR');
        expect(hub3FieldValues(slipHub3Fields(ROW))[12]).toBe('OTHR');
    });

    it('the amount is the OPEN rest of the charge in cents, 15 digits', () => {
        expect(hub3FieldValues(slipHub3Fields({ ...ROW, OpenCents: 2500 }))[2]).toBe('000000000002500');
        expect(hub3FieldValues(slipHub3Fields({ ...ROW, OpenCents: 0 }))[2]).toBe('000000000000000');
    });

    it('the recipient is the account holder\'s name as the bank has it, cut to 25; the IBAN loses its spaces', () => {
        const f = hub3FieldValues(slipHub3Fields({ ...ROW, RecipientName: 'Nogometni klub Primjer Zagreb-Sesvete 1925', Iban: 'HR29 2360 0001 1023 4567 8' }));
        expect(f[6]).toBe('Nogometni klub Primjer Za');
        expect(f[9]).toBe('HR2923600001102345678');
    });
});

describe('THE DESCRIPTION: "Članarina 03/2027 Luka H." (35; the plan\'s name is cut, never the period or the child)', () => {
    it('the plan\'s example', () => {
        expect(slipDescription({ kind: 'fee', planName: 'Članarina', period: '202703', memberName: 'Luka', memberSurname: 'Horvat' })).toBe('Članarina 03/2027 Luka H.');
    });
    it('a long plan name is cut to fit, the tail stays', () => {
        const d = slipDescription({ kind: 'fee', planName: 'Godišnja članarina za sezonu 2026/27 (seniori)', period: '202611', memberName: 'Ema', memberSurname: 'Kovač' });
        expect([...d].length).toBeLessThanOrEqual(35);
        expect(d.endsWith(' 11/2026 Ema K.')).toBe(true);
        expect(d.startsWith('Godišnja članarina')).toBe(true);
    });
    it('an opening debt says so; a child with no surname is just the name; odd characters are replaced', () => {
        expect(slipDescription({ kind: 'opening', planName: '', period: '202610', memberName: 'Luka', memberSurname: 'Horvat' })).toBe('Početno stanje 10/2026 Luka H.');
        expect(slipDescription({ kind: 'fee', planName: 'Kamp', period: '202707', memberName: 'Nika', memberSurname: '' })).toBe('Kamp 07/2027 Nika');
        expect(slipDescription({ kind: 'fee', planName: 'Kamp „Ljeto“ – 2027 & više', period: '202707', memberName: 'Đuro', memberSurname: 'Šimić' })).toBe("Kamp 'Ljeto' - 2027 07/2027 Đuro Š.");
        expect(memberShort('Luka', 'Horvat')).toBe('Luka H.');
        expect(memberShort('Ema', 'Čolić')).toBe('Ema Č.');
    });
});

describe('THE COPY BUTTONS copy exactly what the barcode carries', () => {
    it('IBAN, model and reference, the amount (Croatian), the description', () => {
        const c = slipCopyValues(ROW);
        const f = hub3FieldValues(slipHub3Fields(ROW));
        expect(c.Iban).toBe(f[9]);
        expect(c.ModelReference).toBe(`HR01 ${String(feeReference(1042, '202703', 3))}`);
        expect(c.Amount).toBe('36,00');
        expect(c.Description).toBe(f[13]);
        expect(c.Recipient).toBe(f[6]);
        expect(centsText(123456, 'hr')).toBe('1.234,56');
        expect(centsText(123456, 'en')).toBe('1,234.56');
    });
    it('a slip that is not open has no copy values and no barcode -- and its PDF / PNG is refused with the reason', () => {
        for (const s of SLIP_STATES.filter((x) => x !== 'open')) {
            const v = slipView({ ...ROW, State: s }, { forLink: true });
            expect(v.copy).toBeNull();
            expect(v.barcode).toBeNull();
            expect(Object.keys(v.slip).sort()).toEqual(['ClubName', 'State']);
        }
        expect(notOpenCode('noAccount')).toBe('117624');
        expect(notOpenCode('unavailable')).toBe('117627');
        expect(notOpenCode('paid')).toBe('117626');
        expect(notOpenCode('replaced')).toBe('117626');
    });
    it('the link\'s view never carries the member number, the full surname or the payload (its address)', () => {
        const v = slipView(ROW, { forLink: true });
        expect(v.slip['Member']).toBe('Luka H.');
        expect(v.slip).not.toHaveProperty('MemberNo');
        expect(v.slip).not.toHaveProperty('MemberSurname');
        expect(v.slip).not.toHaveProperty('ChargeID');
        expect(v.barcode?.Payload).toBeUndefined();
        expect(v.barcode?.Path).toMatch(/^M\d+ \d+h\d+v3h-\d+z/);
        expect(slipView(ROW, { forLink: false, withPayload: true }).barcode?.Payload).toBe(hub3Payload(slipHub3Fields(ROW)));
    });
});

describe('THE BARCODE AS A PNG (Share): a real PNG that decodes back to the payload', () => {
    it('1-bit greyscale, the size the modules say, and zxing reads it', () => {
        const m = pdf417Matrix(hub3Bytes(hub3Payload(slipHub3Fields(ROW))));
        const png = pdf417Png(m, 3, 4);
        expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
        const w = png.readUInt32BE(16);
        const h = png.readUInt32BE(20);
        expect(w).toBe((m.cols + 8) * 3);
        expect(h).toBe((m.rows * 3 + 8) * 3);
        // the IDAT, inflated: filter byte + ceil(w/8) bytes a row; 1 = white
        const idatAt = png.indexOf(Buffer.from('IDAT', 'latin1'));
        const len = png.readUInt32BE(idatAt - 4);
        const raw = inflateSync(png.subarray(idatAt + 4, idatAt + 4 + len));
        const rowBytes = Math.ceil(w / 8);
        const lum = new Uint8ClampedArray(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            lum[y * w + x] = (raw[y * (rowBytes + 1) + 1 + (x >> 3)] & (0x80 >> (x & 7))) ? 255 : 0;
        }
        const r = new PDF417Reader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(lum, w, h))), new Map([[DecodeHintType.TRY_HARDER, true]]));
        expect(Buffer.from(r.getText(), 'latin1').toString('utf8')).toBe(hub3Payload(slipHub3Fields(ROW)));
    });
});

describe('THE SLIP\'S STATE (the view SlipCharges\' SlipState, its twin slipState())', () => {
    const base: SlipStateInput = { kind: 'fee', reference: '5-202611-27', status: 'open', amountCents: 3500, paidCents: 0, clubStatus: 'active', hasAccount: true, hasNewerLiveSibling: false };
    it('open while it may be paid; partly paid is still open (the rest)', () => {
        expect(slipState(base)).toBe('open');
        expect(slipState({ ...base, status: 'partly', paidCents: 1000 })).toBe('open');
        expect(slipState({ ...base, clubStatus: 'paused' })).toBe('open');
    });
    it('THE TOKEN\'S LIFE: dead when paid, cancelled, written off; "Zamijenjeno" when cancelled and issued again, or the slip replaced', () => {
        expect(slipState({ ...base, status: 'paid', paidCents: 3500 })).toBe('paid');
        expect(slipState({ ...base, paidCents: 3500 })).toBe('paid');
        expect(slipState({ ...base, status: 'cancelled' })).toBe('cancelled');
        expect(slipState({ ...base, status: 'cancelled', hasNewerLiveSibling: true })).toBe('replaced');
        expect(slipState({ ...base, status: 'written_off' })).toBe('written_off');
        expect(slipState({ ...base, slipReplaced: true })).toBe('replaced');
    });
    it('no slip in setup (unavailable), none without a default account, none for an opening credit', () => {
        expect(slipState({ ...base, clubStatus: 'setup' })).toBe('unavailable');
        expect(slipState({ ...base, clubStatus: 'closed' })).toBe('unavailable');
        expect(slipState({ ...base, hasAccount: false })).toBe('noAccount');
        expect(slipState({ ...base, kind: 'opening_credit', reference: '' })).toBe('none');
        // task 77: a refund, a transfer: no slip; a charge split into instalments is replaced by its parts
        expect(slipState({ ...base, kind: 'refund', reference: '' })).toBe('none');
        expect(slipState({ ...base, kind: 'transfer_in', reference: '' })).toBe('none');
        expect(slipState({ ...base, status: 'cancelled', splitParent: true })).toBe('replaced');
    });
    it('the view says the same, in the same order', () => {
        const v = table('237_SlipCharges.sql');
        const order = ['\'none\'', '\'replaced\'', '\'cancelled\'', '\'written_off\'', '\'paid\'', '\'unavailable\'', '\'noAccount\'', '\'open\''].map((s) => v.indexOf(`THEN ${s}`) >= 0 ? v.indexOf(`THEN ${s}`) : v.indexOf(`ELSE ${s}`));
        expect(order.every((p) => p > 0)).toBe(true);
        expect([...order].sort((a, b) => a - b)).toEqual(order);
        expect(v).toMatch(/WHEN ch\.`Kind` NOT IN \('fee', 'opening'\) OR ch\.`Reference` = '' THEN 'none'/);
        expect(v).toMatch(/WHEN ch\.`Status` = 'cancelled' AND ch\.`Instalments` > 0 AND ch\.`InstalmentNo` = 0 THEN 'replaced'/);
        expect(v).toMatch(/n\.`ChargeID` > ch\.`ChargeID` AND \(n\.`Period` = ch\.`Period` OR p\.`Rhythm` = 'season' OR ch\.`Kind` = 'opening'\)\) THEN 'replaced'/);
        expect(v).toMatch(/WHEN ch\.`Status` = 'paid' OR ch\.`PaidCents` >= ch\.`AmountCents` THEN 'paid'/);
        expect(v).toMatch(/WHEN c\.`Status` NOT IN \('active', 'paused'\) THEN 'unavailable'/);
        expect(v).toMatch(/LEFT JOIN `ClubBankAccounts` b ON b\.`ClubID` = ch\.`ClubID` AND b\.`IsDefault` = 1 AND b\.`Active` = 1/);
        // the recipient: the holder's name exactly as the bank has it, else the club's legal name
        expect(v).toMatch(/IF\(IFNULL\(b\.`HolderName`, ''\) <> '', b\.`HolderName`, c\.`LegalName`\) AS `RecipientName`/);
    });
});

describe('THE TOKEN: random, mailed once, stored as a hash only; the link page carries no person', () => {
    it('a UUIDv4 the worker makes; only its SHA-256 goes to the database', () => {
        const a = newSlipToken();
        const b = newSlipToken();
        expect(isSlipToken(a.token)).toBe(true);
        expect(a.token).not.toBe(b.token);
        expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
        expect(slipTokenHash(a.token.toUpperCase())).toBe(a.hash);
        expect(isSlipToken('primjer-poveznice')).toBe(false);
        expect(isSlipToken('1')).toBe(false);
    });
    it('the table holds a TokenHash and no token; SlipMailDone stores the hash ONLY for a mail that went', () => {
        const t = table('236_Slips.sql');
        expect(t).toMatch(/`TokenHash`\s+char\(64\)/);
        expect(t).not.toMatch(/`Token`\s/);
        const done = slipProc('SlipMailDone');
        expect(done).toMatch(/s\.`TokenHash` = IF\(myresult = 'sent' AND j\.`Hash` REGEXP '\^\[0-9a-f\]\{64\}\$', j\.`Hash`, NULL\)/);
        expect(done).toMatch(/WHERE s\.`MailState` = 'sending' AND s\.`PayerUserID` = mypayer AND s\.`MemberID` = mymember/);
    });
    it('SlipPublicGet: the hash finds the slip; a dead link answers its state and the club\'s name only; first read stamped', () => {
        const pub = slipProc('SlipPublicGet');
        expect(pub).toMatch(/WHERE s\.`TokenHash` = _TokenHash/);
        expect(pub).toMatch(/SELECT IF\(myreplaced IS NOT NULL, 'replaced', v\.`SlipState`\) INTO mystate/);
        expect(pub).toMatch(/IF mystate <> 'open' THEN\s+SELECT 'slip' AS _set, mystate AS `State`, v\.`ClubName` FROM `SlipCharges` v WHERE v\.`ChargeID` = mycharge;/);
        expect(pub).toMatch(/SET `LinkOpenedAt` = NOW\(\) WHERE `SlipID` = myslip AND `LinkOpenedAt` IS NULL/);
        expect(pub).toMatch(/IFNULL\(mypayer, 0\) = 0 THEN\s+SELECT 117625/);
        // a helper named the payer never sees the child's address on the slip
        expect(pub).toMatch(/IF\(myhelper = 1, '', v\.`MemberAddress`\) AS `PayerStreet`/);
    });
    it('the link is stripped from the mail log, its API route masked in the access log', () => {
        const t = newSlipToken().token;
        const body = `Otvorite uplatnicu: http://localhost:5974/u/${t} -- i https://naterenu.app/u/${t}`;
        expect(stripOneShotLinks(body)).not.toContain(t);
        expect(stripOneShotLinks(body)).toContain('/u/[link removed from the log]');
        expect(mailLogEntry('slip', 'ana@example.com', body, 'Uplatnica-Luka-H-11-2026.pdf')).toEqual(
            expect.objectContaining({ attachment: 'Uplatnica-Luka-H-11-2026.pdf' }));
        expect(proc('Mail', 'MailLogAdd')).toMatch(/'\(verifyemail\|newpassword\|invite\|\/u\)\/\[0-9a-fA-F-\]\{16,\}'/);
        expect(redactLocationParams(`/api/v1/public/slips/${t}/pdf?Lang=hr`)).toBe('/api/v1/public/slips/***/pdf?Lang=hr');
        expect(redactLocationParams('/api/v1/clubs/1/fees/slips/send')).toBe('/api/v1/clubs/1/fees/slips/send');
    });
});

describe('WHO GETS A SLIP, AND WHEN (the procs)', () => {
    it('ONE PLACE makes a slip: SlipsMakeForCharge -- never in setup, never without a default account, the payers are MemberPayersFill\'s', () => {
        const make = slipProc('SlipsMakeForCharge');
        expect(make).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents', mycode\);\s+IF mycode <> 0 THEN\s+SET _Why = 'setup'; LEAVE MyProc;/);
        expect(make).toMatch(/IF mystate = 'noAccount' THEN\s+SET _Why = 'noAccount'; LEAVE MyProc;/);
        expect(make).toMatch(/IF mystate <> 'open' THEN/);
        expect(make).toMatch(/CALL `MemberPayersFill`\(mymember\);/);
        expect(make).toMatch(/INSERT INTO `Slips`[\s\S]+FROM `tmpMemberPayers` t/);
        const inserters = allProcs().filter((p) => /INSERT INTO `Slips`/.test(p.sql)).map((p) => p.name);
        expect(inserters).toEqual(['SlipsMakeForCharge']);
        // the payer rule: never a minor's own address (claims.spec.ts holds MemberPayersFill to payersOf)
        expect(proc('Claims', 'MemberPayersFill')).toMatch(/myadult = 1 AND u\.`UserID` = mypersonuser/);
    });
    it('issuing makes them: a run (and the daily "issue automatically"), a charge by hand, an opening debt, a changed amount', () => {
        expect(proc('Fees', 'ChargeRunIssueDo')).toMatch(/CALL `SlipsMakeForRun`\(_RunID, myslips, myslipwhy\);/);
        expect(proc('Fees', 'ClubChargeIssueOne')).toMatch(/CALL `SlipsMakeForCharge`\(@mycharge, 0, myslips, myslipwhy\);\s+COMMIT;/);
        expect(proc('Fees', 'FeeOpeningInsert')).toMatch(/IF _Kind = 'debt' THEN\s+CALL `SlipsMakeForCharge`\(_ChargeID, 0, myslips, myslipwhy\);/);
        expect(proc('Fees', 'ClubChargeEdit')).toMatch(/IF _AmountCents IS NOT NULL AND _AmountCents <> myold THEN\s+CALL `SlipsMakeForCharge`\(_ChargeID, 1, myslips, myslipwhy\);/);
        expect(proc('Fees', 'ClubChargeStatusSet')).toMatch(/UPDATE `Slips` SET `MailState` = 'dropped' WHERE `ChargeID` = _ChargeID AND `MailState` = 'queued';/);
        expect(slipProc('SlipsMakeForRun')).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents', mycode\);/);
    });
    it('the worker takes ACTIVE clubs with a default account only, by payer and member (one mail per child)', () => {
        const claim = slipProc('SlipMailClaim');
        expect(claim).toMatch(/INNER JOIN `Clubs` c ON c\.`ClubID` = s\.`ClubID` AND c\.`Status` = 'active'/);
        expect(claim).toMatch(/INNER JOIN `ClubBankAccounts` b ON b\.`ClubID` = s\.`ClubID` AND b\.`IsDefault` = 1 AND b\.`Active` = 1/);
        expect(claim).toMatch(/GROUP BY s\.`PayerUserID`, s\.`MemberID`/);
        expect(claim).toMatch(/s\.`ReplacedAt` IS NOT NULL OR s\.`PayerUserID` IS NULL OR v\.`SlipState` NOT IN \('open', 'unavailable', 'noAccount'\)/);
    });
    it('"Plati" goes through MemberFeesAccessCheck (a helper only as the named payer); the club\'s side through ClubAccessGet', () => {
        const mine = slipProc('MemberSlipGet');
        expect(mine).toMatch(/CALL `MemberFeesAccessCheck`\(_UserID, mymember, mycan, mylevel\);/);
        expect(mine).toMatch(/IF mycan = 0 THEN\s+SELECT 117302 AS exit_code;/);
        expect(mine).toMatch(/IF\(mylevel = 'helper', '', v\.`MemberAddress`\) AS `PayerStreet`/);
        for (const name of ['ClubSlipsList', 'ClubSlipsSend', 'ClubSlipsBatchGet']) {
            const c = slipProc(name);
            expect(c).toMatch(/CALL `ClubAccessGet`\(_ClubID, _UserID,/);
            expect(c).toMatch(/IF mypres = 0 AND mytreas = 0 THEN\s+SELECT 117002 AS exit_code;/);
        }
        expect(slipProc('ClubSlipSampleGet')).toMatch(/IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN/);
        const send = slipProc('ClubSlipsSend');
        expect(send).toMatch(/CALL `ClubWriteCheck`\(_ClubID, mycode\);/);
        expect(send).toMatch(/CALL `ClubSendCheck`\(_ClubID, 'parents', mycode\);/);
        expect(send).toMatch(/CALL `ClubSlipAccountCheck`\(_ClubID, mycode\);/);
        // the batch for paper never prints an address (the treasurer does not see one)
        expect(slipProc('ClubSlipsBatchGet')).toMatch(/'' AS `PayerStreet`, '' AS `PayerCity`/);
    });
    it('the erase keeps the club\'s record and kills the links; the export lists the slips sent to you', () => {
        expect(proc('Users', 'AdminUserErase')).toMatch(/UPDATE `Slips` SET `PayerUserID` = NULL, `TokenHash` = NULL,/);
        expect(proc('Users', 'UserDataExportGet')).toMatch(/SELECT 'slipsSentToYou' AS _set[\s\S]+WHERE s\.`PayerUserID` = _UserID/);
    });
});

describe('THE MAIL: one per payer and child, the links, the PDF attached; the alert\'s words', () => {
    const t = newSlipToken().token;
    const input = { clubName: 'NK Primjer', member: 'Luka H.', items: [
        { what: 'Trenarina U11 · studeni 2026.', amount: '36,00 €', due: '15. 11. 2026.', link: `http://localhost:5974/u/${t}` },
        { what: 'Godišnja članarina · studeni 2026.', amount: '20,00 €', due: '15. 11. 2026.', link: 'http://localhost:5974/u/x' },
    ] };
    it('Croatian and English, every slip with its link; the subject names the club, the child and the period', () => {
        const hr = giveMeMailTemplateSlip(input, 'hr');
        expect(hr).toContain(`/u/${t}`);
        expect(hr).toContain('Uplatnice su u privitku (PDF)');
        expect(hr).toContain('Trenarina U11');
        expect(giveMeMailTemplateSlip({ ...input, items: [input.items[0]] }, 'en')).toContain('The slip is attached as a PDF');
        expect(slipMailSubject(input, '11/2026', 'hr')).toBe('Uplatnica: NK Primjer · Luka H. · 11/2026');
        expect(slipMailSubject(input, '11/2026', 'en')).toBe('Payment slip: NK Primjer · Luka H. · 11/2026');
        expect(stripOneShotLinks(htmlMailToTextMail(hr))).not.toContain(t);
    });
    it('the alert: "NK Primjer: Luka H., 56,00 €"', () => {
        expect(slipAlertMessage('NK Primjer', 'Luka H.', 5600, 'hr')).toBe('NK Primjer: Luka H., 56,00 €');
        expect(slipAlertMessage('NK Primjer', 'Luka H.', 5600, 'en')).toBe('NK Primjer: Luka H., 56.00 €');
    });
});

describe('THE SAMPLE the board sees (nothing sent): a made-up member whose reference matches nobody', () => {
    it('member number 0, a valid HR01 check digit, the club\'s real recipient and account', () => {
        const ref = `0-202611-1${String(mod11ini('02026111'))}`;
        const row = sampleSlipRow({ ClubName: 'NK Primjer', RecipientName: 'NOGOMETNI KLUB PRIMJER', Iban: 'HR2923600001102345678', AmountCents: 3000, DueDay: 15, PlanName: 'Trenarina U9', PlanNo: 1 }, 'hr', '2026-11-12', ref);
        expect(row['Sample']).toBe(1);
        expect(row['MemberNo']).toBe(0);
        expect(row['DueDate']).toBe('2026-11-15');
        expect(isValidHr01(ref)).toBe(true);
        expect(parseFeeReference(`HR01 ${ref}`)?.memberNo).toBe(0);
        expect(hub3FieldValues(slipHub3Fields(row))[13]).toBe('Trenarina U9 11/2026 Luka H.');
    });
});
