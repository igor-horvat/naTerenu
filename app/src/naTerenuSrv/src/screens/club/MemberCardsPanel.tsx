import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCardsService, type ClubMemberCards } from '@library/services/cardsService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Notice, Panel } from '@/components/ui';
import { useCardsFileService } from '@/services/cardsFileService';

type CardRow = ClubMemberCards['cards'][number];

/**
 * A member's page, the part of task 78 (PLAN §4.23 step 3), for the president and the secretary: THE MEMBERSHIP CARD -- the app
 * card's state and every printed card with its number, who made it and who cancelled it and why (no key, no code: the API sends
 * none). "Ispiši iskaznicu" makes a printed card (for a child without a phone) and downloads its PDF; printing again cancels the
 * one before. A card is cancelled here when it is lost, or when the member has left. The API decides who may (118186 otherwise).
 */
export const MemberCardsPanel: React.FC<{ memberID: number; reloadKey?: unknown }> = ({ memberID, reloadKey }) => {
    const { t, i18n } = useTranslation('srv');
    const svc = useCardsService();
    const files = useCardsFileService();
    const [data, setData] = useState<ClubMemberCards | null>(null);
    const [failed, setFailed] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const lang = i18n.language?.startsWith('en') ? 'en' : 'hr';

    const load = useCallback(async () => {
        const r = await svc.member(memberID);
        if (r.success && r.data) { setData(r.data); setFailed(null); } else setFailed(r.error ?? t('cards.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);
    useEffect(() => { void load(); }, [load, reloadKey]);

    if (failed) return <Panel title={t('cards.title')}><Notice kind="error">{failed}</Notice></Panel>;
    if (!data) return null;
    const canEdit = Number(data.my?.CanEdit ?? 0) === 1;
    const left = Number(data.member?.HasLeft ?? 0) === 1;
    const name = data.member ? `${data.member.Name} ${data.member.Surname}`.trim() : '';
    const fileName = (no: number) => `iskaznica-${(data.member?.Name ?? '').toLowerCase()}-${String(no)}.pdf`;
    const reasonOf = (c: CardRow): 'lost' | 'renewed' | 'left' => (left ? 'left' : c.Kind === 'app' ? 'renewed' : 'lost');
    const appCard = data.cards.find((c) => c.Kind === 'app' && c.Status === 'active');

    return (
        <Panel title={t('cards.title')} count={data.cards.length} hint={t('cards.hint')}>
            <div data-testid="member-cards">
                <p className="muted" data-testid="member-cards-app">{appCard ? t('cards.appActive', { at: appCard.IssuedAt }) : t('cards.appNone')}</p>
                {note ? <Notice kind="success">{note}</Notice> : null}
                {data.cards.length === 0 ? <EmptyState>{t('cards.none')}</EmptyState> : (
                    <table className="table" data-testid="member-cards-table">
                        <thead>
                            <tr>
                                <th>{t('cards.col.kind')}</th>
                                <th>{t('cards.col.state')}</th>
                                <th>{t('cards.col.issued')}</th>
                                <th>{t('cards.col.cancelled')}</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {data.cards.map((c) => (
                                <tr key={c.CardID} data-testid={`member-card-${String(c.CardID)}`} data-status={c.Status}>
                                    <td>{c.Kind === 'app' ? t('cards.kindApp') : t('cards.kindPrint', { n: c.PrintNo })}</td>
                                    <td><Badge tone={c.Status === 'active' ? 'success' : 'neutral'}>{c.Status === 'active' ? t('cards.active') : t('cards.cancelled')}</Badge></td>
                                    <td>{c.IssuedAt}{c.IssuedByName ? ` · ${c.IssuedByName}` : ''}</td>
                                    <td>{c.CancelledAt ? `${c.CancelledAt} · ${c.CancelledByName || t('common.dash')} · ${t(`cards.reason.${c.CancelReason || 'lost'}`)}` : t('common.dash')}</td>
                                    <td>
                                        <div className="actionrow">
                                            {c.Status === 'active' && c.Kind === 'print' && canEdit ? (
                                                <ActionButton label={t('cards.pdf')} look="ghost" testid={`member-card-${String(c.CardID)}-pdf`}
                                                    run={() => files.pdf(c.CardID, lang, fileName(c.PrintNo))} />
                                            ) : null}
                                            {c.Status === 'active' && (canEdit || left) ? (
                                                <ActionButton label={t('cards.cancel')} look="ghost" tone="danger" testid={`member-card-${String(c.CardID)}-cancel`}
                                                    confirm={{ title: t('cards.cancelTitle', { name }), body: t(`cards.cancelBody.${reasonOf(c)}`), okLabel: t('cards.cancel') }}
                                                    run={() => svc.cancel(c.CardID, reasonOf(c))} onDone={() => { setNote(null); void load(); }} />
                                            ) : null}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {canEdit ? (
                    <div className="actionrow">
                        <ActionButton label={t('cards.print')} look="btn" testid="member-card-print"
                            confirm={{ title: t('cards.printTitle', { name }), body: t('cards.printBody'), okLabel: t('cards.print') }}
                            run={async () => {
                                const r = await svc.print(memberID);
                                if (!r.success || !r.data) return r;
                                const f = await files.pdf(r.data.CardID, lang, fileName(r.data.PrintNo));
                                setNote(f.success ? t('cards.printed', { file: f.data?.FileName ?? '' }) : (f.error ?? ''));
                                return r;
                            }}
                            onDone={() => { void load(); }} />
                    </div>
                ) : null}
            </div>
        </Panel>
    );
};
