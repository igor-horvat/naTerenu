USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyCastCheck`;
DELIMITER $$
CREATE PROCEDURE `AssemblyCastCheck`(
    IN    _UserID   INT UNSIGNED,
    IN    _VoteID   INT UNSIGNED,        -- a round (Votes.Mode 'round')
    IN    _MemberID INT UNSIGNED,
    INOUT _Level    VARCHAR(10),         -- in: VoteMineFill's level for the member (own | full | proxy | NULL); out: + paper
    OUT   _Code     INT
)
MyProc:BEGIN
    -- WHO MAY GIVE A MEMBER'S ONE BALLOT IN A ROUND (task 82; PLAN §4.27 steps 2-4), for VoteCast. The round's voters were frozen at
    -- its opening (AssemblyRoundVoters): a member who was not there and not represented has no vote in it (118277; somebody who
    -- does not act for the member at all: 118231, nothing learnt). A member present by phone casts themself (or a full guardian for
    -- a child, as the roll says); A REPRESENTED MEMBER ONLY THROUGH THE HOLDER OF THE PROXY (Level proxy), never their own phone
    -- (118277); A PAPER VOTER NEVER BY PHONE (118278): their paper is typed at the desk (AssemblyAccess _Desk), Level paper -- and in a
    -- secret round not even that: only the paper totals (AssemblyPaperTotals; 118278). Internal: selects nothing.
    DECLARE myvia VARCHAR(10) DEFAULT NULL;
    DECLARE mypaper, mysecret, myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE mysession, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0;
    SELECT v.`ParentVoteID`, v.`Secret` INTO mysession, mysecret FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    SELECT rv.`Via`, rv.`Paper` INTO myvia, mypaper FROM `AssemblyRoundVoters` rv WHERE rv.`VoteID` = _VoteID AND rv.`MemberID` = _MemberID LIMIT 1;
    CALL `AssemblyAccess`(_UserID, mysession, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF myvia IS NULL THEN
        SET _Code = IF(_Level IS NULL AND mydesk = 0, 118231, 118277);
        LEAVE MyProc;
    END IF;
    IF mypaper = 1 THEN
        IF mydesk = 1 THEN
            IF mysecret = 1 THEN
                SET _Code = 118278;
            ELSE
                SET _Level = 'paper';
            END IF;
        ELSE
            SET _Code = IF(_Level IS NULL, 118231, 118278);
        END IF;
        LEAVE MyProc;
    END IF;
    IF _Level IS NULL THEN
        SET _Code = 118231;
    ELSEIF (myvia = 'proxy' AND _Level <> 'proxy') OR (myvia <> 'proxy' AND _Level = 'proxy') THEN
        SET _Code = 118277;
    END IF;
END $$

DELIMITER ;
