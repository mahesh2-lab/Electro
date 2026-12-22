export const SMALL_SCREEN_QUERY = "(max-width: 959px), (max-height: 479px)";
export const SMALL_SCREEN_ACK_KEY = "cirkit:small-screen-ack:v1";

export function shouldShowSmallScreenWarning() {
  if (!window.matchMedia(SMALL_SCREEN_QUERY).matches) return false;
  try {
    return window.sessionStorage.getItem(SMALL_SCREEN_ACK_KEY) !== "1";
  } catch {
    return true;
  }
}

export function subscribeToScreenSize(onChange: () => void) {
  const media = window.matchMedia(SMALL_SCREEN_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function rememberSmallScreenAcknowledgement() {
  try {
    window.sessionStorage.setItem(SMALL_SCREEN_ACK_KEY, "1");
  } catch {
    // The component still dismisses the warning when storage is unavailable.
  }
}
