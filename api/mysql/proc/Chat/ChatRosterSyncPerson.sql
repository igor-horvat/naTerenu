USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatRosterSyncPerson`;
DELIMITER $$
CREATE PROCEDURE `ChatRosterSyncPerson`(
    IN _PersonID INT UNSIGNED
)
MyProc:BEGIN
    -- ChatRosterSync for every club that has a member record of this person -- called where a GUARDIAN LINK is made or
    -- ended (GuardianAttach, GuardianEnd, GuardianLevelSet), an account attaches to a person (GuardianInviteAttach) or a
    -- birth date changes (PersonUpdate): the person's clubs, not the caller's. Internal, no transaction, no result set.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT DISTINCT m.`ClubID` FROM `ClubMembers` m WHERE m.`PersonID` = _PersonID;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    IF IFNULL(_PersonID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO myclub;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `ChatRosterSync`(myclub);
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
END $$

DELIMITER ;
