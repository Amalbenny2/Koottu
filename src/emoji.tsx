// Emoji picker for anything you can type, using the phone's own emoji characters.
import React, { useRef, useState } from "react";

const SETS: [string, string, string][] = [
  ["Pets", "🐾", "🐾 🐶 🐕 🦮 🐩 🐱 🐈 🐈‍⬛ 🐰 🐇 🐹 🐦 🦜 🐠 🐢 🦴 🎾 🧸 🥩 🐟 🥕 🌳 🏖️ 🛁"],
  ["Faces", "😊", "😀 😁 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😜 🤩 🥳 😎 🤗 🤔 😴 😮 😢 😭 😅 🙈"],
  ["Hearts", "❤️", "❤️ 🧡 💛 💚 💙 💜 🤎 🖤 🤍 💕 💞 💓 💗 💖 💘 💝 ✨ ⭐ 🔥 💯 🎉 🎂 🌸 🌈"],
  ["Hands", "👍", "👍 👎 👏 🙌 🙏 🤝 👋 ✌️ 🤞 👌 💪 🫶 👀 ✅ ❓ 📍 📅 ⏰ 📸 🎥 ☕ 🌧️ ☀️ 🌙"],
];
export const REACTIONS = ["❤️", "🙌", "🔥", "👏", "😍", "😂", "🐾"];
export const onlyEmoji = (s: string) => s.length <= 16 && /\p{Extended_Pictographic}/u.test(s) && /^[\p{Extended_Pictographic}\p{Emoji_Modifier}‍️\s]+$/u.test(s);

type Props = { value: string; set: (v: string) => void; max: number; label: string; rows?: number; placeholder?: string; up?: boolean };
export function EmojiInput({ value, set, max, label, rows, placeholder, up }: Props) {
  const [open, setOpen] = useState(false); const [tab, setTab] = useState(0); const ref = useRef<any>(null);
  const add = (e: string) => {
    const el = ref.current; const a = el?.selectionStart ?? value.length; const b = el?.selectionEnd ?? a;
    if (value.length - (b - a) + e.length > max) return;
    set(value.slice(0, a) + e + value.slice(b));
    requestAnimationFrame(() => el?.setSelectionRange(a + e.length, a + e.length));
  };
  const common = { ref, className: "in grow", value, maxLength: max, placeholder, "aria-label": label, onChange: (e: any) => set(e.target.value), onFocus: () => setOpen(false) };
  return (<div className={"emo grow" + (up ? " up" : "")}>
    <div className="emo-row">{rows ? <textarea rows={rows} {...common} /> : <input {...common} />}
      <button type="button" className="ib" aria-label="Add emoji" aria-expanded={open} onClick={() => setOpen(!open)}><span aria-hidden="true">😊</span></button></div>
    {open && <div className="emo-panel" role="group" aria-label="Emojis">
      <div className="emo-tabs">{SETS.map(([name, icon], i) => <button type="button" key={name} aria-label={name} aria-pressed={i === tab} onClick={() => setTab(i)}>{icon}</button>)}</div>
      <div className="emo-grid">{SETS[tab][2].split(" ").map((e) => <button type="button" key={e} onClick={() => add(e)}>{e}</button>)}</div>
    </div>}
  </div>);
}
