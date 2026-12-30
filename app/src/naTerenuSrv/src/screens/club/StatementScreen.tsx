import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { parseEurToCents, useFeesService, type Charge } from '@library/services/feesService';
import { useFamilyFeesService, type ClubRefundRow } from '@library/services/familyFeesService';
import { useMembersService, type MemberRow } from '@library/services/membersService';
import {
    LINE_STATUSES, NOT_FEE_TYPES, useStatementsService, type LineStatus, type NotFeeType, type StatementDetail, type StatementLine,
} from '@library/services/statementsService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useStatementsFileService } from '@/services/statementsFileService';
import { isReadOnly } from '@/utils/readOnly';
import { chargeTitle, MIN_REASON, money } from './feesUi';
import { formatDay } from './membersUi';
import { LINE_STATUS_KEY, LineStatusBadge, MATCH_KEY, NOT_FEE_KEY, StatementsNav, WHY_KEY, allocationTitle, ibanSpaced } from './statementsUi';

/**
 * ONE STATEMENT (/club/statements/:statementID; PLAN §4.5 step 2; task 14), for the treasurer and the president: the lines
 * by status, each with what the API found (our reference, the member, why it is only a suggestion, what accepting would
 * pay) and what may be done with it:
 *   suggested   ACCEPT (one click: the payment by the default rule worked out now), or pick by hand, not a fee, ignore
 *   unmatched   PICK A MEMBER (and charges, or the default rule), NOT A FEE (its income type for the treasury, task 22),
 *               IGNORE (a reason)
 *   matched     UNDO (a reason: the payment and what it paid are reversed; the line is only suggested from then on)
 *   not a fee / ignored   REOPEN
 *   outgoing    kept for the treasury (task 22); task 77: LINKED TO A PREPARED BANK REFUND by hand when the import could not tell which
 *   family      (task 77) a family slip's reference: the split per child shown BEFORE it is accepted (oldest due first; more = a credit of
 *               the member picked); an exact family amount is paid with no click
 * "Ponovno upari" matches the open lines again; the file as the bank gave it is a download. Every action is audited by
 * the API, which decides each one again.
 */
type Filter = 'all' | LineStatus;

