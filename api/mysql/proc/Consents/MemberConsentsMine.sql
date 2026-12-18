USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberConsentsMine`;
DELIMITER $$
CREATE PROCEDURE `MemberConsentsMine`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED      -- 0 = every member I act for; > 0 = that one, WITH ITS HISTORY and the club's rules
)
MyProc:BEGIN
    -- "PRIVOLE" IN ☰ (PLAN §3.3 step 3, §3.2 step 6; task 11): per member the caller acts for -- as
    -- the member themself or AS A GUARDIAN -- the purposes the club asks and the newest row of each.
    -- A HELPER GETS NOTHING: consents are not on a helper's list (PLAN §2.1); one member asked for
    -- by a helper is 117302, somebody else's member 117501 (MemberAccessCheck).
    -- `CanSign` says whether THIS caller may switch (MemberConsentSet decides again): a guardian of
    -- a minor, or the member of full age; `WhyNot` minor (own account under 18: the guardian signs)
    -- | adult (a guardian kept on after 18: the member signs).
    -- Clubs in requested / setup show nothing to parents.
    -- Sets: members [{ MemberID, ClubID, ClubName, Slug, Name, Surname, Level, CanSign, WhyNot,
    --       Purposes, RulesVersion, HasRules }], current [{ MemberID, Purpose, Given, TextVersion,
    --       SignedAt, SignedByName }] (the newest row per purpose), and with _MemberID:
    --       history [{ ConsentID, Purpose, Given, TextVersion, SignedAt, SignedByName, SignedAs,
    --       Source }] (every row, newest first), rules { RulesText, HasRulesFile, RulesFileName,
    --       RulesVersion, Slug, FormOpen }.
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    IF IFNULL(_MemberID, 0) > 0 THEN
        CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, myclub);
        IF mylevel = '' OR NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = myclub AND c.`Status` IN ('active', 'paused')) THEN
            SELECT 117501 AS exit_code; LEAVE MyProc;
        END IF;
        IF mylevel = 'helper' THEN
            SELECT 117302 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS tmpConsentMembers;
    CREATE TEMPORARY TABLE tmpConsentMembers (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY, `Level` VARCHAR(10) NOT NULL, `Adult` TINYINT UNSIGNED NOT NULL);
    INSERT INTO tmpConsentMembers (`MemberID`, `Level`, `Adult`)
        SELECT m.`MemberID`, IF(p.`UserID` = _UserID, 'own', 'full'),
               IF(m.`BirthDate` IS NULL, IF(p.`UserID` = _UserID, 1, 0), IF(TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) >= 18, 1, 0))
        FROM `ClubMembers` m
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        WHERE (IFNULL(_MemberID, 0) = 0 OR m.`MemberID` = _MemberID) AND m.`LeftDate` IS NULL
          AND (p.`UserID` = _UserID OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`AdultUserID` = _UserID
                                                AND g.`EndedAt` IS NULL AND g.`Level` = 'full'));
    SELECT 'members' AS _set, m.`MemberID`, m.`ClubID`, c.`ShortName` AS `ClubName`, c.`Slug`, m.`Name`, m.`Surname`, t.`Level`,
        IF((t.`Level` = 'own' AND t.`Adult` = 1) OR (t.`Level` = 'full' AND t.`Adult` = 0), 1, 0) AS `CanSign`,
        CASE WHEN t.`Level` = 'own' AND t.`Adult` = 0 THEN 'minor' WHEN t.`Level` = 'full' AND t.`Adult` = 1 THEN 'adult' ELSE '' END AS `WhyNot`,
        IFNULL(f.`ConsentPurposes`, 'photos_internal,public_web,social_media,live_stream,recording_archive,results_names') AS `Purposes`,
        IFNULL(f.`RulesVersion`, '') AS `RulesVersion`,
        IF(IFNULL(f.`RulesText`, '') <> '' OR f.`RulesFileS3Key` IS NOT NULL, 1, 0) AS `HasRules`
        FROM tmpConsentMembers t
        INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID`
        LEFT JOIN `SignupForms` f ON f.`ClubID` = m.`ClubID`
        ORDER BY m.`Name`, m.`Surname`, c.`ShortName`;
    SELECT 'current' AS _set, k.`MemberID`, k.`Purpose`, k.`Given`, k.`TextVersion`, k.`SignedAt`, k.`SignedByName`
        FROM `MemberConsents` k
        INNER JOIN (SELECT MAX(o.`ConsentID`) AS `ConsentID` FROM `MemberConsents` o
                    WHERE o.`MemberID` IN (SELECT x.`MemberID` FROM tmpConsentMembers x) GROUP BY o.`MemberID`, o.`Purpose`) n ON n.`ConsentID` = k.`ConsentID`
        ORDER BY k.`MemberID`, k.`Purpose`;
    IF IFNULL(_MemberID, 0) > 0 THEN
        SELECT 'history' AS _set, k.`ConsentID`, k.`Purpose`, k.`Given`, k.`TextVersion`, k.`SignedAt`, k.`SignedByName`, k.`SignedAs`, k.`Source`
            FROM `MemberConsents` k WHERE k.`MemberID` = _MemberID ORDER BY k.`ConsentID` DESC;
        SELECT 'rules' AS _set, IFNULL(f.`RulesText`, '') AS `RulesText`, IF(f.`RulesFileS3Key` IS NULL, 0, 1) AS `HasRulesFile`,
            IFNULL(f.`RulesFileName`, '') AS `RulesFileName`, IFNULL(f.`RulesVersion`, '') AS `RulesVersion`, c.`Slug`, IFNULL(f.`Open`, 0) AS `FormOpen`
            FROM `Clubs` c LEFT JOIN `SignupForms` f ON f.`ClubID` = c.`ClubID` WHERE c.`ClubID` = myclub;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS tmpConsentMembers;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
