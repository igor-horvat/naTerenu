import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n from 'i18next';
import { CONSENT_PURPOSES, type ConsentPurpose } from '@library/legal/consentPurposes';
import { bornLabel } from '@library/services/membersService';
import {
    MAX_OPTIONS, MAX_QUESTIONS, QUESTION_KINDS, useSignupService,
    type ClubSignupForm, type QuestionKind, type SignupFormInput,
} from '@library/services/signupService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { RULES_PDF_MAX_BYTES, useSignupFileService } from '@/services/signupFileService';
import { DraftMark, QUESTION_KIND_KEY, purposeText } from './signupUi';

/**
 * Upisi → Obrazac (/club/signups/form; PLAN §3.3 steps 1-3, §2.6; task 11), for the president and the secretary:
 * THE CLUB'S SIGN-UP FORM -- open or not, the intro, the groups that take new members, the club's own questions
 * (text, choice, yes / no; required; order), which consent purposes the form asks (with the text each switch shows),
 * the club's rules as a text or a PDF -- and THE CLUB'S PUBLIC PAGE (off by default; what it shows when on).
 * One "Spremite" writes it all; the rules' PDF is its own upload. The consent TEXTS come from the API and cannot be
 * changed here (they are ours, and drafts until the lawyer's). The API decides who may save.
 */
interface QuestionEdit { key: string; QuestionID: number; Kind: QuestionKind; Label: string; Options: string; Required: boolean }
let nextKey = 0;
const newKey = (): string => { nextKey += 1; return `q${String(nextKey)}`; };
const optionsOf = (text: string): string[] => text.split('\n').map((s) => s.trim()).filter(Boolean);

