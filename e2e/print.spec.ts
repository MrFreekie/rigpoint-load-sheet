// Phase 4: the Load Sheet prints on exactly one A4 page.
// PDF output is a Chromium feature in Playwright, so these run in Chromium only.

import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ballroom, librarySpecVersion, loadBallroom, openFile, start } from './helpers';
import { pagesWithWatermark, pdfPageCount, textOperationsPerPage } from './pdf';

test.skip(({ browserName }) => browserName !== 'chromium', 'PDF printing is Chromium-only in Playwright');

/** Count pages in a PDF by its page objects. */
function pdfPages(pdf: Buffer): number {
  return (pdf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
}

async function printToPdf(page: Page, name: string): Promise<Buffer> {
  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  await test.info().attach(name, { body: pdf, contentType: 'application/pdf' });
  writeFileSync(test.info().outputPath(name), pdf); // kept in test-results/ for a visual check
  await page.screenshot({ path: test.info().outputPath(name.replace('.pdf', '.png')), fullPage: true });
  return pdf;
}

const sheet = (page: Page) => page.getByTestId('load-sheet');
const POINT_NO_SOURCE = '⚠ CAPACITY STATED WITH NO SOURCE – attribute the figure before relying on it.';

/**
 * The page box clips anything taller than A4, so a one-page PDF alone does not prove that
 * nothing was cut off. Check the footer (the last thing on the sheet) is inside the page,
 * and report the scale used to fit it.
 */
async function expectNothingClipped(page: Page): Promise<number> {
  await page.emulateMedia({ media: 'print' });
  const m = await page.evaluate(() => {
    const p = document.querySelector('.ls-page')!.getBoundingClientRect();
    const f = document.querySelector('.ls-footer')!.getBoundingClientRect();
    const t = (document.querySelector('.ls-content') as HTMLElement).style.transform;
    return { pageBottom: p.bottom, footerBottom: f.bottom, scale: t ? Number(/scale\(([\d.]+)\)/.exec(t)![1]) : 1 };
  });
  expect(m.footerBottom, 'footer must be inside the page').toBeLessThanOrEqual(m.pageBottom + 0.5);
  return m.scale;
}

test('page counting works (sanity check for the tests below)', async ({ page }) => {
  await page.setContent(
    '<style>@page{size:A4;margin:10mm} div{break-after:page}</style><div>1</div><div>2</div><p>3</p>',
  );
  expect(pdfPages(await page.pdf({ preferCSSPageSize: true }))).toBe(3);
});

test('the Ballroom Load Sheet prints on exactly one A4 page', async ({ page }) => {
  await start(page);
  await loadBallroom(page);
  const pdf = await printToPdf(page, 'ballroom.pdf');
  expect(pdfPages(pdf)).toBe(1);
  expect(pagesWithWatermark(pdf)).toEqual([true]);
  // The Ballroom fits close to full size (about 94%: 8 pt text prints at about 7.5 pt).
  expect(await expectNothingClipped(page)).toBeGreaterThanOrEqual(0.9);

  // Only the Load Sheet prints, not the editing screen.
  await expect(page.locator('.app')).toBeHidden();
  const s = sheet(page);
  await expect(s).toBeVisible();
  await expect(s).toContainText('FLOWN ARRAY LOAD SHEET');
  await expect(s).toContainText('Static load-path analysis – single hang');
  await expect(s).toContainText('TOTAL STATIC WEIGHT444.66 kg');
  await expect(s).toContainText('Lodestar D8 LL 1000 Kg 1 Fall 7.92 x 21.80');
  await expect(s.locator('.ls-governing')).toContainText('Lodestar D8 LL 1000 Kg 1 Fall 7.92 x 21.80 – PROVISIONAL46.7% OK');
  await expect(s).toContainText('⚠ MISSING DATA – total understated. Resolve TBC / NOT FOUND / LEN? / QTY? / NO WEIGHT flags.');
  await expect(s).toContainText('Static load (unfactored) submitted for approval by the venue / structural engineer.');
  await expect(s).toContainText('Taken from the Spec library in this app'.replace('Taken', 'taken'));
  await expect(s.locator('.ls-watermark')).toHaveText('DRAFT');
  // The show was saved with one library version; when the app's library is newer, the
  // footer names both, so the printout says which data produced it. It also names the file.
  const showSpec = String(ballroom.spec_version);
  const spec = showSpec === librarySpecVersion ? showSpec : `${showSpec} (app library ${librarySpecVersion})`;
  const footer = s.locator('.ls-footer');
  await expect(footer).toContainText(`· Spec ${spec} · The Ballroom - Main Hang Left.loadsheet.json · Printed `);
  await expect(footer).toHaveText(/^RigPoint Load Sheet app \d+\.\d+\.\d+ · Spec .+ · Printed \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  // Sheet Date is left blank for handwriting.
  await expect(s.locator('.ls-write-in')).toHaveText('');
});

test('with no stated capacity the summary says the static load goes for approval', async ({ page }) => {
  await start(page);
  await loadBallroom(page);
  const summary = page.locator('#summary');
  await expect(summary).toContainText('No stated capacity – static load (unfactored) to be submitted for approval.');
  await expect(summary).toContainText('Leave blank if the static load is being submitted for approval.');
});

test('a 30-row hang still prints on one page', async ({ page }) => {
  await start(page);
  const big = structuredClone(ballroom);
  const zones = big.hangs[0]!.zones;
  const fill = (zone: string, count: number) => {
    const rows = zones[zone]!;
    while (rows.length < count) rows.push({ ...structuredClone(rows[rows.length - 1]!) });
  };
  fill('top_rigging', 3);
  fill('hoist', 10);
  fill('hook', 4);
  fill('path1', 7);
  fill('path2', 6);
  expect(Object.values(zones).reduce((n, rows) => n + rows.length, 0)).toBe(30);
  await openFile(page, 'big.loadsheet.json', JSON.stringify(big));
  await expect(page.getByText('too many rows to print')).toHaveCount(0);
  expect(pdfPages(await printToPdf(page, 'thirty-rows.pdf'))).toBe(1);
  expect(await expectNothingClipped(page)).toBeGreaterThanOrEqual(0.72);
});

test('long unbroken Job and Venue names wrap inside their cells', async ({ page }) => {
  await start(page);
  const f = structuredClone(ballroom);
  f.job.name = 'LongUnbrokenJobName'.repeat(8);
  f.job.venue = 'VenueWithoutAnySpaces'.repeat(8);
  await openFile(page, 'long.loadsheet.json', JSON.stringify(f));
  await page.emulateMedia({ media: 'print' });
  const overflowing = await page.evaluate(
    () => [...document.querySelectorAll<HTMLElement>('.ls-header td')].filter((td) => td.scrollWidth > td.clientWidth + 1).length,
  );
  expect(overflowing, 'header cells whose text runs outside them').toBe(0);
  expect(pdfPages(await printToPdf(page, 'long-names.pdf'))).toBe(1);
  await expectNothingClipped(page);
});

test('approved: no watermark; stated capacity, body up and top rigging not included are printed', async ({ page }) => {
  await start(page);
  const f = structuredClone(ballroom);
  f.job.status = 'approved';
  const hang = f.hangs[0] as unknown as Record<string, unknown>;
  hang.hoist_orientation = 'body_up';
  hang.top_rigging_included = false;
  hang.point_capacity = { kg: 1000, source: '', conditions: 'Vertical only', print: true };
  await openFile(page, 'approved.loadsheet.json', JSON.stringify(f));
  await page.keyboard.press('Escape'); // no library differences expected, but close any dialog
  await page.emulateMedia({ media: 'print' });
  const s = sheet(page);
  await expect(s.locator('.ls-watermark')).toHaveCount(0);
  await expect(s).toContainText('Stated 1,000 kg – used 46.7% OK PROVISIONAL.  Source: NOT STATED  Conditions: Vertical only');
  await expect(s.locator('.ls-point .ls-red')).toHaveText(POINT_NO_SOURCE);
  await expect(s).toContainText('Body up – hoist checked against the hook load; its own weight, chain and cables hang on the top rigging.');
  await expect(
    s.locator('.ls-statements .ls-red', { hasText: 'Top rigging:' }),
  ).toHaveText('Top rigging: NOT INCLUDED – components above the hoist are not listed and not checked.');
  await expect(s.locator('.ls-governing')).toContainText('L-Acoustics M-BAR');
  expect(pdfPages(await page.pdf({ preferCSSPageSize: true, printBackground: true }))).toBe(1);
  await expectNothingClipped(page);
});

// Below the smallest readable scale (72%) the sheet runs onto more pages. It must not leave a
// blank page (the scaled content is not as tall as its unscaled layout), the footer must stay on
// a page, and every page of a draft must carry the DRAFT mark. The checks read the PDF itself
// (e2e/pdf.ts) rather than repeat the app's arithmetic. 90 rows is where the unscaled layout
// needs one page more than the scaled sheet, which is what used to leave a blank page; 120 rows
// is where keeping rows and blocks whole pushes content onto one page more than the height
// alone suggests.
for (const rowCount of [60, 90, 120]) {
  test(`a ${rowCount}-row hang runs onto more pages without a blank page; every page has DRAFT and the footer is last`, async ({ page }) => {
    await start(page);
    const big = structuredClone(ballroom);
    const zones = big.hangs[0]!.zones;
    const fill = (zone: string, count: number) => {
      const rows = zones[zone]!;
      while (rows.length < count) rows.push({ ...structuredClone(rows[rows.length - 1]!) });
    };
    const scale = rowCount / 60;
    fill('top_rigging', Math.round(6 * scale));
    fill('hoist', Math.round(12 * scale));
    fill('hook', Math.round(6 * scale));
    fill('path1', Math.round(24 * scale));
    fill('path2', Math.round(12 * scale));
    expect(Object.values(zones).reduce((n, rows) => n + rows.length, 0)).toBe(rowCount);
    await openFile(page, 'big.loadsheet.json', JSON.stringify(big));
    await expect(page.getByText('too many rows to print')).toBeVisible();

    await page.emulateMedia({ media: 'print' });
    const m = await page.evaluate(() => {
      const mm = 96 / 25.4;
      const sheetEl = document.querySelector('.ls-page')!.getBoundingClientRect();
      const f = document.querySelector('.ls-footer')!.getBoundingClientRect();
      const content = document.querySelector('.ls-content')!.getBoundingClientRect();
      return {
        sheetMm: sheetEl.height / mm,
        contentMm: content.height / mm, // the scaled content, as drawn
        footerBottomMm: (f.bottom - sheetEl.top) / mm,
        watermark: getComputedStyle(document.querySelector('.ls-watermark')!).position,
      };
    });
    // The page is as tall as the scaled content, and the footer (the last thing) is inside it.
    expect(Math.abs(m.sheetMm - m.contentMm)).toBeLessThan(1);
    expect(m.footerBottomMm).toBeLessThanOrEqual(m.sheetMm + 0.5);
    // The mark is fixed, which is what makes the browser repeat it on every page.
    expect(m.watermark).toBe('fixed');

    const pdf = await printToPdf(page, `${rowCount}-rows.pdf`);
    const pages = pdfPageCount(pdf);
    expect(pages).toBe(pdfPages(pdf));
    expect(pages).toBeGreaterThanOrEqual(2);
    expect(pagesWithWatermark(pdf), 'DRAFT on every page').toEqual(Array<boolean>(pages).fill(true));
    // No page is blank (the watermark alone is one text operation at most).
    for (const [i, n] of textOperationsPerPage(pdf).entries()) expect(n, `page ${i + 1} has content`).toBeGreaterThan(10);
  });
}

test('missing data marks the totals, point loads and summary lights PROVISIONAL, on screen and in print', async ({ page }) => {
  await start(page);
  // The Ballroom has a note-only row (Hoist Chain Bag), so its data check fails.
  await loadBallroom(page);
  const summary = page.locator('#summary');
  await expect(summary.locator('dd .provisional-tag, .total-static .provisional-tag')).toHaveCount(4); // total, static, contingency, design
  await expect(summary.locator('.governing .light')).toHaveClass(/light-provisional/);
  await expect(summary.locator('.governing')).toContainText('46.7%OK – provisional');
  await expect(summary.locator('.governing')).toContainText('PROVISIONAL – data is missing, so the percentages may be too low.');
  await expect(summary.locator('.capacity .light-provisional')).toHaveCount(5);

  await page.emulateMedia({ media: 'print' });
  const s = sheet(page);
  await expect(s.locator('.ls-provisional-note')).toHaveText(
    'PROVISIONAL – data is missing, so the totals and loads on this sheet are understated.',
  );
  await expect(s.locator('.ls-total')).toContainText('PROVISIONAL');
  await expect(s.locator('.ls-figures .ls-provisional')).toHaveCount(3);
  await expect(s.locator('.ls-governing .ls-light')).toHaveClass(/ls-light-provisional/);
  await expect(s.locator('.ls-capacity h2')).toContainText('– PROVISIONAL, data missing');
  await expect(s.locator('.ls-capacity .ls-light-provisional')).toHaveCount(6); // five zones and the governing row
  // The item rows keep their own lights.
  await expect(s.locator('.ls-items .ls-light-ok').first()).toBeVisible();
  expect(pdfPages(await printToPdf(page, 'provisional.pdf'))).toBe(1);
  await expectNothingClipped(page);
});

test('with the data check clear nothing is marked PROVISIONAL', async ({ page }) => {
  await start(page);
  const f = structuredClone(ballroom);
  // Remove the two rows that fail the data check: the sling with no recorded weight (TBC)
  // and the note-only Hoist Chain Bag row.
  f.hangs[0]!.zones.top_rigging!.splice(0, 1);
  f.hangs[0]!.zones.hoist!.splice(2, 1);
  await openFile(page, 'clear.loadsheet.json', JSON.stringify(f));
  await page.keyboard.press('Escape'); // close any library differences dialog
  const summary = page.locator('#summary');
  await expect(summary).toContainText('OK – all line data resolved');
  await expect(summary.locator('.provisional-tag')).toHaveCount(0);
  await expect(summary.locator('.governing .light')).toHaveClass(/light-ok/);

  await page.emulateMedia({ media: 'print' });
  const s = sheet(page);
  await expect(s.locator('.ls-provisional-note')).toHaveCount(0);
  await expect(s.locator('.ls-provisional')).toHaveCount(0);
  await expect(s.locator('.ls-governing')).not.toContainText('PROVISIONAL');
  await expect(s.locator('.ls-governing .ls-light')).toHaveClass(/ls-light-ok/);
});

test('an exceeded point capacity is printed even when "Print stated capacity" is No', async ({ page }) => {
  await start(page);
  const f = structuredClone(ballroom);
  const hang = f.hangs[0] as unknown as Record<string, unknown>;
  hang.point_capacity = { kg: 400, source: 'Venue tech spec', conditions: '', print: false };
  await openFile(page, 'over.loadsheet.json', JSON.stringify(f));
  await page.keyboard.press('Escape');
  await page.emulateMedia({ media: 'print' });
  const s = sheet(page);
  await expect(s).toContainText('Stated 400 kg – used 116.7% OVER.');
  await expect(s).toContainText('(printed because the design load exceeds it)');
  await expect(s.locator('.ls-point .ls-red')).toHaveText('⚠ DESIGN LOAD EXCEEDS STATED POINT CAPACITY');
  await expect(s).not.toContainText('submitted for approval');
});

test('a stated capacity that is not printed is not called "submitted for approval"', async ({ page }) => {
  await start(page);
  const f = structuredClone(ballroom);
  const hang = f.hangs[0] as unknown as Record<string, unknown>;
  hang.point_capacity = { kg: 1234, source: 'Venue tech spec', conditions: '', print: false };
  await openFile(page, 'unprinted.loadsheet.json', JSON.stringify(f));
  await page.keyboard.press('Escape');
  await page.emulateMedia({ media: 'print' });
  const s = sheet(page);
  await expect(s).toContainText('A capacity has been stated but is not printed on this sheet.');
  await expect(s).not.toContainText('submitted for approval');
  await expect(s).not.toContainText('1,234');
});
