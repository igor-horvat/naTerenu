import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatCents, parseEurToCents, periodLabel, useFeesService, type ChargeRunDetail, type ChargeRunLine } from '@library/services/feesService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Notice, Panel, Spinner, Stat, formatDateTime } from '@/components/ui';
import { isReadOnly } from '@/utils/readOnly';
import { ChargeStatusBadge, FeesNav, lang, money, ruleText } from './feesUi';
import { formatDay, fullName } from './membersUi';

/**
 * One charge run (/club/fees/runs/:runID; PLAN §4.3 step 3; task 12): THE DRAFT AS THE TREASURER OPENS IT -- per member
 * and plan the plan's amount, the discount with the rule behind it, the amount and the due date; who is new, who is
 * exempt, who left since last time. A line is corrected (the amount, the due date) or left out; "Osvježite" works the
 * draft out again and keeps the corrected lines. "IZDAJTE" makes the charges: only then is anything owed, and nothing
 * is sent (the slips come with task 13). An issued run is read-only: each line shows the charge it became.
 */
export const FeeRunScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useFeesService();
    const navigate = useNavigate();
    const runID = Number(useParams().runID ?? 0);

    const [data, setData] = useState<ChargeRunDetail | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [edit, setEdit] = useState<{ LineID: number; Amount: string; DueDate: string } | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!runID) return;
        setLoading(true);
        const r = await svc.runGet(runID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [runID]);
    useEffect(() => { void load(); }, [load]);

    const run = data?.run;
    const isDraft = run?.Status === 'draft';
    useHeaderTools(run ? t('fees.run.title', { period: periodLabel(run.Period) }) : t('fees.runs.title'), [
        { id: 'back', label: t('fees.run.back'), icon: '‹', onClick: () => navigate('/club/fees/runs') },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, run?.Period, t]);

    const off = isReadOnly() || busy;
    const refresh = async () => {
        if (!run) return;
        setBusy(true);
        const r = await svc.runDraft(run.ClubID, run.Period);
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('common.error')); return; }
        if (!r.data || r.data.RunID === 0) { navigate('/club/fees/runs'); return; }
        setNote(t('fees.run.refreshed'));
        void load();
    };
    const setLine = async (lineID: number, body: Parameters<typeof svc.runLineSet>[1]) => {
        setBusy(true);
        const r = await svc.runLineSet(lineID, body);
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('common.error')); return; }
        setError(null); setEdit(null);
        void load();
    };
    const saveEdit = async () => {
        if (!edit) return;
        const cents = parseEurToCents(edit.Amount);
        if (cents === null) { setError(t('fees.run.err.amount')); return; }
        await setLine(edit.LineID, { AmountCents: cents, DueDate: edit.DueDate || undefined });
    };

    const lineState = (l: ChargeRunLine): React.ReactNode => (
        <>
            {l.IsNew === 1 ? <Badge tone="primary">{t('fees.run.new')}</Badge> : null}
            {l.Exempt === 1 ? <> <Badge tone="neutral">{t('fees.run.exempt')}</Badge></> : null}
            {l.Skip === 1 ? <> <Badge tone="warning">{t('fees.run.skipped')}</Badge></> : null}
            {l.Edited === 1 && l.Skip !== 1 ? <> <Badge tone="indigo">{t('fees.run.edited')}</Badge></> : null}
            {l.HasLeft === 1 ? <> <Badge tone="danger">{t('fees.run.left')}</Badge></> : null}
        </>
    );

    return (
        <div className="page" data-testid="fees-run-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            {data && run ? (
                <>
                    {isDraft ? <Notice kind="warning"><span data-testid="fees-run-draft-note">{t('fees.run.draftNote')}</span></Notice>
                        : <Notice kind="success"><span data-testid="fees-run-issued-note">{t('fees.run.issuedNote', { who: run.Auto === 1 ? t('fees.runs.auto') : run.IssuedByName, when: formatDateTime(run.IssuedAt) })}</span></Notice>}
                    {isDraft && run.ClubStatus === 'setup' ? <Notice kind="info">{t('fees.runs.setup')}</Notice> : null}
                    <div className="statgrid">
                        <Stat label={isDraft ? t('fees.run.toIssue') : t('fees.run.issued')} value={<span data-testid="fees-run-to-issue">{isDraft ? data.totals.ToIssue : run.Lines}</span>} />
                        <Stat label={t('fees.run.total')} value={<span data-testid="fees-run-total">{money(isDraft ? data.totals.TotalCents : run.TotalCents)}</span>} />
                        <Stat label={t('fees.run.discounts')} value={money(data.totals.DiscountCents)} />
                        <Stat label={t('fees.run.newCount')} value={<span data-testid="fees-run-new">{data.totals.New}</span>} />
                        <Stat label={t('fees.run.exemptCount')} value={<span data-testid="fees-run-exempt">{data.totals.Exempt}</span>} />
                    </div>

                    <Panel title={t('fees.run.lines')} count={data.lines.length} hint={isDraft ? t('fees.run.linesHint') : undefined}
                        actions={isDraft ? (
                            <>
                                <button type="button" className="btn btn--ghost" disabled={off} data-testid="fees-run-refresh" onClick={() => { void refresh(); }}>{t('fees.run.refresh')}</button>
                                <ActionButton label={t('fees.run.discard')} tone="danger" look="ghost" testid="fees-run-discard"
                                    confirm={{ title: t('fees.run.discardTitle'), body: t('fees.run.discardBody'), okLabel: t('fees.run.discard') }}
                                    run={() => svc.runDiscard(runID)} onDone={() => navigate('/club/fees/runs')} />
                                <ActionButton label={t('fees.run.issue')} look="btn" testid="fees-run-issue" disabled={data.totals.ToIssue === 0} disabledReason={t('fees.run.nothingToIssue')}
                                    confirm={{
                                        title: t('fees.run.issueTitle', { period: periodLabel(run.Period) }),
                                        body: t('fees.run.issueBody', { n: data.totals.ToIssue, total: money(data.totals.TotalCents) }), okLabel: t('fees.run.issue'),
                                    }}
                                    run={async () => {
                                        const r = await svc.runIssue(runID);
                                        // task 13: the slips -- queued for the mail, or why none went (setup / no default account)
                                        if (r.success && r.data) {
                                            setNote(r.data.SlipsHeld === 'setup' ? t('fees.run.issuedSetup')
                                                : r.data.SlipsHeld === 'noAccount' ? t('fees.run.issuedNoAccount')
                                                    : t('fees.run.issuedSlips', { n: r.data.Slips }));
                                        }
                                        return r;
                                    }} onDone={() => { void load(); }} />
                            </>
                        ) : undefined}>
                        {data.lines.length === 0 ? <EmptyState>{t('fees.run.noLines')}</EmptyState> : (
                            <div style={{ overflowX: 'auto' }}>
                                <table className="table" data-testid="fees-run-table">
                                    <thead>
                                        <tr>
                                            <th>{t('fees.col.member')}</th><th>{t('fees.col.plan')}</th><th>{t('fees.col.base')}</th><th>{t('fees.col.discount')}</th>
                                            <th>{t('fees.col.amount')}</th><th>{t('fees.col.due')}</th><th>{t('fees.col.state')}</th>
                                            {isDraft ? <th /> : <th>{t('fees.col.reference')}</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.lines.map((l) => {
                                            const editing = edit?.LineID === l.LineID;
                                            return (
                                                <tr key={l.LineID} data-testid={`fees-line-${String(l.MemberID)}-${String(l.PlanNo)}`} style={l.Skip === 1 || l.Exempt === 1 ? { opacity: 0.6 } : undefined}>
                                                    <td><Link to={`/club/fees/members/${String(l.MemberID)}`}>{fullName({ Name: l.Surname, Surname: l.Name })}</Link> <span className="table__muted">{l.MemberNo}{l.Groups ? ` · ${l.Groups}` : ''}</span></td>
                                                    <td>{l.PlanName}</td>
                                                    <td>{money(l.BaseCents)}</td>
                                                    <td title={(l.Rules ?? []).map((r) => ruleText(t, r)).join('; ')}>
                                                        {l.DiscountCents > 0 ? <>{money(l.DiscountCents)} <span className="table__muted">{(l.Rules ?? []).map((r) => ruleText(t, r)).join('; ')}</span></> : t('common.dash')}
                                                    </td>
                                                    <td data-testid={`fees-line-amount-${String(l.MemberID)}-${String(l.PlanNo)}`}>
                                                        {editing ? <input className="input input--num" inputMode="decimal" value={edit.Amount} data-testid="fees-line-edit-amount" onChange={(e) => setEdit({ ...edit, Amount: e.target.value })} />
                                                            : <strong>{money(l.AmountCents)}</strong>}
                                                    </td>
                                                    <td>
                                                        {editing ? <input type="date" className="input" value={edit.DueDate} data-testid="fees-line-edit-due" onChange={(e) => setEdit({ ...edit, DueDate: e.target.value })} />
                                                            : formatDay(l.DueDate)}
                                                    </td>
                                                    <td>{lineState(l)}{!isDraft && l.ChargeStatus ? <> <ChargeStatusBadge status={l.ChargeStatus} /></> : null}</td>
                                                    {isDraft ? (
                                                        <td style={{ whiteSpace: 'nowrap' }}>
                                                            {editing ? (
                                                                <>
                                                                    <button type="button" className="btn" disabled={off} data-testid="fees-line-edit-save" onClick={() => { void saveEdit(); }}>{t('common.save')}</button>{' '}
                                                                    <button type="button" className="btn btn--ghost" onClick={() => setEdit(null)}>{t('common.cancel')}</button>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <button type="button" className="btn btn--ghost" disabled={off} data-testid={`fees-line-edit-${String(l.MemberID)}-${String(l.PlanNo)}`}
                                                                        onClick={() => setEdit({ LineID: l.LineID, Amount: formatCents(l.AmountCents, lang()), DueDate: String(l.DueDate).slice(0, 10) })}>{t('fees.run.correct')}</button>{' '}
                                                                    <button type="button" className="btn btn--ghost" disabled={off} data-testid={`fees-line-skip-${String(l.MemberID)}-${String(l.PlanNo)}`}
                                                                        onClick={() => { void setLine(l.LineID, { Skip: l.Skip === 1 ? 0 : 1 }); }}>{l.Skip === 1 ? t('fees.run.include') : t('fees.run.skip')}</button>
                                                                    {l.Edited === 1 ? <> <button type="button" className="btn btn--ghost" disabled={off} data-testid={`fees-line-reset-${String(l.MemberID)}-${String(l.PlanNo)}`}
                                                                        onClick={() => { void setLine(l.LineID, { Reset: 1 }); }}>{t('fees.run.reset')}</button></> : null}
                                                                </>
                                                            )}
                                                        </td>
                                                    ) : <td className="mono">{l.Reference ? `HR01 ${l.Reference}` : t('common.dash')}</td>}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Panel>

                    {data.gone.length > 0 ? (
                        <Panel title={t('fees.run.gone')} count={data.gone.length} hint={t('fees.run.goneHint')}>
                            <table className="table" data-testid="fees-run-gone">
                                <tbody>
                                    {data.gone.map((g) => (
                                        <tr key={`${String(g.MemberID)}-${g.PlanName}`}>
                                            <td>{fullName({ Name: g.Surname, Surname: g.Name })} <span className="table__muted">{g.MemberNo}</span></td>
                                            <td>{g.PlanName}</td>
                                            <td>{g.Why === 'left' ? t('fees.run.goneLeft') : t('fees.run.goneMoved')}</td>
                                            <td className="table__muted">{t('fees.run.goneLast', { period: periodLabel(g.LastPeriod) })}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </Panel>
                    ) : null}
                </>
            ) : null}
        </div>
    );
};
