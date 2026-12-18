# Samples

`rno-sample.csv` is a **made-up** file in the shape we expect of the Ministry of Finance's public RNO
register CSV (banovac.mfin.hr/rnoprt; PLAN §10 outside step 6): 16 invented organisations with
valid OIB check digits, `;` as the separator, UTF-8. Task 07 was built on it. No row is a real
organisation; the OIBs start with `99000001`.

The real file may name its columns differently: `src/modules/core/clubs/rnoCsv.ts` finds columns by
header (`HEADERS`), so a new header name is one word added there. Upload the real file with the
console's "RNO registar" and read the dry run before applying.

`clanovi-primjer.xlsx` and `clanovi-primjer.csv` are a **made-up** club's members list as a club
would keep it (task 09; PLAN §10 outside step 2: the pilot club's real Excel is not here yet), written
by `node bin/makeImportSample.js`: 24 rows under a secretary's own headers ("R.br.", "Prezime i
ime", "Selekcija", "Datum upisa", "Mobitel" …), dates as text in several forms, as date cells and
as an Excel serial number, an OIB and a phone typed as numbers, six members without an OIB. With
the groups U9 / U11 / U13 in the club the dry run says **19 new, 2 duplicates (rows 18 and 19), 3
wrong (row 20 a bad OIB, 21 the 31st of February, 22 the group U15), 2 with a warning (rows 6 and
15)**. The CSV is the same list with `;` and Windows-1250, as Croatian Excel saves it. Nobody in it
is real; the e-mails are `@example.com`.
