import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    ANNOUNCEMENT_LIMITS, useClubAnnouncementsService, type AnnouncementAudience, type AnnouncementOptions, type AnnouncementPreview,
    type AnnouncementScope,
} from '@library/services/clubAnnouncementsService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { EmptyState, Field, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useAnnouncementsFileService } from '@/services/announcementsFileService';
import { AUDIENCE_HINT_KEY, AUDIENCE_KEY, SCOPE_KEY } from './announcementsUi';

type AudienceKey = 'ToParents' | 'ToPlayers' | 'ToCoaches' | 'ToBoard';
const AUDIENCES: readonly AudienceKey[] = ['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'];

/**
 * Nova obavijest (/club/announcements/new; PLAN §4.10 step 1; task 19): the title, the text, attachments (up to 5 PDFs or
 * pictures, 10 MB each), THE AUDIENCE PICKER -- the club, sections or groups, then who inside: guardians (with pratnja, and the
 * club's contacts without the app by mail), players, coaches, the board -- and "important" (on top of Home until opened, ALWAYS
 * by mail). What the picker offers is the API's (`options`); while it is filled the API says how many it would reach and how
 * (`preview`: push, mail, switched off, no address) and whether it can go now (setup: no). "Pošaljite" sends at once.
 */
export const AnnouncementFormScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useClubAnnouncementsService();
    const files = useAnnouncementsFileService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;
    const fileRef = useRef<HTMLInputElement>(null);

    const [opts, setOpts] = useState<AnnouncementOptions | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [scope, setScope] = useState<AnnouncementScope>('groups');
    const [sectionIDs, setSectionIDs] = useState<number[]>([]);
    const [groupIDs, setGroupIDs] = useState<number[]>([]);
    const [to, setTo] = useState<Record<AudienceKey, boolean>>({ ToParents: true, ToPlayers: false, ToCoaches: false, ToBoard: false });
    const [important, setImportant] = useState(false);
    const [picked, setPicked] = useState<File[]>([]);
    const [preview, setPreview] = useState<AnnouncementPreview | null>(null);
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
        Scope: scope, SectionIDs: sectionIDs, GroupIDs: groupIDs, Important: important ? 1 : 0,
        ToParents: to.ToParents ? 1 : 0, ToPlayers: to.ToPlayers ? 1 : 0, ToCoaches: to.ToCoaches ? 1 : 0, ToBoard: to.ToBoard ? 1 : 0,
    };
    const audienceKey = JSON.stringify(audience);
    const scopeEmpty = (scope === 'sections' && sectionIDs.length === 0) || (scope === 'groups' && groupIDs.length === 0);
    const nobody = !AUDIENCES.some((k) => to[k]);

    // who it would reach, asked again a moment after every change of the audience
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

    useHeaderTools(t('clubAnn.form.title'), [], [t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (!opts) return <div className="page">{error ? <Notice kind="error">{error}</Notice> : <Spinner />}</div>;
    const scopes = opts.access.Scopes.split(',') as AnnouncementScope[];
    const toggle = (list: number[], id: number): number[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
    const tooBig = picked.some((f) => f.size > ANNOUNCEMENT_LIMITS.fileMB * 1024 * 1024);
    const blocked = title.trim().length < ANNOUNCEMENT_LIMITS.titleMin ? t('clubAnn.form.needTitle')
        : body.trim().length === 0 ? t('clubAnn.form.needBody')
            : scopeEmpty ? t('clubAnn.form.needScope')
                : nobody ? t('clubAnn.form.needAudience')
                    : picked.length > ANNOUNCEMENT_LIMITS.files || tooBig ? t('clubAnn.form.filesTooMany')
                        : preview && preview.SendCode !== 0 ? (t(`errorcode.${String(preview.SendCode)}`, { ns: 'translation' }) as string)
                            : preview && preview.People === 0 ? t('clubAnn.form.nobody') : null;

    return (
        <div className="page" data-testid="announcement-form-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {opts.access.CanSend !== 1 ? <Notice kind="info">{t('clubAnn.setupNote')}</Notice> : null}
            <Panel title={t('clubAnn.form.text')}>
                <div className="formstack">
                    <Field label={t('clubAnn.form.titleLabel')} htmlFor="ann-title">
                        <input id="ann-title" className="input" value={title} maxLength={ANNOUNCEMENT_LIMITS.titleMax} data-testid="announcement-form-title"
                            onChange={(e) => setTitle(e.target.value.replace(/[\r\n]+/g, ' '))} />
                    </Field>
                    <Field label={t('clubAnn.form.bodyLabel')} htmlFor="ann-body">
                        <textarea id="ann-body" className="input" rows={8} value={body} maxLength={ANNOUNCEMENT_LIMITS.bodyMax} data-testid="announcement-form-body"
                            onChange={(e) => setBody(e.target.value)} />
                    </Field>
                    <Field label={t('clubAnn.form.files', { n: ANNOUNCEMENT_LIMITS.files, mb: ANNOUNCEMENT_LIMITS.fileMB })} htmlFor="ann-files">
                        <input id="ann-files" ref={fileRef} type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" data-testid="announcement-form-files"
                            onChange={(e) => setPicked(Array.from(e.target.files ?? []))} />
                    </Field>
                    {picked.length > 0 ? <div className="table__muted">{picked.map((f) => f.name).join(', ')}</div> : null}
                    <div className="switchlist">
                        <label className="switchrow">
                            <div>
                                <div className="switchrow__label">{t('clubAnn.form.important')}</div>
                                <div className="switchrow__hint">{t('clubAnn.form.importantHint')}</div>
                            </div>
                            <input type="checkbox" checked={important} data-testid="announcement-form-important" onChange={(e) => setImportant(e.target.checked)} />
                        </label>
                    </div>
                </div>
            </Panel>

            <Panel title={t('clubAnn.form.audience')} hint={opts.access.Scopes === 'groups' ? t('clubAnn.form.coachHint') : t('clubAnn.form.audienceHint')}>
                <div className="formstack">
                    <div className="chips" role="group" aria-label={t('clubAnn.form.scope')}>
                        {scopes.map((s) => (
                            <button key={s} type="button" className={`chip${scope === s ? ' chip--on' : ''}`} aria-pressed={scope === s}
                                data-testid={`announcement-form-scope-${s}`} onClick={() => setScope(s)}>{t(SCOPE_KEY[s])}</button>
                        ))}
                    </div>
                    {scope === 'sections' ? (opts.sections.length === 0 ? <EmptyState>{t('clubAnn.form.noSections')}</EmptyState> : (
                        <div className="chips" role="group" aria-label={t('clubAnn.scope.sections')}>
                            {opts.sections.map((s) => {
                                const on = sectionIDs.includes(s.SectionID);
                                return (
                                    <button key={s.SectionID} type="button" className={`chip${on ? ' chip--on' : ''}`} aria-pressed={on}
                                        data-testid={`announcement-form-section-${String(s.SectionID)}`} onClick={() => setSectionIDs((l) => toggle(l, s.SectionID))}>{s.Sport}</button>
                                );
                            })}
                        </div>
                    )) : null}
                    {scope === 'groups' ? (opts.groups.length === 0 ? <EmptyState>{t('clubAnn.form.noGroups')}</EmptyState> : (
                        <div className="chips" role="group" aria-label={t('clubAnn.scope.groups')}>
                            {opts.groups.map((g) => {
                                const on = groupIDs.includes(g.GroupID);
                                return (
                                    <button key={g.GroupID} type="button" className={`chip${on ? ' chip--on' : ''}`} aria-pressed={on}
                                        data-testid={`announcement-form-group-${String(g.GroupID)}`} onClick={() => setGroupIDs((l) => toggle(l, g.GroupID))}>
                                        {g.Name} <span className="table__muted">({String(g.Members)})</span>
                                    </button>
                                );
                            })}
                        </div>
                    )) : null}
                    <div className="switchlist">
                        {AUDIENCES.filter((k) => k !== 'ToBoard' || opts.access.MayBoard === 1).map((k) => (
                            <label key={k} className="switchrow">
                                <div>
                                    <div className="switchrow__label">{t(AUDIENCE_KEY[k])}</div>
                                    <div className="switchrow__hint">{t(AUDIENCE_HINT_KEY[k])}</div>
                                </div>
                                <input type="checkbox" checked={to[k]} data-testid={`announcement-form-${k}`} onChange={(e) => setTo((x) => ({ ...x, [k]: e.target.checked }))} />
                            </label>
                        ))}
                    </div>
                    {previewError ? <Notice kind="error">{previewError}</Notice> : null}
                    {preview ? (
                        <div className="card" data-testid="announcement-form-preview" data-people={String(preview.People)}>
                            <strong>{t('clubAnn.form.reach', { n: preview.People })}</strong>
                            <div className="table__muted">
                                {t('clubAnn.form.reachHow', {
                                    parents: preview.Parents, helpers: preview.Helpers, players: preview.Players, coaches: preview.Coaches, board: preview.Board,
                                    contacts: preview.Contacts,
                                })}
                            </div>
                            <div className="table__muted">{t('clubAnn.form.reachChannels', { push: preview.Push, mails: preview.Mails, off: preview.MailOff, none: preview.NoEmail })}</div>
                        </div>
                    ) : null}
                    <div className="actionrow">
                        <ActionButton look="btn" label={t('clubAnn.form.send')} pendingLabel={t('clubAnn.form.sending')} testid="announcement-form-send"
                            disabled={blocked !== null} disabledReason={blocked ?? undefined}
                            confirm={{ title: t('clubAnn.form.confirmTitle'), body: t('clubAnn.form.confirmBody', { n: preview?.People ?? 0, mails: preview?.Mails ?? 0 }), okLabel: t('clubAnn.form.send') }}
                            run={async () => {
                                const r = await files.send(clubID, title.trim(), body, audience, picked);
                                if (r.success && r.data) navigate(`/club/announcements/${String(r.data.announcement.AnnouncementID)}`);
                                return r;
                            }} />
                        {blocked ? <span className="table__muted" data-testid="announcement-form-blocked">{blocked}</span> : null}
                    </div>
                </div>
            </Panel>
        </div>
    );
};
