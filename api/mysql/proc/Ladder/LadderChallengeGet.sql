USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LadderChallengeGet`;
DELIMITER $$
CREATE PROCEDURE `LadderChallengeGet`(
    IN _UserID       INT UNSIGNED,
    IN _ChallengeID  INT UNSIGNED
)
MyProc:BEGIN
    -- A CHALLENGE'S PAGE (PLAN §4.20 steps 3-4; task 73): Izazov. WHO: either side's adults (own, a FULL guardian: "for a child, the
    -- guardians act and see everything") and the club's staff (the board decides disputes); 118116 for anybody else. NO CHAT: the
    -- times, the answer and the result are this page's fields. What the viewer may do is the my set's flags; the writes check again.
    -- Sets: challenge { ChallengeID, LadderID, LadderName, ClubID, ClubName, SectionID, Sport, Status, Live, Outcome, Moved, Unanswered,
    --       ChallengerID, ChallengedID, ChallengerName, ChallengedName, ChallengerPos, ChallengedPos, ChallengerNow, ChallengedNow,
    --       ChallengerMemberID, ChallengedMemberID, AnswerBy, PlayBy, Time1, Time2, Time3, PickedTime, BookingID, CreatedByName,
    --       CreatedAt, AnsweredByName, AnsweredAt, ClosedAt, Today },
    --       my { Sides, Board, Staff, CanAnswer, CanPick, CanWithdraw, CanBook, CanEnter, CanConfirm, CanDispute, CanDecide },
    --       result (the live or the last one) { ResultID, Kind, Sets, ScoreText, WinnerSide, RetiredSide, Status, EnteredSide, EnteredByName,
    --       EnteredAt, ConfirmBy, ConfirmedHow, ConfirmedAt, DisputedByName, DisputeReason, Decision, DecisionNote, DecidedByName },
    --       booking { BookingID, PlaceID, CourtName, StartLocal, EndLocal, Status }.
    DECLARE myclub, myladder, myresult, mybooking INT UNSIGNED DEFAULT 0;
    DECLARE mysee, mystaff, myboard, mysides, myentered TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myrstatus VARCHAR(10) DEFAULT '';
    DECLARE mytimes, mypicked INT DEFAULT 0;
    DECLARE mybooked TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT c.`LadderID`, c.`Status`, IFNULL(c.`ResultID`, 0), IFNULL(c.`BookingID`, 0), IFNULL(c.`PickedTime`, 0),
           (c.`Time1Local` IS NOT NULL) + (c.`Time2Local` IS NOT NULL) + (c.`Time3Local` IS NOT NULL)
        INTO myladder, mystatus, myresult, mybooking, mypicked, mytimes
        FROM `LadderChallenges` c WHERE c.`ChallengeID` = IFNULL(_ChallengeID, 0) LIMIT 1;
    CALL `LadderAccessGet`(_UserID, myladder, myclub, mysee, mystaff, myboard);
    CALL `LadderSidesOf`(_UserID, _ChallengeID, mysides);
    IF myclub = 0 OR mysee = 0 OR (mysides = 0 AND mystaff = 0) THEN
        SELECT 118116 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT r.`Status`, r.`EnteredSide` INTO myrstatus, myentered FROM `MatchResults` r WHERE r.`ResultID` = myresult;
    SET mybooked = IF(EXISTS (SELECT 1 FROM `Bookings` b WHERE b.`BookingID` = mybooking AND b.`Status` = 'booked'), 1, 0);
    SELECT 'challenge' AS _set, c.`ChallengeID`, c.`LadderID`, l.`Name` AS `LadderName`, c.`ClubID`, cl.`ShortName` AS `ClubName`, l.`SectionID`,
           s.`Sport`, c.`Status`, c.`Live`, c.`Outcome`, c.`Moved`, l.`Unanswered`, l.`PlayDays`,
           c.`ChallengerID`, c.`ChallengedID`, pa.`Name` AS `ChallengerName`, pb.`Name` AS `ChallengedName`, c.`ChallengerPos`, c.`ChallengedPos`,
           pa.`Position` AS `ChallengerNow`, pb.`Position` AS `ChallengedNow`,
           IF(mysides > 0 OR mystaff = 1, pa.`MemberID`, NULL) AS `ChallengerMemberID`, IF(mysides > 0 OR mystaff = 1, pb.`MemberID`, NULL) AS `ChallengedMemberID`,
           c.`AnswerBy`, c.`PlayBy`,
           DATE_FORMAT(c.`Time1Local`, '%Y-%m-%d %H:%i') AS `Time1`, DATE_FORMAT(c.`Time2Local`, '%Y-%m-%d %H:%i') AS `Time2`,
           DATE_FORMAT(c.`Time3Local`, '%Y-%m-%d %H:%i') AS `Time3`, c.`PickedTime`, c.`BookingID`,
           c.`CreatedByName`, DATE_FORMAT(c.`CreatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CreatedAt`,
           c.`AnsweredByName`, DATE_FORMAT(c.`AnsweredAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AnsweredAt`,
           DATE_FORMAT(c.`ClosedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ClosedAt`,
           DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')) AS `Today`
        FROM `LadderChallenges` c
        INNER JOIN `Ladders` l ON l.`LadderID` = c.`LadderID`
        INNER JOIN `Clubs` cl ON cl.`ClubID` = c.`ClubID`
        INNER JOIN `Sections` s ON s.`SectionID` = l.`SectionID`
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID`
        INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
        WHERE c.`ChallengeID` = _ChallengeID;
    SELECT 'my' AS _set, mysides AS `Sides`, myboard AS `Board`, mystaff AS `Staff`,
           IF(mystatus = 'open' AND (mysides & 2) > 0, 1, 0) AS `CanAnswer`,
           IF(mystatus = 'accepted' AND (mysides & 1) > 0 AND mypicked = 0 AND mytimes > 1 AND myrstatus = '', 1, 0) AS `CanPick`,
           IF(mystatus = 'open' AND (mysides & 1) > 0, 1, 0) AS `CanWithdraw`,
           IF(mystatus = 'accepted' AND mysides > 0 AND mybooked = 0 AND myrstatus IN ('', 'replaced', 'void'), 1, 0) AS `CanBook`,
           IF(mystatus = 'accepted' AND (mysides > 0 OR myboard = 1) AND myrstatus IN ('', 'replaced', 'void'), 1, 0) AS `CanEnter`,
           IF(mystatus = 'accepted' AND myrstatus = 'pending' AND ((myentered = 1 AND (mysides & 2) > 0) OR (myentered = 2 AND (mysides & 1) > 0)), 1, 0) AS `CanConfirm`,
           IF(mystatus = 'accepted' AND myrstatus = 'pending' AND ((myentered = 1 AND (mysides & 2) > 0) OR (myentered = 2 AND (mysides & 1) > 0)), 1, 0) AS `CanDispute`,
           IF(mystatus = 'accepted' AND myrstatus = 'disputed' AND myboard = 1, 1, 0) AS `CanDecide`;
    SELECT 'result' AS _set, r.`ResultID`, r.`Kind`, r.`Sets`, r.`ScoreText`, r.`WinnerSide`, r.`RetiredSide`, r.`Status`, r.`EnteredSide`,
           r.`EnteredByName`, DATE_FORMAT(r.`EnteredAt`, '%Y-%m-%dT%H:%i:%sZ') AS `EnteredAt`,
           DATE_FORMAT(r.`ConfirmBy`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmBy`, r.`ConfirmedHow`,
           DATE_FORMAT(r.`ConfirmedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmedAt`,
           r.`DisputedByName`, r.`DisputeReason`, r.`Decision`, r.`DecisionNote`, r.`DecidedByName`
        FROM `MatchResults` r WHERE r.`ResultID` = myresult;
    SELECT 'booking' AS _set, b.`BookingID`, b.`PlaceID`, pl.`Name` AS `CourtName`,
           DATE_FORMAT(b.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(b.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`, b.`Status`
        FROM `Bookings` b INNER JOIN `Places` pl ON pl.`PlaceID` = b.`PlaceID`
        WHERE b.`BookingID` = mybooking;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
