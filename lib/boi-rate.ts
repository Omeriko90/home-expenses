import { prisma } from "@/lib/db";
import type { RateChange } from "@/lib/loans";

export { PRIME_MARGIN_PCT } from "@/lib/loans";

const BOI_RATE_URL =
  "https://edge.boi.gov.il/FusionEdgeServer/sdmx/v2/data/dataflow/BOI.STATISTICS/BR/1.0/MNT_RIB_BOI_D?format=csv&startPeriod=2000-01-01";
const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

type DailyObservation = { date: Date; ratePct: number };

function parseBoiCsv(csv: string): DailyObservation[] {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",");
  const dateCol = headers.indexOf("TIME_PERIOD");
  const valueCol = headers.indexOf("OBS_VALUE");
  if (dateCol === -1 || valueCol === -1) return [];
  const observations: DailyObservation[] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(",");
    const rawDate = cells[dateCol];
    const ratePct = Number(cells[valueCol]);
    if (!rawDate || !Number.isFinite(ratePct)) continue;
    const [year, month, day] = rawDate.split("-").map(Number);
    if (!year || !month || !day) continue;
    observations.push({
      date: new Date(Date.UTC(year, month - 1, day)),
      ratePct,
    });
  }
  return observations.sort((a, b) => a.date.getTime() - b.date.getTime());
}

function toChangePoints(observations: DailyObservation[]): DailyObservation[] {
  const changes: DailyObservation[] = [];
  for (const observation of observations) {
    const last = changes[changes.length - 1];
    if (!last || last.ratePct !== observation.ratePct) {
      changes.push(observation);
    }
  }
  return changes;
}

async function markAttempt() {
  await prisma.boiRateSyncState.upsert({
    where: { id: 1 },
    update: { lastFetchedAt: new Date() },
    create: { id: 1, lastFetchedAt: new Date() },
  });
}

export async function ensureBoiRates(): Promise<void> {
  try {
    const syncState = await prisma.boiRateSyncState.findUnique({
      where: { id: 1 },
    });
    if (
      syncState &&
      Date.now() - syncState.lastFetchedAt.getTime() < SYNC_INTERVAL_MS
    ) {
      return;
    }
    await markAttempt();
    const response = await fetch(BOI_RATE_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return;
    const changes = toChangePoints(parseBoiCsv(await response.text()));
    for (const change of changes) {
      await prisma.boiRate.upsert({
        where: { effectiveDate: change.date },
        update: { ratePct: change.ratePct },
        create: { effectiveDate: change.date, ratePct: change.ratePct },
      });
    }
  } catch {
    return;
  }
}

export async function getBoiRateChanges(): Promise<RateChange[]> {
  const rates = await prisma.boiRate.findMany({
    orderBy: { effectiveDate: "asc" },
  });
  const byMonth = new Map<number, RateChange>();
  for (const rate of rates) {
    const year = rate.effectiveDate.getUTCFullYear();
    const month = rate.effectiveDate.getUTCMonth() + 1;
    const day = rate.effectiveDate.getUTCDate();
    const applied =
      day === 1 ? { year, month } : month === 12
        ? { year: year + 1, month: 1 }
        : { year, month: month + 1 };
    byMonth.set(applied.year * 12 + applied.month, {
      year: applied.year,
      month: applied.month,
      boiRatePct: Number(rate.ratePct),
    });
  }
  const monthly = [...byMonth.values()];
  const changes: RateChange[] = [];
  for (const entry of monthly) {
    const last = changes[changes.length - 1];
    if (!last || last.boiRatePct !== entry.boiRatePct) changes.push(entry);
  }
  return changes;
}
