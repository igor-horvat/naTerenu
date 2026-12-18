import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { AnnouncementAudience, AnnouncementScope } from '@library/services/clubAnnouncementsService';
import {
    POLL_LIMITS, defaultClosesAt, useGlasService, type PollOptionsAccess, type PollPreview, type ResultsWhen,
} from '@library/services/glasService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { AUDIENCE_KEY, SCOPE_KEY } from './announcementsUi';
import { GlasNav, PollNotice, RESULTS_KEY, fromLocalInput, toLocalInput } from './glasUi';

type AudienceKey = 'ToParents' | 'ToPlayers' | 'ToCoaches' | 'ToBoard';
const AUDIENCES: readonly AudienceKey[] = ['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'];
const POLL_AUDIENCE_HINT: Record<AudienceKey, string> = {
    ToParents: 'glas.form.parentsHint', ToPlayers: 'glas.form.playersHint', ToCoaches: 'glas.form.coachesHint', ToBoard: 'glas.form.boardHint',
};

/**
 * Nova anketa (/club/polls/new; PLAN §4.15 "Polls" steps 1-3; task 24): the question, 2..10 options, one or several answers, named or
 * anonymous, results after answering or after closing, the closing time, and THE AUDIENCE PICKER (the announcements': the club,
 * sections or groups, then parents / players / coaches / the board). While it is filled the API says how many accounts it would
 * reach -- ONE PER ACCOUNT (a mother of two is one), never a helper -- and whether it can be asked now (setup: no). The advisory
 * notice is on the form: what is asked here decides nothing.
 */
