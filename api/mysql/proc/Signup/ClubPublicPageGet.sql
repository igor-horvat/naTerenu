USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPublicPageGet`;
DELIMITER $$
CREATE PROCEDURE `ClubPublicPageGet`(
    IN _Slug VARCHAR(60)
)
MyProc:BEGIN
    -- THE CLUB'S PUBLIC PAGE <web>/k/<slug> (PLAN §1.5, §2.6, §5.12; task 11): NO LOGIN, so it
    -- carries ONLY WHAT THE CLUB SWITCHED ON and NEVER A LIST OF PEOPLE -- no member, no coach, no
    -- count of members. The name always; the logo, the sports, the groups that take new members
    -- and the contact each by its own switch (SignupForms.Page*); "Upiši se" when the form is open.
    -- OFF BY DEFAULT (Clubs.PublicPage): a club with the page off, a club that is not ACTIVE and a
    -- slug nobody has are the same "not found" (117561), so nobody learns which clubs are in.
    -- Sets: club { ShortName, LegalName, City, Slug, HasLogo, FormOpen, ShowSports, ShowGroups,
    --              ShowContact, ContactEmail, ContactPhone, Website, Address, PostalCode },
    --       sports [{ Sport, NameEn, Kind }] (task 69: Sport the Croatian name, NameEn the English one; Ostalo's typed name
    --       in both), groups [{ Name, Sport, BornFrom, BornTo }].
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mylogo, mysports, mygroups, mycontact, myopen TINYINT UNSIGNED DEFAULT 0;
    SELECT c.`ClubID`, IFNULL(f.`PageLogo`, 1), IFNULL(f.`PageSports`, 1), IFNULL(f.`PageGroups`, 1), IFNULL(f.`PageContact`, 1), IFNULL(f.`Open`, 0)
        INTO myclub, mylogo, mysports, mygroups, mycontact, myopen
        FROM `Clubs` c LEFT JOIN `SignupForms` f ON f.`ClubID` = c.`ClubID`
        WHERE c.`Slug` = LOWER(TRIM(IFNULL(_Slug, ''))) AND c.`Status` = 'active' AND c.`PublicPage` = 1 LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117561 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'club' AS _set, c.`ShortName`, c.`LegalName`, c.`City`, c.`Slug`,
        IF(mylogo = 1 AND c.`LogoS3Key` IS NOT NULL, 1, 0) AS `HasLogo`, myopen AS `FormOpen`,
        mysports AS `ShowSports`, mygroups AS `ShowGroups`, mycontact AS `ShowContact`,
        IF(mycontact = 1, c.`ContactEmail`, '') AS `ContactEmail`, IF(mycontact = 1, c.`ContactPhone`, '') AS `ContactPhone`,
        IF(mycontact = 1, c.`Website`, '') AS `Website`, IF(mycontact = 1, c.`Address`, '') AS `Address`,
        IF(mycontact = 1, c.`PostalCode`, '') AS `PostalCode`
        FROM `Clubs` c WHERE c.`ClubID` = myclub;
    SELECT 'sports' AS _set, sc.`Sport`, IF(sp.`Kind` = 'other', sc.`Sport`, sp.`NameEn`) AS `NameEn`, sp.`Kind`
        FROM `Sections` sc INNER JOIN `Sports` sp ON sp.`SportID` = sc.`SportID`
        WHERE mysports = 1 AND sc.`ClubID` = myclub AND sc.`Active` = 1 ORDER BY sp.`SortOrder`, sc.`Sport`;
    SELECT 'groups' AS _set, g.`Name`, sc.`Sport`, g.`BornFrom`, g.`BornTo`
        FROM `ClubGroups` g
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        INNER JOIN `Sections` sc ON sc.`SectionID` = g.`SectionID`
        WHERE mygroups = 1 AND g.`ClubID` = myclub AND g.`Active` = 1 AND g.`TakesNewMembers` = 1
        ORDER BY sc.`Sport`, g.`BornFrom` DESC, g.`Name`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
