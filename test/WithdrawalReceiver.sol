// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

import { EquipmentRental } from "../contracts/EquipmentRental.sol";

// Test receiver that can reject a withdrawal, then accept the retry.
contract WithdrawalReceiver {
    EquipmentRental public immutable rentalContract;
    bool public rejectPayment = true;

    constructor(EquipmentRental rental) {
        rentalContract = rental;
    }

    function reserve(uint256 itemId) external payable {
        rentalContract.reserve{ value: msg.value }(itemId);
    }

    function withdraw() external {
        rentalContract.withdraw();
    }

    function setRejectPayment(bool reject) external {
        rejectPayment = reject;
    }

    receive() external payable {
        require(!rejectPayment, "Receiver rejects ETH");
    }
}
