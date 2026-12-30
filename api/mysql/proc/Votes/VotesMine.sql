USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VotesMine`;
DELIMITER $$
CREATE PROCEDURE `VotesMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- MY VOTES (task 80; PLAN §4.25 step 5 "a member sees 'Imaš pravo glasa' or why not"): every vote whose frozen roll names a member
    -- the caller acts for AT LEVEL own OR full -- a full guardian only for a member under 18 (or with no date of birth), as the call
    -- told them (MemberAccessCheck's rule on a list, as MembersMine; A HELPER NEVER: pratnja does not vote and is not told), in a club that is active, paused or closed; and the minors (14-17 today) a full guardian may give the
    -- written consent for, in a club whose confirmed statute lets minors vote. The consent's state only through MemberConsentCheck.
    -- Sets: votes [{ VoteID, ClubID, ClubName, Year, No, Title, TypeCode, Body, Binding, Secret, Status, StartsAt, RollDate, Open,
    --                MemberID, Name, Surname, Level, Eligible, Reason, Casts, OpenObjectionID,
    --                task 81: EndsAt, Phase (called | open | finished | cancelled | roll = task 80's, no ballots), Voted (this member's
    --                vote is in: the identity side only, never a choice) }],
    --       consents [{ MemberID, Name, Surname, ClubID, ClubName, Age, Has, MinorsArticle }].
    DECLARE mylast, myid INT UNSIGNED DEFAULT 0;
    DECLARE myhas TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteMine`;
    CREATE TEMPORARY TABLE `tmpVoteMine` (
        `MemberID` int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Level`    varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT ''
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpVoteMine` (`MemberID`, `Level`)
        SELECT m.`MemberID`, 'own' FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE p.`UserID` = _UserID AND IFNULL(_UserID, 0) > 0;
    INSERT IGNORE INTO `tmpVoteMine` (`MemberID`, `Level`)
        SELECT m.`MemberID`, 'full' FROM `ClubMembers` m
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
        WHERE IFNULL(_UserID, 0) > 0 AND (m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, mytoday) < 18);
    SELECT 'votes' AS _set, v.`VoteID`, v.`ClubID`, c.`ShortName` AS `ClubName`, v.`Year`, v.`No`, v.`Title`, v.`TypeCode`, v.`Body`,
           v.`Binding`, v.`Secret`, v.`Status`, DATE_FORMAT(v.`StartsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `StartsAt`,
           DATE_FORMAT(v.`RollDate`, '%Y-%m-%d') AS `RollDate`, IF(v.`Status` = 'called' AND v.`StartsAt` > UTC_TIMESTAMP(), 1, 0) AS `Open`,
           r.`MemberID`, r.`Name`, r.`Surname`, x.`Level`, r.`Eligible`, r.`Reason`, r.`Casts`,
           IFNULL((SELECT MAX(o.`ObjectionID`) FROM `VoteObjections` o WHERE o.`VoteID` = v.`VoteID` AND o.`MemberID` = r.`MemberID`
                       AND o.`Status` = 'open'), 0) AS `OpenObjectionID`,
           DATE_FORMAT(v.`EndsAt`, '%Y-%m-%dT%H:%i:%sZ') AS `EndsAt`,
           IF(v.`Status` = 'cancelled', 'cancelled', IF(v.`EndsAt` IS NULL, 'roll', IF(v.`FinishedAt` IS NOT NULL OR v.`EndsAt` <= UTC_TIMESTAMP(), 'finished',
              IF(v.`StartsAt` > UTC_TIMESTAMP(), 'called', 'open')))) AS `Phase`,
           IF(EXISTS (SELECT 1 FROM `VoteCasts` k WHERE k.`VoteID` = v.`VoteID` AND k.`MemberID` = r.`MemberID`), 1, 0) AS `Voted`,
           v.`Mode`, DATE_FORMAT(v.`OpenedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `OpenedAt`, DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `FinishedAt`
        FROM `tmpVoteMine` x
        INNER JOIN `VoteRoll` r ON r.`MemberID` = x.`MemberID`
        INNER JOIN `Votes` v ON v.`VoteID` = r.`VoteID` AND v.`Mode` <> 'round'
        INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID` AND c.`Status` IN ('active', 'paused')
        ORDER BY v.`CalledAt` DESC, v.`VoteID` DESC, (x.`Level` = 'own') DESC, r.`Name`
        LIMIT 300;
    -- the minors a full guardian gives the consent for: 14-17 today, not left, a club whose confirmed statute lets minors vote
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteConsents`;
    CREATE TEMPORARY TABLE `tmpVoteConsents` (
        `MemberID`      int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Age`           tinyint(3) UNSIGNED NOT NULL DEFAULT 0,
        `MinorsArticle` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Has`           tinyint(1) UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpVoteConsents` (`MemberID`, `Age`, `MinorsArticle`)
        SELECT m.`MemberID`, TIMESTAMPDIFF(YEAR, m.`BirthDate`, mytoday), s.`MinorsArticle`
        FROM `tmpVoteMine` x
        INNER JOIN `ClubMembers` m ON m.`MemberID` = x.`MemberID`
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        INNER JOIN `ClubStatutes` s ON s.`ClubID` = m.`ClubID` AND s.`Status` = 'confirmed' AND s.`MinorsVote` = 1
        WHERE x.`Level` = 'full' AND m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, mytoday) BETWEEN 14 AND 17
          AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday);
    ConsentLoop: LOOP
        SET myid = NULL;
        SELECT MIN(t.`MemberID`) INTO myid FROM `tmpVoteConsents` t WHERE t.`MemberID` > mylast;
        IF myid IS NULL THEN
            LEAVE ConsentLoop;
        END IF;
        CALL `MemberConsentCheck`(myid, 'minor_vote', myhas);
        UPDATE `tmpVoteConsents` SET `Has` = myhas WHERE `MemberID` = myid;
        SET mylast = myid;
    END LOOP;
    SELECT 'consents' AS _set, t.`MemberID`, m.`Name`, m.`Surname`, m.`ClubID`, c.`ShortName` AS `ClubName`, t.`Age`, t.`Has`, t.`MinorsArticle`
        FROM `tmpVoteConsents` t
        INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID`
        ORDER BY m.`Name`, m.`Surname`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
