import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMembersService } from '@library/services/membersService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, KV, Notice, Panel, formatDateTime, formatNumber } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import {
    IMPORT_FIELDS, useMembersImportService,
    type ImportBatch, type ImportDryRun, type ImportField, type ImportIssue, type ImportRow, type ImportRowStatus, type ImportUpload,
} from '@/services/membersImportService';
import { isReadOnly } from '@/utils/readOnly';
import { useClubDetail } from './clubUi';
import { formatDay, fullName } from './membersUi';

/**
 * Članovi -> Uvoz (PLAN §3.1 step 7, §4.1 step 3; task 09), for the president and the secretary: the club's Excel or
 * CSV as it is.
 *
 *   1. the file          upload (.xlsx / .csv), or the template to fill in
 *   2. the columns       what the API guessed from the headers (the club's remembered choice first); every one can be changed
 *   3. the check         the dry run: per row new / changed (which fields) / duplicate / wrong (why); a missing group
 *                        can be made here; a row can be ticked off; nothing is written
 *   4. apply             the API checks the kept file once more and writes the rows in one go. NOTHING IS SENT.
 *   the log              the applied imports, with the refused rows as a file
 *
 * This screen sends the mapping and the dry run's fingerprint, never rows: the API decides what a row is.
 */

// Spelled out, so the code scan sees every key.
const FIELD_KEY: Record<ImportField, string> = {
    MemberNo: 'membersImport.field.MemberNo', Name: 'membersImport.field.Name', Surname: 'membersImport.field.Surname', FullName: 'membersImport.field.FullName',
    SurnameName: 'membersImport.field.SurnameName', Oib: 'membersImport.field.Oib', BirthDate: 'membersImport.field.BirthDate', Sex: 'membersImport.field.Sex',
    Address: 'membersImport.field.Address', PostalCode: 'membersImport.field.PostalCode', City: 'membersImport.field.City', JoinedDate: 'membersImport.field.JoinedDate',
    Category: 'membersImport.field.Category', Group: 'membersImport.field.Group', ContactName: 'membersImport.field.ContactName', ContactEmail: 'membersImport.field.ContactEmail',
    ContactPhone: 'membersImport.field.ContactPhone', Contact2Name: 'membersImport.field.Contact2Name', Contact2Email: 'membersImport.field.Contact2Email',
    Contact2Phone: 'membersImport.field.Contact2Phone', Note: 'membersImport.field.Note',
};
/** A changed field's name: the import's fields, plus the name as one (a merged column) and a contact. */
const CHANGE_KEY: Record<string, string> = { ...FIELD_KEY, Contact: 'membersImport.change.Contact' };
const STATUS_KEY: Record<ImportRowStatus, string> = {
    new: 'membersImport.status.new', changed: 'membersImport.status.changed', duplicate: 'membersImport.status.duplicate', wrong: 'membersImport.status.wrong', skipped: 'membersImport.status.skipped',
};
const STATUS_TONE: Record<ImportRowStatus, 'success' | 'warning' | 'neutral' | 'danger'> = {
    new: 'success', changed: 'warning', duplicate: 'neutral', wrong: 'danger', skipped: 'neutral',
};
const REASON_KEY: Record<string, string> = {
    noName: 'membersImport.reason.noName', nameTooLong: 'membersImport.reason.nameTooLong', oibBad: 'membersImport.reason.oibBad', birthBad: 'membersImport.reason.birthBad',
    birthFuture: 'membersImport.reason.birthFuture', joinedBad: 'membersImport.reason.joinedBad', joinedFuture: 'membersImport.reason.joinedFuture',
    joinedBeforeBirth: 'membersImport.reason.joinedBeforeBirth', groupMissing: 'membersImport.reason.groupMissing', memberNoTaken: 'membersImport.reason.memberNoTaken',
    memberNoTwice: 'membersImport.reason.memberNoTwice', memberLeft: 'membersImport.reason.memberLeft', ambiguous: 'membersImport.reason.ambiguous',
    birthYearOnly: 'membersImport.reason.birthYearOnly', joinedYearOnly: 'membersImport.reason.joinedYearOnly', sexUnknown: 'membersImport.reason.sexUnknown',
    categoryUnknown: 'membersImport.reason.categoryUnknown', memberNoBad: 'membersImport.reason.memberNoBad', emailBad: 'membersImport.reason.emailBad',
    phoneBad: 'membersImport.reason.phoneBad', truncated: 'membersImport.reason.truncated', contactsFull: 'membersImport.reason.contactsFull',
};
const FILTERS: ReadonlyArray<ImportRowStatus | 'all' | 'warning'> = ['all', 'new', 'changed', 'duplicate', 'wrong', 'warning'];
const FILTER_KEY: Record<string, string> = {
    all: 'membersImport.filter.all', new: 'membersImport.status.new', changed: 'membersImport.status.changed', duplicate: 'membersImport.status.duplicate',
    wrong: 'membersImport.status.wrong', warning: 'membersImport.filter.warning',
};
const SHOWN_ROWS = 500;

