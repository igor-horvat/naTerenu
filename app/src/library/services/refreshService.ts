import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

export const useRefreshService = () => {
    const { get } = useApiClient();

    const clear = (): Promise<ApiResponse<boolean>> => get<boolean>('/api/v1/refresh/clear');
    const token = (): Promise<ApiResponse<string>> => get<string>('/api/v1/refresh/token');

    return {
        clear,
        token,
    };
};

