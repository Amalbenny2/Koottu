// Pet form, profile and safety actions.
import React, { useState } from "react";
import { rpc, uploadPhoto, removeMedia, mediaUrl } from "./supabase";
import { Pet, CityInput, place, useApp, useData, useAction, Bar, Load, Empty, Field, Select, Chips, Photo, Icon, go, TrustBadges } from "./ui";
import { EmojiInput } from "./emoji";

const TRAITS = ["Friendly", "Playful", "Calm", "Curious", "Gentle", "Energetic", "Shy", "Vocal"];
export const PURPOSES = ["Friendship", "Playdate", "Companionship"];

export function PetForm({ pet, district, onSaved }: { pet?: Pet; district: string; onSaved: (id: string) => void }) {
  const [f, setF] = useState({ name: pet?.name ?? "", username: pet?.username ?? "", species: pet?.species ?? "Dog", breed: pet?.breed ?? "", birth_date: pet?.birth_date ?? "", sex: pet?.sex ?? "Female", size: pet?.size ?? "Medium", energy: pet?.energy ?? "Medium", district: pet?.district ?? district, bio: pet?.bio ?? "", private: pet?.private ?? false, temperament: pet?.temperament ?? "Unknown", walk_time: pet?.walk_time ?? "Anytime", vaccinated: pet?.vaccinated ?? false, walk_buddy: pet?.walk_buddy ?? true });
  const [goodWith, setGoodWith] = useState<string[]>(pet?.good_with ?? []);
  const [traits, setTraits] = useState<string[]>(pet?.traits ?? []); const [purposes, setPurposes] = useState<string[]>(pet?.purposes ?? ["Friendship"]);
  const [file, setFile] = useState<File | null>(null); const [preview, setPreview] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const flip = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!f.name.trim()) return setErr("Enter your pet's name.");
    if (!/^[a-z0-9_]{3,24}$/.test(f.username)) return setErr("Username: 3 to 24 characters, using a–z, 0–9 or _.");
    if (!f.birth_date) return setErr("Add a birth date. An estimate is fine.");
    if (!purposes.length) return setErr("Pick at least one thing you are looking for.");
    setBusy(true); let photo: string | null = null;
    try {
      if (file) photo = await uploadPhoto(file);
      const id = await rpc<string>("save_pet", { p_id: pet?.id ?? null, p_data: { ...f, traits, purposes, good_with: goodWith, photo } });
      if (photo && pet?.photo) await removeMedia([pet.photo]).catch(() => {});
      onSaved(id);
    } catch (x: any) { setErr(x.message); if (photo) removeMedia([photo]).catch(() => {}); } finally { setBusy(false); }
  }
  return (<form className="col" onSubmit={submit} noValidate>
    <div className="row">{preview ? <img className="av lg" src={preview} alt="Chosen photo" /> : <Photo className="av lg" path={pet?.photo ?? null} alt="Pet photo" />}
      <label className="btn soft">{pet?.photo || file ? "Change photo" : "Add photo"}<input type="file" accept="image/*" className="vh" onChange={(e) => { const x = e.target.files?.[0]; if (x) { setFile(x); setPreview(URL.createObjectURL(x)); } }} /></label></div>
    <Field label="Pet name"><input className="in" value={f.name} maxLength={40} onChange={set("name")} /></Field>
    <Field label="Username"><input className="in" value={f.username} maxLength={24} autoCapitalize="none" onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} /></Field>
    <div className="two"><Field label="Species"><Select options={["Dog", "Cat", "Bird", "Rabbit", "Other"]} value={f.species} onChange={set("species")} /></Field>
      <Field label="Breed or mix"><input className="in" value={f.breed} maxLength={60} placeholder="Mixed breed" onChange={set("breed")} /></Field>
      <Field label="Birth date"><input className="in" type="date" max={new Date().toISOString().slice(0, 10)} value={f.birth_date} onChange={set("birth_date")} /></Field>
      <Field label="Sex"><Select options={["Female", "Male"]} value={f.sex} onChange={set("sex")} /></Field>
      <Field label="Size"><Select options={["Small", "Medium", "Large"]} value={f.size} onChange={set("size")} /></Field>
      <Field label="Activity level"><Select options={["Low", "Medium", "High"]} value={f.energy} onChange={set("energy")} /></Field></div>
    <Field label="City / area"><CityInput value={f.district} onChange={set("district")} /></Field>
    <div><b>Personality</b><Chips label="Personality" options={TRAITS} value={traits} onChange={(v) => setTraits(flip(traits, v).slice(0, 6))} /></div>
    <div className="two"><Field label="Temperament"><Select options={["Unknown", "Calm", "Friendly", "Shy", "Reactive"]} value={f.temperament} onChange={set("temperament")} /></Field>
      <Field label="Usual walk time"><Select options={["Anytime", "Morning", "Evening"]} value={f.walk_time} onChange={set("walk_time")} /></Field></div>
    <div><b>Good with</b><Chips label="Good with" options={["Dogs", "Cats", "Children", "Small pets"]} value={goodWith} onChange={(v) => setGoodWith(flip(goodWith, v))} /></div>
    <label className="row"><input type="checkbox" checked={f.walk_buddy} onChange={(e) => setF({ ...f, walk_buddy: e.target.checked })} /> Looking for a walk / play buddy</label>
    <label className="row"><input type="checkbox" checked={f.vaccinated} onChange={(e) => setF({ ...f, vaccinated: e.target.checked })} /> Vaccinations are up to date</label>
    <div><b>Looking for</b><Chips label="Looking for" options={PURPOSES} value={purposes} onChange={(v) => setPurposes(flip(purposes, v))} /></div>
    <div className="f">Short biography<EmojiInput label="Short biography" rows={3} max={160} value={f.bio} set={(bio) => setF((x) => ({ ...x, bio }))} /></div>
    <label className="row"><input type="checkbox" checked={f.private} onChange={(e) => setF({ ...f, private: e.target.checked })} /> Private profile (approve followers before they see posts)</label>
    {err && <p className="err" role="alert">{err}</p>}<button className="btn block" disabled={busy}>{busy ? "Saving…" : pet ? "Save changes" : "Add pet"}</button>
  </form>);
}

