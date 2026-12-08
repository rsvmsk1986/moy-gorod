/**
 * Состояние приложения: город, решение по геолокации, устройство.
 * Хранится в AsyncStorage (город и флаги) и SecureStore (токен — в lib/api).
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CITIES, CONSENTS, type CityHow } from "@moy-gorod/shared";
import { CHANNEL, post } from "./api";

type GeoDecision = "granted" | "denied" | null; // null — ещё не спрашивали

interface AppState {
  ready: boolean;
  citySlug: string;
  cityName: string;
  cityHow: CityHow;
  geo: GeoDecision;
  deviceId: string | null;
  setCity: (slug: string, how: CityHow, name?: string) => Promise<void>;
  setGeo: (granted: boolean) => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);
const nameOf = (slug: string) => CITIES.find((c) => c.slug === slug)?.name ?? slug;

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [citySlug, setSlug] = useState("moskva");
  const [cityName, setName] = useState("Москва");
  const [cityHow, setHow] = useState<CityHow>("manual");
  const [geo, setGeoState] = useState<GeoDecision>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [[, slug], [, name], [, how], [, g], [, dev]] = await AsyncStorage.multiGet(["city", "cityName", "cityHow", "geo", "deviceId"]);
      if (slug) { setSlug(slug); setName(name ?? nameOf(slug)); }
      if (how) setHow(how as CityHow);
      if (g) setGeoState(g as GeoDecision);
      let id = dev;
      if (!id) {
        try {
          id = (await post<{ deviceId: string }>("/devices", { channel: CHANNEL, citySlug: slug ?? undefined })).deviceId;
          await AsyncStorage.setItem("deviceId", id);
        } catch {
          id = null; // офлайн — зарегистрируемся при следующем запуске
        }
      }
      setDeviceId(id);
      setReady(true);
    })();
  }, []);

  const setCity = useCallback(async (slug: string, how: CityHow, name?: string) => {
    const n = name ?? nameOf(slug);
    setSlug(slug); setName(n); setHow(how);
    await AsyncStorage.multiSet([["city", slug], ["cityName", n], ["cityHow", how]]);
    if (deviceId) post(`/devices/${deviceId}`, { citySlug: slug }).catch(() => undefined);
  }, [deviceId]);

  const setGeo = useCallback(async (granted: boolean) => {
    setGeoState(granted ? "granted" : "denied");
    await AsyncStorage.setItem("geo", granted ? "granted" : "denied");
    // Журнал согласий: тип, редакция текста, канал (ТЗ 5.2, п. 7)
    await post("/consents", { type: "geo_active", granted, channel: CHANNEL, deviceId: deviceId ?? undefined, version: CONSENTS.geo_active.version }).catch(() => undefined);
  }, [deviceId]);

  return <Ctx.Provider value={{ ready, citySlug, cityName, cityHow, geo, deviceId, setCity, setGeo }}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp вне AppProvider");
  return v;
}
