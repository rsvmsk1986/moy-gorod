import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { FEDERAL_PHONES, type Phone } from "@moy-gorod/shared";
import { api } from "@/lib/api";
import { useApp } from "@/lib/state";
import { useTheme } from "@/lib/theme";

/** Горячие телефоны: федеральные работают и офлайн, городские — с сервера (ТЗ 2.4) */
export default function Phones() {
  const t = useTheme();
  const app = useApp();
  const [list, setList] = useState<Phone[]>(FEDERAL_PHONES);

  useEffect(() => {
    api<Phone[]>(`/c/${app.citySlug}/phones`).then(setList).catch(() => setList(FEDERAL_PHONES));
  }, [app.citySlug]);

  const row = (p: Phone) => (
    <Pressable key={p.name + p.number} onPress={() => Linking.openURL(`tel:${p.number.replace(/[^\d+]/g, "")}`)}
      style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 12, borderBottomWidth: 1, borderColor: t.line }}
      accessibilityRole="button" accessibilityLabel={`Позвонить: ${p.name}, ${p.number}`}>
      <Text style={{ color: t.ink, fontSize: 16, flex: 1 }}>{p.name}</Text>
      <Text style={{ color: t.red, fontSize: 16, fontWeight: "700" }}>{p.number}</Text>
    </Pressable>
  );
  const local = list.filter((p) => p.scope === "city");

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16 }}>
      <Text style={{ color: t.mut, fontSize: 13, marginBottom: 4 }}>Экстренные службы, единые для России</Text>
      {list.filter((p) => p.scope === "federal").map(row)}
      <View style={{ height: 20 }} />
      <Text style={{ color: t.mut, fontSize: 13, marginBottom: 4 }}>Городские службы: {app.cityName}</Text>
      {local.length ? local.map(row) : <Text style={{ color: t.mut }}>Скоро добавим</Text>}
    </ScrollView>
  );
}
