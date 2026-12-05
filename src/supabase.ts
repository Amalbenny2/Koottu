// Small client for the Supabase HTTP APIs Koottu uses (auth, RPC, storage).
// It can be swapped for @supabase/supabase-js without changing any screen.
declare global { interface Window { KOOTTU_CONFIG?: { url: string; anonKey: string; google?: boolean; local?: boolean } } }
export const cfg = window.KOOTTU_CONFIG ?? { url: "", anonKey: "" };
export const configured = !!cfg.url && !cfg.url.includes("YOUR-PROJECT");
type Session = { access_token: string; refresh_token: string; expires_at: number; email: string; id: string };
const KEY = "koottu.session";
let session: Session | null = load();
const listeners = new Set<() => void>();
function load(): Session | null { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } }
function save(s: Session | null) {
  session = s; try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* private mode */ }
  media.forEach((u) => u.then(URL.revokeObjectURL).catch(() => {})); media.clear();
}
export const getSession = () => session;
export const onSignedOut = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const signedOut = () => { save(null); listeners.forEach((f) => f()); };

async function http(path: string, init: RequestInit & { json?: unknown; auth?: boolean } = {}): Promise<Response> {
  const headers: Record<string, string> = { apikey: cfg.anonKey, ...(init.headers as Record<string, string>) };
  if (init.auth !== false && session) {
    if (session.expires_at - 60 < Date.now() / 1000) await refresh();
    if (session) headers.Authorization = `Bearer ${session.access_token}`;
  }
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try { res = await fetch(cfg.url + path, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body }); }
  catch { throw new Error("You seem to be offline. Check your connection and try again."); }
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    if (res.status === 401 && init.auth !== false && session) signedOut();
    if (e.code === "23514" || e.code === "22007" || e.code === "23502") throw new Error("Some details are not valid. Check the form and try again.");
    throw new Error(e.msg || e.error_description || e.message || "Something went wrong. Please try again.");
  }
  return res;
}
const keep = (d: any) => save({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() / 1000 + d.expires_in, email: d.user.email, id: d.user.id });
let refreshing: Promise<void> | null = null;
function refresh() {
  refreshing ??= (async () => {
    try { keep(await (await http("/auth/v1/token?grant_type=refresh_token", { method: "POST", auth: false, json: { refresh_token: session!.refresh_token } })).json()); }
    catch (e) { if (!String(e).includes("offline")) signedOut(); }
    finally { refreshing = null; }
  })();
  return refreshing;
}
const here = () => location.origin + location.pathname;
export const auth = {
  async signUp(email: string, password: string): Promise<"in" | "confirm"> {
    const d = await (await http(`/auth/v1/signup?redirect_to=${encodeURIComponent(here())}`, { method: "POST", auth: false, json: { email, password } })).json();
    if (d.access_token) { keep(d); return "in"; } return "confirm";
  },
  async signIn(email: string, password: string) { keep(await (await http("/auth/v1/token?grant_type=password", { method: "POST", auth: false, json: { email, password } })).json()); },
  async recover(email: string) { await http(`/auth/v1/recover?redirect_to=${encodeURIComponent(here())}`, { method: "POST", auth: false, json: { email } }); },
  async setPassword(password: string) { await http("/auth/v1/user", { method: "PUT", json: { password } }); },
  async signOut() { try { await http("/auth/v1/logout", { method: "POST" }); } catch { /* sign out locally anyway */ } save(null); },
  forget() { save(null); },
  google() { location.href = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(here())}`; },
  /** Email confirmation, recovery and Google sign-in come back with tokens in the URL fragment. */
  async fromUrl(): Promise<"recovery" | "in" | null> {
    if (!location.hash.includes("access_token=")) return null;
    const p = new URLSearchParams(location.hash.slice(1));
    const access_token = p.get("access_token")!;
    history.replaceState(null, "", here());
    const u = await (await http("/auth/v1/user", { auth: false, headers: { Authorization: `Bearer ${access_token}` } })).json();
    keep({ access_token, refresh_token: p.get("refresh_token"), expires_in: Number(p.get("expires_in") || 3600), user: u });
    return p.get("type") === "recovery" ? "recovery" : "in";
  },
};
export async function rpc<T = any>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const text = await (await http(`/rest/v1/rpc/${fn}`, { method: "POST", json: args })).text();
  return (text ? JSON.parse(text) : null) as T;
}

const media = new Map<string, Promise<string>>();
export function mediaUrl(path: string) {
  let u = media.get(path);
  if (!u) {
    u = http(`/storage/v1/object/authenticated/media/${path}`).then((r) => r.blob()).then((b) => URL.createObjectURL(b));
    u.catch(() => media.delete(path)); media.set(path, u);
  }
  return u;
}
/** Re-encodes on a canvas: resizes the photo and drops location and camera metadata before upload. */
export async function uploadPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a photo file.");
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("That photo could not be read. Try a JPEG or PNG."); });
  const k = Math.min(1, 1440 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/jpeg", 0.85));
  const path = `${session!.id}/${crypto.randomUUID()}.jpg`;
  await http(`/storage/v1/object/media/${path}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
  return path;
}
export async function removeMedia(paths: string[]) {
  if (paths.length) await http("/storage/v1/object/media", { method: "DELETE", json: { prefixes: paths } });
}
