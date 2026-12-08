export const LOCAL_HARDHAT_CHAIN_ID = 31337n;

export const RentalState = {
  Reserved: 0,
  Accepted: 1,
  Active: 2,
  ReturnRequested: 3,
  DeductionProposed: 4,
  Disputed: 5,
  Completed: 6,
  Cancelled: 7,
} as const;

export const DisputeReason = {
  None: 0,
  ProposedDeduction: 1,
} as const;

export const rentalStateLabels = [
  "Rezervuota",
  "Rezervacija patvirtinta",
  "Nuomojama",
  "Pranešta apie grąžinimą",
  "Pasiūlyta išskaita",
  "Ginčas",
  "Užbaigta",
  "Atšaukta",
];

export const rentalActionLabels = {
  addItem: "Paskelbti įrangą",
  reserve: "Rezervuoti ir sumokėti",
  acceptReservation: "Patvirtinti rezervaciją",
  confirmCollection: "Patvirtinti įrangos gavimą",
  cancelReservation: "Atšaukti rezervaciją",
  expireReservation: "Užbaigti pasibaigusią rezervaciją",
  reportEquipmentReturned: "Pranešti apie grąžinimą",
  claimOverdueDeposit: "Prisiskirti užstatą dėl vėlavimo",
  approveReturn: "Patvirtinti grąžinimą be žalos",
  proposeDeduction: "Pasiūlyti išskaitą",
  finalizeUnreviewedReturn: "Užbaigti nepatikrintą grąžinimą",
  acceptDeduction: "Priimti išskaitą",
  disputeDeduction: "Užginčyti išskaitą",
  finalizeUnansweredDeduction: "Užbaigti neatsakytą išskaitą",
  resolveDispute: "Paskirstyti užstatą",
  withdraw: "Atsiimti lėšas",
};
