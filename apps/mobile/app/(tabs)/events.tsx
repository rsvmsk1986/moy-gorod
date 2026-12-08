import { useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";
import type { EventItem } from "@moy-gorod/shared";
import { api } from "@/lib/api";
import { useApp } from "@/lib/state";
import { useTheme } from "@/lib/theme";

export default function Events() {
  const t = useTheme();
  const app = useApp();
  const [items, setItems] = useState<EventItem[] | null>(null);

  useEffect(() => {
    setItems(null);
    api<EventItem[]>(`/c/${app.citySlug}/events`).then(setItems).catch(() => setItems([]));
  }, [app.citySlug]);

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 16 }}
      data={items ?? []}
      keyExtractor={(e) => String(e.id)}
      ListEmptyComponent={<Text style={{ color: t.mut }}>{items ? "Событий пока нет." : "Загрузка…"}</Text>}
      renderItem={({ item }) => {
        const d = new Date(item.startsAt);
        return (
          <View style={{ flexDirection: "row", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: t.line }}>
            <View style={{ width: 52, borderRadius: 8, backgroundColor: t.redbg, alignItems: "center", paddingVertical: 6 }}>
              <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>{d.getDate()}</Text>
              <Text style={{ color: "#fff", fontSize: 12 }}>{d.toLocaleString("ru-RU", { month: "short" }).replace(".", "")}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.ink, fontSize: 16, fontWeight: "600" }}>{item.title}</Text>
              <Text style={{ color: t.mut, fontSize: 13 }}>
                {d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}{item.place ? ` · ${item.place}` : ""}
              </Text>
            </View>
          </View>
        );
      }}
    />
  );
}
