import { useEffect, useRef } from "react";
import { Alert, AppState } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppProvider, useApp } from "@/lib/state";
import { detectCity } from "@/lib/location";
import { enablePush } from "@/lib/push";

function Gate() {
  const app = useApp();
  const router = useRouter();
  const segments = useSegments();
  const lastCheck = useRef(0);

  // Сценарий 1: первый запуск — отдельный экран согласия, не в общем онбординге
  useEffect(() => {
    if (app.ready && app.geo === null && segments[0] !== "consent") router.replace("/consent");
  }, [app.ready, app.geo, segments, router]);

  // Сценарий 2: при каждом открытии (не в фоне!) проверяем город и спрашиваем, не переключаем молча
  useEffect(() => {
    if (!app.ready || app.geo !== "granted") return;
    const check = async () => {
      if (Date.now() - lastCheck.current < 10 * 60_000) return;
      lastCheck.current = Date.now();
      const d = await detectCity();
      if (!d || d.slug === app.citySlug) return;
      Alert.alert(`Вы в городе ${d.name}?`, "Переключить новости и афишу на этот город?", [
        { text: "Нет", style: "cancel" },
        {
          text: "Переключить",
          onPress: async () => {
            await app.setCity(d.slug, "geo", d.name);
            // ТЗ 3.2: предложить подписаться на события нового города
            if (app.deviceId) {
              Alert.alert("Уведомления", `Присылать важные события: ${d.name}?`, [
                { text: "Не нужно", style: "cancel" },
                { text: "Подписаться", onPress: () => enablePush(app.deviceId!, d.slug) },
              ]);
            }
          },
        },
      ]);
    };
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, [app.ready, app.geo, app.citySlug]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="consent" options={{ gestureEnabled: false }} />
      <Stack.Screen name="city" options={{ presentation: "modal" }} />
      <Stack.Screen name="login" options={{ presentation: "modal" }} />
      <Stack.Screen name="news/[id]" options={{ headerShown: true, title: "" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AppProvider>
      <StatusBar style="light" />
      <Gate />
    </AppProvider>
  );
}
