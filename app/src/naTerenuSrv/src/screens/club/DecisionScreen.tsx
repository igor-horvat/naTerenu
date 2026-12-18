import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DECISION_LIMITS, useGlasService, type DecisionDetail } from '@library/services/glasService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useGlasFileService } from '@/services/glasFileService';
import { formatDay } from './membersUi';
import { BODY_KEY, GlasNav, VIS_KEY, replacedWords, replacesWords } from './glasUi';

/**
 * One decision of the register (/club/polls/decisions/:decisionID; task 24): its number, the body, the day and session, the title,
 * the text, who entered it and when, who sees it, THE LINKS BOTH WAYS ("ispravlja odluku 1/2026" / "zamijenjena odlukom 3/2026"),
 * the advising poll, the scans (opened with the session's token) and "Dodajte sken" (append-only). NO EDIT: "Ispravite" and
 * "Stavite izvan snage" open the form of a NEW decision that names this one (the API refuses any edit: 117979).
 */
export const DecisionScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { decisionID } = useParams();
    const id = Number(decisionID ?? 0);
    const { club } = useClub();
    const svc = useGlasService();
    const files = useGlasFileService();
    const [d, setD] = useState<DecisionDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [picked, setPicked] = useState<File[]>([]);

    const load = useCallback(async () => {
        if (!id) return;
        const r = await svc.decision(id);
        if (r.success && r.data) { setD(r.data); setError(null); } else { setD(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(d?.decision ? t('glas.dec.one', { label: d.decision.Label }) : t('glas.dec.title'), [], [t, d], club?.ShortName);

    if (error) return <div className="page"><GlasNav /><Notice kind="error">{error}</Notice></div>;
    if (!d?.decision) return <div className="page"><Spinner /></div>;
    const x = d.decision;
    const writable = d.my.CanEnter === 1 && club?.Status !== 'closed' && club?.Status !== 'paused';
    return (
        <div className="page" data-testid="decision-screen">
            <GlasNav />
            {d.replacedBy ? (
                <Notice kind="warning">
                    <span data-testid="decision-replaced-by">{replacedWords(t, d.replacedBy.ReplaceKind, d.replacedBy.Label)}</span>
                    {d.replacedBy.Visible === 1 ? <> · <Link to={`/club/polls/decisions/${String(d.replacedBy.DecisionID)}`} data-testid="decision-replaced-by-link">{d.replacedBy.Title}</Link></> : null}
                </Notice>
            ) : null}
            <Panel title={`${x.Label} · ${x.Title}`} actions={<Badge tone={x.Visibility === 'members' ? 'primary' : 'neutral'}>{t(VIS_KEY[x.Visibility])}</Badge>}>
                <div className="formstack">
                    <div className="kv">
                        <KV label={t('glas.dec.col.body')}>{t(BODY_KEY[x.Body])}</KV>
                        <KV label={t('glas.dec.col.day')}>{`${formatDay(x.SessionDate)}${x.Session ? ` · ${x.Session}` : ''}`}</KV>
                        <KV label={t('glas.dec.entered')}>{`${x.EnteredByName} · ${formatDateTime(x.EnteredAt)}`}</KV>
                        {d.replaces ? (
                            <KV label={t('glas.dec.col.note')}>
                                <span data-testid="decision-replaces">{replacesWords(t, x.ReplaceKind, d.replaces.Label)}</span>
                                {d.replaces.Visible === 1 ? <> · <Link to={`/club/polls/decisions/${String(d.replaces.DecisionID)}`} data-testid="decision-replaces-link">{d.replaces.Title}</Link></> : null}
                            </KV>
                        ) : null}
                        {d.poll ? (
                            <KV label={t('glas.dec.poll')}>
                                {d.poll.CanOpen === 1 ? <Link to={`/club/polls/${String(d.poll.PollID)}`}>{d.poll.Question}</Link> : d.poll.Question}
                                <span className="table__muted"> · {t('glas.poll.answeredOf', { a: d.poll.Answered, n: d.poll.Recipients })} · {t('glas.notice')}</span>
                            </KV>
                        ) : null}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap' }} data-testid="decision-text">{x.Text}</div>
                </div>
            </Panel>
            <Panel title={t('glas.dec.files')} count={d.files.length} hint={t('glas.dec.filesHint')}>
                <div className="formstack">
                    {d.files.map((f) => (
                        <div key={f.FileID} className="actionrow">
                            <button type="button" className="btn btn--ghost" data-testid={`decision-file-${String(f.FileID)}`} onClick={() => { void files.open(id, f.FileID); }}>📎 {f.FileName}</button>
                            <span className="table__muted">{`${f.AddedByName} · ${formatDateTime(f.AddedAt)}`}</span>
                        </div>
                    ))}
                    {writable ? (
                        <div className="actionrow">
                            <input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" data-testid="decision-add-files"
                                onChange={(e) => setPicked(Array.from(e.target.files ?? []))} />
                            <ActionButton look="btn" label={t('glas.dec.addScan')} testid="decision-add-files-send" disabled={picked.length === 0 || picked.length + d.files.length > DECISION_LIMITS.files}
                                run={async () => { const r = await files.addFiles(id, picked); if (r.success) { setPicked([]); void load(); } return r; }} />
                        </div>
                    ) : null}
                </div>
            </Panel>
            {writable && !d.replacedBy ? (
                <Panel title={t('glas.dec.changeTitle')} hint={t('glas.dec.neverEdited')}>
                    <div className="actionrow">
                        <Link className="btn" to={`/club/polls/decisions/new?replaces=${String(id)}&kind=correction`} data-testid="decision-correct">{t('glas.dec.correct')}</Link>
                        <Link className="btn btn--ghost" to={`/club/polls/decisions/new?replaces=${String(id)}&kind=repeal`} data-testid="decision-repeal">{t('glas.dec.repeal')}</Link>
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
