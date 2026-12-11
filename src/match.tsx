// Discover, matches, requests and chat.
import React, { useEffect, useRef, useState } from "react";
import { rpc } from "./supabase";
import { Pet, place, useApp, useData, useAction, Bar, Load, Empty, Field, Select, Chips, Photo, Avatar, Icon, go, ago, compatReasons, TrustBadges } from "./ui";
import { PURPOSES, SafetySheet, NoteSheet, MatchSheet } from "./pets";
import { EmojiInput, onlyEmoji } from "./emoji";

type Filters = Record<string, string>;
const readF = (): Filters => { try { return JSON.parse(localStorage.getItem("koottu.filters") || "{}"); } catch { return {}; } };
const FILTERS: [string, string, string[]][] = [["purpose", "Looking for", PURPOSES], ["species", "Species", ["Dog", "Cat", "Bird", "Rabbit", "Other"]], ["district", "City / area", []], ["size", "Size", ["Small", "Medium", "Large"]], ["sex", "Sex", ["Female", "Male"]], ["energy", "Activity level", ["Low", "Medium", "High"]], ["walk_time", "Walk time", ["Morning", "Evening"]]];

export function Discover() {
  const { pet, sheet, toast } = useApp(); const [filters, setFilters] = useState<Filters>(readF); const [text, setText] = useState(filters.q ?? "");
  const [last, setLast] = useState<Pet | null>(null); const [act, busy] = useAction();
  const q = useData(() => rpc<Pet[]>("discover", { p_pet: pet.id, p_filters: filters }), [pet.id, JSON.stringify(filters)]);
  const apply = (f: Filters) => { setFilters(f); try { localStorage.setItem("koottu.filters", JSON.stringify(f)); } catch { /* ignore */ } };
  const count = Object.keys(filters).filter((k) => k !== "q").length;
  const openFilters = () => sheet(<FilterSheet value={filters} onApply={(f) => { apply(f); sheet(null); }} />);
  const why = (p: Pet) => compatReasons(pet, p);
  const matched = (p: Pet, m: string | null) => { if (m) sheet(<MatchSheet other={p} matchId={m} />); else toast(`Interest sent to ${p.name}'s parent`); setLast(null); q.reload(); };
  return (<><Bar title="Walk buddies" right={<button className="ib" aria-label="Filters" onClick={openFilters}><Icon n="filter" />{count > 0 && <span className="dot" />}</button>} />
    <div className="col"><form className="row" onSubmit={(e) => { e.preventDefault(); const f = { ...filters }; if (text.trim()) f.q = text.trim(); else delete f.q; apply(f); }}>
      <input className="in grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search name or breed" aria-label="Search pets" /><button className="ib" aria-label="Search"><Icon n="search" /></button></form>
      <div className="small muted">Safe walk / play buddies for <b>{pet.name}</b> near {place(pet.district)} (area only){count ? ` · ${count} filter${count > 1 ? "s" : ""} on` : ""}</div>
      <Load q={q}>{(list: Pet[]) => { const p = list[0]; return !p ? (<Empty title="No pets to show" text="Try fewer filters, or check back as more parents join."><div className="chips">{(count > 0 || filters.q) && <button className="btn" onClick={() => { setText(""); apply({}); }}>Clear filters</button>}{last && <button className="btn soft" onClick={() => act(async () => { await rpc("undo_pass", { p_pet: pet.id, p_target: last.id }); setLast(null); await q.reload(); })}>Undo last pass</button>}</div></Empty>) : (<>
        <a className="petcard big buddy" href={"#/pet/" + p.username}><Photo path={p.photo} alt={`${p.name}, ${p.breed}`} /><div className="meta"><h3>{p.name}, {p.age} <TrustBadges pet={p} /></h3><div className="muted">{p.sex} · {p.breed} · {place(p.district)} · area only</div><div className="chips">{[p.temperament && p.temperament !== "Unknown" ? p.temperament : null, p.walk_time ? `Walks: ${p.walk_time}` : null, `${p.energy} energy`, p.size].filter(Boolean).map((x) => <span className="chip mist" key={String(x)}>{x}</span>)}{p.purposes.map((x) => <span className="chip" key={x}>{x}</span>)}</div></div></a>
        <div className="choices">
          <button disabled={busy} onClick={() => act(async () => { await rpc("pass_pet", { p_pet: pet.id, p_target: p.id }); setLast(p); await q.reload(); })}><i><Icon n="x" /></i>Pass</button>
          <button onClick={() => sheet(<NoteSheet target={p} after={(m) => matched(p, m)} />)}><i><Icon n="note" /></i>Add note</button>
          <button className="like" disabled={busy} onClick={() => act(async () => { const r = await rpc("express_interest", { p_pet: pet.id, p_target: p.id }); matched(p, r.match_id); })}><i><Icon n="heart" fill /></i>Interested</button></div>
        {last && <button className="btn ghost sm" onClick={() => act(async () => { await rpc("undo_pass", { p_pet: pet.id, p_target: last.id }); setLast(null); await q.reload(); })}><Icon n="undo" /> Undo pass on {last.name}</button>}
        {why(p).length > 0 && <div className="card pad compat"><h4>Why {p.name} fits {pet.name}</h4><div className="chips">{why(p).map((t) => <span className="chip mist" key={t}>✓ {t}</span>)}</div><span className="small muted">Every reason is a fact a parent entered — no invented match percentage. Meet in a public place first.</span></div>}
      </>); }}</Load></div></>);
}
function FilterSheet({ value, onApply }: { value: Filters; onApply: (f: Filters) => void }) {
  const [f, setF] = useState<Filters>(value);
  return (<><h3>Filters</h3>{FILTERS.map(([k, label, opts]) => <Field key={k} label={label}>{k === "district"
      ? <input className="in" value={f[k] ?? ""} maxLength={60} placeholder="Any city or area" onChange={(e) => { const n = { ...f }; if (e.target.value.trim()) n[k] = e.target.value.trim(); else delete n[k]; setF(n); }} />
      : <select className="in" value={f[k] ?? ""} onChange={(e) => { const n = { ...f }; if (e.target.value) n[k] = e.target.value; else delete n[k]; setF(n); }}><option value="">Any</option>{opts.map((o) => <option key={o}>{o}</option>)}</select>}</Field>)}
    <button className="btn block" onClick={() => onApply(f)}>Show pets</button><button className="btn ghost block" onClick={() => onApply({})}>Reset</button></>);
}

