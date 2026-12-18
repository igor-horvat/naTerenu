import React from 'react';
import { useTranslation } from 'react-i18next';
import { isOpenForMe, type PollRow } from '@library/services/glasService';

import { Row } from '../Row';
import { pollRow } from '../../utils/messagesSegments';

/**
 * Rows of the polls asked of me or asked by me (task 24): Poruke › Ankete (Početna draws its own rows in this order since task 48).
 * OPEN AND NOT ANSWERED FIRST, then the newest. Since task 55 each is a `Row` (utils/messagesSegments.ts `pollRow`): bold and
 * "čeka vaš odgovor" first on its line while it waits for me (the 12 pt ● went), the state (open until …, answered, closed) and THE ADVISORY
 * NOTICE ("savjetodavno") on every row -- a poll decides nothing (PLAN §4.15). A tap opens it.
 */
export const sortPolls = (rows: PollRow[]): PollRow[] => [...rows].sort((a, b) =>
    Number(isOpenForMe(b)) - Number(isOpenForMe(a)) || String(b.CreatedAt).localeCompare(String(a.CreatedAt)) || b.PollID - a.PollID);

export function PollRows({ rows, showClub, onOpen, testIDPrefix = 'poll-row' }: {
    rows: PollRow[]; showClub: boolean; onOpen: (id: number) => void; testIDPrefix?: string;
}) {
    const { t } = useTranslation('app');
    return (
        <>
            {sortPolls(rows).map((p) => {
                const row = pollRow(p, showClub, t);
                return (
                    <Row
                        key={p.PollID}
                        icon={row.icon}
                        title={row.title}
                        line={row.line}
                        strong={row.strong}
                        // the whole line: "savjetodavno" is on every poll row (§4)
                        wrap
                        onPress={() => onOpen(p.PollID)}
                        testID={`${testIDPrefix}-${p.PollID}`}
                    />
                );
            })}
        </>
    );
}
