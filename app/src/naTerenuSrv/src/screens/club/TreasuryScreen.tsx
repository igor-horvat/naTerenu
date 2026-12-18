import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { parseEurToCents } from '@library/services/feesService';
import {
    useTreasuryService, type EntryKind, type TreasuryAnswer, type TreasuryEntriesAnswer, type TreasuryEntryInput,
} from '@library/services/treasuryService';
import { useHeaderTools } from '@/components/AppShell';
import { EmptyState, Field, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useTreasuryFileService } from '@/services/treasuryFileService';
import { money } from './feesUi';
import { formatDay } from './membersUi';
import { EntryBadges, KIND_KEY, TreasuryNav, accountLabel, monthText, todayDay, typeLabel } from './treasuryUi';

/**
 * BLAGAJNA (/club/treasury; PLAN §4.14 steps 1-5; task 22), for the treasurer and the president: every account's balance today
 * (the cash box first, with THE WARNING when it went below zero on a day), what waits (suggested expenses from the statement,
 * deposits without their bank line), the entries with filters -- account, kind, type, state, period, a word -- in the book's
 * order with the account's RUNNING BALANCE, and "Novi unos": cash in / out with a type, or a deposit / withdrawal between the
 * cash box and a bank account, with the bill's photo or PDF. The API gives the cash document its number and decides every rule
 * (a bank entry is never typed, a closed month refuses, the box below zero only warns). A row opens the entry.
 */
type NewKind = 'in' | 'out' | 'deposit' | 'withdrawal';

