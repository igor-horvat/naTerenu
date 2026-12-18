#!/usr/bin/env node
/**
 * Writes THE SAMPLE MEMBERS FILE of task 09 (docs/PLAN.md §4.1 step 3, §10 step 2): a MADE-UP club's list as a club
 * would keep it, for the tests (bin/e2eTask09.sh, import.spec.ts) and the demo. The pilot club's real file is outside
 * step 2; until it is here, this is what the import was built on.
 *
 *   node bin/makeImportSample.js     -> docs/samples/clanovi-primjer.xlsx  (Excel: dates as text, as date cells and as a serial number)
 *                                       docs/samples/clanovi-primjer.csv   (the same list as Croatian Excel saves "CSV": ; and Windows-1250)
 *
 * 24 rows under the headers a secretary would write ("R.br.", "Prezime i ime", "Selekcija", "Datum upisa", "Mobitel" ...):
 *   19 new members       mixed date forms, a merged name column, six without an OIB, one of full age
 *    2 duplicates        row 18 = row 3 again (the same OIB, the name in capitals); row 19 = row 12 (the same name and date of birth, no OIB)
 *    3 wrong             row 20 a bad OIB (and a note that starts with "="), row 21 the 31st of February, row 22 a group that does not exist (U15)
 *    2 warnings          row 6 only a birth year, row 15 an e-mail that is not one
 * (row numbers as the file has them: the header is row 1). Groups: U9, U11, U13, as the demo club has them.
 * Every name, address and number is made up; the OIBs only have a valid check digit; e-mails are @example.com.
 */
const fs = require('fs');
const path = require('path');
const writeXlsxFile = require('write-excel-file/node').default;

/** An OIB from ten digits: the check digit by ISO 7064, MOD 11,10. */
function oib(ten) {
    let a = 10;
    for (const ch of ten) {
        a = (a + Number(ch)) % 10;
        if (a === 0) a = 10;
        a = (a * 2) % 11;
    }
    const check = 11 - a;
    return ten + String(check === 10 ? 0 : check);
}
const d = (y, m, day) => new Date(Date.UTC(y, m - 1, day));
/** A number cell: Excel's serial for a date that lost its format, an OIB or a phone typed as a number. */
const n = (v) => ({ num: v });
const serial = (y, m, day) => n(Math.round((Date.UTC(y, m - 1, day) - Date.UTC(1899, 11, 30)) / 86400000));

