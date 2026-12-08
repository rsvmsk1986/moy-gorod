"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CONSENTS } from "@moy-gorod/shared";
import { recordGeoConsent, detectByGeo, detectByIp } from "@/lib/detect";
import { rememberCity } from "@/lib/city";

/**
 * Отдельный экран согласия на геолокацию (ТЗ 2.1, 5.2):
 * чекбокс не предзаполнен, отказ не блокирует сайт, системный запрос браузера — только после согласия.
 * Событие "mg:ask-geo" открывает баннер повторно (кнопка «Определить автоматически» в шапке).
 */
export function GeoConsentBanner({ askedBefore }: { askedBefore: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(!askedBefore);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const h = () => { setChecked(false); setMsg(null); setOpen(true); };
    window.addEventListener("mg:ask-geo", h);
    return () => window.removeEventListener("mg:ask-geo", h);
  }, []);

  if (!open) return null;

  async function allow() {
    setBusy(true);
    await recordGeoConsent(true).catch(() => undefined);
    try { localStorage.setItem("mg_geo", "1"); } catch { /* без localStorage спросим ещё раз */ }
    const r = await detectByGeo();
    setBusy(false);
    if ("error" in r) return setMsg(r.error);
    setOpen(false);
    router.push(`/${r.slug}`);
    router.refresh();
  }

  async function decline() {
    setBusy(true);
    await recordGeoConsent(false).catch(() => undefined);
    const r = await detectByIp();
    if ("error" in r) rememberCity("moskva", "manual");
    setBusy(false);
    setOpen(false);
    router.push(`/${"slug" in r ? r.slug : "moskva"}`);
    router.refresh();
  }

  return (
    <div className="banner" role="dialog" aria-modal="false" aria-labelledby="geo-title">
      <h2 id="geo-title">Определить ваш город автоматически?</h2>
      <p className="small mut" style={{ margin: 0 }}>
        Координаты нужны только чтобы выбрать ближайший крупный город и показать его новости. Они не сохраняются и не передаются третьим лицам.
      </p>
      <label className="chk">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        <span>{CONSENTS.geo_active.prompt} (<a href="/consent/geo" target="_blank">текст согласия</a>)</span>
      </label>
      {msg && <p className="err" role="alert">{msg}</p>}
      <div className="row">
        <button className="pri" disabled={!checked || busy} onClick={allow}>Разрешить и определить</button>
        <button disabled={busy} onClick={decline}>Выберу вручную</button>
      </div>
    </div>
  );
}
