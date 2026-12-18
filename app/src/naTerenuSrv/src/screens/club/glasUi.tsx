import React from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { DecisionBody, DecisionVisibility, ReplaceKind, ResultsWhen } from '@library/services/glasService';
import { Badge } from '@/components/ui';

/**
 * Glas kluba in the console (task 24): the key maps (spelled out, so the code scan sees every key), the sub-navigation (Ankete |
 * Knjiga odluka), THE ADVISORY NOTICE every poll screen shows, and the words of a decision's links.
 */
export const BODY_KEY: Record<DecisionBody, string> = { assembly: 'glas.body.assembly', board: 'glas.body.board', president: 'glas.body.president' };
export const VIS_KEY: Record<DecisionVisibility, string> = { board: 'glas.vis.board', members: 'glas.vis.members' };
export const RESULTS_KEY: Record<ResultsWhen, string> = { answered: 'glas.resultsWhen.answered', closed: 'glas.resultsWhen.closed' };
export const POLL_KIND_KEY: Record<string, string> = {
    parent: 'glas.kind.parent', player: 'glas.kind.player', coach: 'glas.kind.coach', board: 'glas.kind.board',
};
export const REPLACED_KEY: Record<'correction' | 'repeal', string> = { correction: 'glas.dec.replacedBy', repeal: 'glas.dec.repealedBy' };
export const REPLACES_KEY: Record<'correction' | 'repeal', string> = { correction: 'glas.dec.corrects', repeal: 'glas.dec.repeals' };

/** "zamijenjena odlukom 3/2026" -- what the old decision says. */
export const replacedWords = (t: (k: string, o?: Record<string, unknown>) => string, kind: ReplaceKind, label: string): string =>
    (label && kind ? t(REPLACED_KEY[kind], { label }) : '');
/** "ispravlja odluku 1/2026" -- what the new one says. */
export const replacesWords = (t: (k: string, o?: Record<string, unknown>) => string, kind: ReplaceKind, label: string): string =>
    (label && kind ? t(REPLACES_KEY[kind], { label }) : '');

const TABS = [
    { to: '/club/polls', end: true, key: 'glas.nav.polls', testid: 'glas-nav-polls' },
    { to: '/club/polls/decisions', end: false, key: 'glas.nav.decisions', testid: 'glas-nav-decisions' },
] as const;
export const GlasNav: React.FC = () => {
    const { t } = useTranslation('srv');
    return (
        <nav className="chips" aria-label={t('menu.polls')} style={{ marginBottom: 12 }}>
            {TABS.map((tab) => (
                <NavLink key={tab.to} to={tab.to} end={tab.end} data-testid={tab.testid}
                    className={({ isActive }) => `chip${isActive ? ' chip--on' : ''}`} style={{ textDecoration: 'none' }}>{t(tab.key)}</NavLink>
            ))}
        </nav>
    );
};

/** THE ADVISORY NOTICE (PLAN §4.15 "Polls" step 3): on every poll, in its results and in its Excel. */
export const PollNotice: React.FC<{ compact?: boolean }> = ({ compact }) => {
    const { t } = useTranslation('srv');
    return (
        <div className="notice notice--info" role="note" data-testid="poll-notice">
            <strong>{t('glas.notice')}</strong>
            {compact ? null : <div className="table__muted">{t('glas.noticeHint')}</div>}
        </div>
    );
};

export const PollStateBadge: React.FC<{ closed: number }> = ({ closed }) => {
    const { t } = useTranslation('srv');
    return closed === 1 ? <Badge tone="neutral">{t('glas.state.closed')}</Badge> : <Badge tone="success">{t('glas.state.open')}</Badge>;
};

/** A UTC instant -> the value of an <input type="datetime-local"> in the browser's zone, and back. */
export const toLocalInput = (iso: string): string => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    return `${String(d.getFullYear())}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fromLocalInput = (v: string): string => {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString();
};
