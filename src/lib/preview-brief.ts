// Short-lived, same-tab handoff. Never put client enquiries in a URL or analytics.
const key = "tripos:preview-brief";
export function rememberBrief(text: string) {
  try {
    sessionStorage.setItem(key, JSON.stringify({text: text.trim().slice(0,300), until: Date.now()+30*60000}));
  } catch { /* Private browsing may disable storage. */ }
}
export function takeBrief(): string {
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    const value = JSON.parse(raw || "null");
    return value?.until > Date.now() && typeof value.text === "string" ? value.text.slice(0,300) : "";
  } catch { return ""; }
}
