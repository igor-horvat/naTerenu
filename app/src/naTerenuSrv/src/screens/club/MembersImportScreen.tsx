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
    MemberNo: 'import.field.MemberNo', Name: 'import.field.Name', Surname: 'import.field.Surname', FullName: 'import.field.FullName',
    SurnameName: 'import.field.SurnameName', Oib: 'import.field.Oib', BirthDate: 'import.field.BirthDate', Sex: 'import.field.Sex',
    Address: 'import.field.Address', PostalCode: 'import.field.PostalCode', City: 'import.field.City', JoinedDate: 'import.field.JoinedDate',
    Category: 'import.field.Category', Group: 'import.field.Group', ContactName: 'import.field.ContactName', ContactEmail: 'import.field.ContactEmail',
    ContactPhone: 'import.field.ContactPhone', Contact2Name: 'import.field.Contact2Name', Contact2Email: 'import.field.Contact2Email',
    Contact2Phone: 'import.field.Contact2Phone', Note: 'import.field.Note',
};
/** A changed field's name: the import's fields, plus the name as one (a merged column) and a contact. */
const CHANGE_KEY: Record<string, string> = { ...FIELD_KEY, Contact: 'import.change.Contact' };
const STATUS_KEY: Record<ImportRowStatus, string> = {
    new: 'import.status.new', changed: 'import.status.changed', duplicate: 'import.status.duplicate', wrong: 'import.status.wrong', skipped: 'import.status.skipped',
};
const STATUS_TONE: Record<ImportRowStatus, 'success' | 'warning' | 'neutral' | 'danger'> = {
    new: 'success', changed: 'warning', duplicate: 'neutral', wrong: 'danger', skipped: 'neutral',
};
const REASON_KEY: Record<string, string> = {
    noName: 'import.reason.noName', nameTooLong: 'import.reason.nameTooLong', oibBad: 'import.reason.oibBad', birthBad: 'import.reason.birthBad',
    birthFuture: 'import.reason.birthFuture', joinedBad: 'import.reason.joinedBad', joinedFuture: 'import.reason.joinedFuture',
    joinedBeforeBirth: 'import.reason.joinedBeforeBirth', groupMissing: 'import.reason.groupMissing', memberNoTaken: 'import.reason.memberNoTaken',
    memberNoTwice: 'import.reason.memberNoTwice', memberLeft: 'import.reason.memberLeft', ambiguous: 'import.reason.ambiguous',
    birthYearOnly: 'import.reason.birthYearOnly', joinedYearOnly: 'import.reason.joinedYearOnly', sexUnknown: 'import.reason.sexUnknown',
    categoryUnknown: 'import.reason.categoryUnknown', memberNoBad: 'import.reason.memberNoBad', emailBad: 'import.reason.emailBad',
    phoneBad: 'import.reason.phoneBad', truncated: 'import.reason.truncated', contactsFull: 'import.reason.contactsFull',
};
const FILTERS: ReadonlyArray<ImportRowStatus | 'all' | 'warning'> = ['all', 'new', 'changed', 'duplicate', 'wrong', 'warning'];
const FILTER_KEY: Record<string, string> = {
    all: 'import.filter.all', new: 'import.status.new', changed: 'import.status.changed', duplicate: 'import.status.duplicate',
    wrong: 'import.status.wrong', warning: 'import.filter.warning',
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

    useHeaderTools(t('import.title'), [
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
        if (merged && (split || (mapping.includes('FullName') && mapping.includes('SurnameName')))) return t('import.columns.twoNames');
        if (!merged && !mapping.includes('Name')) return t('import.columns.noName');
        return null;
    }, [mapping, t]);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const reason = (i: ImportIssue): string => {
        const text = REASON_KEY[i.key] ? t(REASON_KEY[i.key]) : i.key;
        const about = i.value ? ` (${i.value})` : i.memberNo ? ` (${t('import.memberNo', { no: i.memberNo })})` : '';
        return `${text}${about}${i.row ? ` · ${t('import.row', { row: i.row })}` : ''}`;
    };
    const details = (r: ImportRow): React.ReactNode => {
        if (r.Status === 'wrong') return r.Errors.map(reason).join('; ');
        if (r.Status === 'skipped') return t('import.detail.skipped');
        const warn = r.Warnings.length ? <div className="table__muted">{t('import.detail.warning')}: {r.Warnings.map(reason).join('; ')}</div> : null;
        if (r.Status === 'duplicate') {
            return (
                <>
                    {r.Of?.kind === 'row' ? t('import.detail.sameRow', { row: r.Of.row ?? 0 }) : t('import.detail.sameMember', { no: r.Of?.memberNo ?? r.MemberNo ?? 0 })}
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

            <Panel title={t('import.file.title')} hint={t('import.file.hint')}>
                <div className="formstack">
                    <div className="actionrow">
                        <label className={`btn${frozen ? ' btn--disabled' : ''}`}>
                            {busy === 'upload' ? t('common.loading') : t('import.file.choose')}
                            <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden
                                data-testid="import-file" disabled={busy !== null || frozen || isReadOnly()}
                                onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
                        </label>
                        <button type="button" className="btn btn--ghost" data-testid="import-template" disabled={busy !== null}
                            onClick={() => { void getFile(() => svc.template(clubID)); }}>
                            {t('import.file.template')}
                        </button>
                        <Link to="/club/members" className="btn btn--ghost">{t('import.backToMembers')}</Link>
                    </div>
                    <p className="panel__hint">{t('import.file.nothingSent')}</p>
                </div>
            </Panel>

            {up ? (
                <Panel title={t('import.columns.title', { file: up.FileName })} hint={t('import.columns.hint', { n: up.Rows })}>
                    <div className="formstack" data-testid="import-columns">
                        <table className="table">
                            <thead><tr><th>{t('import.columns.header')}</th><th>{t('import.columns.sample')}</th><th>{t('import.columns.field')}</th></tr></thead>
                            <tbody>
                                {up.headers.map((h, i) => (
                                    <tr key={`${h}-${String(i)}`}>
                                        <td>
                                            <strong>{h}</strong>
                                            {Number(up.remembered[i]) === 1 ? <> <Badge tone="indigo" title={t('import.columns.rememberedHint')}>{t('import.columns.remembered')}</Badge></> : null}
                                        </td>
                                        <td className="table__muted" style={{ whiteSpace: 'normal' }}>
                                            {up.sample.map((r) => r[i]).filter(Boolean).slice(0, 3).join(' · ') || '—'}
                                        </td>
                                        <td>
                                            <select className="input input--select" value={mapping[i] ?? ''} aria-label={t('import.columns.fieldOf', { header: h })}
                                                data-testid={`import-map-${String(i)}`} disabled={busy !== null}
                                                onChange={(e) => setField(i, e.target.value as ImportField | '')}>
                                                <option value="">{t('import.columns.skip')}</option>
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
                                {busy === 'check' ? t('common.loading') : t('import.columns.check')}
                            </button>
                            <button type="button" className="btn btn--ghost" onClick={() => { setUp(null); setDry(null); }}>{t('common.cancel')}</button>
                        </div>
                        <p className="panel__hint">{t('import.columns.keeps')}</p>
                    </div>
                </Panel>
            ) : null}

            {up && dry && counts ? (
                <Panel title={t('import.check.title')} hint={t('import.check.hint')}>
                    <div className="formstack" data-testid="import-dry">
                        <div className="kv">
                            <KV label={t('import.check.rows')}><span data-testid="import-rows">{formatNumber(counts.Rows)}</span></KV>
                            <KV label={t('import.status.new')}><span data-testid="import-new">{formatNumber(counts.New)}</span></KV>
                            <KV label={t('import.status.changed')}><span data-testid="import-changed">{formatNumber(counts.Changed)}</span></KV>
                            <KV label={t('import.status.duplicate')}><span data-testid="import-duplicate">{formatNumber(counts.Duplicate)}</span></KV>
                            <KV label={t('import.status.wrong')}><span data-testid="import-wrong">{formatNumber(counts.Wrong)}</span></KV>
                            <KV label={t('import.filter.warning')}><span data-testid="import-warnings">{formatNumber(counts.Warnings)}</span></KV>
                            {counts.Skipped > 0 ? <KV label={t('import.status.skipped')}>{formatNumber(counts.Skipped)}</KV> : null}
                        </div>
                        {dry.unmapped.length > 0 ? <p className="panel__hint">{t('import.check.unmapped', { list: dry.unmapped.join(', ') })}</p> : null}

                        {dry.missingGroups.length > 0 ? (
                            <Notice kind="warning">
                                <div data-testid="import-missing-groups">
                                    <p>{t('import.groups.missing')}</p>
                                    {sections.length > 1 ? (
                                        <p>
                                            <label>{t('import.groups.sport')}{' '}
                                                <select className="input input--select" value={sectionID} onChange={(e) => setGroupSection(Number(e.target.value))}>
                                                    {sections.map((s) => <option key={s.SectionID} value={s.SectionID}>{s.Sport}</option>)}
                                                </select>
                                            </label>
                                        </p>
                                    ) : null}
                                    {sections.length === 0 ? <p>{t('import.groups.noSport')} <Link to="/club/settings">{t('menu.settings')}</Link></p> : null}
                                    <div className="actionrow actionrow--tight">
                                        {dry.missingGroups.map((g) => (
                                            <button key={g.Name} type="button" className="btn btn--ghost" data-testid={`import-make-group-${g.Name}`}
                                                disabled={busy !== null || !sectionID || frozen || isReadOnly()} onClick={() => { void makeGroup(g.Name); }}>
                                                {t('import.groups.make', { name: g.Name, n: g.Rows })}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </Notice>
                        ) : null}

                        <div className="chips" role="group" aria-label={t('import.check.title')}>
                            {FILTERS.map((f) => (
                                <button key={f} type="button" className={`chip${filter === f ? ' chip--on' : ''}`} aria-pressed={filter === f}
                                    data-testid={`import-filter-${f}`} onClick={() => setFilter(f)}>
                                    {t(FILTER_KEY[f])}
                                </button>
                            ))}
                        </div>
                        {shown.length === 0 ? <EmptyState>{t('import.check.none')}</EmptyState> : (
                            <table className="table" data-testid="import-table">
                                <thead>
                                    <tr><th>{t('import.col.row')}</th><th>{t('common.status')}</th><th>{t('import.col.member')}</th><th>{t('import.col.birth')}</th>
                                        <th>{t('import.col.what')}</th><th>{t('import.col.skip')}</th></tr>
                                </thead>
                                <tbody>
                                    {shown.slice(0, SHOWN_ROWS).map((r) => (
                                        <tr key={r.Row} data-testid={`import-row-${String(r.Row)}`}>
                                            <td>{r.Row}</td>
                                            <td><Badge tone={STATUS_TONE[r.Status]}>{t(STATUS_KEY[r.Status])}</Badge></td>
                                            <td>
                                                {r.MemberID ? <Link to={`/club/members/${String(r.MemberID)}`} className="table__link">{fullName(r) || '—'}</Link> : (fullName(r) || '—')}
                                                {r.MemberNo ? <span className="table__muted"> · {t('import.memberNo', { no: r.MemberNo })}</span> : null}
                                            </td>
                                            <td>{r.BirthDate ? formatDay(r.BirthDate) : <span className="table__muted">—</span>}</td>
                                            <td style={{ whiteSpace: 'normal' }}>{details(r)}</td>
                                            <td>
                                                {r.Status === 'new' || r.Status === 'changed' || r.Status === 'skipped' ? (
                                                    <input type="checkbox" checked={r.Status === 'skipped'} aria-label={t('import.col.skipRow', { row: r.Row })}
                                                        data-testid={`import-skip-${String(r.Row)}`} disabled={busy !== null} onChange={() => toggleSkip(r.Row)} />
                                                ) : null}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        {shown.length > SHOWN_ROWS ? <p className="panel__hint">{t('import.check.more', { shown: SHOWN_ROWS, n: shown.length })}</p> : null}

                        {toWrite === 0 ? <Notice kind="info">{t('import.check.nothing')}</Notice> : null}
                        <div className="actionrow">
                            <ActionButton
                                label={t('import.apply.button', { n: toWrite })}
                                look="btn"
                                testid="import-apply"
                                disabled={toWrite === 0 || frozen || busy !== null}
                                confirm={{
                                    title: t('import.apply.title'),
                                    body: t('import.apply.body', { n: counts.New, c: counts.Changed, w: counts.Wrong + counts.Duplicate + counts.Skipped }),
                                    okLabel: t('import.apply.ok'),
                                }}
                                run={() => svc.apply(up.BatchID, dry.Fingerprint, skip)}
                                onDone={() => {
                                    setNote({ kind: 'success', text: t('import.apply.done', { n: counts.New, c: counts.Changed }) });
                                    setUp(null); setDry(null); setSkip([]);
                                    void reloadLog();
                                }}
                            />
                            <button type="button" className="btn btn--ghost" onClick={() => { void check(); }} disabled={busy !== null}>{t('import.check.again')}</button>
                        </div>
                        <p className="panel__hint">{t('import.file.nothingSent')}</p>
                    </div>
                </Panel>
            ) : null}

            <Panel title={t('import.log.title')} count={log?.length ?? 0} hint={t('import.log.hint')}>
                {(log?.length ?? 0) === 0 ? <EmptyState>{t('import.log.none')}</EmptyState> : (
                    <table className="table" data-testid="import-log">
                        <thead>
                            <tr><th>{t('import.log.when')}</th><th>{t('import.log.file')}</th><th>{t('import.check.rows')}</th><th>{t('import.status.new')}</th>
                                <th>{t('import.status.changed')}</th><th>{t('import.status.duplicate')}</th><th>{t('import.status.wrong')}</th>
                                <th>{t('import.log.by')}</th><th /></tr>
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
                                                {t('import.log.refused', { n: b.RefusedRows })}
                                            </button>
                                        ) : <span className="table__muted">{t('import.log.fileGone')}</span>}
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
