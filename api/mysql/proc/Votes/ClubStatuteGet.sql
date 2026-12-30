USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubStatuteGet`;
DELIMITER $$
CREATE PROCEDURE `ClubStatuteGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S VOTING RULES FROM ITS STATUTE, FOR THE BOARD (task 80; PLAN §4.25 steps 1 and 3): the confirmed version (the rules
    -- now), the draft waiting for a second board member, every version's who and when, and who sits on the board and the
    -- supervisory board today. VoteBoardAccess: the board only (118225; 117001 anybody else).
    -- Sets: access { ClubID, ClubStatus, Role, CanType, CanEnter, CanConfirm },
    --       current (0..1) / draft (0..1) { StatuteID, Version, Status, AdoptedOn, Reference, VoterCategories, VotersArticle, FeeRule,
    --                 FeeArticle, MinorsVote, MinorsArticle, ParentVotes, ParentVotesArticle, ProxiesAllowed, ProxyLimit, ProxiesArticle,
    --                 SecretAllowed, SecretArticle, TypedByName, TypedAt, UpdatedAt, ConfirmedByName, ConfirmedByRole, ConfirmedAt,
    --                 ReturnedByName, ReturnedAt, ReturnNote, Mine (1 = the caller typed it) },
    --       currentBodies / draftBodies [{ Body, Article, Quorum, QuorumArticle, EVote, EVoteArticle, NoticeDays, NoticeArticle,
    --       Remote, RemoteArticle, TieRule, TieArticle, WaitMinutes, WaitQuorum, WaitArticle (task 82) }],
    --       currentTypes / draftTypes [{ TypeCode, Body, Majority, Secret, Article }],
    --       versions [{ StatuteID, Version, Status, TypedByName, TypedAt, ConfirmedByName, ConfirmedAt, ReplacedAt }],
    --       bodyMembers [{ BodyMemberID, Body, MemberID, MemberNo, Name, Surname, FromDate }]  (today's).
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mycur, mydraft INT UNSIGNED DEFAULT 0;
    DECLARE mytypist INT UNSIGNED DEFAULT NULL;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `VoteBoardAccess`(_UserID, _ClubID, mycode, mystatus, mypres, myenter, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(s.`StatuteID`), 0) INTO mycur FROM `ClubStatutes` s WHERE s.`ClubID` = _ClubID AND s.`Status` = 'confirmed';
    SELECT IFNULL(MAX(s.`StatuteID`), 0) INTO mydraft FROM `ClubStatutes` s WHERE s.`ClubID` = _ClubID AND s.`Status` = 'draft';
    SELECT s.`TypedByUserID` INTO mytypist FROM `ClubStatutes` s WHERE s.`StatuteID` = mydraft LIMIT 1;
    SELECT 'access' AS _set, _ClubID AS `ClubID`, mystatus AS `ClubStatus`, myrole AS `Role`, mypres AS `CanType`, myenter AS `CanEnter`,
           IF(mydraft > 0 AND IFNULL(mytypist, 0) <> _UserID, 1, 0) AS `CanConfirm`;
    SELECT 'current' AS _set, s.`StatuteID`, s.`Version`, s.`Status`,
           DATE_FORMAT(s.`AdoptedOn`, '%Y-%m-%d') AS `AdoptedOn`, s.`Reference`, s.`VoterCategories`, s.`VotersArticle`, s.`FeeRule`,
           s.`FeeArticle`, s.`MinorsVote`, s.`MinorsArticle`, s.`ParentVotes`, s.`ParentVotesArticle`, s.`ProxiesAllowed`, s.`ProxyLimit`,
           s.`ProxiesArticle`, s.`SecretAllowed`, s.`SecretArticle`, s.`TypedByName`,
           DATE_FORMAT(s.`TypedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `TypedAt`, DATE_FORMAT(s.`UpdatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `UpdatedAt`,
           s.`ConfirmedByName`, s.`ConfirmedByRole`, DATE_FORMAT(s.`ConfirmedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmedAt`,
           s.`ReturnedByName`, DATE_FORMAT(s.`ReturnedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ReturnedAt`, s.`ReturnNote`,
           IF(IFNULL(s.`TypedByUserID`, 0) = _UserID, 1, 0) AS `Mine`
        FROM `ClubStatutes` s WHERE s.`StatuteID` = mycur;
    SELECT 'draft' AS _set, s.`StatuteID`, s.`Version`, s.`Status`,
           DATE_FORMAT(s.`AdoptedOn`, '%Y-%m-%d') AS `AdoptedOn`, s.`Reference`, s.`VoterCategories`, s.`VotersArticle`, s.`FeeRule`,
           s.`FeeArticle`, s.`MinorsVote`, s.`MinorsArticle`, s.`ParentVotes`, s.`ParentVotesArticle`, s.`ProxiesAllowed`, s.`ProxyLimit`,
           s.`ProxiesArticle`, s.`SecretAllowed`, s.`SecretArticle`, s.`TypedByName`,
           DATE_FORMAT(s.`TypedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `TypedAt`, DATE_FORMAT(s.`UpdatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `UpdatedAt`,
           s.`ConfirmedByName`, s.`ConfirmedByRole`, DATE_FORMAT(s.`ConfirmedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmedAt`,
           s.`ReturnedByName`, DATE_FORMAT(s.`ReturnedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ReturnedAt`, s.`ReturnNote`,
           IF(IFNULL(s.`TypedByUserID`, 0) = _UserID, 1, 0) AS `Mine`
        FROM `ClubStatutes` s WHERE s.`StatuteID` = mydraft;
    SELECT 'currentBodies' AS _set, b.`Body`, b.`Article`, b.`Quorum`, b.`QuorumArticle`, b.`EVote`, b.`EVoteArticle`, b.`NoticeDays`, b.`NoticeArticle`,
           b.`Remote`, b.`RemoteArticle`, b.`TieRule`, b.`TieArticle`, b.`WaitMinutes`, b.`WaitQuorum`, b.`WaitArticle`
        FROM `StatuteBodies` b WHERE b.`StatuteID` = mycur ORDER BY b.`Body`;
    SELECT 'currentTypes' AS _set, t.`TypeCode`, t.`Body`, t.`Majority`, t.`Secret`, t.`Article`
        FROM `StatuteDecisionTypes` t WHERE t.`StatuteID` = mycur ORDER BY t.`TypeCode`;
    SELECT 'draftBodies' AS _set, b.`Body`, b.`Article`, b.`Quorum`, b.`QuorumArticle`, b.`EVote`, b.`EVoteArticle`, b.`NoticeDays`, b.`NoticeArticle`,
           b.`Remote`, b.`RemoteArticle`, b.`TieRule`, b.`TieArticle`, b.`WaitMinutes`, b.`WaitQuorum`, b.`WaitArticle`
        FROM `StatuteBodies` b WHERE b.`StatuteID` = mydraft ORDER BY b.`Body`;
    SELECT 'draftTypes' AS _set, t.`TypeCode`, t.`Body`, t.`Majority`, t.`Secret`, t.`Article`
        FROM `StatuteDecisionTypes` t WHERE t.`StatuteID` = mydraft ORDER BY t.`TypeCode`;
    SELECT 'versions' AS _set, s.`StatuteID`, s.`Version`, s.`Status`, s.`TypedByName`, DATE_FORMAT(s.`TypedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `TypedAt`,
           s.`ConfirmedByName`, DATE_FORMAT(s.`ConfirmedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ConfirmedAt`,
           DATE_FORMAT(s.`ReplacedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `ReplacedAt`
        FROM `ClubStatutes` s WHERE s.`ClubID` = _ClubID ORDER BY s.`Version` DESC;
    SELECT 'bodyMembers' AS _set, b.`BodyMemberID`, b.`Body`, b.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`,
           DATE_FORMAT(b.`FromDate`, '%Y-%m-%d') AS `FromDate`
        FROM `ClubBodyMembers` b
        INNER JOIN `ClubMembers` m ON m.`MemberID` = b.`MemberID`
        WHERE b.`ClubID` = _ClubID AND b.`FromDate` <= mytoday AND (b.`ToDate` IS NULL OR b.`ToDate` > mytoday)
        ORDER BY b.`Body`, m.`Surname`, m.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
