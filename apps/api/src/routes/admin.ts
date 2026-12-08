import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db, audit } from "../db";
import { moderate } from "../services/ai-moderation";
import { ord, adLevy } from "../services/ord";
import { pushToCity } from "../services/push";
import { requireRole } from "../auth/session";

const citySlug = z.string();
async function cityId(slug: string) {
  const c = await db.city.findUnique({ where: { slug } });
  if (!c) throw Object.assign(new Error("Город не найден"), { statusCode: 400 });
  return c.id;
}

export async function adminRoutes(app: FastifyInstance) {
  // ================= Новости =================

  app.get("/admin/news/queue", async (req, reply) => {
    if (!(await requireRole(req, reply, "moderator"))) return;
    const { city } = z.object({ city: z.string().optional() }).parse(req.query);
    return db.news.findMany({
      where: { status: "pending", ...(city ? { city: { slug: city } } : {}) },
      orderBy: [{ aiScore: "asc" }, { createdAt: "asc" }], // сомнительное — наверх
      include: { city: { select: { slug: true, name: true } } },
      take: 100,
    });
  });

  /** Ручная публикация (ТЗ: «возможность публикации вручную») */
  app.post("/admin/news", async (req, reply) => {
    const u = await requireRole(req, reply, "moderator");
    if (!u) return;
    const b = z.object({ citySlug, title: z.string().min(5).max(200), lead: z.string().max(500).optional(), body: z.string().max(20000).optional(), imageUrl: z.string().url().optional(), rubric: z.string().default("Новости"), isHot: z.boolean().default(false), publish: z.boolean().default(true) }).parse(req.body);
    const ai = await moderate(b.title, b.body);
    const n = await db.news.create({
      data: {
        cityId: await cityId(b.citySlug), title: b.title, lead: b.lead, body: b.body, imageUrl: b.imageUrl, rubric: b.rubric, isHot: b.isHot,
        sourceName: "Редакция", status: b.publish ? "published" : "pending", publishedAt: b.publish ? new Date() : null,
        aiScore: ai.score, aiFlags: ai.flags, aiComment: ai.comment, moderatorId: u.id,
      },
    });
    await audit(u.id, "news.create", "news", n.id, { publish: b.publish });
    return { news: n, ai };
  });

  /** Проверка ИИ до публикации — кнопка в форме */
  app.post("/admin/news/check", async (req, reply) => {
    if (!(await requireRole(req, reply, "moderator"))) return;
    const b = z.object({ title: z.string(), body: z.string().optional() }).parse(req.body);
    return moderate(b.title, b.body);
  });

  app.post("/admin/news/:id/publish", async (req, reply) => {
    const u = await requireRole(req, reply, "moderator");
    if (!u) return;
    const id = Number((req.params as { id: string }).id);
    const b = z.object({ isHot: z.boolean().optional(), title: z.string().optional(), pushToCity: z.boolean().default(false) }).parse(req.body ?? {});
    const n = await db.news.update({ where: { id }, data: { status: "published", publishedAt: new Date(), moderatorId: u.id, isHot: b.isHot, title: b.title } });
    if (b.pushToCity) await pushToCity(n.cityId, "Важное в городе", n.title, { newsId: n.id });
    await audit(u.id, "news.publish", "news", id, b);
    return n;
  });

  app.post("/admin/news/:id/reject", async (req, reply) => {
    const u = await requireRole(req, reply, "moderator");
    if (!u) return;
    const id = Number((req.params as { id: string }).id);
    const { reason } = z.object({ reason: z.string().max(300).default("") }).parse(req.body ?? {});
    await db.news.update({ where: { id }, data: { status: "rejected", rejectReason: reason, moderatorId: u.id } });
    await audit(u.id, "news.reject", "news", id, { reason });
    return { ok: true };
  });

  app.get("/admin/sources", async (req, reply) => {
    if (!(await requireRole(req, reply, "moderator"))) return;
    return db.source.findMany({ include: { city: { select: { name: true } } }, orderBy: { cityId: "asc" } });
  });

  app.post("/admin/sources", async (req, reply) => {
    const u = await requireRole(req, reply, "admin");
    if (!u) return;
    const b = z.object({ citySlug, name: z.string(), url: z.string().url(), kind: z.enum(["rss", "telegram", "html"]).default("rss"), autoPublish: z.boolean().default(false) }).parse(req.body);
    const s = await db.source.create({ data: { cityId: await cityId(b.citySlug), name: b.name, url: b.url, kind: b.kind, autoPublish: b.autoPublish } });
    await audit(u.id, "source.create", "source", s.id);
    return s;
  });

  // ================= Афиша: события заводит администратор после связи с организатором =================

  app.get("/admin/events", async (req, reply) => {
    if (!(await requireRole(req, reply, "moderator"))) return;
    const { status } = z.object({ status: z.enum(["pending", "published", "rejected"]).default("pending") }).parse(req.query);
    return db.event.findMany({ where: { status }, orderBy: { startsAt: "asc" }, include: { city: { select: { name: true, slug: true } } } });
  });

  app.post("/admin/events", async (req, reply) => {
    const u = await requireRole(req, reply, "moderator");
    if (!u) return;
    const b = z.object({ citySlug, title: z.string().min(3), description: z.string().optional(), place: z.string().optional(), startsAt: z.coerce.date(), endsAt: z.coerce.date().optional(), organizer: z.string().optional(), contact: z.string().optional(), imageUrl: z.string().url().optional(), publish: z.boolean().default(false) }).parse(req.body);
    const { citySlug: s, publish, ...rest } = b;
    const e = await db.event.create({ data: { ...rest, cityId: await cityId(s), status: publish ? "published" : "pending" } });
    await audit(u.id, "event.create", "event", e.id);
    return e;
  });

  app.post("/admin/events/:id/:action", async (req, reply) => {
    const u = await requireRole(req, reply, "moderator");
    if (!u) return;
    const { id, action } = req.params as { id: string; action: string };
    if (action !== "publish" && action !== "reject") return reply.code(404).send({ error: "not_found" });
    const e = await db.event.update({ where: { id: Number(id) }, data: { status: action === "publish" ? "published" : "rejected" } });
    await audit(u.id, `event.${action}`, "event", id);
    return e;
  });

  // ================= Реклама: ведёт менеджер =================

  app.get("/admin/ads", async (req, reply) => {
    if (!(await requireRole(req, reply, "manager"))) return;
    const ads = await db.adCreative.findMany({ include: { city: { select: { name: true } }, contract: { include: { advertiser: true } } }, orderBy: { createdAt: "desc" } });
    const now = new Date();
    const active = ads.filter((a) => a.status === "active" && a.startsAt <= now && a.endsAt >= now);
    const monthly = [...new Map(active.map((a) => [a.contractId, Number(a.contract.amountMonthly)])).values()].reduce((s, x) => s + x, 0);
    return { items: ads, totals: { monthly, levy: adLevy(monthly) } };
  });

  /** Рекламодатель + договор в одном шаге: так менеджеру проще, данные сразу уходят в ОРД */
  app.post("/admin/ads/contracts", async (req, reply) => {
    const u = await requireRole(req, reply, "manager");
    if (!u) return;
    const b = z.object({
      advertiser: z.object({ name: z.string(), inn: z.string().regex(/^\d{10}(\d{2})?$/, "ИНН: 10 или 12 цифр"), kind: z.enum(["ul", "ip", "fl"]).default("ul"), contact: z.string().optional() }),
      number: z.string(), signedAt: z.coerce.date(), amountMonthly: z.number().positive(), startsAt: z.coerce.date(), endsAt: z.coerce.date(),
    }).parse(req.body);
    const o = ord();
    let adv = await db.advertiser.findFirst({ where: { inn: b.advertiser.inn } });
    if (!adv) adv = await db.advertiser.create({ data: { ...b.advertiser, ordId: await o.upsertAdvertiser(b.advertiser) } });
    const contract = await db.adContract.create({
      data: {
        advertiserId: adv.id, number: b.number, signedAt: b.signedAt, amountMonthly: b.amountMonthly, startsAt: b.startsAt, endsAt: b.endsAt,
        ordId: await o.upsertContract({ advertiserOrdId: adv.ordId!, number: b.number, signedAt: b.signedAt, amount: b.amountMonthly }),
      },
    });
    await audit(u.id, "ad.contract.create", "adContract", contract.id);
    return { contract, levyMonthly: adLevy(b.amountMonthly) };
  });

  /** Креатив: без erid не публикуется */
  app.post("/admin/ads/creatives", async (req, reply) => {
    const u = await requireRole(req, reply, "manager");
    if (!u) return;
    const b = z.object({ contractId: z.number(), citySlug, text: z.string().min(3).max(200), link: z.string().url().optional(), imageUrl: z.string().url().optional(), startsAt: z.coerce.date(), endsAt: z.coerce.date() }).parse(req.body);
    const contract = await db.adContract.findUniqueOrThrow({ where: { id: b.contractId } });
    const erid = await ord().registerCreative({ contractOrdId: contract.ordId!, text: b.text, link: b.link ?? null, imageUrl: b.imageUrl ?? null });
    const c = await db.adCreative.create({ data: { contractId: b.contractId, cityId: await cityId(b.citySlug), text: b.text, link: b.link, imageUrl: b.imageUrl, startsAt: b.startsAt, endsAt: b.endsAt, erid, status: "active" } });
    await audit(u.id, "ad.creative.create", "adCreative", c.id, { erid });
    return c;
  });

  app.post("/admin/ads/creatives/:id/status", async (req, reply) => {
    const u = await requireRole(req, reply, "manager");
    if (!u) return;
    const { status } = z.object({ status: z.enum(["active", "paused", "finished"]) }).parse(req.body);
    const c = await db.adCreative.update({ where: { id: Number((req.params as { id: string }).id) }, data: { status } });
    await audit(u.id, "ad.creative.status", "adCreative", c.id, { status });
    return c;
  });

  /** Отчёт за месяц: показы для ОРД и сумма сбора 3% */
  app.get("/admin/ads/report", async (req, reply) => {
    if (!(await requireRole(req, reply, "manager"))) return;
    const { month } = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(req.query);
    const from = new Date(`${month}-01T00:00:00Z`);
    const to = new Date(from);
    to.setUTCMonth(to.getUTCMonth() + 1);
    const stats = await db.adStat.groupBy({ by: ["creativeId"], where: { day: { gte: from, lt: to } }, _sum: { impressions: true, clicks: true } });
    const creatives = await db.adCreative.findMany({ where: { id: { in: stats.map((s) => s.creativeId) } }, include: { contract: { include: { advertiser: true } } } });
    const rows = stats.map((s) => {
      const c = creatives.find((x) => x.id === s.creativeId)!;
      return { erid: c.erid, advertiser: c.contract.advertiser.name, inn: c.contract.advertiser.inn, impressions: s._sum.impressions ?? 0, clicks: s._sum.clicks ?? 0, contractAmount: Number(c.contract.amountMonthly) };
    });
    const revenue = [...new Map(creatives.map((c) => [c.contractId, Number(c.contract.amountMonthly)])).values()].reduce((a, b) => a + b, 0);
    return { month, rows, revenue, levy: adLevy(revenue) };
  });

  // ================= Справочники и журнал =================

  app.post("/admin/phones", async (req, reply) => {
    const u = await requireRole(req, reply, "moderator");
    if (!u) return;
    const b = z.object({ citySlug, name: z.string(), number: z.string(), sort: z.number().default(0) }).parse(req.body);
    return db.localPhone.create({ data: { cityId: await cityId(b.citySlug), name: b.name, number: b.number, sort: b.sort } });
  });

  /** Журнал согласий (ТЗ п. 7). Только чтение. */
  app.get("/admin/consents", async (req, reply) => {
    if (!(await requireRole(req, reply, "admin"))) return;
    const q = z.object({ type: z.string().optional(), cursor: z.coerce.number().optional() }).parse(req.query);
    const rows = await db.consent.findMany({
      where: { ...(q.type ? { type: q.type as never } : {}), ...(q.cursor ? { id: { lt: BigInt(q.cursor) } } : {}) },
      orderBy: { id: "desc" },
      take: 100,
      include: { user: { select: { phone: true, email: true } } },
    });
    return rows.map((r) => ({ ...r, id: String(r.id), who: r.user?.phone ? mask(r.user.phone) : r.user?.email ? maskEmail(r.user.email) : r.deviceId ? `Устройство ${r.deviceId.slice(0, 6)}…` : "—" }));
  });

  app.post("/admin/users/:id/role", async (req, reply) => {
    const u = await requireRole(req, reply, "admin");
    if (!u) return;
    const { role } = z.object({ role: z.enum(["user", "moderator", "manager", "admin"]) }).parse(req.body);
    const id = (req.params as { id: string }).id;
    await db.user.update({ where: { id }, data: { role } });
    await audit(u.id, "user.role", "user", id, { role });
    return { ok: true };
  });
}

const mask = (p: string) => p.replace(/^(\+7)(\d)\d{2}(\d{3})(\d{2})(\d{2})$/, "$1 $2•• ••• $4 $5");
const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, "$1•••$2");
