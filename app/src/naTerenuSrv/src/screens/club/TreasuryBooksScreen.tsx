import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { type BookCheck, type BookId, type BooksAnswer, type TreasuryAnswer, useTreasuryService } from '@library/services/treasuryService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useTreasuryFileService } from '@/services/treasuryFileService';
import { money } from './feesUi';
import { formatDay } from './membersUi';
import { TreasuryNav, accountLabel, monthText, todayDay } from './treasuryUi';

/**
 * BLAGAJNA → KNJIGE (/club/treasury/books; PLAN §4.14 step 6, §3.1 step 2; task 23): KNJIGA BLAGAJNE and KNJIGA PRIMITAKA I IZDATAKA
 * for a year or a period (within one calendar year), as PDF and Excel -- the treasurer and the president. Before the buttons:
 * THE CHECKS (a month not closed, a cash day below zero, an entry with no type, a statement gap or missing, the header, entries
 * before the opening) AS A LIST THAT NEVER BLOCKS, and whether each book's columns are confirmed by the accountant ("Nacrt"
 * otherwise). A DOUBLE-ENTRY club is offered the entries' export instead, with one sentence why. The API decides everything
 * again (who, the gate, the period); every file is audited there.
 */
const CHECK_KEY: Record<BookCheck['Code'], string> = {
    header: 'treasury.books.check.header', month_open: 'treasury.books.check.month_open', cash_negative: 'treasury.books.check.cash_negative',
    untyped: 'treasury.books.check.untyped', statement_gap: 'treasury.books.check.statement_gap', statement_missing: 'treasury.books.check.statement_missing',
    before_opening: 'treasury.books.check.before_opening',
};
const FIELD_KEY: Record<string, string> = {
    name: 'treasury.books.field.name', address: 'treasury.books.field.address', oib: 'treasury.books.field.oib', rno: 'treasury.books.field.rno', activity: 'treasury.books.field.activity',
};
const BOOK_KEY: Record<BookId, string> = { cash: 'treasury.books.cash', receipts: 'treasury.books.receipts' };
const EXPORT_KEY: Record<'csv' | 'xlsx' | 'zip', string> = { csv: 'treasury.export.csv', xlsx: 'treasury.export.xlsx', zip: 'treasury.export.zip' };

const yearOf = (day: string): number => Number(day.slice(0, 4));

