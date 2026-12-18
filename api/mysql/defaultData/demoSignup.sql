-- Na Terenu DEMO DATA, part 5: THE SIGN-UP FORM AND CONSENTS of "NK Primjer" (task 11; PLAN §3.3).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoClaims.sql -- also into a database
-- that already holds the demo data of an earlier task. Idempotent: a second run does nothing
-- (everything hangs on "the demo club has no SignupForms row yet").
--
--   * THE FORM is open: an intro, the rules as a text, three questions (a choice that is required,
--     a text, a yes / no), every optional purpose asked; U9 and U11 take new members (they did
--     already). THE PUBLIC PAGE is on: <web>/k/nk-primjer.
--   * TWO SIGN-UP REQUESTS from the Babić mother: Tin Babić (2017) wants U9 and waits, with a
--     question the secretary asked back; Mia Babić (2012) was refused with a reason ("U13 is full").
--     No OIB in either: an OIB is stored only encrypted with the API's key.
--   * CONSENTS of the claimed children (numbers 5-9), signed by the mothers a week ago: the notice,
--     the rules and the six purposes for Luka Horvat, Ema and Filip Kovač and Dino Marić (16, own
--     account: his mother signs) -- photos inside the club "yes" for all, the rest mixed. LUKA
--     HORVAT'S "SOCIAL MEDIA" WAS GIVEN AND THEN REVOKED: two rows, the newer one a "no".
--     NIKA BABIĆ HAS NONE: her mother's Početna shows "Privole za: Nika" (the first run after a claim).
--     The adult members (1-4) have none either.
-- The text versions are the drafts' (common/legal/consentTexts.ts: 2026-11-12).
SET @ds_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @ds_sec  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');
SET @ds_new  = IF(@ds_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `SignupForms` f WHERE f.`ClubID` = @ds_club), 1, 0);
SET @ds_rules = '2026-11-01 09:00:00';
SET @ds_ver  = '2026-11-12';

INSERT INTO `SignupForms` (`ClubID`, `Open`, `IntroText`, `RulesText`, `RulesVersion`, `UpdatedByUserID`)
    SELECT @ds_club, 1,
        'Dobro došli u NK Primjer! Treninzi su utorkom i četvrtkom u 17:30 na igralištu kluba. Na prvi trening ponesite tenisice i bocu vode.',
        '1. Na trening dolazimo na vrijeme i u opremi kluba.\n2. Izostanak javljamo treneru.\n3. Na tribinama navijamo pristojno: bez vrijeđanja sudaca, igrača i trenera.\n4. Članarina se plaća do 15. u mjesecu.',
        @ds_rules, @ds_sec
    FROM DUAL WHERE @ds_new = 1;
UPDATE `Clubs` SET `PublicPage` = 1 WHERE `ClubID` = @ds_club AND @ds_new = 1;
INSERT INTO `SignupQuestions` (`ClubID`, `Ord`, `Kind`, `Label`, `Options`, `Required`)
    SELECT @ds_club, x.`Ord`, x.`Kind`, x.`Label`, x.`Options`, x.`Required`
    FROM (SELECT 1 AS `Ord`, 'choice' AS `Kind`, 'Veličina dresa' AS `Label`, JSON_ARRAY('116', '128', '140', '152', '164', 'S', 'M') AS `Options`, 1 AS `Required`
          UNION ALL SELECT 2, 'text', 'Prethodni klub (ako ga ima)', NULL, 0
          UNION ALL SELECT 3, 'yesno', 'Može li dijete samo dolaziti na trening?', NULL, 0) x
    WHERE @ds_new = 1;

