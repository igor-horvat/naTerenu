import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MEDICAL_LIST_FILTERS, useMedicalService, type MedicalList } from '@library/services/medicalService';
import { Badge, EmptyState, Notice, Panel, Spinner, Stat } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useMedicalFileService } from '@/services/medicalFileService';
import { formatDay } from './membersUi';
import { FILTER_KEY, MedicalBadge, MemberMedicalPanel, UpravaNav, medicalLine } from './medicalUi';

/**
 * UPRAVA › LIJEČNIČKE SVJEDODŽBE (/club/board; PLAN §4.11 step 7, §2.5 "Uprava (medical certificates, …)"; task 20), the
 * president and the secretary -- an (Uprava) feature (the API asks ClubEffectivePlanGet): per group, the members with their
 * status (the expired and missing first), the exam, "vrijedi do" or "potrebna do" (a new member's month), "unio roditelj", the
 * consent tick missing; the counts; the Excel per group (logged as 'export' and audited). A row opens THE MEMBER'S PANEL below
 * (the exams, record one, confirm a parent's entry). EVERY OPENING, FILTER AND ROW IS A LOOK THE API LOGS (Evidencija uvida):
 * this screen reads when somebody asks, never by itself.
 */
export const MedicalScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useMedicalService();
    const files = useMedicalFileService();
    const clubID = club?.ClubID ?? 0;
    const [groupID, setGroupID] = useState(0);
    const [status, setStatus] = useState('');
    const [data, setData] = useState<MedicalList | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [open, setOpen] = useState<number | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.clubList(clubID, { GroupID: groupID, Status: status });
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('medical.failed')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, groupID, status]);
    useEffect(() => { void load(); }, [load]);

    const exportXlsx = async () => {
        const r = await files.medicalExport(clubID, groupID, status, 'Lijecnicke svjedodzbe.xlsx');
        if (r.success && r.data) { setInfo(t('medical.exported', { n: r.data.Rows })); setError(null); } else setError(r.error ?? t('medical.failed'));
    };
    const c = data?.counts;

    return (
        <div className="page" data-testid="medical-screen">
            <UpravaNav />
            {error ? <div data-testid="medical-error"><Notice kind="error">{error}</Notice></div> : null}
            {info ? <div data-testid="medical-info"><Notice kind="success">{info}</Notice></div> : null}
            <Panel title={t('medical.title')} hint={t('medical.hint')}>
                <div className="formrow" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <select className="input input--select" value={groupID} aria-label={t('medical.group')} data-testid="medical-group" onChange={(e) => setGroupID(Number(e.target.value))}>
                        <option value={0}>{t('medical.allGroups')}</option>
                        {(data?.groups ?? []).map((g) => <option key={g.GroupID} value={g.GroupID}>{g.Name}</option>)}
                    </select>
                    {MEDICAL_LIST_FILTERS.map((f) => (
                        <button key={f || 'all'} type="button" className={status === f ? 'btn' : 'btn btn--ghost'} onClick={() => setStatus(f)} data-testid={`medical-status-${f || 'all'}`}>
                            {t(FILTER_KEY[f])}
                        </button>
                    ))}
                    <button type="button" className="btn" onClick={() => { void exportXlsx(); }} data-testid="medical-export">{t('medical.export')}</button>
                </div>
            </Panel>
            {loading && !data ? <Spinner /> : null}
            {c ? (
                <div className="statgrid" data-testid="medical-counts">
                    <Stat label={t('medical.count.total')} value={<span data-testid="medical-count-total">{c.Total}</span>} />
                    <Stat label={t('medical.count.expired')} value={<span data-testid="medical-count-expired">{c.Expired}</span>} />
                    <Stat label={t('medical.count.missing')} value={c.Missing} hint={c.InGrace ? t('medical.count.inGrace', { n: c.InGrace }) : undefined} />
                    <Stat label={t('medical.count.expiring')} value={c.Expiring} />
                    <Stat label={t('medical.count.unconfirmed')} value={<span data-testid="medical-count-unconfirmed">{c.Unconfirmed}</span>} />
                    <Stat label={t('medical.count.consent')} value={c.ConsentMissing} />
                </div>
            ) : null}
            {data ? (
                <Panel title={t('medical.members')} count={data.members.length} hint={t('medical.membersHint')}>
                    {data.members.length === 0 ? <EmptyState>{t('medical.none')}</EmptyState> : (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="table" data-testid="medical-table">
                                <thead><tr><th>{t('medical.col.no')}</th><th>{t('medical.col.member')}</th><th>{t('medical.col.groups')}</th><th>{t('medical.col.status')}</th>
                                    <th>{t('medical.col.exam')}</th><th>{t('medical.col.when')}</th><th /></tr></thead>
                                <tbody>{data.members.map((m) => (
                                    <tr key={m.MemberID} className="table__row--click" onClick={() => setOpen(m.MemberID)} data-testid={`medical-row-${String(m.MemberID)}`}>
                                        <td>{m.MemberNo}</td><td>{`${m.Surname} ${m.Name}`}</td><td>{m.Groups ?? '—'}</td>
                                        <td><MedicalBadge status={m.Status} icon={m.Icon} testid={`medical-row-${String(m.MemberID)}-${m.Status}`} /></td>
                                        <td>{m.ExamDate ? formatDay(m.ExamDate) : '—'}</td>
                                        <td>{medicalLine(t, m)}</td>
                                        <td>
                                            {Number(m.Unconfirmed) === 1 ? <Badge tone="warning">{t('medical.entered.guardian')}</Badge> : null}
                                            {Number(m.ConsentMissing) === 1 ? <Badge tone="warning">{t('medical.consentMissing')}</Badge> : null}
                                        </td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        </div>
                    )}
                </Panel>
            ) : null}
            {open ? <MemberMedicalPanel key={open} memberID={open} /> : null}
        </div>
    );
};
