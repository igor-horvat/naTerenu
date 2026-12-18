import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    DECISION_BODIES, DECISION_LIMITS, DECISION_VISIBILITIES, useGlasService, type ClubPollRow, type DecisionBody, type DecisionDetail,
    type DecisionVisibility, type ReplaceKind,
} from '@library/services/glasService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { Field, Notice, Panel } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useGlasFileService } from '@/services/glasFileService';
import { BODY_KEY, GlasNav, VIS_KEY } from './glasUi';
import { todayDay } from './treasuryUi';

/**
 * Nova odluka (/club/polls/decisions/new[?replaces=<id>&kind=correction|repeal][?poll=<id>]; PLAN §4.15 "The register of decisions";
 * task 24), the president and the secretary: the body (skupština, upravni odbor, predsjednik), the day it was made and the session,
 * the title, the text, the signed minutes as a scan (PDF or a picture, up to 10), the poll that advised it (one of the club's), and
 * who sees it (the board / all members). "Upišite u knjigu odluka" gives it THE NEXT NUMBER OF ITS YEAR and from then on IT IS
 * NEVER EDITED -- with `replaces` this form makes the correction or the repeal of that decision.
 */
export const DecisionFormScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useGlasService();
    const files = useGlasFileService();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const clubID = club?.ClubID ?? 0;
    const replacesID = Number(params.get('replaces') ?? 0);
    const [kind, setKind] = useState<ReplaceKind>(replacesID ? (params.get('kind') === 'repeal' ? 'repeal' : 'correction') : '');
    const [replaced, setReplaced] = useState<DecisionDetail['decision']>(null);
    const [body, setBody] = useState<DecisionBody>('board');
    const [day, setDay] = useState(todayDay());
    const [session, setSession] = useState('');
    const [title, setTitle] = useState('');
    const [text, setText] = useState('');
    const [vis, setVis] = useState<DecisionVisibility>('members');
    const [pollID, setPollID] = useState(Number(params.get('poll') ?? 0));
    const [polls, setPolls] = useState<ClubPollRow[]>([]);
    const [picked, setPicked] = useState<File[]>([]);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!clubID) return;
        void svc.clubList(clubID).then((r) => { if (r.success && r.data) setPolls(r.data.polls.filter((p) => p.IsClosed === 1)); });
        if (replacesID) {
            void svc.decision(replacesID).then((r) => {
                if (r.success && r.data?.decision) {
                    const o = r.data.decision;
                    setReplaced(o); setBody(o.Body); setVis(o.Visibility);
                    setTitle(t(kind === 'repeal' ? 'glas.form2.repealTitle' : 'glas.form2.correctionTitle', { label: o.Label, title: o.Title }).slice(0, DECISION_LIMITS.titleMax));
                    if (kind !== 'repeal') setText(o.Text);
                } else setError(r.error ?? t('common.error'));
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, replacesID]);

    useHeaderTools(replacesID ? t('glas.form2.replaceHeader') : t('glas.form2.header'), [], [t], club?.ShortName);
    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const tooBig = picked.some((f) => f.size > DECISION_LIMITS.fileMB * 1024 * 1024);
    const blocked = title.trim().length < DECISION_LIMITS.titleMin ? t('glas.form2.needTitle')
        : text.trim().length === 0 ? t('glas.form2.needText')
            : !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > todayDay() ? t('glas.form2.needDay')
                : picked.length > DECISION_LIMITS.files || tooBig ? t('glas.form2.filesTooMany') : null;
    return (
        <div className="page" data-testid="decision-form-screen">
            <GlasNav />
            <Notice kind="info">{t('glas.dec.neverEdited')}</Notice>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {replaced ? (
                <Panel title={t('glas.form2.replacing', { label: replaced.Label })} hint={replaced.Title}>
                    <div className="chips" role="group">
                        {(['correction', 'repeal'] as const).map((k) => (
                            <button key={k} type="button" className={`chip${kind === k ? ' chip--on' : ''}`} aria-pressed={kind === k}
                                data-testid={`decision-form-kind-${k}`} onClick={() => setKind(k)}>{t(k === 'correction' ? 'glas.form2.kindCorrection' : 'glas.form2.kindRepeal')}</button>
                        ))}
                    </div>
                </Panel>
            ) : null}
            <Panel title={t('glas.form2.panel')}>
                <div className="formstack">
                    <Field label={t('glas.form2.body')} htmlFor="dec-body">
                        <div className="chips" role="group" id="dec-body">
                            {DECISION_BODIES.map((b) => (
                                <button key={b} type="button" className={`chip${body === b ? ' chip--on' : ''}`} aria-pressed={body === b}
                                    data-testid={`decision-form-body-${b}`} onClick={() => setBody(b)}>{t(BODY_KEY[b])}</button>
                            ))}
                        </div>
                    </Field>
                    <Field label={t('glas.form2.day')} htmlFor="dec-day">
                        <input id="dec-day" className="input" type="date" value={day} max={todayDay()} data-testid="decision-form-day" onChange={(e) => setDay(e.target.value)} />
                    </Field>
                    <Field label={t('glas.form2.session')} htmlFor="dec-session">
                        <input id="dec-session" className="input" value={session} maxLength={DECISION_LIMITS.sessionMax} placeholder={t('glas.form2.sessionPlaceholder')}
                            data-testid="decision-form-session" onChange={(e) => setSession(e.target.value.replace(/[\r\n]+/g, ' '))} />
                    </Field>
                    <Field label={t('glas.form2.title')} htmlFor="dec-title">
                        <input id="dec-title" className="input" value={title} maxLength={DECISION_LIMITS.titleMax} data-testid="decision-form-title"
                            onChange={(e) => setTitle(e.target.value.replace(/[\r\n]+/g, ' '))} />
                    </Field>
                    <Field label={t('glas.form2.text')} htmlFor="dec-text">
                        <textarea id="dec-text" className="input" rows={10} value={text} maxLength={DECISION_LIMITS.textMax} data-testid="decision-form-text" onChange={(e) => setText(e.target.value)} />
                    </Field>
                    <Field label={t('glas.form2.vis')} htmlFor="dec-vis">
                        <div className="chips" role="group" id="dec-vis">
                            {DECISION_VISIBILITIES.map((v) => (
                                <button key={v} type="button" className={`chip${vis === v ? ' chip--on' : ''}`} aria-pressed={vis === v}
                                    data-testid={`decision-form-vis-${v}`} onClick={() => setVis(v)}>{t(VIS_KEY[v])}</button>
                            ))}
                        </div>
                    </Field>
                    <Field label={t('glas.form2.poll')} htmlFor="dec-poll">
                        <select id="dec-poll" className="input" value={String(pollID)} data-testid="decision-form-poll" onChange={(e) => setPollID(Number(e.target.value))}>
                            <option value="0">{t('glas.form2.noPoll')}</option>
                            {polls.map((p) => <option key={p.PollID} value={String(p.PollID)}>{p.Question}</option>)}
                        </select>
                    </Field>
                    <Field label={t('glas.form2.files', { n: DECISION_LIMITS.files, mb: DECISION_LIMITS.fileMB })} htmlFor="dec-files">
                        <input id="dec-files" type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" data-testid="decision-form-files"
                            onChange={(e) => setPicked(Array.from(e.target.files ?? []))} />
                    </Field>
                    {picked.length > 0 ? <div className="table__muted">{picked.map((f) => f.name).join(', ')}</div> : null}
                    <div className="actionrow">
                        <ActionButton look="btn" label={t('glas.form2.enter')} pendingLabel={t('glas.form2.entering')} testid="decision-form-enter"
                            disabled={blocked !== null} disabledReason={blocked ?? undefined}
                            confirm={{ title: t('glas.form2.confirmTitle'), body: t('glas.form2.confirmBody', { year: day.slice(0, 4) }), okLabel: t('glas.form2.enter') }}
                            run={async () => {
                                const r = await files.enter(clubID, {
                                    Body: body, SessionDate: day, Session: session.trim(), Title: title.trim(), Text: text, Visibility: vis, PollID: pollID,
                                    ReplacesDecisionID: replacesID, ReplaceKind: replacesID ? kind : '',
                                }, picked);
                                if (r.success && r.data) navigate(`/club/polls/decisions/${String(r.data.decision.DecisionID)}`);
                                return r;
                            }} />
                        {blocked ? <span className="table__muted" data-testid="decision-form-blocked">{blocked}</span> : null}
                    </div>
                </div>
            </Panel>
        </div>
    );
};
