import React, { useCallback, useEffect, useState } from 'react';
import i18n from 'i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useVolunteersService, type VolunteerReport } from '@library/services/volunteersService';
import { Badge, Field, KV, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useVolunteersFileService } from '@/services/volunteersFileService';
import { formatDay } from './membersUi';
import { VolunteersNav, eur, hoursText, todayZagreb } from './volunteersUi';

const FIRST_YEAR = 2021;

/**
 * GODIŠNJE IZVJEŠĆE O VOLONTERIMA (/club/volunteers/report?Year=; PLAN §4.28 step 9; task 83; the Pravilnik NN 109/2021, made under
 * čl. 33 of Zakon o volonterstvu: due by 31 March for the year before, čl. 3, 4; filed in the ministry's system, čl. 7): THE NUMBERS THE FORM ASKS FOR -- people (long-term among them), by sex,
 * by age group, Croatian and foreign citizens, where abroad, the kinds of service, the hours, the programmes and the coordinators, the
 * confirmations issued, the costs paid back by kind -- each line with **Kopiraj** and all of them with **Kopiraj sve**, **Preuzmi CSV**
 * (audited), the club's data for the form's header, and what is not counted yet: hours entered and not confirmed, Blagajna's volunteer
 * costs with no volunteer named. THE APP DOES NOT SEND THE REPORT: the club types it into the ministry's form itself. From 1 March the
 * daily step reminds the secretary (the obligation `volunteers_report`).
 */
export const VolunteersReportScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useVolunteersService();
    const files = useVolunteersFileService();
    const [params, setParams] = useSearchParams();
    const clubID = club?.ClubID ?? 0;
    const thisYear = Number(todayZagreb().slice(0, 4));
    const year = Math.min(thisYear, Math.max(FIRST_YEAR, Number(params.get('Year')) || thisYear - 1));
    const lang: 'hr' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<VolunteerReport | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.report(clubID, year, lang);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, year, lang]);
    useEffect(() => { void load(); }, [load]);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const copy = (key: string, text: string) => { void navigator.clipboard?.writeText(text).then(() => setCopied(key)); };
    const lines = data?.lines ?? [];
    const all = lines.map((l) => `${l.Label}\t${l.Value}`).join('\n');
    const years: number[] = [];
    for (let y = thisYear; y >= FIRST_YEAR; y -= 1) years.push(y);
    const c = data?.club;
    const pendingMinutes = Number(data?.pending.Minutes ?? 0);
    const unlinked = Number(data?.unlinked.Entries ?? 0);
    const csv = async () => {
        const r = await files.reportCsv(clubID, year, lang);
        if (!r.success) setError(r.error ?? t('common.error'));
    };

    return (
        <div className="page" data-testid="volunteers-report-screen">
            <VolunteersNav />
            <Notice kind="info"><span data-testid="volunteers-report-lead">{t('volunteers.report.lead')}</span></Notice>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            <div className="actionrow">
                <Field label={t('volunteers.report.year')} htmlFor="volunteers-report-year">
                    <select id="volunteers-report-year" className="input input--select" value={String(year)} data-testid="volunteers-report-year"
                        onChange={(e) => setParams({ Year: e.target.value })}>
                        {years.map((y) => <option key={y} value={String(y)}>{String(y)}</option>)}
                    </select>
                </Field>
                <button type="button" className="btn btn--ghost" disabled={!lines.length} data-testid="volunteers-report-copy-all" onClick={() => copy('all', all)}>
                    {copied === 'all' ? t('common.copied') : t('volunteers.report.copyAll')}
                </button>
                <button type="button" className="btn btn--ghost" disabled={!data} data-testid="volunteers-report-csv" onClick={() => { void csv(); }}>{t('volunteers.report.csv')}</button>
            </div>
            {data && c ? (
                <>
                    <Notice kind="warning"><span data-testid="volunteers-report-not-sent">{t('volunteers.report.notSent', { due: formatDay(c.DueOn) })}</span></Notice>
                    {c.ObligationStatus ? (
                        <div className="actionrow">
                            <Badge tone={c.ObligationStatus === 'done' ? 'success' : 'warning'}>{t(`volunteers.report.obligation.${c.ObligationStatus === 'done' || c.ObligationStatus === 'dismissed' ? c.ObligationStatus : 'open'}`)}</Badge>
                            <Link to="/club/board/obligations" data-testid="volunteers-report-obligation">{t('volunteers.report.toObligations')}</Link>
                        </div>
                    ) : null}
                    {pendingMinutes > 0 ? (
                        <Notice kind="warning"><span data-testid="volunteers-report-pending">{t('volunteers.report.pending', {
                            hours: hoursText(pendingMinutes), entries: Number(data.pending.Entries ?? 0), people: Number(data.pending.People ?? 0), disputed: Number(data.pending.Disputed ?? 0),
                        })}</span></Notice>
                    ) : null}
                    {unlinked > 0 ? (
                        <Notice kind="warning"><span data-testid="volunteers-report-unlinked">{t('volunteers.report.unlinked', { n: unlinked, amount: eur(data.unlinked.Cents ?? 0) })}</span></Notice>
                    ) : null}
                    <Panel title={t('volunteers.report.clubTitle')} hint={t('volunteers.report.clubHint')}>
                        <div className="kv" data-testid="volunteers-report-club">
                            <KV label={t('volunteers.report.club.name')}>{c.LegalName || c.ShortName}</KV>
                            <KV label="OIB">{c.Oib || '—'}</KV>
                            <KV label={t('volunteers.report.club.address')}>{[c.Address, [c.PostalCode, c.City].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '—'}</KV>
                            <KV label={t('volunteers.report.club.contact')}>{[c.ContactEmail, c.ContactPhone, c.Website].filter(Boolean).join(' · ') || '—'}</KV>
                            <KV label={t('volunteers.report.club.president')}>{c.PresidentName || '—'}</KV>
                            <KV label={t('volunteers.report.club.secretary')}>{c.SecretaryName || '—'}</KV>
                            <KV label={t('volunteers.report.club.year')}>{String(c.Year)}</KV>
                            <KV label={t('volunteers.report.club.due')}>{formatDay(c.DueOn)}</KV>
                        </div>
                    </Panel>
                    <Panel title={t('volunteers.report.linesTitle', { year })} count={lines.length} hint={t('volunteers.report.linesHint')}>
                        <div className="tablewrap"><table className="table" data-testid="volunteers-report-lines">
                            <thead><tr><th>{t('volunteers.report.line')}</th><th>{t('volunteers.report.value')}</th><th>{t('common.actions')}</th></tr></thead>
                            <tbody>
                                {lines.map((l) => (
                                    <tr key={l.Key} data-testid={`volunteers-report-line-${l.Key}`}>
                                        <td>{l.Label}</td>
                                        <td><strong>{l.Value}</strong></td>
                                        <td><button type="button" className="btn btn--ghost" data-testid={`volunteers-report-copy-${l.Key}`} onClick={() => copy(l.Key, l.Value)}>
                                            {copied === l.Key ? t('common.copied') : t('common.copy')}
                                        </button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table></div>
                    </Panel>
                </>
            ) : null}
        </div>
    );
};
