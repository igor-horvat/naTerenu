-- Na Terenu DEMO DATA, part 3: THE IMPORT of "NK Primjer" (task 09; PLAN §4.1 step 3).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoMembers.sql -- also into a database
-- that already holds the demo data of an earlier task. Idempotent: a second run does nothing.
--
--   * ONE LINE IN THE IMPORT LOG: the thirty members without a person (numbers 10-39) "came from
--     the club's Excel" on the day the season started, uploaded by the secretary. Its file is not
--     kept (as after 90 days), so the log shows the counts and no download.
--   * THE REMEMBERED MAPPING of that file's headers -- the same headers as the sample file
--     docs/samples/clanovi-primjer.xlsx, so uploading the sample in the demo club shows every
--     column as "zapamćeno" and the dry run can be tried at once (its rows are 19 new members:
--     nobody in the sample is in the demo club).
SET @di_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @di_sec  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');

INSERT INTO `ImportBatches` (`ClubID`, `Status`, `FileName`, `FileS3Key`, `Format`, `RowsTotal`, `Mapping`, `RowsNew`, `RowsChanged`,
                             `RowsDuplicate`, `RowsWrong`, `RowsSkipped`, `RowsWarning`, `Refused`, `ByUserID`, `ByName`, `CreatedAt`, `CheckedAt`, `AppliedAt`)
    SELECT @di_club, 'applied', 'Članovi NK Primjer 2026.xlsx', NULL, 'xlsx', 33,
           JSON_ARRAY('', 'SurnameName', 'Oib', 'BirthDate', 'Sex', 'Address', 'Group', 'JoinedDate', 'ContactName', 'ContactEmail', 'ContactPhone', 'Note'),
           30, 0, 1, 2, 0, 3,
           JSON_ARRAY(JSON_OBJECT('r', 9, 's', 'warning', 'e', JSON_ARRAY('birthYearOnly')), JSON_OBJECT('r', 14, 's', 'warning', 'e', JSON_ARRAY('phoneBad')),
                      JSON_OBJECT('r', 21, 's', 'duplicate', 'e', JSON_ARRAY('duplicateRow:7')), JSON_OBJECT('r', 26, 's', 'wrong', 'e', JSON_ARRAY('oibBad')),
                      JSON_OBJECT('r', 30, 's', 'warning', 'e', JSON_ARRAY('emailBad')), JSON_OBJECT('r', 33, 's', 'wrong', 'e', JSON_ARRAY('groupMissing'))),
           @di_sec, 'Tanja Tajnić', '2026-08-01 09:12:00', '2026-08-01 09:15:00', '2026-08-01 09:16:00'
    FROM DUAL
    WHERE @di_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `ImportBatches` WHERE `ClubID` = @di_club);

INSERT INTO `ImportMappings` (`ClubID`, `Header`, `Field`)
    SELECT @di_club, x.`Header`, x.`Field` FROM (
        SELECT 'r br' AS `Header`, '' AS `Field`
        UNION ALL SELECT 'prezime i ime', 'SurnameName' UNION ALL SELECT 'oib', 'Oib' UNION ALL SELECT 'datum rodenja', 'BirthDate'
        UNION ALL SELECT 'spol', 'Sex' UNION ALL SELECT 'adresa', 'Address' UNION ALL SELECT 'selekcija', 'Group'
        UNION ALL SELECT 'datum upisa', 'JoinedDate' UNION ALL SELECT 'ime roditelja', 'ContactName'
        UNION ALL SELECT 'e mail roditelja', 'ContactEmail' UNION ALL SELECT 'mobitel', 'ContactPhone' UNION ALL SELECT 'napomena', 'Note') x
    WHERE @di_club IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM `ImportMappings` im WHERE im.`ClubID` = @di_club AND im.`Header` = x.`Header`);
