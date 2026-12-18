import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { formatEur, parseEurToCents } from '@library/services/feesService';
import type { TreasuryAnswer, TreasuryEntry, TreasuryType, TreasuryWriteAnswer } from '@library/services/treasuryService';
import {
    TREASURY_WHAT_IS, cashBoxOf, entryRow, fiscalNoticeShown, inPairs, lastEntries, negativeLine, partnerKey, photoLine, quickEntryShown, quickTypes,
    suggestedLine, treasuryAnswer, treasuryBody, treasuryDone, treasuryFileName, treasuryReason, treasuryTypeName, typedValue, zagrebDay, type TreasuryFmt,
} from '../treasuryView';

/**
 * Task 62 (docs/LAYOUT-ONE-HAND.md §2 "The board's money", §4, §6 9 and 24, Appendix A.29 items 274–278): Blagajna as
 * utils/treasuryView.ts works it out, held against THE OLD SCREEN (screens/KlubTreasuryScreen before task 62, its rules copied
 * below): the kinds it offered, THE ENTRY IT SENT (on 3 000 random forms) and the two sentences it refused with in their order,
 * the day, the last ten entries' words, the done card's words, the file's name, where the fiscal notice and the form show; and
 * the sources: the blocks, one `svc.add` then the photo, the photo's Ukloni, the share's busy state, the testIDs
 * `api/bin/e2eTask22ui.sh` drives.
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
const f: TreasuryFmt = { money: (c) => formatEur(c, 'hr'), day: (v) => (v ? `${Number(v.slice(8, 10))}. ${Number(v.slice(5, 7))}. ${v.slice(0, 4)}.` : '') };

const TYPES: TreasuryType[] = [
    { Direction: 'in', Code: 'membership', NameHr: 'Članarina', NameEn: 'Membership fee', Source: 'plan', Sort: 10, Active: 1 },
    { Direction: 'in', Code: 'other', NameHr: 'Ostali primici', NameEn: 'Other income', Source: 'plan', Sort: 110, Active: 1 },
    { Direction: 'out', Code: 'rent', NameHr: 'Najam dvorane i terena', NameEn: 'Hall and field rent', Source: 'list', Sort: 10, Active: 1 },
    { Direction: 'out', Code: 'old', NameHr: 'Staro', NameEn: 'Old', Source: 'list', Sort: 15, Active: 0 },
    { Direction: 'out', Code: 'equipment', NameHr: 'Oprema', NameEn: 'Equipment', Source: 'list', Sort: 20, Active: 1 },
    { Direction: 'out', Code: 'other', NameHr: 'Ostali izdaci', NameEn: 'Other expenses', Source: 'list', Sort: 70, Active: 1 },
];
const entry = (over: Partial<TreasuryEntry> = {}): TreasuryEntry => ({
    EntryID: 1, AccountID: 1, ToAccountID: null, EntryDate: '2026-11-11', Kind: 'out', AmountCents: 1800, Type: 'other', TypeNameHr: null, TypeNameEn: null,
    Status: 'booked', Source: 'hand', Description: 'Pranje dresova', PartnerName: '', HasOib: 0, DocumentNo: '', MemberID: null, MemberNo: null, MemberName: '',
    PaymentID: null, TransactionID: null, CashDocKind: 'isplatnica', CashDocYear: 2026, CashDocNo: 2, CashDoc: 'I-2/2026', StornoOfEntryID: null,
    StornoByEntryID: null, StornoReason: '', CreatedByName: '', CreatedAt: '', Files: 0, Locked: 0, MovementCents: -1800, BalanceCents: 7380, ...over,
});

// ── THE OLD SCREEN's rules (2026-12-09, before task 62), copied as they were ──────────────────────────────────────────────────
const oldToday = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
const oldTypes = (types: TreasuryType[], kind: 'out' | 'in') => types.filter((x) => x.Active && x.Direction === kind);
const oldTypeName = (types: TreasuryType[], lang: string) => (code: string, k: string): string => {
    const x = types.find((y) => y.Code === code && y.Direction === (k === 'in' ? 'in' : 'out'));
    return x ? (lang.startsWith('en') ? x.NameEn : x.NameHr) : '';
};
const oldSave = (accountID: number, today: string, kind: 'out' | 'in', amount: string, type: string, desc: string, partner: string) => {
    const cents = parseEurToCents(amount);
    if (!cents || cents <= 0) return { error: 'app:treasury.amountWrong' };
    if (!type) return { error: 'app:treasury.pickType' };
    return { body: { AccountID: accountID, EntryDate: today, Kind: kind, AmountCents: cents, Type: type, Description: desc.trim(), PartnerName: partner.trim() } };
};
const oldRow = (e: TreasuryEntry, lang: string) => {
    const typeName = oldTypeName(TYPES, lang);
    return {
        title: `${e.CashDoc} · ${e.Description || typeName(e.Type, e.Kind) || (e.Kind === 'transfer' ? 'Prijenos' : 'Unos')}`,
        meta: `${f.day(e.EntryDate)}${e.Kind !== 'transfer' ? ` · ${typeName(e.Type, e.Kind)}` : ''}${e.StornoOfEntryID ? ' · storno' : ''}`,
        amount: f.money(e.MovementCents ?? 0), plus: (e.MovementCents ?? 0) >= 0, disabled: !e.CashDoc,
    };
};

const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const AMOUNTS = ['', '0', '0,00', '18,00', '18', '18,5', '1.234,56', 'abc', '-3', ' 45,90 € ', '3.5', '12,345'];
const TEXTS = ['', '   ', 'Pranje dresova', '  Oprema  ', 'x'.repeat(300)];

describe('Blagajna: the quick entry sends the old entry (A 277)', () => {
    it('THE BODY = the old screen\'s on 3 000 random forms; refused with the old two sentences in their order', () => {
        const r = rng(22);
        let sent = 0;
        for (let i = 0; i < 3000; i++) {
            const kind = pick(r, ['out', 'in'] as const);
            const amount = pick(r, AMOUNTS);
            const type = pick(r, ['', 'other', 'rent', 'membership']);
            const desc = pick(r, TEXTS);
            const partner = pick(r, TEXTS);
            const old = oldSave(4, '2026-12-09', kind, amount, type, desc, partner);
            const mine = treasuryBody(4, '2026-12-09', kind, amount, type, desc, partner);
            if ('error' in old) assert.deepEqual(mine, { ok: false, reason: old.error });
            else { assert.equal(mine.ok, true); if (mine.ok) assert.equal(JSON.stringify(mine.body), JSON.stringify(old.body)); sent++; }
            assert.equal(treasuryReason(amount, type), 'error' in old ? old.error : null, 'the button is off exactly when the old tap was refused');
        }
        assert.ok(sent > 300 && sent < 2900, `both ways (${String(sent)})`);
        assert.equal(tr('app:treasury.amountWrong'), 'Upišite iznos veći od nule, npr. 18,00.');
        assert.equal(tr('app:treasury.pickType'), 'Odaberite vrstu.');
    });

    it('the entry\'s day is today in Zagreb, as before (also just after midnight there)', () => {
        for (const iso of ['2026-12-09T10:00:00Z', '2026-12-31T23:30:00Z', '2026-06-30T22:30:00Z', '2026-03-29T00:59:00Z']) {
            assert.equal(zagrebDay(new Date(iso)), oldToday(new Date(iso)));
        }
        assert.equal(zagrebDay(new Date('2026-12-31T23:30:00Z')), '2027-01-01');
    });

    it('Vrsta: the codebook\'s ACTIVE kinds for the direction, in its order, two to a line', () => {
        for (const k of ['out', 'in'] as const) assert.deepEqual(quickTypes(TYPES, k), oldTypes(TYPES, k));
        assert.deepEqual(quickTypes(TYPES, 'out').map((x) => x.Code), ['rent', 'equipment', 'other']);
        assert.deepEqual(inPairs([1, 2, 3, 4, 5]), [[1, 2], [3, 4], [5]]);
        assert.deepEqual(inPairs([]), []);
        assert.equal(tr(partnerKey('out')), 'Od koga je račun');
        assert.equal(tr(partnerKey('in')), 'Tko je uplatio');
    });

    it('the typed rows and the photo row say what is there, or "neobavezno"', () => {
        assert.equal(typedValue('  ', tr), 'neobavezno');
        assert.equal(typedValue(' Pranje ', tr), 'Pranje');
        assert.equal(photoLine(null, tr), 'neobavezno');
        assert.equal(photoLine('racun.jpg', tr), 'Račun spreman: racun.jpg');
    });
});

describe('Blagajna: the page\'s words (A 274–276, 278)', () => {
    const head = (over: Partial<TreasuryAnswer> = {}): Pick<TreasuryAnswer, 'accounts' | 'club' | 'counts'> => ({
        accounts: [
            { AccountID: 2, Kind: 'bank', BalanceCents: 100 } as TreasuryAnswer['accounts'][number],
            { AccountID: 4, Kind: 'cash', BalanceCents: 7380, NegativeDays: 0, FirstNegativeDay: null, LowestCents: null } as TreasuryAnswer['accounts'][number],
        ],
        club: { ClubID: 1, Status: 'active', ShortName: 'NK', LegalName: 'NK', PlainCase: 1, OffersBooks: 1, FiscalNotice: 0, CanWrite: 1, Today: '', LastEndedMonth: '' },
        counts: { Suggested: 0, TransfersOpen: 0, LinesWaiting: 0, LinesIgnored: 0, Entries: 0 },
        ...over,
    });

    it('the answer is the cash box\'s balance with "Stanje blagajne danas"; the warnings in their words', () => {
        const h = head();
        const cash = cashBoxOf(h);
        assert.equal(cash?.AccountID, 4);
        assert.deepEqual(treasuryAnswer(cash!, tr, f), { value: '73,80 €', line: 'Stanje blagajne danas' });
        assert.equal(negativeLine(cash!, tr, f), null);
        assert.equal(negativeLine({ NegativeDays: 2, FirstNegativeDay: '2026-11-03', LowestCents: -1250 }, tr, f),
            'Stanje je bilo ispod nule 3. 11. 2026. (najniže -12,50 €). Provjerite unose u konzoli.');
        assert.equal(suggestedLine(h, tr), null);
        assert.equal(suggestedLine({ counts: { ...h.counts, Suggested: 2 } }, tr), 'Isplata s izvoda koje čekaju vrstu: 2 (u konzoli).');
    });

    it('THE FISCAL NOTICE word for word, where the API says the club has it; the form only with CanWrite and a cash box', () => {
        assert.equal(tr('app:treasury.fiscalNotice'), 'Na Terenu ne izdaje fiskalizirane račune ni eRačune.');
        assert.equal(fiscalNoticeShown(head()), false);
        assert.equal(fiscalNoticeShown(head({ club: { ...head().club!, FiscalNotice: 1 } })), true);
        assert.equal(fiscalNoticeShown(null), false);
        assert.equal(quickEntryShown(head()), true);
        assert.equal(quickEntryShown(head({ club: { ...head().club!, CanWrite: 0 } })), false);
        assert.equal(quickEntryShown(head({ accounts: [] })), false);
    });

    it('the done notice: the document\'s number and amount, the photo, below zero, uplatnica or isplatnica', () => {
        const a: TreasuryWriteAnswer = {
            entry: { EntryID: 9, ClubID: 1, AccountID: 4, ToAccountID: null, EntryDate: '2026-12-09', Kind: 'out', AmountCents: 1800, Type: 'other', Status: 'booked',
                Source: 'hand', CashDocKind: 'isplatnica', CashDocYear: 2026, CashDocNo: 2, CashDoc: 'I-2/2026' },
            cash: { NegativeDays: 0 },
        };
        assert.deepEqual(treasuryDone(a, false, tr, f), { saved: 'Spremljeno: I-2/2026 · 18,00 €', photo: null, negative: null, shareKey: 'app:treasury.shareOut' });
        const b = treasuryDone({ ...a, entry: { ...a.entry, CashDocKind: 'uplatnica' }, cash: { NegativeDays: 1 } }, true, tr, f);
        assert.equal(b.photo, 'Fotografija računa je spremljena uz unos.');
        assert.equal(b.negative, 'Upozorenje: s ovim unosom blagajna pada ispod nule.');
        assert.equal(tr(b.shareKey), 'Podijelite uplatnicu (PDF)');
        assert.equal(tr('app:treasury.shareOut'), 'Podijelite isplatnicu (PDF)');
        assert.equal(treasuryFileName('I-2/2026'), 'I-2-2026.pdf');
        assert.equal(treasuryFileName(''), 'blagajna.pdf');
    });

    it('Zadnji unosi blagajne: the ten newest first, each with the old two lines, the movement in its tone AND in its words', () => {
        const many = Array.from({ length: 13 }, (_, i) => entry({ EntryID: i + 1 }));
        assert.deepEqual(lastEntries(many).map((e) => e.EntryID), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
        const cases = [
            entry(), entry({ Description: '' }), entry({ Description: '', Type: 'nope' }), entry({ Kind: 'in', Type: 'membership', MovementCents: 1800, CashDoc: 'U-3/2026' }),
            entry({ Kind: 'transfer', Description: '', MovementCents: -10000 }), entry({ StornoOfEntryID: 4, MovementCents: 4990 }), entry({ CashDoc: '' }),
        ];
        for (const e of cases) {
            const v = entryRow(e, TYPES, 'hr', tr, f);
            const o = oldRow(e, 'hr');
            assert.equal(v.title, o.title);
            assert.equal(v.line, o.meta);
            assert.equal(v.value, o.amount);
            assert.equal(v.valueTone, o.plus ? 'good' : 'bad');
            assert.equal(v.shares, !o.disabled);
            // the word says what the colour says: the movement on the box (a storno of an expense is green and "u blagajnu")
            assert.equal(v.valueLine, o.plus ? 'u blagajnu' : 'iz blagajne');
        }
        assert.equal(treasuryTypeName(TYPES, 'other', 'out', 'en'), 'Other expenses');
        assert.equal(treasuryTypeName(TYPES, 'other', 'transfer', 'hr'), 'Ostali izdaci');
    });

    it('the footnotes are Što je ovo?\'s; every key here is in HR and EN', () => {
        assert.deepEqual(TREASURY_WHAT_IS, ['app:treasury.hint', 'app:treasury.console']);
        for (const k of ['optional', 'moveIn', 'moveOut', 'photoTitle', 'photoRemove', 'camera', 'library', 'photoReady', 'save', 'saving', 'newTitle', 'kindOut', 'kindIn', 'amount',
            'type', 'description', 'descriptionPh', 'partner', 'payer', 'last', 'hint', 'console', 'fiscalNotice', 'cashBalance', 'negative', 'suggested']) {
            assert.equal(typeof lookup(HR, `treasury.${k}`), 'string', `HR treasury.${k}`);
            assert.equal(typeof lookup(EN, `treasury.${k}`), 'string', `EN treasury.${k}`);
        }
    });
});

describe('Blagajna: the screen\'s source', () => {
    const src = code('screens/KlubTreasuryScreen/index.tsx');
    const styles = code('screens/KlubTreasuryScreen/styles.ts');

    it('ONE `svc.add` with `treasuryBody`, then the photo to that entry (as before); unasked (§6 24)', () => {
        assert.equal(src.match(/svc\.add\(/g)?.length, 1);
        assert.match(src, /const b = treasuryBody\(cash\.AccountID, zagrebDay\(new Date\(\)\), kind, amount, type, desc, partner\);[^]*?svc\.add\(clubID, b\.body\);[^]*?uploadPhoto\(r\.data\.entry\.EntryID, photo\)/);
        assert.match(src, /api\.upload\(treasuryFileUploadPath\(entryID\), sent as unknown as PickedFile, undefined, undefined, \{ timeoutMs: 120000 \}\)/);
        assert.ok(!/<Ask\b/.test(src));
    });

    it('the reads as before: the head and the cash box\'s entries, on opening and on the bump', () => {
        assert.equal(src.match(/svc\.get\(/g)?.length, 1);
        assert.equal(src.match(/svc\.entries\(/g)?.length, 1);
        assert.match(src, /useEffect\(\(\) => \{ void load\(\); \}, \[load, bump\]\);/);
    });

    it('on the blocks: the club bar, Segment, a 50 pt field, half Choices, typed rows, the photo\'s page with Ukloni, Više, the share busy', () => {
        assert.match(src, /header=\{<>\{header\(onClose\)\}<KlubBar \/><\/>\}/);
        assert.match(src, /<Segment options=\{\[\['out', t\('treasury\.kindOut'\)\], \['in', t\('treasury\.kindIn'\)\]\]\} value=\{kind\}\s*onChange=\{\(k\) => \{ setKind\(k\); setType\(''\);/);
        assert.match(src, /testID="klub-treasury-kind"/);
        assert.match(src, /minHeight: sizes\.heights\.bottomButton \}\]\} value=\{amount\}/);
        assert.match(src, /<Choice key=\{x\.Code\} half /);
        assert.match(src, /<Row title=\{t\('treasury\.photoRemove'\)\} danger onPress=\{\(\) => setPhoto\(null\)\} testID="klub-treasury-photo-remove" \/>/);
        assert.match(src, /line=\{sharing === done\.answer\.entry\.EntryID \? t\('slip\.sharing'\) : done\.answer\.entry\.CashDoc\} external\s*disabled=\{sharing !== null\}/);
        assert.match(src, /<MoreGroup>\s*<Row title=\{t\('treasury\.last'\)\}/);
        assert.match(src, /\{fiscalNoticeShown\(head\) \? \([^]*?\{t\('treasury\.fiscalNotice'\)\}/);
        assert.match(src, /scrollRef\.current\?\.scrollTo\(\{ y: 0, animated: false \}\)/);
        for (const gone of ['TouchableOpacity', 'chip', 'ChildrenScreen/styles', 'fontSize', 'height:']) assert.ok(!src.includes(gone), gone);
        assert.ok(!/height\s*:/.test(styles));
    });

    it('the testIDs e2eTask22ui drives are on the screen, and the script types Opis on its page', () => {
        const script = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask22ui.sh'), 'utf8');
        for (const id of ['klub-treasury-balance', 'klub-treasury-amount', 'klub-treasury-description-row', 'klub-treasury-description',
            'klub-treasury-description-done', 'klub-treasury-save', 'klub-treasury-done']) {
            assert.ok(src.includes(`'${id}'`) || src.includes(`"${id}"`), `screen: ${id}`);
            assert.ok(script.includes(id), `script: ${id}`);
        }
        assert.match(src, /testID=\{`klub-treasury-type-\$\{x\.Code\}`\}/);
        assert.ok(script.includes('klub-treasury-type-other'));
    });

    it('AppContent hands it Što je ovo? and the help', () => {
        assert.match(code('App.tsx'), /<KlubTreasuryScreen onClose=\{popScreen\} onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>/);
    });
});
