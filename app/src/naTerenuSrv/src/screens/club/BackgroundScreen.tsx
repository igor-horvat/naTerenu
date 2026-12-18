import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    BACKGROUND_PERSON_KINDS, useBackgroundService, type BackgroundList, type BackgroundOption, type BackgroundPersonKind,
} from '@library/services/backgroundService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { ADDED_KIND_KEY, BAN_KIND_KEY, BackgroundBadge, BackgroundPersonPanel, BanSummary, WHY_KEY, backgroundLine } from './backgroundUi';
import { rolesText } from './coachesUi';
import { UpravaNav } from './medicalUi';
import { formatDay } from './membersUi';

/**
 * UPRAVA › POSEBNA UVJERENJA (/club/board/background; PLAN §4.13, §2.5; task 21), THE PRESIDENT -- the secretary only when the
 * president switched it on (Postavke kluba; until then the API answers "nije pronađeno" and this screen says why). Who needs a
 * posebno uvjerenje (the coaches and team managers of the groups with minors, and whoever the president added: a volunteer,
 * a driver) and where each stands; the child-work bans with their three dated steps; "Dodaj osobu" (the president). A row
 * opens THE PERSON'S PANEL below (the checks, the bans; every write asks for the password). ONLY DATES AND "CLEAR" are kept,
 * never the certificate or an offence. EVERY OPENING IS A LOOK THE API LOGS (Evidencija uvida): this screen reads when somebody
 * asks, never by itself.
 */
