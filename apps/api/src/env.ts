import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  API_PORT: z.coerce.number().default(4000),
  WEB_ORIGIN: z.string().default("http://localhost:3000"),
  JWT_SECRET: z.string().min(16),
  SMS_PROVIDER: z.enum(["smsru", "smsc", "console"]).default("console"),
  SMS_API_KEY: z.string().optional(),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default("Мой город <no-reply@example.ru>"),
  VKID_CLIENT_ID: z.string().optional(),
  VKID_CLIENT_SECRET: z.string().optional(),
  VKID_REDIRECT_URI: z.string().optional(),
  GEOIP_DB_PATH: z.string().optional(),
  AI_PROVIDER: z.enum(["yandexgpt", "gigachat", "off"]).default("off"),
  YANDEX_FOLDER_ID: z.string().optional(),
  YANDEX_API_KEY: z.string().optional(),
  GIGACHAT_AUTH_KEY: z.string().optional(),
  ORD_PROVIDER: z.enum(["vk", "yandex", "ozon", "mock"]).default("mock"),
  ORD_API_TOKEN: z.string().optional(),
  EXPO_ACCESS_TOKEN: z.string().optional(),
  IP_HASH_SALT: z.string().default("change-me"),
});

export const env = schema.parse(process.env);
