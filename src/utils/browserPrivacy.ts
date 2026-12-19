const accountStorageKeys = ["cirkit:completed-lessons:v1"];
const preferenceStorageKeys = [
  "circuitbench.workbenchLayout.v1",
  "circuitbench:sfx-enabled:v1",
  "arduino-serial-auto-scroll",
];

/** Clear only Cirkit's known keys; never wipe other storage on the origin. */
export function clearCirkitBrowserData(includePreferences = false) {
  if (typeof window === "undefined") return;
  try {
    for (const key of accountStorageKeys) window.localStorage.removeItem(key);
    if (includePreferences) {
      for (const key of preferenceStorageKeys) window.localStorage.removeItem(key);
    }
  } catch { /* Storage may be unavailable in private browsing. */ }
  try {
    const storage = window.sessionStorage;
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i);
      if (key?.startsWith("cirkit:firmware:")) storage.removeItem(key);
    }
  } catch { /* Storage may be unavailable in private browsing. */ }
}

export function notifyCirkitSignOut(includePreferences = false) {
  try {
    const channel = new BroadcastChannel("cirkit:account-session");
    channel.postMessage({ signedOut: true, includePreferences });
    channel.close();
  } catch { /* BroadcastChannel is unavailable in some browsers. */ }
}

export function listenForCirkitSignOut(onSignOut: () => void) {
  try {
    const channel = new BroadcastChannel("cirkit:account-session");
    channel.onmessage = (event) => {
      if (event.data?.signedOut !== true) return;
      clearCirkitBrowserData(event.data.includePreferences === true);
      onSignOut();
    };
    return () => channel.close();
  } catch {
    return () => {};
  }
}
