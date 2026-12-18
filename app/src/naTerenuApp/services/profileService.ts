import { useApiClient } from '@library/providers';
import type { ApiResponse } from '@library/types';

/**
 * The user's own profile.
 *
 * `GET /user/profile/me` answers with the user row itself, so this service is a
 * thin pair of calls plus the password change.
 */
export interface ProfileEntity {
    UserID: number;
    Email: string | null;
    Phone: string | null;
    Name: string;
    Surname: string;
    ProfilePicture: string | null;
    /** Account created — "member since". */
    FirstDate?: string | null;
    ThemeID: number;
    LangID: number;
    LangISO: string;
    Activity: number;
    Role: number;
}

export interface UpdateProfilePayload {
    Name: string;
    Surname: string;
    Email?: string;
    Phone?: string;
    // Same semantics as the backend column:
    //   undefined → don't touch the avatar
    //   ''        → remove the avatar
    //   otherwise → set new base64 data URI
    ProfilePicture?: string;
}

export const useProfileService = () => {
    const { get, put, upload, delete: del } = useApiClient();

    const getMyProfile = (): Promise<ApiResponse<ProfileEntity | null>> =>
        get<ProfileEntity | null>('/api/v1/user/profile/me');

    // Response includes the canonical avatar after any S3 upload, so the client
    // can render the new URL immediately without re-fetching the profile.
    // profilePicture is omitted when the user didn't touch it, null when cleared.
    const updateProfile = (payload: UpdateProfilePayload): Promise<ApiResponse<{ ok: boolean; profilePicture?: string | null }>> =>
        put<{ ok: boolean; profilePicture?: string | null }>('/api/v1/user/profile/me', payload);

    const updatePassword = (currentPassword: string, newPassword: string): Promise<ApiResponse<boolean>> =>
        put<boolean>('/api/v1/user/password', { CurrentPassword: currentPassword, Password: newPassword });

    /** Avatars are private: the answer is an API path, shown with PrivateImage. */
    const uploadAvatar = (file: { uri: string; type: string; name: string }) =>
        upload<{ profilePicture: string | null }>('/api/v1/user/profile/me/avatar', file);

    const removeAvatar = () => del<{ profilePicture: null }>('/api/v1/user/profile/me/avatar');

    return { getMyProfile, updateProfile, updatePassword, uploadAvatar, removeAvatar };
};
