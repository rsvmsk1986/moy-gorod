import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

export const API = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";
export const CHANNEL = Platform.OS === "ios" ? "ios" : "android";

export class ApiError extends Error {
  constructor(public status: number, public body: Record<string, unknown>) {
    super(String(body.message ?? body.error ?? status));
  }
}

export async function getToken() {
  return SecureStore.getItemAsync("mg_token");
}
export async function setToken(t: string | null) {
  if (t) await SecureStore.setItemAsync("mg_token", t);
  else await SecureStore.deleteItemAsync("mg_token");
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const res = await fetch(API + path, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}

export const post = <T>(path: string, data: unknown) => api<T>(path, { method: "POST", body: JSON.stringify(data) });
