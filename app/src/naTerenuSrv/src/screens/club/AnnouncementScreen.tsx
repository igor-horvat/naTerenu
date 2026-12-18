import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    ANNOUNCEMENT_LIMITS, recipientKinds, useClubAnnouncementsService, type AnnouncementDetail, type AnnouncementSeenBy,
} from '@library/services/clubAnnouncementsService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useAnnouncementsFileService } from '@/services/announcementsFileService';
import { AUDIENCE_KEY, AnnouncementMarks, KIND_KEY, MAIL_KEY, ROLE_KEY, SCOPE_KEY, ViaText } from './announcementsUi';

type SeenFilter = 'all' | 'seen' | 'unseen';
const SEEN_FILTERS: readonly SeenFilter[] = ['all', 'seen', 'unseen'];
const SEEN_FILTER_KEY: Record<SeenFilter, string> = { all: 'clubAnn.seen.filter.all', seen: 'clubAnn.seen.filter.seen', unseen: 'clubAnn.seen.filter.unseen' };

/**
 * One announcement (/club/announcements/:announcementID; PLAN §4.10 steps 3-4; task 19): its text as it is now, the marks
 * (važno, ispravljeno with the time, povučeno), the attachments, who it was for, the texts before each correction, and
 * "TKO JE PROČITAO": who opened it in the app and when; for the others what the mail did ("poslano e-poštom", switched off, no
 * address). Names, how they are in the audience and the children's names only -- never a contact (PLAN §4.9 rule 5). Its
 * author, the president and the secretary may correct it (never silently: the old text stays) or withdraw it.
 */
