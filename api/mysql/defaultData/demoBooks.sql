-- Na Terenu DEMO DATA, part 16: THE BOOKS of "NK Primjer" (task 23; PLAN §4.14 step 6) -- knjiga blagajne and knjiga primitaka i
-- izdataka need a header and enough rows to run onto a second page.
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoTreasury.sql -- also into a database that already holds the demo data
-- of an earlier task. Idempotent: the entries come only while the demo club has none of them (the first one's text is the mark).
-- Written through the real procedures. Fixed days in NOVEMBER 2026 (October is closed in the cash box: demoTreasury.sql):
--   * THE HEADER the law asks (PNR čl. 54 st. 6): the president writes the club's RNO number (MADE UP: 900150) and the activity code
--     (93.12, NKD 2007 "Djelatnosti sportskih klubova" -- which code the books want is a question for the accountant), only where empty.
--   * THE TREASURER'S CASH, 1.-12.11.2026: the bar's takings at the home matches and the U9 tournament (šank), the tournament's entry
--     fees (kotizacija), a cash donation, and small expenses -- water and juice, the referees, fuel for the away match, first aid,
--     balls, washing the kits: 30 uplatnice / isplatnice. One more expense typed with the wrong amount and REVERSED (a storno pair:
--     the two rows net to zero in both books; the storno is dated the day the seed runs).
--   * With task 22's rows the cash book has 38 rows (two pages: "Prijenos" / "Donos"); the receipts book every cash and bank
--     receipt and expenditure; the deposit of 12.11. is in the cash book and in neither total of the receipts book.
-- The books themselves are drawn when asked: Blagajna › Knjige in the console (blagajnik@ or predsjednik@).
SET @db_club  = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @db_treas = (SELECT `UserID` FROM `Users` WHERE `Email` = 'blagajnik@naterenu.test');
SET @db_pres  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test');
SET @db_cash  = (SELECT `AccountID` FROM `TreasuryAccounts` WHERE `ClubID` = @db_club AND `Kind` = 'cash');

-- the header: only what is empty (the president's own proc)
SET @db_hdr = JSON_OBJECT();
SET @db_hdr = IF((SELECT `RnoNumber` FROM `Clubs` WHERE `ClubID` = @db_club) = '', JSON_SET(@db_hdr, '$.RnoNumber', '900150'), @db_hdr);
SET @db_hdr = IF((SELECT `ActivityCode` FROM `Clubs` WHERE `ClubID` = @db_club) = '', JSON_SET(@db_hdr, '$.ActivityCode', '93.12'), @db_hdr);
SET @db_hdruser = IF(JSON_LENGTH(@db_hdr) > 0 AND @db_club IS NOT NULL, IFNULL(@db_pres, 0), 0);
CALL `ClubUpdate`(@db_hdruser, IFNULL(@db_club, 0), @db_hdr);

SET @db_new  = IF(@db_club IS NOT NULL AND @db_treas IS NOT NULL AND @db_cash IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM `TreasuryEntries` e WHERE e.`ClubID` = @db_club AND e.`Description` = 'Šank: utakmica U13 protiv NK Uzorak'), 1, 0);
SET @db_user = IF(@db_new = 1, @db_treas, 0);
SET @db_c    = IFNULL(@db_club, 0);
SET @db_a    = IFNULL(@db_cash, 0);

CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-01', 'in',  8640, 'bar',       'Šank: utakmica U13 protiv NK Uzorak', '', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-01', 'out', 2380, 'other',     'Voda i sokovi za utakmicu U13', 'Konzum d.d.', 0, NULL, NULL, '0112-4471', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-01', 'out', 6000, 'competition', 'Suci: utakmica U13 (glavni i pomoćni)', 'Zbor sudaca Zagreb', 0, NULL, NULL, 'ZS-311', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-02', 'in',  5000, 'donation',  'Donacija roditelja za opremu', 'Marko Šimić', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-02', 'out', 1290, 'equipment', 'Prva pomoć: zavoji, led u spreju', 'Ljekarna Đurđevac', 0, NULL, NULL, 'R-2231', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-03', 'in',  1500, 'event_fee', 'Kotizacija: turnir U9 (NK Kustošija)', 'NK Kustošija', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-03', 'in',  1500, 'event_fee', 'Kotizacija: turnir U9 (NK Špansko)', 'NK Špansko', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-03', 'in',  1500, 'event_fee', 'Kotizacija: turnir U9 (NK Ivančica)', 'NK Ivančica', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-04', 'in',  6210, 'bar',       'Šank: turnir U9, prvi dan', '', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-04', 'out', 3450, 'other',     'Medalje i pehari za turnir U9', 'Graviranje Čulić', 0, NULL, NULL, '45/2026', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-05', 'in',  4870, 'bar',       'Šank: turnir U9, drugi dan', '', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-05', 'out', 2000, 'competition', 'Delegat i zapisničar turnira U9', 'Željko Žagar', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-05', 'out', 1640, 'other',     'Kava, čaj i sendviči za suce i delegata', 'Pekara Šestine', 0, NULL, NULL, 'R-88', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-06', 'out', 4500, 'travel',    'Gorivo: gostovanje U11 u Čakovcu', 'INA d.d.', 0, NULL, NULL, '7741-22', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-06', 'out', 1200, 'travel',    'Cestarina Zagreb – Čakovec i natrag', 'HAC d.o.o.', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-07', 'in',  3920, 'bar',       'Šank: utakmica U11 protiv NK Đakovo', '', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-07', 'out', 1860, 'other',     'Voda i sokovi za utakmicu U11', 'Konzum d.d.', 0, NULL, NULL, '0112-4502', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-07', 'out', 4000, 'competition', 'Suci: utakmica U11', 'Zbor sudaca Zagreb', 0, NULL, NULL, 'ZS-318', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-08', 'in',  2500, 'donation',  'Donacija: obrt Šime Žužić za loptice', 'Obrt Žužić', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-08', 'out', 7990, 'equipment', 'Lopte br. 4 (5 kom.) za U11', 'Šport Primjer d.o.o.', 0, NULL, NULL, 'R-131/2026', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-08', 'in',  4410, 'bar',       'Šank: utakmica U13 protiv HNK Gorica', '', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-09', 'out', 1800, 'other',     'Pranje dresova U13', 'Praonica Bistra', 0, NULL, NULL, '0461', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-09', 'out',  960, 'other',     'Vreće za smeće i sredstvo za čišćenje svlačionice', 'Bauhaus', 0, NULL, NULL, '3307', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-10', 'in',  3000, 'other',     'Prodaja starih dresova roditeljima', '', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-10', 'out', 2480, 'equipment', 'Čunjevi i markeri za trening U9', 'Decathlon', 0, NULL, NULL, '2026-55871', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-11', 'in',  2760, 'bar',       'Šank: trening utakmica seniora', '', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-11', 'out', 1500, 'travel',    'Parkiranje: turnir U13 u Velikoj Gorici', 'Gradski parking', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-12', 'in',  1800, 'event_fee', 'Kotizacija: turnir U9 (NK Šestine, kasna prijava)', 'NK Šestine', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-12', 'out', 1150, 'bank_fees', 'Naknada za polog gotovine na šalteru', 'Banka', 0, NULL, NULL, '', 0, 0);
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-12', 'out', 2650, 'other',     'Poštarina i tiskanje obavijesti za roditelje', 'Hrvatska pošta d.d.', 0, NULL, NULL, '', 0, 0);
-- typed with the wrong amount, then reversed: the storno pair
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-12', 'out', 4990, 'equipment', 'Golmanske rukavice (krivi iznos)', 'Šport Primjer d.o.o.', 0, NULL, NULL, 'R-135/2026', 0, 0);
SET @db_wrong = (SELECT e.`EntryID` FROM `TreasuryEntries` e WHERE e.`ClubID` = @db_c AND e.`Description` = 'Golmanske rukavice (krivi iznos)' AND e.`StornoByEntryID` IS NULL AND @db_new = 1 LIMIT 1);
CALL `ClubTreasuryEntryStorno`(@db_user, IFNULL(@db_wrong, 0), 'Upisan iznos 49,90 umjesto 39,90; ispravan unos slijedi');
CALL `ClubTreasuryEntrySave`(@db_user, @db_c, 0, @db_a, NULL, '2026-11-12', 'out', 3990, 'equipment', 'Golmanske rukavice', 'Šport Primjer d.o.o.', 0, NULL, NULL, 'R-135/2026', 0, 0);
