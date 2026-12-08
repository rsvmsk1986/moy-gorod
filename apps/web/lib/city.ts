"use client";
import type { CityHow } from "@moy-gorod/shared";

/** Выбор города хранится в cookie (ТЗ 2.1): сервер рендерит нужный город сразу, без мигания */
export function rememberCity(slug: string, how: CityHow) {
  const year = 365 * 86400;
  document.cookie = `mg_city=${encodeURIComponent(slug)}; path=/; max-age=${year}; samesite=lax`;
  document.cookie = `mg_city_how=${how}; path=/; max-age=${year}; samesite=lax`;
}

export function readCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Анонимный id браузера для журнала согласий */
export function deviceId(): string | null {
  try {
    return localStorage.getItem("mg_device");
  } catch {
    return null;
  }
}

export function saveDeviceId(id: string) {
  try {
    localStorage.setItem("mg_device", id);
  } catch {
    /* приватный режим — согласие всё равно пишется, без привязки к устройству */
  }
}

/** Координаты из браузера. Вызывать только после явного согласия. */
export function getPosition(): Promise<GeolocationCoordinates> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("unsupported"));
    navigator.geolocation.getCurrentPosition((p) => resolve(p.coords), reject, { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 });
  });
}