export const AnnouncementScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { announcementID } = useParams();
    const id = Number(announcementID ?? 0);
    const { club } = useClub();
    const svc = useClubAnnouncementsService();
    const files = useAnnouncementsFileService();
    const [data, setData] = useState<AnnouncementDetail | null>(null);
    const [seen, setSeen] = useState<AnnouncementSeenBy | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<SeenFilter>('all');
    const [editing, setEditing] = useState(false);
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [reason, setReason] = useState('');
    const [note, setNote] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!id) return;
        const r = await svc.get(id);
        if (r.success && r.data) {
            setData(r.data); setError(null);
            if (r.data.my.CanSeeSeen === 1) {
                const s = await svc.seenBy(id);
                setSeen(s.success && s.data ? s.data : null);
            }
        } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('clubAnn.one.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); } },
    ], [t, load], club?.ShortName);

    if (error) return <div className="page"><Notice kind="error">{error}</Notice><Link to="/club/announcements">{t('clubAnn.one.back')}</Link></div>;
    if (!data?.announcement) return <div className="page"><Spinner /></div>;
    const a = data.announcement;
    const people = (seen?.people ?? []).filter((p) => (filter === 'all' ? true : filter === 'seen' ? !!p.SeenAt : !p.SeenAt));
    const canSave = title.trim().length >= ANNOUNCEMENT_LIMITS.titleMin && body.trim().length > 0;

    return (
        <div className="page" data-testid="announcement-screen">
            <div><Link to="/club/announcements" data-testid="announcement-back">← {t('clubAnn.one.back')}</Link></div>
            {note ? <Notice kind="success">{note}</Notice> : null}
            {a.WithdrawnAt ? (
                <Notice kind="warning">
                    <span data-testid="announcement-withdrawn">{t('clubAnn.one.withdrawnBy', { who: a.WithdrawnByName, when: formatDateTime(a.WithdrawnAt) })}</span>
                    {a.WithdrawReason ? ` ${t('clubAnn.one.reason', { reason: a.WithdrawReason })}` : ''}
                </Notice>
            ) : null}
            <Panel title={a.Title} actions={data.my.CanManage === 1 && !editing ? (
                <>
                    <button type="button" className="btn btn--ghost" data-testid="announcement-correct" onClick={() => { setTitle(a.Title); setBody(a.Body); setEditing(true); }}>
                        {t('clubAnn.one.correct')}
                    </button>
                    <ActionButton look="ghost" tone="danger" label={t('clubAnn.one.withdraw')} testid="announcement-withdraw"
                        confirm={{
                            title: t('clubAnn.one.withdrawTitle'),
                            body: (
                                <div className="formstack">
                                    <div>{t('clubAnn.one.withdrawBody')}</div>
                                    <input className="input" value={reason} maxLength={ANNOUNCEMENT_LIMITS.reasonMax} placeholder={t('clubAnn.one.withdrawReason')}
                                        data-testid="announcement-withdraw-reason" onChange={(e) => setReason(e.target.value)} />
                                </div>
                            ),
                            okLabel: t('clubAnn.one.withdraw'),
                        }}
                        run={() => svc.withdraw(id, reason)} onDone={() => { setNote(t('clubAnn.one.withdrawnNote')); void load(); }} />
                </>
            ) : null}>
                <div className="formstack">
                    <div>
                        <AnnouncementMarks important={a.IsImportant} corrected={a.CorrectedAt} withdrawn={a.WithdrawnAt} when={formatDateTime} />
                    </div>
                    {editing ? (
                        <div className="formstack" data-testid="announcement-edit">
                            <Notice kind="info">{t('clubAnn.one.correctNote')}</Notice>
                            <Field label={t('clubAnn.form.titleLabel')} htmlFor="ann-edit-title">
                                <input id="ann-edit-title" className="input" value={title} maxLength={ANNOUNCEMENT_LIMITS.titleMax} data-testid="announcement-edit-title"
                                    onChange={(e) => setTitle(e.target.value.replace(/[\r\n]+/g, ' '))} />
                            </Field>
                            <Field label={t('clubAnn.form.bodyLabel')} htmlFor="ann-edit-body">
                                <textarea id="ann-edit-body" className="input" rows={8} value={body} maxLength={ANNOUNCEMENT_LIMITS.bodyMax} data-testid="announcement-edit-body"
                                    onChange={(e) => setBody(e.target.value)} />
                            </Field>
                            <div className="actionrow">
                                <ActionButton look="btn" label={t('clubAnn.one.saveCorrection')} testid="announcement-edit-save" disabled={!canSave}
                                    run={async () => {
                                        const r = await svc.correct(id, title.trim(), body);
                                        if (r.success && r.data) setNote(r.data.announcement.Changed === 1 ? t('clubAnn.one.correctedNote', { n: r.data.Told }) : t('clubAnn.one.unchanged'));
                                        return r;
                                    }}
                                    onDone={() => { setEditing(false); void load(); }} />
                                <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)}>{t('common.cancel')}</button>
                            </div>
                        </div>
                    ) : (
                        <div className="card" style={{ whiteSpace: 'pre-wrap' }} data-testid="announcement-body">{a.Body}</div>
                    )}
                    <div className="kv">
                        <KV label={t('clubAnn.one.by')}>{a.AuthorName}{ROLE_KEY[a.AuthorRole] ? `, ${t(ROLE_KEY[a.AuthorRole])}` : ''}</KV>
                        <KV label={t('clubAnn.one.sent')}>{formatDateTime(a.SentAt)}</KV>
                        <KV label={t('clubAnn.one.to')}>
                            {data.targets.length > 0 ? data.targets.map((x) => x.Name ?? `#${String(x.RefID)}`).join(', ') : t(SCOPE_KEY[a.Scope])}
                            {' · '}
                            {(['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'] as const).filter((k) => a[k] === 1).map((k) => t(AUDIENCE_KEY[k])).join(', ')}
                        </KV>
                    </div>
                    {data.files.length > 0 ? (
                        <div className="chips" data-testid="announcement-files">
                            {data.files.map((f) => (
                                <button key={f.FileID} type="button" className="chip" data-testid={`announcement-file-${String(f.FileID)}`}
                                    onClick={() => { void files.open(id, f.FileID).then((ok) => { if (!ok) setError(t('errorcode.117863', { ns: 'translation' })); }); }}>
                                    📎 {f.FileName} <span className="table__muted">({Math.max(1, Math.round(f.SizeBytes / 1024))} kB)</span>
                                </button>
                            ))}
                        </div>
                    ) : null}
                </div>
            </Panel>

            {data.edits.length > 0 ? (
                <Panel title={t('clubAnn.one.edits')} count={data.edits.length} hint={t('clubAnn.one.editsHint')}>
                    <div className="formstack" data-testid="announcement-edits">
                        {data.edits.map((e) => (
                            <div key={e.EditID} className="card">
                                <div className="table__muted">{t('clubAnn.one.editBy', { who: e.ByName, when: formatDateTime(e.EditedAt) })}</div>
                                <strong>{e.OldTitle}</strong>
                                <div style={{ whiteSpace: 'pre-wrap' }}>{e.OldBody}</div>
                            </div>
                        ))}
                    </div>
                </Panel>
            ) : null}

            {seen ? (
                <Panel title={t('clubAnn.seen.title')} hint={t('clubAnn.seen.hint')}>
                    <div className="formstack">
                        <div data-testid="announcement-seen-counts">
                            <Badge tone="success">{t('clubAnn.seen.opened', { n: seen.counts.Seen, of: seen.counts.Recipients })}</Badge>{' '}
                            <Badge tone="primary">{t('clubAnn.seen.mailed', { n: seen.counts.Mailed })}</Badge>{' '}
                            {seen.counts.MailOff > 0 ? <><Badge tone="neutral">{t('clubAnn.seen.off', { n: seen.counts.MailOff })}</Badge>{' '}</> : null}
                            {seen.counts.NoEmail > 0 ? <><Badge tone="warning">{t('clubAnn.seen.noEmail', { n: seen.counts.NoEmail })}</Badge>{' '}</> : null}
                            {seen.counts.MailQueued > 0 ? <Badge tone="neutral">{t('clubAnn.seen.queued', { n: seen.counts.MailQueued })}</Badge> : null}
                        </div>
                        <div className="chips" role="group" aria-label={t('clubAnn.seen.title')}>
                            {SEEN_FILTERS.map((f) => (
                                <button key={f} type="button" className={`chip${filter === f ? ' chip--on' : ''}`} aria-pressed={filter === f}
                                    data-testid={`announcement-seen-filter-${f}`} onClick={() => setFilter(f)}>{t(SEEN_FILTER_KEY[f])}</button>
                            ))}
                        </div>
                        {people.length === 0 ? <EmptyState>{t('clubAnn.seen.none')}</EmptyState> : (
                            <table className="table" data-testid="announcement-seen-table">
                                <thead>
                                    <tr>
                                        <th>{t('clubAnn.seen.who')}</th>
                                        <th>{t('clubAnn.seen.as')}</th>
                                        <th>{t('clubAnn.seen.openedCol')}</th>
                                        <th>{t('clubAnn.seen.mailCol')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {people.map((p) => (
                                        <tr key={p.RecipientID} data-testid={`announcement-seen-row-${String(p.RecipientID)}`} data-seen={p.SeenAt ? '1' : '0'}>
                                            <td>{p.Name || t('clubAnn.seen.noName')}{p.Kind === 'contact' ? <span className="table__muted"> · {t('clubAnn.seen.noApp')}</span> : null}</td>
                                            <td>
                                                {recipientKinds(p.Kinds).map((k) => t(KIND_KEY[k])).join(', ')}
                                                <div className="table__muted"><ViaText via={p.Via} /></div>
                                            </td>
                                            <td>{p.SeenAt ? formatDateTime(p.SeenAt) : <span className="table__muted">{p.Kind === 'contact' ? t('common.dash') : t('clubAnn.seen.notYet')}</span>}</td>
                                            <td>{t(MAIL_KEY[p.MailState])}{p.MailedAt ? <div className="table__muted">{formatDateTime(p.MailedAt)}</div> : null}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
