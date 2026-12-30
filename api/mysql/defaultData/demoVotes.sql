USE `naTerenu`;
-- Na Terenu DEMO DATA, task 80 -- NK PRIMJER'S STATUTE RULES AND ONE VOTE (the code profile only; loaded by bin/seedDemo.sh after
-- demoMatches.sql). PLAN §4.25. THROUGH THE REAL PROCS:
--   THE RULES   typed by the president (predsjednik@) from a MADE-UP statute ("Statut NK Primjer, 28. 3. 2024.": no real statute
--               has been seen), confirmed by the treasurer (blagajnik@): active and executive members vote (čl. 12), no fee condition
--               (the demo's adults all owe November's membership: with one nobody would vote), members from 14 with a parent's
--               written consent (čl. 14), secret ballots (čl. 21); the assembly
--               (čl. 18, quorum more than half čl. 19, ELECTRONIC VOTING čl. 20) and the board (čl. 25, no electronic voting: its
--               votes are consultations); the six kinds as the app proposes them.
--   THE BOARD   the president, the treasurer and the secretary (their member records), entered by the secretary.
--   THE VOTE    1/<year> "Godišnja skupština: godišnje i financijsko izvješće" (annual_report, binding), opening in 14 days
--               (the assembly's notice period: 8 days, čl. 19 -- task 81) and closing 7 days later, with its two proposals (task 81:
--               the annual report and the financial report, za / protiv / suzdržan), called by the president: the roll frozen (Dino
--               Marić 16: no parent's consent yet; the children under 14; mama.horvat a supporting member), the alerts in the inbox.
--   AN OBJECTION by mama.horvat@ for herself ("supporting" has no vote), open for the board in the console.
-- Runs once: only when NK Primjer exists and has no statute rules. All @naterenu.test.
SET @dv_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dv_ok   = (@dv_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `ClubStatutes` WHERE `ClubID` = @dv_club));
SET @dv_pres = IF(@dv_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test'), 0);
SET @dv_treas = IF(@dv_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'blagajnik@naterenu.test'), 0);
SET @dv_sec  = IF(@dv_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test'), 0);
SET @dv_mama = IF(@dv_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.horvat@naterenu.test'), 0);
SET @dv_vote = 0;

DROP PROCEDURE IF EXISTS `DemoVotesSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoVotesSeed`()
MyProc:BEGIN
    DECLARE mystat, mymama INT UNSIGNED DEFAULT 0;
    DECLARE myboard JSON DEFAULT NULL;
    DECLARE mystart DATETIME DEFAULT NULL;
    IF NOT @dv_ok OR IFNULL(@dv_pres, 0) = 0 OR IFNULL(@dv_treas, 0) = 0 OR IFNULL(@dv_sec, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `ClubStatuteDraftSave`(@dv_pres, @dv_club, '2024-03-28', 'Statut NK Primjer, 28. 3. 2024. (primjer)', 'active,executive', '12',
        'none', '', 1, '14', 0, '', 0, 0, '', 1, '21',
        JSON_ARRAY(JSON_OBJECT('Body', 'assembly', 'Article', '18', 'Quorum', 'half', 'QuorumArticle', '19', 'EVote', 1, 'EVoteArticle', '20',
                               'NoticeDays', 8, 'NoticeArticle', '19'),
                   JSON_OBJECT('Body', 'board', 'Article', '25', 'Quorum', 'half', 'QuorumArticle', '26', 'EVote', 0, 'EVoteArticle', '')),
        JSON_ARRAY(JSON_OBJECT('TypeCode', 'annual_report', 'Body', 'assembly', 'Majority', 'present_half', 'Secret', 0, 'Article', '18'),
                   JSON_OBJECT('TypeCode', 'financial_report', 'Body', 'assembly', 'Majority', 'present_half', 'Secret', 0, 'Article', '18'),
                   JSON_OBJECT('TypeCode', 'election', 'Body', 'assembly', 'Majority', 'present_half', 'Secret', 1, 'Article', '22'),
                   JSON_OBJECT('TypeCode', 'statute_change', 'Body', 'assembly', 'Majority', 'all_two_thirds', 'Secret', 0, 'Article', '23'),
                   JSON_OBJECT('TypeCode', 'fee', 'Body', 'assembly', 'Majority', 'present_half', 'Secret', 0, 'Article', ''),
                   JSON_OBJECT('TypeCode', 'other', 'Body', 'board', 'Majority', 'present_half', 'Secret', 0, 'Article', '')));
    SET mystat = (SELECT MAX(`StatuteID`) FROM `ClubStatutes` WHERE `ClubID` = @dv_club AND `Status` = 'draft');
    IF mystat IS NULL THEN
        LEAVE MyProc;
    END IF;
    CALL `ClubStatuteConfirm`(@dv_treas, mystat);
    SET myboard = (SELECT JSON_ARRAYAGG(m.`MemberID`) FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
                   WHERE m.`ClubID` = @dv_club AND p.`UserID` IN (@dv_pres, @dv_treas, @dv_sec));
    CALL `ClubBodyMembersSet`(@dv_sec, @dv_club, 'board', myboard);
    SET mystart = UTC_TIMESTAMP() + INTERVAL 14 DAY;
    CALL `ClubVoteCreate`(@dv_pres, @dv_club, 'Godišnja skupština: godišnje i financijsko izvješće', 'annual_report', mystart,
        mystart + INTERVAL 7 DAY,
        JSON_ARRAY(JSON_OBJECT('Title', 'Godišnje izvješće o radu za prošlu godinu', 'Kind', 'yes_no', 'Seats', 1, 'Options', JSON_ARRAY(),
                               'Text', 'Skupština prihvaća godišnje izvješće o radu kluba za prošlu godinu, kako ga je predložio upravni odbor.'),
                   JSON_OBJECT('Title', 'Godišnje financijsko izvješće', 'Kind', 'yes_no', 'Seats', 1, 'Options', JSON_ARRAY(),
                               'Text', 'Skupština prihvaća godišnje financijsko izvješće kluba za prošlu godinu.')),
        1);
    SET @dv_vote = (SELECT IFNULL(MAX(`VoteID`), 0) FROM `Votes` WHERE `ClubID` = @dv_club);
    SET mymama = (SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
                  WHERE m.`ClubID` = @dv_club AND p.`UserID` = @dv_mama LIMIT 1);
    IF @dv_vote > 0 AND mymama IS NOT NULL THEN
        CALL `VoteObjectionAdd`(@dv_mama, @dv_vote, mymama, 'Plaćam članarinu kao podupiruća članica: molim pravo glasa na skupštini.');
    END IF;
END $$
DELIMITER ;
CALL `DemoVotesSeed`();
DROP PROCEDURE IF EXISTS `DemoVotesSeed`;

SELECT IF(@dv_ok AND (SELECT COUNT(*) FROM `ClubStatutes` WHERE `ClubID` = @dv_club AND `Status` = 'confirmed') = 1
          AND (SELECT COUNT(*) FROM `Votes` WHERE `VoteID` = @dv_vote AND `Binding` = 1 AND `RollSize` > 0) = 1
          AND (SELECT COUNT(*) FROM `VoteObjections` WHERE `VoteID` = @dv_vote AND `Status` = 'open') = 1,
          'demo votes loaded', 'demo votes NOT loaded: NK Primjer is not there or has its statute rules already') AS `Result`;
