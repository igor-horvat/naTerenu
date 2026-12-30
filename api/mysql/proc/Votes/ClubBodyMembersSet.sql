USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubBodyMembersSet`;
DELIMITER $$
CREATE PROCEDURE `ClubBodyMembersSet`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _Body      VARCHAR(12),     -- board | supervisory
    IN _MemberIDs JSON             -- [MemberID, ...]: WHO SITS ON THE BODY FROM TODAY (0..30; the API checked the shape, 42262)
)
MyProc:BEGIN
    -- WHO SITS ON THE BOARD OR THE SUPERVISORY BOARD (task 80; PLAN §4.25 step 4: a body's vote has the body's members as its roll):
    -- the president or the secretary (VoteBoardAccess, then 118226) sets today's list; a member newly on it gets a row from today, a
    -- member no longer on it has their row ENDED today (ToDate) -- never deleted, so who sat there on a day stays readable. Every
    -- member must be a current member of this club (not left: 118242). ClubWriteCheck. The assembly has no list (every member).
    -- Sets: result { Added, Ended, Now }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE myadded, myended INT DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubBodyMembersSet: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `VoteBoardAccess`(_UserID, _ClubID, mycode, mystatus, mypres, myenter, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118226 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'votes', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Body, '') NOT IN ('board', 'supervisory') OR _MemberIDs IS NULL OR JSON_TYPE(_MemberIDs) <> 'ARRAY'
       OR JSON_LENGTH(_MemberIDs) > 30 THEN
        SELECT 118221 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM JSON_TABLE(_MemberIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
               WHERE NOT EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`MemberID` = j.`id` AND m.`ClubID` = _ClubID
                                     AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday))) THEN
        SELECT 118242 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    UPDATE `ClubBodyMembers` b
        SET b.`ToDate` = mytoday, b.`EndedByUserID` = _UserID, b.`EndedByName` = IFNULL(myname, ''), b.`EndedAt` = UTC_TIMESTAMP()
        WHERE b.`ClubID` = _ClubID AND b.`Body` = _Body AND (b.`ToDate` IS NULL OR b.`ToDate` > mytoday)
          AND NOT EXISTS (SELECT 1 FROM JSON_TABLE(_MemberIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j WHERE j.`id` = b.`MemberID`);
    SET myended = ROW_COUNT();
    INSERT INTO `ClubBodyMembers` (`ClubID`, `Body`, `MemberID`, `FromDate`, `AddedByUserID`, `AddedByName`, `AddedAt`)
        SELECT DISTINCT _ClubID, _Body, j.`id`, mytoday, _UserID, IFNULL(myname, ''), UTC_TIMESTAMP()
        FROM JSON_TABLE(_MemberIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
        WHERE NOT EXISTS (SELECT 1 FROM `ClubBodyMembers` b WHERE b.`ClubID` = _ClubID AND b.`Body` = _Body AND b.`MemberID` = j.`id`
                              AND b.`FromDate` <= mytoday AND (b.`ToDate` IS NULL OR b.`ToDate` > mytoday));
    SET myadded = ROW_COUNT();
    COMMIT;
    SELECT 'result' AS _set, myadded AS `Added`, myended AS `Ended`,
           (SELECT COUNT(*) FROM `ClubBodyMembers` b WHERE b.`ClubID` = _ClubID AND b.`Body` = _Body AND b.`FromDate` <= mytoday
                AND (b.`ToDate` IS NULL OR b.`ToDate` > mytoday)) AS `Now`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
