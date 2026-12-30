USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalMemberAccess`;
DELIMITER $$
CREATE PROCEDURE `MedicalMemberAccess`(
    IN  _UserID    INT UNSIGNED,
    IN  _MemberID  INT UNSIGNED,
    OUT _Code      INT,             -- 0 may read | 117501 not found / not yours | 117871 your club role does not see medical
                                    -- data | 117872 a helper (pratnja) does not see them
    OUT _View      VARCHAR(10),     -- parent | staff
    OUT _Role      VARCHAR(20),     -- staff: president | secretary | coach; parent: guardian | self
    OUT _ClubID    INT UNSIGNED,
    OUT _WriteCode INT              -- 0 may record / change | 117003 closed | 117004 paused | 117401 plan | 117879 the member left
)
MyProc:BEGIN
    -- WHO SEES AND WHO RECORDS ONE MEMBER'S MEDICAL DATA (PLAN §2.1, §4.11 steps 3-4 and "Who"; task 20) -- THE one rule
    -- for one member (medicalRules.ts memberMedicalAccess is its twin), in this order:
    --   PARENT  MemberAccessCheck says own (the member) or full (a guardian: mama, tata, skrbnik) and the club is active,
    --           paused or closed (a club in requested / setup shows nothing to parents) -> View 'parent' (never logged:
    --           their own record or their own child). They may RECORD a date too ("unio roditelj" until confirmed) while
    --           the club is ACTIVE.
    --   STAFF   MedicalStaffAccess + MedicalVisibleFill: the president, the secretary, a coach of a group the member is NOW
    --           in -> View 'staff' (every look and change LOGGED by the caller); they record in any status but paused /
    --           closed (ClubFeatureWriteCheck: and only in the plan; setup is fine: the club fills its data before going active).
    --   else    a helper (pratnja) 117872 (PLAN §2.1: "not ... medical dates"); a club role without medical rights (the
    --           treasurer, a team manager, another group's coach) 117871; anybody else 117501. All three are 403s.
    -- A member who left is read (history) but gets no new check (117879). Leaves tmpMedVisible / tmpMedGroups filled for
    -- a staff caller. Internal: INTO only.
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymc INT UNSIGNED DEFAULT 0;
    DECLARE myhasrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE mywc INT DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 117501, _View = '', _Role = '', _ClubID = 0, _WriteCode = 0;
    SELECT m.`ClubID`, m.`LeftDate` INTO _ClubID, myleft FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SET _ClubID = 0; LEAVE MyProc;
    END IF;
    SELECT c.`Status` INTO mystatus FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, mymc);
    IF mylevel IN ('own', 'full') AND mymc = _ClubID AND mystatus IN ('active', 'paused') THEN
        SET _Code = 0, _View = 'parent', _Role = IF(mylevel = 'own', 'self', 'guardian');
        CALL `ClubFeatureWriteCheck`(_ClubID, 'medical', mywc);
        SET _WriteCode = IF(mywc <> 0, mywc, IF(mystatus <> 'active', 117009, IF(myleft IS NOT NULL AND myleft <= mytoday, 117879, 0)));
        LEAVE MyProc;
    END IF;
    CALL `MedicalStaffAccess`(_UserID, _ClubID, _Role, myhasrole, mystatus);
    CALL `MedicalVisibleFill`(_ClubID, _Role);
    IF _Role <> '' AND (EXISTS (SELECT 1 FROM `tmpMedVisible` v WHERE v.`MemberID` = _MemberID)
                        OR (_Role IN ('president', 'secretary'))) THEN
        SET _Code = 0, _View = 'staff';
        CALL `ClubFeatureWriteCheck`(_ClubID, 'medical', mywc);
        SET _WriteCode = IF(mywc <> 0, mywc, IF(myleft IS NOT NULL AND myleft <= mytoday, 117879, 0));
        LEAVE MyProc;
    END IF;
    SET _Role = '';
    SET _Code = IF(mylevel = 'helper', 117872, IF(myhasrole = 1, 117871, 117501));
END $$

DELIMITER ;
