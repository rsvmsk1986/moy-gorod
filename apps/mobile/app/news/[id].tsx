import { useEffect, useState } from "react";
import { Image, Linking, ScrollView, Text } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { useTheme } from "@/lib/theme";

type N = { title: string; lead: string | null; body: string | null; imageUrl: string | null; sourceName: string; sourceUrl: string | null; publishedAt: string };

export default function NewsScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [n, setN] = useState<N | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    api<N>(`/news/${id}`).then(setN).catch(() => setErr(true));
  }, [id]);

  if (err) return <Text style={{ padding: 16, color: t.mut, backgroundColor: t.bg, flex: 1 }}>Новость не найдена</Text>;
  if (!n) return <Text style={{ padding: 16, color: t.mut, backgroundColor: t.bg, flex: 1 }}>Загрузка…</Text>;

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ color: t.ink, fontSize: 26, fontWeight: "800", lineHeight: 30 }}>{n.title}</Text>
      <Text style={{ color: t.mut, fontSize: 13 }}>{new Date(n.publishedAt).toLocaleString("ru-RU", { dateStyle: "long", timeStyle: "short" })} · {n.sourceName}</Text>
      {n.imageUrl && <Image source={{ uri: n.imageUrl }} style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 12 }} accessibilityIgnoresInvertColors />}
      {n.lead && <Text style={{ color: t.ink, fontSize: 18, fontWeight: "500", lineHeight: 24 }}>{n.lead}</Text>}
      {n.body?.split(/\n{2,}/).map((p, i) => <Text key={i} style={{ color: t.ink, fontSize: 16, lineHeight: 24 }}>{p}</Text>)}
      {n.sourceUrl && <Text style={{ color: t.red, fontSize: 16 }} onPress={() => Linking.openURL(n.sourceUrl!)}>Читать в источнике: {n.sourceName}</Text>}
    </ScrollView>
  );
}
