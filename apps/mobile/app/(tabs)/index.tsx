import { useCallback, useEffect, useState } from "react";
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { AdOffer, NewsItem } from "@moy-gorod/shared";
import { API, api } from "@/lib/api";
import { useApp } from "@/lib/state";
import { useTheme } from "@/lib/theme";

type Row = { kind: "news"; n: NewsItem } | { kind: "ad"; a: AdOffer };
const time = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

/** Лента города + «Предложения города» с маркировкой между новостями */
export default function Feed() {
  const t = useTheme();
  const app = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(false);
    try {
      const [news, offers] = await Promise.all([
        api<{ items: NewsItem[]; next: number | null }>(`/c/${app.citySlug}/news`),
        api<AdOffer[]>(`/c/${app.citySlug}/offers`).catch(() => []),
      ]);
      const r: Row[] = news.items.map((n) => ({ kind: "news", n }));
      offers.slice(0, 2).forEach((a, i) => r.splice(Math.min(3 + i * 6, r.length), 0, { kind: "ad", a }));
      setRows(r);
      setNext(news.next);
    } catch {
      setErr(true);
    } finally {
      setLoading(false);
    }
  }, [app.citySlug]);

  useEffect(() => { load(); }, [load]);

  async function more() {
    if (!next || loading) return;
    const r = await api<{ items: NewsItem[]; next: number | null }>(`/c/${app.citySlug}/news?cursor=${next}`);
    setRows((x) => [...x, ...r.items.map((n) => ({ kind: "news" as const, n }))]);
    setNext(r.next);
  }

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ paddingHorizontal: 16 }}
      data={rows}
      keyExtractor={(r) => (r.kind === "news" ? `n${r.n.id}` : `a${r.a.id}`)}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={t.red} />}
      onEndReached={more}
      ListEmptyComponent={!loading ? <Text style={{ color: t.mut, paddingVertical: 24 }}>{err ? "Нет связи. Потяните вниз, чтобы обновить." : "Новостей пока нет."}</Text> : null}
      renderItem={({ item }) =>
        item.kind === "news" ? (
          <Pressable onPress={() => router.push(`/news/${item.n.id}`)} style={[s.item, { borderColor: t.line }]} accessibilityRole="link">
            <Text style={{ color: t.mut, fontSize: 13 }}>{time(item.n.publishedAt)} · {item.n.sourceName}</Text>
            <Text style={{ color: t.ink, fontSize: 17, fontWeight: item.n.isHot ? "800" : "600", marginTop: 2 }}>{item.n.title}</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => item.a.link && Linking.openURL(`${API}/offers/${item.a.id}/go`)} style={[s.ad, { backgroundColor: t.soft }]} accessibilityRole="link">
            <Text style={{ color: t.ink, fontSize: 16, fontWeight: "700" }}>{item.a.text}</Text>
            <Text style={{ color: t.mut, fontSize: 13, marginTop: 6 }}>{item.a.advertiserLabel} · erid: {item.a.erid}</Text>
          </Pressable>
        )
      }
      ListFooterComponent={<View style={{ height: 24 }} />}
    />
  );
}

const s = StyleSheet.create({
  item: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  ad: { borderRadius: 10, padding: 12, marginVertical: 10 },
});
