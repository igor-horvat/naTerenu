import * as crypto from 'crypto';
import { generate } from 'generate-password';
import striptags from 'striptags';

export function executionString(resHrStart: [number, number]): string {
    const executionTime: number[] = process.hrtime(resHrStart);
    return (variousDecimal(executionTime[0] * 1000 + executionTime[1] / 1000000, 3, 3) + ' ms'    );
}

export function doNothing(data: string): string {
    return data + '';
}

export async function delay(ms: number): Promise<unknown> {
    return await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function timeout(ms: number): Promise<unknown> {
    return await new Promise((resolve) => setTimeout(resolve, ms));
}

export function genPass(duzina: number): string {
    const pass: string = generate({
        length: duzina,
        numbers: true,
        symbols: false,
        uppercase: true,
        excludeSimilarCharacters: true,
        strict: true,
    });
    return pass;
}

export function salt(duzina: number): string {
    const calculatedSalt: string = crypto.randomBytes(Math.ceil(duzina / 2)).toString('hex').slice(0, duzina);
    return calculatedSalt;
}

export function kriptiraj(input: string): string {
    const hash: string = crypto.createHash('sha256').update(input).digest('hex');
    return hash;
}

export function stringMaxLength(input: string, max: number): string {
    const realMax: number = input.length > max ? max : input.length;
    return input.substring(0, realMax);
}

export function unprettifyXml(xml: string): string {
    let newXmlDoc = xml;
    newXmlDoc = newXmlDoc.replace(/(\r|\n)/g, '');
    // newXmlDoc = newXmlDoc.replace(/\s+/g, '');
    newXmlDoc = newXmlDoc.replace(/>\s*/g, '>'); // Remove space after >
    newXmlDoc = newXmlDoc.replace(/\s*</g, '<'); // Remove space before <
    return newXmlDoc;
}

export function setCharAt(str: string, index: number, chr: string): string {
    if (index > str.length - 1) {
        return str;
    }
    return str.substring(0, index) + chr + str.substring(index + 1);
}

export function dajRandom(): number {
    const min = 0;
    const max = 9999;
    const randNum: number = Math.ceil(Math.random() * (max - min)) + min;
    return randNum;
}

export function variousDecimal(num: number, min: number, max: number): string {
    let vracam: string;
    const str: string = num.toString();
    let brojDecimala = 0;
    if (str.includes('.') === true) {
        brojDecimala = str.split('.')[1].length;
    }
    if (brojDecimala >= min && brojDecimala <= max) {
        vracam = str;
    } else if (brojDecimala < min) {
        vracam = num.toFixed(min); /// dodaje nule na kraju!
    } else if (brojDecimala > max) {
        vracam = num.toFixed(max); /// tu ima zaokruzivanje sa .5 na vise
    } else {
        vracam = str;  /// ovo se nebi smjelo dogoditi!!!
    }
    return vracam;
}

export function checkFirstEmptyChar(iznos: string, broj: number, brCjelihZnakova: number): string {
    let retData = '';
    if (Number(iznos) < broj) { /// znaci da imamo koeficient manji od 10.00 pa idemo dodavati jedno prazno mjesto odnosno koliko vec treba!
        const str: string = iznos;
        let brojCijelih = 0;
        if (str.includes('.') === true) {
            brojCijelih = str.split('.')[0].length;
        }
        while (brojCijelih < brCjelihZnakova) {
            retData = retData + ' ';
            brojCijelih = brojCijelih + 1;
        }
        retData = retData + iznos;
    } else {
        retData = iznos;
    }
    return retData;
}

export function htmlMailToTextMail(htmlMail: string): string {
    let textMail: string = striptags(htmlMail, [], '\n');
    do {
        textMail = textMail.replace(/\n\n/g, '\n');
    } while (textMail.includes('\n\n') === true);
    textMail = textMail.replace(/&nbsp;/g, '');
    return textMail;
}

export function zeroPad(num: number, size: number): string {
    let str: string = num.toString();
    while (str.length < size) {
        str = '0' + str;
    }
    return str;
}
