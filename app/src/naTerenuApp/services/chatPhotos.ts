import { Platform } from 'react-native';
import { useApiClient } from '@library/providers';
import type { ApiResponse } from '@library/types';
import { chatPhotosPath, type ChatMessage } from '@library/services/chatService';
import type { PickedFile } from '../utils/pickAttachment';

/** Ten resized photos on a slow line take a while; the default timeout is for JSON. */
const PHOTO_UPLOAD_TIMEOUT_MS = 120000;

/** In a browser a picked photo is a blob: / data: URI -- FormData wants the File itself. */
const toWebFile = async (f: PickedFile): Promise<File> => {
    const blob = await (await fetch(f.uri)).blob();
    return new File([blob], f.name, { type: f.type || blob.type || 'image/jpeg' });
};

/**
 * The chat's pictures (task 18): 1 to 10 resized photos and a caption in ONE multipart request (field `files`), the
 * upload being each front end's own (a phone's file URI here, a browser's File in the web build). The API checks rule 6
 * (a conversation with minors takes pictures only when the club switched them on) before it stores anything.
 */
export const useChatPhotos = () => {
    const { uploadFiles } = useApiClient();
    const sendPhotos = async (conversationID: number, files: PickedFile[], caption: string, replyTo = 0): Promise<ApiResponse<ChatMessage>> => {
        const list = Platform.OS === 'web' ? await Promise.all(files.map(toWebFile)) : files;
        return uploadFiles<ChatMessage>(
            chatPhotosPath(conversationID), list as unknown as PickedFile[], 'files',
            { Caption: caption, ...(replyTo > 0 ? { ReplyToMessageID: String(replyTo) } : {}) },
            undefined, { timeoutMs: PHOTO_UPLOAD_TIMEOUT_MS },
        );
    };
    return { sendPhotos };
};
