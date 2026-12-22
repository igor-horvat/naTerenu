import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { chargeName, periodFromMonthInput, periodLabel } from '@library/services/feesService';
import { slipViewBox, useSlipsService, type ClubSlipRow, type ClubSlipSample, type ClubSlipsSummary, type SlipMailState } from '@library/services/slipsService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner, Stat, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useSlipsFileService } from '@/services/slipsFileService';
import { FeesNav, lang, money } from './feesUi';
import { fullName } from './membersUi';

/**
 * Članarine → Uplatnice (/club/fees/slips; PLAN §4.4, §3.1 step 10; task 13), for the treasurer and the president:
 *   * WHAT IS MISSING: a club with no default account cannot issue slips (the president adds it in Postavke kluba); a club
 *     in setup sends nothing to parents (the board sees the sample);
 *   * THE SAMPLE (what a payer will get: the mail in a sandboxed frame, the slip with its barcode, its PDF) -- nothing sent;
 *   * "POŠALJITE NEPOSLANE": the open charges with no slip yet (issued in setup, a payer who came later) and the mails
 *     that failed -- one mail per payer and child, with the PDF and the link;
 *   * THE BATCH PDF FOR PRINTING (one slip per open charge, by surname; the period narrows it) -- audited;
 *   * the slips that went out: to whom (the payer's name only), how far the mail got, whether the link was opened.
 * The API decides everything: who may, when a club may send, what a slip prints.
 */
const MAIL_KEY: Record<SlipMailState, string> = {
    queued: 'fees.slips.mail.queued', sending: 'fees.slips.mail.sending', sent: 'fees.slips.mail.sent', noEmail: 'fees.slips.mail.noEmail',
    failed: 'fees.slips.mail.failed', dropped: 'fees.slips.mail.dropped',
};
const MAIL_TONE: Record<SlipMailState, 'success' | 'warning' | 'danger' | 'neutral' | 'primary'> = {
    queued: 'primary', sending: 'primary', sent: 'success', noEmail: 'warning', failed: 'danger', dropped: 'neutral',
};

