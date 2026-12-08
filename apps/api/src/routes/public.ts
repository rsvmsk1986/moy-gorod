import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { detectCity, searchCities, FEDERAL_PHONES, type CityRef } from "@moy-gorod/shared";
import { db } from "../db";
import { coordsByIp } from "../services/geoip";

let cache: { at: number; list: CityRef[] } | null = null;
async function allCities(): Promise<CityRef[]> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.list;
  const rows = await db.city.findMany({ where: { isActive: true } });
  cache = { at: Date.now(), list: rows.map((c) => ({ slug: c.slug, name: c.name, region: c.region, lat: c.lat, lon: c.lon, populationK: c.populationK, tz: c.tz })) };
  return cache.list;
}

async function cityBySlug(slug: string) {
  return db.city.findUnique({ where: { slug } });
}

export async function publicRoutes(app: FastifyInstance) {
  /** Автодополнение по всем городам (ТЗ 2.1) */
  app.get("/cities", async (req) => {
    const { q } = z.object({ q: z.string().max(60).optional() }).parse(req.query);
    const list = await allCities();
    const found = q ? searchCities(q, list, 12) : [...list].sort((a, b) => b.populationK - a.populationK).slice(0, 30);
    return found.map(({ slug, name, region }) => ({ slug, name, region }));
  });

  /**
   * Город по координатам. Координаты НЕ сохраняются и не логируются (см. logger.redact в server.ts):
   * используются один раз, в ответ — только город. Согласие проверяется на клиенте
   * и фиксируется в журнале через POST /consents до этого вызова.
   */
  app.post("/city/detect", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { lat, lon } = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).parse(req.body);
    const r = detectCity(lat, lon, await allCities());
    if (!r) return reply.code(404).send({ error: "no_city", message: "Не удалось определить город, выберите вручную" });
    return { slug: r.city.slug, name: r.city.name, match: r.match, how: "geo" };
  });

  /** Запасной вариант без геолокации: город по IP (ТЗ п. 7) */
  app.get("/city/by-ip", async (req, reply) => {
    const c = await coordsByIp(req.ip);
    const r = c ? detectCity(c.lat, c.lon, await allCities(), { maxKm: 400 }) : null;
    if (!r) return reply.code(404).send({ error: "no_city" });
    return { slug: r.city.slug, name: r.city.name, how: "ip" };
  });

  app.get("/c/:slug/news", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const { cursor, limit } = z.object({ cursor: z.coerce.number().optional(), limit: z.coerce.number().min(1).max(50).default(20) }).parse(req.query);
    const city = await cityBySlug(slug);
    if (!city) return reply.code(404).send({ error: "city_not_found" });
    const rows = await db.news.findMany({
      where: { cityId: city.id, status: "published", ...(cursor ? { id: { lt: cursor } } : {}) },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: limit,
      select: { id: true, title: true, lead: true, imageUrl: true, sourceName: true, sourceUrl: true, rubric: true, isHot: true, publishedAt: true },
    });
    return { items: rows.map((n) => ({ ...n, citySlug: slug })), next: rows.length === limit ? rows[rows.length - 1].id : null };
  });

  /** «Горячее» для главной (ТЗ 2.1) */
  app.get("/c/:slug/hot", async (req, reply) => {
    const city = await cityBySlug((req.params as { slug: string }).slug);
    if (!city) return reply.code(404).send({ error: "city_not_found" });
    const since = new Date(Date.now() - 48 * 3600_000);
    const hot = await db.news.findMany({
      where: { cityId: city.id, status: "published", publishedAt: { gt: since } },
      orderBy: [{ isHot: "desc" }, { publishedAt: "desc" }],
      take: 5,
    });
    return hot;
  });

  app.get("/news/:id", async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const n = await db.news.findFirst({ where: { id, status: "published" }, include: { city: { select: { slug: true, name: true } } } });
    return n ?? reply.code(404).send({ error: "not_found" });
  });

  app.get("/c/:slug/events", async (req, reply) => {
    const city = await cityBySlug((req.params as { slug: string }).slug);
    if (!city) return reply.code(404).send({ error: "city_not_found" });
    return db.event.findMany({
      where: { cityId: city.id, status: "published", OR: [{ endsAt: { gte: new Date() } }, { endsAt: null, startsAt: { gte: new Date(Date.now() - 6 * 3600_000) } }] },
      orderBy: { startsAt: "asc" },
      take: 50,
      select: { id: true, title: true, description: true, place: true, startsAt: true, endsAt: true, organizer: true, imageUrl: true },
    });
  });

  /** «Предложения города»: только креативы с erid, в периоде показа, этого города (ТЗ 2.3) */
  app.get("/c/:slug/offers", async (req, reply) => {
    const city = await cityBySlug((req.params as { slug: string }).slug);
    if (!city) return reply.code(404).send({ error: "city_not_found" });
    const now = new Date();
    const rows = await db.adCreative.findMany({
      where: { cityId: city.id, status: "active", erid: { not: null }, startsAt: { lte: now }, endsAt: { gte: now } },
      include: { contract: { include: { advertiser: true } } },
      take: 6,
    });
    // Считаем показ для отчёта в ОРД
    const day = new Date(now.toISOString().slice(0, 10));
    await Promise.all(
      rows.map((r) =>
        db.adStat.upsert({
          where: { creativeId_day: { creativeId: r.id, day } },
          create: { creativeId: r.id, day, impressions: 1 },
          update: { impressions: { increment: 1 } },
        }),
      ),
    );
    return rows.map((r) => ({
      id: r.id,
      citySlug: city.slug,
      text: r.text,
      link: r.link,
      imageUrl: r.imageUrl,
      erid: r.erid!,
      advertiserLabel: `Реклама. ${r.contract.advertiser.name}, ИНН ${r.contract.advertiser.inn}`,
    }));
  });

  /** Переход по рекламе: считаем клик и уводим на сайт рекламодателя с erid в ссылке */
  app.get("/offers/:id/go", async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const c = await db.adCreative.findFirst({ where: { id, status: "active" } });
    if (!c?.link || !c.erid) return reply.code(404).send({ error: "not_found" });
    const day = new Date(new Date().toISOString().slice(0, 10));
    await db.adStat.upsert({ where: { creativeId_day: { creativeId: id, day } }, create: { creativeId: id, day, clicks: 1 }, update: { clicks: { increment: 1 } } });
    const url = new URL(c.link);
    url.searchParams.set("erid", c.erid);
    return reply.redirect(url.toString(), 302);
  });

  /** Горячие телефоны: федеральные + городские (ТЗ 2.4) */
  app.get("/c/:slug/phones", async (req, reply) => {
    const city = await cityBySlug((req.params as { slug: string }).slug);
    if (!city) return reply.code(404).send({ error: "city_not_found" });
    const local = await db.localPhone.findMany({ where: { cityId: city.id }, orderBy: { sort: "asc" } });
    return [...FEDERAL_PHONES, ...local.map((p) => ({ name: p.name, number: p.number, scope: "city" as const }))];
  });
}
