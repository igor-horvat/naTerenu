/**
 * Avatars are PRIVATE since 2026-10-12: `Users.ProfilePicture` holds an S3 key
 * (avatars/<uuid>.<ext>) and a client is only ever given the API path that streams it,
 * after the "only you" check in `UserAvatarGet`. The key never leaves the API.
 *
 * The path carries a short version taken from the key, so a replaced avatar is a new URL
 * and no image cache shows the old face.
 */
export const avatarPath = (userID: number | string, stored: string | null | undefined): string | null => {
    if (!stored) { return null; }
    if (stored.startsWith('avatars/')) {
        const v = stored.slice(stored.lastIndexOf('/') + 1, stored.lastIndexOf('/') + 9);
        return `/api/v1/user/avatar/${String(userID)}?v=${v}`;
    }
    // Legacy values from before private avatars (a URL, or a data URI saved while S3 was
    // off) are shown as they are; nothing writes them any more.
    return stored.startsWith('http') || stored.startsWith('data:image/') ? stored : null;
};

/** 10 MB; the phone resizes photos before sending them. */
export const MAX_AVATAR_BYTES = 10 * 1024 * 1024;

export const AVATAR_MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic' };
