import { chatContext } from './chatRules';

/**
 * The account's own export (GDPR Art. 15 / 20; task 18): UserDataExportGet hands out 'messagesYouSent' with the Body as
 * CIPHERTEXT (the procs never decrypt); the export route opens each one for the person's file here, and nowhere else.
 * `open` is the field-encryption helper's decrypt (FieldCryptoService.decrypt); a body it cannot open becomes null.
 */
export function openExportedMessages(
    sets: Record<string, Array<Record<string, unknown>>>,
    open: (context: string, enc: unknown) => string | null,
): Record<string, Array<Record<string, unknown>>> {
    const rows = sets['messagesYouSent'];
    if (!rows) return sets;
    return {
        ...sets,
        messagesYouSent: rows.map((r) => {
            const enc = r['Body'];
            const body = enc === '' || enc === null || enc === undefined ? '' : open(chatContext(Number(r['ConversationID'])), enc);
            return { ...r, Body: body };
        }),
    };
}