export const BackgroundScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club, access } = useClub();
    const svc = useBackgroundService();
    const clubID = club?.ClubID ?? 0;
    const [data, setData] = useState<BackgroundList | null>(null);
    const [error, setError] = useState<{ code: string; text: string } | null>(null);
    const [open, setOpen] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [options, setOptions] = useState<BackgroundOption[] | null>(null);
    const [pick, setPick] = useState(0);
    const [kind, setKind] = useState<BackgroundPersonKind>('volunteer');

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.list(clubID);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError({ code: String(r.errorCode ?? ''), text: r.error ?? t('background.failed') }); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    const findPeople = async () => {
        const r = await svc.options(clubID, search.trim());
        setOptions(r.success && r.data ? r.data.people : []);
        setPick(0);
    };
    const c = data?.counts;
    const isPresident = Number(data?.my.IsPresident ?? 0) === 1;

    return (
        <div className="page" data-testid="background-screen">
            <UpravaNav />
            {error ? (
                <div data-testid="background-error">
                    <Notice kind={error.code === '117891' ? 'info' : 'error'}>{error.code === '117891' ? t('background.notFound') : error.text}</Notice>
                    {error.code === '117891' && access.secretary ? <p className="table__muted" data-testid="background-secretary-hint">{t('background.secretaryHint')}</p> : null}
                </div>
            ) : null}
            {!data && !error ? <Spinner /> : null}
            {c ? (
                <div className="statgrid" data-testid="background-counts">
                    <Stat label={t('background.count.total')} value={<span data-testid="background-count-total">{c.Total}</span>} />
                    <Stat label={t('background.count.missing')} value={<span data-testid="background-count-missing">{c.Missing}</span>} />
                    <Stat label={t('background.count.expired')} value={c.Expired} />
                    <Stat label={t('background.count.due')} value={c.Due} />
                    <Stat label={t('background.count.pending')} value={c.Pending} />
                    <Stat label={t('background.count.banned')} value={c.Banned} hint={c.StepsOpen ? t('background.count.stepsOpen', { n: c.StepsOpen }) : undefined} />
                </div>
            ) : null}
            {data && data.bans.some((b) => Number(b.Active) === 1) ? (
                <Panel title={t('background.bansTitle')} hint={t('background.bansHint')}>
                    {data.bans.filter((b) => Number(b.Active) === 1).map((b) => (
                        <div key={b.BanID} className="table__row--click" style={{ marginBottom: 10 }} onClick={() => setOpen(Number(b.UserID ?? 0) || null)}>
                            <strong>{b.PersonName}</strong> · {t(BAN_KIND_KEY[b.Kind])}<BanSummary b={b} />
                        </div>
                    ))}
                </Panel>
            ) : null}
            {data ? (
                <Panel title={t('background.title')} count={data.people.length} hint={t('background.hint', { n: data.my.Months })}>
                    {data.people.length === 0 ? <EmptyState>{t('background.none')}</EmptyState> : (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="table" data-testid="background-table">
                                <thead><tr><th>{t('background.col.person')}</th><th>{t('background.col.why')}</th><th>{t('background.col.status')}</th>
                                    <th>{t('background.col.issued')}</th><th>{t('background.col.when')}</th><th /></tr></thead>
                                <tbody>{data.people.map((r) => (
                                    <tr key={r.UserID} className="table__row--click" onClick={() => setOpen(r.UserID)} data-testid={`background-row-${String(r.UserID)}`}>
                                        <td>{`${r.Surname} ${r.Name}`}<div className="table__muted">{rolesText(t, r.Roles)}</div></td>
                                        <td>{t(WHY_KEY[r.Why] ?? 'srv:background.why.former')}{r.AddedKind ? ` (${t(ADDED_KIND_KEY[r.AddedKind] ?? 'srv:background.kind.other')})` : ''}
                                            {r.Groups ? <div className="table__muted">{r.Groups}</div> : null}</td>
                                        <td>{r.Why === 'former' ? <Badge tone="neutral">{t('background.why.former')}</Badge>
                                            : <BackgroundBadge status={r.Status} icon={r.Icon} testid={`background-row-${String(r.UserID)}-${r.Status}`} />}
                                            {r.BanID ? <div><Badge tone="danger">{t('background.ban.short')}</Badge></div> : null}</td>
                                        <td>{r.IssuedOn ? formatDay(r.IssuedOn) : '—'}</td>
                                        <td>{backgroundLine(t, r)}</td>
                                        <td onClick={(e) => e.stopPropagation()}>
                                            {isPresident && r.Why === 'added' && r.BgPersonID ? (
                                                <ActionButton look="ghost" label={t('background.takeOff')} testid={`background-takeoff-${String(r.UserID)}`}
                                                    confirm={{ title: t('background.takeOffTitle'), body: t('background.takeOffBody') }}
                                                    run={() => svc.personEnd(Number(r.BgPersonID))} onDone={() => { void load(); }} />
                                            ) : null}
                                        </td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        </div>
                    )}
                </Panel>
            ) : null}
            {data && isPresident ? (
                <Panel title={t('background.addTitle')} hint={t('background.addHint')}>
                    <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }} data-testid="background-add">
                        <input className="input" placeholder={t('background.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} data-testid="background-add-search" />
                        <button type="button" className="btn btn--ghost" onClick={() => { void findPeople(); }} data-testid="background-add-find">{t('background.find')}</button>
                        {options ? (
                            <select className="input input--select" value={pick} onChange={(e) => setPick(Number(e.target.value))} data-testid="background-add-pick">
                                <option value={0}>{options.length ? t('background.pickPerson') : t('background.nobody')}</option>
                                {options.filter((o) => Number(o.OnList) === 0).map((o) => (
                                    <option key={o.UserID} value={o.UserID}>{`${o.Surname} ${o.Name}`}{o.Roles ? ` (${rolesText(t, o.Roles)})` : Number(o.Guardian) === 1 ? ` (${t('background.tie.guardian')})` : Number(o.Helper) === 1 ? ` (${t('background.tie.helper')})` : ` (${t('background.tie.member')})`}</option>
                                ))}
                            </select>
                        ) : null}
                        <select className="input input--select" value={kind} onChange={(e) => setKind(e.target.value as BackgroundPersonKind)} data-testid="background-add-kind">
                            {BACKGROUND_PERSON_KINDS.map((k) => <option key={k} value={k}>{t(ADDED_KIND_KEY[k])}</option>)}
                        </select>
                        <ActionButton look="btn" label={t('background.addButton')} disabled={!pick} disabledReason={t('background.pickPerson')} testid="background-add-save"
                            run={() => svc.personAdd(clubID, pick, kind)} onDone={() => { setOptions(null); setPick(0); setSearch(''); void load(); }} />
                    </div>
                </Panel>
            ) : null}
            {open ? <BackgroundPersonPanel key={open} clubID={clubID} userID={open} onChanged={() => { void load(); }} /> : null}
        </div>
    );
};
