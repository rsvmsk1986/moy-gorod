import type { FastifyInstance, FastifyRequest } from "fastify";
import { createHash } from "node:crypto";
import { z } from "zod";
import { CONSENTS, type ConsentType } from "@moy-gorod/shared";
import { db, audit } from "../db";
import { env } from "../env";
import { issueToken, setSessionCookie, getUser, requireUser } from "../auth/session";
import { normalizeTarget, sendCode, verifyCode } from "../auth/otp";
import { exchangeVkCode } from "../auth/vkid";

const channel = z.enum(["web", "ios", "android"]);
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const ipHash = (req: FastifyRequest) => sha(`${env.IP_HASH_SALT}:${req.ip}`);

/** Запись в журнал согласий. Только добавление. */
async function logConsent(req: FastifyRequest, p: { userId?: string | null; deviceId?: string | null; type: ConsentType; granted: boolean; channel: "web" | "ios" | "android"; version?: string }) {
  const text = CONSENTS[p.type];
  return db.consent.create({
    data: {
      userId: p.userId ?? null,
      deviceId: p.deviceId ?? null,
      type: p.type,
      version: p.version ?? text.version,
      textHash: sha(text.full),
      granted: p.granted,
      channel: p.channel,
      ipHash: ipHash(req),
      userAgent: String(req.headers["user-agent"] ?? "").slice(0, 300),
    },
  });
}

async function hasConsent(userId: string, type: ConsentType) {
  const last = await db.consent.findFirst({ where: { userId, type }, orderBy: { createdAt: "desc" } });
  return !!last?.granted;
}

async function meDto(id: string) {
  const u = await db.user.findUniqueOrThrow({ where: { id }, include: { city: true, devices: { select: { pushOn: true } } } });
  return {
    id: u.id,
    phone: u.phone,
    email: u.email,
    name: u.name,
    vkLinked: !!u.vkId,
    citySlug: u.city?.slug ?? null,
    geoConsent: u.geoEnabled,
    pushConsent: u.devices.some((d) => d.pushOn),
    role: u.role,
  };
}