export const SignupFormScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useSignupService();
    const files = useSignupFileService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;
    const lang = i18n.language === 'en' ? 'en' : 'hr';

    const [data, setData] = useState<ClubSignupForm | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const [intro, setIntro] = useState('');
    const [purposes, setPurposes] = useState<ConsentPurpose[]>([]);
    const [rules, setRules] = useState('');
    const [rulesTouched, setRulesTouched] = useState(false);
    const [questions, setQuestions] = useState<QuestionEdit[]>([]);
    const [openGroups, setOpenGroups] = useState<number[]>([]);
    const [page, setPage] = useState({ PublicPage: false, PageLogo: true, PageSports: true, PageGroups: true, PageContact: true });
    const [uploading, setUploading] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    const fill = (d: ClubSignupForm) => {
        setData(d);
        setOpen(d.form.Open === 1);
        setIntro(d.form.IntroText ?? '');
        setPurposes(d.form.Purposes ?? []);
        setRules(d.form.RulesText ?? '');
        setRulesTouched(false);
        setQuestions(d.questions.map((q) => ({ key: newKey(), QuestionID: q.QuestionID, Kind: q.Kind, Label: q.Label, Options: (q.Options ?? []).join('\n'), Required: q.Required === 1 })));
        setOpenGroups(d.groups.filter((g) => g.TakesNewMembers === 1).map((g) => g.GroupID));
        setPage({
            PublicPage: d.club.PublicPage === 1, PageLogo: d.form.PageLogo === 1, PageSports: d.form.PageSports === 1,
            PageGroups: d.form.PageGroups === 1, PageContact: d.form.PageContact === 1,
        });
    };
    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.formGet(clubID, lang);
        setLoading(false);
        if (r.success && r.data) { fill(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, lang]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('signup.form.title'), [
        { id: 'back', label: t('signup.request.back'), icon: '‹', onClick: () => navigate('/club/signups') },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (loading && !data) return <div className="page"><Spinner /></div>;
    if (!data) return <div className="page"><Notice kind="error">{error ?? t('common.error')}</Notice></div>;

    const frozen = club.Status === 'closed' || club.Status === 'paused';
    const setQ = (key: string, patch: Partial<QuestionEdit>) => setQuestions((list) => list.map((q) => (q.key === key ? { ...q, ...patch } : q)));
    const move = (index: number, by: number) => setQuestions((list) => {
        const to = index + by;
        if (to < 0 || to >= list.length) return list;
        const next = [...list];
        [next[index], next[to]] = [next[to], next[index]];
        return next;
    });
    const badQuestion = questions.find((q) => q.Label.trim() === '' || (q.Kind === 'choice' && (optionsOf(q.Options).length < 2 || optionsOf(q.Options).length > MAX_OPTIONS)));
    const blocked = badQuestion ? t('signup.form.badQuestion') : null;

    const input = (): SignupFormInput => ({
        Open: open ? 1 : 0,
        IntroText: intro.trim(),
        Purposes: CONSENT_PURPOSES.filter((p) => purposes.includes(p)),
        ...(rulesTouched ? { RulesText: rules.trim() } : {}),
        PublicPage: page.PublicPage ? 1 : 0, PageLogo: page.PageLogo ? 1 : 0, PageSports: page.PageSports ? 1 : 0,
        PageGroups: page.PageGroups ? 1 : 0, PageContact: page.PageContact ? 1 : 0,
        Questions: questions.map((q) => ({
            QuestionID: q.QuestionID, Kind: q.Kind, Label: q.Label.trim(), Required: q.Required ? 1 : 0,
            ...(q.Kind === 'choice' ? { Options: optionsOf(q.Options) } : {}),
        })),
        OpenGroupIDs: openGroups,
    });

    const upload = async (file: File | undefined) => {
        if (!file) return;
        if (file.size > RULES_PDF_MAX_BYTES || !/\.pdf$/i.test(file.name)) { setError(t('signup.form.rulesBadFile')); return; }
        setUploading(true);
        const r = await files.rulesUpload(clubID, file);
        setUploading(false);
        if (fileRef.current) fileRef.current.value = '';
        if (r.success) { setError(null); setNote(t('signup.form.rulesUploaded')); void load(); } else setError(r.error ?? t('common.error'));
    };
    const copy = (text: string) => { void navigator.clipboard?.writeText(text).then(() => setNote(t('common.copied'))); };
    const pageSwitch = (k: keyof typeof page, labelKey: string, hintKey: string, testid: string, disabled = false) => (
        <label className="switchrow">
            <div>
                <div className="switchrow__label">{t(labelKey)}</div>
                <div className="switchrow__hint">{t(hintKey)}</div>
            </div>
            <input type="checkbox" checked={page[k]} disabled={frozen || disabled} data-testid={testid} onChange={(e) => setPage((p) => ({ ...p, [k]: e.target.checked }))} />
        </label>
    );
    const optional = data.texts.filter((x) => x.Required === 0);
    const notice = data.texts.find((x) => x.Purpose === 'notice');

    return (
        <div className="page" data-testid="signup-form-screen">
            {club.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {club.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {club.Status === 'setup' ? <Notice kind="info">{t('signup.setupNote')}</Notice> : null}
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}

            <Panel title={t('signup.form.title')} hint={t('signup.form.hint')}>
                <div className="formstack">
                    <div className="switchlist">
                        <label className="switchrow">
                            <div>
                                <div className="switchrow__label">{t('signup.form.open')}</div>
                                <div className="switchrow__hint">{t('signup.form.openHint')}</div>
                            </div>
                            <input type="checkbox" checked={open} disabled={frozen} data-testid="signup-form-open" onChange={(e) => setOpen(e.target.checked)} />
                        </label>
                    </div>
                    <Field label={t('signup.form.link')} htmlFor="signup-form-link">
                        <div className="formrow">
                            <input id="signup-form-link" className="input" readOnly value={data.links.Form} data-testid="signup-form-link" onFocus={(e) => e.target.select()} />
                            <button type="button" className="btn btn--ghost" onClick={() => copy(data.links.Form)}>{t('common.copy')}</button>
                        </div>
                    </Field>
                    <Field label={t('signup.form.intro')} htmlFor="signup-form-intro">
                        <textarea id="signup-form-intro" className="input" rows={4} maxLength={2000} value={intro} disabled={frozen} data-testid="signup-form-intro"
                            placeholder={t('signup.form.introPlaceholder')} onChange={(e) => setIntro(e.target.value)} />
                    </Field>
                </div>
            </Panel>

            <Panel title={t('signup.form.groups')} count={openGroups.length} hint={t('signup.form.groupsHint')}>
                {data.groups.length === 0 ? <EmptyState>{t('signup.form.noGroups')}</EmptyState> : (
                    <div className="chips" role="group" aria-label={t('signup.form.groups')} data-testid="signup-form-groups">
                        {data.groups.map((g) => {
                            const on = openGroups.includes(g.GroupID);
                            return (
                                <button key={g.GroupID} type="button" className={`chip${on ? ' chip--on' : ''}`} aria-pressed={on} disabled={frozen}
                                    data-testid={`signup-form-group-${String(g.GroupID)}`}
                                    onClick={() => setOpenGroups((list) => (on ? list.filter((id) => id !== g.GroupID) : [...list, g.GroupID]))}>
                                    {g.Name}{bornLabel(g.BornFrom, g.BornTo) ? ` · ${bornLabel(g.BornFrom, g.BornTo)}` : ''}
                                </button>
                            );
                        })}
                    </div>
                )}
            </Panel>

            <Panel title={t('signup.form.questions')} count={questions.length} hint={t('signup.form.questionsHint')}>
                <div className="formstack">
                    {questions.length === 0 ? <EmptyState>{t('signup.form.noQuestions')}</EmptyState> : null}
                    {questions.map((q, i) => (
                        <div key={q.key} className="card" data-testid={`signup-form-question-${String(i)}`} style={{ display: 'grid', gap: 8 }}>
                            <div className="formrow">
                                <Field label={t('signup.form.questionLabel', { n: i + 1 })} htmlFor={`${q.key}-label`}>
                                    <input id={`${q.key}-label`} className="input" maxLength={200} value={q.Label} disabled={frozen} data-testid={`signup-form-question-label-${String(i)}`}
                                        onChange={(e) => setQ(q.key, { Label: e.target.value })} />
                                </Field>
                                <Field label={t('signup.form.questionKind')} htmlFor={`${q.key}-kind`}>
                                    <select id={`${q.key}-kind`} className="input input--select" value={q.Kind} disabled={frozen} data-testid={`signup-form-question-kind-${String(i)}`}
                                        onChange={(e) => setQ(q.key, { Kind: e.target.value as QuestionKind })}>
                                        {QUESTION_KINDS.map((k) => <option key={k} value={k}>{t(QUESTION_KIND_KEY[k])}</option>)}
                                    </select>
                                </Field>
                            </div>
                            {q.Kind === 'choice' ? (
                                <Field label={t('signup.form.questionOptions')} htmlFor={`${q.key}-options`}>
                                    <textarea id={`${q.key}-options`} className="input" rows={4} value={q.Options} disabled={frozen} data-testid={`signup-form-question-options-${String(i)}`}
                                        onChange={(e) => setQ(q.key, { Options: e.target.value })} />
                                </Field>
                            ) : null}
                            <div className="actionrow actionrow--tight">
                                <label className="checkline">
                                    <input type="checkbox" checked={q.Required} disabled={frozen} onChange={(e) => setQ(q.key, { Required: e.target.checked })} />
                                    {t('signup.form.questionRequired')}
                                </label>
                                <button type="button" className="iconbtn" disabled={frozen || i === 0} onClick={() => move(i, -1)} aria-label={t('signup.form.moveUp')}>↑</button>
                                <button type="button" className="iconbtn" disabled={frozen || i === questions.length - 1} onClick={() => move(i, 1)} aria-label={t('signup.form.moveDown')}>↓</button>
                                <button type="button" className="iconbtn" disabled={frozen} onClick={() => setQuestions((list) => list.filter((x) => x.key !== q.key))}
                                    data-testid={`signup-form-question-remove-${String(i)}`}>{t('common.remove')}</button>
                            </div>
                        </div>
                    ))}
                    <div className="actionrow">
                        <button type="button" className="btn btn--ghost" disabled={frozen || questions.length >= MAX_QUESTIONS} data-testid="signup-form-question-add"
                            onClick={() => setQuestions((list) => [...list, { key: newKey(), QuestionID: 0, Kind: 'text', Label: '', Options: '', Required: false }])}>
                            {t('signup.form.questionAdd')}
                        </button>
                    </div>
                </div>
            </Panel>

            <Panel title={t('signup.form.consents')} hint={t('signup.form.consentsHint')} actions={<DraftMark draft={data.Draft} />}>
                <div className="formstack">
                    <p className="panel__hint">{t('signup.form.required')}</p>
                    {notice ? (
                        <details>
                            <summary>{notice.Title}</summary>
                            {notice.Body.map((p, i) => (
                                // eslint-disable-next-line react/no-array-index-key
                                <p key={i} className="panel__hint">{p}</p>
                            ))}
                        </details>
                    ) : null}
                    <div className="switchlist" data-testid="signup-form-purposes">
                        {optional.map((x) => {
                            const p = x.Purpose as ConsentPurpose;
                            return (
                                <div key={p} className="switchrow">
                                    <div>
                                        <div className="switchrow__label">{purposeText(t, p)}</div>
                                        <details>
                                            <summary className="switchrow__hint">{t('signup.form.showText', { version: x.Version })}</summary>
                                            <p className="switchrow__hint"><strong>{x.Title}</strong></p>
                                            {x.Body.map((b, i) => (
                                                // eslint-disable-next-line react/no-array-index-key
                                                <p key={i} className="switchrow__hint">{b}</p>
                                            ))}
                                        </details>
                                    </div>
                                    <input type="checkbox" checked={purposes.includes(p)} disabled={frozen} data-testid={`signup-form-purpose-${p}`}
                                        aria-label={purposeText(t, p)}
                                        onChange={(e) => setPurposes((list) => (e.target.checked ? [...list, p] : list.filter((y) => y !== p)))} />
                                </div>
                            );
                        })}
                    </div>
                    <p className="panel__hint">{t('signup.form.firstUse')}</p>
                </div>
            </Panel>

            <Panel title={t('signup.form.rules')} hint={t('signup.form.rulesHint')}>
                <div className="formstack">
                    <Field label={t('signup.form.rulesText')} htmlFor="signup-form-rules">
                        <textarea id="signup-form-rules" className="input" rows={8} maxLength={20000} value={rules} disabled={frozen} data-testid="signup-form-rules"
                            onChange={(e) => { setRules(e.target.value); setRulesTouched(true); }} />
                    </Field>
                    <div className="actionrow">
                        {data.form.HasRulesFile === 1 ? (
                            <>
                                <button type="button" className="btn btn--ghost" data-testid="signup-form-rules-open" onClick={() => { void files.rulesOpen(clubID); }}>
                                    {t('signup.form.rulesOpen', { name: data.form.RulesFileName })}
                                </button>
                                <ActionButton label={t('signup.form.rulesRemove')} tone="danger" testid="signup-form-rules-remove" disabled={frozen}
                                    confirm={{ title: t('signup.form.rulesRemoveTitle'), body: t('signup.form.rulesRemoveBody'), okLabel: t('signup.form.rulesRemove') }}
                                    run={() => svc.rulesFileRemove(clubID)} onDone={() => { void load(); }} />
                            </>
                        ) : null}
                        <input ref={fileRef} type="file" accept="application/pdf,.pdf" style={{ display: 'none' }} data-testid="signup-form-rules-file"
                            onChange={(e) => { void upload(e.target.files?.[0]); }} />
                        <button type="button" className="btn btn--ghost" disabled={frozen || uploading} onClick={() => fileRef.current?.click()}>
                            {uploading ? t('common.loading') : data.form.HasRulesFile === 1 ? t('signup.form.rulesReplace') : t('signup.form.rulesUpload')}
                        </button>
                    </div>
                    <p className="panel__hint">
                        {data.form.RulesVersion ? t('signup.form.rulesVersion', { version: data.form.RulesVersion }) : t('signup.form.rulesNone')}
                    </p>
                </div>
            </Panel>

            <Panel title={t('signup.form.page')} hint={t('signup.form.pageHint')}>
                <div className="formstack">
                    <div className="switchlist">
                        {pageSwitch('PublicPage', 'signup.form.pageOn', 'signup.form.pageOnHint', 'signup-form-page')}
                        {pageSwitch('PageLogo', 'signup.form.pageLogo', 'signup.form.pageLogoHint', 'signup-form-page-logo', !page.PublicPage)}
                        {pageSwitch('PageSports', 'signup.form.pageSports', 'signup.form.pageSportsHint', 'signup-form-page-sports', !page.PublicPage)}
                        {pageSwitch('PageGroups', 'signup.form.pageGroups', 'signup.form.pageGroupsHint', 'signup-form-page-groups', !page.PublicPage)}
                        {pageSwitch('PageContact', 'signup.form.pageContact', 'signup.form.pageContactHint', 'signup-form-page-contact', !page.PublicPage)}
                    </div>
                    <Field label={t('signup.form.pageLink')} htmlFor="signup-page-link">
                        <div className="formrow">
                            <input id="signup-page-link" className="input" readOnly value={data.links.Page} data-testid="signup-page-link" onFocus={(e) => e.target.select()} />
                            <button type="button" className="btn btn--ghost" onClick={() => copy(data.links.Page)}>{t('common.copy')}</button>
                        </div>
                    </Field>
                    <p className="panel__hint">{t('signup.form.pageNever')}</p>
                </div>
            </Panel>

            <div className="actionrow">
                <ActionButton
                    label={t('signup.form.save')}
                    look="btn"
                    testid="signup-form-save"
                    disabled={frozen || Boolean(blocked)}
                    disabledReason={blocked ?? undefined}
                    run={() => svc.formSave(clubID, input())}
                    onDone={() => { setNote(t('signup.form.saved')); void load(); }}
                />
                {blocked ? <span className="table__muted">{blocked}</span> : null}
            </div>
        </div>
    );
};
