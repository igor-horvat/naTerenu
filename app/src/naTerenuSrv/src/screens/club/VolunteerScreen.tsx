import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { VOLUNTEER_COST_KINDS, VOLUNTEER_LIMITS, useVolunteersService, type VolunteerCostKind, type VolunteerDetail } from '@library/services/volunteersService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useVolunteersFileService } from '@/services/volunteersFileService';
import { isReadOnly } from '@/utils/readOnly';
import { formatDay } from './membersUi';
import {
    HOURS_STATUS_TONE, SIGNUP_STATUS_TONE, VolunteersNav, centsOf, codeText, eur, hoursText, nameOf, reasonsText, todayZagreb, word,
} from './volunteersUi';

const WEEK_WARN_MINUTES = 38 * 60;

interface PersonDraft { Name: string; Surname: string; BirthDate: string; Sex: '' | 'm' | 'f'; ForeignCitizen: boolean; PaperConsentOn: string }
interface CostDraft { Kind: VolunteerCostKind; Amount: string; Day: string; DocumentNo: string; ActionID: number; Description: string }
const noCost = (): CostDraft => ({ Kind: 'travel', Amount: '', Day: todayZagreb(), DocumentNo: '', ActionID: 0, Description: '' });

/**
 * ONE VOLUNTEER (/club/volunteers/people/:volunteerID; PLAN §4.28 steps 3-8; task 83): THE DATA the report and the law need (name,
 * birth date -- a member's from the member record --, sex, citizenship; for a minor the legal representative's written consent: given
 * in the app, or signed on paper and its day noted here, čl. 12(1)); the sign-ups with what the law asks of each; THE HOURS with every
 * week over 38 hours warned; THE COSTS PAID BACK (travel, lodging, food, training, other: **Isplati trošak** writes Blagajna's isplatnica,
 * a bank payment already in Blagajna as a "Naknada troškova volontera" expense is **Poveži**-ed) -- never a reward (čl. 3(1), 15); THE
 * CONFIRMATIONS of volunteering (čl. 34): a request answered with **Izdaj potvrdu**, one issued unasked, each as PDF.
 */
