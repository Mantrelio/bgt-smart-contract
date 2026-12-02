// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.28;

contract EquipmentRental {
    enum RentalState { Reserved, Accepted, Active, ReturnRequested, DeductionProposed, Disputed, Completed, Cancelled }
    enum DisputeReason { None, ProposedDeduction, OverdueReturn }
    enum SettlementReason { ApprovedReturn }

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
        uint256 responseDeadline;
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

    event ItemAdded(uint256 indexed itemId, address indexed owner, string description, uint256 rentalFee, uint256 deposit, uint256 rentalDuration);
    event ReservationCreated(uint256 indexed itemId, uint256 indexed rentalId, address indexed owner, address renter, uint256 payment, uint256 acceptanceDeadline);
    event ReservationAccepted(uint256 indexed itemId, uint256 indexed rentalId, uint256 collectionDeadline);
    event ReservationCancelled(uint256 indexed itemId, uint256 indexed rentalId, address renter, uint256 refund);
    event CollectionConfirmed(uint256 indexed itemId, uint256 indexed rentalId, address owner, uint256 rentalFee, uint256 returnDeadline);
    event ReturnRequested(uint256 indexed itemId, uint256 indexed rentalId, uint256 inspectionDeadline);
    event RentalCompleted(uint256 indexed itemId, uint256 indexed rentalId, uint256 ownerAmount, uint256 renterAmount, SettlementReason reason);
    event Withdrawal(address indexed recipient, uint256 amount);

    modifier itemExists(uint256 itemId) {
        require(items[itemId].owner != address(0), "Item does not exist");

        _;
    }

    modifier onlyOngoingRental(uint256 rentalId) {
        require(rentalId > 0 && rentalId <= rentalCount, "Rental does not exist");
        require(items[rentals[rentalId].itemId].ongoingRentalId == rentalId, "Rental is no longer ongoing");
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

        require(msg.sender == items[rental.itemId].owner || msg.sender == rental.renter, "Only owner or renter");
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
        require(acceptanceDuration > 0 && collectionDuration > 0 && inspectionDuration > 0 && responseDuration > 0, "Periods must be positive");

        arbitrator = arbitratorAddress;
        acceptancePeriod = acceptanceDuration;
        collectionPeriod = collectionDuration;
        inspectionPeriod = inspectionDuration;
        deductionResponsePeriod = responseDuration;
    }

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
            responseDeadline: 0,
            proposedDeduction: 0,
            disputeReason: DisputeReason.None,
            escrow: msg.value,
            ownerDepositAllocation: 0,
            renterDepositAllocation: 0
        });
        item.ongoingRentalId = rentalId;

        emit ReservationCreated(itemId, rentalId, item.owner, msg.sender, msg.value, acceptanceDeadline);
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

    function cancelReservation(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyOwnerOrRenter(rentalId)
    {
        Rental storage rental = rentals[rentalId];
        Item storage item = items[rental.itemId];

        require(rental.state == RentalState.Reserved || rental.state == RentalState.Accepted, "Cannot cancel after collection");

        uint256 refund = rental.escrow;
        rental.state = RentalState.Cancelled;
        rental.escrow = 0;
        item.ongoingRentalId = 0;
        withdrawalBalances[rental.renter] += refund;

        emit ReservationCancelled(rental.itemId, rentalId, rental.renter, refund);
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

        emit CollectionConfirmed(rental.itemId, rentalId, item.owner, item.rentalFee, rental.returnDeadline);
    }

    function reportEquipmentReturned(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyRenter(rentalId)
        inState(rentalId, RentalState.Active)
    {
        Rental storage rental = rentals[rentalId];

        rental.state = RentalState.ReturnRequested;
        rental.inspectionDeadline = block.timestamp + inspectionPeriod;

        emit ReturnRequested(rental.itemId, rentalId, rental.inspectionDeadline);
    }

    function approveReturn(uint256 rentalId)
        external
        onlyOngoingRental(rentalId)
        onlyItemOwner(rentalId)
        inState(rentalId, RentalState.ReturnRequested)
    {
        Rental storage rental = rentals[rentalId];
        Item storage item = items[rental.itemId];

        require(block.timestamp < rental.inspectionDeadline, "Inspection deadline passed");

        rental.state = RentalState.Completed;
        rental.escrow = 0;
        rental.renterDepositAllocation = item.deposit;
        item.ongoingRentalId = 0;
        withdrawalBalances[rental.renter] += item.deposit;

        emit RentalCompleted(rental.itemId, rentalId, 0, item.deposit, SettlementReason.ApprovedReturn);
    }

    function withdraw() external {
        uint256 amount = withdrawalBalances[msg.sender];

        require(amount > 0, "No funds to withdraw");

        withdrawalBalances[msg.sender] = 0;
        (bool success, ) = payable(msg.sender).call{value: amount}("");

        require(success, "Withdrawal transfer failed");

        emit Withdrawal(msg.sender, amount);
    }

}
