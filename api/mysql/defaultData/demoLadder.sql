USE `naTerenu`;
-- Na Terenu DEMO DATA, task 73 -- TK PRIMJER'S LADDER (the code profile only; loaded by bin/seedDemo.sh after demoLessons.sql).
-- PLAN §4.20. Four adult members without an account (MemberNo 6-9: Ivan Forić, Marko Bekić, Petar Gemić, Nika Ritić) and the
-- ladder "Seniori - singl" of the Tenis section, the task's rules (3 places up, 7 days to answer, 14 to play, an unanswered
-- challenge a loss, 7 safe days, no drop for inactivity), with SIX players:
--   1 Ivan Forić   2 Marko Bekić   3 Tea Tenisić (predsjednik.tk@)   4 Petar Gemić   5 Boris Lobić (igrac.tk@)   6 Nika Ritić
-- THROUGH THE REAL PROCS where somebody acts: the president makes the ladder (LadderSave), Tea and Boris join themselves (LadderJoin:
-- each at the bottom); the four without an account are put on by LadderPlaceSet, the one writer of the places (nobody could join
-- them: a member joins themselves, a guardian a child). ONE CLOSED CHALLENGE, so that a challenge's page exists for
-- bin/CheckMemberResponses.sh (/ladder/challenges/:ChallengeID): Tea (3rd) challenges Marko (2nd) and takes it back
-- (LadderChallengeCreate, LadderChallengeWithdraw) -- nobody moves, no deadline runs, Marko has no account to tell. No live challenge:
-- bin/e2eTask73.sh plays the task's story (the 5th challenges the 3rd). Runs once: only when TK Primjer exists and has no ladder.
-- All @naterenu.test.
SET @tq_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer');
SET @tq_ok = (@tq_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Ladders` WHERE `ClubID` = @tq_club));
SET @tq_pres  = IF(@tq_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik.tk@naterenu.test'), 0);
SET @tq_igrac = IF(@tq_ok, (SELECT `UserID` FROM `Users` WHERE `Email` = 'igrac.tk@naterenu.test'), 0);
SET @tq_section = (SELECT `SectionID` FROM `Sections` WHERE `ClubID` = @tq_club AND `Sport` = 'Tenis');
SET @tq_adults  = (SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = @tq_club AND `Name` = 'Odrasli');

INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `Sex`, `Address`, `PostalCode`, `City`, `JoinedDate`,
                           `Category`, `PersonID`, `PayerUserID`, `Note`, `CreatedByUserID`)
    SELECT @tq_club, 6, 'Ivan', 'Forić', '1984-03-11', 'm', 'Teniska 3', '10000', 'Zagreb', '2015-04-01', 'active', NULL, NULL, 'Rang-lista.', @tq_pres FROM DUAL WHERE @tq_ok
    UNION ALL SELECT @tq_club, 7, 'Marko', 'Bekić', '1991-10-02', 'm', 'Ulica servisa 12', '10000', 'Zagreb', '2018-04-01', 'active', NULL, NULL, 'Rang-lista.', @tq_pres FROM DUAL WHERE @tq_ok
    UNION ALL SELECT @tq_club, 8, 'Petar', 'Gemić', '1976-06-28', 'm', 'Trg reketa 1', '10000', 'Zagreb', '2012-05-01', 'active', NULL, NULL, 'Rang-lista.', @tq_pres FROM DUAL WHERE @tq_ok
    UNION ALL SELECT @tq_club, 9, 'Nika', 'Ritić', '1995-01-19', 'f', 'Ulica voleja 8', '10000', 'Zagreb', '2022-04-01', 'active', NULL, NULL, 'Rang-lista.', @tq_pres FROM DUAL WHERE @tq_ok;
INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`, `AddedByUserID`)
    SELECT m.`MemberID`, @tq_adults, '2026-09-01', @tq_pres FROM `ClubMembers` m
    WHERE @tq_ok AND @tq_adults IS NOT NULL AND m.`ClubID` = @tq_club AND m.`MemberNo` IN (6, 7, 8, 9);
-- the club's member numbers go on from the highest (demoTennis.sql set no counter)
INSERT INTO `MemberCounters` (`ClubID`, `LastNo`)
    SELECT @tq_club, (SELECT MAX(m.`MemberNo`) FROM `ClubMembers` m WHERE m.`ClubID` = @tq_club) FROM DUAL WHERE @tq_ok
    ON DUPLICATE KEY UPDATE `LastNo` = GREATEST(`LastNo`, VALUES(`LastNo`));