export function Matches() {
  const { pet, sheet, toast } = useApp(); const [tab, setTab] = useState("Matches"); const [act, busy] = useAction();
  const q = useData(async () => { const [matches, req] = await Promise.all([rpc("my_matches", { p_pet: pet.id }), rpc("requests", { p_pet: pet.id })]); return { matches, ...req }; }, [pet.id], 8000);
  return (<><Bar title="Matches" /><div className="col"><Load q={q}>{(d) => (<>
    <div className="seg">{["Matches", "Requests", "Sent"].map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}{t === "Requests" && d.incoming.length ? ` (${d.incoming.length})` : ""}</button>)}</div>
    {tab === "Matches" && (d.matches.length ? <div className="card list">{d.matches.map((m: any) => <a className={"li" + (m.unread ? " unread" : "")} key={m.match_id} href={"#/chat/" + m.match_id}><Avatar pet={m.pet} /><div className="grow"><b>{m.pet.name} & {pet.name}</b><div className="small muted clip">{m.last ?? "It's a match. Say hello."}</div></div><span className="small muted">{m.unread ? `${m.unread} new` : ago(m.at)}</span></a>)}</div>
      : <Empty title="No matches yet" text="When both parents show interest, you will see it here."><a className="btn" href="#/discover">Find a walk buddy</a></Empty>)}
    {tab === "Requests" && (d.incoming.length ? d.incoming.map((r: any) => <div className="card pad" key={r.pet.id}><a className="row" href={"#/pet/" + r.pet.username}><Avatar pet={r.pet} /><div className="grow"><b>{r.pet.name}'s parent is interested</b><div className="small muted">{r.pet.breed} · {place(r.pet.district)}</div></div></a>{r.note && <p className="note">“{r.note}”</p>}
      <div className="row"><button className="btn soft grow" disabled={busy} onClick={() => act(async () => { await rpc("respond_interest", { p_pet: pet.id, p_from: r.pet.id, p_accept: false }); toast("Declined privately"); await q.reload(); })}>Decline</button>
        <button className="btn grow" disabled={busy} onClick={() => act(async () => { const x = await rpc("respond_interest", { p_pet: pet.id, p_from: r.pet.id, p_accept: true }); sheet(<MatchSheet other={r.pet} matchId={x.match_id} />); await q.reload(); })}>Accept</button></div><span className="small muted">They are not told if you decline.</span></div>)
      : <Empty title="No requests waiting" />)}
    {tab === "Sent" && (d.sent.length ? <div className="card list">{d.sent.map((r: any) => <div className="li" key={r.pet.id}><Avatar pet={r.pet} /><div className="grow"><b>{r.pet.name}</b><div className="small muted">Waiting for a reply</div></div><button className="btn soft sm" onClick={() => act(async () => { await rpc("withdraw_interest", { p_pet: pet.id, p_target: r.pet.id }); await q.reload(); })}>Withdraw</button></div>)}</div> : <Empty title="Nothing sent" />)}
  </>)}</Load></div></>);
}

