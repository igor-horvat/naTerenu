-- Na Terenu DEMO DATA, part 15: THE TREASURY of "NK Primjer" (task 22; PLAN §4.14 steps 1-5).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoBackground.sql -- also into a database that already holds the
-- demo data of an earlier task. Idempotent: the entries typed by hand come only while the demo club has none. Written through
-- the real procedures, as the treasurer (blagajnik@naterenu.test). Fixed days, as demoPayments.sql's:
--   * WHAT TASK 14 RECORDED HAS ITS ENTRIES (TreasuryBackfill: nothing new on a fresh build -- PaymentMake made them -- and the
--     transform did it on an older database): Petar Jurić's cash membership = UPLATNICA 1 of 2026; each matched statement line a
--     bank entry with the fee plan's type; each outgoing line a SUGGESTED expense.
--   * THE CASH BOX opens with 250,00 EUR on 1.10.2026; THE BANK ACCOUNT with 1.250,00 EUR on 1.11.2026 (the hand-made statement
--     docs/samples/izvadak-primjer.xml opens with that balance on 2.11.).
--   * OCTOBER: balls and cones bought in cash (45,90, "Šport Primjer d.o.o.", bill R-118/2026) = ISPLATNICA 1; THE CASH BOX'S
--     OCTOBER IS CLOSED (its entries change only by storno now).
--   * NOVEMBER: washing the kits (18,00) = isplatnica 2; 100,00 deposited from the cash box to the bank on 12.11. = isplatnica 3,
--     a TRANSFER (in neither total) still waiting for its bank line.
--   * When the samples are imported (the local demo database had them on 12.11.): the bank fee and the hall rent typed (bank fees,
--     hall and field rent); the electricity bill LEFT SUGGESTED for the treasurer to type.
-- No attachment: a file needs the API (try "Dodajte račun" in Blagajna or the app's Klub › Blagajna).
SET @dt_club  = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dt_treas = (SELECT `UserID` FROM `Users` WHERE `Email` = 'blagajnik@naterenu.test');
CALL `TreasuryBackfill`(IFNULL(@dt_club, 0));
CALL `TreasuryAccountsEnsure`(IFNULL(@dt_club, 0));
SET @dt_new   = IF(@dt_club IS NOT NULL AND @dt_treas IS NOT NULL
                   AND NOT EXISTS (SELECT 1 FROM `TreasuryEntries` e WHERE e.`ClubID` = @dt_club AND e.`Source` = 'hand'), 1, 0);
SET @dt_user  = IF(@dt_new = 1, @dt_treas, 0);
SET @dt_cash  = (SELECT `AccountID` FROM `TreasuryAccounts` WHERE `ClubID` = @dt_club AND `Kind` = 'cash');
SET @dt_bank  = (SELECT a.`AccountID` FROM `TreasuryAccounts` a JOIN `ClubBankAccounts` b ON b.`BankAccountID` = a.`BankAccountID`
                 WHERE a.`ClubID` = @dt_club AND b.`IsDefault` = 1 LIMIT 1);

CALL `ClubTreasuryAccountSave`(@dt_user, IFNULL(@dt_club, 0), IFNULL(@dt_cash, 0), 25000, '2026-10-01');
CALL `ClubTreasuryAccountSave`(@dt_user, IFNULL(@dt_club, 0), IFNULL(@dt_bank, 0), 125000, '2026-11-01');
CALL `ClubTreasuryEntrySave`(@dt_user, IFNULL(@dt_club, 0), 0, @dt_cash, NULL, '2026-10-20', 'out', 4590, 'equipment',
    'Lopte (3) i čunjevi za trening U9', 'Šport Primjer d.o.o.', 0, NULL, NULL, 'R-118/2026', 0, 0);
CALL `ClubTreasuryMonthClose`(@dt_user, IFNULL(@dt_club, 0), IFNULL(@dt_cash, 0), '202610', 1);
CALL `ClubTreasuryEntrySave`(@dt_user, IFNULL(@dt_club, 0), 0, @dt_cash, NULL, '2026-11-11', 'out', 1800, 'other',
    'Pranje dresova nakon turnira', 'Praonica Bistra', 0, NULL, NULL, '0457', 0, 0);
CALL `ClubTreasuryEntrySave`(@dt_user, IFNULL(@dt_club, 0), 0, @dt_cash, @dt_bank, '2026-11-12', 'transfer', 10000, '',
    'Polog utrška šanka na račun', '', 0, NULL, NULL, '', 0, 0);
-- the samples' outgoing lines, when imported: two typed, the electricity left suggested
SET @dt_fee  = (SELECT e.`EntryID` FROM `TreasuryEntries` e WHERE e.`ClubID` = @dt_club AND e.`Status` = 'suggested' AND e.`AmountCents` = 530 AND @dt_new = 1 LIMIT 1);
SET @dt_rent = (SELECT e.`EntryID` FROM `TreasuryEntries` e WHERE e.`ClubID` = @dt_club AND e.`Status` = 'suggested' AND e.`AmountCents` = 12000 AND @dt_new = 1 LIMIT 1);
CALL `ClubTreasuryEntrySave`(@dt_user, IFNULL(@dt_club, 0), IFNULL(@dt_fee, 0), NULL, NULL, NULL, NULL, NULL, 'bank_fees', NULL, 'Banka (naknada za vođenje računa)', 0, NULL, NULL, NULL, NULL, 0);
CALL `ClubTreasuryEntrySave`(@dt_user, IFNULL(@dt_club, 0), IFNULL(@dt_rent, 0), NULL, NULL, NULL, NULL, NULL, 'rent', NULL, 'Športski centar Primjer', 0, NULL, NULL, '311/2026', NULL, 0);
