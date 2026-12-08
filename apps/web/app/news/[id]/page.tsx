import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";

type N = { id: number; title: string; lead: string | null; body: string | null; imageUrl: string | null; sourceName: string; sourceUrl: string | null; publishedAt: string; city: { slug: string; name: string } };

async function load(id: string) {
  try {
    return await api<N>(`/news/${Number(id)}`, { revalidate: 300 });
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const n = await load((await params).id);
  return n ? { title: n.title, description: n.lead ?? undefined } : {};
}

export default async function NewsPage({ params }: { params: Promise<{ id: string }> }) {
  const n = await load((await params).id);
  if (!n) notFound();
  return (
    <main className="wrap" style={{ paddingBlock: 32, maxWidth: 760 }}>
      <p><a href={`/${n.city.slug}`}>← {n.city.name}</a></p>
      <h1 style={{ fontSize: "clamp(28px,4vw,42px)", marginBottom: 10 }}>{n.title}</h1>
      <p className="mut small">{new Date(n.publishedAt).toLocaleString("ru-RU", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Moscow" })} · {n.sourceName}</p>
      {n.imageUrl && <img src={n.imageUrl} alt="" style={{ width: "100%", borderRadius: 12 }} />}
      {n.lead && <p style={{ fontSize: 19, fontWeight: 500 }}>{n.lead}</p>}
      {n.body?.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
      {n.sourceUrl && <p><a href={n.sourceUrl} rel="noopener" target="_blank">Читать в источнике: {n.sourceName}</a></p>}
    </main>
  );
}
