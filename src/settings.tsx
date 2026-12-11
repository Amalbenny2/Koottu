// Settings, privacy, account and moderation.
import React, { useState } from "react";
import { rpc, auth, getSession, removeMedia, uploadPhoto } from "./supabase";
import { CityInput, useApp, useData, useAction, Bar, Load, Empty, Field, Select, Icon, go } from "./ui";

export function Settings() {
  const { me, reload, toast, sheet } = useApp(); const [act, busy] = useAction();
  const [name, setName] = useState(me.parent!.name); const [district, setDistrict] = useState(me.parent!.district); const [pw, setPw] = useState("");
  const blocks = useData(() => rpc("my_blocks"), []);
  return (<><Bar title="Settings" back="profile" /><div className="col">
    <form className="card pad" onSubmit={(e) => { e.preventDefault(); act(async () => { await rpc("save_parent", { p_name: name, p_district: district, p_bio: me.parent!.bio }); await reload(); toast("Saved"); }); }}>
      <h3>Your details</h3><div className="small muted">{getSession()?.email}</div>
      <Field label="Name"><input className="in" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="City / area"><CityInput value={district} onChange={(e: any) => setDistrict(e.target.value)} /></Field><button className="btn soft" disabled={busy || !name.trim()}>Save details</button></form>
    <div className="card list">{me.pets.map((p) => <a className="li" key={p.id} href={"#/editpet/" + p.id}><span className="grow">{p.name}<div className="small muted">{p.private ? "Private" : "Public"} profile</div></span><Icon n="right" /></a>)}<a className="li" href="#/addpet"><span className="grow">Add a pet</span><Icon n="plus" /></a></div>
    <div className="card pad"><h3>Blocked</h3><Load q={blocks}>{(list: any[]) => list.length ? <>{list.map((b) => <div className="row" key={b.parent_id}><span className="grow">{b.pets || "A pet parent"}</span><button className="btn soft sm" onClick={() => act(async () => { await rpc("unblock", { p_parent: b.parent_id }); await blocks.reload(); })}>Unblock</button></div>)}</> : <p className="muted">Nobody is blocked.</p>}</Load></div>
    <form className="card pad" onSubmit={(e) => { e.preventDefault(); if (pw.length < 8) return toast("Use at least 8 characters."); act(async () => { await auth.setPassword(pw); setPw(""); toast("Password changed"); }); }}>
      <h3>Change password</h3><Field label="New password"><input className="in" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field><button className="btn soft" disabled={busy}>Change password</button></form>
    <div className="card pad"><h3>Meet safely</h3><p className="muted">Choose a public place, keep pets leashed at first and check vaccinations.</p></div>
    {me.staff && <a className="btn soft block" href="#/moderation">Moderation queue</a>}
    <button className="btn ghost block" onClick={async () => { await auth.signOut(); go(""); }}>Log out</button>
    <button className="btn danger block" onClick={() => sheet(<DeleteSheet />)}>Delete my account</button></div></>);
}
function DeleteSheet() {
  const [text, setText] = useState(""); const [act, busy] = useAction(); const { sheet, toast } = useApp();
  return (<><h3>Delete your account?</h3><p>Your pets, photos, posts and chats are removed now. This cannot be undone.</p><Field label="Type DELETE to confirm"><input className="in" value={text} onChange={(e) => setText(e.target.value)} /></Field>
    <button className="btn danger block" disabled={busy || text !== "DELETE"} onClick={() => act(async () => { await removeMedia(await rpc("my_media")); await rpc("delete_my_account", { p_confirm: text }); sheet(null); auth.forget(); go(""); toast("Account deleted"); location.reload(); })}>Delete account</button></>);
}

