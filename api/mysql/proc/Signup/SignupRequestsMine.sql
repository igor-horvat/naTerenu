USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SignupRequestsMine`;
DELIMITER $$
CREATE PROCEDURE `SignupRequestsMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- MY SIGN-UP REQUESTS AND WHERE EACH STANDS (PLAN §3.3 step 4; task 11): only the caller's own
    -- (ByUserID from the token). Never an OIB; the club's question and its answer; the refusal's
    -- reason; the member record an approval made.
    -- Sets: requests [{ RequestID, ClubID, ClubName, Slug, Who, Name, Surname, BirthDate, GroupName,
    --       Status, Question, QuestionAt, Answer, AnswerAt, DecideReason, CreatedAt, DecidedAt, MemberID }].
    SELECT 'requests' AS _set, r.`RequestID`, r.`ClubID`, c.`ShortName` AS `ClubName`, c.`Slug`, r.`Who`, r.`Name`, r.`Surname`, r.`BirthDate`,
        IFNULL(g.`Name`, '') AS `GroupName`, r.`Status`, r.`Question`, r.`QuestionAt`, r.`Answer`, r.`AnswerAt`, r.`DecideReason`,
        r.`CreatedAt`, r.`DecidedAt`, r.`MemberID`
        FROM `SignupRequests` r
        INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
        LEFT JOIN `ClubGroups` g ON g.`GroupID` = r.`GroupID`
        WHERE r.`ByUserID` = _UserID
        ORDER BY FIELD(r.`Status`, 'open') DESC, r.`RequestID` DESC LIMIT 100;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
