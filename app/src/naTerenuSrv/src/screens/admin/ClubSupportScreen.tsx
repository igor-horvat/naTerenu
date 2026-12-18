import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { formatBytes } from '@library/services/clubExitService';
import { formatEur } from '@library/services/feesService';
import { EmptyState, KV, Notice, Panel, Spinner, formatDate, formatDateTime } from '@/components/ui';
import { useClubsAdminService, type ClubSupportView } from '@/services/clubsAdminService';

type Row = Record<string, string | number | null>;
type Kind = 'text' | 'date' | 'datetime' | 'eur' | 'bool' | 'bytes' | 'category';

/** One read-only table: the columns by key, each with its label and kind. No CSV, no export: the view is for looking. */
function Table({ rows, cols, testid }: { rows: Row[]; cols: Array<[string, string, Kind?]>; testid: string }) {
    const { t } = useTranslation('srv');
    if (!rows.length) return <EmptyState>{t('clubSupport.none')}</EmptyState>;
    const cell = (v: string | number | null, kind: Kind = 'text'): React.ReactNode => {
        if (v === null || v === undefined || v === '') return '—';
        switch (kind) {
            case 'date': return formatDate(v);
            case 'datetime': return formatDateTime(v);
            case 'eur': return formatEur(Number(v));
            case 'bool': return Number(v) === 1 ? t('clubSupport.yes') : t('clubSupport.no');
            case 'bytes': return formatBytes(Number(v));
            case 'category': return t(`members.category.${String(v)}`, { defaultValue: String(v) });
            default: return String(v);
        }
    };
    return (
        <table className="table" data-testid={testid}>
            <thead><tr>{cols.map(([k, label]) => <th key={k}>{t(label)}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>{cols.map(([k, , kind]) => <td key={k}>{cell(r[k], kind)}</td>)}</tr>)}</tbody>
        </table>
    );
}

/**
 * OUR ADMIN'S SUPPORT VIEW OF A CLUB (/admin/clubs/:clubID/support; PLAN §2.1 "a read-only support view of a club hides them"; task 26):
 * what the club's board would see, to help it -- READ ONLY (no button changes anything, no table downloads), EVERY OPENING AN AUDIT ROW
 * (club.support-view), and WITHOUT health data, criminal-record data, chat texts and OIBs: the API does not send them (the chat is
 * counts only, a member is "has an OIB" only, no member's contact or address), so this screen could not show them if it tried.
 */