export const FeeSlipsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club, isPresident } = useClub();
    const svc = useSlipsService();
    const files = useSlipsFileService();
    const clubID = club?.ClubID ?? 0;

    const [month, setMonth] = useState('');
    const [summary, setSummary] = useState<ClubSlipsSummary | null>(null);
    const [slips, setSlips] = useState<ClubSlipRow[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sample, setSample] = useState<ClubSlipSample | null>(null);
    const [showSample, setShowSample] = useState(false);
    const [note, setNote] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.list(clubID, { Period: periodFromMonthInput(month) });
        setLoading(false);
        if (r.success && r.data) { setSummary(r.data.summary); setSlips(r.data.slips); setError(null); } else { setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, month]);
    useEffect(() => { void load(); }, [load]);

    const openSample = async () => {
        setShowSample(true);
        const r = await svc.sample(clubID, lang());
        if (r.success && r.data) setSample(r.data); else setError(r.error ?? t('common.error'));
    };

    useHeaderTools(t('fees.slips.title'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const s = summary;
    const period = periodFromMonthInput(month);
    const printBatch = async () => {
        setBusy(true);
        const r = await files.batch(clubID, { Period: period, Lang: lang() });
        setBusy(false);
        setNote(r.success ? t('fees.slips.batchDone', { file: r.data?.FileName ?? '' }) : null);
        if (!r.success) setError(r.error ?? t('common.error'));
    };

    return (
        <div className="page" data-testid="fees-slips-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {s && s.HasAccount !== 1 ? (
                <Notice kind="warning">
                    <span data-testid="fees-slips-no-account">{t('fees.slips.noAccount')}</span>{' '}
                    {isPresident ? <Link to="/club/settings">{t('fees.slips.toSettings')}</Link> : t('fees.slips.askPresident')}
                </Notice>
            ) : null}
            {s && s.CanSend !== 1 ? <Notice kind="info"><span data-testid="fees-slips-setup">{t(s.SendCode === 117009 ? 'fees.slips.setup' : 'fees.slips.cannotSend')}</span></Notice> : null}

            {s ? (
                <div className="statgrid">
                    <Stat label={t('fees.slips.sent')} value={<span data-testid="fees-slips-sent">{s.Sent}</span>} hint={t('fees.slips.opened', { n: s.Opened })} />
                    <Stat label={t('fees.slips.queued')} value={<span data-testid="fees-slips-queued">{s.Queued}</span>} />
                    <Stat label={t('fees.slips.problems')} value={<span data-testid="fees-slips-failed">{s.Failed + s.NoEmail}</span>} hint={t('fees.slips.problemsHint', { failed: s.Failed, noEmail: s.NoEmail })} />
                    <Stat label={t('fees.slips.unsent')} value={<span data-testid="fees-slips-unsent">{s.Unsent}</span>} hint={t('fees.slips.unsentHint')} />
                </div>
            ) : null}

            <Panel title={t('fees.slips.actions')} hint={t('fees.slips.actionsHint')}>
                <div className="formstack">
                    <div className="formrow">
                        <Field label={t('fees.runs.period')} htmlFor="slips-period">
                            <input id="slips-period" type="month" className="input" value={month} data-testid="fees-slips-period" onChange={(e) => setMonth(e.target.value)} />
                        </Field>
                        <p className="panel__hint" style={{ alignSelf: 'end' }}>{t('fees.slips.periodHint')}</p>
                    </div>
                    <div className="actions" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <ActionButton look="btn" label={t('fees.slips.send', { n: (s?.Unsent ?? 0) + (s?.Failed ?? 0) })} testid="fees-slips-send"
                            disabled={!s || s.CanSend !== 1 || s.HasAccount !== 1 || (s.Unsent + s.Failed) === 0}
                            disabledReason={!s ? '' : s.HasAccount !== 1 ? t('fees.slips.noAccount') : s.CanSend !== 1 ? t('fees.slips.setup') : t('fees.slips.nothingToSend')}
                            confirm={{ title: t('fees.slips.sendTitle'), body: t('fees.slips.sendBody', { n: s?.Unsent ?? 0, failed: s?.Failed ?? 0 }), okLabel: t('fees.slips.sendOk') }}
                            run={async () => {
                                const r = await svc.send(clubID);
                                if (r.success && r.data) setNote(t('fees.slips.sendDone', { made: r.data.Made, requeued: r.data.Requeued }));
                                return r;
                            }}
                            onDone={() => { void load(); }} />
                        <button type="button" className="btn btn--ghost" disabled={busy || !s || s.HasAccount !== 1 || s.ClubStatus === 'setup'} data-testid="fees-slips-batch"
                            title={s && s.ClubStatus === 'setup' ? t('fees.slips.setup') : undefined} onClick={() => void printBatch()}>
                            {busy ? t('common.loading') : period ? t('fees.slips.batchPeriod', { period: periodLabel(period) }) : t('fees.slips.batchAll')}
                        </button>
                        <button type="button" className="btn btn--ghost" data-testid="fees-slips-sample" onClick={() => void openSample()}>{t('fees.slips.sampleOpen')}</button>
                    </div>
                </div>
            </Panel>

            {showSample ? (
                <Panel title={t('fees.slips.sampleTitle')} hint={t('fees.slips.sampleHint')}>
                    {!sample ? <Spinner /> : (
                        <div className="formstack" data-testid="fees-slips-sample-panel">
                            <div className="kv">
                                <KV label={t('fees.slips.recipient')}><strong data-testid="fees-slips-sample-recipient">{sample.sample.RecipientName}</strong></KV>
                                <KV label="IBAN"><span className="mono">{sample.sample.Iban ?? t('fees.slips.noAccountShort')}</span></KV>
                                <KV label={t('fees.slips.payers')}>{sample.sample.Payers}</KV>
                                <KV label={t('claims.preview.subject')}><span data-testid="fees-slips-sample-subject">{sample.mail.Subject}</span></KV>
                            </div>
                            {sample.barcode && sample.copy ? (
                                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(260px, 1fr)', gap: 16, alignItems: 'start' }}>
                                    <div style={{ background: '#fff', border: '1px solid var(--c-border)', borderRadius: 8, padding: 12 }}>
                                        <svg viewBox={slipViewBox(sample.barcode)} style={{ width: '100%', height: 'auto', display: 'block' }} data-testid="fees-slips-sample-barcode" shapeRendering="crispEdges">
                                            <rect x={-50} y={-50} width={sample.barcode.Cols + 100} height={sample.barcode.Rows * sample.barcode.RowModules + 100} fill="#fff" />
                                            <path d={sample.barcode.Path} fill="#000" />
                                        </svg>
                                    </div>
                                    <div className="kv">
                                        <KV label={t('fees.slips.amount')}><strong>{money(sample.slip.OpenCents)}</strong></KV>
                                        <KV label={t('fees.col.reference')}><span className="mono">{sample.copy.ModelReference}</span></KV>
                                        <KV label={t('fees.slips.description')}><span data-testid="fees-slips-sample-description">{sample.copy.Description}</span></KV>
                                        <KV label={t('fees.slips.purpose')}><span className="mono">{sample.slip.Purpose}</span></KV>
                                        <button type="button" className="btn btn--ghost" data-testid="fees-slips-sample-pdf" onClick={() => {
                                            void files.samplePdf(clubID, lang()).then((r) => { if (!r.success) setError(r.error ?? t('common.error')); });
                                        }}>{t('fees.slips.samplePdf')}</button>
                                    </div>
                                </div>
                            ) : <Notice kind="warning">{t('fees.slips.noAccount')}</Notice>}
                            <iframe sandbox="" srcDoc={sample.mail.Html} title={t('fees.slips.sampleMail')} data-testid="fees-slips-sample-mail"
                                style={{ width: '100%', height: 560, border: '1px solid var(--c-border)', borderRadius: 6, background: '#fff' }} />
                        </div>
                    )}
                </Panel>
            ) : null}

            <Panel title={t('fees.slips.listTitle')} count={slips.length} hint={t('fees.slips.listHint')}>
                {loading && !summary ? <Spinner /> : null}
                {summary && slips.length === 0 ? <EmptyState>{t('fees.slips.none')}</EmptyState> : null}
                {slips.length > 0 ? (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="table" data-testid="fees-slips-table">
                            <thead>
                                <tr>
                                    <th>{t('fees.col.member')}</th><th>{t('fees.col.what')}</th><th>{t('fees.slips.payer')}</th><th>{t('fees.slips.amount')}</th>
                                    <th>{t('fees.slips.mailCol')}</th><th>{t('fees.slips.linkCol')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {slips.map((r) => (
                                    <tr key={r.SlipID} data-testid={`fees-slip-row-${String(r.SlipID)}`} style={r.Replaced === 1 ? { opacity: 0.6 } : undefined}>
                                        <td><Link to={`/club/fees/members/${String(r.MemberID)}`}>{fullName({ Name: r.Surname, Surname: r.Name })}</Link> <span className="table__muted">{r.MemberNo}</span></td>
                                        <td>{r.Kind === 'opening' ? t('fees.kind.opening') : chargeName(r.PlanName, r.Period)}</td>
                                        <td>{r.PayerName || t('common.dash')}</td>
                                        <td>{money(r.OpenCents)}</td>
                                        <td>
                                            <span data-testid={`fees-slip-mail-${String(r.SlipID)}`}><Badge tone={MAIL_TONE[r.MailState]}>{t(MAIL_KEY[r.MailState])}</Badge></span>
                                            {r.MailedAt ? <div className="table__muted">{formatDateTime(r.MailedAt)}</div> : null}
                                        </td>
                                        <td>
                                            {r.Replaced === 1 ? <Badge tone="neutral">{t('fees.slips.replaced')}</Badge>
                                                : r.LinkOpenedAt ? <span className="table__muted">{t('fees.slips.openedAt', { at: formatDateTime(r.LinkOpenedAt) })}</span> : t('common.dash')}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : null}
            </Panel>
        </div>
    );
};
