import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { OpeningsImportAnswer } from '@library/services/feesService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, Field, Notice, Panel, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useFeesFileService } from '@/services/feesFileService';
import { isReadOnly } from '@/utils/readOnly';
import { FeesNav, OPENING_REASON_KEY, money } from './feesUi';
import { today } from './membersUi';

/**
 * Članarine → Početna stanja (/club/fees/openings; PLAN §4.3 step 5; task 12), for the treasurer and the president:
 * WHEN A CLUB STARTS MID-SEASON, ONE OPENING DEBT OR CREDIT PER MEMBER. From a small Excel (or CSV): download the
 * file with the club's members, fill in the amounts (above zero = the member owes, below = the club owes the member),
 * upload it -- FIRST THE CHECK (each row fine or wrong, with why), then "Upišite" writes the rows that passed. The
 * same file again adds nothing: a member has one opening balance. By hand, for one member: on the member's card.
 */
export const FeeOpeningsScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const files = useFeesFileService();
    const clubID = club?.ClubID ?? 0;
    const input = useRef<HTMLInputElement>(null);

    const [file, setFile] = useState<File | null>(null);
    const [onDate, setOnDate] = useState(today());
    const [check, setCheck] = useState<OpeningsImportAnswer | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);

    useHeaderTools(t('fees.openings.title'), [], [t], club?.ShortName);
    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const template = async () => {
        setBusy(true);
        const r = await files.openingsTemplate(clubID, 'Početna stanja članova.xlsx');
        setBusy(false);
        if (!r.success) setError(r.error ?? t('common.error')); else setError(null);
    };
    const runCheck = async (f: File) => {
        setBusy(true); setNote(null);
        const r = await files.openingsImport(clubID, f, false, onDate);
        setBusy(false);
        if (r.success && r.data) { setCheck(r.data); setError(null); } else { setCheck(null); setError(r.error ?? t('common.error')); }
    };
    const pick = (f: File | null) => {
        setFile(f); setCheck(null);
        if (f) void runCheck(f);
    };

    return (
        <div className="page" data-testid="fees-openings-screen">
            <FeesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success"><span data-testid="fees-openings-note">{note}</span></Notice> : null}
            <Panel title={t('fees.openings.title')} hint={t('fees.openings.hint')}>
                <div className="formstack">
                    <ol className="panel__hint" style={{ margin: 0, paddingLeft: 18 }}>
                        <li>{t('fees.openings.step1')} <button type="button" className="btn btn--ghost" disabled={busy} data-testid="fees-openings-template" onClick={() => { void template(); }}>{t('fees.openings.template')}</button></li>
                        <li>{t('fees.openings.step2')}</li>
                        <li>{t('fees.openings.step3')}</li>
                    </ol>
                    <div className="formrow">
                        <Field label={t('fees.openings.onDate')} htmlFor="openings-date">
                            <input id="openings-date" type="date" className="input" value={onDate} max={today()} data-testid="fees-openings-date" onChange={(e) => setOnDate(e.target.value)} />
                        </Field>
                        <Field label={t('fees.openings.file')} htmlFor="openings-file">
                            <input id="openings-file" ref={input} type="file" accept=".xlsx,.csv,text/csv" className="input" data-testid="fees-openings-file"
                                onChange={(e) => pick(e.target.files?.[0] ?? null)} />
                        </Field>
                    </div>
                    <p className="panel__hint">{t('fees.openings.byHand')} <Link to="/club/fees/members">{t('fees.nav.cards')}</Link></p>
                </div>
            </Panel>

            {check ? (
                <>
                    <div className="statgrid">
                        <Stat label={t('fees.openings.ok')} value={<span data-testid="fees-openings-ok">{check.counts.Ok}</span>} />
                        <Stat label={t('fees.openings.wrong')} value={<span data-testid="fees-openings-wrong">{check.counts.Wrong}</span>} />
                        <Stat label={t('fees.openings.debt')} value={money(check.counts.DebtCents)} />
                        <Stat label={t('fees.openings.credit')} value={money(check.counts.CreditCents)} />
                    </div>
                    <Panel title={t('fees.openings.checkTitle')} count={check.rows.length}
                        actions={file ? (
                            <ActionButton label={t('fees.openings.apply')} look="btn" testid="fees-openings-apply" disabled={check.counts.Ok === 0 || isReadOnly()} disabledReason={t('fees.openings.nothing')}
                                confirm={{ title: t('fees.openings.applyTitle'), body: t('fees.openings.applyBody', { n: check.counts.Ok }), okLabel: t('fees.openings.apply') }}
                                run={async () => {
                                    const r = await files.openingsImport(clubID, file, true, onDate);
                                    if (r.success && r.data) {
                                        setNote(t('fees.openings.applied', { n: r.data.Added }));
                                        setCheck(null); setFile(null);
                                        if (input.current) input.current.value = '';
                                    }
                                    return r;
                                }} />
                        ) : undefined}>
                        <table className="table" data-testid="fees-openings-table">
                            <thead><tr><th>{t('fees.openings.col.row')}</th><th>{t('fees.col.no')}</th><th>{t('fees.col.member')}</th><th>{t('fees.col.amount')}</th><th>{t('fees.col.state')}</th></tr></thead>
                            <tbody>
                                {check.rows.map((r) => (
                                    <tr key={r.Row} data-testid={`fees-openings-row-${String(r.Row)}`}>
                                        <td>{r.Row}</td>
                                        <td>{r.MemberNo ?? t('common.dash')}</td>
                                        <td>{r.Name || t('common.dash')}</td>
                                        <td>{r.Cents === null ? t('common.dash') : Number(r.Cents) < 0 ? t('fees.openings.creditOf', { amount: money(-Number(r.Cents)) }) : money(r.Cents)}</td>
                                        <td>{r.State === 'ok' ? <Badge tone="success">{t('fees.openings.rowOk')}</Badge> : <Badge tone="danger">{r.Reason ? t(OPENING_REASON_KEY[r.Reason]) : t('fees.openings.rowWrong')}</Badge>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </Panel>
                </>
            ) : null}
        </div>
    );
};
