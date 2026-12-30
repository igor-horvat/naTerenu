import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    VOLUNTEER_LIMITS, useVolunteersService, type VolunteerActionDetail, type VolunteerBoardHours, type VolunteerBoardRow, type VolunteerBoardSignup,
} from '@library/services/volunteersService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useVolunteersFileService } from '@/services/volunteersFileService';
import { isReadOnly } from '@/utils/readOnly';
import { formatDay } from './membersUi';
import {
    ACTION_STATUS_TONE, AgeRuleNote, ContractRuleNote, HOURS_STATUS_TONE, SIGNUP_STATUS_TONE, VolunteersNav, actionDays, codeText, eur, hoursText,
    nameOf, reasonsText, todayZagreb, word,
} from './volunteersUi';

interface HoursDraft { HoursID: number; SignupID: number; Day: string; FromTime: string; ToTime: string }
const noHours = (): HoursDraft => ({ HoursID: 0, SignupID: 0, Day: todayZagreb(), FromTime: '', ToTime: '' });

/**
 * ONE VOLUNTEERING ACTION (/club/volunteers/actions/:actionID; PLAN §4.28 steps 2-5; task 83): its facts, **Uredi**, **Zatvori** /
 * **Otkaži** (a reason; everybody signed up is told) / **Ponovno otvori**; THE SIGN-UPS with **Prihvati** / **Odbij** / **Ukloni** --
 * the age rule's answer (čl. 12, 13) and, on an action with children, the criminal-record check's (čl. 10: "uredno" or not, nothing
 * more) beside each; the API refuses an acceptance the law does not allow (118307, 118310-118315) --; **Dodaj volontera** (one of the
 * club's volunteers put on, accepted); per sign-up THE CONTRACT when the law wants it in writing (čl. 26(3)): **Preuzmi ugovor (PDF)**,
 * **Učitaj potpisani ugovor** (the scan and the day it was signed; kept with the sign-up), **Otvori potpisani**; THE HOURS -- entered
 * by the leader in the app or here, confirmed by the volunteer (or by a parent for a child) in the app, or **Potvrđeno na papiru** --;
 * the costs paid back (Blagajna's isplatnice, never a reward).
 */
