/**
 * "SHARE" OF A SLIP IN A BROWSER (task 13; slipFiles.ts is the phone's): the file is fetched with the session's token;
 * where the browser can share a file (a phone's browser) the share sheet takes it, elsewhere it is downloaded.
 */
export async function shareSlipFile(url: string, name: string, mimeType: string, headers: Record<string, string>, dialogTitle: string): Promise<'shared' | 'unavailable'> {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const file = new File([blob], name, { type: mimeType });
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
        try { await nav.share({ files: [file], title: dialogTitle }); } catch { /* the sheet was closed */ }
        return 'shared';
    }
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
    return 'shared';
}
