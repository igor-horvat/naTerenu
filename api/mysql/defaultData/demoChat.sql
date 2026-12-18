-- Na Terenu DEMO DATA, part 12: THE CHAT of "NK Primjer" (task 18; PLAN §4.9) -- THE CONVERSATIONS.
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoAttendance.sql -- also into a database that already holds the
-- demo data of an earlier task. Idempotent: it acts only while the demo club has no conversation staff or a parent made. Written THROUGH THE REAL
-- PROCEDURES:
--   * ChatRosterSync: the group conversations U9 / U11 / U13 (the coaches, Dino with his own account, the guardians of the
--     minors -- NOT the grandmother: pratnja is in no conversation), Stožer and Uprava;
--   * U11's optional parents' conversation switched on (ClubGroupParentsChatSet, as the U11 coach);
--   * "Poruka igraču i roditeljima" of the U13 coach for Dino (ConversationForMemberEnsure: Tina, Dino, his mother -- auto);
--   * a conversation staff made, "Turnir Poreč" (ConversationCustomCreate: Tina, Dino, Tomislav; Dino's mother comes in by
--     rule 2);
--   * a private chat of the U11 coach with Luka's mother (ConversationDirectEnsure: staff <-> a parent).
-- THE MESSAGES are encrypted with the API's key, so they cannot be plain SQL: bin/seedDemoChat.js writes them next (with the
-- reactions, a poll, a report, a message deleted for everyone and kept 90 days, and a concern).
SET @dc_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
-- (the conversations below write system lines -- "added …" --: "no message" means no conversation of a kind it makes yet)
SET @dc_new  = IF(@dc_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Conversations` c WHERE c.`ClubID` = @dc_club AND c.`Kind` IN ('custom', 'direct', 'player')), 1, 0);
SET @dc_u11  = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
                 WHERE g.`ClubID` = @dc_club AND g.`Name` = 'U11' AND g.`Active` = 1 LIMIT 1);
SET @dc_t1   = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener1@naterenu.test');
SET @dc_t2   = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener2@naterenu.test');
SET @dc_dino = (SELECT `UserID` FROM `Users` WHERE `Email` = 'dino.maric@naterenu.test');
SET @dc_ana  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.horvat@naterenu.test');
SET @dc_dinom = (SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
                  WHERE m.`ClubID` = @dc_club AND p.`UserID` = @dc_dino LIMIT 1);

DROP PROCEDURE IF EXISTS `DemoChatSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoChatSeed`()
MyProc:BEGIN
    IF @dc_new <> 1 THEN
        LEAVE MyProc;
    END IF;
    START TRANSACTION;
    CALL `ChatRosterSync`(@dc_club);
    COMMIT;
    CALL `ClubGroupParentsChatSet`(@dc_t1, @dc_u11, 1);
    CALL `ConversationForMemberEnsure`(@dc_t2, @dc_dinom);
    CALL `ConversationCustomCreate`(@dc_t2, @dc_club, 'Turnir Poreč', JSON_ARRAY(@dc_dino, @dc_t1));
    CALL `ConversationDirectEnsure`(@dc_t1, @dc_club, @dc_ana);
END $$
DELIMITER ;
CALL `DemoChatSeed`();
DROP PROCEDURE IF EXISTS `DemoChatSeed`;
