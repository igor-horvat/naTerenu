import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useConsentsService, type ConsentsOverview } from '@library/services/consentsService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useSignupFileService } from '@/services/signupFileService';
import { fullName } from './membersUi';
import { ConsentCell, DraftMark, purposeText } from './signupUi';

/**
 * Upisi → Privole (/club/signups/consents; PLAN §2.1 the secretary's "consents overview"; task 11), for the president
 * and the secretary: PER GROUP, WHO HAS WHICH CONSENT AND WHAT IS MISSING. One row per current member, one column per
 * purpose the club asks (yes / no / nobody answered yet, the date in the cell's title), the count of what is missing,
 * and whether anybody can sign for the record at all. "Izvoz u Excel" downloads the same (the API audits it). A
 * member's name opens the member's page, where every row -- the revocations too -- is listed.
 * Nothing is changed here: only a guardian (or the member of full age) signs, in the app.
 */
type Only = 'all' | 'missing';
const ONLY: readonly Only[] = ['all', 'missing'];
const ONLY_KEY: Record<Only, string> = { all: 'consents.overview.all', missing: 'consents.overview.onlyMissing' };

export const ConsentsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useConsentsService();
    const files = useSignupFileService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;

    const [groupID, setGroupID] = useState(0);
    const [only, setOnly] = useState<Only>('all');
    const [data, setData] = useState<ConsentsOverview | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [exporting, setExporting] = useState(false);
    const [note, setNote] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.overview(clubID, groupID || undefined);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, groupID]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('consents.overview.title'), [
        { id: 'back', label: t('signup.request.back'), icon: '‹', onClick: () => navigate('/club/signups') },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const doExport = async () => {
        setExporting(true);
        const r = await files.consentsExport(clubID, groupID, `Privole ${club.ShortName}.xlsx`);
        setExporting(false);
        if (r.success) { setError(null); setNote(t('consents.overview.exported', { name: r.data?.FileName ?? '' })); } else setError(r.error ?? t('common.error'));
    };
    const rows = (data?.rows ?? []).filter((r) => only === 'all' || r.Missing > 0);

    return (
        <div className="page" data-testid="consents-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}

            {data ? (
                <div className="statgrid">
                    <Stat label={t('consents.overview.members')} value={<span data-testid="consents-members">{data.summary.Members}</span>} />
                    <Stat label={t('consents.overview.withMissing')} value={<span data-testid="consents-with-missing">{data.summary.WithMissing}</span>} hint={t('consents.overview.withMissingHint')} />
                    <Stat label={t('consents.overview.cannotSign')} value={<span data-testid="consents-cannot-sign">{data.summary.CannotSign}</span>} hint={t('consents.overview.cannotSignHint')} />
                </div>
            ) : null}

            <Panel title={t('consents.overview.title')} count={data ? rows.length : undefined} hint={t('consents.overview.hint')}
                actions={(
                    <>
                        <DraftMark draft={data?.Draft} />
                        <button type="button" className="btn btn--ghost" disabled={exporting || !data} data-testid="consents-export" onClick={() => { void doExport(); }}>
                            {exporting ? t('common.loading') : t('consents.overview.export')}
                        </button>
                    </>
                )}>
                <div className="formstack">
                    <div className="formrow">
                        <Field label={t('consents.overview.group')} htmlFor="consents-group">
                            <select id="consents-group" className="input input--select" value={groupID} data-testid="consents-group" onChange={(e) => setGroupID(Number(e.target.value))}>
                                <option value={0}>{t('consents.overview.allGroups')}</option>
                                {(data?.groups ?? []).map((g) => <option key={g.GroupID} value={g.GroupID}>{g.Name}</option>)}
                            </select>
                        </Field>
                        <div className="chips" role="group" aria-label={t('consents.overview.title')}>
                            {ONLY.map((o) => (
                                <button key={o} type="button" className={`chip${only === o ? ' chip--on' : ''}`} aria-pressed={only === o} data-testid={`consents-only-${o}`}
                                    onClick={() => setOnly(o)}>{t(ONLY_KEY[o])}</button>
                            ))}
                        </div>
                    </div>
                    {loading && !data ? <Spinner /> : null}
                    {data && rows.length === 0 ? <EmptyState>{only === 'missing' ? t('consents.overview.noneMissing') : t('consents.overview.none')}</EmptyState> : null}
                    {data && rows.length > 0 ? (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="table" data-testid="consents-table">
                                <thead>
                                    <tr>
                                        <th>{t('consents.col.member')}</th>
                                        <th>{t('consents.col.groups')}</th>
                                        {data.purposes.map((p) => <th key={p} title={purposeText(t, p)}>{purposeText(t, p, true)}</th>)}
                                        <th>{t('consents.col.missing')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((r) => (
                                        <tr key={r.MemberID} data-testid={`consents-row-${String(r.MemberID)}`}>
                                            <td>
                                                <Link to={`/club/members/${String(r.MemberID)}`}>{fullName({ Name: r.Surname, Surname: r.Name })}</Link>
                                                {r.CanSign !== 1 ? <> <Badge tone="neutral" title={t('consents.overview.cannotSignHint')}>{t('consents.overview.noSigner')}</Badge></> : null}
                                            </td>
                                            <td>{r.Groups || t('common.dash')}</td>
                                            {data.purposes.map((p) => (
                                                <td key={p}><ConsentCell state={r.States.find((s) => s.Purpose === p)} testid={`consents-cell-${String(r.MemberID)}-${p}`} /></td>
                                            ))}
                                            <td data-testid={`consents-missing-${String(r.MemberID)}`}>{r.Missing > 0 ? <Badge tone="warning">{r.Missing}</Badge> : t('common.dash')}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr>
                                        <td colSpan={2}><strong>{t('consents.overview.totals')}</strong></td>
                                        {data.purposes.map((p) => {
                                            const x = data.totals.find((y) => y.Purpose === p);
                                            return <td key={p} className="table__muted">{x ? t('consents.overview.totalCell', { yes: x.Given, no: x.Refused, none: x.None }) : ''}</td>;
                                        })}
                                        <td />
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    ) : null}
                    <p className="panel__hint">{t('consents.overview.legend')}</p>
                </div>
            </Panel>
        </div>
    );
};
