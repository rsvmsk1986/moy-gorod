import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { CONSENTS } from "@moy-gorod/shared";
import { useApp } from "@/lib/state";
import { detectCity, requestOsPermission } from "@/lib/location";
import { useTheme } from "@/lib/theme";
const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://moygorod.example.ru";

/**
 * Экран согласия на геолокацию (ТЗ 3.1 сценарий 1, 5.2):
 * отдельный экран, галочка не стоит, отказ не блокирует приложение.
 * Системный запрос ОС показываем только после согласия здесь.
 */
export default function Consent() {
  const t = useTheme();
  const app = useApp();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function allow() {
    setBusy(true);
    await app.setGeo(true);
    const os = await requestOsPermission();
    if (os) {
      const d = await detectCity();
      if (d) {
        await app.setCity(d.slug, "geo", d.name);
        setBusy(false);
        return router.replace("/");
      }
    }
    setBusy(false);
    router.replace("/city"); // ОС запретила или город не найден — ручной выбор
  }

  async function decline() {
    await app.setGeo(false);
    router.replace("/city"); // Сценарий 4: ручной режим
  }

  return (
    <SafeAreaView style={[s.root, { backgroundColor: t.bg }]}>
      <ScrollView contentContainerStyle={s.pad}>
        <View style={[s.pin, { backgroundColor: t.soft }]}><View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 8, borderColor: t.redbg }} /></View>
        <Text style={[s.h1, { color: t.ink }]}>Разрешить «Мой город» определять ваше местоположение?</Text>
        <Text style={[s.p, { color: t.mut }]}>
          Это нужно, чтобы показывать новости и события рядом с вами. Координаты используются только для выбора города, не сохраняются и не передаются третьим лицам. Город можно сменить вручную в любой момент.
        </Text>
        <Pressable style={s.chk} onPress={() => setChecked(!checked)} accessibilityRole="checkbox" accessibilityState={{ checked }}>
          <View style={[s.box, { borderColor: checked ? t.redbg : t.mut, backgroundColor: checked ? t.redbg : "transparent" }]}>
            {checked && <Text style={{ color: "#fff", fontWeight: "800" }}>✓</Text>}
          </View>
          <Text style={[s.chkText, { color: t.ink }]}>{CONSENTS.geo_active.prompt}</Text>
        </Pressable>
        <Text style={[s.link, { color: t.red }]} onPress={() => Linking.openURL(`${WEB}/consent/geo`)}>Полный текст согласия</Text>
      </ScrollView>
      <View style={s.pad}>
        <Pressable disabled={!checked || busy} onPress={allow} style={[s.btn, { backgroundColor: t.redbg, opacity: !checked || busy ? 0.5 : 1 }]} accessibilityRole="button">
          <Text style={s.btnText}>{busy ? "Определяем…" : "Продолжить"}</Text>
        </Pressable>
        <Pressable onPress={decline} style={[s.btn, { borderWidth: 1, borderColor: t.line }]} accessibilityRole="button">
          <Text style={[s.btnText, { color: t.ink }]}>Не сейчас, выберу город сам</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  pad: { padding: 24, gap: 8 },
  pin: { width: 84, height: 84, borderRadius: 42, alignItems: "center", justifyContent: "center", marginTop: 24 },
  h1: { fontSize: 26, fontWeight: "800", marginTop: 20, lineHeight: 30 },
  p: { fontSize: 16, lineHeight: 22, marginTop: 8 },
  chk: { flexDirection: "row", gap: 12, marginTop: 20, alignItems: "flex-start" },
  box: { width: 26, height: 26, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  chkText: { flex: 1, fontSize: 16, lineHeight: 22 },
  link: { marginTop: 12, fontSize: 15 },
  btn: { minHeight: 52, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  btnText: { color: "#fff", fontSize: 17, fontWeight: "600" },
});