DROP PROCEDURE IF EXISTS `DemoLadderSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoLadderSeed`()
MyProc:BEGIN
    -- the players in order: 6 Ivan, 7 Marko, 1 Tea (herself), 8 Petar, 2 Boris (himself), 9 Nika
    DECLARE myladder, myp, mymember, mytea, mymarko, mych INT UNSIGNED DEFAULT NULL;
    DECLARE myi INT DEFAULT 1;
    DECLARE myno INT DEFAULT 0;
    IF IFNULL(@tq_ok, 0) <> 1 OR @tq_section IS NULL OR @tq_pres IS NULL OR @tq_igrac IS NULL THEN
        LEAVE MyProc;
    END IF;
    CALL `LadderSave`(@tq_pres, @tq_club, 0, @tq_section, 'Seniori - singl', 'all', NULL, 3, 7, 14, 'loss', 7, 0, 30, 'open');
    SET myladder = (SELECT `LadderID` FROM `Ladders` WHERE `ClubID` = @tq_club AND `Name` = 'Seniori - singl' ORDER BY `LadderID` LIMIT 1);
    IF myladder IS NULL THEN
        LEAVE MyProc;
    END IF;
    WHILE myi <= 6 DO
        SET myno = ELT(myi, 6, 7, 1, 8, 2, 9);
        SET mymember = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @tq_club AND `MemberNo` = myno);
        IF myno = 1 THEN
            CALL `LadderJoin`(@tq_pres, myladder, mymember);
        ELSEIF myno = 2 THEN
            CALL `LadderJoin`(@tq_igrac, myladder, mymember);
        ELSE
            -- nobody could join them (a member joins themselves, a guardian a child): the one writer of the places puts them on
            INSERT INTO `LadderPlayers` (`LadderID`, `MemberID`, `Name`, `Position`, `Status`, `JoinedByName`)
                SELECT myladder, m.`MemberID`, CONCAT(m.`Name`, ' ', m.`Surname`), NULL, 'active', 'Demo' FROM `ClubMembers` m
                WHERE m.`MemberID` = mymember;
            SET myp = LAST_INSERT_ID();
            START TRANSACTION;
            SELECT `LadderID` INTO myladder FROM `Ladders` WHERE `LadderID` = myladder FOR UPDATE;
            CALL `LadderPlaceSet`(myladder, myp, 0, 'join', NULL, NULL, '', '');
            COMMIT;
        END IF;
        SET myi = myi + 1;
    END WHILE;
    -- the closed challenge: Tea (3rd) challenges Marko (2nd), then withdraws it (her own record: the president as a player)
    SET mytea = (SELECT p.`LadderPlayerID` FROM `LadderPlayers` p INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
                 WHERE p.`LadderID` = myladder AND m.`MemberNo` = 1);
    SET mymarko = (SELECT p.`LadderPlayerID` FROM `LadderPlayers` p INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
                   WHERE p.`LadderID` = myladder AND m.`MemberNo` = 7);
    IF mytea IS NOT NULL AND mymarko IS NOT NULL THEN
        CALL `LadderChallengeCreate`(@tq_pres, mytea, mymarko);
        SET mych = (SELECT MAX(`ChallengeID`) FROM `LadderChallenges` WHERE `LadderID` = myladder AND `ChallengerID` = mytea AND `Live` = 1);
        IF mych IS NOT NULL THEN
            CALL `LadderChallengeWithdraw`(@tq_pres, mych);
        END IF;
    END IF;
    SET @tq_ladder = myladder;
END $$
DELIMITER ;
CALL `DemoLadderSeed`();
DROP PROCEDURE IF EXISTS `DemoLadderSeed`;

SELECT IF(@tq_ok AND (SELECT COUNT(*) FROM `LadderPlayers` WHERE `LadderID` = @tq_ladder AND `Position` IS NOT NULL) = 6
          AND (SELECT GROUP_CONCAT(m.`MemberNo` ORDER BY p.`Position`) FROM `LadderPlayers` p INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
               WHERE p.`LadderID` = @tq_ladder) = '6,7,1,8,2,9'
          AND (SELECT COUNT(*) FROM `LadderChallenges` WHERE `LadderID` = @tq_ladder AND `Status` = 'withdrawn' AND `Live` = 0) = 1,
          'demo ladder loaded', 'demo ladder NOT loaded: TK Primjer is not there, or it has a ladder') AS `Result`;
