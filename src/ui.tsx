import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { mediaUrl } from "./supabase";

export type Pet = { id: string; username: string; name: string; species: string; breed: string; age: number; birth_date: string; sex: string; size: string; energy: string; traits: string[]; purposes: string[]; bio: string; district: string; photo: string | null; private: boolean; mine: boolean; companion?: boolean;
  temperament?: string; good_with?: string[]; walk_time?: string; vaccinated?: boolean; walk_buddy?: boolean; parent_verified?: boolean };
/** Honest compatibility: every reason is a fact a parent entered. No fake percentages. */
export function compatReasons(me: Pet, p: Pet): string[] {
  const r: string[] = [];
  if (p.district && me.district && p.district.toLowerCase() === me.district.toLowerCase()) r.push("Same area: " + place(p.district));
  if (p.energy === me.energy) r.push(`Both ${p.energy.toLowerCase()} energy`);
  if (p.size === me.size) r.push(`Similar size (${p.size.toLowerCase()})`);
  if (p.walk_time && me.walk_time && (p.walk_time === me.walk_time || p.walk_time === "Anytime" || me.walk_time === "Anytime"))
    r.push(p.walk_time === "Anytime" || me.walk_time === "Anytime" ? "Flexible walk time" : `Both walk in the ${p.walk_time.toLowerCase()}`);
  if (p.temperament && me.temperament && p.temperament !== "Unknown" && me.temperament !== "Unknown" && !(p.temperament === "Reactive" && me.temperament === "Reactive"))
    r.push(`${p.temperament} temperament`);
  if (p.purposes?.some((x) => me.purposes?.includes(x))) r.push("Looking for the same thing");
  if (p.vaccinated) r.push("Vaccinations up to date");
  if (p.parent_verified) r.push("Verified parent");
  return r;
}
export function TrustBadges({ pet }: { pet: Pet }) {
  if (pet.companion) return null;
  const b: string[] = [];
  if (pet.parent_verified) b.push("✓ Verified parent");
  if (pet.vaccinated) b.push("✓ Vaccinated");
  if (!b.length) return null;
  return <span className="trust">{b.map((x) => <span className="tbadge" key={x}>{x}</span>)}</span>;
}
export type Me = { parent: { name: string; district: string; bio: string; suspended: boolean } | null; pets: Pet[]; staff: boolean; unread: number };
// Location is global and free-text: these are only typing suggestions, never a limit.
export const CITIES = ["Kochi", "Thiruvananthapuram", "Kollam", "Pathanamthitta", "Alappuzha", "Kottayam", "Idukki", "Thrissur", "Palakkad", "Malappuram", "Kozhikode", "Wayanad", "Kannur", "Kasaragod", "Bengaluru", "Chennai", "Hyderabad", "Mumbai", "Pune", "Delhi", "Kolkata", "Dubai", "Abu Dhabi", "Doha", "Singapore", "London", "New York", "Toronto", "Sydney"];
export const DISTRICTS = CITIES;
export function CityInput({ value, onChange }: { value: string; onChange: (e: any) => void }) {
  return (<><input className="in" list="koottu-cities" value={value} maxLength={60} placeholder="Your city or area" onChange={onChange} />
    <datalist id="koottu-cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist></>);
}
export const place = (d: string) => (d === "Ernakulam" ? "Kochi, Ernakulam" : d);

type App = { me: Me; pet: Pet; setPet: (id: string) => void; reload: () => Promise<void>; toast: (m: string) => void; sheet: (c: React.ReactNode | null) => void };
export const AppCtx = createContext<App>(null!);
export const useApp = () => useContext(AppCtx);
export const go = (to: string) => { location.hash = "/" + to; };

/** Loads data, and keeps showing it while refreshing. */
export function useData<T>(load: () => Promise<T>, deps: unknown[], every?: number) {
  const [data, setData] = useState<T>(); const [error, setError] = useState(""); const seq = useRef(0);
  const run = useCallback(async () => {
    const n = ++seq.current;
    try { const d = await load(); if (n === seq.current) { setData(d); setError(""); } }
    catch (e: any) { if (n === seq.current) setError(e.message); }
  }, deps);
  useEffect(() => {
    setData(undefined); setError(""); run();
    if (!every) return; const t = setInterval(() => { if (!document.hidden) run(); }, every); return () => clearInterval(t);
  }, [run]);
  return { data, error, reload: run };
}
/** Runs an action once at a time and reports failures in a toast. */
export function useAction() {
  const { toast } = useApp(); const [busy, setBusy] = useState(false); const lock = useRef(false);
  const act = async (f: () => Promise<unknown>) => {
    if (lock.current) return; lock.current = true; setBusy(true);
    try { await f(); } catch (e: any) { toast(e.message); } finally { lock.current = false; setBusy(false); }
  };
  return [act, busy] as const;
}

const P: Record<string, string> = {
  home: "M3 11 12 4l9 7v9h-6v-6H9v6H3z", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 4 4", plus: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm7 4v8m-4-4h8",
  heart: "M12 20S4 15 4 9.500a4.300 4.300 0 0 1 8-2.200 4.300 4.300 0 0 1 8 2.200C20 15 12 20 12 20z", user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20c1-4 4-6 8-6s7 2 8 6", bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zm4 4h4",
  chat: "M12 4c5 0 8 3 8 7.500S17 19 12 19c-1 0-2-.1-3-.4L4 20l1.500-4C4.500 14.500 4 13 4 11.500 4 7 7 4 12 4z", send: "M21 4 3 11l7 3 3 7zM10 14l11-10", x: "M6 6l12 12M18 6 6 18", back: "M15 5l-7 7 7 7",
  more: "M5 12h.01M12 12h.01M19 12h.01", note: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4", filter: "M4 6h16M7 12h10M10 18h4", check: "M5 12l5 5 9-10", undo: "M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6",
  cal: "M4 6h16v14H4zm0 5h16M8 3v5m8-5v5", pin: "M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", trail: "M4 19c4-1 3-5 7-6s4-5 9-6", menu: "M4 7h16M4 12h16M4 17h16", right: "M9 5l7 7-7 7", lock: "M6 11h12v9H6zm2 0V8a4 4 0 0 1 8 0v3", shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z",
};
export const Icon = ({ n, fill }: { n: string; fill?: boolean }) => <svg className={"i" + (fill ? " fill" : "")} viewBox="0 0 24 24" aria-hidden="true"><path d={P[n]} /></svg>;
export const Mark = ({ color = "currentColor", size }: { color?: string; size?: number }) => (
  <svg viewBox="0 0 64 64" aria-hidden="true" width={size} height={size}>
    <g fill={color}><ellipse cx="10" cy="28" rx="6" ry="7.5" transform="rotate(-24 10 28)" /><ellipse cx="22" cy="13" rx="6.5" ry="8.5" transform="rotate(-8 22 13)" /><ellipse cx="42" cy="13" rx="6.5" ry="8.5" transform="rotate(8 42 13)" /><ellipse cx="54" cy="28" rx="6" ry="7.5" transform="rotate(24 54 28)" /></g>
    <g fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"><path d="M32 35c-5-9-17-7-18 2-1 8 10 16 18 21" stroke={color} /><path d="M32 35c5-9 17-7 18 2 1 8-10 16-18 21" stroke="#E98C68" /></g>
  </svg>);
export const Logo = () => <span className="logo"><Mark /><span><b>Koottu</b><small lang="ml">കൂട്ട്</small></span></span>;

export function Photo({ path, alt, className }: { path: string | null; alt: string; className?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { let live = true; setSrc(""); if (path) mediaUrl(path).then((u) => live && setSrc(u)).catch(() => {}); return () => { live = false; }; }, [path]);
  return src ? <img className={className} src={src} alt={alt} /> : <span className={"ph " + (className ?? "")} role="img" aria-label={alt}><Mark color="#5F8340" /></span>;
}
export const Avatar = ({ pet }: { pet: Pet }) => <Photo path={pet.photo} alt={pet.name} className="av" />;
export const Bar = ({ title, back, right }: { title: React.ReactNode; back?: string; right?: React.ReactNode }) => (
  <header className="top">{back ? <a className="ib" href={"#/" + back} aria-label="Back"><Icon n="back" /></a> : <span className="ib" />}<h3>{title}</h3>{right ?? <span className="ib" />}</header>);
export const Empty = ({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) => (
  <div className="empty card"><Mark color="#5F8340" size={54} /><h3>{title}</h3>{text && <p className="muted">{text}</p>}{children}</div>);
export function Load({ q, children }: { q: { data: any; error: string; reload: () => void }; children: (d: any) => React.ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.error) return <Empty title="That did not load" text={q.error}><button className="btn" onClick={q.reload}>Try again</button></Empty>;
  return <div className="col" aria-busy="true" aria-label="Loading"><div className="skel" /><div className="skel" /></div>;
}
export function Chips({ options, value, onChange, label }: { options: string[]; value: string | string[]; onChange: (v: string) => void; label: string }) {
  const sel = Array.isArray(value) ? value : [value];
  return <div className="chips" role="group" aria-label={label}>{options.map((o) => <button type="button" key={o} className={"chip" + (sel.includes(o) ? " on" : "")} aria-pressed={sel.includes(o)} onClick={() => onChange(o)}>{o}</button>)}</div>;
}
export function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="f">{label}{children}</label>; }
export const Select = ({ options, ...p }: { options: string[] } & any) => <select className="in" {...p}>{options.map((o) => <option key={o}>{o}</option>)}</select>;
export const ago = (iso: string) => { const s = (Date.now() - new Date(iso).getTime()) / 1000; return s < 60 ? "now" : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; };
