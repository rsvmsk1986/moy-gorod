/** Push через Expo Push Service (APNs + FCM). Для RuStore-сборки — RuStore Push SDK (TODO). */
import { db } from "../db";
import { env } from "../env";

export async function pushToCity(cityId: number, title: string, body: string, data: Record<string, unknown> = {}) {
  const devices = await db.device.findMany({ where: { cityId, pushOn: true, pushToken: { not: null } }, select: { pushToken: true } });
  const msgs = devices.map((d) => ({ to: d.pushToken!, title, body, data, sound: "default" }));
  for (let i = 0; i < msgs.length; i += 100) {
    const r = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` } : {}) },
      body: JSON.stringify(msgs.slice(i, i + 100)),
    });
    if (!r.ok) console.warn("push error", r.status, await r.text());
  }
  return msgs.length;
}
