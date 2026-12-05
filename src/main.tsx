import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { auth, getSession, onSignedOut, rpc } from "./supabase";
import { AppCtx, Me, Icon, Logo, Bar, Empty, go } from "./ui";
import { Landing, Auth, ParentSetup } from "./entry";
import { PetForm, Profile } from "./pets";
import { Discover, Matches, Chat, CompanionChat } from "./match";
import { Home, Create, CreateStory, Notifications } from "./social";
import { Settings, Moderation } from "./settings";

const route = () => location.hash.replace(/^#\/?/, "").split("/");
const TABS = [["home", "Home", "home"], ["discover", "Discover", "search"], ["create", "Create", "plus"], ["matches", "Matches", "heart"], ["profile", "Profile", "user"]];

function Root() {
  const [path, setPath] = useState(route); const [me, setMe] = useState<Me | null>(null); const [error, setError] = useState("");
  const [petId, setPetId] = useState(() => { try { return localStorage.getItem("koottu.pet") || ""; } catch { return ""; } });
  const [toastText, setToast] = useState(""); const [sheet, setSheet] = useState<React.ReactNode>(null); const [boot, setBoot] = useState(true); const [, bump] = useState(0);
  const timer = useRef<number>(0); const dialog = useRef<HTMLDivElement>(null);
  const toast = useCallback((m: string) => { clearTimeout(timer.current); setToast(m); timer.current = window.setTimeout(() => setToast(""), 3500); }, []);
  const reload = useCallback(async () => {
    if (!getSession()) { setMe(null); bump((n) => n + 1); return; }
    try { setMe(await rpc<Me>("me")); setError(""); } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => {
    const on = () => { setPath(route()); setSheet(null); window.scrollTo(0, 0); };
    addEventListener("hashchange", on); const off = onSignedOut(() => { setMe(null); setSheet(null); bump((n) => n + 1); });
    (async () => { try { if ((await auth.fromUrl()) === "recovery") go("newpassword"); } catch (e: any) { toast(e.message); } await reload(); setPath(route()); setBoot(false); })();
    return () => { removeEventListener("hashchange", on); off(); };
  }, []);
  useEffect(() => { if (sheet) dialog.current?.focus(); }, [!!sheet]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && setSheet(null); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  useEffect(() => { if (me && path[0] !== "notifications") reload(); }, [path.join("/")]);

  const [r, arg] = path;
  const wrap = (n: React.ReactNode) => <>{n}<div role="status" aria-live="polite">{toastText && <div className="toast">{toastText}</div>}</div></>;
  if (boot) return <div className="splash"><Logo /></div>;
  if (!getSession()) {
    if (r === "signup" || r === "login" || r === "forgot") return wrap(<Auth key={r} mode={r} onDone={async () => { if (r === "signup" || r === "login") { if (!sessionStorage.getItem("koottu.next")) go("home"); } await reload(); const n = sessionStorage.getItem("koottu.next"); if (n) { sessionStorage.removeItem("koottu.next"); go(n); } }} />);
    // remember a shared pet link and return to it after log in
    if (r === "pet" && arg) { sessionStorage.setItem("koottu.next", "pet/" + arg); return wrap(<Auth key="login" mode="login" onDone={async () => { await reload(); sessionStorage.removeItem("koottu.next"); }} />); }
    return wrap(<Landing />);
  }
  if (error && !me) return <div className="auth"><Empty title="Could not connect" text={error}><button className="btn" onClick={reload}>Try again</button><button className="btn soft" onClick={async () => { await auth.signOut(); setError(""); bump((n) => n + 1); }}>Log out</button></Empty></div>;
  if (!me) return <div className="splash"><Logo /></div>;
  if (r === "newpassword") return wrap(<Auth mode="newpassword" onDone={reload} />);
  if (!me.parent) return wrap(<ParentSetup onDone={reload} />);
  if (me.parent.suspended) return wrap(<div className="auth"><Empty title="Account restricted" text="A moderator has restricted this account."><button className="btn" onClick={async () => { await auth.signOut(); go(""); }}>Log out</button></Empty></div>);
  const selectPet = (id: string) => { setPetId(id); try { localStorage.setItem("koottu.pet", id); } catch { /* ignore */ } };
  const addPet = async (id: string) => { selectPet(id); await reload(); go("profile"); };
  if (!me.pets.length) return wrap(<div className="auth"><Logo /><div className="prog"><i style={{ width: "100%" }} /></div><span className="small muted">Step 2 of 2</span><h2>Meet your pet</h2><PetForm district={me.parent.district} onSaved={async (id) => { selectPet(id); await reload(); go("home"); }} /></div>);

  const pet = me.pets.find((p) => p.id === petId) ?? me.pets[0];
  const page = () => {
    switch (r) {
      case "discover": return <Discover />;
      case "create": return <Create />;
      case "story": return <CreateStory />;
      case "matches": return <Matches />;
      case "chat": return <Chat key={arg} id={arg} />;
      case "companion": return <CompanionChat key={arg} id={arg} />;
      case "profile": return <Profile />;
      case "pet": return <Profile username={arg} />;
      case "addpet": return <><Bar title="Add a pet" back="profile" /><PetForm district={me.parent!.district} onSaved={addPet} /></>;
      case "editpet": { const p = me.pets.find((x) => x.id === arg); return p ? <><Bar title={"Edit " + p.name} back="profile" /><PetForm key={p.id} pet={p} district={p.district} onSaved={addPet} /></> : <Profile />; }
      case "notifications": return <Notifications />;
      case "settings": return <Settings />;
      case "moderation": return me.staff ? <Moderation /> : <Home />;
      default: return <Home />;
    }
  };
  const tab = r === "companion" ? "home" : r === "story" ? "home" : r === "chat" ? "matches" : r === "pet" ? "discover" : ["addpet", "editpet", "settings", "moderation"].includes(r) ? "profile" : TABS.some((t) => t[0] === r) ? r : "home";
  return wrap(<AppCtx.Provider value={{ me, pet, setPet: selectPet, reload, toast, sheet: setSheet }}>
    <div className="app" {...(sheet ? { inert: true } : {})}><main className="col-app">{page()}</main>
      <nav className="tabs" aria-label="Main"><Logo />{TABS.map(([id, label, icon]) => <a key={id} href={"#/" + id} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined}><Icon n={icon} /><span>{label}</span></a>)}</nav></div>
    {sheet && <div className="scrim" onClick={(e) => e.target === e.currentTarget && setSheet(null)}><div className="sheet" role="dialog" aria-modal="true" tabIndex={-1} ref={dialog}>{sheet}<button className="btn ghost block" onClick={() => setSheet(null)}>Close</button></div></div>}
  </AppCtx.Provider>);
}
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); (window as any).installPrompt = e; });
createRoot(document.getElementById("root")!).render(<Root />);
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