export function Chat({ id }: { id: string }) {
  const { sheet, pet: myPet } = useApp(); const [text, setText] = useState(""); const [act, busy] = useAction();
  // Polls while open. Supabase Realtime can replace this later.
  const q = useData(() => rpc("chat", { p_match: id }), [id], 3000);
  const end = useRef<HTMLDivElement>(null); const n = q.data?.messages.length;
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [n]);
  const send = (e: React.FormEvent) => { e.preventDefault(); const body = text.trim(); if (!body) return; act(async () => { await rpc("send_message", { p_match: id, p_body: body }); setText(""); await q.reload(); }); };
  const other: Pet | undefined = q.data?.other;
  if (q.error && (!q.data || !q.error.includes("offline"))) return (<><Bar title="Chat" back="matches" /><Empty title="Chat unavailable" text={q.error}><a className="btn" href="#/matches">Go to matches</a></Empty></>);
  return (<><Bar title={other ? <a href={"#/pet/" + other.username}>{other.name}'s parent</a> : "Chat"} back="matches" right={other && <button className="ib" aria-label="Chat safety options" onClick={() => sheet(<SafetySheet pet={other} matchId={id} after={() => go("matches")} />)}><Icon n="more" /></button>} />
    <Load q={q}>{(d) => (<>
      <button className="btn block plan-cta" onClick={() => sheet(<PlanSheet match={id} after={q.reload} />)}><Icon n="cal" /> Plan a walk or playdate</button>
      {d.playdates.map((p: any) => { const kind = p.kind === "walk" ? "Walk" : "Playdate"; return (<div className="ticket" key={p.id}>
        <div className="ticket-main"><span className="ticket-kicker">{kind} · {p.status === "confirmed" ? `${kind} confirmed` : `${kind} proposed`}</span>
          <b>{myPet.name} & {d.other?.name}</b>
          <span className="row"><Icon n="pin" /> {p.place} (public place)</span>
          <span>{new Date(p.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
          {p.note && <span className="small muted">{p.note}</span>}
          <span className="small muted">Safety: meet in public, leashes on first, area-only location. {p.checkin_at ? "✓ Checked in" : "Check in when you arrive."}</span></div>
        <div className="ticket-stub">
          {p.status === "proposed" && !p.mine && <button className="btn sm" onClick={() => act(async () => { await rpc("answer_playdate", { p_id: p.id, p_confirm: true }); await q.reload(); })}>Confirm</button>}
          {p.status === "proposed" && p.mine && <span className="small muted">Waiting for them to confirm</span>}
          {p.status === "confirmed" && !p.checkin_at && <button className="btn sm" onClick={() => act(async () => { await rpc("checkin_plan", { p_id: p.id }); await q.reload(); })}>Check in</button>}
          {p.checkin_at && <span className="small done">✓ Checked in</span>}
          <button className="btn soft sm" onClick={() => act(async () => { await rpc("answer_playdate", { p_id: p.id, p_confirm: false }); await q.reload(); })}>Cancel plan</button>
        </div></div>); })}
      <div className="chatlog" aria-live="polite">{!d.messages.length && <p className="muted center">You matched. Start with a hello.</p>}{d.messages.map((m: any) => <div key={m.id} className={"bub" + (m.mine ? " me" : "") + (onlyEmoji(m.body) ? " big" : "")}>{m.body}</div>)}<div ref={end} /></div>
      <div className="composer"><form onSubmit={send}><EmojiInput up label="Message" placeholder="Message" max={1000} value={text} set={setText} /><button className="ib" aria-label="Send" disabled={busy}><Icon n="send" /></button></form></div>
    </>)}</Load></>);
}
function PlanSheet({ match, after }: { match: string; after: () => void }) {
  const { sheet, toast, pet } = useApp(); const [kind, setKind] = useState("Walk"); const [where, setWhere] = useState(""); const [when, setWhen] = useState(""); const [note, setNote] = useState(""); const [vac, setVac] = useState(!!pet.vaccinated); const [err, setErr] = useState("");
  return (<><h3>Plan a walk or playdate</h3>
    <div><b>Plan type</b><Chips label="Plan type" options={["Walk", "Playdate"]} value={kind} onChange={setKind} /></div>
    <Field label="Public place"><input className="in" value={where} maxLength={120} onChange={(e) => setWhere(e.target.value)} placeholder="A park or pet-friendly café" /></Field>
    <div className="chips">{["Public park", "Pet-friendly café", "Beach promenade"].map((s) => <button type="button" className="chip" key={s} onClick={() => setWhere(s)}>{s}</button>)}</div>
    <Field label="Date and time"><input className="in" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
    <Field label="Note (optional)"><input className="in" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Short first walk, leashes on" /></Field>
    <label className="row"><input type="checkbox" checked={vac} onChange={(e) => setVac(e.target.checked)} /> My pet's vaccinations are up to date</label>{err && <p className="err" role="alert">{err}</p>}
    <button className="btn block" onClick={async () => { if (where.trim().length < 3) return setErr("Name a public place."); if (!when || new Date(when) <= new Date()) return setErr("Choose a date and time in the future."); if (!vac) return setErr("Confirm vaccinations before sending.");
      try { await rpc("propose_plan", { p_match: match, p_place: where, p_at: new Date(when).toISOString(), p_kind: kind.toLowerCase(), p_note: note }); sheet(null); toast("Plan sent"); after(); } catch (x: any) { setErr(x.message); } }}>Send plan</button>
    <p className="small muted">Meet in public. Check the place allows pets. Exact and live location are never shared — area only.</p></>);
}

export function CompanionChat({ id }: { id: string }) {
  const { pet } = useApp(); const [text, setText] = useState(""); const [act, busy] = useAction();
  const q = useData(() => rpc("companion_chat", { p_pet: pet.id, p_companion: id }), [pet.id, id]);
  const end = useRef<HTMLDivElement>(null); const n = q.data?.messages.length;
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [n]);
  const send = (e: React.FormEvent) => { e.preventDefault(); const body = text.trim(); if (!body) return; act(async () => { await rpc("send_to_companion", { p_pet: pet.id, p_companion: id, p_body: body }); setText(""); await q.reload(); }); };
  const c: Pet | undefined = q.data?.companion;
  return (<><Bar title={c ? c.name : "AI companion"} back="home" />
    <div className="card pad aibanner"><b>AI companion</b><span>{c ? c.name : "This companion"} is run by software, not a real pet or parent. Chats are friendly and general - it cannot match, meet or share contacts.</span></div>
    <Load q={q}>{(d) => (<>
      <div className="chatlog" aria-live="polite">{!d.messages.length && <p className="muted center">Say hello to {d.companion.name}.</p>}{d.messages.map((m: any) => <div key={m.id} className={"bub" + (m.mine ? " me" : "")}>{m.body}</div>)}<div ref={end} /></div>
      <div className="composer"><form onSubmit={send}><EmojiInput up label="Message" placeholder="Message" max={1000} value={text} set={setText} /><button className="ib" aria-label="Send" disabled={busy}><Icon n="send" /></button></form></div>
    </>)}</Load></>);
}