export const VolunteerScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useVolunteersService();
    const files = useVolunteersFileService();
    const { volunteerID: raw } = useParams();
    const volunteerID = Number(raw ?? 0);
    const readOnly = isReadOnly();

    const [data, setData] = useState<VolunteerDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [p, setP] = useState<PersonDraft | null>(null);
    const [cost, setCost] = useState<CostDraft>(noCost);
    const [linkKind, setLinkKind] = useState<VolunteerCostKind>('travel');
    const [confFrom, setConfFrom] = useState('');
    const [confTo, setConfTo] = useState('');
    const [training, setTraining] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!volunteerID) return;
        const r = await svc.volunteerGet(volunteerID);
        if (r.success && r.data) {
            setData(r.data); setError(null);
            const v = r.data.volunteer;
            if (v) setP({ Name: v.Name, Surname: v.Surname, BirthDate: v.BirthDate ?? '', Sex: (v.Sex ?? '') as '' | 'm' | 'f', ForeignCitizen: Number(v.ForeignCitizen) === 1, PaperConsentOn: v.PaperConsentOn ?? '' });
        } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [volunteerID]);
    useEffect(() => { void load(); }, [load]);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (!data && !error) return <div className="page"><Spinner /></div>;
    const v = data?.volunteer ?? null;
    const board = !readOnly && Number(data?.my.Board ?? 0) === 1;
    const money = !readOnly && Number(data?.my.Money ?? 0) === 1;
    const fromRecord = Number(v?.BirthFromRecord ?? 0) === 1;
    const minor = v?.Age !== null && v?.Age !== undefined && Number(v.Age) < 18;
    const heavyWeeks = (data?.weeks ?? []).filter((w) => Number(w.Minutes) > WEEK_WARN_MINUTES);
    const actionsOf = (data?.signups ?? []).filter((s) => s.Status === 'accepted' || Number(s.MinutesConfirmed) > 0);

    const savePerson = async () => {
        if (!p || !v) return;
        setBusy(true);
        const r = await svc.volunteerSave(v.VolunteerID, {
            ...(v.Kind === 'outside' ? { Name: p.Name.trim(), Surname: p.Surname.trim() } : {}),
            ...(!fromRecord && p.BirthDate ? { BirthDate: p.BirthDate } : {}),
            Sex: p.Sex, ForeignCitizen: p.ForeignCitizen ? 1 : 0,
            ...(minor && p.PaperConsentOn ? { PaperConsentOn: p.PaperConsentOn } : {}),
            ...(minor && !p.PaperConsentOn && v.PaperConsentOn ? { ClearPaper: 1 as const } : {}),
        });
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('common.error')); return; }
        setNote(t('common.saved')); setError(null);
        void load();
    };
    const costCents = centsOf(cost.Amount);
    const costWhy = !costCents ? t('volunteers.costs.amountWhy') : !cost.DocumentNo.trim() ? t('volunteers.costs.docWhy') : !cost.Day ? t('volunteers.costs.dayWhy') : null;
    const download = async (run: () => Promise<{ success: boolean; error?: string | null }>) => {
        const r = await run();
        if (!r.success) setError(r.error ?? t('common.error'));
    };

    return (
        <div className="page" data-testid="volunteer-screen">
            <VolunteersNav />
            <div className="actionrow"><Link to="/club/volunteers" data-testid="volunteer-back">← {t('volunteers.nav.list')}</Link></div>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {v && p ? (
                <>
                    <Panel title={nameOf(v)} actions={<Badge tone="neutral">{word('kind', v.Kind)}</Badge>} hint={t('volunteers.person.hint')}>
                        <div className="kv" data-testid="volunteer-facts">
                            {v.MemberNo ? <KV label={t('volunteers.person.memberNo')}>{String(v.MemberNo)}</KV> : null}
                            <KV label={t('volunteers.col.age')}>{v.Age === null || v.Age === undefined ? '—' : String(v.Age)}</KV>
                            <KV label={t('volunteers.person.account')}>{Number(v.HasAccount) === 1 ? t('common.yes') : t('volunteers.noAccount')}</KV>
                            {minor ? (
                                <KV label={t('volunteers.person.consent')}>{Number(v.AppConsent) === 1
                                    ? <Badge tone="success">{t('volunteers.person.consentApp')}</Badge>
                                    : v.PaperConsentOn ? <Badge tone="success">{t('volunteers.person.consentPaper', { day: formatDay(v.PaperConsentOn), name: v.PaperConsentByName ?? '' })}</Badge>
                                        : <Badge tone="warning">{t('volunteers.person.consentNone')}</Badge>}</KV>
                            ) : null}
                            <KV label={t('volunteers.person.added')}>{`${v.AddedByName || '—'} · ${formatDay(v.AddedAt)}`}</KV>
                        </div>
                        {board ? (
                            <div className="formstack" data-testid="volunteer-person-form">
                                <div className="formgrid">
                                    {v.Kind === 'outside' ? (
                                        <>
                                            <Field label={t('volunteers.f.name')} htmlFor="vp-name">
                                                <input id="vp-name" className="input" maxLength={50} value={p.Name} data-testid="volunteer-person-name" onChange={(e) => setP({ ...p, Name: e.target.value })} />
                                            </Field>
                                            <Field label={t('volunteers.f.surname')} htmlFor="vp-surname">
                                                <input id="vp-surname" className="input" maxLength={50} value={p.Surname} data-testid="volunteer-person-surname" onChange={(e) => setP({ ...p, Surname: e.target.value })} />
                                            </Field>
                                        </>
                                    ) : null}
                                    <Field label={t('volunteers.f.birthDate')} htmlFor="vp-birth">
                                        <input id="vp-birth" className="input" type="date" max={todayZagreb()} value={p.BirthDate} disabled={fromRecord} title={fromRecord ? t('volunteers.person.birthFromRecord') : undefined}
                                            data-testid="volunteer-person-birth" onChange={(e) => setP({ ...p, BirthDate: e.target.value })} />
                                    </Field>
                                    <Field label={t('volunteers.f.sex')} htmlFor="vp-sex">
                                        <select id="vp-sex" className="input input--select" value={p.Sex} data-testid="volunteer-person-sex" onChange={(e) => setP({ ...p, Sex: e.target.value as '' | 'm' | 'f' })}>
                                            <option value="">{t('volunteers.sex.unknown')}</option>
                                            <option value="f">{t('volunteers.sex.f')}</option>
                                            <option value="m">{t('volunteers.sex.m')}</option>
                                        </select>
                                    </Field>
                                    {minor ? (
                                        <Field label={t('volunteers.person.paperDay')} htmlFor="vp-paper">
                                            <input id="vp-paper" className="input" type="date" max={todayZagreb()} value={p.PaperConsentOn} data-testid="volunteer-person-paper"
                                                onChange={(e) => setP({ ...p, PaperConsentOn: e.target.value })} />
                                        </Field>
                                    ) : null}
                                    <label className="checkline">
                                        <input type="checkbox" checked={p.ForeignCitizen} data-testid="volunteer-person-foreign" onChange={(e) => setP({ ...p, ForeignCitizen: e.target.checked })} /> {t('volunteers.f.foreign')}
                                    </label>
                                </div>
                                {fromRecord ? <div className="panel__hint">{t('volunteers.person.birthFromRecord')}</div> : null}
                                {minor ? <div className="panel__hint">{t('volunteers.person.paperHint')}</div> : null}
                                <div className="actionrow">
                                    <button type="button" className="btn" disabled={busy} data-testid="volunteer-person-save" onClick={() => { void savePerson(); }}>{t('common.save')}</button>
                                </div>
                            </div>
                        ) : null}
                    </Panel>

                    <Panel title={t('volunteers.person.signups')} count={data?.signups.length ?? 0}>
                        {(data?.signups ?? []).length === 0 ? <EmptyState>{t('volunteers.noSignups')}</EmptyState> : (
                            <div className="tablewrap"><table className="table" data-testid="volunteer-person-signups">
                                <thead><tr><th>{t('volunteers.col.action')}</th><th>{t('volunteers.col.status')}</th><th>{t('volunteers.col.contract')}</th><th>{t('volunteers.col.hours')}</th></tr></thead>
                                <tbody>
                                    {(data?.signups ?? []).map((s) => (
                                        <tr key={s.SignupID} data-testid={`volunteer-person-signup-${String(s.SignupID)}`}>
                                            <td><Link to={`/club/volunteers/actions/${String(s.ActionID)}`}>{s.Title}</Link>
                                                <div className="table__muted">{`${formatDay(s.StartsOn)} – ${formatDay(s.EndsOn)}`}</div>
                                                {s.AgeCode !== null && s.AgeCode !== undefined && Number(s.AgeCode) !== 0 ? <div className="table__muted">{codeText(s.AgeCode)}</div> : null}
                                                {Number(s.WithChildren) === 1 && s.ChildWorkOk !== null && s.ChildWorkOk !== undefined && Number(s.ChildWorkOk) !== 1
                                                    ? <div><Badge tone="warning">{t('volunteers.childWorkMissing')}</Badge></div> : null}</td>
                                            <td><Badge tone={SIGNUP_STATUS_TONE[s.Status] ?? 'neutral'}>{word('signupStatus', s.Status)}</Badge></td>
                                            <td>{(s.Reasons ?? []).length ? <div className="table__muted">{t('volunteers.contract.needed', { why: reasonsText(s.Reasons) })}</div> : t('volunteers.contract.notNeeded')}
                                                {s.ContractSigned ? <div><Badge tone="success">{t('volunteers.contract.signedOn', { day: formatDay(s.ContractSigned) })}</Badge></div>
                                                    : (s.Reasons ?? []).length && s.Status === 'accepted' ? <div><Badge tone="warning">{t('volunteers.contract.missing')}</Badge></div> : null}</td>
                                            <td>{hoursText(s.MinutesConfirmed)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table></div>
                        )}
                    </Panel>

                    <Panel title={t('volunteers.hours.title')} count={data?.hours.length ?? 0}>
                        {heavyWeeks.length ? (
                            <Notice kind="warning">
                                <span data-testid="volunteer-weeks-warn">{t('volunteers.hours.weeksOver', {
                                    weeks: heavyWeeks.map((w) => `${formatDay(w.Monday)} (${hoursText(w.Minutes)})`).join(', '),
                                })}</span>
                            </Notice>
                        ) : null}
                        {(data?.hours ?? []).length === 0 ? <EmptyState>{t('volunteers.hours.none')}</EmptyState> : (
                            <div className="tablewrap"><table className="table" data-testid="volunteer-person-hours">
                                <thead><tr><th>{t('volunteers.col.action')}</th><th>{t('common.date')}</th><th>{t('volunteers.col.time')}</th><th>{t('volunteers.col.hours')}</th><th>{t('volunteers.col.status')}</th></tr></thead>
                                <tbody>
                                    {(data?.hours ?? []).map((h) => (
                                        <tr key={h.HoursID} data-testid={`volunteer-person-hours-${String(h.HoursID)}`}>
                                            <td>{h.Title ?? '—'}</td>
                                            <td>{formatDay(h.Day)}</td>
                                            <td>{`${h.From}–${h.To}`}</td>
                                            <td>{hoursText(h.Minutes)}</td>
                                            <td><Badge tone={HOURS_STATUS_TONE[h.Status] ?? 'neutral'}>{word('hoursStatus', h.Status)}</Badge>
                                                {h.Status === 'disputed' && h.DisputeReason ? <div className="table__muted">{t('volunteers.hours.disputed', { why: h.DisputeReason })}</div> : null}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table></div>
                        )}
                    </Panel>

                    <Panel title={t('volunteers.costs.title')} count={data?.costs.length ?? 0}>
                        <Notice kind="info"><span data-testid="volunteer-costs-not-reward">{t('volunteers.costs.notReward')}</span></Notice>
                        {(data?.costs ?? []).length === 0 ? <EmptyState>{t('volunteers.costs.none')}</EmptyState> : (
                            <div className="tablewrap"><table className="table" data-testid="volunteer-costs">
                                <thead><tr><th>{t('volunteers.costs.kind')}</th><th>{t('common.date')}</th><th>{t('volunteers.costs.amount')}</th><th>{t('volunteers.costs.doc')}</th><th>{t('volunteers.costs.cashDoc')}</th></tr></thead>
                                <tbody>
                                    {(data?.costs ?? []).map((c) => (
                                        <tr key={c.CostID} data-testid={`volunteer-cost-${String(c.CostID)}`}>
                                            <td>{word('costKind', c.Kind)}<div className="table__muted">{c.AddedByName ?? ''}</div></td>
                                            <td>{formatDay(c.Day)}</td>
                                            <td>{eur(c.AmountCents)}{Number(c.Stornoed) === 1 ? <div><Badge tone="neutral">{t('volunteers.costs.storno')}</Badge></div> : null}</td>
                                            <td>{c.DocumentNo || '—'}</td>
                                            <td>{c.CashDocKind && c.CashDocNo ? `${c.CashDocKind === 'isplatnica' ? 'I' : 'U'}-${String(c.CashDocNo)}/${String(c.CashDocYear ?? '')}` : t('volunteers.costs.bank')}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table></div>
                        )}
                        {money ? (
                            <div className="formstack" data-testid="volunteer-cost-form">
                                <h3>{t('volunteers.costs.payTitle')}</h3>
                                <div className="formgrid">
                                    <Field label={t('volunteers.costs.kind')} htmlFor="vc-kind">
                                        <select id="vc-kind" className="input" value={cost.Kind} data-testid="volunteer-cost-kind" onChange={(e) => setCost({ ...cost, Kind: e.target.value as VolunteerCostKind })}>
                                            {VOLUNTEER_COST_KINDS.map((k) => <option key={k} value={k}>{t(`volunteers.costKind.${k}`)}</option>)}
                                        </select>
                                    </Field>
                                    <Field label={t('volunteers.costs.amountEur')} htmlFor="vc-amount">
                                        <input id="vc-amount" className="input" inputMode="decimal" value={cost.Amount} placeholder="0,00" data-testid="volunteer-cost-amount" onChange={(e) => setCost({ ...cost, Amount: e.target.value })} />
                                    </Field>
                                    <Field label={t('common.date')} htmlFor="vc-day">
                                        <input id="vc-day" className="input" type="date" max={todayZagreb()} value={cost.Day} data-testid="volunteer-cost-day" onChange={(e) => setCost({ ...cost, Day: e.target.value })} />
                                    </Field>
                                    <Field label={t('volunteers.costs.doc')} htmlFor="vc-doc">
                                        <input id="vc-doc" className="input" maxLength={60} value={cost.DocumentNo} placeholder={t('volunteers.costs.docPh')} data-testid="volunteer-cost-doc" onChange={(e) => setCost({ ...cost, DocumentNo: e.target.value })} />
                                    </Field>
                                    <Field label={t('volunteers.col.action')} htmlFor="vc-action">
                                        <select id="vc-action" className="input" value={String(cost.ActionID)} data-testid="volunteer-cost-action" onChange={(e) => setCost({ ...cost, ActionID: Number(e.target.value) })}>
                                            <option value="0">{t('volunteers.costs.noAction')}</option>
                                            {actionsOf.map((s) => <option key={s.SignupID} value={String(s.ActionID)}>{s.Title}</option>)}
                                        </select>
                                    </Field>
                                    <Field label={t('volunteers.costs.description')} htmlFor="vc-desc">
                                        <input id="vc-desc" className="input" maxLength={VOLUNTEER_LIMITS.reasonMax} value={cost.Description} data-testid="volunteer-cost-desc" onChange={(e) => setCost({ ...cost, Description: e.target.value })} />
                                    </Field>
                                </div>
                                <div className="actionrow">
                                    <ActionButton look="btn" label={t('volunteers.costs.pay')} testid="volunteer-cost-pay" disabled={!!costWhy} disabledReason={costWhy ?? undefined}
                                        confirm={{ title: t('volunteers.costs.payAsk', { amount: eur(costCents ?? 0), name: nameOf(v) }), body: t('volunteers.costs.payBody') }}
                                        run={() => svc.costAdd(v.VolunteerID, {
                                            Kind: cost.Kind, AmountCents: costCents ?? 0, Day: cost.Day, DocumentNo: cost.DocumentNo.trim(),
                                            ...(cost.ActionID ? { ActionID: cost.ActionID } : {}), ...(cost.Description.trim() ? { Description: cost.Description.trim() } : {}),
                                        })}
                                        onDone={() => { setCost(noCost()); setNote(t('volunteers.costs.paid')); void load(); }} />
                                    {costWhy ? <span className="panel__hint">{costWhy}</span> : null}
                                </div>
                                {(data?.unlinked ?? []).length ? (
                                    <>
                                        <h3>{t('volunteers.costs.linkTitle')}</h3>
                                        <div className="panel__hint">{t('volunteers.costs.linkHint')}</div>
                                        <Field label={t('volunteers.costs.kind')} htmlFor="vc-link-kind">
                                            <select id="vc-link-kind" className="input input--select" value={linkKind} data-testid="volunteer-cost-link-kind" onChange={(e) => setLinkKind(e.target.value as VolunteerCostKind)}>
                                                {VOLUNTEER_COST_KINDS.map((k) => <option key={k} value={k}>{t(`volunteers.costKind.${k}`)}</option>)}
                                            </select>
                                        </Field>
                                        <div className="tablewrap"><table className="table" data-testid="volunteer-unlinked">
                                            <thead><tr><th>{t('common.date')}</th><th>{t('volunteers.costs.amount')}</th><th>{t('volunteers.costs.description')}</th><th>{t('common.actions')}</th></tr></thead>
                                            <tbody>
                                                {(data?.unlinked ?? []).map((u) => (
                                                    <tr key={u.EntryID} data-testid={`volunteer-unlinked-${String(u.EntryID)}`}>
                                                        <td>{formatDay(u.Day)}</td>
                                                        <td>{eur(u.AmountCents)}</td>
                                                        <td>{u.Description || '—'}{u.DocumentNo ? <div className="table__muted">{u.DocumentNo}</div> : null}</td>
                                                        <td><ActionButton look="ghost" label={t('volunteers.costs.link')} testid={`volunteer-cost-link-${String(u.EntryID)}`}
                                                            run={() => svc.costLink(v.VolunteerID, u.EntryID, linkKind, cost.ActionID || undefined)} onDone={() => { void load(); }} /></td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table></div>
                                    </>
                                ) : null}
                            </div>
                        ) : null}
                    </Panel>

                    <Panel title={t('volunteers.conf.title')} count={data?.confirmations.length ?? 0} hint={t('volunteers.conf.hint')}>
                        {(data?.confirmations ?? []).length === 0 ? <EmptyState>{t('volunteers.conf.none')}</EmptyState> : (
                            <div className="tablewrap"><table className="table" data-testid="volunteer-confirmations">
                                <thead><tr><th>{t('volunteers.col.period')}</th><th>{t('volunteers.col.hours')}</th><th>{t('volunteers.col.status')}</th><th>{t('common.actions')}</th></tr></thead>
                                <tbody>
                                    {(data?.confirmations ?? []).map((c) => (
                                        <tr key={c.ConfirmationID} data-testid={`volunteer-confirmation-${String(c.ConfirmationID)}`}>
                                            <td>{c.FromDay && c.ToDay ? `${formatDay(c.FromDay)} – ${formatDay(c.ToDay)}` : t('volunteers.allSoFar')}</td>
                                            <td>{c.Status === 'issued' ? hoursText(c.Minutes) : '—'}</td>
                                            <td><Badge tone={c.Status === 'issued' ? 'success' : 'warning'}>{word('confStatus', c.Status)}</Badge>
                                                <div className="table__muted">{c.Status === 'issued'
                                                    ? `${c.IssuedByName ?? ''} · ${formatDay(c.IssuedAt)}` : `${c.AskedByName ?? ''} · ${formatDay(c.AskedAt)}`}</div></td>
                                            <td>
                                                {c.Status === 'issued' ? (
                                                    <button type="button" className="btn btn--ghost" data-testid={`volunteer-confirmation-pdf-${String(c.ConfirmationID)}`}
                                                        onClick={() => { void download(() => files.confirmationPdf(c.ConfirmationID)); }}>{t('volunteers.conf.pdf')}</button>
                                                ) : board ? (
                                                    <ActionButton look="btn" label={t('volunteers.conf.issue')} testid={`volunteer-confirmation-issue-${String(c.ConfirmationID)}`}
                                                        run={() => svc.confirmationIssue(c.ConfirmationID, training.trim())} onDone={() => { setNote(t('volunteers.conf.issued')); void load(); }} />
                                                ) : null}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table></div>
                        )}
                        {board ? (
                            <div className="formstack" data-testid="volunteer-confirmation-form">
                                <div className="formgrid">
                                    <Field label={t('common.from')} htmlFor="vconf-from">
                                        <input id="vconf-from" className="input" type="date" max={todayZagreb()} value={confFrom} data-testid="volunteer-confirmation-from" onChange={(e) => setConfFrom(e.target.value)} />
                                    </Field>
                                    <Field label={t('common.to')} htmlFor="vconf-to">
                                        <input id="vconf-to" className="input" type="date" max={todayZagreb()} value={confTo} data-testid="volunteer-confirmation-to" onChange={(e) => setConfTo(e.target.value)} />
                                    </Field>
                                    <Field label={t('volunteers.conf.training')} htmlFor="vconf-training">
                                        <input id="vconf-training" className="input" maxLength={VOLUNTEER_LIMITS.reasonMax} value={training} placeholder={t('volunteers.conf.trainingPh')}
                                            data-testid="volunteer-confirmation-training" onChange={(e) => setTraining(e.target.value)} />
                                    </Field>
                                </div>
                                <div className="panel__hint">{t('volunteers.conf.periodHint')}</div>
                                <div className="actionrow">
                                    <ActionButton look="btn" label={t('volunteers.conf.create')} testid="volunteer-confirmation-create"
                                        disabled={!!confFrom !== !!confTo} disabledReason={codeText(118331)}
                                        run={() => svc.confirmationCreate(v.VolunteerID, confFrom || undefined, confTo || undefined, training.trim())}
                                        onDone={() => { setConfFrom(''); setConfTo(''); setNote(t('volunteers.conf.issued')); void load(); }} />
                                </div>
                            </div>
                        ) : null}
                    </Panel>
                </>
            ) : null}
        </div>
    );
};
