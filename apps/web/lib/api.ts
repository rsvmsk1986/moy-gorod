import type { AdOffer, EventItem, Me, NewsItem, Phone } from "@moy-gorod/shared";

/** Публичный адрес API — для браузера и ссылок в разметке */
export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
/** На сервере ходим к API напрямую, минуя nginx */
const BASE = typeof window === "undefined" ? (process.env.API_INTERNAL_URL ?? API) : API;

export class ApiError extends Error {
  constructor(public status: number, public body: Record<string, unknown>) {
    super(String(body.message ?? body.error ?? status));
  }
}

/** Запрос к API. На сервере — с revalidate, в браузере — с cookie сессии */
export async function api<T>(path: string, init: RequestInit & { revalidate?: number } = {}): Promise<T> {
  const { revalidate, ...rest } = init;
  const res = await fetch(BASE + path, {
    ...rest,
    credentials: "include",
    headers: { ...(rest.body ? { "Content-Type": "application/json" } : {}), ...rest.headers },
    ...(typeof window === "undefined" && revalidate !== undefined ? { next: { revalidate } } : {}),
  } as RequestInit);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}

export const post = <T>(path: string, data: unknown) => api<T>(path, { method: "POST", body: JSON.stringify(data) });

export const getCityData = async (slug: string) => {
  const [hot, news, offers, events, phones] = await Promise.all([
    api<NewsItem[]>(`/c/${slug}/hot`, { revalidate: 60 }),
    api<{ items: NewsItem[]; next: number | null }>(`/c/${slug}/news`, { revalidate: 60 }),
    api<AdOffer[]>(`/c/${slug}/offers`, { cache: "no-store" }),
    api<EventItem[]>(`/c/${slug}/events`, { revalidate: 300 }),
    api<Phone[]>(`/c/${slug}/phones`, { revalidate: 3600 }),
  ]);
  return { hot, news, offers, events, phones };
};

export type { Me };