export function SafetySheet({ pet, postId, matchId, after }: { pet: Pet; postId?: string; matchId?: string; after: () => void }) {
  const { sheet, toast } = useApp(); const [act, busy] = useAction(); const [view, setView] = useState<"main" | "report" | "block">("main");
  const done = (m: string) => { sheet(null); toast(m); after(); };
  if (view === "report") return (<><h3>Why are you reporting {pet.name}?</h3>{["Spam or selling pets", "Animal welfare concern", "Abusive messages", "Fake or stolen photos"].map((r) => <button key={r} className="btn soft block" disabled={busy} onClick={() => act(async () => { await rpc("report_pet", { p_pet: pet.id, p_reason: r, p_post: postId ?? null }); done("Report sent to a moderator"); })}>{r}</button>)}</>);
  if (view === "block") return (<><h3>Block {pet.name} and their parent?</h3><p>You will not see each other, and any match ends.</p><button className="btn danger block" disabled={busy} onClick={() => act(async () => { await rpc("block_parent_of", { p_target: pet.id }); done("Blocked"); })}>Block</button></>);
  return (<><h3>{pet.name}</h3><button className="btn soft block" onClick={() => setView("report")}>Report</button>
    {matchId && <button className="btn soft block" disabled={busy} onClick={() => act(async () => { await rpc("unmatch", { p_match: matchId }); done("Unmatched. The chat was deleted."); })}>Unmatch and delete chat</button>}
    <button className="btn danger block" onClick={() => setView("block")}>Block</button></>);
}

export function NoteSheet({ target, after }: { target: Pet; after: (match: string | null) => void }) {
  const { pet, sheet } = useApp(); const [note, setNote] = useState(""); const [act, busy] = useAction();
  return (<><h3>Send {target.name}'s parent a note</h3><div className="f">Your note<EmojiInput label="Your note" rows={3} max={200} value={note} set={setNote} /></div>
    <button className="btn block" disabled={busy} onClick={() => act(async () => { const r = await rpc("express_interest", { p_pet: pet.id, p_target: target.id, p_note: note }); sheet(null); after(r.match_id); })}>Send interest</button></>);
}
export function MatchSheet({ other, matchId }: { other: Pet; matchId: string }) {
  const { pet, sheet } = useApp();
  return (<div className="match"><div className="pairimg"><Photo path={pet.photo} alt={pet.name} /><Photo path={other.photo} alt={other.name} /></div><h2>It's a match</h2><p>{pet.name} and {other.name} can now be friends. Both parents said yes. Next step: plan a short first walk in a public place.</p>
    <button className="btn soft block" onClick={() => { sheet(null); go("chat/" + matchId); }}>Say hello</button></div>);
}

