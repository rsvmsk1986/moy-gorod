"use client";
import { useEffect } from "react";

/** Старт входа через VK ID: PKCE (code_verifier в sessionStorage) и переход на id.vk.com */
export default function VkStart() {
  useEffect(() => {
    (async () => {
      const rnd = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => (b % 36).toString(36)).join("");
      const verifier = rnd(64);
      const state = rnd(24);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      sessionStorage.setItem("vk_pkce", JSON.stringify({ verifier, state, back: new URLSearchParams(location.search).get("city") ?? "" }));
      const u = new URL("https://id.vk.com/authorize");
      u.search = new URLSearchParams({
        response_type: "code",
        client_id: process.env.NEXT_PUBLIC_VKID_CLIENT_ID ?? "",
        redirect_uri: `${location.origin}/auth/vk/callback`,
        code_challenge: challenge,
        code_challenge_method: "S256",
        state,
        scope: "phone email",
      }).toString();
      location.replace(u.toString());
    })();
  }, []);
  return <p className="wrap" style={{ paddingBlock: 40 }}>Переходим в VK ID…</p>;
}
