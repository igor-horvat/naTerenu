-- Na Terenu DEMO DATA, part 4: GUARDIANS, INVITATIONS AND CLAIMS of "NK Primjer" (task 10; PLAN §3.2).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoImport.sql -- also into a database
-- that already holds the demo data of an earlier task. Idempotent: a second run does nothing.
--
-- The nine records tied to the demo persons (numbers 1-9) are CLAIMED since task 08; this adds what
-- task 10 shows around them:
--   * the demo guardians OWN their contact rows of their children (MemberContacts.UserID), so
--     "contact details change at once" can be tried;
--   * LUKA HORVAT'S PAYER is his father alone (a guardian named one payer);
--   * INVITATIONS to members 10-16: two pending (mailed two days ago), one expired, one revoked.
--     Their tokens were never mailed anywhere: the hashes are of random values, so no link opens
--     them -- send a real one from Članovi -> Pozivnice. Nothing is queued (the club is active and
--     a queued row would be "sent", i.e. logged, by the worker);
--   * THE GUARDIANS' REQUESTS: Ema Kovač's mother asks for a corrected date of birth (open), Nika
--     Babić's mother asks to leave the club (open), and Filip Kovač's surname was once asked to be
--     changed and refused with a reason;
--   * the board has looked at "what parents will get" (the checklist's preview line).
-- A CLAIM CODE needs the API's key: bin/seedDemo.sh makes one for a member with no e-mail and
-- prints it once (bin/seedDemoClaimCode.js).
SET @dc_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dc_sec  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');

-- the guardians' and the adult members' own contact rows
UPDATE `MemberContacts` k
    INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID` AND m.`ClubID` = @dc_club AND m.`PersonID` IS NOT NULL
    INNER JOIN `Users` u ON u.`Email` = k.`Email` AND u.`DeletedAt` IS NULL
    SET k.`UserID` = u.`UserID`
    WHERE k.`UserID` IS NULL AND k.`Email` <> ''
      AND (EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = m.`PersonID` AND g.`AdultUserID` = u.`UserID` AND g.`EndedAt` IS NULL)
           OR EXISTS (SELECT 1 FROM `Persons` p WHERE p.`PersonID` = m.`PersonID` AND p.`UserID` = u.`UserID`));

-- Luka Horvat: the father pays (once: only while nobody is named)
UPDATE `ClubMembers` m
    INNER JOIN `Users` u ON u.`Email` = 'tata.horvat@naterenu.test'
    INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`AdultUserID` = u.`UserID` AND g.`EndedAt` IS NULL
    SET m.`PayerUserID` = u.`UserID`
    WHERE m.`ClubID` = @dc_club AND m.`MemberNo` = 5 AND m.`PayerUserID` IS NULL
      AND NOT EXISTS (SELECT 1 FROM `MemberInvites` i WHERE i.`ClubID` = @dc_club);

-- invitations: 10 and 11 pending, 13 expired, 16 revoked
INSERT INTO `MemberInvites` (`ClubID`, `MemberID`, `Email`, `Name`, `Relation`, `TokenHash`, `Status`, `InvitedByUserID`, `SentAt`, `ExpiresAt`, `CreatedAt`)
    SELECT @dc_club, m.`MemberID`, k.`Email`, k.`Name`, 'mother', SHA2(UUID(), 256), x.`Status`, @dc_sec,
           NOW() - INTERVAL x.`Ago` DAY, NOW() - INTERVAL x.`Ago` DAY + INTERVAL 14 DAY, NOW() - INTERVAL x.`Ago` DAY
    FROM (SELECT 10 AS `No`, 'pending' AS `Status`, 2 AS `Ago` UNION ALL SELECT 11, 'pending', 2
          UNION ALL SELECT 13, 'pending', 20 UNION ALL SELECT 16, 'revoked', 5) x
    INNER JOIN `ClubMembers` m ON m.`ClubID` = @dc_club AND m.`MemberNo` = x.`No` AND m.`PersonID` IS NULL AND m.`LeftDate` IS NULL
    INNER JOIN `MemberContacts` k ON k.`MemberID` = m.`MemberID` AND k.`Relation` = 'mother' AND k.`Email` <> ''
    WHERE @dc_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `MemberInvites` i WHERE i.`ClubID` = @dc_club);

-- the guardians' requests
INSERT INTO `MemberRequests` (`MemberID`, `ClubID`, `Kind`, `Field`, `NewValue`, `Note`, `Status`, `ByUserID`, `ByName`, `DecidedByUserID`, `DecidedByName`,
                              `DecideReason`, `CreatedAt`, `DecidedAt`)
    SELECT m.`MemberID`, @dc_club, x.`Kind`, x.`Field`, x.`NewValue`, x.`Note`, x.`Status`, u.`UserID`, TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)),
           IF(x.`Status` = 'refused', @dc_sec, NULL), IF(x.`Status` = 'refused', 'Tanja Tajnić', ''), x.`Reason`,
           NOW() - INTERVAL x.`Ago` DAY, IF(x.`Status` = 'refused', NOW() - INTERVAL x.`Ago` - 1 DAY, NULL)
    FROM (SELECT 6 AS `No`, 'mama.kovac@naterenu.test' AS `Email`, 'correction' AS `Kind`, 'BirthDate' AS `Field`, '2015-09-12' AS `NewValue`,
                 'U rodnom listu piše 12. rujna.' AS `Note`, 'open' AS `Status`, '' AS `Reason`, 1 AS `Ago`
          UNION ALL SELECT 8, 'mama.babic@naterenu.test', 'leave', '', NULL, 'Selimo se u Varaždin krajem mjeseca.', 'open', '', 3
          UNION ALL SELECT 7, 'tata.kovac@naterenu.test', 'correction', 'Surname', 'Kovač-Horvat', '', 'refused',
                           'Molimo donesite rješenje o promjeni prezimena.', 30) x
    INNER JOIN `ClubMembers` m ON m.`ClubID` = @dc_club AND m.`MemberNo` = x.`No`
    INNER JOIN `Users` u ON u.`Email` = x.`Email`
    WHERE @dc_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `MemberRequests` r WHERE r.`ClubID` = @dc_club);

UPDATE `Clubs` SET `PreviewSeenAt` = NOW() WHERE `ClubID` = @dc_club AND `PreviewSeenAt` IS NULL;
