"use client";
import { useEffect, useState } from "react";
import { CONSENTS } from "@moy-gorod/shared";
import { ApiError, post } from "@/lib/api";
import { deviceId } from "@/lib/city";

export default function VkCallback() {
  const [needPd, setNeedPd] = useState(false);
  const [pd, setPd] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function finish(pdConsent: boolean) {
    const p = new URLSearchParams(location.search);
    const saved = JSON.parse(sessionStorage.getItem("vk_pkce") ?? "{}") as { verifier?: string; state?: string; back?: string };
    if (!saved.verifier || p.get("state") !== saved.state) return setErr("Сессия входа устарела, попробуйте ещё раз.");
    try {
      await post("/auth/vk", { code: p.get("code"), codeVerifier: saved.verifier, vkDeviceId: p.get("device_id"), state: saved.state, channel: "web", pdConsent, deviceId: deviceId() ?? undefined });
      sessionStorage.removeItem("vk_pkce");
      location.replace(saved.back ? `/${saved.back}` : "/");
    } catch (e) {
      if (e instanceof ApiError && e.status === 412) setNeedPd(true);
      else setErr("Не удалось войти через VK ID.");
    }
  }

  useEffect(() => { finish(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="wrap" style={{ paddingBlock: 40, maxWidth: 560 }}>
      <h1 style={{ fontSize: 32, marginBottom: 12 }}>Вход через VK ID</h1>
      {err && <p className="err" role="alert">{err} <a href="/">На главную</a></p>}
      {needPd ? (
        <>
          <p>Вы входите впервые. Для регистрации нужно ваше согласие на обработку персональных данных.</p>
          <label className="chk">
            <input type="checkbox" checked={pd} onChange={(e) => setPd(e.target.checked)} />
            <span>{CONSENTS.personal_data.prompt} (<a href="/consent/personal-data" target="_blank">текст согласия</a>)</span>
          </label>
          <button className="pri" disabled={!pd} onClick={() => finish(true)}>Продолжить</button>
        </>
      ) : !err && <p className="mut">Проверяем…</p>}
    </main>
  );
}