export const MembersImportScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useMembersImportService();
    const members = useMembersService();
    const clubID = club?.ClubID ?? 0;
    const detail = useClubDetail(clubID || null);

    const [log, setLog] = useState<ImportBatch[] | null>(null);
    const [up, setUp] = useState<ImportUpload | null>(null);
    const [mapping, setMapping] = useState<Array<ImportField | ''>>([]);
    const [dry, setDry] = useState<ImportDryRun | null>(null);
    const [skip, setSkip] = useState<number[]>([]);
    const [filter, setFilter] = useState<ImportRowStatus | 'all' | 'warning'>('all');
    const [busy, setBusy] = useState<'upload' | 'check' | 'group' | 'file' | null>(null);
    const [note, setNote] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);
    const [groupSection, setGroupSection] = useState(0);

    const frozen = club?.Status === 'closed' || club?.Status === 'paused';
    const sections = useMemo(() => (detail.data?.sections ?? []).filter((s) => Number(s.Active) === 1), [detail.data]);
    const sectionID = groupSection || sections[0]?.SectionID || 0;

    const reloadLog = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.log(clubID);
        if (r.success && r.data) setLog(r.data.batches);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { setUp(null); setDry(null); setNote(null); void reloadLog(); }, [reloadLog]);

    useHeaderTools(t('membersImport.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void reloadLog(); void detail.reload(); } },
    ], [t, clubID], club?.ShortName);

    const fail = (error: string | undefined): void => setNote({ kind: 'error', text: error ?? t('common.error') });

    const upload = async (file: File | undefined) => {
        if (!file || busy || isReadOnly() || !clubID) return;
        setBusy('upload'); setNote(null); setUp(null); setDry(null); setSkip([]);
        const r = await svc.upload(clubID, file);
        setBusy(null);
        if (r.success && r.data) { setUp(r.data); setMapping(r.data.mapping); } else fail(r.error);
    };

    const check = async (withSkip: number[] = skip) => {
        if (!up || busy) return;
        setBusy('check'); setNote(null);
        const r = await svc.dryRun(up.BatchID, mapping, withSkip);
        setBusy(null);
        if (r.success && r.data) { setDry(r.data); setFilter('all'); } else { setDry(null); fail(r.error); }
    };

    const setField = (col: number, field: ImportField | '') => {
        // A field belongs to one column: picking it here takes it from where it was.
        setMapping((m) => m.map((f, i) => (i === col ? field : (field !== '' && f === field ? '' : f))));
        setDry(null);
    };

    const toggleSkip = (row: number) => {
        const next = skip.includes(row) ? skip.filter((r) => r !== row) : [...skip, row];
        setSkip(next);
        void check(next);
    };

    const makeGroup = async (name: string) => {
        if (!sectionID || busy) return;
        setBusy('group'); setNote(null);
        const r = await members.groupAdd(clubID, { Name: name, SectionID: sectionID });
        setBusy(null);
        if (!r.success) { fail(r.error); return; }
        void detail.reload();
        void check();
    };

    const getFile = async (run: () => Promise<{ success: boolean; error?: string }>) => {
        if (busy) return;
        setBusy('file');
        const r = await run();
        setBusy(null);
        if (!r.success) fail(r.error);
    };

    const nameProblem = useMemo(() => {
        const merged = mapping.includes('FullName') || mapping.includes('SurnameName');
        const split = mapping.includes('Name') || mapping.includes('Surname');
        if (merged && (split || (mapping.includes('FullName') && mapping.includes('SurnameName')))) return t('membersImport.columns.twoNames');
        if (!merged && !mapping.includes('Name')) return t('membersImport.columns.noName');
        return null;
    }, [mapping, t]);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const reason = (i: ImportIssue): string => {
        const text = REASON_KEY[i.key] ? t(REASON_KEY[i.key]) : i.key;
        const about = i.value ? ` (${i.value})` : i.memberNo ? ` (${t('membersImport.memberNo', { no: i.memberNo })})` : '';
        return `${text}${about}${i.row ? ` · ${t('membersImport.row', { row: i.row })}` : ''}`;
    };
    const details = (r: ImportRow): React.ReactNode => {
        if (r.Status === 'wrong') return r.Errors.map(reason).join('; ');
        if (r.Status === 'skipped') return t('membersImport.detail.skipped');
        const warn = r.Warnings.length ? <div className="table__muted">{t('membersImport.detail.warning')}: {r.Warnings.map(reason).join('; ')}</div> : null;
        if (r.Status === 'duplicate') {
            return (
                <>
                    {r.Of?.kind === 'row' ? t('membersImport.detail.sameRow', { row: r.Of.row ?? 0 }) : t('membersImport.detail.sameMember', { no: r.Of?.memberNo ?? r.MemberNo ?? 0 })}
                    {warn}
                </>
            );
        }
        if (r.Status === 'changed') {
            return (
                <>
                    {r.Changes.map((c, i) => (
                        <div key={`${c.field}-${String(i)}`}>
                            <strong>{CHANGE_KEY[c.field] ? t(CHANGE_KEY[c.field]) : c.field}:</strong>{' '}
                            {c.old ? <span className="table__muted">{c.field.endsWith('Date') ? formatDay(c.old) : c.old}</span> : <span className="table__muted">—</span>}
                            {' → '}{c.field.endsWith('Date') ? formatDay(c.new) : c.new}
                        </div>
                    ))}
                    {warn}
                </>
            );
        }
        return warn;
    };

    const counts = dry?.counts ?? null;
    const shown = (dry?.rows ?? []).filter((r) => (filter === 'all' ? true : filter === 'warning' ? r.Warnings.length > 0 && r.Status !== 'wrong' : r.Status === filter));
    const toWrite = (counts?.New ?? 0) + (counts?.Changed ?? 0);

    return (
        <div className="page" data-testid="import-screen">
            {club.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {club.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {note ? <div data-testid="import-note"><Notice kind={note.kind}>{note.text}</Notice></div> : null}

            <Panel title={t('membersImport.file.title')} hint={t('membersImport.file.hint')}>
                <div className="formstack">
                    <div className="actionrow">
                        <label className={`btn${frozen ? ' btn--disabled' : ''}`}>
                            {busy === 'upload' ? t('common.loading') : t('membersImport.file.choose')}
                            <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden
                                data-testid="import-file" disabled={busy !== null || frozen || isReadOnly()}
                                onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
                        </label>
                        <button type="button" className="btn btn--ghost" data-testid="import-template" disabled={busy !== null}
                            onClick={() => { void getFile(() => svc.template(clubID)); }}>
                            {t('membersImport.file.template')}
                        </button>
                        <Link to="/club/members" className="btn btn--ghost">{t('membersImport.backToMembers')}</Link>
                    </div>
                    <p className="panel__hint">{t('membersImport.file.nothingSent')}</p>
                </div>
            </Panel>

            {up ? (
                <Panel title={t('membersImport.columns.title', { file: up.FileName })} hint={t('membersImport.columns.hint', { n: up.Rows })}>
                    <div className="formstack" data-testid="import-columns">
                        <table className="table">
                            <thead><tr><th>{t('membersImport.columns.header')}</th><th>{t('membersImport.columns.sample')}</th><th>{t('membersImport.columns.field')}</th></tr></thead>
                            <tbody>
                                {up.headers.map((h, i) => (
                                    <tr key={`${h}-${String(i)}`}>
                                        <td>
                                            <strong>{h}</strong>
                                            {Number(up.remembered[i]) === 1 ? <> <Badge tone="indigo" title={t('membersImport.columns.rememberedHint')}>{t('membersImport.columns.remembered')}</Badge></> : null}
                                        </td>
                                        <td className="table__muted" style={{ whiteSpace: 'normal' }}>
                                            {up.sample.map((r) => r[i]).filter(Boolean).slice(0, 3).join(' · ') || '—'}
                                        </td>
                                        <td>
                                            <select className="input input--select" value={mapping[i] ?? ''} aria-label={t('membersImport.columns.fieldOf', { header: h })}
                                                data-testid={`import-map-${String(i)}`} disabled={busy !== null}
                                                onChange={(e) => setField(i, e.target.value as ImportField | '')}>
                                                <option value="">{t('membersImport.columns.skip')}</option>
                                                {IMPORT_FIELDS.map((f) => <option key={f} value={f}>{t(FIELD_KEY[f])}</option>)}
                                            </select>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {nameProblem ? <Notice kind="warning">{nameProblem}</Notice> : null}
                        <div className="actionrow">
                            <button type="button" className="btn" data-testid="import-check" disabled={busy !== null || nameProblem !== null || isReadOnly()}
                                onClick={() => { void check(); }}>
                                {busy === 'check' ? t('common.loading') : t('membersImport.columns.check')}
                            </button>
                            <button type="button" className="btn btn--ghost" onClick={() => { setUp(null); setDry(null); }}>{t('common.cancel')}</button>
                        </div>
                        <p className="panel__hint">{t('membersImport.columns.keeps')}</p>
                    </div>
                </Panel>
            ) : null}

            {up && dry && counts ? (
                <Panel title={t('membersImport.check.title')} hint={t('membersImport.check.hint')}>
                    <div className="formstack" data-testid="import-dry">
                        <div className="kv">
                            <KV label={t('membersImport.check.rows')}><span data-testid="import-rows">{formatNumber(counts.Rows)}</span></KV>
                            <KV label={t('membersImport.status.new')}><span data-testid="import-new">{formatNumber(counts.New)}</span></KV>
                            <KV label={t('membersImport.status.changed')}><span data-testid="import-changed">{formatNumber(counts.Changed)}</span></KV>
                            <KV label={t('membersImport.status.duplicate')}><span data-testid="import-duplicate">{formatNumber(counts.Duplicate)}</span></KV>
                            <KV label={t('membersImport.status.wrong')}><span data-testid="import-wrong">{formatNumber(counts.Wrong)}</span></KV>
                            <KV label={t('membersImport.filter.warning')}><span data-testid="import-warnings">{formatNumber(counts.Warnings)}</span></KV>
                            {counts.Skipped > 0 ? <KV label={t('membersImport.status.skipped')}>{formatNumber(counts.Skipped)}</KV> : null}
                        </div>
                        {dry.unmapped.length > 0 ? <p className="panel__hint">{t('membersImport.check.unmapped', { list: dry.unmapped.join(', ') })}</p> : null}

                        {dry.missingGroups.length > 0 ? (
                            <Notice kind="warning">
                                <div data-testid="import-missing-groups">
                                    <p>{t('membersImport.groups.missing')}</p>
                                    {sections.length > 1 ? (
                                        <p>
                                            <label>{t('membersImport.groups.sport')}{' '}
                                                <select className="input input--select" value={sectionID} onChange={(e) => setGroupSection(Number(e.target.value))}>
                                                    {sections.map((s) => <option key={s.SectionID} value={s.SectionID}>{s.Sport}</option>)}
                                                </select>
                                            </label>
                                        </p>
                                    ) : null}
                                    {sections.length === 0 ? <p>{t('membersImport.groups.noSport')} <Link to="/club/settings">{t('menu.settings')}</Link></p> : null}
                                    <div className="actionrow actionrow--tight">
                                        {dry.missingGroups.map((g) => (
                                            <button key={g.Name} type="button" className="btn btn--ghost" data-testid={`import-make-group-${g.Name}`}
                                                disabled={busy !== null || !sectionID || frozen || isReadOnly()} onClick={() => { void makeGroup(g.Name); }}>
                                                {t('membersImport.groups.make', { name: g.Name, n: g.Rows })}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </Notice>
                        ) : null}

                        <div className="chips" role="group" aria-label={t('membersImport.check.title')}>
                            {FILTERS.map((f) => (
                                <button key={f} type="button" className={`chip${filter === f ? ' chip--on' : ''}`} aria-pressed={filter === f}
                                    data-testid={`import-filter-${f}`} onClick={() => setFilter(f)}>
                                    {t(FILTER_KEY[f])}
                                </button>
                            ))}
                        </div>
                        {shown.length === 0 ? <EmptyState>{t('membersImport.check.none')}</EmptyState> : (
                            <table className="table" data-testid="import-table">
                                <thead>
                                    <tr><th>{t('membersImport.col.row')}</th><th>{t('common.status')}</th><th>{t('membersImport.col.member')}</th><th>{t('membersImport.col.birth')}</th>
                                        <th>{t('membersImport.col.what')}</th><th>{t('membersImport.col.skip')}</th></tr>
                                </thead>
                                <tbody>
                                    {shown.slice(0, SHOWN_ROWS).map((r) => (
                                        <tr key={r.Row} data-testid={`import-row-${String(r.Row)}`}>
                                            <td>{r.Row}</td>
                                            <td><Badge tone={STATUS_TONE[r.Status]}>{t(STATUS_KEY[r.Status])}</Badge></td>
                                            <td>
                                                {r.MemberID ? <Link to={`/club/members/${String(r.MemberID)}`} className="table__link">{fullName(r) || '—'}</Link> : (fullName(r) || '—')}
                                                {r.MemberNo ? <span className="table__muted"> · {t('membersImport.memberNo', { no: r.MemberNo })}</span> : null}
                                            </td>
                                            <td>{r.BirthDate ? formatDay(r.BirthDate) : <span className="table__muted">—</span>}</td>
                                            <td style={{ whiteSpace: 'normal' }}>{details(r)}</td>
                                            <td>
                                                {r.Status === 'new' || r.Status === 'changed' || r.Status === 'skipped' ? (
                                                    <input type="checkbox" checked={r.Status === 'skipped'} aria-label={t('membersImport.col.skipRow', { row: r.Row })}
                                                        data-testid={`import-skip-${String(r.Row)}`} disabled={busy !== null} onChange={() => toggleSkip(r.Row)} />
                                                ) : null}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        {shown.length > SHOWN_ROWS ? <p className="panel__hint">{t('membersImport.check.more', { shown: SHOWN_ROWS, n: shown.length })}</p> : null}

                        {toWrite === 0 ? <Notice kind="info">{t('membersImport.check.nothing')}</Notice> : null}
                        <div className="actionrow">
                            <ActionButton
                                label={t('membersImport.apply.button', { n: toWrite })}
                                look="btn"
                                testid="import-apply"
                                disabled={toWrite === 0 || frozen || busy !== null}
                                confirm={{
                                    title: t('membersImport.apply.title'),
                                    body: t('membersImport.apply.body', { n: counts.New, c: counts.Changed, w: counts.Wrong + counts.Duplicate + counts.Skipped }),
                                    okLabel: t('membersImport.apply.ok'),
                                }}
                                run={() => svc.apply(up.BatchID, dry.Fingerprint, skip)}
                                onDone={() => {
                                    setNote({ kind: 'success', text: t('membersImport.apply.done', { n: counts.New, c: counts.Changed }) });
                                    setUp(null); setDry(null); setSkip([]);
                                    void reloadLog();
                                }}
                            />
                            <button type="button" className="btn btn--ghost" onClick={() => { void check(); }} disabled={busy !== null}>{t('membersImport.check.again')}</button>
                        </div>
                        <p className="panel__hint">{t('membersImport.file.nothingSent')}</p>
                    </div>
                </Panel>
            ) : null}

            <Panel title={t('membersImport.log.title')} count={log?.length ?? 0} hint={t('membersImport.log.hint')}>
                {(log?.length ?? 0) === 0 ? <EmptyState>{t('membersImport.log.none')}</EmptyState> : (
                    <table className="table" data-testid="import-log">
                        <thead>
                            <tr><th>{t('membersImport.log.when')}</th><th>{t('membersImport.log.file')}</th><th>{t('membersImport.check.rows')}</th><th>{t('membersImport.status.new')}</th>
                                <th>{t('membersImport.status.changed')}</th><th>{t('membersImport.status.duplicate')}</th><th>{t('membersImport.status.wrong')}</th>
                                <th>{t('membersImport.log.by')}</th><th /></tr>
                        </thead>
                        <tbody>
                            {log?.map((b) => (
                                <tr key={b.BatchID}>
                                    <td>{formatDateTime(b.AppliedAt)}</td><td>{b.FileName || '—'}</td><td>{formatNumber(b.RowsTotal)}</td>
                                    <td>{formatNumber(b.RowsNew)}</td><td>{formatNumber(b.RowsChanged)}</td><td>{formatNumber(b.RowsDuplicate)}</td>
                                    <td>{formatNumber(b.RowsWrong)}</td><td>{b.ByName || '—'}</td>
                                    <td>
                                        {Number(b.RefusedRows) === 0 ? null : Number(b.FileKept) === 1 ? (
                                            <button type="button" className="btn btn--ghost" data-testid={`import-refused-${String(b.BatchID)}`} disabled={busy !== null}
                                                onClick={() => { void getFile(() => svc.refused(b.BatchID)); }}>
                                                {t('membersImport.log.refused', { n: b.RefusedRows })}
                                            </button>
                                        ) : <span className="table__muted">{t('membersImport.log.fileGone')}</span>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Panel>
        </div>
    );
};