export const StatementScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const navigate = useNavigate();
    const statementID = Number(useParams().statementID ?? 0);
    const svc = useStatementsService();
    const files = useStatementsFileService();
    const [data, setData] = useState<StatementDetail | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [filter, setFilter] = useState<Filter>('all');
    const [open, setOpen] = useState<number | null>(null);
    // task 77: the club's prepared bank refunds, for an outgoing line the import could not link by itself
    const fam = useFamilyFeesService();
    const { club } = useClub();
    const [refunds, setRefunds] = useState<ClubRefundRow[]>([]);

    const load = useCallback(async () => {
        if (!statementID) return;
        setLoading(true);
        const r = await svc.get(statementID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        if (r.success && r.data && club?.ClubID && r.data.lines.some((l) => l.Direction === 'out' && !l.RefundID)) {
            const c = await fam.credits(club.ClubID);
            setRefunds(c.success && c.data ? c.data.refunds.filter((x) => x.Method === 'bank' && x.Status === 'prepared') : []);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [statementID, club?.ClubID]);
    useEffect(() => { void load(); }, [load]);

    const s = data?.statement;
    useHeaderTools(s ? t('statements.one.title', { no: s.StatementNo || s.FileName }) : t('statements.title'), [
        { id: 'back', label: t('statements.one.back'), icon: '‹', onClick: () => navigate('/club/statements') },
        { id: 'file', label: t('statements.one.file'), icon: '⇩', onClick: () => { void files.statementFile(statementID).then((r) => { if (!r.success) setError(r.error ?? t('common.error')); }); } },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, s?.StatementNo, t]);

    const done = (text: string) => { setNote(text); setError(null); setOpen(null); void load(); };
    const lines = data?.lines ?? [];
    const count = (st: LineStatus): number => lines.filter((l) => l.Status === st).length;
    const shown = filter === 'all' ? lines : lines.filter((l) => l.Status === filter);

    return (
        <div className="page" data-testid="statement-screen">
            <StatementsNav />
            {error ? <Notice kind="error"><span data-testid="statement-error">{error}</span></Notice> : null}
            {note ? <Notice kind="success"><span data-testid="statement-note">{note}</span></Notice> : null}
            {loading && !data ? <Spinner /> : null}
            {s ? (
                <>
                    <div className="statgrid">
                        <Stat label={t('statements.one.account')} value={<span className="mono">{ibanSpaced(s.Iban)}</span>} hint={s.BankName} />
                        <Stat label={t('statements.one.period')} value={`${formatDay(s.FromDate)} – ${formatDay(s.ToDate)}`} hint={s.Format === 'camt053' ? 'camt.053' : 'CSV'} />
                        <Stat label={t('statements.one.balances')} value={s.OpeningCents !== null && s.ClosingCents !== null ? `${money(s.OpeningCents)} → ${money(s.ClosingCents)}` : t('statements.balance.none')}
                            hint={s.BalanceOk === null ? undefined : s.BalanceOk === 1 ? t('statements.balance.ok') : t('statements.balance.bad')} />
                        <Stat label={t('statements.one.lines')} value={<span data-testid="statement-lines-count">{s.LinesNew}</span>}
                            hint={t('statements.one.linesHint', { known: s.LinesKnown, skipped: s.LinesSkipped, in: money(s.CreditCents), out: money(s.DebitCents) })} />
                    </div>
                    {s.BalanceOk === 0 ? <Notice kind="error"><span data-testid="statement-balance-bad">{t('statements.balance.bad')}</span></Notice> : null}
                </>
            ) : null}

            <Panel title={t('statements.one.linesTitle')} count={shown.length}
                actions={<ActionButton label={t('statements.one.rematch')} look="ghost" testid="statement-rematch"
                    run={() => svc.rematch(statementID)} onDone={() => done(t('statements.one.rematched'))} />}>
                <nav className="chips" style={{ marginBottom: 8 }}>
                    {(['all', ...LINE_STATUSES] as Filter[]).map((f) => (
                        <button key={f} type="button" className={`chip${filter === f ? ' chip--on' : ''}`} data-testid={`statement-filter-${f}`} onClick={() => setFilter(f)}>
                            {f === 'all' ? t('statements.one.all', { n: lines.length }) : `${t(LINE_STATUS_KEY[f])} (${String(count(f))})`}
                        </button>
                    ))}
                </nav>
                {shown.length === 0 ? <EmptyState>{t('statements.one.none')}</EmptyState> : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="table" data-testid="statement-lines">
                            <thead>
                                <tr>
                                    <th>{t('statements.col.day')}</th><th>{t('statements.col.amount')}</th><th>{t('statements.col.party')}</th>
                                    <th>{t('statements.col.text')}</th><th>{t('statements.col.status')}</th><th />
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((l) => (
                                    <React.Fragment key={l.TransactionID}>
                                        <tr data-testid={`statement-line-${String(l.TransactionID)}`}>
                                            <td>{formatDay(l.BookingDate)}</td>
                                            <td><strong>{l.Direction === 'out' ? '−' : ''}{money(l.AmountCents)}</strong></td>
                                            <td>{l.PartyName || t('common.dash')}{l.PartyIban ? <div className="table__muted mono">{ibanSpaced(l.PartyIban)}</div> : null}</td>
                                            <td style={{ maxWidth: 360, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                                                {l.Model || l.Reference ? <div className="mono">{[l.Model, l.Reference].filter(Boolean).join(' ')}</div> : null}
                                                <div className="table__muted" style={{ whiteSpace: 'normal' }}>{l.Description}</div>
                                                {l.RefFound ? (
                                                    <div className="table__muted" style={{ whiteSpace: 'normal' }} data-testid={`statement-ref-${String(l.TransactionID)}`}>
                                                        {t(l.RefValid ? 'statements.one.refFound' : 'statements.one.refWrong', { ref: `HR01 ${l.RefFound}` })}
                                                        {l.RefSource === 'description' ? ` ${t('statements.one.refInText')}` : ''}
                                                    </div>
                                                ) : null}
                                            </td>
                                            <td style={{ maxWidth: 340, whiteSpace: 'normal' }}><LineSummary line={l} /></td>
                                            <td style={{ whiteSpace: 'nowrap' }}>
                                                <LineActions line={l} openID={open} setOpen={setOpen} onDone={done} onError={setError} refunds={refunds} />
                                            </td>
                                        </tr>
                                        {open === l.TransactionID ? (
                                            <tr><td colSpan={6}><AssignForm line={l} onDone={done} onCancel={() => setOpen(null)} /></td></tr>
                                        ) : null}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <p className="panel__hint">{t('statements.one.hint')}</p>
            </Panel>
        </div>
    );
};

/** The status, how it was matched, the member and what it paid (or would pay). */
const LineSummary: React.FC<{ line: StatementLine }> = ({ line: l }) => {
    const { t } = useTranslation('srv');
    const id = String(l.TransactionID);
    return (
        <div data-testid={`statement-line-status-${id}`}>
            <LineStatusBadge status={l.Status} testid={`statement-status-${id}-${l.Status}`} />
            {l.MatchKind ? <span className="table__muted"> {t(MATCH_KEY[l.MatchKind] ?? 'statements.match.manual')}</span> : null}
            {l.Status === 'matched' && l.PaidName ? (
                <div><Link to={`/club/fees/members/${String(l.PaidMemberID)}`}>{l.PaidName} {l.PaidSurname}</Link> <span className="table__muted">({l.PaidMemberNo})</span></div>
            ) : null}
            {l.Status === 'suggested' && l.SuggestName ? (
                <div><Link to={`/club/fees/members/${String(l.SuggestMemberID)}`}>{l.SuggestName} {l.SuggestSurname}</Link> <span className="table__muted">({l.SuggestMemberNo})</span></div>
            ) : null}
            {l.Why && (l.Status === 'suggested' || l.Status === 'unmatched') ? (
                <div className="table__muted" style={{ whiteSpace: 'normal' }} data-testid={`statement-why-${id}`}>{t(WHY_KEY[l.Why] ?? 'statements.why.several')}</div>
            ) : null}
            {l.allocations.length > 0 ? (
                <ul className="table__muted" style={{ margin: '4px 0 0', paddingLeft: 16 }} data-testid={`statement-split-${id}`}>
                    {l.allocations.map((a) => (
                        <li key={`${a.Source}-${String(a.ChargeID)}`}>{a.MemberName ? `${a.MemberName} ${a.MemberSurname ?? ''}`.trim() + ' · ' : ''}{allocationTitle(t, a)}: {money(a.AmountCents)}</li>
                    ))}
                </ul>
            ) : null}
            {l.RefundID ? <div className="table__muted" data-testid={`statement-refund-${id}`}>{t('statements.one.refundLinked')}</div> : null}
            {l.Status === 'suggested' && Number(l.SuggestCreditCents ?? 0) > 0 ? (
                <div className="table__muted">{t('statements.one.credit', { amount: money(l.SuggestCreditCents) })}</div>
            ) : null}
            {l.Status === 'unmatched' && l.candidates.length > 0 ? (
                <div className="table__muted">{t('statements.one.candidates', { names: l.candidates.map((c) => `${c.Name} ${c.Surname}`).join(', ') })}</div>
            ) : null}
            {l.Status === 'not_fee' && l.NotFeeType ? <div className="table__muted">{t(NOT_FEE_KEY[l.NotFeeType])}{l.Note ? ` · ${l.Note}` : ''}</div> : null}
            {l.Status === 'ignored' ? <div className="table__muted">{l.Note}</div> : null}
            {l.Status === 'outgoing' ? <div className="table__muted">{t('statements.one.outgoingHint')}</div> : null}
            {l.TreasuryEntryID ? <div className="table__muted"><Link to={`/club/treasury/${String(l.TreasuryEntryID)}`} data-testid={`statement-treasury-${String(l.TransactionID)}`}>{t('statements.one.inTreasury')}</Link></div> : null}
            {l.Status === 'unmatched' && l.AutoOff && l.Note ? <div className="table__muted">{t('statements.one.undone', { reason: l.Note })}</div> : null}
            {l.DecidedByName ? <div className="table__muted">{l.DecidedByName}</div> : null}
        </div>
    );
};

const LineActions: React.FC<{
    line: StatementLine; openID: number | null; setOpen: (id: number | null) => void; onDone: (text: string) => void; onError: (e: string) => void; refunds: ClubRefundRow[];
}> = ({ line: l, openID, setOpen, onDone, refunds }) => {
    const { t } = useTranslation('srv');
    const svc = useStatementsService();
    const fam = useFamilyFeesService();
    const family = l.MatchKind === 'family' && l.Status === 'suggested';
    const [creditTo, setCreditTo] = useState(Number(l.SuggestCreditMemberID ?? 0));
    const fits = l.Direction === 'out' && !l.RefundID && l.Status === 'outgoing' ? refunds.filter((r) => r.AmountCents === l.AmountCents) : [];
    const [refundID, setRefundID] = useState(0);
    const [type, setType] = useState<NotFeeType>('donation');
    const [text, setText] = useState('');
    const id = String(l.TransactionID);
    const decidable = l.Direction === 'in' && (l.Status === 'suggested' || l.Status === 'unmatched');
    const reasonBlocked = text.trim().length < MIN_REASON ? t('fees.charge.reasonNeeded') : null;
    return (
        <>
            {l.Status === 'suggested' && !family ? (
                <ActionButton label={t('statements.action.accept')} look="btn" testid={`statement-accept-${id}`}
                    run={() => svc.accept(l.TransactionID)} onDone={() => onDone(t('statements.action.accepted'))} />
            ) : null}
            {family ? (
                <>
                    {(l.familyMembers ?? []).length > 1 && Number(l.SuggestCreditCents ?? 0) > 0 ? (
                        <select className="input input--select" value={creditTo} aria-label={t('statements.family.creditTo')} data-testid={`statement-family-credit-${id}`}
                            onChange={(e) => setCreditTo(Number(e.target.value))}>
                            {(l.familyMembers ?? []).map((m) => <option key={m.MemberID} value={m.MemberID}>{t('statements.family.creditTo')}: {m.Name} {m.Surname}</option>)}
                        </select>
                    ) : null}
                    {' '}<ActionButton label={t('statements.family.accept')} look="btn" testid={`statement-accept-family-${id}`}
                        confirm={{ title: t('statements.family.acceptTitle', { amount: money(l.AmountCents) }), body: t('statements.family.acceptBody'), okLabel: t('statements.family.accept') }}
                        run={() => fam.acceptFamily(l.TransactionID, creditTo || undefined)} onDone={() => onDone(t('statements.action.accepted'))} />
                </>
            ) : null}
            {fits.length > 0 ? (
                <>
                    <select className="input input--select" value={refundID} aria-label={t('statements.refund.pick')} data-testid={`statement-refund-pick-${id}`}
                        onChange={(e) => setRefundID(Number(e.target.value))}>
                        <option value={0}>{t('statements.refund.pick')}</option>
                        {fits.map((r) => <option key={r.RefundID} value={r.RefundID}>{r.Name} {r.Surname} · {r.PayeeName} · {money(r.AmountCents)}</option>)}
                    </select>
                    {' '}<ActionButton label={t('statements.refund.link')} look="ghost" testid={`statement-refund-link-${id}`} disabled={!refundID}
                        disabledReason={!refundID ? t('statements.refund.pick') : undefined}
                        run={() => fam.refundLink(refundID, l.TransactionID)} onDone={() => onDone(t('statements.refund.linked'))} />
                </>
            ) : null}
            {decidable ? (
                <> <button type="button" className="btn btn--ghost" data-testid={`statement-assign-${id}`} disabled={isReadOnly()}
                    onClick={() => setOpen(openID === l.TransactionID ? null : l.TransactionID)}>{t('statements.action.assign')}</button></>
            ) : null}
            {decidable ? (
                <> <ActionButton label={t('statements.action.notFee')} look="ghost" testid={`statement-notfee-${id}`}
                    confirm={{
                        title: t('statements.action.notFeeTitle', { amount: money(l.AmountCents) }), okLabel: t('statements.action.notFee'),
                        body: (
                            <div style={{ display: 'grid', gap: 8 }}>
                                <span>{t('statements.action.notFeeBody')}</span>
                                <Field label={t('statements.action.type')} htmlFor={`nf-type-${id}`}>
                                    <select id={`nf-type-${id}`} className="input input--select" value={type} data-testid={`statement-notfee-type-${id}`} onChange={(e) => setType(e.target.value as NotFeeType)}>
                                        {NOT_FEE_TYPES.map((x) => <option key={x} value={x}>{t(NOT_FEE_KEY[x])}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('statements.action.note')} htmlFor={`nf-note-${id}`}>
                                    <input id={`nf-note-${id}`} className="input" maxLength={300} value={text} data-testid={`statement-notfee-note-${id}`} onChange={(e) => setText(e.target.value)} />
                                </Field>
                            </div>
                        ),
                    }}
                    run={() => svc.notFee(l.TransactionID, type, text.trim())} onDone={() => { setText(''); onDone(t('statements.action.notFeeDone')); }} /></>
            ) : null}
            {decidable ? (
                <> <ActionButton label={t('statements.action.ignore')} look="ghost" tone="danger" testid={`statement-ignore-${id}`}
                    confirm={{
                        title: t('statements.action.ignoreTitle', { amount: money(l.AmountCents) }), okLabel: t('statements.action.ignore'),
                        body: (
                            <Field label={t('fees.charge.reason')} htmlFor={`ig-${id}`}>
                                <input id={`ig-${id}`} className="input" maxLength={300} value={text} data-testid={`statement-ignore-reason-${id}`} onChange={(e) => setText(e.target.value)} />
                            </Field>
                        ),
                    }}
                    confirmBlocked={reasonBlocked}
                    run={() => svc.ignore(l.TransactionID, text.trim())} onDone={() => { setText(''); onDone(t('statements.action.ignored')); }} /></>
            ) : null}
            {l.Status === 'not_fee' || l.Status === 'ignored' ? (
                <ActionButton label={t('statements.action.reopen')} look="ghost" testid={`statement-reopen-${id}`}
                    run={() => svc.reopen(l.TransactionID)} onDone={() => onDone(t('statements.action.reopened'))} />
            ) : null}
            {l.Status === 'matched' && l.PaymentID ? (
                <ActionButton label={t('statements.action.undo')} look="ghost" tone="danger" testid={`statement-undo-${id}`}
                    confirm={{
                        title: t('statements.action.undoTitle', { amount: money(l.AmountCents) }), okLabel: t('statements.action.undo'),
                        body: (
                            <div style={{ display: 'grid', gap: 8 }}>
                                <span>{t('statements.action.undoBody')}</span>
                                <Field label={t('fees.charge.reason')} htmlFor={`un-${id}`}>
                                    <input id={`un-${id}`} className="input" maxLength={300} value={text} data-testid={`statement-undo-reason-${id}`} onChange={(e) => setText(e.target.value)} />
                                </Field>
                            </div>
                        ),
                    }}
                    confirmBlocked={reasonBlocked}
                    run={() => svc.undo(Number(l.PaymentID), text.trim())} onDone={() => { setText(''); onDone(t('statements.action.undone')); }} />
            ) : null}
        </>
    );
};

/** Pick a member (a search over the club's members) and, optionally, charges and amounts; none = the default rule. */
const AssignForm: React.FC<{ line: StatementLine; onDone: (text: string) => void; onCancel: () => void }> = ({ line: l, onDone, onCancel }) => {
    const { t } = useTranslation('srv');
    const members = useMembersService();
    const fees = useFeesService();
    const svc = useStatementsService();
    const [search, setSearch] = useState(l.SuggestName ? `${l.SuggestName} ${l.SuggestSurname ?? ''}`.trim() : (l.candidates[0] ? `${l.candidates[0].Name} ${l.candidates[0].Surname}` : ''));
    const [found, setFound] = useState<MemberRow[]>([]);
    const [member, setMember] = useState<number>(l.SuggestMemberID ?? 0);
    const [charges, setCharges] = useState<Charge[]>([]);
    const [amounts, setAmounts] = useState<Record<number, string>>({});
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const { club } = useClub();
    const clubID = club?.ClubID ?? 0;

    useEffect(() => {
        const q = search.trim();
        if (q.length < 2) { setFound([]); return undefined; }
        const h = window.setTimeout(() => {
            void members.list(clubID, { Search: q }).then((r) => { if (r.success && r.data) setFound(r.data.members.slice(0, 20)); });
        }, 300);
        return () => window.clearTimeout(h);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, clubID]);
    useEffect(() => {
        if (!member) { setCharges([]); return; }
        void fees.memberFees(member).then((r) => {
            if (r.success && r.data) setCharges((r.data.charges ?? []).filter((c) => (c.Status === 'open' || c.Status === 'partly') && c.Kind !== 'opening_credit'));
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [member]);

    const submit = async () => {
        if (!member) { setError(t('statements.assign.pickMember')); return; }
        const allocations: Array<{ ChargeID: number; AmountCents: number }> = [];
        for (const c of charges) {
            const raw = (amounts[c.ChargeID] ?? '').trim();
            if (!raw) continue;
            const cents = parseEurToCents(raw);
            if (cents === null || cents <= 0) { setError(t('fees.run.err.amount')); return; }
            allocations.push({ ChargeID: c.ChargeID, AmountCents: cents });
        }
        setBusy(true);
        const r = await svc.assign(l.TransactionID, member, allocations);
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('common.error')); return; }
        onDone(t('statements.assign.done'));
    };

    return (
        <div className="formstack" data-testid={`statement-assign-form-${String(l.TransactionID)}`}>
            {error ? <Notice kind="error">{error}</Notice> : null}
            <div className="formrow">
                <Field label={t('statements.assign.search')} htmlFor={`as-q-${String(l.TransactionID)}`}>
                    <input id={`as-q-${String(l.TransactionID)}`} className="input" value={search} data-testid="statement-assign-search" onChange={(e) => setSearch(e.target.value)} />
                </Field>
                <Field label={t('statements.assign.member')} htmlFor={`as-m-${String(l.TransactionID)}`}>
                    <select id={`as-m-${String(l.TransactionID)}`} className="input input--select" value={member} data-testid="statement-assign-member" onChange={(e) => setMember(Number(e.target.value))}>
                        <option value={0}>{t('statements.assign.pickMember')}</option>
                        {l.SuggestMemberID && !found.some((m) => m.MemberID === l.SuggestMemberID) ? (
                            <option value={l.SuggestMemberID}>{l.SuggestName} {l.SuggestSurname} ({l.SuggestMemberNo})</option>
                        ) : null}
                        {l.candidates.filter((c) => !found.some((m) => m.MemberID === c.MemberID)).map((c) => (
                            <option key={`c-${String(c.MemberID)}`} value={c.MemberID}>{c.Name} {c.Surname} ({c.MemberNo})</option>
                        ))}
                        {found.map((m) => <option key={m.MemberID} value={m.MemberID}>{m.Name} {m.Surname} ({m.MemberNo}){m.Groups ? ` · ${m.Groups}` : ''}</option>)}
                    </select>
                </Field>
            </div>
            {member ? (
                charges.length === 0 ? <p className="panel__hint">{t('statements.assign.noCharges', { amount: money(l.AmountCents) })}</p> : (
                    <table className="table">
                        <thead><tr><th>{t('fees.col.what')}</th><th>{t('statements.assign.open')}</th><th>{t('statements.assign.pay')}</th></tr></thead>
                        <tbody>
                            {charges.map((c) => (
                                <tr key={c.ChargeID}>
                                    <td>{chargeTitle(t, c)} <span className="table__muted">{formatDay(c.DueDate)}</span></td>
                                    <td>{money(Number(c.AmountCents) - Number(c.PaidCents))}</td>
                                    <td><input className="input input--num" inputMode="decimal" placeholder="0,00" value={amounts[c.ChargeID] ?? ''} data-testid={`statement-assign-amount-${String(c.ChargeID)}`}
                                        onChange={(e) => setAmounts({ ...amounts, [c.ChargeID]: e.target.value })} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )
            ) : null}
            <p className="panel__hint">{t('statements.assign.hint', { amount: money(l.AmountCents) })}</p>
            <div className="formrow">
                <button type="button" className="btn" disabled={busy || isReadOnly()} data-testid="statement-assign-send" onClick={() => { void submit(); }}>{t('statements.assign.send')}</button>
                <button type="button" className="btn btn--ghost" onClick={onCancel}>{t('common.cancel')}</button>
                {l.Status === 'suggested' ? <Badge tone="warning">{t('statements.assign.overrides')}</Badge> : null}
            </div>
        </div>
    );
};
