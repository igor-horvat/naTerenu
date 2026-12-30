import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    CLAIM_FILTERS, MEMBER_CATEGORIES, MISSING_COUNT_KEY, MISSING_KINDS, useMembersService,
    type ClaimFilter, type MemberCategory, type MemberRow, type MembersList, type MemberStatusFilter, type MissingKind,
} from '@library/services/membersService';
import { useHeaderTools } from '@/components/AppShell';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, Field, Notice, Panel } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useMembersFileService } from '@/services/membersFileService';
import { isReadOnly } from '@/utils/readOnly';
import { CLAIM_FILTER_KEY, CLAIM_STATE_KEY, ClaimBadge, guardiansText } from './claimsUi';
import { dayOf, useClubDetail } from './clubUi';
import { MemberForm } from './MemberForm';
import { CATEGORY_KEY, MISSING_COUNT_TEXT, MISSING_KEY, formatDay, fullName, today } from './membersUi';

/**
 * Članovi (PLAN §4.1 step 7, §4.2, §5.12; task 08), for the president and the secretary: the club's member records
 * with search (a name, a member number, or a whole OIB) and filters (a group of the current season, category, current
 * / former / all, what is missing); above the list WHAT IS MISSING as clickable counts (it blocks nothing: a click
 * only sets the filter); "add member"; and THE STATUTORY LIST ("Popis članova") as PDF or Excel for a day, with or
 * without former members. A member's page is /club/members/<id>. Task 10: the column "Povezanost" (not invited /
 * invited / a letter with a code / claimed, with the guardians who claimed), its filter, and the way to Pozivnice and
 * to Zahtjevi roditelja (with the count of open requests).
 *
 * The API sends each role its own columns and audits every export; this screen shows what arrived.
 */
type Open = 'add' | 'export' | null;
const STATUSES: readonly MemberStatusFilter[] = ['active', 'left', 'all'];
// Spelled out, so the code scan sees every key.
const STATUS_KEY: Record<MemberStatusFilter, string> = { active: 'members.status.active', left: 'members.status.left', all: 'members.status.all' };

