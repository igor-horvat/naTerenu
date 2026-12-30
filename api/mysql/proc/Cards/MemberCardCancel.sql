USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberCardCancel`;
DELIMITER $$
CREATE PROCEDURE `MemberCardCancel`(
    IN _UserID  INT UNSIGNED,
    IN _CardID  INT UNSIGNED,
    IN _Reason  VARCHAR(10)      -- lost | renewed (an app card: "Obnovi") | left (the board: the member left)
)
MyProc:BEGIN
    -- CANCEL A CARD (PLAN §4.23 step 3; task 78): a printed card lost, an app card on a lost phone ("Obnovi": the next read
    -- makes a new key), or the board's when a member leaves. WHO: MemberCardAccess -- own or full (never a helper: 118187),
    -- or the board; anybody else 118186. Then ClubWriteCheck. A cancelled card stays (with who and when), so a code shown
    -- later reads "ponistena"; cancelling again is 118189. 'renewed' is an app card's, 'left' the board's (42245).
    -- Sets: card { CardID, MemberID, Kind, Status, CancelledAt, CancelReason }.
    DECLARE myclub, mymember INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myleft TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mykind, mystatus VARCHAR(10) DEFAULT '';
    DECLARE mywc INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT k.`MemberID`, k.`Kind`, k.`Status` INTO mymember, mykind, mystatus FROM `MemberCards` k WHERE k.`CardID` = _CardID LIMIT 1;
    CALL `MemberCardAccess`(_UserID, mymember, myclub, mylevel, myboard, myleft);
    IF IFNULL(mymember, 0) = 0 OR myclub = 0 OR (mylevel = '' AND myboard = 0) THEN
        SELECT 118186 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel NOT IN ('own', 'full') AND myboard = 0 THEN
        SELECT 118187 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Reason, '') NOT IN ('lost', 'renewed', 'left') OR (_Reason = 'renewed' AND mykind <> 'app') OR (_Reason = 'left' AND myboard = 0) THEN
        SELECT 42245 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mywc);
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus <> 'active' THEN
        SELECT 118189 AS exit_code; LEAVE MyProc;
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    UPDATE `MemberCards` SET `Status` = 'cancelled', `CancelledAt` = NOW(), `CancelledByUserID` = _UserID, `CancelledByName` = myname,
            `CancelReason` = _Reason
        WHERE `CardID` = _CardID AND `Status` = 'active';
    SELECT 'card' AS _set, k.`CardID`, k.`MemberID`, k.`Kind`, k.`Status`, DATE_FORMAT(k.`CancelledAt`, '%Y-%m-%d %H:%i') AS `CancelledAt`, k.`CancelReason`
        FROM `MemberCards` k WHERE k.`CardID` = _CardID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
