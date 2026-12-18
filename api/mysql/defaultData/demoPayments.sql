-- Na Terenu DEMO DATA, part 8: PAYMENTS of "NK Primjer" (task 14; PLAN §4.3 step 6, §4.5).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoSlips.sql -- also into a database that
-- already holds the demo data of an earlier task. Idempotent: it acts only while the demo club has no
-- payment at all. Written through the real procedures, as the treasurer.
--
--   * EMA KOVAČ'S OPENING CREDIT (15 EUR, task 12) PAYS HER OLDEST OPEN CHARGE (MemberCreditApply):
--     on a fresh build the November run already did it when it was issued; an older database gets it
--     now. Her Trenarina U11 for November is then partly paid (15 of 35).
--   * ONE CASH PAYMENT: Petar Jurić's mother paid his yearly membership (20 EUR) to the treasurer on
--     10.11.2026 -> CONFIRMATION OF PAYMENT no. 1 of the year (open its PDF in Izvadci i uplate ->
--     Uplate). No mail goes from here: the API mails a confirmation only when the payment is made
--     through it.
--   * NO STATEMENT IS IMPORTED: try the hand-made samples in Izvadci i uplate -> "Uvezite izvadak":
--     docs/samples/izvadak-primjer.xml (camt.053, 2.-6.11.) and then izvadak-primjer.csv (9.-12.11.;
--     the first time its columns are confirmed and remembered). bin/makeStatementSample.js says what
--     each line is for.
SET @dp_club  = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dp_treas = (SELECT `UserID` FROM `Users` WHERE `Email` = 'blagajnik@naterenu.test');
SET @dp_new   = IF(@dp_club IS NOT NULL AND @dp_treas IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Payments` p WHERE p.`ClubID` = @dp_club), 1, 0);
SET @dp_user  = IF(@dp_new = 1, @dp_treas, 0);
SET @dp_name  = (SELECT TRIM(CONCAT(`Name`, ' ', `Surname`)) FROM `Users` WHERE `UserID` = @dp_treas);
SET @dp_ema   = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @dp_club AND `MemberNo` = 6 AND @dp_new = 1);
SET @dp_petar = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @dp_club AND `MemberNo` = 12);

START TRANSACTION;
CALL `MemberCreditApply`(IFNULL(@dp_ema, 0), @dp_treas, IFNULL(@dp_name, ''), @dp_applied);
COMMIT;

SET @dp_charge = (SELECT `ChargeID` FROM `Charges` WHERE `MemberID` = @dp_petar AND `PlanNo` = 4 AND `Live` = 1 AND `Status` IN ('open', 'partly') LIMIT 1);
CALL `ClubCashPaymentAdd`(@dp_user, IFNULL(@dp_petar, 0), 2000,
    IF(@dp_charge IS NULL, NULL, JSON_ARRAY(JSON_OBJECT('ChargeID', @dp_charge, 'AmountCents', 2000))),
    'Marija Jurić', '2026-11-10', 'Predano na treningu, blagajnici osobno.');
