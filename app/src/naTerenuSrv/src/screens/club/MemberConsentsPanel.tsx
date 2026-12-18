import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useConsentsService, type ClubConsentRow } from '@library/services/consentsService';
import { Badge, EmptyState, Panel, formatDateTime } from '@/components/ui';
import { purposeText } from './signupUi';

/**
 * A member's page, the part of task 11 (PLAN §3.3 step 3), for the president and the secretary: EVERY CONSENT ROW OF
 * THE MEMBER, newest first -- the purpose, yes or no, the text's version, who signed (a guardian, or the member), when
 * and from which app. The table is the evidence: a revocation is its own row above the consent it revokes, and no row
 * is ever changed. Read only: consents are signed in the app.
 */
export const MemberConsentsPanel: React.FC<{ memberID: number; reloadKey?: unknown }> = ({ memberID, reloadKey }) => {
    const { t } = useTranslation('srv');
    const svc = useConsentsService();
    const [rows, setRows] = useState<ClubConsentRow[] | null>(null);

    const load = useCallback(async () => {
        const r = await svc.memberRows(memberID);
        setRows(r.success && r.data ? r.data.rows : []);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);
    useEffect(() => { void load(); }, [load, reloadKey]);

    // The newest row of each purpose is what holds now.
    const current = new Set<number>();
    const seen = new Set<string>();
    for (const r of rows ?? []) if (!seen.has(r.Purpose)) { seen.add(r.Purpose); current.add(r.ConsentID); }

    return (
        <Panel title={t('consents.member.title')} count={rows?.length} hint={t('consents.member.hint')}>
            {rows && rows.length === 0 ? <EmptyState>{t('consents.member.none')}</EmptyState> : null}
            {rows && rows.length > 0 ? (
                <table className="table" data-testid="member-consents-table">
                    <thead>
                        <tr>
                            <th>{t('consents.member.col.purpose')}</th>
                            <th>{t('consents.member.col.answer')}</th>
                            <th>{t('consents.member.col.signed')}</th>
                            <th>{t('consents.member.col.by')}</th>
                            <th>{t('consents.member.col.text')}</th>
                            <th>{t('consents.member.col.where')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r) => (
                            <tr key={r.ConsentID} data-testid={`member-consent-${r.Purpose}`} data-given={String(r.Given)} data-current={current.has(r.ConsentID) ? '1' : '0'}>
                                <td>{purposeText(t, r.Purpose)}</td>
                                <td>
                                    <Badge tone={r.Given === 1 ? 'success' : 'danger'}>{r.Given === 1 ? t('consents.state.given') : t('consents.state.refused')}</Badge>
                                    {current.has(r.ConsentID) ? <> <Badge tone="primary">{t('consents.member.current')}</Badge></> : null}
                                </td>
                                <td>{formatDateTime(r.SignedAt)}</td>
                                <td>{r.SignedByName}{r.SignedAs === 'self' ? ` (${t('consents.member.self')})` : ''}</td>
                                <td>{r.TextVersion || t('common.dash')}</td>
                                <td title={r.DeviceID}>{r.Source === 'signup' ? t('consents.member.onForm') : t('consents.member.inApp')}{r.AppName ? ` · ${r.AppName}` : ''}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            ) : null}
        </Panel>
    );
};
