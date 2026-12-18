USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatSafeguardingWho`;
DELIMITER $$
CREATE PROCEDURE `ChatSafeguardingWho`(
    IN  _ClubID      INT UNSIGNED,
    IN  _UserID      INT UNSIGNED,
    OUT _IsContact   TINYINT UNSIGNED,   -- the club's safeguarding contact (Clubs.SafeguardingUserID), with an active role there
    OUT _IsPresident TINYINT UNSIGNED    -- an active president of the club
)
MyProc:BEGIN
    -- WHO RECEIVES THE CLUB'S SAFEGUARDING MATTERS (PLAN §4.9 rules 7, 8, 10; task 18): reports go to the contact AND the
    -- presidents; the 90-day copy opens for the CONTACT ONLY; concerns go to the contact (or the presidents when none is
    -- set). The contact must still hold a club role (ClubSafeguardingSet asked that when they were named; a role taken away
    -- since takes this away too). Through ClubAccessGet, the one role rule. Internal, OUT only.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycontact INT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _IsContact = 0, _IsPresident = 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        LEAVE MyProc;
    END IF;
    SELECT c.`SafeguardingUserID` INTO mycontact FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    SET _IsContact = IF(IFNULL(mycontact, 0) = _UserID, 1, 0), _IsPresident = mypres;
END $$

DELIMITER ;
