// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

contract EquipmentRental {
    enum RentalState {
        Reserved,
        Accepted,
        Active,
        ReturnRequested,
        DeductionProposed,
        Disputed,
        Completed,
        Cancelled
    }

    enum DisputeReason {
        None,
        ProposedDeduction
    }

    enum SettlementReason {
        ApprovedReturn,
        UnreviewedReturn,
        AcceptedDeduction,
        ArbitratedDispute,
        OverdueReturn,
        UnansweredDeduction
    }

    struct Item {
        address owner;
        string description;
        uint256 rentalFee;
        uint256 deposit;
        uint256 rentalDuration;
        uint256 ongoingRentalId;
    }

    struct Rental {
        uint256 itemId;
        address renter;
        RentalState state;
        uint256 acceptanceDeadline;
        uint256 collectionDeadline;
        uint256 returnDeadline;
        uint256 inspectionDeadline;
        uint256 deductionResponseDeadline;
        uint256 proposedDeduction;
        DisputeReason disputeReason;
        uint256 escrow;
        uint256 ownerDepositAllocation;
        uint256 renterDepositAllocation;
    }

    address public immutable arbitrator;
    uint256 public immutable acceptancePeriod;
    uint256 public immutable collectionPeriod;
    uint256 public immutable inspectionPeriod;
    uint256 public immutable deductionResponsePeriod;

    uint256 public itemCount;
    uint256 public rentalCount;

    mapping(uint256 => Item) private items;
    mapping(uint256 => Rental) private rentals;
    mapping(address => uint256) public withdrawalBalances;

    event ItemAdded(
        uint256 indexed itemId,
        address indexed owner,
        string description,
        uint256 rentalFee,
        uint256 deposit,
        uint256 rentalDuration
    );

    event ReservationCreated(
        uint256 indexed itemId,
        uint256 indexed rentalId,
        address indexed owner,
        address renter,
        uint256 payment,
        uint256 acceptanceDeadline
    );

    event ReservationAccepted(
        uint256 indexed itemId,
        uint256 indexed rentalId,
        uint256 collectionDeadline
    );

    event ReservationCancelled(
        uint256 indexed itemId,
        uint256 indexed rentalId,
        address renter,
        uint256 refund
    );

    event CollectionConfirmed(
        uint256 indexed itemId,
        uint256 indexed rentalId,
        address owner,
        uint256 rentalFee,
        uint256 returnDeadline
    );

    event ReturnRequested(
        uint256 indexed itemId,
        uint256 indexed rentalId,
        uint256 inspectionDeadline
    );

    event RentalCompleted(
        uint256 indexed itemId,
        uint256 indexed rentalId,
        uint256 ownerAmount,
        uint256 renterAmount,
        SettlementReason reason
    );

    event ReservationExpired(
        uint256 indexed itemId,
        uint256 indexed rentalId,
        address renter,
        uint256 refund
    );

    event DeductionProposed(
        uint256 indexed itemId,
        uint256 indexed rentalId,
        uint256 amount,
        uint256 deductionResponseDeadline
    );

    event DisputeOpened(uint256 indexed itemId, uint256 indexed rentalId, DisputeReason reason);

    event Withdrawal(address indexed recipient, uint256 amount);

    modifier itemExists(uint256 itemId) {
        require(items[itemId].owner != address(0), "Item does not exist");
        _;
    }

    modifier onlyOngoingRental(uint256 rentalId) {
        require(rentalId > 0 && rentalId <= rentalCount, "Rental does not exist");
        require(
            items[rentals[rentalId].itemId].ongoingRentalId == rentalId,
            "Rental is no longer ongoing"
        );
        _;
    }

    modifier onlyItemOwner(uint256 rentalId) {
        require(msg.sender == items[rentals[rentalId].itemId].owner, "Only item owner");
        _;
    }

    modifier onlyRenter(uint256 rentalId) {
        require(msg.sender == rentals[rentalId].renter, "Only renter");
        _;
    }

    modifier onlyOwnerOrRenter(uint256 rentalId) {
        Rental storage rental = rentals[rentalId];

        require(
            msg.sender == items[rental.itemId].owner || msg.sender == rental.renter,
            "Only owner or renter"
        );
        _;
    }

    modifier inState(uint256 rentalId, RentalState expectedState) {
        require(rentals[rentalId].state == expectedState, "Invalid rental state");
        _;
    }

    constructor(
        address arbitratorAddress,
        uint256 acceptanceDuration,
        uint256 collectionDuration,
        uint256 inspectionDuration,
        uint256 responseDuration
    ) {
        require(arbitratorAddress != address(0), "Arbitrator must not be zero");
        require(
            acceptanceDuration > 0 &&
                collectionDuration > 0 &&
                inspectionDuration > 0 &&
                responseDuration > 0,
            "Periods must be positive"
        );

        arbitrator = arbitratorAddress;
        acceptancePeriod = acceptanceDuration;
        collectionPeriod = collectionDuration;
        inspectionPeriod = inspectionDuration;
        deductionResponsePeriod = responseDuration;
    }

    // Equipment and data access

    function addItem(
        string calldata description,
        uint256 rentalFee,
        uint256 deposit,
        uint256 rentalDuration
    ) external {
        require(msg.sender != arbitrator, "Arbitrator cannot list equipment");
        require(bytes(description).length > 0, "Description must not be empty");
        require(rentalFee > 0 && deposit > 0 && rentalDuration > 0, "Item terms must be positive");

        uint256 itemId = ++itemCount;

        items[itemId] = Item({
            owner: msg.sender,
            description: description,
            rentalFee: rentalFee,
            deposit: deposit,
            rentalDuration: rentalDuration,
            ongoingRentalId: 0
        });

        emit ItemAdded(itemId, msg.sender, description, rentalFee, deposit, rentalDuration);
    }

    function getItem(uint256 itemId) external view itemExists(itemId) returns (Item memory) {
        return items[itemId];
    }

    function getRental(uint256 rentalId) external view returns (Rental memory) {
        require(rentalId > 0 && rentalId <= rentalCount, "Rental does not exist");

        return rentals[rentalId];
    }

    function isItemAvailable(uint256 itemId) external view itemExists(itemId) returns (bool) {
        return items[itemId].ongoingRentalId == 0;
    }

    // Reservations and collection

    function reserve(uint256 itemId) external payable itemExists(itemId) {
        Item storage item = items[itemId];

        require(item.ongoingRentalId == 0, "Item already rented");
        require(msg.sender != item.owner, "Owner cannot rent own item");
        require(msg.sender != arbitrator, "Arbitrator cannot rent equipment");
        require(msg.value == item.rentalFee + item.deposit, "Incorrect payment");

        uint256 rentalId = ++rentalCount;
        uint256 acceptanceDeadline = block.timestamp + acceptancePeriod;

        rentals[rentalId] = Rental({
            itemId: itemId,
            renter: msg.sender,
            state: RentalState.Reserved,
            acceptanceDeadline: acceptanceDeadline,
            collectionDeadline: 0,
            returnDeadline: 0,
            inspectionDeadline: 0,
            deductionResponseDeadline: 0,
            proposedDeduction: 0,
            disputeReason: DisputeReason.None,
            escrow: msg.value,
            ownerDepositAllocation: 0,
            renterDepositAllocation: 0
        });

        item.ongoingRentalId = rentalId;

        emit ReservationCreated(
            itemId,
            rentalId,
            item.owner,
            msg.sender,
            msg.value,
            acceptanceDeadline
        );
    }

    function acceptReservation(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyItemOwner(rentalId)
        inState(rentalId, RentalState.Reserved)
    {
        Rental storage rental = rentals[rentalId];

        require(block.timestamp < rental.acceptanceDeadline, "Acceptance deadline passed");

        rental.state = RentalState.Accepted;
        rental.collectionDeadline = block.timestamp + collectionPeriod;

        emit ReservationAccepted(rental.itemId, rentalId, rental.collectionDeadline);
    }

    function confirmCollection(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyRenter(rentalId)
        inState(rentalId, RentalState.Accepted)
    {
        Rental storage rental = rentals[rentalId];
        Item storage item = items[rental.itemId];

        require(block.timestamp < rental.collectionDeadline, "Collection deadline passed");

        rental.state = RentalState.Active;
        rental.returnDeadline = block.timestamp + item.rentalDuration;
        rental.escrow -= item.rentalFee;
        withdrawalBalances[item.owner] += item.rentalFee;

        emit CollectionConfirmed(
            rental.itemId,
            rentalId,
            item.owner,
            item.rentalFee,
            rental.returnDeadline
        );
    }

    function cancelReservation(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyOwnerOrRenter(rentalId)
    {
        Rental storage rental = rentals[rentalId];

        require(
            rental.state == RentalState.Reserved || rental.state == RentalState.Accepted,
            "Cannot cancel after collection"
        );

        uint256 refund = rental.escrow;

        _cancelRental(rentalId);

        emit ReservationCancelled(rental.itemId, rentalId, rental.renter, refund);
    }

    function expireReservation(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyOwnerOrRenter(rentalId)
    {
        Rental storage rental = rentals[rentalId];

        require(
            rental.state == RentalState.Reserved || rental.state == RentalState.Accepted,
            "Invalid rental state"
        );

        uint256 deadline = rental.state == RentalState.Reserved
            ? rental.acceptanceDeadline
            : rental.collectionDeadline;

        require(block.timestamp >= deadline, "Reservation deadline not reached");

        uint256 refund = rental.escrow;

        _cancelRental(rentalId);

        emit ReservationExpired(rental.itemId, rentalId, rental.renter, refund);
    }

    // Returns and inspection

    function reportEquipmentReturned(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyRenter(rentalId)
        inState(rentalId, RentalState.Active)
    {
        Rental storage rental = rentals[rentalId];

        require(block.timestamp < rental.returnDeadline, "Return deadline passed");

        rental.state = RentalState.ReturnRequested;
        rental.inspectionDeadline = block.timestamp + inspectionPeriod;

        emit ReturnRequested(rental.itemId, rentalId, rental.inspectionDeadline);
    }

    function claimOverdueDeposit(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyItemOwner(rentalId)
        inState(rentalId, RentalState.Active)
    {
        Rental storage rental = rentals[rentalId];

        require(block.timestamp >= rental.returnDeadline, "Return deadline not reached");

        _completeRental(rentalId, items[rental.itemId].deposit, SettlementReason.OverdueReturn);
    }

    function approveReturn(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyItemOwner(rentalId)
        inState(rentalId, RentalState.ReturnRequested)
    {
        Rental storage rental = rentals[rentalId];

        require(block.timestamp < rental.inspectionDeadline, "Inspection deadline passed");

        _completeRental(rentalId, 0, SettlementReason.ApprovedReturn);
    }

    function proposeDeduction(uint256 rentalId, uint256 amount)
        external
        onlyOngoingRental(rentalId)
        onlyItemOwner(rentalId)
        inState(rentalId, RentalState.ReturnRequested)
    {
        Rental storage rental = rentals[rentalId];

        require(block.timestamp < rental.inspectionDeadline, "Inspection deadline passed");
        require(amount > 0 && amount <= items[rental.itemId].deposit, "Invalid deduction amount");

        rental.proposedDeduction = amount;
        rental.deductionResponseDeadline = block.timestamp + deductionResponsePeriod;
        rental.state = RentalState.DeductionProposed;

        emit DeductionProposed(rental.itemId, rentalId, amount, rental.deductionResponseDeadline);
    }

    function finalizeUnreviewedReturn(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyOwnerOrRenter(rentalId)
        inState(rentalId, RentalState.ReturnRequested)
    {
        require(
            block.timestamp >= rentals[rentalId].inspectionDeadline,
            "Inspection deadline not reached"
        );

        _completeRental(rentalId, 0, SettlementReason.UnreviewedReturn);
    }

    // Deduction responses

    function acceptDeduction(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyRenter(rentalId)
        inState(rentalId, RentalState.DeductionProposed)
    {
        require(
            block.timestamp < rentals[rentalId].deductionResponseDeadline,
            "Deduction response deadline passed"
        );

        _completeRental(
            rentalId,
            rentals[rentalId].proposedDeduction,
            SettlementReason.AcceptedDeduction
        );
    }

    function disputeDeduction(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyRenter(rentalId)
        inState(rentalId, RentalState.DeductionProposed)
    {
        require(
            block.timestamp < rentals[rentalId].deductionResponseDeadline,
            "Deduction response deadline passed"
        );

        _openDispute(rentalId, DisputeReason.ProposedDeduction);
    }

    function finalizeUnansweredDeduction(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyOwnerOrRenter(rentalId)
        inState(rentalId, RentalState.DeductionProposed)
    {
        require(
            block.timestamp >= rentals[rentalId].deductionResponseDeadline,
            "Deduction response deadline not reached"
        );

        _completeRental(
            rentalId,
            rentals[rentalId].proposedDeduction,
            SettlementReason.UnansweredDeduction
        );
    }

    // Disputes and arbitration

    function resolveDispute(uint256 rentalId, uint256 ownerAmount)
        external
        onlyOngoingRental(rentalId)
        inState(rentalId, RentalState.Disputed)
    {
        require(msg.sender == arbitrator, "Only arbitrator");
        require(
            ownerAmount <= items[rentals[rentalId].itemId].deposit,
            "Allocation exceeds deposit"
        );

        _completeRental(rentalId, ownerAmount, SettlementReason.ArbitratedDispute);
    }

    // Withdrawals

    function withdraw() external {
        uint256 amount = withdrawalBalances[msg.sender];

        require(amount > 0, "No funds to withdraw");

        withdrawalBalances[msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{ value: amount }("");

        require(success, "Withdrawal transfer failed");

        emit Withdrawal(msg.sender, amount);
    }

    // Internal helpers

    function _cancelRental(uint256 rentalId) internal {
        Rental storage rental = rentals[rentalId];

        withdrawalBalances[rental.renter] += rental.escrow;
        rental.escrow = 0;
        rental.state = RentalState.Cancelled;
        items[rental.itemId].ongoingRentalId = 0;
    }

    function _openDispute(uint256 rentalId, DisputeReason reason) internal {
        Rental storage rental = rentals[rentalId];

        rental.state = RentalState.Disputed;
        rental.disputeReason = reason;

        emit DisputeOpened(rental.itemId, rentalId, reason);
    }

    function _completeRental(
        uint256 rentalId,
        uint256 ownerAmount,
        SettlementReason reason
    ) internal {
        Rental storage rental = rentals[rentalId];
        Item storage item = items[rental.itemId];
        uint256 renterAmount = item.deposit - ownerAmount;

        rental.state = RentalState.Completed;
        rental.escrow = 0;
        rental.ownerDepositAllocation = ownerAmount;
        rental.renterDepositAllocation = renterAmount;
        item.ongoingRentalId = 0;

        withdrawalBalances[item.owner] += ownerAmount;
        withdrawalBalances[rental.renter] += renterAmount;

        emit RentalCompleted(rental.itemId, rentalId, ownerAmount, renterAmount, reason);
    }
}
