import React from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type {
    AttendVia, FilingKind, RoundReason, SessionStatus, TieRule, VoteAnswer, VoteBody, VoteCategory, VoteFeeRule, VoteMajority, VoteProposalKind,
    VoteQuorum, VoteRollReason, VoteTypeCode, WaitQuorum,
} from '@library/services/votesService';
import { type BadgeTone, formatDateTime } from '@/components/ui';

/**
 * Glasanja in the console (task 80; PLAN §4.25): the key maps (spelled out, so the code scan sees every key), the sub-navigation
 * (Glasanja | Statut), THE NOTICE every vote's screen starts with (the API's own words: a vote of a body whose electronic voting the
 * statute does not provide for is ONLY A CONSULTATION, never called a decision), and the article's words.
 */
export const BODY_KEY: Record<VoteBody, string> = { assembly: 'votes.body.assembly', board: 'votes.body.board', supervisory: 'votes.body.supervisory' };
export const TYPE_KEY: Record<VoteTypeCode, string> = {
    annual_report: 'votes.type.annual_report', financial_report: 'votes.type.financial_report', election: 'votes.type.election',
    statute_change: 'votes.type.statute_change', fee: 'votes.type.fee', other: 'votes.type.other',
};
export const MAJORITY_KEY: Record<VoteMajority, string> = {
    votes_cast: 'votes.majority.votes_cast', present_half: 'votes.majority.present_half', all_half: 'votes.majority.all_half',
    present_two_thirds: 'votes.majority.present_two_thirds', all_two_thirds: 'votes.majority.all_two_thirds',
};
export const QUORUM_KEY: Record<VoteQuorum, string> = {
    none: 'votes.quorum.none', third: 'votes.quorum.third', half: 'votes.quorum.half', two_thirds: 'votes.quorum.two_thirds',
};
export const CATEGORY_KEY: Record<VoteCategory, string> = {
    active: 'votes.category.active', supporting: 'votes.category.supporting', honorary: 'votes.category.honorary', executive: 'votes.category.executive',
};
export const FEE_KEY: Record<VoteFeeRule, string> = { none: 'votes.fee.none', membership: 'votes.fee.membership', any: 'votes.fee.any' };
export const REASON_KEY: Record<VoteRollReason, string> = {
    '': 'votes.reason.none', category: 'votes.reason.category', no_birth_date: 'votes.reason.no_birth_date', minor_under14: 'votes.reason.minor_under14',
    minor_not_allowed: 'votes.reason.minor_not_allowed', minor_no_consent: 'votes.reason.minor_no_consent', fee_unpaid: 'votes.reason.fee_unpaid',
    corrected: 'votes.reason.corrected',
};
export const OBJECTION_KEY: Record<string, string> = {
    open: 'votes.objection.open', accepted: 'votes.objection.accepted', refused: 'votes.objection.refused', withdrawn: 'votes.objection.withdrawn',
};
export const STATUTE_STATUS_KEY: Record<string, string> = {
    draft: 'votes.statute.status.draft', confirmed: 'votes.statute.status.confirmed', replaced: 'votes.statute.status.replaced',
};
export const reasonKey = (r: string): string => REASON_KEY[r as VoteRollReason] ?? REASON_KEY[''];
/** Task 81: a proposal's kind, an answer, the ballot's phase (VoteBallotSets' Phase) with its badge. */
export const KIND_KEY: Record<VoteProposalKind, string> = { yes_no: 'votes.kind.yes_no', choice: 'votes.kind.choice', election: 'votes.kind.election' };
export const ANSWER_KEY: Record<VoteAnswer, string> = { for: 'votes.answer.for', against: 'votes.answer.against', abstain: 'votes.answer.abstain', option: 'votes.answer.option' };
export const PHASE_KEY: Record<string, string> = {
    roll: 'votes.phase.roll', called: 'votes.phase.called', open: 'votes.phase.open', finished: 'votes.phase.finished', cancelled: 'votes.phase.cancelled',
};
/** The call's checks (`@library/utils/voteCall`) in words. */
export const TIMES_KEY: Record<'startRange' | 'notice' | 'endRange', string> = {
    startRange: 'votes.call.times.startRange', notice: 'votes.call.times.notice', endRange: 'votes.call.times.endRange',
};
export const PROBLEM_KEY: Record<string, string> = {
    none: 'votes.call.problem.none', tooMany: 'votes.call.problem.tooMany', title: 'votes.call.problem.title', text: 'votes.call.problem.text',
    choiceOptions: 'votes.call.problem.choiceOptions', candidates: 'votes.call.problem.candidates', seats: 'votes.call.problem.seats',
    option: 'votes.call.problem.option',
};
export const PHASE_TONE: Record<string, BadgeTone> = { roll: 'neutral', called: 'neutral', open: 'primary', finished: 'success', cancelled: 'danger' };

