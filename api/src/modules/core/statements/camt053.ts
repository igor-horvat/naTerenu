import {
    MAX_STATEMENT_BYTES, MAX_STATEMENT_LINES, type ParsedStatement, type RawLine, StatementFileError, clean, normalizeIban, parseDay,
} from './statementRules';
import { xmlEvents } from './xmlEvents';

/**
 * THE camt.053 READER (ISO 20022 "Bank to Customer Statement", `BkToCstmrStmt`; PLAN §4.5 step 1, §5.5; task 14): one
 * pass over the safe event reader (xmlEvents.ts: no DTD, no entities, never rendered), no tree. What it takes, by
 * element name (any version: .001.02 to .001.13 name these the same; a v8+ `Pty` level and `Sts/Cd` are understood):
 *   Stmt/Id, ElctrncSeqNb, LglSeqNb               the statement's number (ElctrncSeqNb first)
 *   Stmt/FrToDt/FrDtTm, ToDtTm                    the period (else the balances' days)
 *   Stmt/Acct/Id/IBAN, Acct/Ccy                   the account (EUR only: 117646)
 *   Stmt/Bal (Tp/CdOrPrtry/Cd OPBD | PRCD | CLBD, Amt, CdtDbtInd, Dt)   the opening and closing booked balances
 *   Ntry: Amt (Ccy), CdtDbtInd, Sts (BOOK; PDNG / INFO are skipped), BookgDt, ValDt, AcctSvcrRef, AddtlNtryInf
 *     NtryDtls/TxDtls: Refs/AcctSvcrRef, Amt | AmtDtls/TxAmt/Amt, RltdPties/Dbtr|Cdtr[/Pty]/Nm, DbtrAcct|CdtrAcct/Id/IBAN,
 *     UltmtDbtr/Nm, RmtInf/Ustrd (joined), RmtInf/Strd/CdtrRefInf/Ref (+ Tp/CdOrPrtry/Cd|Prtry), AddtlTxInf
 * An entry with several transactions that each carry an amount (a batch) is one line per transaction; otherwise one line
 * per entry. The other party is the DEBTOR of a credit (the payer) and the CREDITOR of a debit (the payee). Several
 * statements in one file must be of one account (117647): the first's opening and the last's closing count.
 * Refusals: not XML or not a statement (117643), a DTD / an entity (117644), too big or too many lines (117645), not
 * EUR (117646), more than one account (117647), no line at all (117651).
 */

interface Tx {
    ref: string; amount: string; ccy: string; ind: string; name: string; iban: string; ultimate: string;
    ustrd: string[]; strdRef: string; strdType: string; extra: string;
    dbtrName: string; dbtrIban: string; cdtrName: string; cdtrIban: string;
}
interface Entry {
    ref: string; ntryRef: string; amount: string; ccy: string; ind: string; status: string; booking: string; value: string; info: string;
    reversal: boolean; txs: Tx[];
}
interface Bal { code: string; amount: string; ind: string; day: string }
interface Stmt { id: string; elSeq: string; lglSeq: string; from: string; to: string; iban: string; ccy: string; bals: Bal[]; entries: Entry[] }

const newTx = (): Tx => ({
    ref: '', amount: '', ccy: '', ind: '', name: '', iban: '', ultimate: '', ustrd: [], strdRef: '', strdType: '', extra: '',
    dbtrName: '', dbtrIban: '', cdtrName: '', cdtrIban: '',
});

/** "40.00" (ISO: a dot, up to 5 decimals) -> cents; null when it is not an amount of whole cents. */
export function isoCents(s: string): number | null {
    const m = /^\s*(\d{1,13})(?:\.(\d{1,5}))?\s*$/.exec(s);
    if (!m) return null;
    const frac = (m[2] ?? '').padEnd(5, '0');
    if (frac.slice(2) !== '000') return null;
    return Number(m[1]) * 100 + Number(frac.slice(0, 2));
}

/** The file as UTF-8 text (a BOM dropped); a declared other encoding is refused (camt.053 is UTF-8). */
export function camtText(buf: Buffer): string {
    if (buf.length > MAX_STATEMENT_BYTES) throw new StatementFileError('117645');
    let text: string;
    try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
        throw new StatementFileError('117643');
    }
    const decl = /^﻿?\s*<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i.exec(text);
    if (decl && !/^utf-?8$/i.test(decl[1])) throw new StatementFileError('117643');
    return text;
}

/** Does this look like an XML file (to pick the reader)? */
export const looksLikeXml = (buf: Buffer): boolean => /^﻿?\s*</.test(buf.subarray(0, 200).toString('utf8'));

