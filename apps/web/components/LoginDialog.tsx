"use client";
import { useState } from "react";
import { CONSENTS } from "@moy-gorod/shared";
import { ApiError, post } from "@/lib/api";
import { deviceId } from "@/lib/city";

/**
 * Вход по телефону или почте с кодом, или через VK ID (ТЗ: «телефон или почта, VK ID»).
 * Новому пользователю показываем отдельное согласие на обработку ПДн (не внутри соглашения).
 */
export function LoginDialog({ citySlug, onClose, onDone }: { citySlug: string; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [target, setTarget] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [needPd, setNeedPd] = useState(false);
  const [pd, setPd] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setErr(null);
    setBusy(true);
    try {
      const r = await post<{ target: string }>("/auth/code", { target });
      setSent(r.target);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Не получилось отправить код");
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setErr(null);
    setBusy(true);
    try {
      await post("/auth/verify", { target: sent, code, channel: "web", pdConsent: pd, deviceId: deviceId() ?? undefined });
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.status === 412) setNeedPd(true);
      else setErr(e instanceof ApiError ? e.message : "Ошибка входа");
    } finally {
      setBusy(false);
    }
  }

  function vk() {
    // VK ID One Tap / OAuth 2.1 PKCE: страница /auth/vk формирует code_verifier и уводит на id.vk.com
    window.location.href = `/auth/vk?city=${encodeURIComponent(citySlug)}`;
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="login-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mbox">
        <h2 id="login-title">Вход и регистрация</h2>
        {!sent ? (
          <>
            <div className="seg" role="group" aria-label="Способ входа">
              <button aria-pressed={mode === "phone"} onClick={() => { setMode("phone"); setTarget(""); }}>Телефон</button>
              <button aria-pressed={mode === "email"} onClick={() => { setMode("email"); setTarget(""); }}>Почта</button>
            </div>
            <label className="small mut">
              {mode === "phone" ? "Номер телефона" : "Электронная почта"}
              <input id="login-target" type={mode === "phone" ? "tel" : "email"} autoComplete={mode === "phone" ? "tel" : "email"} placeholder={mode === "phone" ? "+7 900 000-00-00" : "name@mail.ru"} value={target} onChange={(e) => setTarget(e.target.value)} />
            </label>
            <button className="pri" style={{ width: "100%", marginTop: 10 }} disabled={busy || target.length < 5} onClick={send}>Получить код</button>
          </>
        ) : (
          <>
            <label className="small mut">
              Код из {mode === "phone" ? "СМС" : "письма"}, отправлен на {sent}
              <input id="login-code" inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </label>
            {needPd && (
              <label className="chk">
                <input type="checkbox" checked={pd} onChange={(e) => setPd(e.target.checked)} />
                <span>{CONSENTS.personal_data.prompt} (<a href="/consent/personal-data" target="_blank">текст согласия</a>)</span>
              </label>
            )}
            <button className="pri" style={{ width: "100%", marginTop: 10 }} disabled={busy || code.length !== 4 || (needPd && !pd)} onClick={verify}>Войти</button>
            <button style={{ width: "100%", marginTop: 8 }} onClick={() => { setSent(null); setCode(""); setNeedPd(false); }}>Изменить {mode === "phone" ? "номер" : "почту"}</button>
          </>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        <button className="vk" onClick={vk}>Войти с VK ID</button>
        <p className="small mut">
          Входя, вы принимаете <a href="/terms">пользовательское соглашение</a>. Согласие на обработку персональных данных даётся отдельно.
        </p>
        <button style={{ border: 0 }} onClick={onClose}>Закрыть</button>
      </div>
    </div>
  );
}