export function Profile({ username }: { username?: string }) {
  const app = useApp(); const { pet, me, setPet, sheet, toast } = app; const name = username ?? pet.username; const [act, busy] = useAction();
  const q = useData(() => rpc("get_pet", { p_viewer: pet.id, p_username: name }).then((d) => ({ d })), [pet.id, name]);
  const share = async () => {
    const url = `${location.origin}${location.pathname}#/pet/${name}`;
    try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch { sheet(<><h3>Profile link</h3><input className="in" readOnly value={url} onFocus={(e) => e.target.select()} /></>); }
  };
  const own = me.pets.some((p) => p.username === name);
  return (<><Bar title={name} back={own ? "home" : "discover"} right={own ? <a className="ib" href="#/settings" aria-label="Settings"><Icon n="menu" /></a> : q.data?.d ? <button className="ib" aria-label="Report or block" onClick={() => sheet(<SafetySheet pet={q.data!.d} matchId={q.data!.d.match_id} after={() => go("discover")} />)}><Icon n="more" /></button> : undefined} />
    <Load q={q}>{({ d }) => !d ? <Empty title="Profile not available" text="It may have been removed or blocked." /> : (<div className="col">
      {own && <div className="chips">{me.pets.map((p) => <button key={p.id} className={"chip" + (p.id === d.id ? " on" : "")} onClick={() => { setPet(p.id); go("profile"); }}>{p.name}</button>)}<a className="chip" href="#/addpet">+ Add pet</a></div>}
      <div className="row"><Photo className="av lg" path={d.photo} alt={d.name} /><div className="stats"><div><b>{d.posts.length}</b>Posts</div><div><b>{d.followers}</b>Followers</div><div><b>{d.following}</b>Following</div></div></div>
      {d.companion && <div className="card pad aibanner"><b>AI companion{d.mine ? "" : ""}</b><span>This is a friendly Koottu character run by software, not a real pet. It posts and chats, but it cannot match or meet.</span></div>}
      <div><h3>{d.name}{d.companion && <span className="tag">AI companion</span>} <TrustBadges pet={d} /></h3><div>{d.breed} · {d.age} years · {d.sex} · {d.size}</div>{d.bio && <p className="muted">{d.bio}</p>}<div className="small muted">{place(d.district)} · area only, exact location never shown{d.private && " · Private profile"}</div></div>
      <div className="chips">{d.traits.map((t: string) => <span className="chip" key={t}>{t}</span>)}<span className="chip mist">{d.energy} energy</span>{d.temperament && d.temperament !== "Unknown" && <span className="chip mist">{d.temperament}</span>}{d.walk_time && <span className="chip mist">Walks: {d.walk_time}</span>}{(d.good_with ?? []).map((t: string) => <span className="chip" key={t}>Good with {t.toLowerCase()}</span>)}{d.purposes.map((t: string) => <span className="chip mist" key={t}>{t}</span>)}</div>
      <div className="row">{own ? <a className="btn soft grow" href={"#/editpet/" + d.id}>Edit profile</a> : <>
        <button className={"btn grow" + (d.follow ? " soft" : "")} disabled={busy} onClick={() => act(async () => { await rpc("follow_pet", { p_pet: pet.id, p_target: d.id }); await q.reload(); })}>{d.follow === "pending" ? "Requested" : d.follow ? "Following" : "Follow"}</button>
        {d.companion ? <a className="btn soft grow" href={"#/companion/" + d.id}>Chat</a> : d.match_id ? <a className="btn soft grow" href={"#/chat/" + d.match_id}>Message</a> : <button className="btn soft grow" disabled={d.interest_sent} onClick={() => sheet(<NoteSheet target={d} after={(m) => { if (m) sheet(<MatchSheet other={d} matchId={m} />); else toast("Interest sent"); q.reload(); }} />)}>{d.interest_sent ? "Interest sent" : "Interested"}</button>}</>}
        <button className="ib" aria-label="Share profile" onClick={share}><Icon n="send" /></button></div>
      {d.posts.length ? <div className="pgrid">{d.posts.map((p: any) => <button key={p.id} aria-label="Open photo" onClick={() => sheet(<><Photo path={p.image} alt={d.name} className="full" />{own && <button className="btn danger block" onClick={() => act(async () => { await rpc("delete_post", { p_post: p.id }); await removeMedia([p.image]).catch(() => {}); sheet(null); q.reload(); })}>Delete post</button>}</>)}><Photo path={p.image} alt={`Photo of ${d.name}`} /></button>)}</div>
        : <Empty title="No moments yet" text={d.private && !own && d.follow !== "accepted" ? "Follow to see posts from this private profile." : undefined}>{own && <a className="btn" href="#/create">Share a photo</a>}</Empty>}
    </div>)}</Load></>);
}
