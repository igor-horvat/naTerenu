import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * "SHARE" OF A SLIP (task 13; PLAN §4.4 step 5): the slip's PDF, or its barcode as a picture, to another app -- a banking
 * app that reads a slip from a picture or a PDF (which ones do is not researched), mail, a chat. The file is fetched from
 * the API WITH THE SESSION'S TOKEN into the app's cache (expo-file-system), then the system's share sheet (expo-sharing)
 * takes it. The browser's version is slipFiles.web.ts. Nothing is kept: the cache is the OS's to clear.
 */
/** iOS's type of a file we share (task 19 shares an announcement's pictures too). */
const UTI_OF: Record<string, string> = { 'application/pdf': 'com.adobe.pdf', 'image/png': 'public.png', 'image/jpeg': 'public.jpeg', 'image/heic': 'public.heic', 'image/webp': 'org.webmproject.webp' };

export async function shareSlipFile(url: string, name: string, mimeType: string, headers: Record<string, string>, dialogTitle: string): Promise<'shared' | 'unavailable'> {
    if (!(await Sharing.isAvailableAsync())) return 'unavailable';
    const target = new File(Paths.cache, name);
    if (target.exists) target.delete();
    const file = await File.downloadFileAsync(url, target, { headers });
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle, UTI: UTI_OF[mimeType] });
    return 'shared';
}
