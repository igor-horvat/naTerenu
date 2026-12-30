USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteRollFill`;
DELIMITER $$
CREATE PROCEDURE `VoteRollFill`(
    IN _ClubID    INT UNSIGNED,
    IN _StatuteID INT UNSIGNED,   -- the confirmed version the vote is called under
    IN _Body      VARCHAR(12),    -- assembly | board | supervisory
    IN _Day       DATE            -- the Zagreb day of the call
)
MyProc:BEGIN
    -- WHO IS ON THE VOTER ROLL, WITH OR WITHOUT THE RIGHT TO VOTE, AND WHY NOT (task 80; PLAN §4.25 steps 4 and 6) -- THE ONE PLACE
    -- (its twin is voteRules.ts rollEntry; votes.db.spec.ts runs both on random members). Fills tmpVoteRoll; the preview and the call
    -- (ClubVoteCreate) read it, the call copies it into VoteRoll in its transaction. Internal: no transaction, selects nothing.
    -- WHO IS ON IT:
    --   assembly             every member of the club on the day: joined by then (or no joining date), not left by then
    --   board | supervisory  the body's members on the day (ClubBodyMembers), not left; nobody else
    -- WHY NOT, in this order (the first that holds is the reason; a body's members always vote: the statute put them there):
    --   category           the member's category is not one of the statute's voter categories
    --   no_birth_date      no date of birth and no own account (a record with an own account and no date is an adult: the claim's
    --                      rule, MemberConsentSet's too)
    --   minor_under14      under 14 on the day -- unless the statute lets a parent vote for a child under 14 (ParentVotes): then the
    --                      vote is cast by a full guardian (Casts 'guardian') and the checks go on
    --   minor_not_allowed  14-17 and the statute lets no minor vote
    --   minor_no_consent   14-17, minors vote, but no parent's written consent now (MemberConsentCheck 'minor_vote')
    --   fee_unpaid         membership: a membership fee (IncomeType 'membership') due before the day still open or partly paid;
    --                      any: the member's MemberFeeState is not 'ok' (something overdue). NEVER AN AMOUNT on the roll.
    -- The age is whole years on the day (TIMESTAMPDIFF), 0..120.
    DECLARE mycats VARCHAR(60) DEFAULT '';
    DECLARE myfee VARCHAR(12) DEFAULT 'none';
    DECLARE myminors, myparent, myhas TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylast, myid INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteRoll`;
    CREATE TEMPORARY TABLE `tmpVoteRoll` (
        `MemberID`    int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `MemberNo`    int(11) UNSIGNED NOT NULL DEFAULT 0,
        `Name`        varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Surname`     varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Category`    varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
        `Age`         tinyint(3) UNSIGNED NULL DEFAULT NULL,
        `PersonID`    int(11) UNSIGNED NULL DEFAULT NULL,
        `OwnAccount`  tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        `Consent`     tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        `FeeOwed`     tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        `Eligible`    tinyint(1) UNSIGNED NOT NULL DEFAULT 0,
        `Reason`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Casts`       varchar(8) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'self'
    ) ENGINE=MEMORY;
    SELECT s.`VoterCategories`, s.`FeeRule`, s.`MinorsVote`, s.`ParentVotes` INTO mycats, myfee, myminors, myparent
        FROM `ClubStatutes` s WHERE s.`StatuteID` = _StatuteID AND s.`ClubID` = _ClubID LIMIT 1;
    IF IFNULL(_Body, '') = 'assembly' THEN
        INSERT INTO `tmpVoteRoll` (`MemberID`, `MemberNo`, `Name`, `Surname`, `Category`, `Age`, `PersonID`)
            SELECT m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`Category`,
                   IF(m.`BirthDate` IS NULL, NULL, GREATEST(0, LEAST(120, TIMESTAMPDIFF(YEAR, m.`BirthDate`, _Day)))), m.`PersonID`
            FROM `ClubMembers` m
            WHERE m.`ClubID` = _ClubID AND (m.`JoinedDate` IS NULL OR m.`JoinedDate` <= _Day)
              AND (m.`LeftDate` IS NULL OR m.`LeftDate` > _Day);
    ELSEIF IFNULL(_Body, '') IN ('board', 'supervisory') THEN
        INSERT IGNORE INTO `tmpVoteRoll` (`MemberID`, `MemberNo`, `Name`, `Surname`, `Category`, `Age`, `PersonID`)
            SELECT m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`Category`,
                   IF(m.`BirthDate` IS NULL, NULL, GREATEST(0, LEAST(120, TIMESTAMPDIFF(YEAR, m.`BirthDate`, _Day)))), m.`PersonID`
            FROM `ClubBodyMembers` b
            INNER JOIN `ClubMembers` m ON m.`MemberID` = b.`MemberID` AND m.`ClubID` = _ClubID
            WHERE b.`ClubID` = _ClubID AND b.`Body` = _Body AND b.`FromDate` <= _Day AND (b.`ToDate` IS NULL OR b.`ToDate` > _Day)
              AND (m.`LeftDate` IS NULL OR m.`LeftDate` > _Day);
    END IF;
    UPDATE `tmpVoteRoll` r
        INNER JOIN `Persons` p ON p.`PersonID` = r.`PersonID`
        SET r.`OwnAccount` = 1
        WHERE p.`UserID` IS NOT NULL;
    -- a parent's written consent, ONLY through MemberConsentCheck (the one place: the newest row of the purpose)
    IF IFNULL(_Body, '') = 'assembly' AND myminors = 1 THEN
        ConsentLoop: LOOP
            SET myid = NULL;
            SELECT MIN(r.`MemberID`) INTO myid FROM `tmpVoteRoll` r WHERE r.`MemberID` > mylast AND r.`Age` BETWEEN 14 AND 17;
            IF myid IS NULL THEN
                LEAVE ConsentLoop;
            END IF;
            CALL `MemberConsentCheck`(myid, 'minor_vote', myhas);
            UPDATE `tmpVoteRoll` SET `Consent` = myhas WHERE `MemberID` = myid;
            SET mylast = myid;
        END LOOP;
    END IF;
    IF IFNULL(_Body, '') = 'assembly' AND myfee = 'membership' THEN
        UPDATE `tmpVoteRoll` r SET r.`FeeOwed` = 1
            WHERE EXISTS (SELECT 1 FROM `Charges` c WHERE c.`MemberID` = r.`MemberID` AND c.`Kind` = 'fee' AND c.`IncomeType` = 'membership'
                              AND c.`Status` IN ('open', 'partly') AND c.`DueDate` < _Day);
    ELSEIF IFNULL(_Body, '') = 'assembly' AND myfee = 'any' THEN
        UPDATE `tmpVoteRoll` r SET r.`FeeOwed` = 1
            WHERE EXISTS (SELECT 1 FROM `MemberFeeState` f WHERE f.`MemberID` = r.`MemberID` AND f.`FeeState` <> 'ok');
    END IF;
    IF IFNULL(_Body, '') = 'assembly' THEN
        UPDATE `tmpVoteRoll` r
            SET r.`Casts` = IF(r.`Age` IS NOT NULL AND r.`Age` < 14 AND myparent = 1, 'guardian', 'self'),
                r.`Reason` = IF(FIND_IN_SET(r.`Category`, IFNULL(mycats, '')) = 0, 'category',
                             IF(r.`Age` IS NULL AND r.`OwnAccount` = 0, 'no_birth_date',
                             IF(r.`Age` IS NOT NULL AND r.`Age` < 14 AND myparent = 0, 'minor_under14',
                             IF(r.`Age` IS NOT NULL AND r.`Age` BETWEEN 14 AND 17 AND myminors = 0, 'minor_not_allowed',
                             IF(r.`Age` IS NOT NULL AND r.`Age` BETWEEN 14 AND 17 AND r.`Consent` = 0, 'minor_no_consent',
                             IF(IFNULL(myfee, 'none') <> 'none' AND r.`FeeOwed` = 1, 'fee_unpaid', ''))))));
    END IF;
    UPDATE `tmpVoteRoll` r SET r.`Eligible` = IF(r.`Reason` = '', 1, 0);
END $$

DELIMITER ;