export const TreasuryScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { club } = useClub();
    const svc = useTreasuryService();
    const files = useTreasuryFileService();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const clubID = club?.ClubID ?? 0;
    const [head, setHead] = useState<TreasuryAnswer | null>(null);
    const [list, setList] = useState<TreasuryEntriesAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const today = todayDay();
    const firstOfMonth = `${today.slice(0, 8)}01`;
    const accountParam = Number(params.get('account') ?? 0);
    const [kind, setKind] = useState<EntryKind | ''>('');
    const [type, setType] = useState('');
    const [status, setStatus] = useState<'' | 'suggested' | 'booked'>(params.get('status') === 'suggested' ? 'suggested' : '');
    const [from, setFrom] = useState(params.get('status') === 'suggested' ? '' : firstOfMonth);
    const [to, setTo] = useState('');
    const [search, setSearch] = useState('');
    const [formOpen, setFormOpen] = useState(false);

    const cash = head?.accounts.find((a) => a.Kind === 'cash') ?? null;
    const accountID = accountParam || (cash?.AccountID ?? 0);
    const showAll = params.get('account') === '0';

    const loadHead = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.get(clubID);
        if (r.success && r.data) { setHead(r.data); setError(null); } else setError(r.error ?? t('common.error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    const loadList = useCallback(async () => {
        if (!clubID || !head) return;
        setLoading(true);
        const r = await svc.entries(clubID, { AccountID: showAll ? 0 : accountID, Kind: kind, Type: type, Status: status, From: from, To: to, Search: search.trim() });
        setLoading(false);
        if (r.success && r.data) { setList(r.data); setError(null); } else setError(r.error ?? t('common.error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, head, accountID, showAll, kind, type, status, from, to, search]);
    useEffect(() => { void loadHead(); }, [loadHead]);
    useEffect(() => { const h = window.setTimeout(() => { void loadList(); }, 250); return () => window.clearTimeout(h); }, [loadList]);
    const reload = () => { void loadHead(); void loadList(); };

    useHeaderTools(t('treasury.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: reload, disabled: loading },
        { id: 'new', label: t('treasury.new.open'), icon: '＋', onClick: () => setFormOpen((x) => !x), disabled: !head?.club?.CanWrite },
    ], [loading, head, t]);

    const types = head?.types ?? [];
    const pickAccount = (id: number) => { const p = new URLSearchParams(params); p.set('account', String(id)); setParams(p, { replace: true }); };
    const one = !showAll;

    return (
        <div className="page" data-testid="treasury-screen">
            <TreasuryNav fiscalNotice={head?.club?.FiscalNotice ?? null} />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {!head ? <Spinner /> : (
                <>
                    {cash && cash.NegativeDays > 0 ? (
                        <Notice kind="warning"><span data-testid="treasury-negative">{t('treasury.negative', { day: formatDay(cash.FirstNegativeDay), amount: money(cash.LowestCents), n: cash.NegativeDays })}</span></Notice>
                    ) : null}
                    {head.counts.Suggested > 0 ? (
                        <Notice kind="info"><span data-testid="treasury-suggested-notice">{t('treasury.suggestedWait', { n: head.counts.Suggested })} </span>
                            <a href="#" onClick={(e) => { e.preventDefault(); setStatus('suggested'); setFrom(''); setTo(''); const p = new URLSearchParams(params); p.set('account', '0'); setParams(p, { replace: true }); }}>{t('treasury.showSuggested')}</a></Notice>
                    ) : null}
                    {head.counts.TransfersOpen > 0 ? <Notice kind="info">{t('treasury.transfersOpen', { n: head.counts.TransfersOpen })}</Notice> : null}
                    <div className="statgrid">
                        {head.accounts.map((a) => (
                            <div key={a.AccountID} data-testid={`treasury-account-${String(a.AccountID)}`} style={{ cursor: 'pointer' }} onClick={() => pickAccount(a.AccountID)}>
                                <Stat label={accountLabel(t, a)} value={<span data-testid={`treasury-balance-${a.Kind}`}>{money(a.BalanceCents)}</span>}
                                    hint={a.LastClosedMonth ? t('treasury.closedUpTo', { month: monthText(a.LastClosedMonth) }) : t('treasury.notClosed')} />
                            </div>
                        ))}
                    </div>
                    {formOpen && head.club?.CanWrite ? (
                        <NewEntryForm clubID={clubID} head={head} onDone={(id, negative) => { setFormOpen(false); reload(); if (id) navigate(`/club/treasury/${String(id)}`, { state: { saved: true, negative: negative ?? null } }); }}
                            add={svc.add} upload={files.upload} />
                    ) : null}
                    <Panel title={t('treasury.entries')} count={list?.entries.length} hint={t('treasury.entriesHint')}>
                        <div className="formrow" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
                            <select className="input input--select" aria-label={t('treasury.filter.account')} data-testid="treasury-filter-account"
                                value={showAll ? 0 : accountID} onChange={(e) => pickAccount(Number(e.target.value))}>
                                {head.accounts.map((a) => <option key={a.AccountID} value={a.AccountID}>{accountLabel(t, a)}</option>)}
                                <option value={0}>{t('treasury.filter.allAccounts')}</option>
                            </select>
                            <select className="input input--select" aria-label={t('treasury.filter.kind')} data-testid="treasury-filter-kind" value={kind}
                                onChange={(e) => { setKind(e.target.value as EntryKind | ''); setType(''); }}>
                                <option value="">{t('treasury.filter.anyKind')}</option>
                                {(['in', 'out', 'transfer'] as const).map((k) => <option key={k} value={k}>{t(KIND_KEY[k])}</option>)}
                            </select>
                            <select className="input input--select" aria-label={t('treasury.filter.type')} data-testid="treasury-filter-type" value={type} onChange={(e) => setType(e.target.value)}>
                                <option value="">{t('treasury.filter.anyType')}</option>
                                {types.filter((x) => (kind === '' || kind === x.Direction)).map((x) => (
                                    <option key={`${x.Direction}-${x.Code}`} value={x.Code}>{i18n.language.startsWith('en') ? x.NameEn : x.NameHr}</option>
                                ))}
                            </select>
                            <select className="input input--select" aria-label={t('treasury.filter.status')} data-testid="treasury-filter-status" value={status}
                                onChange={(e) => setStatus(e.target.value as '' | 'suggested' | 'booked')}>
                                <option value="">{t('treasury.filter.anyStatus')}</option>
                                <option value="booked">{t('treasury.status.booked')}</option>
                                <option value="suggested">{t('treasury.status.suggested')}</option>
                            </select>
                            <input className="input" type="date" value={from} aria-label={t('treasury.filter.from')} data-testid="treasury-filter-from" onChange={(e) => setFrom(e.target.value)} />
                            <input className="input" type="date" value={to} aria-label={t('treasury.filter.to')} data-testid="treasury-filter-to" onChange={(e) => setTo(e.target.value)} />
                            <input className="input" value={search} placeholder={t('treasury.filter.search')} data-testid="treasury-filter-search" onChange={(e) => setSearch(e.target.value)} />
                        </div>
                        {list ? (
                            <div className="statgrid" data-testid="treasury-totals">
                                <Stat label={t('treasury.totals.in')} value={money(list.totals.InCents)} />
                                <Stat label={t('treasury.totals.out')} value={money(list.totals.OutCents)} />
                                <Stat label={t('treasury.totals.transfers')} value={money(one ? list.totals.TransferInCents - list.totals.TransferOutCents : list.totals.TransferCents)}
                                    hint={t('treasury.totals.transfersHint')} />
                                {one && list.totals.OpeningCents != null ? <Stat label={t('treasury.totals.opening')} value={money(list.totals.OpeningCents)} /> : null}
                                {one && list.totals.ClosingCents != null ? <Stat label={t('treasury.totals.closing')} value={<span data-testid="treasury-closing">{money(list.totals.ClosingCents)}</span>} /> : null}
                            </div>
                        ) : null}
                        {loading && !list ? <Spinner /> : !list || list.entries.length === 0 ? <EmptyState>{t('treasury.none')}</EmptyState> : (
                            <div style={{ overflowX: 'auto' }}>
                                <table className="table" data-testid="treasury-table">
                                    <thead>
                                        <tr>
                                            <th>{t('treasury.col.day')}</th><th>{t('treasury.col.doc')}</th><th>{t('treasury.col.what')}</th><th>{t('treasury.col.type')}</th>
                                            <th style={{ textAlign: 'right' }}>{t('treasury.col.in')}</th><th style={{ textAlign: 'right' }}>{t('treasury.col.out')}</th>
                                            {one ? <th style={{ textAlign: 'right' }}>{t('treasury.col.balance')}</th> : null}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {list.entries.map((e) => {
                                            // the book's columns: a receipt (or a transfer INTO the account) / an expenditure (or OUT of it); a storno negative
                                            const isIn = e.Kind === 'in' || (one && e.Kind === 'transfer' && e.ToAccountID === accountID);
                                            const isOut = e.Kind === 'out' || (one && e.Kind === 'transfer' && e.AccountID === accountID);
                                            return (
                                                <tr key={e.EntryID} data-testid={`treasury-row-${String(e.EntryID)}`} style={{ cursor: 'pointer', opacity: e.StornoByEntryID ? 0.6 : 1 }}
                                                    onClick={() => navigate(`/club/treasury/${String(e.EntryID)}`)}>
                                                    <td>{formatDay(e.EntryDate)}</td>
                                                    <td><strong>{e.CashDoc}</strong>{e.DocumentNo ? <div className="table__muted">{e.DocumentNo}</div> : null}</td>
                                                    <td style={{ maxWidth: 320 }}>
                                                        <Link to={`/club/treasury/${String(e.EntryID)}`} onClick={(ev) => ev.stopPropagation()}>{e.Description || t(KIND_KEY[e.Kind])}</Link>
                                                        {e.PartnerName ? <div className="table__muted">{e.PartnerName}</div> : null}
                                                        {e.MemberID ? <div className="table__muted">{e.MemberName}</div> : null}
                                                        <EntryBadges e={e} />
                                                    </td>
                                                    <td>{e.Kind === 'transfer' ? <>{t('treasury.kind.transfer')}{!one ? <div className="table__muted">{money(e.AmountCents)}</div> : null}</>
                                                        : (typeLabel(types, e.Kind, e.Type, i18n.language) || '—')}</td>
                                                    <td style={{ textAlign: 'right' }}>{isIn ? money(e.AmountCents) : ''}</td>
                                                    <td style={{ textAlign: 'right' }}>{isOut ? money(e.AmountCents) : ''}</td>
                                                    {one ? <td style={{ textAlign: 'right', color: (e.BalanceCents ?? 0) < 0 ? 'var(--c-danger, #b91c1c)' : undefined }}>{money(e.BalanceCents)}</td> : null}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Panel>
                </>
            )}
        </div>
    );
};

/**
 * "NOVI UNOS": the kind first (cash in / out of the box; a deposit to / a withdrawal from a bank account), the day, the amount,
 * the type (by the kind's direction), what for, the partner and the bill's number, the OIB (checked by the API), and the
 * bill's photo or PDF -- uploaded right after the entry is saved. The answer's number and the below-zero warning are shown.
 */
const NewEntryForm: React.FC<{
    clubID: number; head: TreasuryAnswer; onDone: (entryID: number | null, negative?: { day: string; lowest: number } | null) => void;
    add: ReturnType<typeof useTreasuryService>['add']; upload: ReturnType<typeof useTreasuryFileService>['upload'];
}> = ({ clubID, head, onDone, add, upload }) => {
    const { t, i18n } = useTranslation('srv');
    const cash = head.accounts.find((a) => a.Kind === 'cash');
    const banks = head.accounts.filter((a) => a.Kind === 'bank' && a.Active);
    const [kind, setKind] = useState<NewKind>('out');
    const [bank, setBank] = useState<number>(banks[0]?.AccountID ?? 0);
    const [day, setDay] = useState(todayDay());
    const [amount, setAmount] = useState('');
    const [type, setType] = useState('');
    const [desc, setDesc] = useState('');
    const [partner, setPartner] = useState('');
    const [oib, setOib] = useState('');
    const [doc, setDoc] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<{ kind: 'error' | 'success' | 'warning'; text: string } | null>(null);
    const fileRef = useRef<HTMLInputElement | null>(null);
    const direction = kind === 'in' ? 'in' : 'out';
    const typeOptions = useMemo(() => head.types.filter((x) => x.Active && x.Direction === direction), [head.types, direction]);
    const transfer = kind === 'deposit' || kind === 'withdrawal';

    const save = async () => {
        const cents = parseEurToCents(amount);
        if (!cents || cents <= 0) { setMsg({ kind: 'error', text: t('treasury.new.badAmount') }); return; }
        if (!transfer && !type) { setMsg({ kind: 'error', text: t('treasury.new.pickType') }); return; }
        if (!cash) return;
        const input: TreasuryEntryInput = transfer
            ? { AccountID: kind === 'deposit' ? cash.AccountID : bank, ToAccountID: kind === 'deposit' ? bank : cash.AccountID, EntryDate: day, Kind: 'transfer', AmountCents: cents,
                Description: desc.trim() || t(kind === 'deposit' ? 'treasury.new.depositText' : 'treasury.new.withdrawalText') }
            : { AccountID: cash.AccountID, EntryDate: day, Kind: kind as EntryKind, AmountCents: cents, Type: type, Description: desc.trim(), PartnerName: partner.trim(),
                PartnerOib: oib.replace(/\s+/g, '') || undefined, DocumentNo: doc.trim() };
        setBusy(true);
        const r = await add(clubID, input);
        if (!r.success || !r.data) { setBusy(false); setMsg({ kind: 'error', text: r.error ?? t('common.error') }); return; }
        const id = r.data.entry.EntryID;
        if (file) {
            const u = await upload(id, file);
            if (!u.success) { setBusy(false); setMsg({ kind: 'warning', text: t('treasury.new.savedNoFile', { doc: r.data.entry.CashDoc, error: u.error ?? '' }) }); return; }
        }
        setBusy(false);
        onDone(id, Number(r.data.cash.NegativeDays ?? 0) > 0 ? { day: r.data.cash.FirstNegativeDay ?? '', lowest: Number(r.data.cash.LowestCents ?? 0) } : null);
    };

    return (
        <Panel title={t('treasury.new.title')} hint={t('treasury.new.hint')}>
            <div className="formstack" data-testid="treasury-new">
                <div className="chips">
                    {(['out', 'in', 'deposit', 'withdrawal'] as const).map((k) => (
                        <button key={k} type="button" className={`chip${kind === k ? ' chip--on' : ''}`} data-testid={`treasury-new-kind-${k}`}
                            disabled={(k === 'deposit' || k === 'withdrawal') && banks.length === 0} onClick={() => { setKind(k); setType(''); }}>{t(`treasury.new.kind.${k}`)}</button>
                    ))}
                </div>
                <div className="formrow">
                    {transfer && banks.length > 1 ? (
                        <Field label={t('treasury.new.bank')} htmlFor="tr-bank">
                            <select id="tr-bank" className="input input--select" value={bank} onChange={(e) => setBank(Number(e.target.value))}>
                                {banks.map((a) => <option key={a.AccountID} value={a.AccountID}>{accountLabel(t, a)}</option>)}
                            </select>
                        </Field>
                    ) : null}
                    <Field label={t('treasury.new.day')} htmlFor="tr-day"><input id="tr-day" className="input" type="date" max={todayDay()} value={day} data-testid="treasury-new-day" onChange={(e) => setDay(e.target.value)} /></Field>
                    <Field label={t('treasury.new.amount')} htmlFor="tr-amount"><input id="tr-amount" className="input" inputMode="decimal" value={amount} placeholder="0,00" data-testid="treasury-new-amount" onChange={(e) => setAmount(e.target.value)} /></Field>
                    {!transfer ? (
                        <Field label={t('treasury.new.type')} htmlFor="tr-type">
                            <select id="tr-type" className="input input--select" value={type} data-testid="treasury-new-type" onChange={(e) => setType(e.target.value)}>
                                <option value="">{t('treasury.new.pickType')}</option>
                                {typeOptions.map((x) => <option key={x.Code} value={x.Code}>{i18n.language.startsWith('en') ? x.NameEn : x.NameHr}</option>)}
                            </select>
                        </Field>
                    ) : null}
                </div>
                <Field label={t('treasury.new.description')} htmlFor="tr-desc"><input id="tr-desc" className="input" maxLength={300} value={desc} data-testid="treasury-new-description" onChange={(e) => setDesc(e.target.value)} /></Field>
                {!transfer ? (
                    <div className="formrow">
                        <Field label={t(kind === 'in' ? 'treasury.new.payerIn' : 'treasury.new.partner')} htmlFor="tr-partner"><input id="tr-partner" className="input" maxLength={140} value={partner} data-testid="treasury-new-partner" onChange={(e) => setPartner(e.target.value)} /></Field>
                        <Field label={t('treasury.new.oib')} htmlFor="tr-oib"><input id="tr-oib" className="input" inputMode="numeric" maxLength={11} value={oib} data-testid="treasury-new-oib" onChange={(e) => setOib(e.target.value)} /></Field>
                        <Field label={t('treasury.new.documentNo')} htmlFor="tr-doc"><input id="tr-doc" className="input" maxLength={60} value={doc} data-testid="treasury-new-doc" onChange={(e) => setDoc(e.target.value)} /></Field>
                    </div>
                ) : null}
                <Field label={t('treasury.new.file')} htmlFor="tr-file">
                    <input id="tr-file" ref={fileRef} type="file" accept="application/pdf,image/*" data-testid="treasury-new-file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                </Field>
                {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
                <div className="formrow">
                    <button type="button" className="btn btn--primary" disabled={busy} data-testid="treasury-new-save" onClick={() => { void save(); }}>{busy ? t('treasury.new.saving') : t('treasury.new.save')}</button>
                    <button type="button" className="btn" onClick={() => onDone(null)}>{t('common.cancel')}</button>
                </div>
            </div>
        </Panel>
    );
};
