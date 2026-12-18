USE `naTerenu`;

-- A COACH'S PROFILE IN THE CLUB'S COACH REGISTER (PLAN §4.12 step 1, §6 `CoachProfile`; task 21; Zakon o sportu čl. 17-20,
-- 29; RESEARCH §4.1). ONE ROW PER (CLUB, COACH): the club's own record of a person who holds a coach or team-manager role
-- there. Written by the president or the secretary (CoachProfileSave); the coach sees their own and PROPOSES changes
-- (CoachProposals). Every field may be empty: a club enters its real state, and the four warnings (CoachWarningsFill) never
-- block anything in this version.
--   Level              the coach's qualification level 1-5 (NULL = not entered). A level 1 coach may train under-16s alone
--                      only with pedagogical competences or a mentor of level 3 or higher (čl. 17-20)
--   InRegister         entered in the Registar stručnih kadrova (NISuS): 1 yes, 0 no, NULL not entered; only a coach in
--                      it may run training (čl. 29/3); RegisterNumber its number
--   Pedagogical        has pedagogical competences (pedagoško-psihološko-didaktičko-metodičko obrazovanje)
--   MentorName / MentorLevel   a mentor of level 3 or higher (who; typed: a coach of the club or not)
--   LicenceNumber / LicenceValidUntil   the federation's licence, where the federation asks for one (čl. 20/6)
--   TrainingHours / TrainingFrom        training hours in the current three-year period from TrainingFrom (20 renew it)
--   HasContract / ContractFrom          a contract with the club and from when (čl. 19/7)
--   BirthDate          the coach's date of birth as the club has it (a coach is of full age)
-- An erase clears UserID and keeps the row with CoachName (the club's record).
CREATE TABLE IF NOT EXISTS `CoachProfiles` (
    `CoachProfileID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `UserID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `CoachName`          varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Level`              tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `InRegister`         tinyint(1) UNSIGNED NULL DEFAULT NULL,
    `RegisterNumber`     varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Pedagogical`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `MentorName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MentorLevel`        tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `LicenceNumber`      varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LicenceValidUntil`  date NULL DEFAULT NULL,
    `TrainingHours`      smallint(5) UNSIGNED NULL DEFAULT NULL,
    `TrainingFrom`       date NULL DEFAULT NULL,
    `HasContract`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ContractFrom`       date NULL DEFAULT NULL,
    `BirthDate`          date NULL DEFAULT NULL,
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt`          datetime NULL DEFAULT NULL,
    `UpdatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`CoachProfileID`),
    UNIQUE KEY `UK_CoachProfiles_One` (`ClubID`, `UserID`),
    KEY `IX_CoachProfiles_User` (`UserID`),
    KEY `IX_CoachProfiles_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_CoachProfiles_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
