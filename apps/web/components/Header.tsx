"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { rememberCity } from "@/lib/city";
import { detectByGeo } from "@/lib/detect";
import { LoginDialog } from "./LoginDialog";

type CityOpt = { slug: string; name: string; region: string };

export function Header({ citySlug, cityName, howText }: { citySlug: string; cityName: string; howText: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState<CityOpt[]>([]);
  const [active, setActive] = useState(0);
  const [login, setLogin] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    api("/me").then(() => setAuthed(true)).catch(() => setAuthed(false));
  }, []);

  useEffect(() => {
    clearTimeout(timer.current);
    if (!q.trim()) return setOpts([]);
    timer.current = setTimeout(() => {
      api<CityOpt[]>(`/cities?q=${encodeURIComponent(q.trim())}`).then((r) => { setOpts(r); setActive(0); }).catch(() => setOpts([]));
    }, 150);
  }, [q]);

  function pick(slug: string) {
    rememberCity(slug, "manual");
    setQ("");
    setOpts([]);
    router.push(`/${slug}`);
    router.refresh();
  }

  async function auto() {
    // Согласие уже давали — определяем сразу, иначе открываем экран согласия
    let given = false;
    try { given = localStorage.getItem("mg_geo") === "1"; } catch { /* нет доступа */ }
    if (!given) return window.dispatchEvent(new Event("mg:ask-geo"));
    setBusy(true);
    const r = await detectByGeo();
    setBusy(false);
    if ("slug" in r) { router.push(`/${r.slug}`); router.refresh(); }
  }

  return (
    <header className="mast">
      <div className="wrap mrow">
        <a className="logo" href="/">
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 2c-6 0-10.5 4.5-10.5 10.2C4.5 19.8 15 28 15 28s10.5-8.2 10.5-15.8C25.5 6.5 21 2 15 2z" fill="#fff" /><rect x="10" y="9" width="4" height="8" fill="#c8102e" /><rect x="15" y="6" width="5" height="11" fill="#c8102e" /></svg>
          Мой город
        </a>
        <div className="srch">
          <label className="sr-only" htmlFor="city-q">Поиск города</label>
          <input
            id="city-q" placeholder="Найти город…" autoComplete="off" value={q} role="combobox"
            aria-expanded={opts.length > 0} aria-controls="city-list"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, opts.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === "Enter" && opts[active]) pick(opts[active].slug);
              if (e.key === "Escape") setOpts([]);
            }}
          />
          {q && (
            <ul className="sugg" id="city-list" role="listbox">
              {opts.length === 0 && <li className="small mut" style={{ padding: 12 }}>Город не найден</li>}
              {opts.map((c, i) => (
                <li key={c.slug} role="option" aria-selected={i === active}>
                  <button onClick={() => pick(c.slug)}>{c.name} <span className="mut small">{c.region}</span></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button className="ghost" onClick={auto} disabled={busy}>{busy ? "Определяем…" : "Определить автоматически"}</button>
        {authed ? (
          <a className="login" href="/profile" style={{ padding: "10px 14px", borderRadius: 10, textDecoration: "none" }}>Кабинет</a>
        ) : (
          <button className="login" onClick={() => setLogin(true)}>Войти</button>
        )}
      </div>
      <div className="wrap where">
        <div style={{ opacity: 0.85, fontSize: 15 }}>Вы в городе</div>
        <h1>{cityName}</h1>
        <p>{howText}</p>
      </div>
      <nav className="wrap row" aria-label="Разделы" style={{ gap: 4, paddingBottom: 0 }}>
        {[["#hot", "Горячее"], ["#news", "Новости"], ["#events", "Афиша"], ["#phones", "Телефоны"]].map(([h, t]) => (
          <a key={h} href={h} style={{ color: "#fff", padding: "10px 14px", textDecoration: "none", fontWeight: 500 }}>{t}</a>
        ))}
      </nav>
      {login && <LoginDialog citySlug={citySlug} onClose={() => setLogin(false)} onDone={() => { setLogin(false); setAuthed(true); }} />}
    </header>
  );
}
