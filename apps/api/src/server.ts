import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import cron from "node-cron";
import { ZodError } from "zod";
import { env } from "./env";
import { publicRoutes } from "./routes/public";
import { accountRoutes } from "./routes/account";
import { adminRoutes } from "./routes/admin";
import { runParser } from "./parser/run";

const app = Fastify({
  trustProxy: true,
  logger: {
    // Тела запросов не логируем: в /city/detect приходят координаты, в /auth — телефон и код
    serializers: { req: (r) => ({ method: r.method, url: r.url.split("?")[0] }) },
    redact: ["req.headers.authorization", "req.headers.cookie"],
  },
});

await app.register(cors, { origin: env.WEB_ORIGIN.split(","), credentials: true });
await app.register(cookie);
await app.register(rateLimit, { max: 300, timeWindow: "1 minute" });

app.setErrorHandler((err, _req, reply) => {
  if (err instanceof ZodError) return reply.code(400).send({ error: "validation", issues: err.issues });
  const code = (err as { statusCode?: number }).statusCode ?? 500;
  if (code >= 500) app.log.error(err);
  return reply.code(code).send({ error: code >= 500 ? "internal" : (err as Error).message });
});

app.get("/health", async () => ({ ok: true }));
await app.register(publicRoutes);
await app.register(accountRoutes);
await app.register(adminRoutes);

// Парсер новостей каждые 15 минут
cron.schedule("*/15 * * * *", () => {
  runParser().catch((e) => app.log.error(e, "parser failed"));
});

await app.listen({ port: env.API_PORT, host: "0.0.0.0" });