export function Moderation() {
  const { toast } = useApp(); const q = useData(() => rpc("mod_queue"), []); const [notes, setNotes] = useState<Record<string, string>>({}); const [act, busy] = useAction();
  const run = (r: any, action: string) => act(async () => { await rpc("mod_act", { p_report: r.id, p_action: action, p_note: notes[r.id] ?? "" }); toast("Done"); await q.reload(); });
  return (<><Bar title="Moderation" back="settings" /><div className="col"><Load q={q}>{(list: any[]) => !list.length ? <Empty title="Queue is clear" /> : <>{list.map((r) => <div className="card pad" key={r.id}><b>{r.pet} (@{r.username})</b><span className={r.reason === "Animal welfare concern" ? "err" : "muted"}>{r.reason}</span>{r.bio && <p>Bio: {r.bio}</p>}{r.caption && <p>Post caption: {r.caption}</p>}
    <Field label="Reason for your decision"><input className="in" value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} /></Field>
    <div className="chips"><button className="btn soft sm" disabled={busy} onClick={() => run(r, "dismiss")}>Dismiss</button>{r.has_post && <button className="btn soft sm" disabled={busy} onClick={() => run(r, "hide_post")}>Hide post</button>}<button className="btn soft sm" disabled={busy} onClick={() => run(r, "hide_pet")}>Hide pet</button><button className="btn danger sm" disabled={busy} onClick={() => run(r, "suspend")}>Suspend account</button></div></div>)}</>}</Load><VerifyAdmin /><CompanionAdmin /></div></>);
}

function CompanionAdmin() {
  const { toast } = useApp(); const [act, busy] = useAction();
  const q = useData(() => rpc("companions_list"), []);
  const [f, setF] = useState({ name: "", username: "", species: "Dog", breed: "", birth_date: "2022-01-01", sex: "Female", size: "Medium", energy: "Medium", district: "Kochi", bio: "" });
  const [file, setFile] = useState<File | null>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (<div className="card pad"><h3>AI companions</h3>
    <p className="small muted">Labelled AI characters, run by Koottu. They post daily, welcome new members and chat - they never match or meet.</p>
    {q.data && q.data.length ? <div className="chips">{q.data.map((c: any) => <span className="chip" key={c.id}>{c.name} · AI</span>)}</div> : <p className="muted small">No companions yet.</p>}
    <Field label="Companion name"><input className="in" value={f.name} maxLength={40} onChange={set("name")} /></Field>
    <Field label="Companion username"><input className="in" value={f.username} maxLength={24} autoCapitalize="none" onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} /></Field>
    <div className="two"><Field label="Species"><Select options={["Dog", "Cat", "Bird", "Rabbit", "Other"]} value={f.species} onChange={set("species")} /></Field>
      <Field label="City / area"><CityInput value={f.district} onChange={set("district")} /></Field></div>
    <Field label="Companion bio"><input className="in" value={f.bio} maxLength={160} onChange={set("bio")} /></Field>
    <label className="btn soft block">{file ? "Change photo" : "Choose photo"}<input className="vh" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
    <button className="btn block" disabled={busy || !file || !f.name.trim() || !f.username} onClick={() => act(async () => { const photo = await uploadPhoto(file!); try { await rpc("create_companion", { p_data: { ...f, photo } }); } catch (e) { await removeMedia([photo]).catch(() => {}); throw e; } toast("Companion created"); await q.reload(); })}>Create companion</button>
    <button className="btn soft block" disabled={busy} onClick={() => act(async () => { const n = await rpc("companion_daily_post"); toast(n ? `Posted for ${n} companion${n > 1 ? "s" : ""}` : "Already posted today"); })}>Post today's companion activity</button>
  </div>);
}

function VerifyAdmin() {
  const { toast } = useApp(); const [act, busy] = useAction(); const [username, setUsername] = useState("");
  return (<div className="card pad"><h3>Verified parent badge</h3>
    <p className="small muted">Staff only. Verify a parent only after a real-world check (for example at a meetup or partner vet). Users cannot verify themselves.</p>
    <Field label="Pet username to verify"><input className="in" value={username} maxLength={24} autoCapitalize="none" onChange={(e) => setUsername(e.target.value.toLowerCase())} /></Field>
    <button className="btn soft block" disabled={busy || !username.trim()} onClick={() => act(async () => { await rpc("mod_verify_username", { p_username: username }); toast("Parent verified"); setUsername(""); })}>Verify parent</button>
  </div>);
}
