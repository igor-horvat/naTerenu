import { useApiClient } from '@library/providers';
import type { ApiResponse } from '@library/types';
import type { UserSettingsData } from '../stores/useUserSettingsStore';

export const useSettingsService = () => {
    const { get, put } = useApiClient();

    const getUserSettings = (): Promise<ApiResponse<UserSettingsData>> =>
        get<UserSettingsData>('/api/v1/user/settings/me');

    const saveUserSettings = (data: UserSettingsData): Promise<ApiResponse<{ success: boolean }>> =>
        put<{ success: boolean }>('/api/v1/user/settings/me', data);

    /** Text size (DB 23): its own route, so the settings save above stays four fields. */
    const saveFontSize = (fontSizeID: number): Promise<ApiResponse<{ FontSizeID: number }>> =>
        put<{ FontSizeID: number }>('/api/v1/user/settings/me/font-size', { FontSizeID: fontSizeID });

    return { getUserSettings, saveUserSettings, saveFontSize };
};
