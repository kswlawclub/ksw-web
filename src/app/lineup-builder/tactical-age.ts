// Resolve once per request so the server and hydration use the same Bangkok year.
export function bangkokYearBE(now = new Date()) {
  const year = new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone: "Asia/Bangkok" }).format(now);
  return Number(year) + 543;
}

export function referenceYears(currentBE: number) {
  return Array.from({ length: 11 }, (_, i) => currentBE - 5 + i);
}

export function tacticalAge(birthBE: number | null, referenceBE: number, currentBE: number) {
  // A future reference cannot make an invalid future birth year valid.
  if (birthBE === null || !Number.isInteger(birthBE) || birthBE < 2400 ||
      birthBE > currentBE || birthBE > referenceBE) return null;
  return referenceBE - birthBE;
}
