import { MaxUint256, parseEther } from "ethers";
import type { EquipmentListingTerms } from "../types/rental.ts";

interface EquipmentListingInput {
  description: string;
  rentalFee: string;
  deposit: string;
  rentalDuration: string;
}

function parsePositiveEther(input: string, label: string): bigint {
  if (!/^\d+(\.\d{1,18})?$/.test(input.trim())) {
    throw new Error(`${label}: įveskite ETH sumą su tašku ir iki 18 skaitmenų po jo.`);
  }

  const amountWei = parseEther(input.trim());

  if (amountWei <= 0n || amountWei > MaxUint256) {
    throw new Error(`${label}: suma turi būti teigiama ir tilpti į uint256.`);
  }

  return amountWei;
}

export function parseEquipmentListing(
  input: EquipmentListingInput,
): EquipmentListingTerms {
  const description = input.description.trim();

  if (!description) throw new Error("Įveskite įrangos aprašą.");

  const rentalFeeWei = parsePositiveEther(input.rentalFee, "Nuomos mokestis");
  const depositWei = parsePositiveEther(input.deposit, "Užstatas");

  if (!/^\d+$/.test(input.rentalDuration.trim())) {
    throw new Error("Nuomos trukmę įveskite sveikomis teigiamomis sekundėmis.");
  }

  const rentalDurationSeconds = BigInt(input.rentalDuration.trim());

  if (rentalDurationSeconds <= 0n || rentalDurationSeconds > MaxUint256) {
    throw new Error("Nuomos trukmė turi būti teigiama ir tilpti į uint256.");
  }

  return { description, rentalFeeWei, depositWei, rentalDurationSeconds };
}
