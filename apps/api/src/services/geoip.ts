/**
 * Город по IP — запасной вариант, когда геолокация запрещена (ТЗ п. 7).
 * Локальная база MaxMind GeoLite2 (или Sypex Geo): IP никуда не отправляется.
 * Пользователь видит пометку «определено приблизительно по IP».
 */
import maxmind, { type CityResponse, type Reader } from "maxmind";
import { env } from "../env";

let reader: Reader<CityResponse> | null = null;
let tried = false;

export async function coordsByIp(ip: string): Promise<{ lat: number; lon: number } | null> {
  if (!env.GEOIP_DB_PATH) return null;
  if (!tried) {
    tried = true;
    try {
      reader = await maxmind.open<CityResponse>(env.GEOIP_DB_PATH);
    } catch (e) {
      console.warn("GeoIP база не загружена:", (e as Error).message);
    }
  }
  const loc = reader?.get(ip)?.location;
  return loc ? { lat: loc.latitude, lon: loc.longitude } : null;
}
