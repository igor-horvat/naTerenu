import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type {
    NewpasswordDto,
    OnlyEmailDto,
    OnlyUuidDto,
    SignupDto,
    UpdateUserPasswordDto,
    UpdateUserSettingsDto,
} from './swaggerTypes';

export interface UserGetReturn {
    [key: string]: unknown;
}

export const useUserService = () => {
    const { get, post, put } = useApiClient();

    const userGet = (userId: number): Promise<ApiResponse<UserGetReturn>> =>
        get<UserGetReturn>(`/api/v1/user/${userId}`);

    const forgotPassword = (payload: OnlyEmailDto): Promise<ApiResponse<boolean>> =>
        post<boolean>('/api/v1/user/forgotpassword', payload);

    const newPassword = (payload: NewpasswordDto): Promise<ApiResponse<boolean>> =>
        post<boolean>('/api/v1/user/newpassword', payload);

    const updateUserSettings = (payload: UpdateUserSettingsDto): Promise<ApiResponse<boolean>> =>
        put<boolean>('/api/v1/user/settings', payload);

    const updateUserPassword = (payload: UpdateUserPasswordDto): Promise<ApiResponse<boolean>> =>
        put<boolean>('/api/v1/user/password', payload);

    const signup = (payload: SignupDto): Promise<ApiResponse<boolean>> =>
        post<boolean>('/api/v1/user/signup', payload);

    const verifyEmail = (payload: OnlyUuidDto): Promise<ApiResponse<boolean>> =>
        post<boolean>('/api/v1/user/verifyemail', payload);

    const sendVerification = (payload: OnlyEmailDto): Promise<ApiResponse<boolean>> =>
        post<boolean>('/api/v1/user/sendverification', payload);

    return {
        userGet,
        forgotPassword,
        newPassword,
        updateUserSettings,
        updateUserPassword,
        signup,
        verifyEmail,
        sendVerification,
    };
};

