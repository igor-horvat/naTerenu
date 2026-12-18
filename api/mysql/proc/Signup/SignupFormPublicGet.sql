USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SignupFormPublicGet`;
DELIMITER $$
CREATE PROCEDURE `SignupFormPublicGet`(
    IN _Slug VARCHAR(60)
)
MyProc:BEGIN
    -- THE CLUB'S SIGN-UP FORM AS ANYBODY READS IT, <app>/k/<slug>/upis (PLAN §2.4, §3.3 steps 1-3;
    -- task 11): NO LOGIN -- "nothing works signed out except reading the sign-up form". Only an
    -- OPEN form of an ACTIVE club (a club in setup shows nothing to parents); anything else is the
    -- same 117562. It does not depend on the public page's switch: the link may come from a poster.
    -- Carries the club's name and no person. The consent texts are the API's (common/legal).
    -- Sets: club { ClubID, ShortName, LegalName, City, Slug }, form { IntroText, ConsentPurposes,
    --       RulesText, HasRulesFile, RulesFileName, RulesVersion }, questions [{ QuestionID, Kind,
    --       Label, Options, Required }], groups [{ GroupID, Name, Sport, BornFrom, BornTo }] (the
    --       groups that take new members).
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SELECT c.`ClubID` INTO myclub FROM `Clubs` c INNER JOIN `SignupForms` f ON f.`ClubID` = c.`ClubID`
        WHERE c.`Slug` = LOWER(TRIM(IFNULL(_Slug, ''))) AND c.`Status` = 'active' AND f.`Open` = 1 LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117562 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'club' AS _set, c.`ClubID`, c.`ShortName`, c.`LegalName`, c.`City`, c.`Slug` FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SELECT 'form' AS _set, f.`IntroText`, f.`ConsentPurposes`, IFNULL(f.`RulesText`, '') AS `RulesText`,
        IF(f.`RulesFileS3Key` IS NULL, 0, 1) AS `HasRulesFile`, f.`RulesFileName`, f.`RulesVersion`
        FROM `SignupForms` f WHERE f.`ClubID` = myclub;
    SELECT 'questions' AS _set, q.`QuestionID`, q.`Kind`, q.`Label`, q.`Options`, q.`Required`
        FROM `SignupQuestions` q WHERE q.`ClubID` = myclub ORDER BY q.`Ord`, q.`QuestionID`;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, sc.`Sport`, g.`BornFrom`, g.`BornTo`
        FROM `ClubGroups` g
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        INNER JOIN `Sections` sc ON sc.`SectionID` = g.`SectionID`
        WHERE g.`ClubID` = myclub AND g.`Active` = 1 AND g.`TakesNewMembers` = 1
        ORDER BY sc.`Sport`, g.`BornFrom` DESC, g.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
