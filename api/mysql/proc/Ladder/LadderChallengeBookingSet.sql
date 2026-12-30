USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderChallengeBookingSet`;
DELIMITER $$
CREATE PROCEDURE `LadderChallengeBookingSet`(
    IN _UserID       INT UNSIGNED,
    IN _ChallengeID  INT UNSIGNED,
    IN _BookingID    INT UNSIGNED
)
MyProc:BEGIN
    -- THE COURT BOOKED FROM A CHALLENGE (PLAN §4.20 step 3; task 73): after Rezerviraj teren (task 70's BookingCreate -- the app opens
    -- it with both players filled in) the booking is the challenge's. Either side's adult (own, FULL; 118116), an accepted challenge
    -- (118117), a live booking of the club with BOTH players in it (the booking's member or one of its players; 118123).
    -- Codes: 117003 | 117004 | 118116 | 118117 | 118123.
    -- Sets: challenge { ChallengeID, ClubID, BookingID, StartLocal }.
    DECLARE myclub, myladder, mya, myb, mymembera, mymemberb, mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, myok TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    DECLARE mystart DATETIME DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT c.`LadderID`, c.`ChallengerID`, c.`ChallengedID`, c.`Status` INTO myladder, mya, myb, mystatus
        FROM `LadderChallenges` c WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    SELECT IFNULL(p.`MemberID`, 0) INTO mymembera FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = mya;
    SELECT IFNULL(p.`MemberID`, 0) INTO mymemberb FROM `LadderPlayers` p WHERE p.`LadderPlayerID` = myb;
    IF mymembera > 0 THEN
        CALL `MemberAccessCheck`(_UserID, mymembera, mylevel, mymemberclub);
        SET myok = IF(mylevel IN ('own', 'full') AND mymemberclub = myclub, 1, 0);
    END IF;
    IF myok = 0 AND mymemberb > 0 THEN
        CALL `MemberAccessCheck`(_UserID, mymemberb, mylevel, mymemberclub);
        SET myok = IF(mylevel IN ('own', 'full') AND mymemberclub = myclub, 1, 0);
    END IF;
    IF myclub = 0 OR mysee = 0 OR myok = 0 THEN
        SELECT 118116 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'ladder', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus <> 'accepted' THEN
        SELECT 118117 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT b.`StartLocal` INTO mystart FROM `Bookings` b
        WHERE b.`BookingID` = IFNULL(_BookingID, 0) AND b.`ClubID` = myclub AND b.`Status` = 'booked'
          AND (b.`ForMemberID` = mymembera OR EXISTS (SELECT 1 FROM `BookingPlayers` bp WHERE bp.`BookingID` = b.`BookingID` AND bp.`MemberID` = mymembera))
          AND (b.`ForMemberID` = mymemberb OR EXISTS (SELECT 1 FROM `BookingPlayers` bp WHERE bp.`BookingID` = b.`BookingID` AND bp.`MemberID` = mymemberb))
        LIMIT 1;
    IF mystart IS NULL THEN
        SELECT 118123 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `LadderChallenges` SET `BookingID` = _BookingID WHERE `ChallengeID` = _ChallengeID;
    SELECT 'challenge' AS _set, _ChallengeID AS `ChallengeID`, myclub AS `ClubID`, _BookingID AS `BookingID`, DATE_FORMAT(mystart, '%Y-%m-%d %H:%i') AS `StartLocal`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