export const TreasuryBooksScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { club } = useClub();
    const clubID = club?.ClubID ?? 0;
    const svc = useTreasuryService();
    const files = useTreasuryFileService();
    const today = todayDay();
    const [head, setHead] = useState<TreasuryAnswer | null>(null);
    const [year, setYear] = useState(yearOf(today));
    const [from, setFrom] = useState(`${String(yearOf(today))}-01-01`);
    const [to, setTo] = useState(`${String(yearOf(today))}-12-31`);
    const [books, setBooks] = useState<BooksAnswer | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const [loading, setLoading] = useState(false);
    const en = i18n.language.startsWith('en');

    const loadHead = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.get(clubID);
        if (r.success && r.data) setHead(r.data); else setError(r.error ?? t('common.error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    const load = useCallback(async () => {
        if (!clubID || !head?.club?.OffersBooks) return;
        if (!from || !to || from > to || from.slice(0, 4) !== to.slice(0, 4)) { setBooks(null); setError(t('treasury.books.periodWrong')); return; }
        setLoading(true);
        const r = await svc.books(clubID, from, to);
        setLoading(false);
        if (r.success && r.data) { setBooks(r.data); setError(null); } else { setBooks(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, head?.club?.OffersBooks, from, to]);
    useEffect(() => { void loadHead(); }, [loadHead]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('treasury.books.title'), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void loadHead(); void load(); } }], [t, load, loadHead]);

    const pickYear = (y: number) => { setYear(y); setFrom(`${String(y)}-01-01`); setTo(`${String(y)}-12-31`); };
    const years = Array.from({ length: 6 }, (_, k) => yearOf(today) - k);
    const download = async (book: BookId, format: 'pdf' | 'xlsx') => {
        const r = await files.bookFile(clubID, book, format, from, to, en ? 'en' : 'hr');
        setMsg(r.success ? { kind: 'success', text: t('treasury.export.done', { name: r.data?.FileName ?? '' }) } : { kind: 'error', text: r.error ?? t('common.error') });
        return r;
    };

    if (!head) return <div className="page"><TreasuryNav />{error ? <Notice kind="error">{error}</Notice> : <Spinner />}</div>;

    // a club with double-entry bookkeeping: the entries' export instead, with one sentence why
    if (!head.club?.OffersBooks) {
        return (
            <div className="page" data-testid="treasury-books-screen">
                <TreasuryNav fiscalNotice={head.club?.FiscalNotice ?? null} />
                {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
                <Panel title={t('treasury.books.doubleTitle')}>
                    <div className="formstack" data-testid="treasury-books-double">
                        <Notice kind="info">{t('treasury.books.doubleWhy')}</Notice>
                        <div className="formrow">
                            <Field label={t('treasury.filter.from')} htmlFor="tb-xfrom"><input id="tb-xfrom" className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
                            <Field label={t('treasury.filter.to')} htmlFor="tb-xto"><input id="tb-xto" className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
                        </div>
                        <div className="formrow">
                            {(['csv', 'xlsx', 'zip'] as const).map((f) => (
                                <ActionButton key={f} label={t(EXPORT_KEY[f])} look="btn" allowedInReadOnly testid={`treasury-books-export-${f}`}
                                    run={async () => {
                                        const r = await files.exportFile(clubID, f, from, to);
                                        setMsg(r.success ? { kind: 'success', text: t('treasury.export.done', { name: r.data?.FileName ?? '' }) } : { kind: 'error', text: r.error ?? t('common.error') });
                                        return r;
                                    }} />
                            ))}
                        </div>
                    </div>
                </Panel>
            </div>
        );
    }

    const draft = books ? books.books.filter((b) => !b.Confirmed) : [];
    return (
        <div className="page" data-testid="treasury-books-screen">
            <TreasuryNav fiscalNotice={head.club?.FiscalNotice ?? null} />
            {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
            <Panel title={t('treasury.books.period')} hint={t('treasury.books.periodHint')}>
                <div className="formrow">
                    <Field label={t('treasury.books.year')} htmlFor="tb-year">
                        <select id="tb-year" className="input input--select" value={year} data-testid="treasury-books-year" onChange={(e) => pickYear(Number(e.target.value))}>
                            {years.map((y) => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </Field>
                    <Field label={t('treasury.filter.from')} htmlFor="tb-from"><input id="tb-from" className="input" type="date" value={from} data-testid="treasury-books-from" onChange={(e) => setFrom(e.target.value)} /></Field>
                    <Field label={t('treasury.filter.to')} htmlFor="tb-to"><input id="tb-to" className="input" type="date" value={to} data-testid="treasury-books-to" onChange={(e) => setTo(e.target.value)} /></Field>
                </div>
            </Panel>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {loading && !books ? <Spinner /> : null}
            {books ? (
                <>
                    {draft.length > 0 ? (
                        <div data-testid="treasury-books-draft"><Notice kind="warning">{t('treasury.books.draftNotice', { books: draft.map((b) => t(BOOK_KEY[b.Book])).join(', ') })}</Notice></div>
                    ) : null}
                    <Panel title={t('treasury.books.checksTitle')} count={books.checks.length} hint={t('treasury.books.checksHint')}>
                        {books.checks.length === 0 ? <div data-testid="treasury-books-checks-none"><EmptyState>{t('treasury.books.checksNone')}</EmptyState></div> : (
                            <ul className="formstack" data-testid="treasury-books-checks" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                {books.checks.map((c) => <CheckLine key={c.Code} c={c} head={head} />)}
                            </ul>
                        )}
                    </Panel>
                    {books.books.map((b) => (
                        <Panel key={b.Book} title={t(BOOK_KEY[b.Book])} hint={en ? b.BasisEn : b.BasisHr}
                            actions={b.Confirmed ? <Badge tone="success">{t('treasury.books.confirmed')}</Badge> : <Badge tone="warning">{t('treasury.books.draft')}</Badge>}>
                            <div className="formstack" data-testid={`treasury-books-${b.Book}`}>
                                <div className="statgrid">
                                    {b.Book === 'cash' ? (
                                        <>
                                            <Stat label={t('treasury.books.carryIn')} value={money(books.cash.CarryInCents)} />
                                            <Stat label={t('treasury.books.cashIn')} value={money(books.cash.InCents)} />
                                            <Stat label={t('treasury.books.cashOut')} value={money(books.cash.OutCents)} />
                                            <Stat label={t('treasury.books.closing')} value={<span data-testid="treasury-books-cash-closing">{money(books.cash.ClosingCents)}</span>}
                                                hint={t('treasury.books.rows', { n: books.cash.Rows })} />
                                        </>
                                    ) : (
                                        <>
                                            <Stat label={t('treasury.books.receiptsIn')} value={money(books.receipts.InCents)} />
                                            <Stat label={t('treasury.books.receiptsOut')} value={money(books.receipts.OutCents)} />
                                            <Stat label={books.receipts.ResultCents >= 0 ? t('treasury.books.surplus') : t('treasury.books.deficit')}
                                                value={<span data-testid="treasury-books-result">{money(Math.abs(books.receipts.ResultCents))}</span>} hint={t('treasury.books.rows', { n: books.receipts.Rows })} />
                                            <Stat label={t('treasury.books.transfers')} value={money(books.receipts.TransfersCents)} hint={t('treasury.books.transfersHint', { n: books.receipts.TransfersCount })} />
                                        </>
                                    )}
                                </div>
                                <div className="table__muted">
                                    {t('treasury.books.columns')}: {b.Columns.map((c) => (en ? c.En : c.Hr)).join(' · ')}
                                </div>
                                <div className="formrow">
                                    <ActionButton label={t('treasury.books.pdf')} look="btn" allowedInReadOnly testid={`treasury-books-${b.Book}-pdf`} run={() => download(b.Book, 'pdf')} />
                                    <ActionButton label={t('treasury.books.xlsx')} look="btn" allowedInReadOnly testid={`treasury-books-${b.Book}-xlsx`} run={() => download(b.Book, 'xlsx')} />
                                </div>
                            </div>
                        </Panel>
                    ))}
                </>
            ) : null}
        </div>
    );
};

/** One check as a sentence, its items below with a link to where it is put right. Never blocks the buttons. */
const CheckLine: React.FC<{ c: BookCheck; head: TreasuryAnswer }> = ({ c, head }) => {
    const { t } = useTranslation('srv');
    const acc = (id: unknown) => accountLabel(t, head.accounts.find((a) => a.AccountID === Number(id)) ?? { Kind: 'bank', Iban: null });
    const items = c.Items;
    let body: React.ReactNode = null;
    let link: { to: string; key: string } | null = null;
    switch (c.Code) {
        case 'header':
            body = ((items[0]?.['Fields'] as string[] | undefined) ?? []).map((f) => t(FIELD_KEY[f] ?? f)).join(', ');
            link = { to: '/club/settings', key: 'treasury.books.go.settings' };
            break;
        case 'month_open':
            body = items.map((x) => `${acc(x['AccountID'])}: ${((x['Months'] as string[] | undefined) ?? []).map(monthText).join(', ')}`).join(' · ');
            link = { to: '/club/treasury/accounts', key: 'treasury.books.go.close' };
            break;
        case 'cash_negative':
            body = items.map((x) => `${formatDay(x['Day'])} (${money(Number(x['BalanceCents']))})`).join(', ');
            link = { to: '/club/treasury', key: 'treasury.books.go.entries' };
            break;
        case 'untyped':
            body = (
                <ul style={{ margin: '4px 0 0 18px' }}>
                    {items.map((x) => (
                        <li key={String(x['EntryID'])}>
                            <Link to={`/club/treasury/${String(x['EntryID'])}`}>{formatDay(x['EntryDate'])} · {money(Number(x['AmountCents']))} · {String(x['Description'] ?? '')}</Link>
                        </li>
                    ))}
                </ul>
            );
            break;
        case 'statement_gap':
            body = items.map((x) => t(x['Why'] === 'balance' ? 'treasury.books.gapBalance' : 'treasury.books.gapNumber',
                { no: String(x['StatementNo'] || '—'), day: formatDay(x['FromDay']), prev: formatDay(x['PrevToDate']), account: acc(x['AccountID']) })).join(' · ');
            link = { to: '/club/statements', key: 'treasury.books.go.statements' };
            break;
        case 'statement_missing':
            body = items.map((x) => t('treasury.books.missingTo', { account: acc(x['AccountID']), last: x['StatementsTo'] ? formatDay(x['StatementsTo']) : t('treasury.books.never'), until: formatDay(x['Until']) })).join(' · ');
            link = { to: '/club/statements', key: 'treasury.books.go.statements' };
            break;
        case 'before_opening':
            body = t('treasury.books.beforeOpeningDay', { day: formatDay(items[0]?.['OpeningDate']) });
            link = { to: '/club/treasury/accounts', key: 'treasury.books.go.opening' };
            break;
        default:
            break;
    }
    return (
        <li data-testid={`treasury-books-check-${c.Code}`}>
            <Badge tone="warning">{t(CHECK_KEY[c.Code], { n: c.Count })}</Badge>
            {body ? <div style={{ marginTop: 4 }}>{body}</div> : null}
            {link ? <div style={{ marginTop: 2 }}><Link to={link.to}>{t(link.key)}</Link></div> : null}
        </li>
    );
};
