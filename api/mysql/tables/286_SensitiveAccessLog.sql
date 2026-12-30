USE `naTerenu`;

-- THE SENSITIVE-DATA LOG (evidencija uvida; PLAN §5.8, §4.11 step 7, §4.13 step 4, §6 `SensitiveAccessLog`; task 20):
-- every look at and every change of health data (and, from task 21, criminal-record data) BY SOMEONE OTHER THAN THE
-- PERSON AND THEIR OWN GUARDIANS. APPEND-ONLY: written ONLY by SensitiveAccessLogAdd, which THE PROCEDURES THEMSELVES
-- call in the same call that reads or writes (so no route can read without a trace; bin/CheckSensitiveProcs.sh fails on
-- a proc that touches MedicalChecks / BackgroundChecks and does not call it). No proc updates or deletes a row, except
-- AdminUserErase, which ANONYMISES the actor (ByUserID NULL, ByName '') and keeps the row.
--   ByUserID / ByName  who (the name as it was then)
--   ByRole             the role that gave the access AT THAT MOMENT: president | secretary | coach (team_manager,
--                      treasurer: never -- they have no access; kept in the enum for task 21's switches)
--   Kind               medical | background (task 21)
--   Action             list (a roster's icons, an occurrence's list, the list: ONE ROW PER LIST OPENED, its members in
--                      SensitiveAccessSubjects) | view (one member's page) | create | change | delete | export
--   Context            roster | occurrence | list | member | check | export: where it happened; task 21 (background):
--                      list (Posebna uvjerenja), person (one person's record), check (a certificate written), ban (a
--                      child-work ban written); task 25: obligations (Obveze: the list that names a member's certificate or a person's check, and a decision on one);
--                      task 72: lesson (a private lesson's players' medical icons: MedicalLessonStatus);
--                      task 79: squad (a team match's squad checked against the certificates: TeamMatchSquadSet)
--   GroupID / EventID / OccurDate   what was opened (a roster's group, an occurrence)
--   Subjects           how many people's data the row covers (its SensitiveAccessSubjects rows)
--   App                the session's app (UserSessions.AppName by the token's jti): naterenu (the app and its web
--                      build) | srv (the console) | '' (not known)
-- WHO READS IT: the president (the whole club; ClubSensitiveLogGet), each person "who looked at mine"
-- (MemberSensitiveLogGet: the member themself and their guardians), our admin COUNTS ONLY (AdminSensitiveLogCounts).
-- It is in the user's export (the rows they made; the rows about their own records) and survives an erase anonymised.
CREATE TABLE IF NOT EXISTS `SensitiveAccessLog` (
    `LogID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `At`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByRole`     enum('president','secretary','coach','team_manager','treasurer') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Kind`       enum('medical','background') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Action`     enum('list','view','create','change','delete','export') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Context`    enum('roster','occurrence','list','member','check','export','person','ban','obligations','lesson','squad') COLLATE utf8mb4_unicode_ci NOT NULL,
    `GroupID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EventID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `OccurDate`  date NULL DEFAULT NULL,
    `Subjects`   smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `App`        varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`LogID`),
    KEY `IX_SensitiveAccessLog_Club` (`ClubID`, `At`),
    KEY `IX_SensitiveAccessLog_By` (`ByUserID`),
    CONSTRAINT `FK_SensitiveAccessLog_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
