USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChecklistState`;
DELIMITER $$
CREATE PROCEDURE `ClubChecklistState`(
    IN  _ClubID   INT UNSIGNED,
    OUT _Lines    JSON,              -- [{ Ord, Key, Required, Task, Done, Missing }]
    OUT _Blocking INT                -- how many lines stop "go active"
)
MyProc:BEGIN
    -- THE ONBOARDING CHECKLIST (PLAN §3.1), worked out FROM THE CLUB'S REAL DATA -- THE one
    -- place it lives. ClubChecklistGet shows it; ClubGoActive and AdminClubStatusSet ask it
    -- before a club becomes 'active'.
    --
    --   Ord Key         ● Task  green when
    --    1  request        -    the request was approved (the club is past 'requested')
    --    2  taxProfile  ●  -    legal form, VAT, profit tax and bookkeeping are always set; the
    --                           founding year is given                     (Missing: foundedYear)
    --    3  dpa         ●  -    a contract record: dpa, signed, with its PDF
    --    4  clubData    ●  -    the address and the city, an active bank account (IBAN), an
    --                           active sport (section), the contact e-mail
    --                                   (Missing: address, city, bankAccount, section, contactEmail)
    --    5  board       ●  -    an active president, and a safeguarding contact who still holds
    --                           a role in the club                (Missing: president, safeguarding)
    --    6  structure   ●  -    a current season, and an active group in it   (Missing: season, group)
    --    7  members     ●  -    at least one member who has not left
    --    8  fees           -    optional: an active fee plan (FeePlans; task 12)
    --    9  signupForm     -    optional: the sign-up form is open (SignupForms.Open; task 11)
    --   10  preview        -    the board looked at what parents will get (Clubs.PreviewSeenAt; ClubInvitePreviewGet)
    --   11  active         -    the club is active
    --
    -- Required = the plan's ●. Task = the build task that brings the line's screens and data;
    -- 0 = built. A LINE WHOSE TASK IS NOT BUILT YET NEVER BLOCKS (it shows "comes with task N"
    -- unless its data is already there). _Blocking counts the lines with Required = 1, Task = 0
    -- and Done = 0. THE TASK THAT BUILDS A LINE sets its Task to 0 here and writes its real
    -- condition (08 did: structure and members; 12 did: fees; 11 did: signupForm; 10: preview), and adds
    -- the key to CHECKLIST_LINES in onboardingRules.ts. Internal: selects nothing.
    DECLARE mystatus VARCHAR(10) DEFAULT NULL;
    DECLARE myaddress, mycity, mymail VARCHAR(200) DEFAULT '';
    DECLARE myfounded SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE mysafe INT UNSIGNED DEFAULT NULL;
    DECLARE mypreview DATETIME DEFAULT NULL;
    DECLARE mydpa, mybank, mysection, mypres, mysafeok, myseason, mygroup, mymember, myform, myfees TINYINT UNSIGNED DEFAULT 0;
    DECLARE mymissdata, mymissboard, mymissstruct VARCHAR(200) DEFAULT '';
    SET _Lines = JSON_ARRAY(), _Blocking = 0;
    SELECT c.`Status`, c.`Address`, c.`City`, c.`ContactEmail`, c.`FoundedYear`, c.`SafeguardingUserID`, c.`PreviewSeenAt`
        INTO mystatus, myaddress, mycity, mymail, myfounded, mysafe, mypreview
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    IF mystatus IS NULL THEN
        LEAVE MyProc;
    END IF;
    SET mydpa = IF(EXISTS (SELECT 1 FROM `ClubContracts` k WHERE k.`ClubID` = _ClubID AND k.`Kind` = 'dpa' AND k.`Status` = 'signed'
                           AND k.`FileS3Key` IS NOT NULL), 1, 0);
    SET mybank = IF(EXISTS (SELECT 1 FROM `ClubBankAccounts` b WHERE b.`ClubID` = _ClubID AND b.`Active` = 1), 1, 0);
    SET mysection = IF(EXISTS (SELECT 1 FROM `Sections` s WHERE s.`ClubID` = _ClubID AND s.`Active` = 1), 1, 0);
    SET mypres = IF(EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`Role` = 'president' AND r.`Active` = 1), 1, 0);
    SET mysafeok = IF(mysafe IS NOT NULL AND EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`UserID` = mysafe AND r.`Active` = 1), 1, 0);
    SET myseason = IF(EXISTS (SELECT 1 FROM `Seasons` s WHERE s.`ClubID` = _ClubID AND s.`IsCurrent` = 1), 1, 0);
    SET mygroup = IF(EXISTS (SELECT 1 FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
                             WHERE g.`ClubID` = _ClubID AND g.`Active` = 1 AND s.`IsCurrent` = 1), 1, 0);
    SET mymember = IF(EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`ClubID` = _ClubID AND m.`LeftDate` IS NULL), 1, 0);
    SET myform = IF(EXISTS (SELECT 1 FROM `SignupForms` f WHERE f.`ClubID` = _ClubID AND f.`Open` = 1), 1, 0);
    SET myfees = IF(EXISTS (SELECT 1 FROM `FeePlans` p WHERE p.`ClubID` = _ClubID AND p.`Active` = 1), 1, 0);
    SET mymissstruct = CONCAT_WS(',', IF(myseason = 0, 'season', NULL), IF(mygroup = 0, 'group', NULL));
    SET mymissdata = CONCAT_WS(',',
        IF(TRIM(myaddress) = '', 'address', NULL), IF(TRIM(mycity) = '', 'city', NULL), IF(mybank = 0, 'bankAccount', NULL),
        IF(mysection = 0, 'section', NULL), IF(TRIM(mymail) = '', 'contactEmail', NULL));
    SET mymissboard = CONCAT_WS(',', IF(mypres = 0, 'president', NULL), IF(mysafeok = 0, 'safeguarding', NULL));
    SET _Lines = JSON_ARRAY(
        JSON_OBJECT('Ord', 1,  'Key', 'request',    'Required', 0, 'Task', 0,  'Done', IF(mystatus <> 'requested', 1, 0), 'Missing', ''),
        JSON_OBJECT('Ord', 2,  'Key', 'taxProfile', 'Required', 1, 'Task', 0,  'Done', IF(myfounded IS NOT NULL, 1, 0), 'Missing', IF(myfounded IS NULL, 'foundedYear', '')),
        JSON_OBJECT('Ord', 3,  'Key', 'dpa',        'Required', 1, 'Task', 0,  'Done', mydpa, 'Missing', ''),
        JSON_OBJECT('Ord', 4,  'Key', 'clubData',   'Required', 1, 'Task', 0,  'Done', IF(mymissdata = '', 1, 0), 'Missing', mymissdata),
        JSON_OBJECT('Ord', 5,  'Key', 'board',      'Required', 1, 'Task', 0,  'Done', IF(mymissboard = '', 1, 0), 'Missing', mymissboard),
        JSON_OBJECT('Ord', 6,  'Key', 'structure',  'Required', 1, 'Task', 0,  'Done', IF(mymissstruct = '', 1, 0), 'Missing', mymissstruct),
        JSON_OBJECT('Ord', 7,  'Key', 'members',    'Required', 1, 'Task', 0,  'Done', mymember, 'Missing', ''),
        JSON_OBJECT('Ord', 8,  'Key', 'fees',       'Required', 0, 'Task', 0,  'Done', myfees, 'Missing', ''),
        JSON_OBJECT('Ord', 9,  'Key', 'signupForm', 'Required', 0, 'Task', 0,  'Done', myform, 'Missing', ''),
        JSON_OBJECT('Ord', 10, 'Key', 'preview',    'Required', 0, 'Task', 0,  'Done', IF(mypreview IS NULL, 0, 1), 'Missing', ''),
        JSON_OBJECT('Ord', 11, 'Key', 'active',     'Required', 0, 'Task', 0,  'Done', IF(mystatus = 'active', 1, 0), 'Missing', ''));
    SELECT COUNT(*) INTO _Blocking
        FROM JSON_TABLE(_Lines, '$[*]' COLUMNS (`Required` INT PATH '$.Required', `Task` INT PATH '$.Task', `Done` INT PATH '$.Done')) j
        WHERE j.`Required` = 1 AND j.`Task` = 0 AND j.`Done` = 0;
END $$

DELIMITER ;
