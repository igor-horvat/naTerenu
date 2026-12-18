import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

export interface LanguageEntity {
    LangID: number;
    LangISO: string;
    LangName: string;
}

export interface ThemeEntity {
    ThemeID: number;
    ThemeName: string;
}

export const useDefaultsService = () => {
    const { get } = useApiClient();

    const getLanguages = (): Promise<ApiResponse<LanguageEntity[] | LanguageEntity>> =>
        get<LanguageEntity[] | LanguageEntity>('/api/v1/defaults/languages');

    const getThemes = (): Promise<ApiResponse<ThemeEntity[] | ThemeEntity>> =>
        get<ThemeEntity[] | ThemeEntity>('/api/v1/defaults/themes');

    /** AppConfig's public key / value pairs. Public. */
    const getAppConfig = (): Promise<ApiResponse<Record<string, string>>> =>
        get<Record<string, string>>('/api/v1/defaults/appconfig');

    return {
        getLanguages,
        getThemes,
        getAppConfig,
    };
};

