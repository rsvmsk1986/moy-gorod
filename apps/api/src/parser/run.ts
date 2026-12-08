/**
 * Парсер новостей: обходит активные источники, кладёт новое в очередь модерации
 * с оценкой ИИ. Доверенные источники (autoPublish) с «чистой» оценкой публикуются сразу.
 * Запуск вручную: npm run parser -w @moy-gorod/api
 *
 * Важно: перепечатка чужих материалов целиком нарушает авторские права. Парсер берёт
 * заголовок, короткий анонс (до 300 символов) и ссылку на первоисточник. Полный текст —
 * только по договору с источником или из открытых источников (пресс-службы, госорганы).
 */
import Parser from "rss-parser";
import { pathToFileURL } from "node:url";
import { db } from "../db";
import { moderate } from "../services/ai-moderation";

const rss = new Parser({ timeout: 15_000, headers: { "User-Agent": "MoyGorodBot/1.0 (+https://example.ru/bot)" } });
const strip = (s = "") => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);

export interface SourceReport { name: string; url: string; items: number; added: number; error: string | null }

export async function runParser(): Promise<{ sources: number; added: number; report: SourceReport[] }> {
  const sources = await db.source.findMany({ where: { isActive: true } });
  let added = 0;
  const report: SourceReport[] = [];
  for (const s of sources) {
    try {
      if (s.kind !== "rss") {
        // telegram: публичные каналы через t.me/s/<канал> или RSS-мост; html — свой экстрактор на источник
        continue;
      }
      const feed = await rss.parseURL(s.url);
      const before = added;
      for (const item of feed.items.slice(0, 30)) {
        const externalId = item.guid || item.link;
        if (!externalId || !item.title) continue;
        const exists = await db.news.findUnique({ where: { externalId } });
        if (exists) continue;
        const lead = clip(strip(item.contentSnippet || item.content || item.summary || ""), 300);
        const ai = await moderate(item.title, lead);
        const publish = s.autoPublish && ai.ok;
        await db.news.create({
          data: {
            cityId: s.cityId, sourceId: s.id, externalId, title: clip(strip(item.title), 200), lead,
            imageUrl: item.enclosure?.url ?? null, sourceName: s.name, sourceUrl: item.link ?? null,
            status: publish ? "published" : "pending", publishedAt: publish ? new Date() : null,
            aiScore: ai.score, aiFlags: ai.flags, aiComment: ai.comment,
          },
        });
        added++;
      }
      await db.source.update({ where: { id: s.id }, data: { lastRunAt: new Date(), lastError: null } });
      report.push({ name: s.name, url: s.url, items: feed.items.length, added: added - before, error: null });
    } catch (e) {
      const msg = (e as Error).message.slice(0, 500);
      await db.source.update({ where: { id: s.id }, data: { lastRunAt: new Date(), lastError: msg } });
      report.push({ name: s.name, url: s.url, items: 0, added: 0, error: msg.slice(0, 120) });
    }
  }
  return { sources: sources.length, added, report };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  runParser().then((r) => {
    for (const x of r.report) console.log(`${x.error ? "ОШИБКА" : "ок    "} | ${x.name} | ${x.url} | в ленте ${x.items}, новых ${x.added}${x.error ? " | " + x.error : ""}`);
    console.log(`Источников: ${r.sources}, новых материалов: ${r.added}`);
    return db.$disconnect();
  });
}