-- two requests of the Babić mother
SET @ds_mama3 = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.babic@naterenu.test');
SET @ds_q1 = (SELECT `QuestionID` FROM `SignupQuestions` WHERE `ClubID` = @ds_club AND `Ord` = 1);
INSERT INTO `SignupRequests` (`ClubID`, `ByUserID`, `ByName`, `Who`, `Relation`, `Name`, `Surname`, `BirthDate`, `Sex`, `Address`, `PostalCode`, `City`, `GroupID`,
        `Phone`, `Contacts`, `Answers`, `Consents`, `Note`, `Status`, `Question`, `QuestionAt`, `QuestionByName`, `DecidedByUserID`, `DecidedByName`, `DecideReason`,
        `DecidedAt`, `AppName`, `Locale`, `CreatedAt`)
    SELECT @ds_club, @ds_mama3, 'Sanja Babić', 'child', 'mother', x.`Name`, 'Babić', x.`BirthDate`, x.`Sex`, 'Vrtna 4', '10000', 'Zagreb',
        (SELECT g.`GroupID` FROM `ClubGroups` g WHERE g.`ClubID` = @ds_club AND g.`Name` = x.`GroupName` ORDER BY g.`GroupID` DESC LIMIT 1),
        '+385915550303', JSON_ARRAY(),
        JSON_ARRAY(JSON_OBJECT('QuestionID', @ds_q1, 'Label', 'Veličina dresa', 'Kind', 'choice', 'Value', x.`Size`)),
        JSON_ARRAY(JSON_OBJECT('Purpose', 'notice', 'Given', 1, 'Version', @ds_ver), JSON_OBJECT('Purpose', 'rules', 'Given', 1, 'Version', @ds_rules),
                   JSON_OBJECT('Purpose', 'photos_internal', 'Given', 1, 'Version', @ds_ver), JSON_OBJECT('Purpose', 'public_web', 'Given', 0, 'Version', @ds_ver),
                   JSON_OBJECT('Purpose', 'social_media', 'Given', 0, 'Version', @ds_ver), JSON_OBJECT('Purpose', 'live_stream', 'Given', 1, 'Version', @ds_ver),
                   JSON_OBJECT('Purpose', 'recording_archive', 'Given', 0, 'Version', @ds_ver), JSON_OBJECT('Purpose', 'results_names', 'Given', 1, 'Version', @ds_ver)),
        x.`Note`, x.`Status`, x.`Question`, IF(x.`Question` = '', NULL, NOW() - INTERVAL 1 DAY), IF(x.`Question` = '', '', 'Tanja Tajnić'),
        IF(x.`Status` = 'refused', @ds_sec, NULL), IF(x.`Status` = 'refused', 'Tanja Tajnić', ''), x.`Reason`, IF(x.`Status` = 'refused', NOW() - INTERVAL 3 DAY, NULL),
        'naterenu', 'hr', NOW() - INTERVAL x.`Ago` DAY
    FROM (SELECT 'Tin' AS `Name`, '2017-04-12' AS `BirthDate`, 'm' AS `Sex`, 'U9' AS `GroupName`, '128' AS `Size`, 'Tin je Nikin brat.' AS `Note`, 'open' AS `Status`,
                 'Je li Tin već trenirao u nekom klubu?' AS `Question`, '' AS `Reason`, 2 AS `Ago`
          UNION ALL SELECT 'Mia', '2013-02-03', 'f', 'U13', '152', '', 'refused', '', 'Grupa U13 je popunjena do kraja sezone. Javite se ponovno u lipnju.', 6) x
    WHERE @ds_new = 1 AND @ds_mama3 IS NOT NULL;

-- the consents of the claimed children, signed by their mothers a week ago (the eight purposes each)
INSERT INTO `MemberConsents` (`MemberID`, `ClubID`, `Purpose`, `Given`, `TextVersion`, `SignedByUserID`, `SignedByName`, `SignedAs`, `SignedAt`, `AppName`, `Locale`, `Source`)
    SELECT m.`MemberID`, @ds_club, p.`Purpose`,
        CASE WHEN p.`Purpose` IN ('notice', 'rules', 'photos_internal') THEN 1
             WHEN p.`Purpose` = 'social_media' THEN IF(m.`MemberNo` = 5, 1, 0)
             WHEN p.`Purpose` = 'results_names' THEN IF(m.`MemberNo` IN (5, 9), 1, 0)
             WHEN p.`Purpose` = 'live_stream' THEN IF(m.`MemberNo` IN (6, 7, 9), 1, 0)
             ELSE 0 END,
        IF(p.`Purpose` = 'rules', @ds_rules, @ds_ver), u.`UserID`, TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 'guardian', NOW() - INTERVAL 7 DAY, 'naterenu', 'hr', 'app'
    FROM `ClubMembers` m
    INNER JOIN (SELECT 5 AS `No`, 'mama.horvat@naterenu.test' AS `Email` UNION ALL SELECT 6, 'mama.kovac@naterenu.test' UNION ALL SELECT 7, 'mama.kovac@naterenu.test'
                UNION ALL SELECT 9, 'mama.maric@naterenu.test') s ON s.`No` = m.`MemberNo`
    INNER JOIN `Users` u ON u.`Email` = s.`Email`
    INNER JOIN (SELECT 1 AS `Ord`, 'notice' AS `Purpose` UNION ALL SELECT 2, 'rules' UNION ALL SELECT 3, 'photos_internal' UNION ALL SELECT 4, 'public_web'
                UNION ALL SELECT 5, 'social_media' UNION ALL SELECT 6, 'live_stream' UNION ALL SELECT 7, 'recording_archive' UNION ALL SELECT 8, 'results_names') p
    WHERE m.`ClubID` = @ds_club AND @ds_new = 1
    ORDER BY m.`MemberNo`, p.`Ord`;
-- Luka Horvat: "social media" revoked two days ago -- A NEW ROW; the consent above it stays as it was
INSERT INTO `MemberConsents` (`MemberID`, `ClubID`, `Purpose`, `Given`, `TextVersion`, `SignedByUserID`, `SignedByName`, `SignedAs`, `SignedAt`, `AppName`, `Locale`, `Source`)
    SELECT m.`MemberID`, @ds_club, 'social_media', 0, @ds_ver, u.`UserID`, TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 'guardian', NOW() - INTERVAL 2 DAY, 'naterenu', 'hr', 'app'
    FROM `ClubMembers` m INNER JOIN `Users` u ON u.`Email` = 'mama.horvat@naterenu.test'
    WHERE m.`ClubID` = @ds_club AND m.`MemberNo` = 5 AND @ds_new = 1;
