USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubGroupParentsChatSet`;
DELIMITER $$
CREATE PROCEDURE `ClubGroupParentsChatSet`(
    IN _UserID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED,
    IN _On      TINYINT
)
MyProc:BEGIN
    -- THE GROUP'S OPTIONAL "PARENTS" CONVERSATION ON / OFF (PLAN §4.9 "Parents (one per group with minors, optional):
    -- guardians and coaches"; task 18): the president, the secretary, or a coach / team manager of that group (117841, a
    -- 403). ChatRosterSync makes it (only while the group has minors), fills it, or closes it (read-only, kept). Codes also
    -- 117003 / 117004. Set 'group' { GroupID, ClubID, ParentsChat }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mymine INT DEFAULT 0;
    DECLARE mywc INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubGroupParentsChatSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    SELECT g.`ClubID` INTO myclub FROM `ClubGroups` g WHERE g.`GroupID` = _GroupID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117841 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SELECT COUNT(*) INTO mymine FROM `GroupCoaches` gc
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`UserID` = _UserID AND r.`Active` = 1 AND r.`ClubID` = myclub
        WHERE gc.`GroupID` = _GroupID;
    IF myrole = 0 OR (mypres = 0 AND mysec = 0 AND mymine = 0) THEN
        SELECT 117841 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mywc);
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `ClubGroups` SET `ParentsChat` = IF(IFNULL(_On, 0) = 1, 1, 0) WHERE `GroupID` = _GroupID;
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'group' AS _set, _GroupID AS `GroupID`, myclub AS `ClubID`, IF(IFNULL(_On, 0) = 1, 1, 0) AS `ParentsChat`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
