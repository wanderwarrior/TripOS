// Workspace theme preference: "system" (default) follows the device.
// The class on <html> is set before paint by THEME_INIT_SCRIPT (layout.tsx);
// globals.css only applies dark tokens on pages that render the app shell.

export type ThemePref = "system" | "light" | "dark";
export const THEME_KEY = "tripos-theme";

export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}")||"system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function applyThemePref(pref: ThemePref) {
  const dark =
    pref === "dark" ||
    (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function saveThemePref(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    /* private mode — still applies for this page */
  }
  applyThemePref(pref);
  window.dispatchEvent(new CustomEvent("tripos-theme", { detail: pref }));
}
