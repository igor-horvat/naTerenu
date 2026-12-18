USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSignupFormGet`;
DELIMITER $$
CREATE PROCEDURE `ClubSignupFormGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CLUB'S SIGN-UP FORM, FOR ITS BOARD (PLAN §3.3; task 11; the console's "Upisi -> Obrazac"):
    -- the president or the secretary. A club that never saved a form gets the defaults (closed,
    -- every optional purpose asked).
    -- Codes: 117001 | 117002.
    -- Sets: club { ClubID, ShortName, Slug, Status, PublicPage, HasLogo },
    --       form { Open, IntroText, ConsentPurposes, RulesText, HasRulesFile, RulesFileName,
    --              RulesVersion, PageLogo, PageSports, PageGroups, PageContact, Saved },
    --       questions [{ QuestionID, Ord, Kind, Label, Options, Required }],
    --       groups [{ GroupID, Name, Sport, BornFrom, BornTo, TakesNewMembers }] (the current
    --       season's active groups), summary { OpenRequests }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'club' AS _set, c.`ClubID`, c.`ShortName`, c.`Slug`, c.`Status`, c.`PublicPage`, IF(c.`LogoS3Key` IS NULL, 0, 1) AS `HasLogo`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'form' AS _set, IFNULL(f.`Open`, 0) AS `Open`, IFNULL(f.`IntroText`, '') AS `IntroText`,
        IFNULL(f.`ConsentPurposes`, 'photos_internal,public_web,social_media,live_stream,recording_archive,results_names') AS `ConsentPurposes`,
        IFNULL(f.`RulesText`, '') AS `RulesText`, IF(f.`RulesFileS3Key` IS NULL, 0, 1) AS `HasRulesFile`, IFNULL(f.`RulesFileName`, '') AS `RulesFileName`,
        IFNULL(f.`RulesVersion`, '') AS `RulesVersion`, IFNULL(f.`PageLogo`, 1) AS `PageLogo`, IFNULL(f.`PageSports`, 1) AS `PageSports`,
        IFNULL(f.`PageGroups`, 1) AS `PageGroups`, IFNULL(f.`PageContact`, 1) AS `PageContact`, IF(f.`ClubID` IS NULL, 0, 1) AS `Saved`
        FROM `Clubs` c LEFT JOIN `SignupForms` f ON f.`ClubID` = c.`ClubID` WHERE c.`ClubID` = _ClubID;
    SELECT 'questions' AS _set, q.`QuestionID`, q.`Ord`, q.`Kind`, q.`Label`, q.`Options`, q.`Required`
        FROM `SignupQuestions` q WHERE q.`ClubID` = _ClubID ORDER BY q.`Ord`, q.`QuestionID`;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, sc.`Sport`, g.`BornFrom`, g.`BornTo`, g.`TakesNewMembers`
        FROM `ClubGroups` g
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        INNER JOIN `Sections` sc ON sc.`SectionID` = g.`SectionID`
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
        ORDER BY sc.`Sport`, g.`BornFrom` DESC, g.`Name`;
    SELECT 'summary' AS _set, (SELECT COUNT(*) FROM `SignupRequests` r WHERE r.`ClubID` = _ClubID AND r.`Status` = 'open') AS `OpenRequests`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
