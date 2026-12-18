-- Na Terenu DEMO DATA, part 9: REMINDERS of "NK Primjer" (task 15; PLAN §4.6).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoPayments.sql -- also into a database that
-- already holds the demo data of an earlier task. Idempotent: it acts only while the demo club has no
-- reminder pause and nothing reminded. Written through the real procedures, as the treasurer.
--
--   * THE STEPS are the plan's defaults (no DunningSteps row): 3 days before (push), 7 days after
--     (push + e-mail with the slip), 21 days after ("opomena": e-mail with the slip and the card), then
--     every 30 days -- with OUR TEMPLATE TEXTS (Dužnici i opomene -> Postavke).
--   * A PAUSE: Dino Marić (member no. 9, the old debt "owes long") until 31.12.2026 -- "dogovor s
--     upravom" -- seen with its reason by the treasurer and the president only.
--   * THE DAILY STEP AS OF 12.11.2026, through DunningRun: on a FRESH BUILD the club has a bank account
--     and NO STATEMENT YET, so it STOPS ("Uvezite izvadak": the console says so) and nothing is queued --
--     import docs/samples/izvadak-primjer.xml in Izvadci i uplate and run the step again (Sustav ->
--     Dnevni posao -> dunning). On a database where the samples were imported on 12.11. (the local
--     one), the "3 days before" reminders of the November fees (due 15.11.) are queued and the running
--     API sends them (alerts and pushes; mail only from the "7 days after" step on).
SET @dd_club  = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dd_treas = (SELECT `UserID` FROM `Users` WHERE `Email` = 'blagajnik@naterenu.test');
SET @dd_new   = IF(@dd_club IS NOT NULL AND @dd_treas IS NOT NULL
                   AND NOT EXISTS (SELECT 1 FROM `DunningPauses` p WHERE p.`ClubID` = @dd_club)
                   AND NOT EXISTS (SELECT 1 FROM `DunningSent` s WHERE s.`ClubID` = @dd_club), 1, 0);
SET @dd_dino  = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @dd_club AND `MemberNo` = 9 AND @dd_new = 1);

CALL `ClubDunningPauseSet`(IF(@dd_new = 1, @dd_treas, 0), IFNULL(@dd_dino, 0), '2026-12-31',
    'Dogovor s upravom: stari dug plaća u dvije rate (prosinac i siječanj).', '2026-11-12');
CALL `DunningRun`('2026-11-12', IF(@dd_new = 1, @dd_club, 999999999));