export const VolunteerActionScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useVolunteersService();
    const files = useVolunteersFileService();
    const { actionID: raw } = useParams();
    const actionID = Number(raw ?? 0);
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;

    const [data, setData] = useState<VolunteerActionDetail | null>(null);
    const [people, setPeople] = useState<VolunteerBoardRow[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [cancelReason, setCancelReason] = useState('');
    const [decideNote, setDecideNote] = useState('');
    const [putOn, setPutOn] = useState(0);
    const [hours, setHours] = useState<HoursDraft>(noHours);
    const [hoursError, setHoursError] = useState<string | null>(null);
    const [weekWarn, setWeekWarn] = useState<string | null>(null);
    const [contractFor, setContractFor] = useState(0);
    const [contractFile, setContractFile] = useState<File | null>(null);
    const [signedOn, setSignedOn] = useState(todayZagreb());
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!actionID) return;
        const r = await svc.actionGet(actionID);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [actionID]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => {
        if (!clubID) return;
        void svc.overview(clubID).then((r) => { if (r.success && r.data) setPeople(r.data.volunteers); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (!data && !error) return <div className="page"><Spinner /></div>;
    const a = data?.action ?? null;
    const board = !readOnly && Number(data?.my.Board ?? 0) === 1;
    const writable = board && a?.Status === 'open';
    const signups = data?.signups ?? [];
    const accepted = signups.filter((s) => s.Status === 'accepted');
    const nameBySignup = new Map<number, string>(signups.map((s) => [s.SignupID, nameOf(s)]));
    const onAction = new Set(signups.filter((s) => ['signed', 'accepted'].includes(s.Status)).map((s) => s.VolunteerID));
    const offered = people.filter((p) => !onAction.has(p.VolunteerID));

    const saveHours = async () => {
        if (!hours.SignupID || !hours.Day || !hours.FromTime || !hours.ToTime) { setHoursError(t('volunteers.hours.fillAll')); return; }
        setBusy(true); setHoursError(null); setWeekWarn(null);
        const input = { Day: hours.Day, FromTime: hours.FromTime, ToTime: hours.ToTime };
        const r = hours.HoursID ? await svc.hoursUpdate(hours.HoursID, input) : await svc.hoursAdd(hours.SignupID, input);
        setBusy(false);
        if (!r.success || !r.data) { setHoursError(r.error ?? t('common.error')); return; }
        const week = Number(r.data.week?.Minutes ?? 0);
        if (week > 38 * 60) setWeekWarn(t('volunteers.hours.weekWarn', { hours: hoursText(week) }));
        setHours((h) => ({ ...noHours(), SignupID: h.SignupID }));
        setNote(t('volunteers.hours.saved'));
        void load();
    };
    const uploadContract = async (signupID: number) => {
        if (!contractFile) return;
        if (contractFile.size > VOLUNTEER_LIMITS.contractBytes) { setError(codeText(118336)); return; }
        setBusy(true);
        const r = await files.contractUpload(signupID, contractFile, signedOn);
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('common.error')); return; }
        setContractFor(0); setContractFile(null); setNote(t('volunteers.contract.uploaded'));
        void load();
    };
    const download = async (run: () => Promise<{ success: boolean; error?: string | null }>) => {
        const r = await run();
        if (!r.success) setError(r.error ?? t('common.error'));
    };
    const editHours = (h: VolunteerBoardHours) => { setHours({ HoursID: h.HoursID, SignupID: h.SignupID, Day: h.Day, FromTime: h.From, ToTime: h.To }); setHoursError(null); };

    const lawLine = (s: VolunteerBoardSignup): React.ReactNode => {
        const age = s.AgeCode !== null && s.AgeCode !== undefined && Number(s.AgeCode) !== 0;
        const kids = Number(a?.WithChildren ?? 0) === 1 && s.ChildWorkOk !== null && s.ChildWorkOk !== undefined;
        return (
            <>
                {s.Age !== null && s.Age !== undefined ? <div className="table__muted">{t('volunteers.ageOnStart', { n: Number(s.Age) })}</div> : null}
                {age ? <div><Badge tone="danger">{t('volunteers.ageNo')}</Badge> <span className="table__muted">{codeText(s.AgeCode)}</span></div> : null}
                {kids ? (Number(s.ChildWorkOk) === 1
                    ? <div><Badge tone="success">{t('volunteers.childWorkOk')}</Badge></div>
                    : <div><Badge tone="warning">{t('volunteers.childWorkMissing')}</Badge> <span className="table__muted">{codeText(Number(s.HasAccount) === 1 ? 118307 : 118308)}</span></div>) : null}
            </>
        );
    };
    const contractCell = (s: VolunteerBoardSignup): React.ReactNode => {
        const needed = (s.Reasons ?? []).length > 0;
        return (
            <>
                {needed ? <div className="table__muted">{t('volunteers.contract.needed', { why: reasonsText(s.Reasons) })}</div> : <div className="table__muted">{t('volunteers.contract.notNeeded')}</div>}
                {s.ContractSigned ? <Badge tone="success">{t('volunteers.contract.signedOn', { day: formatDay(s.ContractSigned) })}</Badge>
                    : needed && s.Status === 'accepted' ? <Badge tone="warning">{t('volunteers.contract.missing')}</Badge> : null}
                <div className="actionrow actionrow--tight">
                    <button type="button" className="btn btn--ghost" data-testid={`volunteer-contract-pdf-${String(s.SignupID)}`}
                        onClick={() => { void download(() => files.contractPdf(s.SignupID)); }}>{t('volunteers.contract.pdf')}</button>
                    {s.ContractSigned ? (
                        <button type="button" className="btn btn--ghost" data-testid={`volunteer-contract-open-${String(s.SignupID)}`}
                            onClick={() => { void files.openContract(s.SignupID).then((ok) => { if (!ok) setError(t('volunteers.contract.openFailed')); }); }}>{t('volunteers.contract.open')}</button>
                    ) : null}
                    {board && ['signed', 'accepted'].includes(s.Status) ? (
                        <button type="button" className="btn btn--ghost" data-testid={`volunteer-contract-upload-${String(s.SignupID)}`}
                            onClick={() => { setContractFor(contractFor === s.SignupID ? 0 : s.SignupID); setContractFile(null); }}>{t('volunteers.contract.upload')}</button>
                    ) : null}
                </div>
                {contractFor === s.SignupID ? (
                    <div className="formstack" data-testid={`volunteer-contract-form-${String(s.SignupID)}`}>
                        <input type="file" accept="application/pdf,image/*" data-testid={`volunteer-contract-file-${String(s.SignupID)}`}
                            onChange={(e) => setContractFile(e.target.files?.[0] ?? null)} />
                        <Field label={t('volunteers.contract.signedDay')} htmlFor={`vc-day-${String(s.SignupID)}`}>
                            <input id={`vc-day-${String(s.SignupID)}`} className="input" type="date" max={todayZagreb()} value={signedOn} data-testid={`volunteer-contract-day-${String(s.SignupID)}`}
                                onChange={(e) => setSignedOn(e.target.value)} />
                        </Field>
                        <div className="actionrow actionrow--tight">
                            <button type="button" className="btn" disabled={busy || !contractFile || !signedOn} data-testid={`volunteer-contract-save-${String(s.SignupID)}`}
                                onClick={() => { void uploadContract(s.SignupID); }}>{t('volunteers.contract.save')}</button>
                        </div>
                    </div>
                ) : null}
            </>
        );
    };

    return (
        <div className="page" data-testid="volunteer-action-screen">
            <VolunteersNav />
            <div className="actionrow"><Link to="/club/volunteers" data-testid="volunteer-action-back">← {t('volunteers.nav.list')}</Link></div>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {a ? (
                <>
                    <Panel title={a.Title} actions={<Badge tone={ACTION_STATUS_TONE[a.Status] ?? 'neutral'}>{word('actionStatus', a.Status)}</Badge>}>
                        <div className="kv" data-testid="volunteer-action-facts">
                            <KV label={t('volunteers.col.when')}>{actionDays(a)}</KV>
                            <KV label={t('volunteers.f.place')}>{a.Place || '—'}</KV>
                            <KV label={t('volunteers.f.what')}>{a.What || '—'}</KV>
                            <KV label={t('volunteers.f.expected')}>{a.Expected || '—'}</KV>
                            <KV label={t('volunteers.col.people')}>{Number(a.Needed) > 0 ? t('volunteers.ofNeeded', { n: accepted.length, needed: Number(a.Needed) }) : String(accepted.length)}</KV>
                            <KV label={t('volunteers.f.leader')}>{a.LeaderName || '—'}</KV>
                            <KV label={t('volunteers.f.service')}>{word('service', a.Service)}</KV>
                            <KV label={t('volunteers.f.law')}>{[
                                Number(a.LongTerm) === 1 ? t('volunteers.f.longTerm') : '', Number(a.WithChildren) === 1 ? t('volunteers.f.withChildren') : '',
                                Number(a.Abroad) === 1 ? `${t('volunteers.f.abroad')} (${word('region', a.AbroadRegion)}${Number(a.MinorsAccompanied) === 1 ? `, ${t('volunteers.f.accompanied')}` : ''})` : '',
                                Number(a.HigherRisk) === 1 ? t('volunteers.f.higherRisk') : '', Number(a.Educational) === 1 ? `${t('volunteers.f.educational')}: ${a.EduBasis}` : '',
                            ].filter(Boolean).join(' · ') || t('volunteers.f.lawNone')}</KV>
                            {a.Status === 'cancelled' && a.CancelReason ? <KV label={t('volunteers.cancelReason')}>{a.CancelReason}</KV> : null}
                            <KV label={t('common.created')}>{`${a.CreatedByName || '—'} · ${formatDay(a.CreatedAt)}`}</KV>
                        </div>
                        {board ? (
                            <div className="actionrow">
                                {a.Status !== 'cancelled' ? <Link className="btn btn--ghost" to={`/club/volunteers/actions/${String(a.ActionID)}/edit`} data-testid="volunteer-action-edit">{t('common.edit')}</Link> : null}
                                {a.Status === 'open' ? (
                                    <ActionButton look="ghost" label={t('volunteers.status.close')} testid="volunteer-action-close"
                                        confirm={{ title: t('volunteers.status.closeAsk'), body: t('volunteers.status.closeBody') }}
                                        run={() => svc.actionStatus(a.ActionID, 'closed')} onDone={() => { void load(); }} />
                                ) : null}
                                {a.Status === 'closed' ? (
                                    <ActionButton look="ghost" label={t('volunteers.status.reopen')} testid="volunteer-action-reopen"
                                        run={() => svc.actionStatus(a.ActionID, 'open')} onDone={() => { void load(); }} />
                                ) : null}
                                {a.Status !== 'cancelled' ? (
                                    <ActionButton look="ghost" tone="danger" label={t('volunteers.status.cancel')} testid="volunteer-action-cancel"
                                        confirm={{
                                            title: t('volunteers.status.cancelAsk'),
                                            body: (
                                                <Field label={t('volunteers.cancelReason')} htmlFor="va-cancel-reason">
                                                    <textarea id="va-cancel-reason" className="input" rows={2} maxLength={VOLUNTEER_LIMITS.reasonMax} value={cancelReason}
                                                        data-testid="volunteer-action-cancel-reason" onChange={(e) => setCancelReason(e.target.value)} />
                                                </Field>
                                            ),
                                        }}
                                        confirmBlocked={cancelReason.trim().length < VOLUNTEER_LIMITS.reasonMin ? t('volunteers.reasonWhy', { min: VOLUNTEER_LIMITS.reasonMin }) : null}
                                        run={() => svc.actionStatus(a.ActionID, 'cancelled', cancelReason.trim())} onDone={() => { setCancelReason(''); void load(); }} />
                                ) : null}
                            </div>
                        ) : null}
                        <ContractRuleNote />
                        <AgeRuleNote />
                        {Number(a.LongTerm) === 1 ? <div className="panel__hint" data-testid="volunteer-action-long-term">{t('volunteers.longTermConfirmation')}</div> : null}
                    </Panel>

                    <Panel title={t('volunteers.signups')} count={signups.length} hint={t('volunteers.signupsHint')}>
                        {signups.length === 0 ? <EmptyState>{t('volunteers.noSignups')}</EmptyState> : (
                            <div className="tablewrap"><table className="table" data-testid="volunteer-signups">
                                <thead><tr>
                                    <th>{t('volunteers.col.volunteer')}</th><th>{t('volunteers.col.status')}</th><th>{t('volunteers.col.law')}</th>
                                    <th>{t('volunteers.col.contract')}</th><th>{t('volunteers.col.hours')}</th><th>{t('common.actions')}</th>
                                </tr></thead>
                                <tbody>
                                    {signups.map((s) => (
                                        <tr key={s.SignupID} data-testid={`volunteer-signup-${String(s.SignupID)}`}>
                                            <td><Link to={`/club/volunteers/people/${String(s.VolunteerID)}`}>{nameOf(s)}</Link>
                                                <div className="table__muted">{word('kind', s.Kind)}{s.SignedByName ? ` · ${t('volunteers.signedBy', { name: s.SignedByName })}` : ''}</div></td>
                                            <td><Badge tone={SIGNUP_STATUS_TONE[s.Status] ?? 'neutral'}>{word('signupStatus', s.Status)}</Badge>
                                                {s.DecideNote ? <div className="table__muted">{s.DecideNote}</div> : null}</td>
                                            <td>{lawLine(s)}</td>
                                            <td>{contractCell(s)}</td>
                                            <td>{hoursText(s.MinutesConfirmed)}{Number(s.MinutesWaiting) > 0 ? <div className="table__muted">{t('volunteers.hours.waiting', { h: hoursText(s.MinutesWaiting) })}</div> : null}</td>
                                            <td>
                                                {writable && s.Status === 'signed' ? (
                                                    <div className="actionrow actionrow--tight">
                                                        <ActionButton look="btn" label={t('volunteers.decide.accept')} testid={`volunteer-accept-${String(s.SignupID)}`}
                                                            run={() => svc.decide(s.SignupID, 'accept')} onDone={() => { void load(); }} />
                                                        <ActionButton look="ghost" label={t('volunteers.decide.decline')} testid={`volunteer-decline-${String(s.SignupID)}`}
                                                            confirm={{
                                                                title: t('volunteers.decide.declineAsk', { name: nameOf(s) }),
                                                                body: <input className="input" maxLength={VOLUNTEER_LIMITS.reasonMax} value={decideNote} placeholder={t('volunteers.decide.notePh')}
                                                                    aria-label={t('volunteers.decide.notePh')} data-testid={`volunteer-decline-note-${String(s.SignupID)}`} onChange={(e) => setDecideNote(e.target.value)} />,
                                                            }}
                                                            run={() => svc.decide(s.SignupID, 'decline', decideNote.trim())} onDone={() => { setDecideNote(''); void load(); }} />
                                                    </div>
                                                ) : null}
                                                {board && s.Status === 'accepted' ? (
                                                    <ActionButton look="ghost" tone="danger" label={t('volunteers.decide.remove')} testid={`volunteer-remove-${String(s.SignupID)}`}
                                                        confirm={{
                                                            title: t('volunteers.decide.removeAsk', { name: nameOf(s) }),
                                                            body: <input className="input" maxLength={VOLUNTEER_LIMITS.reasonMax} value={decideNote} placeholder={t('volunteers.decide.notePh')}
                                                                aria-label={t('volunteers.decide.notePh')} data-testid={`volunteer-remove-note-${String(s.SignupID)}`} onChange={(e) => setDecideNote(e.target.value)} />,
                                                        }}
                                                        run={() => svc.decide(s.SignupID, 'remove', decideNote.trim())} onDone={() => { setDecideNote(''); void load(); }} />
                                                ) : null}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table></div>
                        )}
                        {writable ? (
                            <div className="formstack" data-testid="volunteer-put-on">
                                <div className="formgrid">
                                    <Field label={t('volunteers.putOn.label')} htmlFor="va-put-on">
                                        <select id="va-put-on" className="input" value={String(putOn)} data-testid="volunteer-put-on-pick" onChange={(e) => setPutOn(Number(e.target.value))}>
                                            <option value="0">{t('volunteers.add.choose')}</option>
                                            {offered.map((p) => <option key={p.VolunteerID} value={String(p.VolunteerID)}>{`${nameOf(p)} · ${word('kind', p.Kind)}`}</option>)}
                                        </select>
                                    </Field>
                                </div>
                                <div className="actionrow">
                                    <ActionButton look="btn" label={t('volunteers.putOn.save')} testid="volunteer-put-on-save" disabled={!putOn} disabledReason={t('volunteers.add.pickFirst')}
                                        run={() => svc.putOn(a.ActionID, putOn)} onDone={() => { setPutOn(0); void load(); }} />
                                    <Link to="/club/volunteers" className="panel__hint" data-testid="volunteer-put-on-new">{t('volunteers.putOn.newHint')}</Link>
                                </div>
                            </div>
                        ) : null}
                    </Panel>

                    <Panel title={t('volunteers.hours.title')} count={data?.hours.length ?? 0} hint={t('volunteers.hours.hint')}>
                        {(data?.hours ?? []).length === 0 ? <EmptyState>{t('volunteers.hours.none')}</EmptyState> : (
                            <div className="tablewrap"><table className="table" data-testid="volunteer-hours">
                                <thead><tr>
                                    <th>{t('volunteers.col.volunteer')}</th><th>{t('common.date')}</th><th>{t('volunteers.col.time')}</th><th>{t('volunteers.col.hours')}</th>
                                    <th>{t('volunteers.col.status')}</th><th>{t('common.actions')}</th>
                                </tr></thead>
                                <tbody>
                                    {(data?.hours ?? []).map((h) => (
                                        <tr key={h.HoursID} data-testid={`volunteer-hours-${String(h.HoursID)}`}>
                                            <td>{nameBySignup.get(h.SignupID) ?? '—'}<div className="table__muted">{t('volunteers.hours.enteredBy', { name: h.EnteredByName || '—' })}</div></td>
                                            <td>{formatDay(h.Day)}</td>
                                            <td>{`${h.From}–${h.To}`}</td>
                                            <td>{hoursText(h.Minutes)}</td>
                                            <td><Badge tone={HOURS_STATUS_TONE[h.Status] ?? 'neutral'}>{word('hoursStatus', h.Status)}</Badge>
                                                {h.Status === 'confirmed' && h.ConfirmedHow ? <div className="table__muted">{word('confirmedHow', h.ConfirmedHow)}{h.ConfirmedByName ? ` · ${h.ConfirmedByName}` : ''}</div> : null}
                                                {h.Status === 'disputed' && h.DisputeReason ? <div className="table__muted">{t('volunteers.hours.disputed', { why: h.DisputeReason })}</div> : null}</td>
                                            <td>
                                                {board && h.Status !== 'confirmed' ? (
                                                    <div className="actionrow actionrow--tight">
                                                        <button type="button" className="btn btn--ghost" data-testid={`volunteer-hours-edit-${String(h.HoursID)}`} onClick={() => editHours(h)}>{t('common.edit')}</button>
                                                        <ActionButton look="ghost" label={t('volunteers.hours.paper')} testid={`volunteer-hours-paper-${String(h.HoursID)}`}
                                                            confirm={{ title: t('volunteers.hours.paperAsk'), body: t('volunteers.hours.paperBody') }}
                                                            run={() => svc.hoursPaper(h.HoursID)} onDone={() => { void load(); }} />
                                                        <ActionButton look="ghost" tone="danger" label={t('common.delete')} testid={`volunteer-hours-delete-${String(h.HoursID)}`}
                                                            confirm={{ title: t('volunteers.hours.deleteAsk'), body: `${nameBySignup.get(h.SignupID) ?? ''} · ${formatDay(h.Day)} ${h.From}–${h.To}` }}
                                                            run={() => svc.hoursDelete(h.HoursID)} onDone={() => { void load(); }} />
                                                    </div>
                                                ) : null}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table></div>
                        )}
                        {board && accepted.length ? (
                            <div className="formstack" data-testid="volunteer-hours-form">
                                <h3>{hours.HoursID ? t('volunteers.hours.editTitle') : t('volunteers.hours.addTitle')}</h3>
                                <div className="formgrid">
                                    <Field label={t('volunteers.col.volunteer')} htmlFor="vh-signup">
                                        <select id="vh-signup" className="input" value={String(hours.SignupID)} disabled={hours.HoursID > 0} data-testid="volunteer-hours-signup"
                                            onChange={(e) => setHours((x) => ({ ...x, SignupID: Number(e.target.value) }))}>
                                            <option value="0">{t('volunteers.add.choose')}</option>
                                            {accepted.map((s) => <option key={s.SignupID} value={String(s.SignupID)}>{nameOf(s)}</option>)}
                                        </select>
                                    </Field>
                                    <Field label={t('common.date')} htmlFor="vh-day">
                                        <input id="vh-day" className="input" type="date" min={a.StartsOn} max={a.EndsOn < todayZagreb() ? a.EndsOn : todayZagreb()} value={hours.Day}
                                            data-testid="volunteer-hours-day" onChange={(e) => setHours((x) => ({ ...x, Day: e.target.value }))} />
                                    </Field>
                                    <Field label={t('common.from')} htmlFor="vh-from">
                                        <input id="vh-from" className="input" type="time" step={300} value={hours.FromTime} data-testid="volunteer-hours-from" onChange={(e) => setHours((x) => ({ ...x, FromTime: e.target.value }))} />
                                    </Field>
                                    <Field label={t('common.to')} htmlFor="vh-to">
                                        <input id="vh-to" className="input" type="time" step={300} value={hours.ToTime} data-testid="volunteer-hours-to" onChange={(e) => setHours((x) => ({ ...x, ToTime: e.target.value }))} />
                                    </Field>
                                </div>
                                {hoursError ? <Notice kind="error">{hoursError}</Notice> : null}
                                {weekWarn ? <Notice kind="warning"><span data-testid="volunteer-hours-week">{weekWarn}</span></Notice> : null}
                                <div className="actionrow">
                                    <button type="button" className="btn" disabled={busy} data-testid="volunteer-hours-save" onClick={() => { void saveHours(); }}>
                                        {hours.HoursID ? t('common.save') : t('volunteers.hours.add')}
                                    </button>
                                    {hours.HoursID ? <button type="button" className="btn btn--ghost" data-testid="volunteer-hours-cancel" onClick={() => setHours(noHours())}>{t('common.cancel')}</button> : null}
                                    <span className="panel__hint">{t('volunteers.hours.confirmNote')}</span>
                                </div>
                            </div>
                        ) : null}
                    </Panel>

                    <Panel title={t('volunteers.costs.title')} count={data?.costs.length ?? 0} hint={t('volunteers.costs.notReward')}>
                        {(data?.costs ?? []).length === 0 ? <EmptyState>{t('volunteers.costs.none')}</EmptyState> : (
                            <div className="tablewrap"><table className="table" data-testid="volunteer-action-costs">
                                <thead><tr><th>{t('volunteers.col.volunteer')}</th><th>{t('volunteers.costs.kind')}</th><th>{t('common.date')}</th><th>{t('volunteers.costs.amount')}</th><th>{t('volunteers.costs.doc')}</th></tr></thead>
                                <tbody>
                                    {(data?.costs ?? []).map((c) => (
                                        <tr key={c.CostID} data-testid={`volunteer-action-cost-${String(c.CostID)}`}>
                                            <td>{nameOf(signups.find((s) => s.VolunteerID === c.VolunteerID) ?? {})}</td>
                                            <td>{word('costKind', c.Kind)}</td>
                                            <td>{formatDay(c.Day)}</td>
                                            <td>{eur(c.AmountCents)}{Number(c.Stornoed) === 1 ? <div><Badge tone="neutral">{t('volunteers.costs.storno')}</Badge></div> : null}</td>
                                            <td>{c.DocumentNo || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table></div>
                        )}
                    </Panel>
                </>
            ) : null}
        </div>
    );
};