export const ClubSupportScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { clubID: raw } = useParams();
    const clubID = Number(raw);
    const svc = useClubsAdminService();
    const [data, setData] = useState<ClubSupportView | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        if (!Number.isInteger(clubID) || clubID <= 0) return;
        void svc.clubSupport(clubID).then((r) => {
            if (r.success && r.data) { setData(r.data); setError(null); } else setError(r.error ?? t('clubSupport.failed'));
        });
        // opened once per visit: each opening is an audit row
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);

    if (error) return <div className="page"><Notice kind="error">{error}</Notice></div>;
    if (!data) return <Spinner />;
    const c = data.club ?? {};
    const n = data.counts ?? {};
    return (
        <div className="page" data-testid="club-support">
            <p><Link to={`/admin/clubs/${String(clubID)}`}>← {t('clubSupport.back')}</Link></p>
            <Notice kind="info">{t('clubSupport.banner')}</Notice>
            <Panel title={`${String(c['ShortName'] ?? '')} · ${t(`clubStatus.${String(c['Status'] ?? '')}`, { defaultValue: String(c['Status'] ?? '') })}`}>
                <div className="kv">
                    <KV label={t('clubSupport.legalName')}>{String(c['LegalName'] ?? '')}</KV>
                    <KV label={t('clubSupport.clubOib')}><span className="mono">{String(c['ClubOib'] ?? '')}</span></KV>
                    <KV label={t('clubSupport.city')}>{String(c['City'] ?? '')}</KV>
                    <KV label={t('clubSupport.statusAt')}>{formatDateTime(c['StatusAt'])}</KV>
                </div>
                <div className="kv" data-testid="club-support-counts">
                    {(['MembersNow', 'MembersLeft', 'MembersWithoutOib', 'Roles', 'ChargesOpen', 'Payments', 'Statements', 'TreasuryEntries', 'Events', 'AttendanceSheets',
                        'Announcements', 'Polls', 'Decisions', 'ConsentRows'] as const).map((k) => <KV key={k} label={t(`clubSupport.count.${k}`)}>{String(n[k] ?? 0)}</KV>)}
                </div>
            </Panel>
            <Panel title={t('clubSupport.roles')} count={data.roles.length}>
                <Table rows={data.roles} testid="support-roles" cols={[['Person', 'clubSupport.col.person'], ['Role', 'clubSupport.col.role'], ['FromDate', 'clubSupport.col.from', 'date'], ['Groups', 'clubSupport.col.groups']]} />
            </Panel>
            <Panel title={t('clubSupport.groups')} count={data.groups.length}>
                <Table rows={data.groups} testid="support-groups" cols={[['Season', 'clubSupport.col.season'], ['GroupName', 'clubSupport.col.group'], ['Active', 'clubSupport.col.active', 'bool'], ['MembersNow', 'clubSupport.col.membersNow']]} />
            </Panel>
            <Panel title={t('clubSupport.members')} count={data.members.length} hint={t('clubSupport.membersHint')}>
                <Table rows={data.members} testid="support-members" cols={[['MemberNo', 'clubSupport.col.no'], ['Name', 'clubSupport.col.name'], ['Surname', 'clubSupport.col.surname'],
                    ['BirthYear', 'clubSupport.col.birthYear'], ['Category', 'clubSupport.col.category', 'category'], ['GroupsNow', 'clubSupport.col.groups'], ['JoinedDate', 'clubSupport.col.joined', 'date'],
                    ['LeftDate', 'clubSupport.col.left', 'date'], ['HasOib', 'clubSupport.col.hasOib', 'bool'], ['Claimed', 'clubSupport.col.claimed', 'bool']]} />
            </Panel>
            <Panel title={t('clubSupport.fees')}>
                <Table rows={data.feePlans} testid="support-plans" cols={[['PlanNo', 'clubSupport.col.no'], ['Name', 'clubSupport.col.name'], ['AmountCents', 'clubSupport.col.amount', 'eur'], ['Rhythm', 'clubSupport.col.rhythm'], ['Active', 'clubSupport.col.active', 'bool']]} />
                <Table rows={data.chargeRuns} testid="support-runs" cols={[['Period', 'clubSupport.col.period'], ['Status', 'clubSupport.col.status'], ['Lines', 'clubSupport.col.lines'], ['TotalCents', 'clubSupport.col.amount', 'eur'], ['IssuedAt', 'clubSupport.col.issued', 'datetime']]} />
                <Table rows={data.chargesByStatus} testid="support-charges" cols={[['Status', 'clubSupport.col.status'], ['Charges', 'clubSupport.col.count'], ['AmountCents', 'clubSupport.col.amount', 'eur'], ['PaidCents', 'clubSupport.col.paid', 'eur']]} />
            </Panel>
            <Panel title={t('clubSupport.payments')} count={data.payments.length}>
                <Table rows={data.payments} testid="support-payments" cols={[['PaidOn', 'clubSupport.col.day', 'date'], ['Method', 'clubSupport.col.method'], ['AmountCents', 'clubSupport.col.amount', 'eur'], ['Status', 'clubSupport.col.status'], ['MemberNo', 'clubSupport.col.no'], ['Member', 'clubSupport.col.member']]} />
            </Panel>
            <Panel title={t('clubSupport.statements')} count={data.statements.length}>
                <Table rows={data.statements} testid="support-statements" cols={[['FileName', 'clubSupport.col.file'], ['FromDate', 'clubSupport.col.from', 'date'], ['ToDate', 'clubSupport.col.to', 'date'], ['LinesInFile', 'clubSupport.col.lines'], ['Matched', 'clubSupport.col.matched'], ['Open', 'clubSupport.col.open'], ['ImportedAt', 'clubSupport.col.imported', 'datetime']]} />
            </Panel>
            <Panel title={t('clubSupport.week')}>
                <Table rows={data.events} testid="support-events" cols={[['Kind', 'clubSupport.col.kind'], ['Title', 'clubSupport.col.title'], ['Groups', 'clubSupport.col.groups'], ['StartLocal', 'clubSupport.col.start'], ['RepeatUntil', 'clubSupport.col.until', 'date'], ['Cancelled', 'clubSupport.col.cancelled', 'bool']]} />
                <Table rows={data.attendance} testid="support-attendance" cols={[['GroupName', 'clubSupport.col.group'], ['Sheets30', 'clubSupport.col.sheets30'], ['Present30', 'clubSupport.col.present30']]} />
            </Panel>
            <Panel title={t('clubSupport.chat')} hint={t('clubSupport.chatHint')}>
                <div className="kv" data-testid="support-chat">
                    {(['Conversations', 'Members', 'Messages'] as const).map((k) => <KV key={k} label={t(`clubSupport.chatCount.${k}`)}>{String((data.chat ?? {})[k] ?? 0)}</KV>)}
                    <KV label={t('clubSupport.chatCount.LastMessageAt')}>{formatDateTime((data.chat ?? {})['LastMessageAt'])}</KV>
                </div>
            </Panel>
            <Panel title={t('clubSupport.voice')}>
                <Table rows={data.announcements} testid="support-announcements" cols={[['Title', 'clubSupport.col.title'], ['Scope', 'clubSupport.col.scope'], ['IsImportant', 'clubSupport.col.important', 'bool'], ['SentAt', 'clubSupport.col.sent', 'datetime'], ['RecipientCount', 'clubSupport.col.recipients'], ['SeenCount', 'clubSupport.col.seen'], ['Withdrawn', 'clubSupport.col.withdrawn', 'bool']]} />
                <Table rows={data.polls} testid="support-polls" cols={[['Question', 'clubSupport.col.question'], ['Anonymous', 'clubSupport.col.anonymous', 'bool'], ['CreatedAt', 'clubSupport.col.created', 'datetime'], ['ClosedAt', 'clubSupport.col.closed', 'datetime'], ['RecipientCount', 'clubSupport.col.recipients']]} />
                <Table rows={data.decisions} testid="support-decisions" cols={[['Number', 'clubSupport.col.no'], ['DecisionBody', 'clubSupport.col.body'], ['SessionDate', 'clubSupport.col.day', 'date'], ['Title', 'clubSupport.col.title'], ['Visibility', 'clubSupport.col.visibility']]} />
            </Panel>
            <Panel title={t('clubSupport.papers')}>
                <Table rows={data.consents} testid="support-consents" cols={[['Purpose', 'clubSupport.col.purpose'], ['GivenRows', 'clubSupport.col.given'], ['RefusedRows', 'clubSupport.col.refused']]} />
                <Table rows={data.imports} testid="support-imports" cols={[['BatchID', 'clubSupport.col.no'], ['Status', 'clubSupport.col.status'], ['RowsTotal', 'clubSupport.col.lines'], ['RowsNew', 'clubSupport.col.new'], ['RowsWrong', 'clubSupport.col.wrong'], ['AppliedAt', 'clubSupport.col.applied', 'datetime']]} />
                <Table rows={data.exports} testid="support-exports" cols={[['ExportID', 'clubSupport.col.no'], ['Kind', 'clubSupport.col.kind'], ['Status', 'clubSupport.col.status'], ['RequestedAt', 'clubSupport.col.requested', 'datetime'], ['SizeBytes', 'clubSupport.col.size', 'bytes'], ['Downloads', 'clubSupport.col.downloads']]} />
            </Panel>
        </div>
    );
};
