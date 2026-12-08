/**
 * Геолокация только в активном режиме (ТЗ 5.3, п. 7): город проверяется при открытии
 * приложения. Фоновой геолокации нет — ACCESS_BACKGROUND_LOCATION заблокирован в app.json.
 */
import * as Location from "expo-location";
import { post } from "./api";

export type Detected = { slug: string; name: string } | null;

/** Системный запрос iOS/Android. Вызывается только после согласия на нашем экране. */
export async function requestOsPermission(): Promise<boolean> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === "granted";
}

export async function detectCity(): Promise<Detected> {
  const perm = await Location.getForegroundPermissionsAsync();
  if (perm.status !== "granted") return null;
  try {
    // Точность «город» — достаточно, быстрее и бережнее к батарее
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
    return await post<{ slug: string; name: string }>("/city/detect", { lat: pos.coords.latitude, lon: pos.coords.longitude });
  } catch {
    return null;
  }
}
