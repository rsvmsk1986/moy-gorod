import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { Me } from "@moy-gorod/shared";
import { api, post, setToken } from "@/lib/api";
import { useApp } from "@/lib/state";
import { enablePush, disablePush } from "@/lib/push";
import { useTheme } from "@/lib/theme";

/** Профиль (ТЗ 2.5): геолокация по умолчанию выключена, отзыв согласия — тумблером */
export default function Profile() {
  const t = useTheme();
  const app = useApp();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [push, setPush] = useState(false);

  useFocusEffect(useCallback(() => {
    api<Me>("/me").then((m) => { setMe(m); setPush(m.pushConsent); }).catch(() => setMe(null));
  }, []));

  async function toggleGeo(v: boolean) {
    if (v) {
      // Включение — только через экран согласия, чтобы пользователь увидел текст
      return router.push("/consent");
    }
    await app.setGeo(false);
    await app.setCity(app.citySlug, "manual", app.cityName);
  }

  async function togglePush(v: boolean) {
    if (!app.deviceId) return;
    if (v) setPush(await enablePush(app.deviceId, app.citySlug));
    else { await disablePush(app.deviceId); setPush(false); }
  }

  function remove() {
    Alert.alert("Удалить аккаунт?", "Телефон, почта и имя будут удалены. Это нельзя отменить.", [
      { text: "Отмена", style: "cancel" },
      { text: "Удалить", style: "destructive", onPress: async () => { await api("/me", { method: "DELETE" }); await setToken(null); setMe(null); } },
    ]);
  }

  const Row = ({ title, sub, value, onChange }: { title: string; sub: string; value: boolean; onChange: (v: boolean) => void }) => (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 14, borderTopWidth: 1, borderColor: t.line }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.ink, fontSize: 16, fontWeight: "600" }}>{title}</Text>
        <Text style={{ color: t.mut, fontSize: 13 }}>{sub}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: t.ok }} accessibilityLabel={title} />
    </View>
  );

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 4 }}>
      {me ? (
        <Text style={{ color: t.ink, fontSize: 18, marginBottom: 12 }}>{me.name ?? me.phone ?? me.email}</Text>
      ) : (
        <Pressable onPress={() => router.push("/login")} style={{ backgroundColor: t.redbg, minHeight: 50, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
          <Text style={{ color: "#fff", fontSize: 17, fontWeight: "600" }}>Войти или зарегистрироваться</Text>
        </Pressable>
      )}
      <Row title="Использовать моё местоположение для определения города" sub={app.geo === "granted" ? "Включено. Координаты не сохраняются." : "Выключено. Город выбирается вручную."} value={app.geo === "granted"} onChange={toggleGeo} />
      <Row title="Уведомления о важных событиях" sub={app.cityName} value={push} onChange={togglePush} />
      {me && (
        <>
          <Pressable onPress={async () => { await post("/auth/logout", {}); await setToken(null); setMe(null); }} style={{ paddingVertical: 14, borderTopWidth: 1, borderColor: t.line }}>
            <Text style={{ color: t.ink, fontSize: 16 }}>Выйти</Text>
          </Pressable>
          <Pressable onPress={remove} style={{ paddingVertical: 14, borderTopWidth: 1, borderColor: t.line }}>
            <Text style={{ color: t.red, fontSize: 16 }}>Удалить аккаунт</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

