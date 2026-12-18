USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberConsentsGet`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberConsentsGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- EVERY CONSENT ROW OF ONE MEMBER, for the club (the president or the secretary; the member's
    -- club comes from the row): the evidence -- purpose, yes or no, the text's version, who signed,
    -- when, from which app and device. Newest first; a revocation is the row above the consent it
    -- revokes. Codes: 117501 | 117002.
    -- Sets: member { MemberID, ClubID, MemberNo, Name, Surname }, rows [{ ConsentID, Purpose, Given,
    --       TextVersion, SignedByName, SignedAs, SignedAt, AppName, Locale, DeviceID, Source }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SELECT m.`ClubID` INTO myclub FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    CALL `ClubAccessGet`(IFNULL(myclub, 0), _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF IFNULL(myclub, 0) = 0 OR myrole = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, m.`MemberNo`, m.`Name`, m.`Surname` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
    SELECT 'rows' AS _set, k.`ConsentID`, k.`Purpose`, k.`Given`, k.`TextVersion`, k.`SignedByName`, k.`SignedAs`, k.`SignedAt`, k.`AppName`, k.`Locale`,
        k.`DeviceID`, k.`Source`
        FROM `MemberConsents` k WHERE k.`MemberID` = _MemberID ORDER BY k.`ConsentID` DESC;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