export async function accountRoutes(app: FastifyInstance) {
  /** Регистрация устройства или браузера (анонимно), чтобы фиксировать согласия до входа */
  app.post("/devices", async (req) => {
    const b = z.object({ channel, pushToken: z.string().max(300).optional(), citySlug: z.string().optional() }).parse(req.body);
    const user = await getUser(req);
    const city = b.citySlug ? await db.city.findUnique({ where: { slug: b.citySlug } }) : null;
    const d = await db.device.create({ data: { channel: b.channel, pushToken: b.pushToken, cityId: city?.id, userId: user?.id } });
    return { deviceId: d.id };
  });

  app.patch("/devices/:id", async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const b = z.object({ pushToken: z.string().max(300).nullable().optional(), citySlug: z.string().optional(), pushOn: z.boolean().optional() }).parse(req.body);
    const d = await db.device.findUnique({ where: { id } });
    if (!d) return reply.code(404).send({ error: "not_found" });
    const city = b.citySlug ? await db.city.findUnique({ where: { slug: b.citySlug } }) : undefined;
    const user = await getUser(req);
    await db.device.update({
      where: { id },
      data: { pushToken: b.pushToken, pushOn: b.pushOn, cityId: city?.id, lastSeen: new Date(), ...(user && !d.userId ? { userId: user.id } : {}) },
    });
    if (b.pushOn !== undefined) await logConsent(req, { deviceId: id, userId: user?.id, type: "push", granted: b.pushOn, channel: d.channel });
    return { ok: true };
  });

  /**
   * Согласие или отказ (ТЗ 5.2). Вызывается при нажатии кнопки на отдельном экране согласия,
   * при переключении тумблера в профиле и при отзыве.
   */
  app.post("/consents", async (req) => {
    const b = z.object({ type: z.enum(["geo_active", "geo_background", "personal_data", "push"]), granted: z.boolean(), channel, deviceId: z.string().uuid().optional(), version: z.string().optional() }).parse(req.body);
    const user = await getUser(req);
    await logConsent(req, { ...b, userId: user?.id });
    if (user && b.type === "geo_active") await db.user.update({ where: { id: user.id }, data: { geoEnabled: b.granted } });
    return { ok: true };
  });

  // ---------- вход ----------

  app.post("/auth/code", { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const { target } = z.object({ target: z.string().max(100) }).parse(req.body);
    const t = normalizeTarget(target);
    if (!t) return reply.code(400).send({ error: "bad_target", message: "Проверьте номер или почту" });
    const r = await sendCode(t);
    if (!r.ok) return reply.code(429).send({ error: r.error, message: "Код уже отправлен, подождите минуту" });
    return { ok: true, target: t.value };
  });

  app.post("/auth/verify", { config: { rateLimit: { max: 10, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const b = z.object({ target: z.string(), code: z.string().length(4), channel, pdConsent: z.boolean(), deviceId: z.string().uuid().optional() }).parse(req.body);
    const t = normalizeTarget(b.target);
    if (!t || !(await verifyCode(t.value, b.code))) return reply.code(400).send({ error: "bad_code", message: "Неверный или просроченный код" });

    const where = t.kind === "phone" ? { phone: t.value } : { email: t.value };
    let user = await db.user.findFirst({ where: { ...where, deletedAt: null } });
    if (!user) {
      // Новому пользователю нужно отдельное согласие на обработку ПДн
      if (!b.pdConsent) return reply.code(412).send({ error: "consent_required", consent: CONSENTS.personal_data });
      user = await db.user.create({ data: where });
      await logConsent(req, { userId: user.id, deviceId: b.deviceId, type: "personal_data", granted: true, channel: b.channel });
    }
    if (b.deviceId) await db.device.updateMany({ where: { id: b.deviceId, userId: null }, data: { userId: user.id } });
    const token = await issueToken(user);
    if (b.channel === "web") setSessionCookie(reply, token);
    return { token, me: await meDto(user.id) };
  });

  app.post("/auth/vk", async (req, reply) => {
    const b = z.object({ code: z.string(), codeVerifier: z.string(), vkDeviceId: z.string(), state: z.string().optional(), channel, pdConsent: z.boolean(), deviceId: z.string().uuid().optional() }).parse(req.body);
    const p = await exchangeVkCode({ code: b.code, codeVerifier: b.codeVerifier, deviceId: b.vkDeviceId, state: b.state });
    let user = await db.user.findFirst({ where: { vkId: p.vkId, deletedAt: null } });
    if (!user && p.phone) user = await db.user.findFirst({ where: { phone: p.phone, deletedAt: null } });
    if (!user && p.email) user = await db.user.findFirst({ where: { email: p.email, deletedAt: null } });
    if (!user) {
      if (!b.pdConsent) return reply.code(412).send({ error: "consent_required", consent: CONSENTS.personal_data });
      user = await db.user.create({ data: { vkId: p.vkId, name: p.name, phone: p.phone, email: p.email } });
      await logConsent(req, { userId: user.id, deviceId: b.deviceId, type: "personal_data", granted: true, channel: b.channel });
    } else if (!user.vkId) {
      user = await db.user.update({ where: { id: user.id }, data: { vkId: p.vkId } });
    }
    const token = await issueToken(user);
    if (b.channel === "web") setSessionCookie(reply, token);
    return { token, me: await meDto(user.id) };
  });

  app.post("/auth/logout", async (_req, reply) => {
    reply.clearCookie("mg_session", { path: "/" });
    return { ok: true };
  });

  // ---------- личный кабинет ----------

  app.get("/me", async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    return meDto(u.id);
  });

  app.patch("/me", async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const b = z.object({ name: z.string().max(80).optional(), citySlug: z.string().optional() }).parse(req.body);
    const city = b.citySlug ? await db.city.findUnique({ where: { slug: b.citySlug } }) : undefined;
    await db.user.update({ where: { id: u.id }, data: { name: b.name, cityId: city?.id } });
    return meDto(u.id);
  });

  /** Выгрузка своих данных (право субъекта, ст. 14 152-ФЗ) */
  app.get("/me/export", async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const [me, consents] = await Promise.all([meDto(u.id), db.consent.findMany({ where: { userId: u.id }, orderBy: { createdAt: "asc" } })]);
    return { me, consents: consents.map((c) => ({ ...c, id: String(c.id) })), geoNote: "Координаты не хранятся, поэтому в выгрузке их нет." };
  });

  /** Удаление аккаунта: ПДн обезличиваются, журнал согласий сохраняется как доказательство (ТЗ 5.4) */
  app.delete("/me", async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return;
    const ok = await hasConsent(u.id, "personal_data");
    await db.$transaction([
      db.user.update({ where: { id: u.id }, data: { phone: null, email: null, name: null, vkId: null, cityId: null, geoEnabled: false, deletedAt: new Date() } }),
      db.device.updateMany({ where: { userId: u.id }, data: { pushToken: null, pushOn: false } }),
    ]);
    await logConsent(req, { userId: u.id, type: "personal_data", granted: false, channel: "web" });
    await audit(u.id, "account.delete", "user", u.id, { hadConsent: ok });
    reply.clearCookie("mg_session", { path: "/" });
    return { ok: true };
  });
}
