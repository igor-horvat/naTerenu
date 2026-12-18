import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** What `useApiClient().upload` takes. */
export interface PickedFile { uri: string; type: string; name: string; }

/** The longest side a photo is sent at. The API takes 20 MB; this keeps uploads small. */
const MAX_SIDE = 2048;

export type PickResult =
    | { ok: true; file: PickedFile }
    | { ok: false; reason: 'cancelled' | 'denied' | 'failed' };

/**
 * A photo from the camera or the library, RESIZED ON THE PHONE before it is sent
 * (devel-PLAN 9A.2 decision 5): the longest side at most 2048 px, re-saved as JPEG.
 * Re-saving is also what turns an iPhone's HEIC into a JPEG every viewer can open.
 */
export const pickPhoto = async (
    source: 'camera' | 'library',
    /** Square crop in the system picker, and at most `maxSide` px — for an avatar. */
    shape: { square?: boolean; maxSide?: number } = {},
): Promise<PickResult> => {
    const maxSide = shape.maxSide ?? MAX_SIDE;
    try {
        const perm = source === 'camera'
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) { return { ok: false, reason: 'denied' }; }

        const opts: ImagePicker.ImagePickerOptions = {
            mediaTypes: ['images'], quality: 1, exif: false,
            ...(shape.square ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : {}),
        };
        const res = source === 'camera'
            ? await ImagePicker.launchCameraAsync(opts)
            : await ImagePicker.launchImageLibraryAsync(opts);
        if (res.canceled || !res.assets?.[0]) { return { ok: false, reason: 'cancelled' }; }

        const a = res.assets[0];
        const ctx = ImageManipulator.manipulate(a.uri);
        if (Math.max(a.width, a.height) > maxSide) {
            ctx.resize(a.width >= a.height ? { width: maxSide } : { height: maxSide });
        }
        const image = await ctx.renderAsync();
        const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
        const base = (a.fileName ?? 'photo').replace(/\.[^.]+$/, '');
        return { ok: true, file: { uri: saved.uri, type: 'image/jpeg', name: `${base}.jpg` } };
    } catch {
        return { ok: false, reason: 'failed' };
    }
};

export type PickManyResult =
    | { ok: true; files: PickedFile[] }
    | { ok: false; reason: 'cancelled' | 'denied' | 'failed' };

/**
 * Up to `limit` photos at once (the chat, task 18; weAndMe's pickPhotos): each resized on the phone like pickPhoto (the
 * longest side 2048 px, re-saved as JPEG). The camera gives one; the library several, in the order picked.
 */
export const pickPhotos = async (source: 'camera' | 'library', limit = 10): Promise<PickManyResult> => {
    try {
        const perm = source === 'camera'
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) { return { ok: false, reason: 'denied' }; }
        const opts: ImagePicker.ImagePickerOptions = {
            mediaTypes: ['images'], quality: 1, exif: false,
            ...(source === 'library' && limit > 1 ? { allowsMultipleSelection: true, selectionLimit: limit, orderedSelection: true } : {}),
        };
        const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
        if (res.canceled || !res.assets?.length) { return { ok: false, reason: 'cancelled' }; }
        const files: PickedFile[] = [];
        for (const a of res.assets.slice(0, limit)) {
            const ctx = ImageManipulator.manipulate(a.uri);
            if (Math.max(a.width, a.height) > MAX_SIDE) {
                ctx.resize(a.width >= a.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
            }
            const image = await ctx.renderAsync();
            const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
            const base = (a.fileName ?? `photo${files.length + 1}`).replace(/\.[^.]+$/, '');
            files.push({ uri: saved.uri, type: 'image/jpeg', name: `${base}.jpg` });
        }
        return { ok: true, files };
    } catch {
        return { ok: false, reason: 'failed' };
    }
};
