import { useCallback, useEffect, useState } from 'react';
import { useMedicalService, type MedicalIconRow } from '@library/services/medicalService';

/**
 * The medical icons of a roster (`{ groupID }`) or of an occurrence's list (`{ eventID, date }`; the RSVP list and the
 * attendance sheet) -- task 20. READ ONCE WHEN THE SCREEN OPENS (and on `reload`, a pull to refresh): every staff read is a
 * logged look (the API writes the sensitive-data log), so a socket event, a timer or a return to the foreground NEVER
 * reads them again. `icons` is null while loading or when this role sees no medical data (`my.CanSee 0`: the icon stays grey).
 */
export function useMedicalIcons(source: { groupID: number } | { eventID: number; date: string } | null): {
    icons: Map<number, MedicalIconRow> | null; reload: () => Promise<void>;
} {
    const svc = useMedicalService();
    const [icons, setIcons] = useState<Map<number, MedicalIconRow> | null>(null);
    const key = !source ? '' : 'groupID' in source ? `g:${String(source.groupID)}` : `e:${String(source.eventID)}:${source.date}`;
    const reload = useCallback(async () => {
        if (!source) return;
        const r = 'groupID' in source ? await svc.group(source.groupID) : await svc.event(source.eventID, source.date);
        setIcons(r.success && r.data && Number(r.data.my.CanSee) === 1 ? new Map(r.data.members.map((m) => [m.MemberID, m])) : null);
        // svc is a fresh object every render; the source is in `key`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    useEffect(() => { void reload(); }, [reload]);
    return { icons, reload };
}
