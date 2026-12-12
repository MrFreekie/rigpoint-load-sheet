// Wording of the confirmation before reloading to update. Kept apart from UpdatePrompt so it can be tested.

/**
 * What to say before reloading with unsaved changes. Autosave is only promised while it is
 * actually keeping them (not when it failed). The app writes the autosave just before it reloads,
 * so the last moments of typing are kept too.
 */
export function reloadWarning(autosaveActive: boolean): string {
  return autosaveActive
    ? 'Reload to update? Your unsaved changes are kept by autosave in this browser and should be offered back after the reload. Saving the show to a file is still the only safe record.'
    : 'Reload to update? Autosave is not keeping the changes to this show (it is not available in this browser), so your unsaved changes will be lost. Cancel and save the show first to keep them.';
}

/**
 * Set just before the app reloads itself after the user has already confirmed in its own
 * question, so the browser does not ask a second time.
 */
export const unloadGuard = { skip: false };

/** Shown in a window that did not press Reload, once another window has started the new version. */
export const UPDATED_ELSEWHERE =
  'A newer version was started in another window. This window keeps working on the version it opened with. Save your work, then reload this window to use the new version.';
