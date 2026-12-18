import React from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { useApiClient } from '@library/providers';

import configEnv from '../../environment/configEnv';

interface PrivateImageProps {
    /** An API path, e.g. '/api/v1/notes/attachments/12'. */
    path: string;
    style?: StyleProp<ImageStyle>;
    /** 'cover' for thumbnails (the default), 'contain' to show the whole picture. */
    resizeMode?: 'cover' | 'contain';
    /** The picture could not be loaded (task 55: the chat's viewer says so; it stayed black). */
    onError?: () => void;
    /** It loaded (a viewer takes back what onError said). */
    onLoad?: () => void;
}

/**
 * A picture the API streams only to a signed-in member (note attachments, inventory
 * documents, chore and journal photos): never a public URL, so the request carries the session's Authorization
 * header. The API answers with the image and `Cache-Control: private`.
 */
export function PrivateImage({ path, style, resizeMode = 'cover', onError, onLoad }: PrivateImageProps) {
    const { authHeaders } = useApiClient();
    return (
        <Image
            source={{ uri: `${configEnv().api.baseUrl}${path}`, headers: authHeaders() }}
            style={style}
            resizeMode={resizeMode}
            onError={onError}
            onLoad={onLoad}
        />
    );
}
