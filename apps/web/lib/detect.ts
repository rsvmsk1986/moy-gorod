"use client";
import { CONSENTS } from "@moy-gorod/shared";
import { post } from "./api";
import { deviceId, getPosition, rememberCity, saveDeviceId } from "./city";

async function ensureDevice(): Promise<string | undefined> {
  const id = deviceId();
  if (id) return id;
  try {
    const r = await post<{ deviceId: string }>("/devices", { channel: "web" });
    saveDeviceId(r.deviceId);
    return r.deviceId;
  } catch {
    return undefined;
  }
}

/** Фиксирует решение пользователя в журнале согласий (ТЗ 5.2, п. 7) */
export async function recordGeoConsent(granted: boolean) {
  const dev = await ensureDevice();
  await post("/consents", { type: "geo_active", granted, channel: "web", deviceId: dev, version: CONSENTS.geo_active.version });
}

export type DetectOutcome = { slug: string; name: string; how: "geo" | "ip" } | { error: string };

/** Согласие уже дано: берём координаты, сервер возвращает только город */
export async function detectByGeo(): Promise<DetectOutcome> {
  try {
    const c = await getPosition();
    const r = await post<{ slug: string; name: string }>("/city/detect", { lat: c.latitude, lon: c.longitude });
    rememberCity(r.slug, "geo");
    return { ...r, how: "geo" };
  } catch (e) {
    // Браузер запретил доступ или город не найден — пробуем IP, затем ручной выбор
    const ip = await detectByIp();
    if ("slug" in ip) return ip;
    return { error: e instanceof GeolocationPositionError ? "Браузер не дал доступ к геолокации. Выберите город вручную." : "Не удалось определить город. Выберите вручную." };
  }
}

export async function detectByIp(): Promise<DetectOutcome> {
  try {
    const r = await (await fetch((process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000") + "/city/by-ip")).json();
    if (!r.slug) return { error: "no_city" };
    rememberCity(r.slug, "ip");
    return { slug: r.slug, name: r.name, how: "ip" };
  } catch {
    return { error: "no_city" };
  }
}
