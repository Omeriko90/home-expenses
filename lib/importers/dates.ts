const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);
const DAY_MS = 86400000;

/**
 * Parse an import cell (Excel serial / ISO / dd-mm-yyyy, optionally followed
 * by a time component) into a date-only UTC Date. Shared by the server
 * importers and the import dialog's client-side preview.
 */
export function parseImportDate(raw: unknown, fallbackYear: number): Date {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return new Date(EXCEL_EPOCH_UTC + Math.floor(raw) * DAY_MS);
  }
  if (typeof raw === "string") {
    const s = raw.trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      return new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    }
    // Start-anchored only: bank exports mix bare dates with "dd/mm/yyyy hh:mm".
    const dmy = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?!\d)/);
    if (dmy) {
      const dd = Number(dmy[1]);
      const mm = Number(dmy[2]);
      const year = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        return new Date(Date.UTC(year, mm - 1, dd));
      }
    }
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date(Date.UTC(fallbackYear, 0, 1));
}
