import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useChatService, type ChatAdminCounts } from '@library/services/chatService';
import { KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';

/**
 * OUR ADMIN'S VIEW OF A CLUB'S CHAT (PLAN §2.1, §4.9 rule 9; task 18): COUNTS ONLY -- conversations by kind, members,
 * messages, the last message's time, reports, concerns and kept copies. The API has no route that would give our admin a
 * text, a name or a conversation (AdminClubChatCounts); this panel could not show one if it tried.
 */
export function ChatCountsPanel({ clubID }: { clubID: number }) {
    const { t } = useTranslation('srv');
    const chat = useChatService();
    const [data, setData] = useState<ChatAdminCounts['chat'] | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        void chat.adminCounts(clubID).then((r) => {
            if (r.success && r.data) { setData(r.data.chat); setError(null); } else setError(r.error ?? t('clubDetail.chat.failed'));
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    return (
        <Panel title={t('clubDetail.chat.title')} hint={t('clubDetail.chat.hint')}>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {!data && !error ? <Spinner /> : null}
            {data ? (
                <div data-testid="club-chat-counts">
                    <KV label={t('clubDetail.chat.conversations')}>
                        {String(data.Conversations)} ({t('clubDetail.chat.byKind', { g: data.Groups, p: data.Parents, c: data.Custom, pl: data.Player, d: data.Direct })})
                    </KV>
                    <KV label={t('clubDetail.chat.members')}>{String(data.Members)}</KV>
                    <KV label={t('clubDetail.chat.messages')}>{String(data.Messages)}</KV>
                    <KV label={t('clubDetail.chat.last')}>{data.LastMessageAt ? formatDateTime(data.LastMessageAt) : '—'}</KV>
                    <KV label={t('clubDetail.chat.reports')}>{`${String(data.ReportsOpen)} / ${String(data.ReportsHandled)}`}</KV>
                    <KV label={t('clubDetail.chat.concerns')}>{`${String(data.ConcernsOpen)} / ${String(data.ConcernsHandled)}`}</KV>
                    <KV label={t('clubDetail.chat.kept')}>{String(data.Kept)}</KV>
                </div>
            ) : null}
        </Panel>
    );
}
