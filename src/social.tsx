// Feed, comments, create post and notifications.
import React, { useEffect, useRef, useState } from "react";
import { rpc, uploadPhoto, removeMedia } from "./supabase";
import { Pet, useApp, useData, useAction, Bar, Load, Empty, Field, Chips, Photo, Avatar, Icon, go, ago } from "./ui";
import { SafetySheet } from "./pets";
import { EmojiInput, REACTIONS } from "./emoji";

export function Home() {
  const { pet, me } = useApp(); const [older, setOlder] = useState<any[]>([]); const [end, setEnd] = useState(false); const [act, busy] = useAction();
  const q = useData(() => rpc("feed", { p_pet: pet.id }), [pet.id]);
  useEffect(() => { setOlder([]); setEnd(false); }, [pet.id]);
  const reload = () => { setOlder([]); setEnd(false); q.reload(); };
  return (<><header className="top"><span className="brand">Koottu</span><a className="ib" href="#/notifications" aria-label="Notifications"><Icon n="bell" />{me.unread > 0 && <span className="dot" />}</a><a className="ib" href="#/matches" aria-label="Messages"><Icon n="chat" /></a></header>
    <Load q={q}>{(first: any[]) => { const posts = [...first, ...older.filter((o) => !first.some((f) => f.id === o.id))]; return !posts.length ? <Empty title="Your feed is quiet" text="Follow pets or share your first photo."><div className="chips"><a className="btn" href="#/discover">Discover pets</a><a className="btn soft" href="#/create">Share a photo</a></div></Empty> : (<>
      {posts.map((p) => <PostCard key={p.id} post={p} onGone={reload} onChange={(n) => setOlder((o) => o.map((x) => (x.id === n.id ? n : x)))} />)}
      {first.length === 10 && !end && <button className="btn soft block" disabled={busy} onClick={() => act(async () => { const more = await rpc("feed", { p_pet: pet.id, p_before: posts[posts.length - 1].created_at }); setOlder([...older, ...more]); if (more.length < 10) setEnd(true); })}>Load older posts</button>}
    </>); }}</Load></>);
}
function PostCard({ post, onGone, onChange }: { post: any; onGone: () => void; onChange: (p: any) => void }) {
  const { pet, sheet, toast } = useApp(); const [p, setP] = useState(post); const [act, busy] = useAction();
  const [heart, setHeart] = useState(0); const lastTap = useRef(0);
  useEffect(() => setP(post), [post]);
  const update = (n: any) => { setP(n); onChange(n); };
  const commented = () => setP((x: any) => ({ ...x, comments: x.comments + 1 }));
  // double-tap likes (never unlikes); the heart button still does both
  const tap = () => {
    const now = Date.now(); if (now - lastTap.current > 350) { lastTap.current = now; return; }
    lastTap.current = 0; setHeart(now);
    if (!p.liked && !busy) act(async () => { await rpc("toggle_like", { p_pet: pet.id, p_post: p.id }); update({ ...p, liked: true, likes: p.likes + 1 }); });
  };
  const share = async () => { try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}#/pet/${p.pet.username}`); toast("Profile link copied"); } catch { go("pet/" + p.pet.username); } };
  return (<article className="card post"><div className="row"><a className="row grow" href={"#/pet/" + p.pet.username}><Avatar pet={p.pet} /><b>{p.pet.username}</b></a>
    <button className="ib" aria-label="Post options" onClick={() => sheet(p.pet.mine ? <><h3>Your post</h3><button className="btn danger block" onClick={() => act(async () => { await rpc("delete_post", { p_post: p.id }); await removeMedia([p.image]).catch(() => {}); sheet(null); onGone(); })}>Delete post</button></> : <SafetySheet pet={p.pet} postId={p.id} after={onGone} />)}><Icon n="more" /></button></div>
    <div className="tap" onClick={tap}><Photo path={p.image} alt={p.caption || `Photo of ${p.pet.name}`} className="media-img" />{heart > 0 && <span key={heart} className="pop" aria-hidden="true">❤️</span>}</div>
    <div className="acts"><button className={"ib" + (p.liked ? " liked" : "")} aria-label="Like" aria-pressed={p.liked} onClick={() => act(async () => { await rpc("toggle_like", { p_pet: pet.id, p_post: p.id }); update({ ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) }); })}><Icon n="heart" /></button>
      <button className="ib" aria-label="Comment" onClick={() => sheet(<Comments post={p.id} onAdd={commented} />)}><Icon n="chat" /></button><button className="ib" aria-label="Share" onClick={share}><Icon n="send" /></button><span className="grow" /><span className="small muted">{ago(p.created_at)}</span></div>
    <div className="cap"><b>{p.likes} like{p.likes === 1 ? "" : "s"}</b>{p.caption && <div><b>{p.pet.username}</b> {p.caption}</div>}{p.comments > 0 && <button className="muted" onClick={() => sheet(<Comments post={p.id} onAdd={commented} />)}>View {p.comments} comment{p.comments > 1 ? "s" : ""}</button>}</div></article>);
}
function Comments({ post, onAdd }: { post: string; onAdd: () => void }) {
  const { pet } = useApp(); const q = useData(() => rpc("get_comments", { p_post: post }), [post]); const [text, setText] = useState(""); const [act, busy] = useAction();
  return (<><h3>Comments</h3><Load q={q}>{(list: any[]) => list.length ? <>{list.map((c) => <div className="row" key={c.id}><Avatar pet={c.pet} /><div className="grow wrapw"><b>{c.pet.name}</b><div>{c.body}</div></div></div>)}</> : <p className="muted">Be the first to comment.</p>}</Load>
    <div className="quick">{REACTIONS.map((r) => <button type="button" key={r} aria-label={"Add " + r} onClick={() => setText((t) => (t + r).slice(0, 300))}>{r}</button>)}</div>
    <form className="row top-align" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; act(async () => { await rpc("add_comment", { p_pet: pet.id, p_post: post, p_body: text }); setText(""); onAdd(); await q.reload(); }); }}>
      <EmojiInput up label="Add a comment" placeholder="Add a comment" max={300} value={text} set={setText} /><button className="btn" disabled={busy}>Post</button></form></>);
}

