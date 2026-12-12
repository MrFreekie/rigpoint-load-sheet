// Offline readiness and "Update available – reload". A new version waits
// until the user chooses to reload; it never replaces the app in the middle of an edit.
//
// Only the window where Reload was pressed reloads. Other open windows of the app (an installed
// app and a browser tab, say) keep their work on screen and are told a newer version is running.

import { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { reloadWarning, unloadGuard, UPDATED_ELSEWHERE } from './reload-warning';

const UPDATE_CHECK_MS = 60 * 60 * 1000;
/** If the reload has not happened by then, the browser's leave-page warning is switched back on. */
const RELOAD_GRACE_MS = 10_000;

function skipUnloadWarningBriefly() {
  unloadGuard.skip = true;
  setTimeout(() => (unloadGuard.skip = false), RELOAD_GRACE_MS);
}

interface Props {
  dirty: boolean;
  /** Autosave is working and not paused, so it is keeping the unsaved changes. */
  autosaveActive: boolean;
  /** Write the autosave now, so nothing typed in the last second is lost by the reload. */
  flushAutosave: () => Promise<void>;
}

export function UpdatePrompt({ dirty, autosaveActive, flushAutosave }: Props) {
  // Set in this window only when the user pressed Reload here.
  const reloadRequested = useRef(false);
  const [updatedElsewhere, setUpdatedElsewhere] = useState(false);
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Long-running sessions (a laptop left open on site) still hear about new versions.
      if (registration) setInterval(() => void registration.update().catch(() => undefined), UPDATE_CHECK_MS);
    },
    // The new version has taken over. Without this, every window that had seen the banner would
    // reload, including one with unsaved work whose user never pressed Reload.
    onNeedReload() {
      if (reloadRequested.current) window.location.reload();
      else setUpdatedElsewhere(true);
    },
  });

  // "Ready to work offline" is worth saying once, then it gets out of the way.
  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(() => setOfflineReady(false), 8000);
    return () => clearTimeout(t);
  }, [offlineReady, setOfflineReady]);

  const confirmReload = () => !dirty || window.confirm(reloadWarning(autosaveActive));

  const reload = async () => {
    if (!confirmReload()) return;
    await flushAutosave().catch(() => undefined);
    skipUnloadWarningBriefly();
    reloadRequested.current = true;
    await updateServiceWorker(true);
  };

  const reloadThisWindow = async () => {
    if (!confirmReload()) return;
    await flushAutosave().catch(() => undefined);
    skipUnloadWarningBriefly();
    window.location.reload();
  };

  if (updatedElsewhere) {
    return (
      <section className="banner banner-update" aria-labelledby="update-heading" role="status">
        <h2 id="update-heading">Newer version running in another window</h2>
        <p>{UPDATED_ELSEWHERE}</p>
        <div className="banner-actions">
          <button type="button" className="button primary" onClick={() => void reloadThisWindow()}>
            Reload this window
          </button>
        </div>
      </section>
    );
  }
  if (needRefresh) {
    return (
      <section className="banner banner-update" aria-labelledby="update-heading" role="status">
        <h2 id="update-heading">Update available – reload</h2>
        <p>A new version of the app is ready. It will be used after you reload.</p>
        <div className="banner-actions">
          <button type="button" className="button primary" onClick={() => void reload()}>
            Reload
          </button>
        </div>
      </section>
    );
  }
  if (offlineReady) {
    return (
      <p className="notice" role="status">
        Ready to work offline: the app and the Spec library are stored in this browser.
      </p>
    );
  }
  return null;
}
