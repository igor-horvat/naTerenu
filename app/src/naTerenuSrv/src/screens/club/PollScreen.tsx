import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { optionIDsOf, optionPercent, useGlasService, type PollDetail } from '@library/services/glasService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useGlasFileService } from '@/services/glasFileService';
import { AUDIENCE_KEY, ROLE_KEY, SCOPE_KEY, ViaText } from './announcementsUi';
import { GlasNav, POLL_KIND_KEY, PollNotice, PollStateBadge, RESULTS_KEY } from './glasUi';

/**
 * One poll (/club/polls/:pollID; task 24): THE ADVISORY NOTICE, the question, whom it asked, the settings, THE RESULTS (each option's
 * count and share of the answers; the asker and the president / secretary see them all along), "answered n of m", and -- FOR A NAMED
 * POLL ONLY -- who chose what (names, never a contact; an anonymous poll has no such list: the database keeps no link). "Zatvorite
 * anketu" (before its time), the results as Excel (audited), and "Upišite odluku" (the register, with this poll as its advice).
 */
export const PollScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { pollID } = useParams();
    const id = Number(pollID ?? 0);
    const { club } = useClub();
    const svc = useGlasService();
    const files = useGlasFileService();
    const [d, setD] = useState<PollDetail | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!id) return;
        const r = await svc.get(id);
        if (r.success && r.data) { setD(r.data); setError(null); } else { setD(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('glas.poll.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); } },
    ], [t, load], club?.ShortName);

    if (error) return <div className="page"><GlasNav /><Notice kind="error">{error}</Notice></div>;
    if (!d?.poll) return <div className="page"><Spinner /></div>;
    const p = d.poll;
    const answered = d.counts.Answered;
    const label = new Map(d.options.map((o) => [o.OptionID, o.Label]));
    return (
        <div className="page" data-testid="poll-screen">
            <GlasNav />
            <PollNotice />
            <Panel title={p.Question} hint={`${p.AuthorName}${ROLE_KEY[p.AuthorRole] ? ` · ${t(ROLE_KEY[p.AuthorRole])}` : ''} · ${formatDateTime(p.CreatedAt)}`}
                actions={<PollStateBadge closed={p.IsClosed} />}>
                <div className="kv">
                    <KV label={t('glas.col.to')}>{`${d.targets.map((x) => x.Name).filter(Boolean).join(', ') || t(SCOPE_KEY[p.Scope as keyof typeof SCOPE_KEY] ?? 'clubAnn.scope.club')} · ${(['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'] as const).filter((k) => p[k] === 1).map((k) => t(AUDIENCE_KEY[k])).join(', ')}`}</KV>
                    <KV label={t('glas.poll.mode')}>{[p.Anonymous === 1 ? t('glas.mode.anonymous') : t('glas.mode.named'), p.Multiple === 1 ? t('glas.mode.multiple') : t('glas.mode.single')].join(' · ')}</KV>
                    <KV label={t('glas.form.resultsWhen')}>{t(RESULTS_KEY[p.ResultsWhen])}</KV>
                    <KV label={p.IsClosed === 1 ? t('glas.poll.closedAt') : t('glas.col.closes')}>{`${formatDateTime(p.ClosedAt ?? p.ClosesAt)}${p.ClosedByName ? ` · ${p.ClosedByName}` : ''}`}</KV>
                </div>
            </Panel>

            <Panel title={t('glas.poll.results')} hint={t('glas.poll.answeredOf', { a: answered, n: d.counts.Recipients })}>
                <div className="formstack" data-testid="poll-results">
                    {d.my.ResultsVisible !== 1 ? <Notice kind="info">{t('glas.poll.resultsHidden')}</Notice> : null}
                    {d.options.map((o) => {
                        const pct = o.Votes === null ? null : optionPercent(o.Votes, answered);
                        return (
                            <div key={o.OptionID} data-testid={`poll-option-${String(o.OptionID)}`} data-votes={o.Votes === null ? '' : String(o.Votes)}>
                                <div className="actionrow"><strong>{o.Label}</strong><span className="table__muted">{o.Votes === null ? '' : `${String(o.Votes)} · ${pct === null ? '–' : `${String(pct)} %`}`}</span></div>
                                <div style={{ height: 8, background: 'var(--c-surface-2, #eee)', borderRadius: 4 }}>
                                    <div style={{ width: `${String(pct ?? 0)}%`, height: 8, background: 'var(--c-primary)', borderRadius: 4 }} />
                                </div>
                            </div>
                        );
                    })}
                    <PollNotice compact />
                </div>
            </Panel>

            {d.people ? (
                <Panel title={t('glas.poll.people')} count={d.people.length} hint={t('glas.poll.peopleHint')}>
                    <table className="table" data-testid="poll-people">
                        <thead><tr><th>{t('glas.poll.name')}</th><th>{t('glas.poll.as')}</th><th>{t('glas.poll.chose')}</th><th>{t('glas.poll.when')}</th></tr></thead>
                        <tbody>
                            {d.people.map((r) => (
                                <tr key={r.RecipientID} data-testid={`poll-person-${String(r.RecipientID)}`}>
                                    <td>{r.Name}</td>
                                    <td>{r.Kinds.split(',').filter(Boolean).map((k) => (POLL_KIND_KEY[k] ? t(POLL_KIND_KEY[k]) : k)).join(', ')}<div className="table__muted"><ViaText via={r.Via.filter((v) => v.Relation !== 'self')} /></div></td>
                                    <td>{r.AnsweredAt ? optionIDsOf(r.OptionIDs).map((x) => label.get(x) ?? '').join(', ') : <span className="table__muted">{t('glas.poll.notYet')}</span>}</td>
                                    <td>{r.AnsweredAt ? formatDateTime(r.AnsweredAt) : ''}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Panel>
            ) : p.Anonymous === 1 ? <Notice kind="info">{t('glas.poll.anonNoNames')}</Notice> : null}

            {d.my.IsManager === 1 ? (
                <Panel title={t('glas.poll.actions')}>
                    <div className="actionrow">
                        {p.IsClosed !== 1 ? (
                            <ActionButton look="btn" label={t('glas.poll.close')} testid="poll-close"
                                confirm={{ title: t('glas.poll.closeTitle'), body: t('glas.poll.closeBody'), okLabel: t('glas.poll.close') }}
                                run={async () => { const r = await svc.close(id); if (r.success) void load(); return r; }} />
                        ) : null}
                        <ActionButton look="btn" label={t('glas.poll.export')} testid="poll-export" run={() => files.pollResults(id, i18n.language.startsWith('en') ? 'en' : 'hr')} />
                        {p.IsClosed === 1 ? <Link className="btn btn--ghost" to={`/club/polls/decisions/new?poll=${String(id)}`} data-testid="poll-enter-decision">{t('glas.poll.enterDecision')}</Link> : null}
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
