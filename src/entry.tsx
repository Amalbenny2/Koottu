// Screens before the app: landing, accounts, first-time setup.
import React, { useState } from "react";
import { auth, cfg, configured, rpc } from "./supabase";
import { Logo, Icon, Mark, Field, CityInput, go } from "./ui";

export function Landing() {
  const [install, setInstall] = useState(false);
  const to = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  const ask = (window as any).installPrompt;
  return (<>
    <header className="nav"><div className="wrap"><Logo />
      <nav className="nav-l">{[["how", "How it works"], ["safety", "Safety"], ["install", "Install"]].map(([i, t]) => <button key={i} onClick={() => to(i)}>{t}</button>)}</nav>
      <div className="row"><a className="btn soft sm" href="#/login">Log in</a><a className="btn sm" href="#/signup">Get started</a></div></div></header>
    <main>
      <section className="wrap hero"><div><h1>Find a safe walk buddy for your pet.</h1><p className="lead">Koottu (കൂട്ട്) matches pets near you by energy, size, temperament and walk time — then helps you plan a first walk in a public place. Starting in Kochi, area by area.</p>
        <div className="chips"><a className="btn" href="#/signup">Create your pet's profile</a><button className="btn soft" onClick={() => to("how")}>How it works</button></div></div>
        <figure className="hero-art"><img src="hero.jpg" alt="A golden retriever and a tabby cat sitting together" /><figcaption className="small muted">Illustrative image</figcaption></figure></section>
      <section className="sec tint" id="how"><div className="wrap"><div className="intro"><h2>How Koottu works</h2></div><div className="g3">
        {[["Introduce your pet", "Photo, temperament, walk time and vaccinations — the facts that decide if two pets get along."], ["See honest compatibility", "Buddies near your area, ranked by fit, with every reason shown. No invented match percentage."], ["Walk when it is mutual", "Chat opens after a match. Plan a walk or playdate in a public place, and check in when you arrive."]].map(([h, t], i) => <div className="card step" key={h}><b>{i + 1}</b><h3>{h}</h3><p className="muted">{t}</p></div>)}</div></div></section>
      <section className="sec dark" id="safety"><div className="wrap"><div className="intro"><h2>Built for trust</h2><p>You make every decision for your pet.</p></div><div className="g3">
        {[["lock", "Area only, never exact", "Approve followers. Only your city or area is shown — never your address or live location."], ["shield", "Block and report", "On every profile and post. Reports go to a moderator."], ["heart", "Welfare first", "No pet sales and no breeding listings."]].map(([i, h, t]) => <div key={h}><Icon n={i} /><h3>{h}</h3><p>{t}</p></div>)}</div></div></section>
      <section className="sec" id="install"><div className="wrap"><div className="intro"><h2>Keep Koottu on your home screen</h2><p>No app store needed.</p></div>
        <button className="btn" onClick={async () => { if (ask) ask.prompt(); else setInstall(true); }}>Install Koottu</button>
        {install && <div className="card pad"><p><b>Android or desktop Chrome:</b> open the browser menu and choose Install app or Add to Home screen.</p><p><b>iPhone:</b> in Safari, tap Share, then Add to Home Screen.</p></div>}</div></section>
    </main>
    <footer className="wrap row"><Logo /><span className="grow" /><a className="btn ghost sm" href="#/login">Log in</a></footer>
  </>);
}

export function Auth({ mode, onDone }: { mode: "signup" | "login" | "forgot" | "newpassword"; onDone: () => void }) {
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [adult, setAdult] = useState(false);
  const [err, setErr] = useState(""); const [info, setInfo] = useState(""); const [busy, setBusy] = useState(false);
  const title = { signup: "Create your account", login: "Welcome back", forgot: "Reset your password", newpassword: "Choose a new password" }[mode];
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setInfo("");
    if (mode !== "newpassword" && !/^\S+@\S+\.\S+$/.test(email)) return setErr("Enter a valid email address.");
    if (mode !== "forgot" && mode !== "login" && pw.length < 8) return setErr("Use at least 8 characters for the password.");
    if (mode === "signup" && !adult) return setErr("Koottu accounts are for adults.");
    setBusy(true);
    try {
      if (mode === "signup") { if ((await auth.signUp(email, pw)) === "confirm") setInfo("Check your email and open the confirmation link, then log in."); else onDone(); }
      if (mode === "login") { await auth.signIn(email, pw); onDone(); }
      if (mode === "forgot") { await auth.recover(email); setInfo(cfg.local ? "This local test server sends no email. On Supabase a reset link is emailed." : "If that email has an account, a reset link is on its way."); }
      if (mode === "newpassword") { await auth.setPassword(pw); go("home"); onDone(); }
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }
  return (<div className="auth">
    <a className="ib" href="#/" aria-label="Back"><Icon n="back" /></a><Logo /><h2>{title}</h2>
    {!configured && <p className="err">Koottu is not connected to a database yet. Add your Supabase address and key to config.js.</p>}
    {mode === "signup" && <p className="muted">For pet parents aged 18 or older.</p>}
    <form className="col" onSubmit={submit} noValidate>
      {mode !== "newpassword" && <Field label="Email"><input className="in" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
      {mode !== "forgot" && <Field label={mode === "login" ? "Password" : "Password (8 or more characters)"}><input className="in" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={pw} onChange={(e) => setPw(e.target.value)} /></Field>}
      {mode === "signup" && <label className="row"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /> I am 18 or older</label>}
      {err && <p className="err" role="alert">{err}</p>}{info && <p role="status">{info}</p>}
      <button className="btn block" disabled={busy || !configured}>{busy ? "Please wait…" : { signup: "Create account", login: "Log in", forgot: "Send reset link", newpassword: "Save password" }[mode]}</button>
    </form>
    {cfg.google && (mode === "login" || mode === "signup") && <button className="btn ghost block" onClick={auth.google}>Continue with Google</button>}
    {mode === "login" && <><a href="#/forgot"><b>Forgot your password?</b></a><p className="muted">New here? <a href="#/signup"><b>Create an account</b></a></p></>}
    {mode === "signup" && <p className="muted">Already have an account? <a href="#/login"><b>Log in</b></a></p>}
  </div>);
}

export function ParentSetup({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState(""); const [district, setDistrict] = useState("Kochi"); const [adult, setAdult] = useState(false); const [err, setErr] = useState("");
  return (<div className="auth"><Logo /><div className="prog"><i style={{ width: "50%" }} /></div><span className="small muted">Step 1 of 2</span><h2>About you</h2>
    <form className="col" onSubmit={async (e) => {
      e.preventDefault(); if (!name.trim()) return setErr("Enter your name."); if (!adult) return setErr("Koottu accounts are for adults aged 18 or older.");
      try { await rpc("save_parent", { p_name: name, p_district: district, p_adult: adult }); onDone(); } catch (x: any) { setErr(x.message); }
    }}>
      <Field label="Your name"><input className="in" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="City / area"><CityInput value={district} onChange={(e: any) => setDistrict(e.target.value)} /></Field>
      <p className="small muted">Others see your city or area, never your address.</p>
      <label className="row"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /> I confirm I am 18 or older</label>
      {err && <p className="err" role="alert">{err}</p>}<button className="btn block">Continue</button>
    </form>
    <button className="btn soft" onClick={async () => { await auth.signOut(); go(""); onDone(); }}>Log out</button></div>);
}
