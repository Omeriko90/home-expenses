import type { Dictionary } from "@/lib/i18n/dictionaries";
import { PageKey, type PageKeyValue } from "./page-key";

export function getPageSubtitle(t: Dictionary, pageKey: PageKeyValue) {
  switch (pageKey) {
    case PageKey.Planning:
      return t.planning.subtitle;
    case PageKey.Income:
      return t.income.subtitle;
    case PageKey.Loans:
      return t.loans.subtitle;
    default:
      return undefined;
  }
}
