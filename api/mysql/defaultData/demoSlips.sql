-- Na Terenu DEMO DATA, part 7: THE HUB-3A SLIPS of "NK Primjer" (task 13; PLAN §4.4).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoFees.sql -- also into a database
-- that already holds the demo data of an earlier task. Idempotent: it acts only while the demo club
-- has no slip at all.
--
-- On a FRESH build there is nothing to do here: NK Primjer is active and has its default account, so
-- issuing November's run in demoFees.sql already queued a slip for every open charge and payer
-- (SlipsMakeForCharge: Luka Horvat's mother and father, the Kovač parents for Ema and Filip, Nika
-- Babić's mother, Dino Marić himself as a member of 16 is NOT a payer -- his guardians are), the
-- opening debts too, and Petar Jurić's cancelled-and-reissued charge has no payer (nobody claimed
-- him). In an OLDER demo database (charges issued before task 13) this queues them the way the
-- treasurer would: "Pošaljite neposlane" (ClubSlipsSend, as the treasurer).
-- THE MAILS GO OUT WHEN THE API RUNS (the minute job slip-mails): locally only logged, with the PDF's
-- name and the link in the mail log (the token stripped) and the links in the API's log.
-- "KK Primjer" (in setup) gets no slip: its board sees the sample (Članarine -> Uplatnice).
SET @ds_club  = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @ds_treas = (SELECT `UserID` FROM `Users` WHERE `Email` = 'blagajnik@naterenu.test');
SET @ds_user  = IF(@ds_club IS NOT NULL AND @ds_treas IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Slips` s WHERE s.`ClubID` = @ds_club), @ds_treas, 0);
CALL `ClubSlipsSend`(@ds_user, IFNULL(@ds_club, 0));
