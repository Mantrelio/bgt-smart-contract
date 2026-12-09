export function getCurrentPage(hash: string) {
  if (hash === "#funds") return "funds";
  if (hash === "#rentals" || hash.startsWith("#rental-")) return "rentals";
  return "equipment";
}

export const pages = [
  { id: "equipment", label: "Įranga", icon: "equipment" },
  { id: "rentals", label: "Nuomos ir istorija", icon: "rentals" },
  { id: "funds", label: "Mano lėšos", icon: "wallet" },
] as const;

export type PageId = (typeof pages)[number]["id"];