export const MembersScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useMembersService();
    const files = useMembersFileService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;
    const detail = useClubDetail(clubID || null);

    const [q, setQ] = useState('');
    const [groupID, setGroupID] = useState(0);
    const [category, setCategory] = useState<MemberCategory | ''>('');
    const [status, setStatus] = useState<MemberStatusFilter>('active');
    const [missing, setMissing] = useState<MissingKind | ''>('');
    const [claim, setClaim] = useState<ClaimFilter | ''>('');
    const [openRequests, setOpenRequests] = useState<number | null>(null);
    const [data, setData] = useState<MembersList | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [open, setOpen] = useState<Open>(null);

    // The statutory list.
    const [onDate, setOnDate] = useState(today);
    const [former, setFormer] = useState(false);
    const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);
    const [exportNote, setExportNote] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

    // The current season's active groups: the filter's and a new member's choices.
    const groups = useMemo(() => (detail.data?.groups ?? []).filter((g) => Number(g.IsCurrent) === 1 && Number(g.Active) === 1), [detail.data]);
    const frozen = club?.Status === 'closed' || club?.Status === 'paused';
    const canEdit = !frozen && Number(data?.my?.CanEdit ?? 0) === 1;

    // Only the newest answer counts: a slow search must not overwrite a later one.
    const asked = useRef(0);
    const load = useCallback(async () => {
        if (!clubID) return;
        const mine = ++asked.current;
        setLoading(true);
        const r = await svc.list(clubID, { Search: q.trim(), GroupID: groupID, Category: category, Status: status, Missing: missing, Claim: claim });
        if (mine !== asked.current) return;
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, q, groupID, category, status, missing, claim]);

    // How many requests of guardians wait (the button's count). A refusal here is not this screen's news.
    const loadRequests = useCallback(async () => {
        if (!clubID) { setOpenRequests(null); return; }
        const r = await svc.requestsList(clubID, 'open');
        setOpenRequests(r.success && r.data ? Number(r.data.summary?.Open ?? r.data.requests.length) : null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void loadRequests(); }, [loadRequests]);

    // Search as you type, a beat after the last key.
    useEffect(() => {
        const timer = window.setTimeout(() => { void load(); }, 250);
        return () => window.clearTimeout(timer);
    }, [load]);

    useHeaderTools(t('menu.members'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); void detail.reload(); void loadRequests(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    const pickMissing = (k: MissingKind) => {
        if (missing === k) { setMissing(''); return; }
        // The counts are of CURRENT members, in every group and category: the list must show the same people.
        setMissing(k); setStatus('active'); setGroupID(0); setCategory(''); setClaim(''); setQ('');
    };

    const exportList = async (format: 'pdf' | 'xlsx') => {
        if (!club || exporting || !onDate || onDate > today()) return;
        setExporting(format);
        setExportNote(null);
        const r = await files.exportList(clubID, format, onDate, former, `popis-clanova-${club.Slug}-${onDate}.${format}`);
        setExporting(null);
        setExportNote(r.success
            ? { kind: 'success', text: t('members.export.done', { file: r.data?.FileName ?? '' }) }
            : { kind: 'error', text: r.error ?? t('common.error') });
    };

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const rows = data?.members ?? [];
    const counts = data?.missing ?? null;
    const shownMissing = counts ? MISSING_KINDS.filter((k) => Number(counts[MISSING_COUNT_KEY[k]]) > 0) : [];
    const filtered = Boolean(q.trim() || groupID || category || missing || claim || status !== 'active');
    const keeper = Number(data?.my?.CanEdit ?? 0) === 1;
    const dateBad = !onDate || onDate > today();

    const lacks = (m: MemberRow): string[] => {
        if (m.LeftDate) return [];
        const out: string[] = [];
        if (m.HasOib !== undefined && Number(m.HasOib) !== 1) out.push(t('members.missing.oib'));
        if (m.BirthDate === null) out.push(t('members.missing.birthDate'));
        if (m.JoinedDate === null) out.push(t('members.missing.joined'));
        if (m.HasAddress !== undefined && Number(m.HasAddress) !== 1) out.push(t('members.missing.address'));
        if (!m.GroupIDs) out.push(t('members.missing.group'));
        if (m.HasContact !== undefined && Number(m.HasContact) !== 1) out.push(t('members.missing.contact'));
        return out;
    };

    const columns: Array<Column<MemberRow>> = [
        { key: 'no', header: t('members.col.no'), numeric: true, sortValue: (m) => Number(m.MemberNo), render: (m) => String(m.MemberNo) },
        {
            key: 'name', header: t('members.col.name'), sortValue: (m) => `${m.Surname} ${m.Name}`.trim().toLowerCase(), csvValue: (m) => fullName(m),
            render: (m) => (
                <Link to={`/club/members/${String(m.MemberID)}`} className="table__link" data-testid={`member-${String(m.MemberID)}`} onClick={(e) => e.stopPropagation()}>
                    {fullName(m) || '—'}
                </Link>
            ),
        },
        {
            key: 'birth', header: t('members.col.birthDate'), sortValue: (m) => dayOf(m.BirthDate), csvValue: (m) => dayOf(m.BirthDate),
            render: (m) => (
                <>
                    {formatDay(m.BirthDate)}
                    {Number(m.IsMinor ?? 0) === 1 ? <> <Badge tone="indigo">{t('members.minor')}</Badge></> : null}
                </>
            ),
        },
        {
            key: 'category', header: t('members.col.category'), sortValue: (m) => MEMBER_CATEGORIES.indexOf(m.Category ?? 'active'),
            csvValue: (m) => (m.Category ? t(CATEGORY_KEY[m.Category]) : ''), render: (m) => (m.Category ? t(CATEGORY_KEY[m.Category]) : '—'),
        },
        { key: 'groups', header: t('members.col.groups'), sortValue: (m) => m.Groups ?? '', render: (m) => m.Groups || <span className="table__muted">—</span> },
        { key: 'joined', header: t('members.col.joinedDate'), sortValue: (m) => dayOf(m.JoinedDate), csvValue: (m) => dayOf(m.JoinedDate), render: (m) => formatDay(m.JoinedDate) },
        { key: 'city', header: t('members.col.city'), sortValue: (m) => m.City ?? '', render: (m) => m.City || <span className="table__muted">—</span> },
        {
            key: 'missing', header: t('members.col.missing'), sortValue: (m) => lacks(m).length, csvValue: (m) => lacks(m).join(', '),
            render: (m) => {
                const list = lacks(m);
                return list.length ? <span className="table__muted" style={{ whiteSpace: 'normal' }}>{list.join(', ')}</span> : null;
            },
        },
        // Only the president and the secretary get the state (task 10): no column for anybody else.
        ...(keeper ? [{
            key: 'claim', header: t('claims.col.claim'), sortValue: (m: MemberRow) => m.ClaimState ?? '',
            csvValue: (m: MemberRow) => [m.ClaimState ? t(CLAIM_STATE_KEY[m.ClaimState]) : '', guardiansText(t, m.Guardians)].filter(Boolean).join(': '),
            render: (m: MemberRow) => (
                <>
                    <ClaimBadge state={m.ClaimState} testid={`members-claim-${String(m.MemberID)}`} />
                    {m.Guardians ? <div className="table__muted" style={{ whiteSpace: 'normal' }}>{guardiansText(t, m.Guardians)}</div> : null}
                </>
            ),
        }] : []),
        // task 12: "owes / doesn't" -- all the secretary may know of the fees (the API sends no amount with this list).
        ...(keeper ? [{
            key: 'fees', header: t('fees.membersCol.title'), sortValue: (m: MemberRow) => Number(m.Owes ?? 0),
            csvValue: (m: MemberRow) => (Number(m.Owes) === 1 ? t('fees.membersCol.owes') : ''),
            render: (m: MemberRow) => (Number(m.Owes) === 1
                ? <span data-testid={`members-owes-${String(m.MemberID)}`}><Badge tone="warning">{t('fees.membersCol.owes')}</Badge></span>
                : <span className="table__muted">—</span>),
        }] : []),
        {
            key: 'status', header: t('common.status'), sortValue: (m) => dayOf(m.LeftDate), csvValue: (m) => (m.LeftDate ? `${t('members.former')} ${dayOf(m.LeftDate)}` : t('members.current')),
            render: (m) => (m.LeftDate
                ? <Badge tone="neutral" title={t('members.leftOn', { date: formatDay(m.LeftDate) })}>{t('members.former')}</Badge>
                : <Badge tone="success">{t('members.current')}</Badge>),
        },
    ];

    return (
        <div className="page" data-testid="members-screen">
            {detail.error ? <Notice kind="error">{detail.error}</Notice> : null}
            {club.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {club.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}

            {counts && shownMissing.length > 0 ? (
                <Panel title={t('members.missingTitle')} hint={t('members.missingHint', { n: counts.Members })}>
                    <div className="chips" role="group" aria-label={t('members.missingTitle')} data-testid="members-missing">
                        {shownMissing.map((k) => (
                            <button
                                key={k} type="button" className={`chip${missing === k ? ' chip--on' : ''}`} aria-pressed={missing === k}
                                data-testid={`members-missing-${k}`} onClick={() => pickMissing(k)}
                            >
                                {t(MISSING_COUNT_TEXT[k], { n: counts[MISSING_COUNT_KEY[k]] })}
                            </button>
                        ))}
                    </div>
                </Panel>
            ) : null}

            {open === 'add' ? (
                <Panel title={t('members.add')} hint={t('members.addHint')}>
                    <MemberForm
                        groups={groups}
                        save={(input) => svc.add(clubID, input)}
                        onCancel={() => setOpen(null)}
                        onSaved={(saved) => {
                            setOpen(null);
                            setNote(t('members.added', { no: saved.MemberNo }));
                            void load();
                        }}
                    />
                </Panel>
            ) : null}

            {open === 'export' ? (
                <Panel title={t('members.export.title')} hint={t('members.export.hint')}>
                    <div className="formstack" data-testid="members-export-panel">
                        {exportNote ? <Notice kind={exportNote.kind}>{exportNote.text}</Notice> : null}
                        <div className="formgrid">
                            <Field label={t('members.export.onDate')} htmlFor="ex-date">
                                <input id="ex-date" className="input" type="date" max={today()} value={onDate} data-testid="export-date"
                                    onChange={(e) => { setExportNote(null); setOnDate(e.target.value); }} />
                            </Field>
                        </div>
                        <div className="formrow">
                            <label>
                                <input type="checkbox" checked={former} data-testid="export-former" onChange={(e) => { setExportNote(null); setFormer(e.target.checked); }} />
                                {' '}{t('members.export.former')}
                            </label>
                        </div>
                        {dateBad ? <p className="panel__hint">{t('members.export.badDate')}</p> : null}
                        <div className="actionrow">
                            <button type="button" className="btn" data-testid="export-pdf" disabled={dateBad || exporting !== null} onClick={() => { void exportList('pdf'); }}>
                                {exporting === 'pdf' ? t('common.loading') : t('members.export.pdf')}
                            </button>
                            <button type="button" className="btn" data-testid="export-xlsx" disabled={dateBad || exporting !== null} onClick={() => { void exportList('xlsx'); }}>
                                {exporting === 'xlsx' ? t('common.loading') : t('members.export.xlsx')}
                            </button>
                            <button type="button" className="btn btn--ghost" onClick={() => setOpen(null)}>{t('common.close')}</button>
                        </div>
                        <p className="panel__hint">{t('members.export.fields')}</p>
                        <p className="panel__hint">{t('members.export.audited')}</p>
                    </div>
                </Panel>
            ) : null}

            <Panel
                title={t('members.listTitle')} count={rows.length} hint={t('members.listHint')}
                actions={(
                    <div className="actionrow actionrow--tight">
                        {canEdit ? (
                            <button type="button" className="btn" data-testid="member-add" disabled={isReadOnly()}
                                onClick={() => { setNote(null); setOpen(open === 'add' ? null : 'add'); }}>
                                {t('members.add')}
                            </button>
                        ) : null}
                        {canEdit ? (
                            <Link to="/club/members/import" className="btn btn--ghost" data-testid="members-import">{t('membersImport.button')}</Link>
                        ) : null}
                        {keeper ? (
                            <Link to="/club/members/invites" className="btn btn--ghost" data-testid="members-claim-invites">{t('claims.invitesButton')}</Link>
                        ) : null}
                        {keeper ? (
                            <Link to="/club/members/requests" className="btn btn--ghost" data-testid="members-claim-requests" data-open={openRequests ?? undefined}>
                                {openRequests ? t('claims.requestsButtonN', { n: openRequests }) : t('claims.requestsButton')}
                            </Link>
                        ) : null}
                        {data?.my && Number(data.my.CanEdit) === 1 ? (
                            <button type="button" className="btn btn--ghost" data-testid="members-export"
                                onClick={() => { setExportNote(null); setOpen(open === 'export' ? null : 'export'); }}>
                                {t('members.export.button')}
                            </button>
                        ) : null}
                    </div>
                )}
            >
                <div className="formrow" data-testid="members-filters">
                    <input className="input" type="search" value={q} placeholder={t('members.search')} aria-label={t('members.search')}
                        onChange={(e) => setQ(e.target.value)} data-testid="members-search" />
                    <select className="input input--select" value={groupID} aria-label={t('members.filter.group')} data-testid="members-filter-group"
                        onChange={(e) => setGroupID(Number(e.target.value))}>
                        <option value={0}>{t('members.filter.allGroups')}</option>
                        {groups.map((g) => <option key={g.GroupID} value={g.GroupID}>{g.Name}</option>)}
                    </select>
                    <select className="input input--select" value={category} aria-label={t('members.col.category')} data-testid="members-filter-category"
                        onChange={(e) => setCategory(e.target.value as MemberCategory | '')}>
                        <option value="">{t('members.filter.allCategories')}</option>
                        {MEMBER_CATEGORIES.map((c) => <option key={c} value={c}>{t(CATEGORY_KEY[c])}</option>)}
                    </select>
                    <select className="input input--select" value={status} aria-label={t('common.status')} data-testid="members-filter-status"
                        onChange={(e) => setStatus(e.target.value as MemberStatusFilter)}>
                        {STATUSES.map((s) => <option key={s} value={s}>{t(STATUS_KEY[s])}</option>)}
                    </select>
                    <select className="input input--select" value={missing} aria-label={t('members.filter.missing')} data-testid="members-filter-missing"
                        onChange={(e) => setMissing(e.target.value as MissingKind | '')}>
                        <option value="">{t('members.filter.nothingMissing')}</option>
                        {MISSING_KINDS.map((k) => <option key={k} value={k}>{t(MISSING_KEY[k])}</option>)}
                    </select>
                    {keeper ? (
                        <select className="input input--select" value={claim} aria-label={t('claims.col.claim')} data-testid="members-claim-filter"
                            onChange={(e) => setClaim(e.target.value as ClaimFilter | '')}>
                            <option value="">{t(CLAIM_FILTER_KEY[''])}</option>
                            {CLAIM_FILTERS.map((c) => <option key={c} value={c}>{t(CLAIM_FILTER_KEY[c])}</option>)}
                        </select>
                    ) : null}
                    {filtered ? (
                        <button type="button" className="btn btn--ghost" data-testid="members-filter-clear"
                            onClick={() => { setQ(''); setGroupID(0); setCategory(''); setStatus('active'); setMissing(''); setClaim(''); }}>
                            {t('members.filter.clear')}
                        </button>
                    ) : null}
                </div>
                <div data-testid="members-table">
                    <DataTable
                        columns={columns}
                        rows={rows}
                        rowKey={(m) => m.MemberID}
                        loading={loading}
                        error={error}
                        emptyMessage={filtered ? t('members.noneFound') : t('members.none')}
                        onRowClick={(m) => navigate(`/club/members/${String(m.MemberID)}`)}
                        // No CSV button here on purpose: the members' data leaves the console only as the statutory
                        // list above, which the API audits.
                    />
                </div>
            </Panel>
        </div>
    );
};
