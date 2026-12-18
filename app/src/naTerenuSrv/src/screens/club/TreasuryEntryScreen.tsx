import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useTreasuryService, type TreasuryAnswer, type TreasuryEntryDetail } from '@library/services/treasuryService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useTreasuryFileService } from '@/services/treasuryFileService';
import { lang, money } from './feesUi';
import { formatDay } from './membersUi';
import { EntryBadges, KIND_KEY, SOURCE_KEY, TreasuryNav, accountLabel, typeLabel } from './treasuryUi';

/**
 * ONE ENTRY (/club/treasury/:entryID; PLAN §4.14; task 22): what it is and where it came from (typed, a fee payment, a statement
 * line), its accounts, the cash document's number and PDF, the partner with the OIB (the treasurer's own read), its storno pair;
 * while its month is open and it is neither storno'd nor a storno: THE CORRECTION (type -- not of a payment's entry --,
 * description, partner, OIB, the bill's number) and the attachments (add the bill's photo or PDF, open, take off); A SUGGESTED
 * EXPENSE gets its type here -- or "Prijenos u blagajnu" (a withdrawal; a hand-typed one of the same amount is linked); STORNO
 * with a reason (a payment's entry is undone in Izvadci i uplate). The API decides again on every write.
 */
export const TreasuryEntryScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { entryID } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const id = Number(entryID ?? 0);
    const { club } = useClub();
    const clubID = club?.ClubID ?? 0;
    const svc = useTreasuryService();
    const files = useTreasuryFileService();
    const [head, setHead] = useState<TreasuryAnswer | null>(null);
    const [d, setD] = useState<TreasuryEntryDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [msg, setMsg] = useState<{ kind: 'success' | 'error' | 'warning'; text: string } | null>(null);
    const [form, setForm] = useState({ type: '', desc: '', partner: '', oib: '', doc: '', link: 0 });
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const state = location.state as { saved?: boolean; negative?: { day: string; lowest: number } | null } | null;

    const load = useCallback(async () => {
        if (!id) return;
        const [h, r] = await Promise.all([clubID ? svc.get(clubID) : Promise.resolve(null), svc.entry(id)]);
        if (h?.success && h.data) setHead(h.data);
        if (r.success && r.data) {
            setD(r.data); setError(null);
            const e = r.data.entry;
            setForm({ type: e.Type, desc: e.Description, partner: e.PartnerName, oib: e.PartnerOib ?? '', doc: e.DocumentNo, link: r.data.transfers[0]?.EntryID ?? 0 });
        } else setError(r.error ?? t('common.error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, clubID]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('treasury.entry.title', { id }), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); } }], [id, t]);

    if (error) return <div className="page"><TreasuryNav /><Notice kind="error">{error}</Notice></div>;
    if (!d) return <div className="page"><TreasuryNav /><Spinner /></div>;
    const e = d.entry;
    const types = head?.types ?? [];
    const canWrite = Boolean(head?.club?.CanWrite);
    const editable = canWrite && !e.Locked && !e.StornoOfEntryID && !e.StornoByEntryID;
    const fromPayment = e.Source === 'payment';
    const suggestedOut = e.Status === 'suggested' && e.Kind === 'out' && e.Source === 'bank_line';
    const direction = e.Kind === 'in' ? 'in' : 'out';
    const accounts = head?.accounts ?? [];
    const acc = accounts.find((a) => a.AccountID === e.AccountID);
    const toAcc = accounts.find((a) => a.AccountID === e.ToAccountID);

    const save = async () => {
        setBusy(true);
        const body: Record<string, unknown> = {};
        if (!fromPayment && e.Kind !== 'transfer' && form.type !== e.Type) body.Type = form.type;
        if (form.desc !== e.Description) body.Description = form.desc;
        if (!fromPayment && form.partner !== e.PartnerName) body.PartnerName = form.partner;
        if (!fromPayment && form.oib.replace(/\s+/g, '') !== (e.PartnerOib ?? '')) body.PartnerOib = form.oib.replace(/\s+/g, '') || null;
        if (form.doc !== e.DocumentNo) body.DocumentNo = form.doc;
        if (body.Type === 'transfer' && form.link) body.LinkEntryID = form.link;
        const r = await svc.correct(clubID, e.EntryID, body);
        setBusy(false);
        if (!r.success || !r.data) { setMsg({ kind: 'error', text: r.error ?? t('common.error') }); return; }
        if (r.data.entry.EntryID !== e.EntryID) { navigate(`/club/treasury/${String(r.data.entry.EntryID)}`); return; }
        setMsg({ kind: Number(r.data.cash.NegativeDays ?? 0) > 0 ? 'warning' : 'success', text: t('treasury.entry.saved') });
        void load();
    };
    const addFile = async (f: File | null | undefined) => {
        if (!f) return;
        setBusy(true);
        const r = await files.upload(e.EntryID, f);
        setBusy(false);
        setMsg(r.success ? { kind: 'success', text: t('treasury.entry.fileAdded') } : { kind: 'error', text: r.error ?? t('common.error') });
        void load();
    };

    return (
        <div className="page" data-testid="treasury-entry-screen">
            <TreasuryNav fiscalNotice={head?.club?.FiscalNotice ?? null} />
            <p><Link to={`/club/treasury?account=${String(e.AccountID)}`}>← {t('treasury.entry.back')}</Link></p>
            {state?.saved ? <Notice kind="success"><span data-testid="treasury-entry-saved">{t('treasury.entry.savedAs', { doc: e.CashDoc || `#${String(e.EntryID)}` })}</span></Notice> : null}
            {state?.negative ? <Notice kind="warning"><span data-testid="treasury-entry-negative">{t('treasury.new.negativeWarning', { day: formatDay(state.negative.day), amount: money(state.negative.lowest) })}</span></Notice> : null}
            {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
            <Panel title={e.Description || t(KIND_KEY[e.Kind])} actions={<EntryBadges e={e} />}>
                <div className="kv" data-testid="treasury-entry-kv">
                    <KV label={t('treasury.col.day')}>{formatDay(e.EntryDate)}</KV>
                    <KV label={t('treasury.entry.kind')}>{t(KIND_KEY[e.Kind])}</KV>
                    <KV label={t('treasury.entry.amount')}><strong data-testid="treasury-entry-amount">{money(e.AmountCents)}</strong></KV>
                    <KV label={t('treasury.entry.account')}>{accountLabel(t, acc ?? { Kind: e.AccountKind, Iban: e.AccountIban, BankName: e.AccountBank })}
                        {e.Kind === 'transfer' ? <> → {accountLabel(t, toAcc ?? { Kind: e.ToAccountKind ?? 'bank', Iban: e.ToAccountIban, BankName: null })}</> : null}</KV>
                    {e.Kind !== 'transfer' ? <KV label={t('treasury.col.type')}>{typeLabel(types, e.Kind, e.Type, i18n.language) || <Badge tone="warning">{t('treasury.badge.suggested')}</Badge>}</KV> : null}
                    {e.CashDoc ? <KV label={t('treasury.entry.cashDoc')}><strong data-testid="treasury-entry-cashdoc">{e.CashDoc}</strong></KV> : null}
                    {e.DocumentNo ? <KV label={t('treasury.new.documentNo')}>{e.DocumentNo}</KV> : null}
                    {e.PartnerName ? <KV label={t('treasury.new.partner')}>{e.PartnerName}{e.PartnerOib ? <span className="table__muted"> · OIB {e.PartnerOib}</span> : null}</KV> : null}
                    {e.MemberID ? <KV label={t('treasury.entry.member')}>{e.MemberName}{e.MemberNo ? ` (${String(e.MemberNo)})` : ''}</KV> : null}
                    <KV label={t('treasury.entry.source')}>{t(SOURCE_KEY[e.Source])}
                        {d.payment ? <> · <Link to="/club/statements/payments">{t('treasury.entry.payment', { no: d.payment.ConfirmationNo ? `${String(d.payment.ConfirmationNo)}/${String(d.payment.ConfirmationYear)}` : `#${String(d.payment.PaymentID)}` })}</Link></> : null}
                        {d.line ? <> · <Link to={`/club/statements/${String(d.line.StatementID)}`}>{t('treasury.entry.line', { day: formatDay(d.line.BookingDate), party: d.line.PartyName })}</Link></> : null}</KV>
                    <KV label={t('treasury.entry.by')}>{e.CreatedByName || t('common.dash')}{e.UpdatedAt ? <span className="table__muted"> · {t('treasury.entry.corrected', { who: e.UpdatedByName })}</span> : null}</KV>
                    {e.StornoReason ? <KV label={t('treasury.entry.stornoReason')}>{e.StornoReason}</KV> : null}
                </div>
                {d.pair.length > 0 ? (
                    <div style={{ marginTop: 8 }}>
                        {d.pair.map((p) => (
                            <div key={p.EntryID}>
                                <Link to={`/club/treasury/${String(p.EntryID)}`} data-testid={`treasury-entry-pair-${p.Role}`}>
                                    {t(p.Role === 'storno' ? 'treasury.entry.stornoBy' : 'treasury.entry.stornoOf', { doc: p.CashDoc || `#${String(p.EntryID)}`, day: formatDay(p.EntryDate) })}
                                </Link>
                            </div>
                        ))}
                    </div>
                ) : null}
                <div className="formrow" style={{ marginTop: 12 }}>
                    {e.CashDoc ? (
                        <button type="button" className="btn" data-testid="treasury-entry-pdf" onClick={() => { void files.documentPdf(e.EntryID, lang()); }}>
                            {t(e.CashDocKind === 'uplatnica' ? 'treasury.entry.pdfIn' : 'treasury.entry.pdfOut')}
                        </button>
                    ) : null}
                    {canWrite && Number(e.CanStorno) === 1 ? (
                        <ActionButton label={t('treasury.entry.storno')} look="btn" tone="danger" testid="treasury-entry-storno"
                            confirm={{ title: t('treasury.entry.stornoTitle'), okLabel: t('treasury.entry.storno'), body: (
                                <div className="formstack">
                                    <p>{t(e.Locked ? 'treasury.entry.stornoBodyLocked' : 'treasury.entry.stornoBody')}</p>
                                    <input className="input" value={reason} placeholder={t('treasury.entry.stornoReasonPh')} data-testid="treasury-entry-storno-reason"
                                        onChange={(ev) => setReason(ev.target.value)} />
                                </div>
                            ) }}
                            confirmBlocked={reason.trim().length < 3 ? t('treasury.entry.stornoNeedReason') : null}
                            run={async () => {
                                const r = await svc.storno(e.EntryID, reason.trim());
                                if (r.success && r.data) { setReason(''); setMsg({ kind: 'success', text: t('treasury.entry.stornoDone', { doc: r.data.storno.CashDoc || `#${String(r.data.storno.EntryID)}` }) }); void load(); }
                                return r;
                            }} />
                    ) : null}
                    {fromPayment && !e.StornoByEntryID && !e.StornoOfEntryID ? <span className="table__muted">{t('treasury.entry.paymentHint')}</span> : null}
                    {e.Locked ? <span className="table__muted" data-testid="treasury-entry-locked">🔒 {t('treasury.entry.lockedHint')}</span> : null}
                </div>
            </Panel>

            {editable ? (
                <Panel title={suggestedOut ? t('treasury.entry.typeIt') : t('treasury.entry.correct')} hint={suggestedOut ? t('treasury.entry.typeItHint') : t('treasury.entry.correctHint')}>
                    <div className="formstack" data-testid="treasury-entry-form">
                        {!fromPayment && e.Kind !== 'transfer' ? (
                            <Field label={t('treasury.col.type')} htmlFor="te-type">
                                <select id="te-type" className="input input--select" value={form.type} data-testid="treasury-entry-type" onChange={(ev) => setForm({ ...form, type: ev.target.value })}>
                                    <option value="">{t('treasury.new.pickType')}</option>
                                    {types.filter((x) => x.Active && x.Direction === direction).map((x) => <option key={x.Code} value={x.Code}>{i18n.language.startsWith('en') ? x.NameEn : x.NameHr}</option>)}
                                    {suggestedOut ? <option value="transfer">{t('treasury.entry.asWithdrawal')}</option> : null}
                                </select>
                            </Field>
                        ) : null}
                        {form.type === 'transfer' && d.transfers.length > 0 ? (
                            <Field label={t('treasury.entry.linkTransfer')} htmlFor="te-link">
                                <select id="te-link" className="input input--select" value={form.link} onChange={(ev) => setForm({ ...form, link: Number(ev.target.value) })}>
                                    {d.transfers.map((x) => <option key={x.EntryID} value={x.EntryID}>{`${formatDay(x.EntryDate)} · ${x.CashDoc} · ${x.Description}`}</option>)}
                                    <option value={0}>{t('treasury.entry.newTransfer')}</option>
                                </select>
                            </Field>
                        ) : null}
                        <Field label={t('treasury.new.description')} htmlFor="te-desc"><input id="te-desc" className="input" maxLength={300} value={form.desc} onChange={(ev) => setForm({ ...form, desc: ev.target.value })} /></Field>
                        {!fromPayment && e.Kind !== 'transfer' ? (
                            <div className="formrow">
                                <Field label={t('treasury.new.partner')} htmlFor="te-partner"><input id="te-partner" className="input" maxLength={140} value={form.partner} data-testid="treasury-entry-partner" onChange={(ev) => setForm({ ...form, partner: ev.target.value })} /></Field>
                                <Field label={t('treasury.new.oib')} htmlFor="te-oib"><input id="te-oib" className="input" maxLength={11} value={form.oib} onChange={(ev) => setForm({ ...form, oib: ev.target.value })} /></Field>
                            </div>
                        ) : null}
                        <Field label={t('treasury.new.documentNo')} htmlFor="te-doc"><input id="te-doc" className="input" maxLength={60} value={form.doc} onChange={(ev) => setForm({ ...form, doc: ev.target.value })} /></Field>
                        <div><button type="button" className="btn btn--primary" disabled={busy} data-testid="treasury-entry-save" onClick={() => { void save(); }}>{t('common.save')}</button></div>
                    </div>
                </Panel>
            ) : null}

            <Panel title={t('treasury.entry.files')} count={d.files.length} hint={t('treasury.entry.filesHint')}>
                {d.files.length === 0 ? <EmptyState>{t('treasury.entry.noFiles')}</EmptyState> : (
                    <ul className="list" data-testid="treasury-entry-files">
                        {d.files.map((f) => (
                            <li key={f.FileID} className="formrow">
                                <a href="#" data-testid={`treasury-file-${String(f.FileID)}`} onClick={(ev) => { ev.preventDefault(); void files.open(f.FileID); }}>📎 {f.FileName}</a>
                                <span className="table__muted">{Math.max(1, Math.round(f.Bytes / 1024))} kB · {f.UploadedByName}</span>
                                {canWrite && !e.Locked ? (
                                    <ActionButton label={t('treasury.entry.fileRemove')} look="ghost" tone="danger" testid={`treasury-file-remove-${String(f.FileID)}`}
                                        confirm={{ title: t('treasury.entry.fileRemove'), body: f.FileName }}
                                        run={async () => { const r = await svc.fileRemove(f.FileID); if (r.success) void load(); return r; }} />
                                ) : null}
                            </li>
                        ))}
                    </ul>
                )}
                {canWrite && !e.Locked && d.files.length < 10 ? (
                    <Field label={t('treasury.entry.fileAdd')} htmlFor="te-file">
                        <input id="te-file" type="file" accept="application/pdf,image/*" disabled={busy} data-testid="treasury-entry-file" onChange={(ev) => { void addFile(ev.target.files?.[0]); ev.target.value = ''; }} />
                    </Field>
                ) : null}
            </Panel>
        </div>
    );
};
