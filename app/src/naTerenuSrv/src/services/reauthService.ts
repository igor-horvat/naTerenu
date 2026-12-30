import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';

// The password step-up, for BOTH consoles (task 75: it sat in adminService.ts, which only our build carries). POST
// /user/reauth checks the caller's own password and works for every signed-in user: our admin, and a club's board for
// the bank accounts, the president's and the money roles, the criminal-record data. The proof goes to the
// @RequireReauth calls as X-Reauth-Proof (utils/reauth.ts). ActionButton's `reauth` is the one caller.
export const useReauthService = () => {
    const { post } = useApiClient();

    const reauth = (password: string): Promise<ApiResponse<{ ReauthProof: string; ExpiresInSeconds: number; ExpiresAt: string }>> =>
        post<{ ReauthProof: string; ExpiresInSeconds: number; ExpiresAt: string }>('/api/v1/user/reauth', { Password: password });

    return { reauth };
};