/** Task 82, a session: the statute's tie and wait rules, the session's state, how a member is present, a round's reason, a filing. */
export const TIE_KEY: Record<TieRule, string> = {
    not_adopted: 'votes.session.tie.not_adopted', repeat: 'votes.session.tie.repeat', chair: 'votes.session.tie.chair',
};
export const WAIT_KEY: Record<WaitQuorum, string> = {
    none: 'votes.session.waitQuorum.none', third: 'votes.session.waitQuorum.third', half: 'votes.session.waitQuorum.half',
};
export const SESSION_STATUS_KEY: Record<SessionStatus | 'opened' | 'ended', string> = {
    called: 'votes.session.status.called', opened: 'votes.session.status.opened', ended: 'votes.session.status.ended',
    cancelled: 'votes.session.status.cancelled', postponed: 'votes.session.status.postponed',
};
export const VIA_KEY: Record<AttendVia, string> = { room: 'votes.session.via.room', online: 'votes.session.via.online', proxy: 'votes.session.via.proxy' };
export const METHOD_KEY: Record<'card' | 'hand' | 'self', string> = {
    card: 'votes.session.method.card', hand: 'votes.session.method.hand', self: 'votes.session.method.self',
};
export const ROUND_REASON_KEY: Record<RoundReason, string> = {
    first: 'votes.session.roundReason.first', tie: 'votes.session.roundReason.tie', again: 'votes.session.roundReason.again',
};
export const FILING_KEY: Record<FilingKind, string> = {
    minutes: 'votes.session.filing.minutes', statute: 'votes.session.filing.statute', representatives: 'votes.session.filing.representatives',
};
export const OUTCOME_KEY: Record<'none' | 'not_adopted' | 'repeat' | 'chair', string> = {
    none: 'votes.session.outcome.none', not_adopted: 'votes.session.outcome.not_adopted', repeat: 'votes.session.outcome.repeat', chair: 'votes.session.outcome.chair',
};

/** "1/2027" */
export const voteLabel = (no: unknown, year: unknown): string => `${Number(no ?? 0)}/${Number(year ?? 0)}`;

/** "čl. 12" / "Art. 12"; '' stays '' (the API's articleText). */
export const articleWords = (a: string | null | undefined, lang: 'hr' | 'en'): string => {
    const s = (a ?? '').trim();
    return s ? `${lang === 'en' ? 'Art.' : 'čl.'} ${s}` : '';
};

/** An instant as the console writes it ('—' for none). */
export const when = (iso: string | null | undefined): string => (iso ? formatDateTime(iso) : '—');

const TABS = [
    { to: '/club/votes', end: true, key: 'votes.nav.votes', testid: 'votes-nav-votes' },
    { to: '/club/votes/statute', end: false, key: 'votes.nav.statute', testid: 'votes-nav-statute' },
] as const;
export const VotesNav: React.FC = () => {
    const { t } = useTranslation('srv');
    return (
        <nav className="chips" aria-label={t('menu.votes')} style={{ marginBottom: 12 }}>
            {TABS.map((tab) => (
                <NavLink key={tab.to} to={tab.to} end={tab.end} data-testid={tab.testid}
                    className={({ isActive }) => `chip${isActive ? ' chip--on' : ''}`} style={{ textDecoration: 'none' }}>{t(tab.key)}</NavLink>
            ))}
        </nav>
    );
};

/** THE NOTICE (the API's `Notice`): first on every vote's screen, in a warning box for a consultation, an info box for a binding vote. */
export const VoteNoticeBox: React.FC<{ binding: unknown; text: string; testid?: string }> = ({ binding, text, testid }) => (
    <div className={`notice notice--${Number(binding) === 1 ? 'info' : 'warning'}`} role="note" data-testid={testid ?? 'vote-notice'}>
        <strong>{text}</strong>
    </div>
);
