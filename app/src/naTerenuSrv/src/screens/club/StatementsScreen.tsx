import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useStatementsService, type CsvField, type CsvMapping, type StatementImportAnswer, type StatementsAnswer } from '@library/services/statementsService';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, Stat, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useStatementsFileService } from '@/services/statementsFileService';
import { isReadOnly } from '@/utils/readOnly';
import { money } from './feesUi';
import { formatDay } from './membersUi';
import { CSV_FIELD_KEY, StatementsNav, ibanSpaced } from './statementsUi';

/**
 * IZVADCI I UPLATE (/club/statements; PLAN §4.5 steps 1, 2 and 7; task 14), for the treasurer and the president:
 *   * IMPORT a statement: camt.053 (it names its account) or the bank's CSV / Excel export (pick the account; the first
 *     time a bank's header is seen, CONFIRM ITS COLUMNS -- the guess is offered, the choice is remembered for that bank);
 *     the answer says how many lines came, how many were PAID WITH NO CLICK, suggested, unmatched; the same file again
 *     adds nothing;
 *   * THE STATEMENTS with their lines by status and THE BALANCE CHECK (opening + lines = closing) and a GAP warning when a
 *     statement seems to be missing before one;
 *   * the accounts with their last statement.
 * The API parses the file, matches the lines and decides who may.
 */
