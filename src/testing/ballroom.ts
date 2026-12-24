// Test support: the Ballroom show file, built from scenario A in fixtures/scenarios.json and
// the frozen workbook library. It is test data only: the app has no bundled example show.
// No JSON imports here, so the Playwright tests can use it as well as Vitest.

interface Item {
  name: string;
  kg: number | null;
  per: 'each' | 'm';
  swl_kg: number | null;
}

interface ScenarioRow {
  note: string | null;
  item: string | null;
  length_m: number | null;
  qty: number | null;
}

type ShowRow = ScenarioRow & { snapshot: { kg: number | null; per: 'each' | 'm'; swl_kg: number | null } | null };

/** A fresh copy of the Ballroom show file each call, so tests can change it freely. */
export function buildBallroomShow<H extends { zones: Record<string, ScenarioRow[]> }>(
  scenario: { contingency: number; hang: H },
  workbook: { spec_version: string; items: Item[] },
) {
  const byName = new Map(workbook.items.map((i) => [i.name, i]));
  const zones = Object.fromEntries(
    Object.entries(scenario.hang.zones).map(([zone, rows]) => [
      zone,
      rows.map((row) => {
        const item = row.item ? byName.get(row.item) : undefined;
        if (row.item && !item) throw new Error(`Scenario item not in the workbook library: ${row.item}`);
        const shown: ShowRow = { ...row, snapshot: item ? { kg: item.kg, per: item.per, swl_kg: item.swl_kg } : null };
        return shown;
      }),
    ]),
  ) as Record<keyof H['zones'], ShowRow[]>;
  const hang: Omit<H, 'zones'> & { id: string; zones: Record<keyof H['zones'], ShowRow[]> } = { id: 'h1', ...scenario.hang, zones };
  return structuredClone({
    format: 'loadsheet/1',
    app_version: '0.0.0',
    spec_version: workbook.spec_version,
    saved_at: '2026-10-21T16:00:00+01:00',
    job: {
      name: 'The Ballroom',
      date: null,
      designer: '',
      venue: '',
      status: 'draft',
      revision: '',
      contingency: scenario.contingency,
      sheet_date: null,
    },
    hangs: [hang] as [typeof hang],
  });
}
