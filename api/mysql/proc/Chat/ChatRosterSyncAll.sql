USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatRosterSyncAll`;
DELIMITER $$
CREATE PROCEDURE `ChatRosterSyncAll`()
MyProc:BEGIN
    -- ChatRosterSync for every club in setup, active or paused: the daily step chat-roster (birthdays move people -- at 16
    -- a player's account comes in, at 18 the guardians of a member go out of the group's conversation) and the v13
    -- transform's first fill. One transaction per club. Set 'summary' { Clubs, Added, Removed }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE myclubs INT DEFAULT 0;
    DECLARE myfirst INT UNSIGNED DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT c.`ClubID` FROM `Clubs` c WHERE c.`Status` IN ('setup', 'active', 'paused') ORDER BY c.`ClubID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ChatRosterSyncAll: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    SELECT IFNULL(MAX(l.`LogID`), 0) INTO myfirst FROM `ConversationMemberLog` l;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO myclub;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        START TRANSACTION;
        CALL `ChatRosterSync`(myclub);
        COMMIT;
        SET myclubs = myclubs + 1;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    SELECT 'summary' AS _set, myclubs AS `Clubs`,
        (SELECT COUNT(*) FROM `ConversationMemberLog` l WHERE l.`LogID` > myfirst AND l.`Change` = 'added') AS `Added`,
        (SELECT COUNT(*) FROM `ConversationMemberLog` l WHERE l.`LogID` > myfirst AND l.`Change` = 'removed') AS `Removed`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
