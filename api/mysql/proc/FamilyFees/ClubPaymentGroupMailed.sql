USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPaymentGroupMailed`;
DELIMITER $$
CREATE PROCEDURE `ClubPaymentGroupMailed`(
    IN _GroupID INT UNSIGNED,
    IN _Mails   TINYINT UNSIGNED     -- how many payers got the confirmation
)
MyProc:BEGIN
    -- task 77; internal (the controller, after mailing a family's cash confirmation): as ClubPaymentMailed for one payment.
    UPDATE `PaymentGroups` SET `ConfirmationMailedAt` = NOW(), `ConfirmationMails` = LEAST(IFNULL(_Mails, 0), 255)
        WHERE `GroupID` = _GroupID AND `Method` = 'cash';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
