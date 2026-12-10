const contractRevertMessages: Record<string, string> = {
  "Arbitrator cannot list equipment": "Arbitras negali skelbti įrangos.",
  "Description must not be empty": "Įveskite įrangos aprašą.",
  "Item terms must be positive": "Nuomos mokestis, užstatas ir trukmė turi būti teigiami.",
  "Item does not exist": "Įrangos įrašo nėra.",
  "Rental does not exist": "Nuomos įrašo nėra.",
  "Rental is no longer ongoing": "Ši nuoma jau baigta. Atnaujinkite duomenis.",
  "Only item owner": "Veiksmą gali atlikti tik šios įrangos savininkas.",
  "Only renter": "Veiksmą gali atlikti tik šios nuomos nuomininkas.",
  "Only owner or renter":
    "Veiksmą gali atlikti tik šios nuomos savininkas arba nuomininkas.",
  "Only arbitrator": "Ginčą gali išspręsti tik arbitras.",
  "Invalid rental state": "Nuomos būsena pasikeitė. Atnaujinkite duomenis.",
  "Item already rented": "Įranga jau rezervuota arba nuomojama.",
  "Owner cannot rent own item": "Savininkas negali nuomotis savo įrangos.",
  "Arbitrator cannot rent equipment": "Arbitras negali nuomotis įrangos.",
  "Incorrect payment": "Reikia sumokėti tikslų nuomos mokestį ir užstatą.",
  "Cannot cancel after collection":
    "Po įrangos gavimo rezervacijos atšaukti negalima.",
  "Invalid deduction amount":
    "Išskaita turi būti didesnė už nulį ir neviršyti užstato.",
  "Allocation exceeds deposit": "Savininkui skiriama suma viršija užstatą.",
  "No funds to withdraw": "Atsiimtinų lėšų nėra.",
  "Withdrawal transfer failed": "Nepavyko pervesti lėšų; likutis nepakeistas.",
};

export function getWalletOrContractErrorMessage(error: unknown): string {
  const walletOrContractError = error as {
    code?: string | number;
    reason?: string;
    shortMessage?: string;
    message?: string;
    error?: { code?: number; message?: string };
    info?: { error?: { code?: number; message?: string } };
  } | null;

  const errorCode = walletOrContractError?.code;
  const providerError = walletOrContractError?.info?.error ?? walletOrContractError?.error;

  if (
    errorCode === "ACTION_REJECTED" ||
    errorCode === 4001 ||
    providerError?.code === 4001
  ) {
    return "Veiksmą atmetėte piniginėje. Galite bandyti dar kartą.";
  }

  if (
    errorCode === "INSUFFICIENT_FUNDS" ||
    (errorCode === "UNKNOWN_ERROR" &&
      /insufficient funds|insufficient balance/i.test(providerError?.message ?? ""))
  )
    return "Piniginėje nepakanka ETH mokėjimui ir transakcijos mokesčiui.";

  if (errorCode === 4100 || providerError?.code === 4100)
    return "Suteikite šiam puslapiui prieigą prie MetaMask paskyros.";

  if (
    errorCode === 4900 ||
    errorCode === 4901 ||
    providerError?.code === 4900 ||
    providerError?.code === 4901 ||
    errorCode === "NETWORK_ERROR" ||
    errorCode === "SERVER_ERROR"
  ) {
    return "Nutrūko ryšys su tinklu. Patikrinkite MetaMask ir tinklo RPC ryšį, tada atnaujinkite duomenis.";
  }

  const contractRevertReason = walletOrContractError?.reason ?? "";

  if (contractRevertMessages[contractRevertReason])
    return contractRevertMessages[contractRevertReason];

  if (contractRevertReason.includes("deadline passed"))
    return "Veiksmo terminas pasibaigė. Atnaujinkite duomenis ir pasirinkite termino pabaigos veiksmą.";

  if (contractRevertReason.includes("deadline not reached"))
    return "Terminas dar nepasiektas pagal bloko laiką. Palaukite arba iškaskite naują vietinio tinklo bloką.";

  if (errorCode === "CALL_EXCEPTION")
    return `Sutartis atmetė veiksmą. ${contractRevertReason || "Atnaujinkite duomenis ir patikrinkite būseną bei terminą."}`;

  if (errorCode === "UNKNOWN_ERROR") {
    return providerError?.message
      ? `Piniginės arba RPC klaida: ${providerError.message}`
      : "Piniginė arba RPC atmetė užklausą, bet nepateikė klaidos priežasties. Patikrinkite pasirinktą paskyrą ir tinklo ryšį.";
  }

  return (
    walletOrContractError?.shortMessage ??
    walletOrContractError?.message ??
    "Nepavyko atlikti veiksmo. Patikrinkite piniginę ir tinklo ryšį."
  );
}
