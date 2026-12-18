import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useGlasService, type DecisionsList } from '@library/services/glasService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useGlasFileService } from '@/services/glasFileService';
import { formatDay } from './membersUi';
import { BODY_KEY, GlasNav, VIS_KEY, replacedWords, replacesWords } from './glasUi';

/**
 * Ankete i odluke › Knjiga odluka (/club/polls/decisions; PLAN §4.15 "The register of decisions"; task 24): the club's register in its
 * order -- the number of the year ("7/2026"), the day, the body, the session, the title, what it corrects / repeals and what
 * replaced it ("zamijenjena odlukom 9/2026"), who sees it, the scans. A year and a search; THE REGISTER AS PDF / EXCEL (an (Uprava)
 * feature, audited). "Nova odluka" for the president and the secretary. NOTHING HERE IS EDITED: a correction is a new decision.
 */
export const DecisionsScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { club } = useClub();
    const svc = useGlasService();
    const files = useGlasFileService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;
    const [year, setYear] = useState(0);
    const [q, setQ] = useState('');
    const [d, setD] = useState<DecisionsList | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.decisions(clubID, year, q);
        setLoading(false);
        if (r.success && r.data) { setD(r.data); setError(null); } else { setD(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, year, q]);
    useEffect(() => { void load(); }, [load]);

    const canEnter = d?.access.CanEnter === 1 && club?.Status !== 'closed' && club?.Status !== 'paused';
    useHeaderTools(t('glas.dec.title'), [
        { id: 'new', label: t('glas.dec.new'), icon: '✚', onClick: () => navigate('/club/polls/decisions/new'), disabled: !canEnter },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, canEnter, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const lang: 'hr' | 'en' = i18n.language.startsWith('en') ? 'en' : 'hr';
    const rows = d?.decisions ?? [];
    return (
        <div className="page" data-testid="decisions-screen">
            <GlasNav />
            <Notice kind="info">{t('glas.dec.neverEdited')}</Notice>
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('glas.dec.title')} count={d ? rows.length : undefined} hint={t('glas.dec.hint')}
                actions={canEnter ? <Link className="btn" to="/club/polls/decisions/new" data-testid="decisions-new">{t('glas.dec.new')}</Link> : null}>
                <div className="formstack">
                    <div className="chips" role="group" aria-label={t('glas.dec.year')}>
                        <button type="button" className={`chip${year === 0 ? ' chip--on' : ''}`} aria-pressed={year === 0} data-testid="decisions-year-0" onClick={() => setYear(0)}>{t('glas.dec.allYears')}</button>
                        {(d?.years ?? []).map((y) => (
                            <button key={y.Year} type="button" className={`chip${year === y.Year ? ' chip--on' : ''}`} aria-pressed={year === y.Year}
                                data-testid={`decisions-year-${String(y.Year)}`} onClick={() => setYear(y.Year)}>{`${String(y.Year)} (${String(y.Count)})`}</button>
                        ))}
                    </div>
                    <input className="input" type="search" value={q} placeholder={t('glas.dec.search')} data-testid="decisions-search" onChange={(e) => setQ(e.target.value)} />
                    <div className="actionrow">
                        <ActionButton look="btn" label={t('glas.dec.exportPdf')} testid="decisions-export-pdf" run={() => files.register(clubID, 'pdf', year, lang)} />
                        <ActionButton look="btn" label={t('glas.dec.exportXlsx')} testid="decisions-export-xlsx" run={() => files.register(clubID, 'xlsx', year, lang)} />
                    </div>
                    {loading && !d ? <Spinner /> : null}
                    {d && rows.length === 0 ? <EmptyState>{t('glas.dec.none')}</EmptyState> : null}
                    {rows.length > 0 ? (
                        <table className="table" data-testid="decisions-table">
                            <thead>
                                <tr>
                                    <th>{t('glas.dec.col.no')}</th><th>{t('glas.dec.col.day')}</th><th>{t('glas.dec.col.body')}</th><th>{t('glas.dec.col.title')}</th>
                                    <th>{t('glas.dec.col.note')}</th><th>{t('glas.dec.col.vis')}</th><th>{t('glas.dec.col.files')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((x) => (
                                    <tr key={x.DecisionID} data-testid={`decisions-row-${x.Label.replace('/', '-')}`}>
                                        <td><Link to={`/club/polls/decisions/${String(x.DecisionID)}`} data-testid={`decisions-open-${String(x.DecisionID)}`}><strong>{x.Label}</strong></Link></td>
                                        <td>{formatDay(x.SessionDate)}</td>
                                        <td>{t(BODY_KEY[x.Body])}{x.Session ? <div className="table__muted">{x.Session}</div> : null}</td>
                                        <td>{x.Title}{x.PollQuestion ? <div className="table__muted">{t('glas.dec.advised', { q: x.PollQuestion })}</div> : null}</td>
                                        <td>
                                            {x.ReplacedByLabel ? <Badge tone="warning">{replacedWords(t, x.ReplacedByKind, x.ReplacedByLabel)}</Badge> : null}
                                            {x.ReplacesLabel ? <div className="table__muted">{replacesWords(t, x.ReplaceKind, x.ReplacesLabel)}</div> : null}
                                        </td>
                                        <td>{t(VIS_KEY[x.Visibility])}</td>
                                        <td>{x.Files > 0 ? `📎 ${String(x.Files)}` : ''}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : null}
                </div>
            </Panel>
        </div>
    );
};
