-- Na Terenu DEMO DATA, part 6: FEE PLANS AND CHARGES of "NK Primjer" (task 12; PLAN §4.3).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoSignup.sql -- also into a database
-- that already holds the demo data of an earlier task. Idempotent: a second run does nothing
-- (everything hangs on "the demo club has no fee plan yet": the procedures are then called with
-- user 0, who has no role anywhere, so each answers "no such club" and writes nothing).
-- EVERYTHING IS WRITTEN THROUGH THE REAL PROCEDURES, as the treasurer, so the amounts, the
-- references and the rules are the ones the app makes.
--
--   * FIVE PLANS (numbers 1-5): "Trenarina U9 / U11 / U13" (monthly, September to June, due on the
--     15th: 30, 35 and 40 EUR; income type training), "Godišnja članarina" (once a season, 20 EUR,
--     for every full, supporting and board member; membership), "Zimski kamp 2027" (a one-off for
--     U13, 120 EUR, due 10.1.2027; camp -- its form warns that an invoice is needed).
--   * RULES: Filip Kovač a SIBLING DISCOUNT of 20 % on his trenarina; Nika Babić EXEMPT from hers
--     from November to January (social); Dino Marić a scholarship of 10 EUR off his.
--   * OPENING BALANCES (the club "started in the app" this autumn): Luka Horvat owed 35 EUR on
--     31.10. (overdue: the roster's icon says "owes"), Dino Marić 80 EUR on 30.9. (more than 30
--     days: "owes long"), Ema Kovač has a credit of 15 EUR.
--   * THE RUN FOR NOVEMBER 2026 IS ISSUED (1.11., due 15.11.): one charge per member and plan,
--     the yearly membership with it. Petar Jurić's trenarina was cancelled with a reason and
--     issued again by hand at 15 EUR.
--   * THE RUN FOR DECEMBER 2026 IS A DRAFT, with one line corrected by hand.
--   * "KK Primjer" (in setup) has one plan and nothing issued: its checklist's fees line is green.
-- NOBODY HAS PAID ANYTHING: payments come with task 14 (bank statements and cash).
SET @df_club  = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @df_treas = (SELECT `UserID` FROM `Users` WHERE `Email` = 'blagajnik@naterenu.test');
SET @df_new   = IF(@df_club IS NOT NULL AND @df_treas IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `FeePlans` p WHERE p.`ClubID` = @df_club), 1, 0);
SET @df_user  = IF(@df_new = 1, @df_treas, 0);
SET @df_season = (SELECT `SeasonID` FROM `Seasons` WHERE `ClubID` = @df_club AND `IsCurrent` = 1 LIMIT 1);
SET @df_u9  = (SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = @df_club AND `SeasonID` = @df_season AND `Name` = 'U9');
SET @df_u11 = (SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = @df_club AND `SeasonID` = @df_season AND `Name` = 'U11');
SET @df_u13 = (SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = @df_club AND `SeasonID` = @df_season AND `Name` = 'U13');

CALL `ClubFeePlanSave`(@df_user, @df_club, 0, @df_season, 'Trenarina U9', 'training', 3000, 'monthly', '9,10,11,12,1,2,3,4,5,6', 15, NULL, @df_u9, '', 1, '');
CALL `ClubFeePlanSave`(@df_user, @df_club, 0, @df_season, 'Trenarina U11', 'training', 3500, 'monthly', '9,10,11,12,1,2,3,4,5,6', 15, NULL, @df_u11, '', 1, '');
CALL `ClubFeePlanSave`(@df_user, @df_club, 0, @df_season, 'Trenarina U13', 'training', 4000, 'monthly', '9,10,11,12,1,2,3,4,5,6', 15, NULL, @df_u13, '', 1, '');
CALL `ClubFeePlanSave`(@df_user, @df_club, 0, @df_season, 'Godišnja članarina', 'membership', 2000, 'season', '11', 15, NULL, '', 'active,supporting,executive', 1, 'Jednaka za sve članove (odluka skupštine).');
CALL `ClubFeePlanSave`(@df_user, @df_club, 0, @df_season, 'Zimski kamp 2027', 'camp', 12000, 'one_off', '', 10, '2027-01-10', @df_u13, '', 1, 'Pet dana, Delnice.');
SET @df_p1 = (SELECT `FeePlanID` FROM `FeePlans` WHERE `ClubID` = @df_club AND `PlanNo` = 1);
SET @df_p3 = (SELECT `FeePlanID` FROM `FeePlans` WHERE `ClubID` = @df_club AND `PlanNo` = 3);

