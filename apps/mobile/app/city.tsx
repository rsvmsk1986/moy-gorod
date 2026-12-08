import { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { CITIES, searchCities } from "@moy-gorod/shared";
import { api } from "@/lib/api";
import { useApp } from "@/lib/state";
import { useTheme } from "@/lib/theme";

type Opt = { slug: string; name: string; region: string };

/** Ручной выбор города (сценарии 3 и 4): всегда доступен, даже при включённой геолокации */
export default function CityPicker() {
  const t = useTheme();
  const app = useApp();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState<Opt[]>([...CITIES].sort((a, b) => b.populationK - a.populationK));

  useEffect(() => {
    const local = q ? searchCities(q, CITIES, 20) : [...CITIES].sort((a, b) => b.populationK - a.populationK);
    setOpts(local);
    if (q.trim().length < 2) return;
    // На сервере — все города России; локальный список — для офлайна
    const id = setTimeout(() => api<Opt[]>(`/cities?q=${encodeURIComponent(q.trim())}`).then((r) => r.length && setOpts(r)).catch(() => undefined), 200);
    return () => clearTimeout(id);
  }, [q]);

  async function pick(o: Opt) {
    await app.setCity(o.slug, "manual", o.name);
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ padding: 16, gap: 10 }}>
        <Text style={{ fontSize: 24, fontWeight: "800", color: t.ink }}>Выберите город</Text>
        <TextInput
          value={q} onChangeText={setQ} placeholder="Поиск города" placeholderTextColor={t.mut} autoFocus
          style={[s.input, { borderColor: t.line, color: t.ink }]} accessibilityLabel="Поиск города"
        />
      </View>
      <FlatList
        data={opts}
        keyExtractor={(o) => o.slug}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={{ padding: 16, color: t.mut }}>Город не найден</Text>}
        renderItem={({ item }) => (
          <Pressable onPress={() => pick(item)} style={[s.row, { borderColor: t.line }]} accessibilityRole="button">
            <Text style={{ fontSize: 17, color: t.ink, fontWeight: item.slug === app.citySlug ? "700" : "400" }}>{item.name}</Text>
            <Text style={{ fontSize: 13, color: t.mut }}>{item.region}</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 48, fontSize: 16 },
  row: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
});
