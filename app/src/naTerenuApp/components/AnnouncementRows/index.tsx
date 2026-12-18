import React from 'react';
import { useTranslation } from 'react-i18next';
import { isUnreadAnnouncement, type AnnouncementRow } from '@library/services/clubAnnouncementsService';

import { Row } from '../Row';
import { announcementRow } from '../../utils/messagesSegments';

/**
 * Rows of the clubs' announcements that reached me or that I wrote (task 19): Poruke › Obavijesti (Početna draws its own rows in
 * this order since task 48). AN IMPORTANT ONE NOT YET OPENED COMES FIRST (PLAN §4.10: "it stays on top of Home until opened"), then
 * the newest. Since task 55 each is a `Row` (utils/messagesSegments.ts `announcementRow`): bold until opened and "Novo" in words
 * (the 12 pt ● went), "❗ Važno" on the right, "ispravljeno" / "povučeno" said, never hidden. A tap opens it (that is what
 * "seen by" counts).
 */
export const sortAnnouncements = (rows: AnnouncementRow[]): AnnouncementRow[] => [...rows].sort((a, b) => {
    const pin = (r: AnnouncementRow): number => (r.IsImportant === 1 && isUnreadAnnouncement(r) ? 1 : 0);
    return pin(b) - pin(a) || String(b.SentAt).localeCompare(String(a.SentAt)) || b.AnnouncementID - a.AnnouncementID;
});

export function AnnouncementRows({ rows, showClub, onOpen, testIDPrefix = 'ann-row' }: {
    rows: AnnouncementRow[]; showClub: boolean; onOpen: (id: number) => void; testIDPrefix?: string;
}) {
    const { t } = useTranslation('app');
    return (
        <>
            {sortAnnouncements(rows).map((a) => {
                const row = announcementRow(a, showClub, t);
                return (
                    <Row
                        key={a.AnnouncementID}
                        icon={row.icon}
                        title={row.title}
                        line={row.line}
                        strong={row.strong}
                        value={row.value}
                        valueTone={row.valueTone}
                        valueLine={row.valueLine}
                        onPress={() => onOpen(a.AnnouncementID)}
                        testID={`${testIDPrefix}-${a.AnnouncementID}`}
                    />
                );
            })}
        </>
    );
}
