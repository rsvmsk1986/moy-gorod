import type { CityRef } from "./cities";

const R = 6371; // км
const rad = (d: number) => (d * Math.PI) / 180;

/** Расстояние по большому кругу, км */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function isValidCoord(lat: unknown, lon: unknown): lat is number {
  return (
    typeof lat === "number" && typeof lon === "number" &&
    Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180
  );
}

export interface DetectOptions {
  /** Минимальное население «крупного» города, тыс. (ТЗ 2.1: «ближайший крупный город») */
  majorMinK?: number;
  /** Если пользователь в пределах этого радиуса от любого города из списка — берём его, даже если он не крупный */
  insideRadiusKm?: number;
  /** Дальше этого расстояния город не предлагаем — просим выбрать вручную */
  maxKm?: number;
}

export interface DetectResult {
  city: CityRef;
  distanceKm: number;
  /** inside — пользователь в самом городе; nearby — пригород или область, взят ближайший крупный */
  match: "inside" | "nearby";
}

/**
 * Определяет город по координатам. Чистая функция: координаты не сохраняются,
 * результат — только город. Используется и на сервере, и в приложении (офлайн).
 */
export function detectCity(
  lat: number,
  lon: number,
  cities: CityRef[],
  { majorMinK = 250, insideRadiusKm = 12, maxKm = 250 }: DetectOptions = {},
): DetectResult | null {
  if (!isValidCoord(lat, lon) || cities.length === 0) return null;
  const ranked = cities
    .map((city) => ({ city, d: distanceKm(lat, lon, city.lat, city.lon) }))
    .sort((a, b) => a.d - b.d);

  // Радиус «внутри города» растёт с населением: у миллионника граница дальше от центра.
  const inside = ranked.find(({ city, d }) => d <= insideRadiusKm + Math.sqrt(city.populationK) * 0.35);
  if (inside) return { city: inside.city, distanceKm: round(inside.d), match: "inside" };

  const major = ranked.find(({ city, d }) => city.populationK >= majorMinK && d <= maxKm);
  if (major) return { city: major.city, distanceKm: round(major.d), match: "nearby" };
  return null;
}

/** Порог, после которого приложение предлагает «Вы в [Город]? Переключить?» (ТЗ 3.1, сценарий 2) */
export function shouldSuggestSwitch(currentSlug: string | null, detected: DetectResult | null): boolean {
  return !!detected && detected.city.slug !== currentSlug;
}

/** Поиск для автодополнения: начало слова важнее вхождения, ё = е */
export function searchCities(q: string, cities: CityRef[], limit = 10): CityRef[] {
  const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е").trim();
  const n = norm(q);
  if (!n) return [];
  return cities
    .map((c) => {
      const name = norm(c.name);
      const score = name.startsWith(n) ? 0 : name.split(/[\s-]/).some((w) => w.startsWith(n)) ? 1 : name.includes(n) ? 2 : 9;
      return { c, score };
    })
    .filter((x) => x.score < 9)
    .sort((a, b) => a.score - b.score || b.c.populationK - a.c.populationK)
    .slice(0, limit)
    .map((x) => x.c);
}

const round = (n: number) => Math.round(n * 10) / 10;