export const PollFormScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useGlasService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;

    const [opts, setOpts] = useState<PollOptionsAccess | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [question, setQuestion] = useState('');
    const [options, setOptions] = useState<string[]>(['', '']);
    const [multiple, setMultiple] = useState(false);
    const [anonymous, setAnonymous] = useState(false);
    const [resultsWhen, setResultsWhen] = useState<ResultsWhen>('answered');
    const [closesAt, setClosesAt] = useState(toLocalInput(defaultClosesAt(7)));
    const [scope, setScope] = useState<AnnouncementScope>('groups');
    const [sectionIDs, setSectionIDs] = useState<number[]>([]);
    const [groupIDs, setGroupIDs] = useState<number[]>([]);
    const [to, setTo] = useState<Record<AudienceKey, boolean>>({ ToParents: true, ToPlayers: true, ToCoaches: false, ToBoard: false });
    const [preview, setPreview] = useState<PollPreview | null>(null);
    const [previewError, setPreviewError] = useState<string | null>(null);

    useEffect(() => {
        if (!clubID) return;
        void svc.options(clubID).then((r) => {
            if (r.success && r.data) {
                setOpts(r.data);
                if (r.data.access.Scopes.includes('club')) setScope('club');
                setError(null);
            } else setError(r.error ?? t('common.error'));
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);

    const audience: AnnouncementAudience = {
        Scope: scope, SectionIDs: sectionIDs, GroupIDs: groupIDs,
        ToParents: to.ToParents ? 1 : 0, ToPlayers: to.ToPlayers ? 1 : 0, ToCoaches: to.ToCoaches ? 1 : 0, ToBoard: to.ToBoard ? 1 : 0,
    };
    const audienceKey = JSON.stringify(audience);
    const scopeEmpty = (scope === 'sections' && sectionIDs.length === 0) || (scope === 'groups' && groupIDs.length === 0);
    const nobody = !AUDIENCES.some((k) => to[k]);

    useEffect(() => {
        if (!clubID || !opts || scopeEmpty || nobody) { setPreview(null); setPreviewError(null); return undefined; }
        const h = window.setTimeout(() => {
            void svc.preview(clubID, audience).then((r) => {
                if (r.success && r.data) { setPreview(r.data.preview); setPreviewError(null); } else { setPreview(null); setPreviewError(r.error ?? t('common.error')); }
            });
        }, 300);
        return () => window.clearTimeout(h);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, opts, audienceKey]);

    useHeaderTools(t('glas.form.title'), [], [t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (!opts) return <div className="page">{error ? <Notice kind="error">{error}</Notice> : <Spinner />}</div>;
    const scopes = opts.access.Scopes.split(',') as AnnouncementScope[];
    const toggle = (list: number[], id: number): number[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
    const cleaned = options.map((o) => o.trim());
    const filled = cleaned.filter(Boolean);
    const dup = new Set(filled.map((o) => o.toLocaleLowerCase('hr'))).size !== filled.length;
    const closesIso = fromLocalInput(closesAt);
    const closesMs = closesIso ? new Date(closesIso).getTime() - Date.now() : -1;
    const blocked = question.trim().length < POLL_LIMITS.questionMin ? t('glas.form.needQuestion')
        : filled.length < POLL_LIMITS.optionsMin || filled.length !== cleaned.length || dup ? t('glas.form.needOptions')
            : closesMs < 5 * 60_000 || closesMs > POLL_LIMITS.closesMaxDays * 86_400_000 ? t('glas.form.needCloses')
                : scopeEmpty ? t('glas.form.needScope')
                    : nobody ? t('glas.form.needAudience')
                        : preview && preview.SendCode !== 0 ? (t(`errorcode.${String(preview.SendCode)}`, { ns: 'translation' }) as string)
                            : preview && preview.People === 0 ? t('glas.form.nobody') : null;

    return (
        <div className="page" data-testid="poll-form-screen">
            <GlasNav />
            <PollNotice />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {opts.access.CanSend !== 1 ? <Notice kind="info">{t('glas.polls.setupNote')}</Notice> : null}
            <Panel title={t('glas.form.questionPanel')}>
                <div className="formstack">
                    <Field label={t('glas.form.question')} htmlFor="poll-question">
                        <input id="poll-question" className="input" value={question} maxLength={POLL_LIMITS.questionMax} data-testid="poll-form-question"
                            onChange={(e) => setQuestion(e.target.value.replace(/[\r\n]+/g, ' '))} />
                    </Field>
                    <Field label={t('glas.form.options', { min: POLL_LIMITS.optionsMin, max: POLL_LIMITS.optionsMax })} htmlFor="poll-option-0">
                        <div className="formstack">
                            {options.map((o, i) => (
                                <div key={String(i)} className="actionrow">
                                    <input id={`poll-option-${String(i)}`} className="input" value={o} maxLength={POLL_LIMITS.optionMax} data-testid={`poll-form-option-${String(i)}`}
                                        placeholder={t('glas.form.optionN', { n: i + 1 })}
                                        onChange={(e) => { const v = e.target.value.replace(/[\r\n]+/g, ' '); setOptions((l) => l.map((x, k) => (k === i ? v : x))); }} />
                                    {options.length > POLL_LIMITS.optionsMin ? (
                                        <button type="button" className="btn btn--ghost" data-testid={`poll-form-option-remove-${String(i)}`}
                                            onClick={() => setOptions((l) => l.filter((_, k) => k !== i))}>{t('glas.form.removeOption')}</button>
                                    ) : null}
                                </div>
                            ))}
                            {options.length < POLL_LIMITS.optionsMax ? (
                                <button type="button" className="btn btn--ghost" data-testid="poll-form-option-add" onClick={() => setOptions((l) => [...l, ''])}>{t('glas.form.addOption')}</button>
                            ) : null}
                        </div>
                    </Field>
                    <div className="switchlist">
                        <label className="switchrow">
                            <div><div className="switchrow__label">{t('glas.form.multiple')}</div><div className="switchrow__hint">{t('glas.form.multipleHint')}</div></div>
                            <input type="checkbox" checked={multiple} data-testid="poll-form-multiple" onChange={(e) => setMultiple(e.target.checked)} />
                        </label>
                        <label className="switchrow">
                            <div><div className="switchrow__label">{t('glas.form.anonymous')}</div><div className="switchrow__hint">{t('glas.form.anonymousHint')}</div></div>
                            <input type="checkbox" checked={anonymous} data-testid="poll-form-anonymous" onChange={(e) => setAnonymous(e.target.checked)} />
                        </label>
                    </div>
                    <Field label={t('glas.form.resultsWhen')} htmlFor="poll-results">
                        <div className="chips" role="group" id="poll-results">
                            {(['answered', 'closed'] as const).map((w) => (
                                <button key={w} type="button" className={`chip${resultsWhen === w ? ' chip--on' : ''}`} aria-pressed={resultsWhen === w}
                                    data-testid={`poll-form-results-${w}`} onClick={() => setResultsWhen(w)}>{t(RESULTS_KEY[w])}</button>
                            ))}
                        </div>
                    </Field>
                    <Field label={t('glas.form.closesAt')} htmlFor="poll-closes">
                        <input id="poll-closes" className="input" type="datetime-local" value={closesAt} data-testid="poll-form-closes"
                            onChange={(e) => setClosesAt(e.target.value)} />
                    </Field>
                </div>
            </Panel>

            <Panel title={t('glas.form.audience')} hint={opts.access.Scopes === 'groups' ? t('glas.form.coachHint') : t('glas.form.audienceHint')}>
                <div className="formstack">
                    <div className="chips" role="group" aria-label={t('glas.form.audience')}>
                        {scopes.map((s) => (
                            <button key={s} type="button" className={`chip${scope === s ? ' chip--on' : ''}`} aria-pressed={scope === s}
                                data-testid={`poll-form-scope-${s}`} onClick={() => setScope(s)}>{t(SCOPE_KEY[s])}</button>
                        ))}
                    </div>
                    {scope === 'sections' ? (opts.sections.length === 0 ? <EmptyState>{t('clubAnn.form.noSections')}</EmptyState> : (
                        <div className="chips" role="group">
                            {opts.sections.map((s) => {
                                const on = sectionIDs.includes(s.SectionID);
                                return <button key={s.SectionID} type="button" className={`chip${on ? ' chip--on' : ''}`} aria-pressed={on}
                                    data-testid={`poll-form-section-${String(s.SectionID)}`} onClick={() => setSectionIDs((l) => toggle(l, s.SectionID))}>{s.Sport}</button>;
                            })}
                        </div>
                    )) : null}
                    {scope === 'groups' ? (opts.groups.length === 0 ? <EmptyState>{t('clubAnn.form.noGroups')}</EmptyState> : (
                        <div className="chips" role="group">
                            {opts.groups.map((g) => {
                                const on = groupIDs.includes(g.GroupID);
                                return (
                                    <button key={g.GroupID} type="button" className={`chip${on ? ' chip--on' : ''}`} aria-pressed={on}
                                        data-testid={`poll-form-group-${String(g.GroupID)}`} onClick={() => setGroupIDs((l) => toggle(l, g.GroupID))}>
                                        {g.Name} <span className="table__muted">({String(g.Members)})</span>
                                    </button>
                                );
                            })}
                        </div>
                    )) : null}
                    <div className="switchlist">
                        {AUDIENCES.filter((k) => k !== 'ToBoard' || opts.access.MayBoard === 1).map((k) => (
                            <label key={k} className="switchrow">
                                <div><div className="switchrow__label">{t(AUDIENCE_KEY[k])}</div><div className="switchrow__hint">{t(POLL_AUDIENCE_HINT[k])}</div></div>
                                <input type="checkbox" checked={to[k]} data-testid={`poll-form-${k}`} onChange={(e) => setTo((x) => ({ ...x, [k]: e.target.checked }))} />
                            </label>
                        ))}
                    </div>
                    {previewError ? <Notice kind="error">{previewError}</Notice> : null}
                    {preview ? (
                        <div className="card" data-testid="poll-form-preview" data-people={String(preview.People)}>
                            <strong>{t('glas.form.reach', { n: preview.People })}</strong>
                            <div className="table__muted">{t('glas.form.reachHow', { parents: preview.Parents, players: preview.Players, coaches: preview.Coaches, board: preview.Board })}</div>
                            {preview.HelpersLeftOut > 0 ? <div className="table__muted" data-testid="poll-form-helpers">{t('glas.form.helpersLeftOut', { n: preview.HelpersLeftOut })}</div> : null}
                        </div>
                    ) : null}
                    <div className="actionrow">
                        <ActionButton look="btn" label={t('glas.form.send')} pendingLabel={t('glas.form.sending')} testid="poll-form-send"
                            disabled={blocked !== null} disabledReason={blocked ?? undefined}
                            confirm={{ title: t('glas.form.confirmTitle'), body: t('glas.form.confirmBody', { n: preview?.People ?? 0 }), okLabel: t('glas.form.send') }}
                            run={async () => {
                                const r = await svc.create(clubID, { Question: question.trim(), Options: filled, Multiple: multiple ? 1 : 0, Anonymous: anonymous ? 1 : 0, ResultsWhen: resultsWhen, ClosesAt: closesIso }, audience);
                                if (r.success && r.data) navigate(`/club/polls/${String(r.data.poll.PollID)}`);
                                return r;
                            }} />
                        {blocked ? <span className="table__muted" data-testid="poll-form-blocked">{blocked}</span> : null}
                    </div>
                </div>
            </Panel>
        </div>
    );
};
