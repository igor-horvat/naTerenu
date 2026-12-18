/**
 * What a file IS, from its first bytes — never from the name or the client's label.
 * Lifted out of the copied platform's notes module when that module was left behind;
 * the avatar upload is its only user here.
 */
export interface SniffedType { mime: string; ext: string; }

export const sniffFileType = (buf: Buffer): SniffedType | null => {
    if (buf.length < 12) { return null; }
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) { return { mime: 'image/jpeg', ext: 'jpg' }; }
    if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        return { mime: 'image/png', ext: 'png' };
    }
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
        return { mime: 'image/webp', ext: 'webp' };
    }
    // HEIC / HEIF, as an iPhone camera writes it: an ISO box 'ftyp' at offset 4.
    if (buf.toString('ascii', 4, 8) === 'ftyp' && ['heic', 'heix', 'hevc', 'mif1', 'msf1'].includes(buf.toString('ascii', 8, 12))) {
        return { mime: 'image/heic', ext: 'heic' };
    }
    if (buf.toString('ascii', 0, 5) === '%PDF-') { return { mime: 'application/pdf', ext: 'pdf' }; }
    return null;
};
