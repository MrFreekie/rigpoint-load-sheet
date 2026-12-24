import { readFileSync } from 'node:fs';
import { expect, type Download, type Page } from '@playwright/test';
import { buildBallroomShow } from '../src/testing/ballroom';

const readJson = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as unknown;
const scenarioA = (readJson('../fixtures/scenarios.json') as { scenarios: (Parameters<typeof buildBallroomShow>[0] & { id: string })[] }).scenarios.find(
  (s) => s.id === 'A',
)!;

/** The Ballroom show file: test data built from scenario A, not a file in the repository. */
export const ballroom = buildBallroomShow(
  scenarioA,
  readJson('../fixtures/spec-library.workbook.json') as Parameters<typeof buildBallroomShow>[1],
) as unknown as Record<string, unknown> & {
  job: Record<string, unknown>;
  hangs: { zones: Record<string, { item: string | null; snapshot: Record<string, unknown> | null }[]> }[];
};
export const BALLROOM_FILE = 'The Ballroom - Main Hang Left.loadsheet.json';

/** The bundled library's version, so tests do not need editing when the library changes. */
export const librarySpecVersion = (
  JSON.parse(readFileSync(new URL('../data/spec-library.json', import.meta.url), 'utf8')) as { spec_version: string }
).spec_version;

/**
 * Open the app with a clean slate. Confirmations and leave-page prompts are accepted.
 * By default the File System Access API is hidden, so Chromium uses layer 1 (file input and
 * download) like every other browser; pass fsAccess to keep it.
 */
export async function start(page: Page, opts: { fsAccess?: boolean } = {}) {
  page.on('dialog', (d) => void d.accept());
  if (!opts.fsAccess) {
    await page.addInitScript(() => {
      // Operations on the global object are own properties of window, not of Window.prototype.
      for (const o of [window, Window.prototype] as unknown as Record<string, unknown>[]) {
        delete o.showOpenFilePicker;
        delete o.showSaveFilePicker;
      }
    });
  }
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Open', exact: true })).toBeVisible();
}

export async function openFile(page: Page, name: string, content: string) {
  await page.getByTestId('open-file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
}

/** Open the Ballroom show, as a user opening the file would. */
export async function loadBallroom(page: Page) {
  await openFile(page, BALLROOM_FILE, JSON.stringify(ballroom));
  await expect(page.getByText(`Opened ${BALLROOM_FILE}.`)).toBeVisible();
  // The show was saved with the workbook's library, so the app lists later library changes.
  // Keep it as saved, so the tests check the workbook's figures.
  await page.getByRole('button', { name: 'Keep as saved' }).click();
  await expect(page.getByRole('button', { name: 'Keep as saved' })).toHaveCount(0);
}

export async function save(page: Page): Promise<{ download: Download; text: string; json: Record<string, unknown> & { job: Record<string, unknown> } }> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save', exact: true }).click()]);
  const path = await download.path();
  const text = readFileSync(path, 'utf8');
  return { download, text, json: JSON.parse(text) };
}

export async function pickItem(page: Page, rowLabel: string, search: string, option: RegExp) {
  const input = page.getByRole('combobox', { name: `Item, ${rowLabel}` });
  await input.click();
  await input.fill(search);
  await page.getByRole('option', { name: option }).click();
}

export const governing = (page: Page) => page.locator('.governing');

/**
 * The file name the browser will save under. WebKit's Linux build replaces spaces with
 * underscores in download names; the name the app asks for has spaces.
 */
export function savedName(download: Download): string {
  return download.suggestedFilename().replace(/_/g, ' ');
}
