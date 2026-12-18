import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { periodFromMonthInput, periodLabel, periodToMonthInput, useFeesService, type ChargeRunsAnswer } from '@library/services/feesService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { FeesNav, money } from './feesUi';

/**
 * Članarine → Obračun (/club/fees/runs; PLAN §4.3 step 3; task 12), for the treasurer and the president: THE CHARGE
 * RUNS. On the club's day the daily job drafts the next period; here the treasurer drafts a period by hand too, opens
 * a draft and issues it. ONLY AN ISSUED RUN IS OWED. A period with nothing new to charge keeps no draft, so asking
 * twice adds nothing. In a club in setup everything here works and nothing is sent.
 */
export const FeeRunsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useFeesService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;

    const [data, setData] = useState<ChargeRunsAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [month, setMonth] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.runs(clubID);
        setLoading(false);
        if (r.success && r.data) {
            setData(r.data); setError(null);
            setMonth((m) => m || periodToMonthInput(r.data?.next.JobPeriod ?? ''));
        } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('fees.runs.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const draft = async () => {
        const period = periodFromMonthInput(month);
        if (!period) return;
        setBusy(true); setNote(null);
        const r = await svc.runDraft(clubID, period);
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('common.error')); return; }
        setError(null);
        if (!r.data || r.data.RunID === 0) { setNote(t('fees.runs.nothing', { period: periodLabel(period) })); void load(); return; }
        navigate(`/club/fees/runs/${String(r.data.RunID)}`);
    };

    return (
        <div className="page" data-testid="fees-runs-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="info"><span data-testid="fees-runs-note">{note}</span></Notice> : null}
            {data?.club.Status === 'setup' ? <Notice kind="info">{t('fees.runs.setup')}</Notice> : null}

            <Panel title={t('fees.runs.draftTitle')} hint={data ? `${t('fees.runs.jobInfo', { day: data.club.ChargeRunDay, period: periodLabel(data.next.JobPeriod) })} ${data.club.AutoIssueCharges === 1 ? t('fees.plans.autoOn') : t('fees.plans.autoOff')}` : undefined}>
                <div className="formrow">
                    <Field label={t('fees.runs.period')} htmlFor="run-period">
                        <input id="run-period" type="month" className="input" value={month} data-testid="fees-run-period" onChange={(e) => setMonth(e.target.value)} />
                    </Field>
                    <button type="button" className="btn" disabled={busy || !month || isReadOnly() || (data?.club.Plans ?? 0) === 0} data-testid="fees-run-draft" onClick={() => { void draft(); }}>
                        {busy ? t('common.loading') : t('fees.runs.draft')}
                    </button>
                </div>
                {data && data.club.Plans === 0 ? <p className="panel__hint">{t('fees.runs.noPlans')} <Link to="/club/fees">{t('fees.nav.plans')}</Link></p> : null}
            </Panel>

            <Panel title={t('fees.runs.title')} count={data?.runs.length} hint={t('fees.runs.hint')}>
                {loading && !data ? <Spinner /> : null}
                {data && data.runs.length === 0 ? <EmptyState>{t('fees.runs.none')}</EmptyState> : null}
                {data && data.runs.length > 0 ? (
                    <table className="table" data-testid="fees-runs-table">
                        <thead>
                            <tr><th>{t('fees.runs.col.period')}</th><th>{t('fees.runs.col.status')}</th><th>{t('fees.runs.col.lines')}</th><th>{t('fees.runs.col.total')}</th><th>{t('fees.runs.col.by')}</th><th /></tr>
                        </thead>
                        <tbody>
                            {data.runs.map((r) => (
                                <tr key={r.RunID} data-testid={`fees-run-row-${String(r.RunID)}`}>
                                    <td><strong>{periodLabel(r.Period)}</strong></td>
                                    <td>{r.Status === 'draft' ? <Badge tone="warning">{t('fees.runs.status.draft')}</Badge> : <Badge tone="success">{t('fees.runs.status.issued')}</Badge>}</td>
                                    <td>{r.Lines}</td>
                                    <td>{money(r.TotalCents)}</td>
                                    <td>
                                        {r.Status === 'issued'
                                            ? t('fees.runs.issuedBy', { who: r.Auto === 1 ? t('fees.runs.auto') : r.IssuedByName, when: formatDateTime(r.IssuedAt) })
                                            : t('fees.runs.draftedBy', { who: r.ByJob === 1 ? t('fees.runs.job') : r.DraftedByName, when: formatDateTime(r.RefreshedAt ?? r.DraftedAt) })}
                                    </td>
                                    <td><Link className="btn btn--ghost" to={`/club/fees/runs/${String(r.RunID)}`} data-testid={`fees-run-open-${String(r.RunID)}`}>{t('fees.runs.open')}</Link></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : null}
            </Panel>
        </div>
    );
};
