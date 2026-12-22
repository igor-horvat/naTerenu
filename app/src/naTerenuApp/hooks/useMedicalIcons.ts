import { useCallback, useEffect, useState } from 'react';
import { useLessonsService } from '@library/services/lessonsService';
import { useMedicalService, type MedicalIconRow } from '@library/services/medicalService';

/**
 * The medical icons of a roster (`{ groupID }`) or of an occurrence's list (`{ eventID, date }`; the RSVP list and the
 * attendance sheet) -- task 20 -- or of a private lesson's players (`{ lessonID }`; its page, for the coach and the board: task 72). READ ONCE WHEN THE SCREEN OPENS (and on `reload`, a pull to refresh): every staff read is a
 * logged look (the API writes the sensitive-data log), so a socket event, a timer or a return to the foreground NEVER
 * reads them again. `icons` is null while loading or when this role sees no medical data (`my.CanSee 0`: the icon stays grey).
 */
export function useMedicalIcons(source: { groupID: number } | { eventID: number; date: string } | { lessonID: number } | null): {
    icons: Map<number, MedicalIconRow> | null; reload: () => Promise<void>;
} {
    const svc = useMedicalService();
    const lessons = useLessonsService();
    const [icons, setIcons] = useState<Map<number, MedicalIconRow> | null>(null);
    const key = !source ? '' : 'groupID' in source ? `g:${String(source.groupID)}` : 'lessonID' in source ? `l:${String(source.lessonID)}` : `e:${String(source.eventID)}:${source.date}`;
    const reload = useCallback(async () => {
        if (!source) return;
        const r = 'groupID' in source ? await svc.group(source.groupID) : 'lessonID' in source ? await lessons.medical(source.lessonID) : await svc.event(source.eventID, source.date);
        setIcons(r.success && r.data && Number(r.data.my.CanSee) === 1 ? new Map(r.data.members.map((m) => [Number(m.MemberID), m as MedicalIconRow])) : null);
        // svc and lessons are fresh objects every render; the source is in `key`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    useEffect(() => { void reload(); }, [reload]);
    return { icons, reload };
}
