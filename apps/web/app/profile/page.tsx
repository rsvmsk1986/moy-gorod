"use client";
import { useEffect, useState } from "react";
import { CONSENTS, type Me } from "@moy-gorod/shared";
import { api, post } from "@/lib/api";
import { deviceId, rememberCity } from "@/lib/city";

/** Личный кабинет (ТЗ 2.5): переключатель геолокации по умолчанию выключен */
export default function Profile() {
  const [me, setMe] = useState<Me | null>(null);
  const [state, setState] = useState<"load" | "anon" | "ok">("load");
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    api<Me>("/me").then((m) => { setMe(m); setState("ok"); }).catch(() => setState("anon"));
  }, []);

  async function toggleGeo() {
    if (!me) return;
    const granted = !me.geoConsent;
    await post("/consents", { type: "geo_active", granted, channel: "web", deviceId: deviceId() ?? undefined, version: CONSENTS.geo_active.version });
    try { localStorage.setItem("mg_geo", granted ? "1" : "0"); } catch { /* ignore */ }
    if (!granted) rememberCity(me.citySlug ?? "moskva", "manual");
    setMe({ ...me, geoConsent: granted });
  }

  async function exportData() {
    const data = await api("/me/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "moy-gorod-moi-dannye.json";
    a.click();
  }

  async function del() {
    await api("/me", { method: "DELETE" });
    location.href = "/";
  }

  async function logout() {
    await post("/auth/logout", {});
    location.href = "/";
  }

  if (state === "load") return <main className="wrap" style={{ paddingBlock: 40 }}>Загрузка…</main>;
  if (state === "anon" || !me) return <main className="wrap" style={{ paddingBlock: 40 }}><p>Войдите, чтобы открыть кабинет. <a href="/">На главную</a></p></main>;

  return (
    <main className="wrap" style={{ paddingBlock: 32, maxWidth: 640 }}>
      <p><a href="/">← К новостям</a></p>
      <h1 style={{ fontSize: 40, marginBottom: 8 }}>Личный кабинет</h1>
      <p className="mut">{me.phone ?? me.email ?? me.name}{me.vkLinked ? " · VK ID подключён" : ""}</p>

      <div className="sw2">
        <div>
          <b>Использовать моё местоположение для определения города</b>
          <div className="small mut">{me.geoConsent ? "Включено. Координаты не сохраняются, только город." : "Выключено. Город выбирается вручную."}</div>
        </div>
        <button className="tg" role="switch" aria-checked={me.geoConsent} aria-label="Геолокация" onClick={toggleGeo} />
      </div>

      <div className="sw2">
        <div><b>Мои данные</b><div className="small mut">Скачать всё, что о вас хранится, включая историю согласий</div></div>
        <button onClick={exportData}>Скачать</button>
      </div>

      <div className="sw2">
        <div><b>Удалить аккаунт</b><div className="small mut">Телефон, почта и имя удаляются. Журнал согласий сохраняется по закону, без ваших контактов.</div></div>
        {confirmDel ? (
          <div className="row"><button className="pri" onClick={del}>Удалить</button><button onClick={() => setConfirmDel(false)}>Отмена</button></div>
        ) : (
          <button onClick={() => setConfirmDel(true)}>Удалить…</button>
        )}
      </div>

      <div className="row" style={{ marginTop: 16 }}>
        {me.role !== "user" && <a href="/admin">Панель управления</a>}
        <button onClick={logout}>Выйти</button>
      </div>
    </main>
  );
}
