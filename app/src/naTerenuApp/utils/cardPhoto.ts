import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { pickPhoto } from './pickAttachment';

/**
 * A PHOTO FOR A MEMBERSHIP CARD, ON THIS PHONE ONLY (PLAN §4.23 step 1; task 78): picked by the holder (own, a parent) after the
 * page asked, squared, at most 360 px, kept as a small JPEG data URI in stores/useCardsStore -- never uploaded, the club never
 * sees it; a sign-out and "Obriši podatke aplikacije" wipe it.
 */
export async function pickCardPhoto(source: 'camera' | 'library'): Promise<{ ok: true; uri: string } | { ok: false; reason: 'cancelled' | 'denied' | 'failed' }> {
    const r = await pickPhoto(source, { square: true, maxSide: 360 });
    if (!r.ok) return r;
    try {
        const image = await ImageManipulator.manipulate(r.file.uri).renderAsync();
        const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
        return saved.base64 ? { ok: true, uri: `data:image/jpeg;base64,${saved.base64}` } : { ok: false, reason: 'failed' };
    } catch {
        return { ok: false, reason: 'failed' };
    }
}
