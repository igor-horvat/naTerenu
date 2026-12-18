import { describe, expect, it } from '@jest/globals';
import { avatarPath } from './avatar';

describe('avatarPath', () => {
    it('turns a private key into the streaming path, versioned by the key', () => {
        expect(avatarPath(7, 'avatars/1a2b3c4d-5e6f-7a8b-9c0d-112233445566.jpg')).toBe('/api/v1/user/avatar/7?v=1a2b3c4d');
    });
    it('gives a different path for a replaced avatar', () => {
        expect(avatarPath(7, 'avatars/aaaaaaaa-0000.jpg')).not.toBe(avatarPath(7, 'avatars/bbbbbbbb-0000.jpg'));
    });
    it('is null for no avatar', () => {
        expect(avatarPath(7, null)).toBeNull();
        expect(avatarPath(7, '')).toBeNull();
    });
    it('never hands out another kind of key', () => {
        expect(avatarPath(7, 'notes/2/x.jpg')).toBeNull();
    });
    it('passes legacy URLs and image data URIs through', () => {
        expect(avatarPath(7, 'https://x/avatars/a.jpg')).toBe('https://x/avatars/a.jpg');
        expect(avatarPath(7, 'data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    });
});
