/**
 * VK ID, OAuth 2.1 с PKCE (https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/api-integration/api-description).
 * Клиент (сайт или приложение) получает code и code_verifier, сервер меняет их на токен и профиль.
 */
import { env } from "../env";

export interface VkProfile {
  vkId: string;
  name: string | null;
  phone: string | null;
  email: string | null;
}

export async function exchangeVkCode(params: { code: string; codeVerifier: string; deviceId: string; state?: string; redirectUri?: string }): Promise<VkProfile> {
  if (!env.VKID_CLIENT_ID) throw new Error("VKID не настроен");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    code_verifier: params.codeVerifier,
    client_id: env.VKID_CLIENT_ID,
    device_id: params.deviceId,
    redirect_uri: params.redirectUri ?? env.VKID_REDIRECT_URI ?? "",
    ...(params.state ? { state: params.state } : {}),
  });
  const tokRes = await fetch("https://id.vk.com/oauth2/auth", { method: "POST", body });
  const tok = (await tokRes.json()) as { access_token?: string; user_id?: number; error?: string };
  if (!tok.access_token) throw new Error(`VK ID: ${tok.error ?? tokRes.status}`);

  const infoRes = await fetch("https://id.vk.com/oauth2/user_info", {
    method: "POST",
    body: new URLSearchParams({ client_id: env.VKID_CLIENT_ID, access_token: tok.access_token }),
  });
  const info = (await infoRes.json()) as { user?: { user_id: string; first_name?: string; last_name?: string; phone?: string; email?: string } };
  const u = info.user;
  if (!u) throw new Error("VK ID: нет профиля");
  return {
    vkId: String(u.user_id),
    name: [u.first_name, u.last_name].filter(Boolean).join(" ") || null,
    phone: u.phone ? "+" + u.phone.replace(/\D/g, "") : null,
    email: u.email?.toLowerCase() ?? null,
  };
}
