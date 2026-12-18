USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DecisionGet`;
DELIMITER $$
CREATE PROCEDURE `DecisionGet`(
    IN _UserID     INT UNSIGNED,
    IN _DecisionID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE DECISION OF THE REGISTER (task 24): DecisionAccess on its club, then its visibility (a reader sees Visibility 'members'
    -- only). No such decision, no standing, or not for the caller: 117977 (a 403, one answer for all three).
    -- THE LINKS BOTH WAYS: 'replaces' (the decision this one corrects / repeals) and 'replacedBy' (the newer one that corrects /
    -- repeals THIS one: "zamijenjena odlukom 9/2027") -- the number always, the title only when the caller may read that one.
    -- 'poll': the poll that advised it (its question and counts; CanOpen = the caller may open it: a recipient or a manager).
    -- Sets: decision, files, replaces?, replacedBy?, poll?, my { Board, CanEnter }.
    DECLARE myclub, myreplaces, mynewer, mypoll INT UNSIGNED DEFAULT 0;
    DECLARE myvis VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, myrec, mymgr, myclosed TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mypollclub INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT d.`ClubID`, d.`Visibility`, IFNULL(d.`ReplacesDecisionID`, 0), IFNULL(d.`PollID`, 0) INTO myclub, myvis, myreplaces, mypoll
        FROM `Decisions` d WHERE d.`DecisionID` = _DecisionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117977 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `DecisionAccess`(_UserID, myclub, mycode, myboard, myenter, myrole);
    IF mycode <> 0 OR (myboard = 0 AND myvis <> 'members') THEN
        SELECT 117977 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL((SELECT n.`DecisionID` FROM `Decisions` n WHERE n.`ReplacesDecisionID` = _DecisionID LIMIT 1), 0) INTO mynewer;
    SELECT 'decision' AS _set, d.`DecisionID`, d.`ClubID`, c.`ShortName` AS `ClubName`, d.`Year`, d.`Number`,
           CONCAT(d.`Number`, '/', d.`Year`) AS `Label`, d.`Body`, DATE_FORMAT(d.`SessionDate`, '%Y-%m-%d') AS `SessionDate`, d.`Session`,
           d.`Title`, d.`Text`, d.`Visibility`, d.`ReplaceKind`, d.`EnteredByName`, d.`EnteredByRole`,
           DATE_FORMAT(d.`EnteredAt`, '%Y-%m-%dT%H:%i:%sZ') AS `EnteredAt`
        FROM `Decisions` d INNER JOIN `Clubs` c ON c.`ClubID` = d.`ClubID`
        WHERE d.`DecisionID` = _DecisionID;
    SELECT 'files' AS _set, f.`FileID`, f.`FileName`, f.`MimeType`, f.`SizeBytes`, f.`AddedByName`,
           DATE_FORMAT(f.`AddedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AddedAt`
        FROM `DecisionFiles` f WHERE f.`DecisionID` = _DecisionID ORDER BY f.`FileID`;
    IF myreplaces > 0 THEN
        SELECT 'replaces' AS _set, o.`DecisionID`, CONCAT(o.`Number`, '/', o.`Year`) AS `Label`,
               IF(myboard = 1 OR o.`Visibility` = 'members', o.`Title`, '') AS `Title`,
               IF(myboard = 1 OR o.`Visibility` = 'members', 1, 0) AS `Visible`
            FROM `Decisions` o WHERE o.`DecisionID` = myreplaces;
    END IF;
    IF mynewer > 0 THEN
        SELECT 'replacedBy' AS _set, n.`DecisionID`, CONCAT(n.`Number`, '/', n.`Year`) AS `Label`, n.`ReplaceKind`,
               IF(myboard = 1 OR n.`Visibility` = 'members', n.`Title`, '') AS `Title`,
               IF(myboard = 1 OR n.`Visibility` = 'members', 1, 0) AS `Visible`
            FROM `Decisions` n WHERE n.`DecisionID` = mynewer;
    END IF;
    IF mypoll > 0 THEN
        CALL `PollAccess`(_UserID, mypoll, mypollclub, myrec, mymgr, myclosed);
        SELECT 'poll' AS _set, p.`PollID`, p.`Question`, myclosed AS `IsClosed`, p.`RecipientCount` AS `Recipients`,
               (SELECT COUNT(r.`AnsweredAt`) FROM `PollRecipients` r WHERE r.`PollID` = p.`PollID`) AS `Answered`,
               IF(myrec = 1 OR mymgr = 1, 1, 0) AS `CanOpen`
            FROM `Polls` p WHERE p.`PollID` = mypoll;
    END IF;
    SELECT 'my' AS _set, myboard AS `Board`, myenter AS `CanEnter`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