SET @df_luka  = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @df_club AND `MemberNo` = 5);
SET @df_ema   = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @df_club AND `MemberNo` = 6);
SET @df_filip = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @df_club AND `MemberNo` = 7);
SET @df_nika  = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @df_club AND `MemberNo` = 8);
SET @df_dino  = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @df_club AND `MemberNo` = 9);
SET @df_petar = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @df_club AND `MemberNo` = 12);

CALL `ClubMemberFeeRuleAdd`(@df_user, @df_filip, 'discount', @df_p1, 20, 0, 'sibling', 'Sestra Ema trenira u U11', NULL, NULL, 0);
CALL `ClubMemberFeeRuleAdd`(@df_user, @df_nika, 'exempt', @df_p3, 0, 0, 'social', 'Odluka uprave od 28.10.2026.', '2026-11-01', '2027-01-31', 0);
CALL `ClubMemberFeeRuleAdd`(@df_user, @df_dino, 'discount', @df_p3, 0, 1000, 'scholarship', 'Stipendija kluba za sezonu 2026/27', NULL, NULL, 0);

CALL `ClubOpeningSet`(@df_user, @df_luka, 'debt', 3500, '2026-10-31');
CALL `ClubOpeningSet`(@df_user, @df_dino, 'debt', 8000, '2026-09-30');
CALL `ClubOpeningSet`(@df_user, @df_ema, 'credit', 1500, '2026-10-31');

-- November: drafted and issued (dated the 1st, as the job would have)
CALL `ClubChargeRunDraft`(@df_user, @df_club, '202611');
SET @df_run = (SELECT MAX(`RunID`) FROM `ChargeRuns` WHERE `ClubID` = @df_club AND `Period` = '202611' AND `Status` = 'draft' AND @df_new = 1);
CALL `ClubChargeRunIssue`(@df_user, IFNULL(@df_run, 0));
UPDATE `ChargeRuns` SET `DraftedAt` = '2026-11-01 05:00:00', `IssuedAt` = '2026-11-01 08:15:00' WHERE `RunID` = @df_run AND @df_new = 1;
UPDATE `Charges` SET `EntryDate` = '2026-11-01', `IssuedAt` = '2026-11-01 08:15:00' WHERE `RunID` = @df_run AND @df_new = 1;

-- one charge cancelled with a reason, and issued again by hand
SET @df_wrong = (SELECT `ChargeID` FROM `Charges` WHERE `MemberID` = @df_petar AND `PlanNo` = 1 AND `Period` = '202611' AND `Live` = 1 AND @df_new = 1);
CALL `ClubChargeStatusSet`(@df_user, IFNULL(@df_wrong, 0), 'cancel', 'Pogrešan iznos: zbog ozljede trenira samo pola mjeseca.');
CALL `ClubChargeIssueOne`(@df_user, @df_petar, @df_p1, '202611', 1500, NULL);

-- December: a draft, one line corrected by hand
CALL `ClubChargeRunDraft`(@df_user, @df_club, '202612');
SET @df_draft = (SELECT MAX(`RunID`) FROM `ChargeRuns` WHERE `ClubID` = @df_club AND `Period` = '202612' AND `Status` = 'draft' AND @df_new = 1);
SET @df_line = (SELECT `LineID` FROM `ChargeRunLines` WHERE `RunID` = @df_draft AND `MemberID` = @df_petar LIMIT 1);
CALL `ClubChargeRunLineSet`(@df_user, IFNULL(@df_line, 0), 1500, NULL, NULL, 0);

-- KK Primjer (in setup): one plan, nothing issued
SET @df_kk = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'kk-primjer');
SET @df_kktreas = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tata.kovac@naterenu.test');
SET @df_kkuser = IF(@df_kk IS NOT NULL AND @df_kktreas IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `FeePlans` p WHERE p.`ClubID` = @df_kk), @df_kktreas, 0);
SET @df_kkseason = (SELECT `SeasonID` FROM `Seasons` WHERE `ClubID` = @df_kk AND `IsCurrent` = 1 LIMIT 1);
SET @df_kkgroup = (SELECT MIN(`GroupID`) FROM `ClubGroups` WHERE `ClubID` = @df_kk AND `SeasonID` = @df_kkseason);
CALL `ClubFeePlanSave`(@df_kkuser, @df_kk, 0, @df_kkseason, 'Članarina škole košarke', 'membership', 2500, 'monthly', '', 10, NULL, IFNULL(@df_kkgroup, ''), '', 1, '');