/** Read a camt.053 file. */
export function parseCamt053(buf: Buffer): ParsedStatement {
    const xml = camtText(buf);
    const path: string[] = [];
    const stmts: Stmt[] = [];
    let stmt: Stmt | null = null;
    let bal: Bal | null = null;
    let entry: Entry | null = null;
    let tx: Tx | null = null;
    let sawRoot = false;
    let entries = 0;
    let amtCcy = '';
    let text = '';

    const at = (suffix: string): boolean => {
        const p = `/${path.join('/')}`;
        return p.endsWith(`/${suffix}`);
    };

    for (const ev of xmlEvents(xml)) {
        if (ev.type === 'open') {
            path.push(ev.name);
            text = '';
            if (ev.name === 'BkToCstmrStmt') sawRoot = true;
            if (ev.name === 'Stmt' && at('BkToCstmrStmt/Stmt')) {
                stmt = { id: '', elSeq: '', lglSeq: '', from: '', to: '', iban: '', ccy: '', bals: [], entries: [] };
            } else if (stmt && ev.name === 'Bal' && at('Stmt/Bal')) {
                bal = { code: '', amount: '', ind: '', day: '' };
            } else if (stmt && ev.name === 'Ntry' && at('Stmt/Ntry')) {
                entries++;
                if (entries > MAX_STATEMENT_LINES) throw new StatementFileError('117645');
                entry = { ref: '', ntryRef: '', amount: '', ccy: '', ind: '', status: '', booking: '', value: '', info: '', reversal: false, txs: [] };
            } else if (entry && ev.name === 'TxDtls' && at('NtryDtls/TxDtls')) {
                tx = newTx();
                if (entry.txs.length >= MAX_STATEMENT_LINES) throw new StatementFileError('117645');
            }
            if (ev.name === 'Amt') amtCcy = ev.attrs['Ccy'] ?? '';
            continue;
        }
        if (ev.type === 'text') {
            text += ev.text;
            continue;
        }
        // close: the element's text is complete
        const v = text.trim();
        text = '';
        if (stmt && !entry && !bal) {
            if (at('Stmt/Id')) stmt.id = v;
            else if (at('Stmt/ElctrncSeqNb')) stmt.elSeq = v;
            else if (at('Stmt/LglSeqNb')) stmt.lglSeq = v;
            else if (at('Stmt/FrToDt/FrDtTm') || at('Stmt/FrToDt/FrDt')) stmt.from = v;
            else if (at('Stmt/FrToDt/ToDtTm') || at('Stmt/FrToDt/ToDt')) stmt.to = v;
            else if (at('Stmt/Acct/Id/IBAN')) stmt.iban = normalizeIban(v);
            else if (at('Stmt/Acct/Ccy')) stmt.ccy = v.toUpperCase();
        }
        if (bal) {
            if (at('Bal/Tp/CdOrPrtry/Cd') || at('Bal/Tp/CdOrPrtry/Prtry')) bal.code = bal.code || v.toUpperCase();
            else if (at('Bal/Amt')) { bal.amount = v; if (amtCcy && amtCcy.toUpperCase() !== 'EUR') throw new StatementFileError('117646'); }
            else if (at('Bal/CdtDbtInd')) bal.ind = v.toUpperCase();
            else if (at('Bal/Dt/Dt') || at('Bal/Dt/DtTm')) bal.day = v;
        }
        if (entry && !tx) {
            if (at('Ntry/Amt')) { entry.amount = v; entry.ccy = amtCcy.toUpperCase(); }
            else if (at('Ntry/CdtDbtInd')) entry.ind = v.toUpperCase();
            else if (at('Ntry/RvslInd')) entry.reversal = v.toLowerCase() === 'true';
            else if (at('Ntry/Sts') || at('Ntry/Sts/Cd') || at('Ntry/Sts/Prtry')) entry.status = entry.status || v.toUpperCase();
            else if (at('Ntry/BookgDt/Dt') || at('Ntry/BookgDt/DtTm')) entry.booking = v;
            else if (at('Ntry/ValDt/Dt') || at('Ntry/ValDt/DtTm')) entry.value = v;
            else if (at('Ntry/AcctSvcrRef')) entry.ref = v;
            else if (at('Ntry/NtryRef')) entry.ntryRef = v;
            else if (at('Ntry/AddtlNtryInf')) entry.info = v;
        }
        if (tx) {
            if (at('TxDtls/Refs/AcctSvcrRef')) tx.ref = v;
            else if (at('TxDtls/Amt') || at('TxDtls/AmtDtls/TxAmt/Amt')) { tx.amount = v; tx.ccy = amtCcy.toUpperCase(); }
            else if (at('TxDtls/CdtDbtInd')) tx.ind = v.toUpperCase();
            else if (at('RltdPties/Dbtr/Nm') || at('RltdPties/Dbtr/Pty/Nm')) tx.dbtrName = v;
            else if (at('RltdPties/DbtrAcct/Id/IBAN')) tx.dbtrIban = v;
            else if (at('RltdPties/Cdtr/Nm') || at('RltdPties/Cdtr/Pty/Nm')) tx.cdtrName = v;
            else if (at('RltdPties/CdtrAcct/Id/IBAN')) tx.cdtrIban = v;
            else if (at('RltdPties/UltmtDbtr/Nm') || at('RltdPties/UltmtDbtr/Pty/Nm')) tx.ultimate = v;
            else if (at('RmtInf/Ustrd')) tx.ustrd.push(v);
            else if (at('CdtrRefInf/Ref')) tx.strdRef = v;
            else if (at('CdtrRefInf/Tp/CdOrPrtry/Cd') || at('CdtrRefInf/Tp/CdOrPrtry/Prtry')) tx.strdType = v;
            else if (at('TxDtls/AddtlTxInf')) tx.extra = v;
        }
        const name = path.pop();
        if (name === 'TxDtls' && tx && entry) { entry.txs.push(tx); tx = null; }
        else if (name === 'Ntry' && entry && stmt && !tx) { stmt.entries.push(entry); entry = null; }
        else if (name === 'Bal' && bal && stmt) { stmt.bals.push(bal); bal = null; }
        else if (name === 'Stmt' && stmt && !entry && !bal) { stmts.push(stmt); stmt = null; }
    }
    if (!sawRoot || stmts.length === 0) throw new StatementFileError('117643');
    const ibans = [...new Set(stmts.map((s) => s.iban).filter(Boolean))];
    if (ibans.length > 1) throw new StatementFileError('117647');
    if (stmts.some((s) => s.ccy && s.ccy !== 'EUR')) throw new StatementFileError('117646');

    const lines: RawLine[] = [];
    let skipped = 0;
    for (const s of stmts) {
        for (const e of s.entries) {
            const booked = e.status === '' || e.status === 'BOOK' || e.status === 'BOOKED';
            if (!booked || (e.ccy && e.ccy !== 'EUR')) { skipped++; continue; }
            const day = parseDay(e.booking) ?? parseDay(e.value);
            const entryCents = isoCents(e.amount);
            if (!day || entryCents === null || (e.ind !== 'CRDT' && e.ind !== 'DBIT')) throw new StatementFileError('117643');
            const split = e.txs.length > 1 && e.txs.every((t) => isoCents(t.amount) !== null);
            const txs = split ? e.txs : [e.txs[0] ?? newTx()];
            txs.forEach((t, i) => {
                const cents = split ? (isoCents(t.amount) ?? 0) : entryCents;
                const ind = split && t.ind ? t.ind : e.ind;
                if (cents <= 0) return;
                if (split && t.ccy && t.ccy !== 'EUR') { skipped++; return; }
                const incoming = ind === 'CRDT';
                const party = incoming ? (t.dbtrName || t.ultimate) : t.cdtrName;
                const partyIban = incoming ? t.dbtrIban : t.cdtrIban;
                const typed = /^HR\d{2}$/i.test(t.strdType.trim()) ? t.strdType.trim().toUpperCase() : '';
                const desc = [...t.ustrd, t.extra, txs.length === 1 ? e.info : '', e.reversal ? '(storno)' : ''].filter(Boolean).join(' ');
                const bankRef = (split ? (t.ref || (e.ref ? `${e.ref}/${String(i + 1)}` : '')) : (e.ref || t.ref || e.ntryRef));
                lines.push({
                    bankRef: clean(bankRef, 200), bookingDate: day, valueDate: parseDay(e.value), direction: incoming ? 'in' : 'out', amountCents: cents,
                    partyName: clean(party, 140), partyIban: normalizeIban(partyIban), model: typed, reference: clean(t.strdRef, 60),
                    description: clean(desc, 500),
                });
            });
        }
    }
    if (lines.length > MAX_STATEMENT_LINES) throw new StatementFileError('117645');
    if (lines.length === 0) throw new StatementFileError('117651');

    const first = stmts[0];
    const last = stmts[stmts.length - 1];
    const signed = (b: Bal | undefined): number | null => {
        if (!b) return null;
        const c = isoCents(b.amount);
        if (c === null) return null;
        return b.ind === 'DBIT' ? -c : c;
    };
    const opening = first.bals.find((b) => b.code === 'OPBD') ?? first.bals.find((b) => b.code === 'PRCD');
    const closing = last.bals.find((b) => b.code === 'CLBD');
    const days = stmts.flatMap((s) => [parseDay(s.from), parseDay(s.to)]).filter((d): d is string => d !== null).sort();
    const balDays = [parseDay(opening?.day), parseDay(closing?.day)].filter((d): d is string => d !== null).sort();
    const seqOf = (s: Stmt): string => s.elSeq || s.lglSeq || s.id;
    const no = stmts.length === 1 ? seqOf(first) : `${seqOf(first)}–${seqOf(last)}`;
    const seq = stmts.length === 1 && /^\d{1,9}$/.test(first.elSeq || first.lglSeq) ? Number(first.elSeq || first.lglSeq) : null;
    return {
        format: 'camt053',
        iban: first.iban,
        statementNo: clean(no, 35),
        seqNo: seq,
        fromDate: days[0] ?? balDays[0] ?? null,
        toDate: days[days.length - 1] ?? balDays[balDays.length - 1] ?? null,
        openingCents: signed(opening),
        closingCents: signed(closing),
        lines,
        skipped,
    };
}