export function Create() {
  const { me, pet, setPet, toast } = useApp(); const [file, setFile] = useState<File | null>(null); const [preview, setPreview] = useState(""); const [caption, setCaption] = useState(""); const [aud, setAud] = useState("Followers"); const [act, busy] = useAction();
  return (<><Bar title="New post" back="home" /><div className="col">
    {preview ? <img className="full" src={preview} alt="Your selected photo" /> : <Empty title="Add a photo" text="Location data is removed before upload." />}
    <label className="btn soft block">{file ? "Change photo" : "Choose photo"}<input className="vh" type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setPreview(URL.createObjectURL(f)); } }} /></label>
    <div className="f">Caption<EmojiInput label="Caption" rows={3} max={300} value={caption} set={setCaption} /></div>
    <div><b>Who can see it</b><Chips label="Who can see it" options={["Followers", "Everyone"]} value={aud} onChange={setAud} /></div>
    {me.pets.length > 1 && <div><b>Share from</b><div className="chips">{me.pets.map((p) => <button key={p.id} className={"chip" + (p.id === pet.id ? " on" : "")} onClick={() => setPet(p.id)}>{p.name}</button>)}</div></div>}
    <button className="btn block" disabled={!file || busy} onClick={() => act(async () => {
      const path = await uploadPhoto(file!);
      try { await rpc("create_post", { p_pet: pet.id, p_image: path, p_caption: caption, p_audience: aud.toLowerCase() }); } catch (e) { await removeMedia([path]).catch(() => {}); throw e; }
      toast("Shared"); go("home"); })}>{busy ? "Uploading…" : `Share as ${pet.name}`}</button></div></>);
}

const TEXT: Record<string, string> = { interest: "'s parent is interested", match: " is a new match", message: "'s parent sent a message", follow: " started following you", follow_request: " asked to follow", comment: " commented on your post", playdate: "'s parent proposed a playdate" };
export function Notifications() {
  const { pet, reload } = useApp(); const [act] = useAction();
  const q = useData(async () => { const items = await rpc("get_notifications"); const follows = await rpc("follow_requests", { p_pet: pet.id }); reload(); return { items, follows }; }, [pet.id]);
  const to = (n: any) => n.kind === "interest" ? "#/matches" : n.match_id ? "#/chat/" + n.match_id : "#/pet/" + n.pet.username;
  return (<><Bar title="Notifications" back="home" /><div className="col"><Load q={q}>{(d) => (<>
    {d.follows.map((p: Pet) => <div className="card pad" key={p.id}><div className="row"><Avatar pet={p} /><span className="grow"><b>{p.name}</b> wants to follow {pet.name}</span></div><div className="row">{[["Decline", false], ["Approve", true]].map(([label, yes]) => <button key={String(label)} className={"btn grow" + (yes ? "" : " soft")} onClick={() => act(async () => { await rpc("answer_follow", { p_pet: pet.id, p_follower: p.id, p_accept: yes }); await q.reload(); })}>{label}</button>)}</div></div>)}
    {d.items.length ? <div className="card list">{d.items.map((n: any) => <a key={n.id} className={"li" + (n.unread ? " unread" : "")} href={to(n)}><Avatar pet={n.pet} /><span className="grow">{n.pet.name}{TEXT[n.kind]}</span><span className="small muted">{ago(n.created_at)}</span></a>)}</div> : <Empty title="You're all caught up" />}
  </>)}</Load></div></>);
}
