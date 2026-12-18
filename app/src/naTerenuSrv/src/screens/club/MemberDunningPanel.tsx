import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ClubMemberFees } from '@library/services/feesService';
import type { MessageState } from '@library/services/dunningService';
import { Badge, EmptyState, Panel } from '@/components/ui';
import { money } from './feesUi';
import { formatDay } from './membersUi';
import { DROP_KEY, PauseButtons, STATE_KEY, STEP_KEY } from './dunningUi';

/**
 * A MEMBER'S REMINDERS ON THE CARD (Članarine → Kartice članova → the member; task 15), the treasurer and the president:
 * the pause that holds (until when, why, who set it) with "Pauzirajte" / "Završite pauzu", and every reminder that went
 * out for this member (the day, the step, to whom, what became of it). The API sends both only in the card's answer.
 */
export const MemberDunningPanel: React.FC<{ memberID: number; data: ClubMemberFees; onChanged: () => void }> = ({ memberID, data, onChanged }) => {
    const { t } = useTranslation('srv');
    const pause = data.dunningPause ?? null;
    const sent = data.dunningSent ?? [];
    return (
        <Panel title={t('dunning.card.title')} count={sent.length} hint={t('dunning.card.hint', { n: data.OwesLongDays ?? 21 })}>
            <div className="formstack" data-testid="member-dunning">
                <div className="formrow" style={{ alignItems: 'center' }}>
                    {pause ? (
                        <div data-testid="member-dunning-paused">
                            <Badge tone="neutral">{t('dunning.debtors.pausedUntil', { day: formatDay(pause.Until) })}</Badge>{' '}
                            <span>{pause.Reason}</span>
                            <div className="table__muted">{t('dunning.card.pausedBy', { name: pause.ByName, day: formatDay(pause.FromDate) })}</div>
                        </div>
                    ) : <span className="table__muted">{t('dunning.card.notPaused')}</span>}
                    <PauseButtons memberID={memberID} pauseID={pause?.PauseID ?? null} until={pause?.Until ?? null} onDone={onChanged} testid="member-dunning-pause" />
                </div>
                {sent.length === 0 ? <EmptyState>{t('dunning.card.none')}</EmptyState> : (
                    <table className="table" data-testid="member-dunning-sent">
                        <thead><tr><th>{t('dunning.col.day')}</th><th>{t('dunning.col.step')}</th><th>{t('dunning.col.to')}</th><th>{t('dunning.col.amount')}</th><th>{t('dunning.col.status')}</th></tr></thead>
                        <tbody>
                            {sent.map((s) => (
                                <tr key={s.SentID}>
                                    <td>{formatDay(s.RunDay)}</td>
                                    <td>{t(STEP_KEY[s.StepKey])}</td>
                                    <td>{s.PayerName || t('common.dash')}</td>
                                    <td>{money(s.OpenCents)}</td>
                                    <td>{t(STATE_KEY[s.State as MessageState] ?? 'dunning.state.queued')}{s.DropReason ? ` (${t(DROP_KEY[s.DropReason] ?? 'dunning.drop.paid')})` : ''}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </Panel>
    );
};