const HEADERS = ['R.br.', 'Prezime i ime', 'OIB', 'Datum rođenja', 'Spol', 'Adresa', 'Selekcija', 'Datum upisa', 'Ime roditelja', 'E-mail roditelja', 'Mobitel', 'Napomena'];
const o = (i) => oib(String(3141592650 + i * 7919).slice(0, 10));
const ROWS = [
    ['Anić Marko', o(1), '12.5.2017.', 'M', 'Ulica breza 4, 10000 Zagreb', 'U9', '1.9.2024.', 'Ivana Anić', 'ivana.anic@example.com', '091 555 0101', ''],
    ['Barić Lea', o(2), '03.11.2017', 'Ž', 'Lipa 12, 10000 Zagreb', 'U9', '01.09.2024', 'Petar Barić', 'petar.baric@example.com', '098/555-0102', ''],
    ['Cvitan Noa', '', d(2018, 2, 20), 'M', '', 'U9', d(2025, 9, 1), '', '', '', 'donijeti pristupnicu'],
    ['Dujmović Tin', o(4), serial(2017, 7, 4), 'm', 'Jablanova 3, 10090 Zagreb', 'U9', '2.9.2024.', 'Maja Dujmović', 'maja.dujmovic@example.com', n(915550104), ''],
    ['Erceg Petra', '', '2017', 'Ž', '', 'U9', '', 'Sanja Erceg', '', '095 555 0105', ''],
    ['Filipović Jan', o(6), '8.1.2016.', 'M', 'Hrastova 21, 10000 Zagreb', 'U11', '4.9.2023.', 'Luka Filipović', 'luka.filipovic@example.com', '+385 91 555 0106', ''],
    ['Grgić Mia', o(7), '2016-04-15', 'ž', 'Javorova 8, 10000 Zagreb', 'U11', '2023-09-04', 'Ana Grgić', 'ana.grgic@example.com', '091 555 0107', ''],
    ['Horvatinčić Roko', '', '21.6.2016.', 'M', 'Topolska 5, 10410 Velika Gorica', 'U11', '', 'Tea Horvatinčić', 'tea.horvatincic@example.com', '', ''],
    ['Ilić Sara', o(9), '30.9.2015', 'Ž', 'Vrbik 14, 10000 Zagreb', 'U11', '5.9.2022.', 'Marin Ilić', 'marin.ilic@example.com', '099 555 0109', ''],
    ['Jurić Karlo', n(Number(oib('0271828182'))), '5.5.2015.', 'M', 'Brezovička 2, 10020 Zagreb', 'U11', '5.9.2022.', 'Nina Jurić', 'nina.juric@example.com', '091 555 0110', 'alergija na pelud'],
    ['Kralj Dora', '', '11.11.2015.', 'Ž', '', 'U11', '', 'Ivo Kralj', 'ivo.kralj@example.com', '', ''],
    ['Lončar Vito', o(12), '14.2.2014.', 'M', 'Kestenova 9, 10000 Zagreb', 'U13', '6.9.2021.', 'Iva Lončar', 'iva.loncar@example.com', '098 555 0112', ''],
    ['Matić Ena', o(13), '9.10.2014.', 'Ž', 'Borova 31, 10000 Zagreb', 'U13', '6.9.2021.', 'Dario Matić', 'dario.matic@example.com', '091 555 0113', ''],
    ['Novak Leon', '', '1.12.2013.', 'M', '', 'U13', '6.9.2021.', 'Vesna Novak', 'vesna.novak(at)example.com', '095 555 0114', ''],
    ['Orešković Tena', o(15), '17.3.2014.', 'Ž', 'Jasenova 6, 10000 Zagreb', 'U13', '7.9.2020.', 'Goran Orešković', 'goran.oreskovic@example.com', '091 555 0115', ''],
    ['Pavić Fran', o(16), '22.8.2013.', 'M', 'Bukova 17, 10000 Zagreb', 'U13', '7.9.2020.', 'Lidija Pavić', 'lidija.pavic@example.com', '098 555 0116', ''],
    ['BARIĆ LEA', o(2), '3.11.2017.', 'Ž', '', 'U9', '', '', '', '', 'upisana dvaput'],
    ['Kralj Dora', '', '11.11.2015.', 'Ž', '', 'U11', '', '', '', '', ''],
    ['Rakić Ivan', '12345678901', '2.2.2016.', 'M', '', 'U11', '', 'Mirela Rakić', '', '', '=SUM(1;2)'],
    ['Šimić Lana', '', '31.2.2015.', 'Ž', '', 'U11', '', '', '', '', ''],
    ['Tomić Borna', o(21), '6.6.2012.', 'M', 'Grabova 1, 10000 Zagreb', 'U15', '2.9.2019.', 'Zoran Tomić', 'zoran.tomic@example.com', '091 555 0121', ''],
    ['Vidović Zdravko', o(22), '4.4.1975.', 'M', 'Orahova 40, 10000 Zagreb', '', '15.3.2010.', '', 'zdravko.vidovic@example.com', '098 555 0122', 'podupire klub od osnutka'],
    ['Žagar Lucija', o(23), '19.7.2016.', 'Ž', 'Šljivik 3, 10000 Zagreb', 'U11', '4.9.2023.', 'Đurđa Žagar', 'durda.zagar@example.com', '091 555 0123', ''],
    ['Zorić Matej', '', '28.1.2018.', 'M', '', 'U9', '1.9.2025.', 'Kristina Zorić', 'kristina.zoric@example.com', '', ''],
];

const pad = (x) => String(x).padStart(2, '0');
const asText = (v) => (v instanceof Date ? `${v.getUTCDate()}.${v.getUTCMonth() + 1}.${v.getUTCFullYear()}.` : v && typeof v === 'object' ? String(v.num) : String(v));

/** Windows-1250, for the letters this file has. */
const CP1250 = { 'č': 0xe8, 'ć': 0xe6, 'đ': 0xf0, 'š': 0x9a, 'ž': 0x9e, 'Č': 0xc8, 'Ć': 0xc6, 'Đ': 0xd0, 'Š': 0x8a, 'Ž': 0x8e };
const cp1250 = (text) => Buffer.from([...text].map((ch) => CP1250[ch] ?? (ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : 0x3f)));

async function main() {
    const dir = path.join(__dirname, '..', 'docs', 'samples');
    const cell = (v) => (v instanceof Date ? { value: v, type: Date, format: 'dd.mm.yyyy' } : v && typeof v === 'object' ? { value: v.num, type: Number } : { value: String(v), type: String });
    const data = [
        HEADERS.map((h) => ({ value: h, fontWeight: 'bold' })),
        ...ROWS.map((r, i) => [{ value: i + 1, type: Number }, ...r.map(cell)]),
    ];
    const xlsx = await writeXlsxFile(data, { sheet: 'Članovi 2026', columns: [6, 22, 14, 14, 6, 30, 10, 12, 20, 30, 16, 26].map((width) => ({ width })) }).toBuffer();
    fs.writeFileSync(path.join(dir, 'clanovi-primjer.xlsx'), xlsx);
    const q = (s) => (/[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const lines = [HEADERS, ...ROWS.map((r, i) => [String(i + 1), ...r.map(asText)])].map((r) => r.map(q).join(';'));
    fs.writeFileSync(path.join(dir, 'clanovi-primjer.csv'), cp1250(lines.join('\r\n') + '\r\n'));
    console.log(`written: ${ROWS.length} rows -> docs/samples/clanovi-primjer.xlsx and .csv (${pad(ROWS.length)} + the header)`);
}
main().catch((err) => { console.error(err); process.exit(1); });
