import { notFound } from "next/navigation";
import { CONSENTS, type ConsentType } from "@moy-gorod/shared";

const MAP: Record<string, ConsentType> = { geo: "geo_active", "personal-data": "personal_data" };

/** Полные тексты согласий — отдельные документы (ТЗ 5.2) */
export default async function ConsentPage({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  const t = MAP[type];
  if (!t) notFound();
  const c = CONSENTS[t];
  return (
    <main className="wrap" style={{ paddingBlock: 40, maxWidth: 720 }}>
      <p><a href="/">← На главную</a></p>
      <h1 style={{ fontSize: 36, marginBottom: 8 }}>{c.title}</h1>
      <p className="mut small">Редакция {c.version}</p>
      <p>{c.full}</p>
    </main>
  );
}
