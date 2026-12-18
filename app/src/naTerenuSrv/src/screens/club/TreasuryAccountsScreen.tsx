import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseEurToCents } from '@library/services/feesService';
import { useTreasuryService, type TreasuryAccount, type TreasuryAnswer, type TreasuryCloseAnswer } from '@library/services/treasuryService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useTreasuryFileService } from '@/services/treasuryFileService';
import { money } from './feesUi';
import { formatDay } from './membersUi';
import { TreasuryNav, accountLabel, monthText, todayDay } from './treasuryUi';

/**
 * BLAGAJNA → RAČUNI, ZAKLJUČAVANJE I IZVOZ (/club/treasury/accounts; PLAN §3.1 step 8, §4.14 steps 1, 5, 7; task 22): THE OPENING
 * BALANCE of the cash box and of each bank account (fixed once a month of it is closed); CLOSING A MONTH -- "Provjerite" shows per
 * account the months it would close, what blocks (a suggested expense to type first) and the warnings (the cash box below zero,
 * no statement reaching the month's end, a deposit without its bank line), then "Zaključite" -- and the closed months; THE
 * ACCOUNTANT'S EXPORT of a period: CSV, Excel, or a ZIP with the attachments (audited by the API).
 */
export const TreasuryAccountsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const clubID = club?.ClubID ?? 0;
    const svc = useTreasuryService();
    const files = useTreasuryFileService();
    const [head, setHead] = useState<TreasuryAnswer | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [month, setMonth] = useState('');
    const [closeAcc, setCloseAcc] = useState(0);
    const [check, setCheck] = useState<TreasuryCloseAnswer | null>(null);
    const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const today = todayDay();
    const [from, setFrom] = useState(`${String(Number(today.slice(0, 4)))}-01-01`);
    const [to, setTo] = useState(today);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.get(clubID);
        if (r.success && r.data) { setHead(r.data); setError(null); if (!month && r.data.club) setMonth(r.data.club.LastEndedMonth); } else setError(r.error ?? t('common.error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('treasury.accounts.title'), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); } }], [t]);

    const runCheck = async () => {
        setCheck(null); setMsg(null);
        const r = await svc.close(clubID, month, false, closeAcc);
        if (r.success && r.data) setCheck(r.data); else setMsg({ kind: 'error', text: r.error ?? t('common.error') });
    };
    const canWrite = Boolean(head?.club?.CanWrite);
    const monthOptions = (() => {
        const out: string[] = [];
        const last = head?.club?.LastEndedMonth ?? '';
        if (!last) return out;
        let y = Number(last.slice(0, 4)); let m = Number(last.slice(4));
        for (let i = 0; i < 24; i++) { out.push(`${String(y)}${String(m).padStart(2, '0')}`); m -= 1; if (m === 0) { m = 12; y -= 1; } }
        return out;
    })();

    return (
        <div className="page" data-testid="treasury-accounts-screen">
            <TreasuryNav fiscalNotice={head?.club?.FiscalNotice ?? null} />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
            {!head ? <Spinner /> : (
                <>
                    <Panel title={t('treasury.accounts.openings')} hint={t('treasury.accounts.openingsHint')}>
                        <table className="table" data-testid="treasury-accounts-table">
                            <thead><tr><th>{t('treasury.entry.account')}</th><th>{t('treasury.accounts.opening')}</th><th>{t('treasury.accounts.balance')}</th><th>{t('treasury.accounts.closedUpTo')}</th><th /></tr></thead>
                            <tbody>
                                {head.accounts.map((a) => <OpeningRow key={a.AccountID} a={a} canWrite={canWrite} save={(c, d) => svc.opening(clubID, a.AccountID, c, d)} onDone={() => { void load(); }} />)}
                            </tbody>
                        </table>
                    </Panel>

                    <Panel title={t('treasury.close.title')} hint={t('treasury.close.hint')}>
                        <div className="formrow">
                            <Field label={t('treasury.close.month')} htmlFor="tc-month">
                                <select id="tc-month" className="input input--select" value={month} data-testid="treasury-close-month" onChange={(e) => { setMonth(e.target.value); setCheck(null); }}>
                                    {monthOptions.map((m) => <option key={m} value={m}>{monthText(m)}</option>)}
                                </select>
                            </Field>
                            <Field label={t('treasury.entry.account')} htmlFor="tc-acc">
                                <select id="tc-acc" className="input input--select" value={closeAcc} data-testid="treasury-close-account" onChange={(e) => { setCloseAcc(Number(e.target.value)); setCheck(null); }}>
                                    <option value={0}>{t('treasury.filter.allAccounts')}</option>
                                    {head.accounts.map((a) => <option key={a.AccountID} value={a.AccountID}>{accountLabel(t, a)}</option>)}
                                </select>
                            </Field>
                            <div style={{ alignSelf: 'flex-end' }}><button type="button" className="btn" data-testid="treasury-close-check" disabled={!month} onClick={() => { void runCheck(); }}>{t('treasury.close.check')}</button></div>
                        </div>
                        {check ? (
                            <div className="formstack" data-testid="treasury-close-result">
                                <table className="table">
                                    <thead><tr><th>{t('treasury.entry.account')}</th><th>{t('treasury.close.months')}</th><th>{t('treasury.close.balance')}</th><th>{t('treasury.close.notes')}</th></tr></thead>
                                    <tbody>
                                        {check.accounts.map((a) => (
                                            <tr key={a.AccountID} data-testid={`treasury-close-row-${String(a.AccountID)}`}>
                                                <td>{accountLabel(t, a)}</td>
                                                <td>{a.Already ? <Badge tone="neutral">{t('treasury.close.already')}</Badge> : (a.FromMonth === a.ToMonth ? monthText(a.ToMonth) : `${monthText(a.FromMonth)} – ${monthText(a.ToMonth)}`)}</td>
                                                <td>{money(a.BalanceCents)}</td>
                                                <td>
                                                    {a.Suggested > 0 && !a.Already ? <div><Badge tone="danger">{t('treasury.close.blockSuggested', { n: a.Suggested })}</Badge></div> : null}
                                                    {a.NegativeDays > 0 ? <div><Badge tone="warning">{t('treasury.close.warnNegative', { n: a.NegativeDays })}</Badge></div> : null}
                                                    {a.StatementMissing ? <div><Badge tone="warning">{t('treasury.close.warnStatement')}</Badge></div> : null}
                                                    {a.TransfersOpen > 0 ? <div><Badge tone="warning">{t('treasury.close.warnTransfers', { n: a.TransfersOpen })}</Badge></div> : null}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {check.result.Blocked ? <Notice kind="error">{t('treasury.close.blocked')}</Notice> : canWrite ? (
                                    <ActionButton label={t('treasury.close.apply', { month: monthText(month) })} look="btn" testid="treasury-close-apply"
                                        confirm={{ title: t('treasury.close.apply', { month: monthText(month) }), body: t('treasury.close.applyBody'), okLabel: t('treasury.close.applyOk') }}
                                        run={async () => {
                                            const r = await svc.close(clubID, month, true, closeAcc);
                                            if (r.success && r.data) { setCheck(null); setMsg({ kind: 'success', text: t('treasury.close.done', { n: r.data.result.Closed, month: monthText(month) }) }); void load(); }
                                            return r;
                                        }} />
                                ) : null}
                            </div>
                        ) : null}
                        {head.closings.length === 0 ? <EmptyState>{t('treasury.close.none')}</EmptyState> : (
                            <table className="table" data-testid="treasury-closings" style={{ marginTop: 12 }}>
                                <thead><tr><th>{t('treasury.close.month')}</th><th>{t('treasury.entry.account')}</th><th>{t('treasury.close.balance')}</th><th>{t('treasury.close.by')}</th></tr></thead>
                                <tbody>
                                    {head.closings.map((c) => (
                                        <tr key={`${String(c.AccountID)}-${c.Month}`}>
                                            <td>{monthText(c.Month)}</td><td>{accountLabel(t, head.accounts.find((a) => a.AccountID === c.AccountID))}</td>
                                            <td>{money(c.BalanceCents)}</td><td>{c.ClosedByName} · {formatDay(c.ClosedAt)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </Panel>

                    <Panel title={t('treasury.export.title')} hint={t('treasury.export.hint')}>
                        <div className="formrow">
                            <Field label={t('treasury.filter.from')} htmlFor="tx-from"><input id="tx-from" className="input" type="date" value={from} data-testid="treasury-export-from" onChange={(e) => setFrom(e.target.value)} /></Field>
                            <Field label={t('treasury.filter.to')} htmlFor="tx-to"><input id="tx-to" className="input" type="date" value={to} data-testid="treasury-export-to" onChange={(e) => setTo(e.target.value)} /></Field>
                        </div>
                        <div className="formrow">
                            {(['csv', 'xlsx', 'zip'] as const).map((f) => (
                                <ActionButton key={f} label={t(EXPORT_KEY[f])} look="btn" allowedInReadOnly testid={`treasury-export-${f}`}
                                    run={async () => {
                                        const r = await files.exportFile(clubID, f, from, to);
                                        setMsg(r.success ? { kind: 'success', text: t('treasury.export.done', { name: r.data?.FileName ?? '' }) } : { kind: 'error', text: r.error ?? t('common.error') });
                                        return r;
                                    }} />
                            ))}
                        </div>
                    </Panel>
                </>
            )}
        </div>
    );
};

const EXPORT_KEY: Record<'csv' | 'xlsx' | 'zip', string> = { csv: 'treasury.export.csv', xlsx: 'treasury.export.xlsx', zip: 'treasury.export.zip' };

/** One account's opening balance; editable until a month of it is closed. */
const OpeningRow: React.FC<{ a: TreasuryAccount; canWrite: boolean; save: (cents: number, day: string) => ReturnType<ReturnType<typeof useTreasuryService>['opening']>; onDone: () => void }> = ({ a, canWrite, save, onDone }) => {
    const { t } = useTranslation('srv');
    const [amount, setAmount] = useState((a.OpeningCents / 100).toFixed(2).replace('.', ','));
    const [day, setDay] = useState(a.OpeningDate ?? '');
    const locked = Boolean(a.LastClosedMonth);
    const cents = parseEurToCents(amount.replace(/^-/, ''));
    return (
        <tr data-testid={`treasury-opening-${a.Kind}`}>
            <td>{accountLabel(t, a)}</td>
            <td>{canWrite && !locked ? (
                <div className="formrow">
                    <input className="input" style={{ width: 110 }} value={amount} aria-label={t('treasury.accounts.opening')} data-testid={`treasury-opening-${a.Kind}-amount`} onChange={(e) => setAmount(e.target.value)} />
                    <input className="input" type="date" max={todayDay()} value={day} aria-label={t('treasury.accounts.openingDate')} data-testid={`treasury-opening-${a.Kind}-day`} onChange={(e) => setDay(e.target.value)} />
                </div>
            ) : <>{money(a.OpeningCents)} · {a.OpeningDate ? formatDay(a.OpeningDate) : t('common.dash')}</>}</td>
            <td><strong>{money(a.BalanceCents)}</strong></td>
            <td>{a.LastClosedMonth ? monthText(a.LastClosedMonth) : t('treasury.notClosed')}</td>
            <td>{canWrite && !locked ? (
                <ActionButton label={t('common.save')} look="btn" testid={`treasury-opening-${a.Kind}-save`}
                    disabled={cents === null || !day} disabledReason={t('treasury.accounts.openingNeeds')}
                    run={async () => save((amount.trim().startsWith('-') ? -1 : 1) * (cents ?? 0), day)} onDone={onDone} />
            ) : locked ? <span className="table__muted">🔒 {t('treasury.accounts.openingLocked')}</span> : null}</td>
        </tr>
    );
};
