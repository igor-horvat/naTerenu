import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { LoginDto, LoginReturn } from './swaggerTypes';

export const useLoginService = () => {
    const { post } = useApiClient();

    const login = (payload: LoginDto): Promise<ApiResponse<LoginReturn>> => {
        return post<LoginReturn>('/api/v1/login', payload);
    };

    return { login };
};