export const StatementsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const navigate = useNavigate();
    const svc = useStatementsService();
    const files = useStatementsFileService();
    const clubID = club?.ClubID ?? 0;

    const [data, setData] = useState<StatementsAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [file, setFile] = useState<File | null>(null);
    const [account, setAccount] = useState(0);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<StatementImportAnswer | null>(null);
    const [mapping, setMapping] = useState<CsvMapping>({});
    const [headerRow, setHeaderRow] = useState(-1);
    const fileInput = useRef<HTMLInputElement | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.list(clubID);
        setLoading(false);
        if (r.success && r.data) {
            setData(r.data); setError(null);
            const active = r.data.accounts.filter((a) => Number(a.Active) === 1);
            setAccount((cur) => cur || (active.find((a) => Number(a.IsDefault) === 1) ?? active[0])?.BankAccountID || 0);
        } else { setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('statements.title'), [
        { id: 'payments', label: t('statements.nav.payments'), icon: '€', onClick: () => navigate('/club/statements/payments') },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t]);

    const send = async (withMapping: boolean) => {
        if (!file) { setError(t('statements.import.pickFile')); return; }
        setBusy(true); setError(null);
        const r = await files.importFile(clubID, file, account || null, withMapping ? mapping : undefined, withMapping ? headerRow : undefined);
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('common.error')); return; }
        setResult(r.data);
        if (r.data.NeedsMapping) {
            setMapping(r.data.mapping ?? {});
            setHeaderRow(r.data.HeaderRow ?? -1);
            return;
        }
        setFile(null);
        if (fileInput.current) fileInput.current.value = '';
        void load();
    };
    const columnOf = (col: number): CsvField | '' => (Object.entries(mapping).find(([, c]) => c === col)?.[0] as CsvField | undefined) ?? '';
    const setColumn = (col: number, field: CsvField | '') => {
        const next: CsvMapping = {};
        for (const [f, c] of Object.entries(mapping)) if (c !== col && f !== field) next[f as CsvField] = c;
        if (field) next[field] = col;
        setMapping(next);
    };

    const accounts = (data?.accounts ?? []).filter((a) => Number(a.Active) === 1);
    const frozen = isReadOnly() || busy;
    const needs = result?.NeedsMapping ? result : null;
    const headers = needs ? (headerRow >= 0 ? (needs.rows?.[headerRow] ?? needs.headers ?? []) : []) : [];

    return (
        <div className="page" data-testid="statements-screen">
            <StatementsNav />
            {error ? <Notice kind="error"><span data-testid="statements-error">{error}</span></Notice> : null}
            {loading && !data ? <Spinner /> : null}

            {data ? (
                <div className="statgrid">
                    <Stat label={t('statements.totals.suggested')} value={<span data-testid="statements-total-suggested">{data.totals.Suggested}</span>} hint={t('statements.totals.suggestedHint')} />
                    <Stat label={t('statements.totals.unmatched')} value={<span data-testid="statements-total-unmatched">{data.totals.Unmatched}</span>} />
                    <Stat label={t('statements.totals.matched')} value={data.totals.Matched} />
                    <Stat label={t('statements.totals.outgoing')} value={data.totals.Outgoing} hint={t('statements.totals.outgoingHint')} />
                </div>
            ) : null}

            <Panel title={t('statements.import.title')} hint={t('statements.import.hint')}>
                {accounts.length === 0 && data ? <Notice kind="warning">{t('statements.import.noAccount')}</Notice> : (
                    <div className="formstack">
                        <div className="formrow">
                            <Field label={t('statements.import.account')} htmlFor="st-account">
                                <select id="st-account" className="input input--select" value={account} data-testid="statements-import-account" onChange={(e) => setAccount(Number(e.target.value))}>
                                    {accounts.map((a) => <option key={a.BankAccountID} value={a.BankAccountID}>{ibanSpaced(a.Iban)}{a.BankName ? ` · ${a.BankName}` : ''}</option>)}
                                </select>
                            </Field>
                            <Field label={t('statements.import.file')} htmlFor="st-file">
                                <input id="st-file" ref={fileInput} type="file" className="input" accept=".xml,.csv,.txt,.xlsx" data-testid="statements-import-file"
                                    onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); }} />
                            </Field>
                            <button type="button" className="btn" disabled={frozen || !file} data-testid="statements-import-send" onClick={() => { void send(false); }}>
                                {busy ? t('common.loading') : t('statements.import.send')}
                            </button>
                        </div>
                        <p className="panel__hint">{t('statements.import.formats', { mb: Math.round((data?.limits.Bytes ?? 5242880) / 1048576), lines: data?.limits.Lines ?? 5000 })}</p>
                    </div>
                )}

                {needs ? (
                    <div className="formstack" data-testid="statements-mapping" style={{ marginTop: 12 }}>
                        <Notice kind="info">{needs.Problem ? t('statements.mapping.problem', { row: needs.Problem.Row ?? '?' }) : t('statements.mapping.intro')}</Notice>
                        <Field label={t('statements.mapping.headerRow')} htmlFor="st-header">
                            <select id="st-header" className="input input--select" value={headerRow} data-testid="statements-mapping-header" onChange={(e) => { setHeaderRow(Number(e.target.value)); setMapping({}); }}>
                                <option value={-1}>{t('statements.mapping.pickHeader')}</option>
                                {(needs.rows ?? []).map((r, i) => (
                                    <option key={i} value={i}>{`${String(i + 1)}: ${r.filter(Boolean).join(' · ').slice(0, 90)}`}</option>
                                ))}
                            </select>
                        </Field>
                        {headerRow >= 0 ? (
                            <div style={{ overflowX: 'auto' }}>
                                <table className="table" data-testid="statements-mapping-table">
                                    <thead><tr><th>{t('statements.mapping.column')}</th><th>{t('statements.mapping.field')}</th><th>{t('statements.mapping.sample')}</th></tr></thead>
                                    <tbody>
                                        {headers.map((h, i) => (
                                            <tr key={i}>
                                                <td>{h || t('statements.mapping.noName', { n: i + 1 })}</td>
                                                <td>
                                                    <select className="input input--select" value={columnOf(i)} data-testid={`statements-mapping-col-${String(i)}`}
                                                        onChange={(e) => setColumn(i, e.target.value as CsvField | '')}>
                                                        <option value="">{t('statements.mapping.skip')}</option>
                                                        {(needs.fields ?? []).map((f) => <option key={f} value={f}>{t(CSV_FIELD_KEY[f])}</option>)}
                                                    </select>
                                                </td>
                                                <td className="table__muted">{(needs.rows ?? []).slice(headerRow + 1, headerRow + 4).map((r) => r[i] ?? '').filter(Boolean).join(' · ').slice(0, 80)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : null}
                        <div className="formrow">
                            <button type="button" className="btn" disabled={frozen || headerRow < 0} data-testid="statements-mapping-send" onClick={() => { void send(true); }}>
                                {t('statements.mapping.send')}
                            </button>
                            <span className="panel__hint">{t('statements.mapping.remembered')}</span>
                        </div>
                    </div>
                ) : null}

                {result && !result.NeedsMapping ? (
                    <Notice kind={result.Known ? 'info' : 'success'}>
                        <span data-testid="statements-import-result">
                            {result.Known ? t('statements.import.known') : t('statements.import.done', {
                                lines: result.LinesNew ?? 0, known: result.LinesKnown ?? 0, matched: result.Matched ?? 0, suggested: result.Suggested ?? 0,
                                unmatched: result.Unmatched ?? 0, outgoing: result.Outgoing ?? 0, cents: money(result.MatchedCents ?? 0),
                            })}
                            {result.BalanceOk === 0 ? <> {t('statements.balance.bad')}</> : null}
                        </span>{' '}
                        {result.StatementID ? <Link to={`/club/statements/${String(result.StatementID)}`} data-testid="statements-import-open">{t('statements.import.open')}</Link> : null}
                    </Notice>
                ) : null}
            </Panel>

            <Panel title={t('statements.list.title')} count={data?.statements.length}>
                {(data?.statements ?? []).length === 0 ? <EmptyState>{t('statements.list.none')}</EmptyState> : (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="table" data-testid="statements-table">
                            <thead>
                                <tr>
                                    <th>{t('statements.col.statement')}</th><th>{t('statements.col.period')}</th><th>{t('statements.col.account')}</th>
                                    <th>{t('statements.col.lines')}</th><th>{t('statements.col.balance')}</th><th>{t('statements.col.imported')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(data?.statements ?? []).map((s) => (
                                    <tr key={s.StatementID} data-testid={`statements-row-${String(s.StatementID)}`}>
                                        <td>
                                            <Link to={`/club/statements/${String(s.StatementID)}`}>{s.StatementNo ? t('statements.list.no', { no: s.StatementNo }) : s.FileName}</Link>
                                            <div className="table__muted">{s.Format === 'camt053' ? 'camt.053' : 'CSV'} · {s.FileName}</div>
                                        </td>
                                        <td>{formatDay(s.FromDate ?? s.FirstDay)} – {formatDay(s.ToDate ?? s.LastDay)}</td>
                                        <td className="mono">{ibanSpaced(s.Iban)}</td>
                                        <td>
                                            <span title={t('statements.status.matched')}><Badge tone="success">{s.Matched}</Badge></span>{' '}
                                            <span title={t('statements.status.suggested')}><Badge tone="warning">{s.Suggested}</Badge></span>{' '}
                                            <span title={t('statements.status.unmatched')}><Badge tone="danger">{s.Unmatched}</Badge></span>
                                            <div className="table__muted">{t('statements.list.lines', { n: s.LinesNew, known: s.LinesKnown })}</div>
                                        </td>
                                        <td data-testid={`statements-balance-${String(s.StatementID)}`}>
                                            {s.BalanceOk === null ? <span className="table__muted">{t('statements.balance.none')}</span>
                                                : s.BalanceOk === 1 ? <Badge tone="success">{t('statements.balance.ok')}</Badge> : <Badge tone="danger">{t('statements.balance.badShort')}</Badge>}
                                            {s.OpeningCents !== null && s.ClosingCents !== null ? <div className="table__muted">{money(s.OpeningCents)} → {money(s.ClosingCents)}</div> : null}
                                            {Number(s.GapBefore) === 1 ? <div data-testid={`statements-gap-${String(s.StatementID)}`}><Badge tone="danger">{t('statements.balance.gap')}</Badge></div> : null}
                                        </td>
                                        <td>{formatDateTime(s.ImportedAt)}<div className="table__muted">{s.ImportedByName}</div></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <p className="panel__hint">{t('statements.list.hint')}</p>
            </Panel>

            <Panel title={t('statements.accounts.title')} hint={t('statements.accounts.hint')}>
                <table className="table">
                    <tbody>
                        {(data?.accounts ?? []).map((a) => (
                            <tr key={a.BankAccountID}>
                                <td className="mono">{ibanSpaced(a.Iban)}</td>
                                <td>{a.BankName}{Number(a.IsDefault) === 1 ? <> <Badge tone="primary">{t('statements.accounts.default')}</Badge></> : null}</td>
                                <td>{t('statements.accounts.statements', { n: a.Statements })}</td>
                                <td>{a.LastDay ? t('statements.accounts.last', { day: formatDay(a.LastDay) }) : t('statements.accounts.never')}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {(data?.mappings ?? []).length > 0 ? (
                    <p className="panel__hint">{t('statements.accounts.mappings', { banks: (data?.mappings ?? []).map((m) => m.BankName || '?').join(', ') })}</p>
                ) : null}
            </Panel>
        </div>
    );
};
