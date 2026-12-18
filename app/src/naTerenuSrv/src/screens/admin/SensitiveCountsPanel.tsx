import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMedicalService, type SensitiveAdminCounts } from '@library/services/medicalService';
import { KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';

/**
 * OUR ADMIN'S VIEW OF A CLUB'S SENSITIVE-DATA LOG (PLAN §5.8 "our admin (counts only)", §2.1 "never sees health or
 * criminal-record data"; task 20): how many looks and changes per month, kind and action -- never a name, a member or a date of
 * an exam (AdminSensitiveLogCounts reads no MedicalChecks row). This panel could not show one if it tried.
 */
export function SensitiveCountsPanel({ clubID }: { clubID: number }) {
    const { t } = useTranslation('srv');
    const svc = useMedicalService();
    const [data, setData] = useState<SensitiveAdminCounts | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        void svc.adminCounts(clubID).then((r) => {
            if (r.success && r.data) { setData(r.data); setError(null); } else setError(r.error ?? t('clubDetail.sensitive.failed'));
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    return (
        <Panel title={t('clubDetail.sensitive.title')} hint={t('clubDetail.sensitive.hint')}>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {!data && !error ? <Spinner /> : null}
            {data ? (
                <div data-testid="club-sensitive-counts">
                    <KV label={t('clubDetail.sensitive.rows')}>{String(data.totals.Rows)}</KV>
                    <KV label={t('clubDetail.sensitive.last')}>{data.totals.LastAt ? formatDateTime(data.totals.LastAt) : '—'}</KV>
                    {data.months.length > 0 ? (
                        <table className="table">
                            <thead><tr><th>{t('clubDetail.sensitive.month')}</th><th>{t('clubDetail.sensitive.kind')}</th><th>{t('clubDetail.sensitive.action')}</th><th>{t('clubDetail.sensitive.count')}</th><th>{t('clubDetail.sensitive.subjects')}</th></tr></thead>
                            <tbody>{data.months.map((m) => <tr key={`${m.Month}-${m.Kind}-${m.Action}`}><td>{m.Month}</td><td>{m.Kind}</td><td>{m.Action}</td><td>{m.Rows}</td><td>{m.Subjects}</td></tr>)}</tbody>
                        </table>
                    ) : null}
                </div>
            ) : null}
        </Panel>
    );
}
