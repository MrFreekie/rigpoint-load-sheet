// Autosave with more than one window open, and when a phone hides the page.

import { expect, test } from '@playwright/test';
import { start } from './helpers';

const restoreHeading = /Restore unsaved changes/;

test('a second window leaves the first window’s autosave alone, and it is offered once that window closes', async ({ context }) => {
  const a = await context.newPage();
  await start(a);
  await a.getByRole('button', { name: 'Load example' }).click();
  await a.getByLabel('Venue').fill('Edited in window A');
  await a.waitForTimeout(1500); // autosave runs about 1 s after the last change

  // A second window: A is still open, so its unsaved show is not "left behind".
  const b = await context.newPage();
  await start(b);
  await b.waitForTimeout(500);
  await expect(b.getByText(restoreHeading)).toHaveCount(0);

  // B edits and saves its own show; A's copy must survive.
  await b.getByRole('button', { name: 'Load example' }).click();
  await b.getByLabel('Venue').fill('Edited in window B');
  await b.waitForTimeout(1500);
  await b.getByRole('button', { name: 'New' }).click();
  await b.waitForTimeout(500);

  // A closes without saving (as if the browser crashed). The next start offers A's show.
  await a.close({ runBeforeUnload: false });
  await b.reload();
  await expect(b.getByRole('heading', { name: restoreHeading }).first()).toBeVisible();
  await b.getByRole('button', { name: 'Restore' }).click();
  await expect(b.getByLabel('Venue')).toHaveValue('Edited in window A');
});

test('hiding the page saves the autosave at once, without waiting for the usual pause', async ({ context }) => {
  const a = await context.newPage();
  await start(a);
  await a.getByRole('button', { name: 'Load example' }).click();
  await a.getByLabel('Venue').fill('Typed just before switching apps');
  // What a phone does when the user switches to another app.
  await a.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await a.waitForTimeout(200); // well under the 1 s autosave pause
  await a.close({ runBeforeUnload: false });

  const b = await context.newPage();
  await start(b);
  await expect(b.getByRole('heading', { name: restoreHeading })).toBeVisible();
  await b.getByRole('button', { name: 'Restore' }).click();
  await expect(b.getByLabel('Venue')).toHaveValue('Typed just before switching apps');
});
