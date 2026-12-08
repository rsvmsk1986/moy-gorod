import { createHash, randomInt } from "node:crypto";
import nodemailer from "nodemailer";
import { db } from "../db";
import { env } from "../env";

const TTL_MIN = 10;
const MAX_ATTEMPTS = 5;
const hash = (target: string, code: string) => createHash("sha256").update(`${env.JWT_SECRET}:${target}:${code}`).digest("hex");

export function normalizeTarget(raw: string): { kind: "phone" | "email"; value: string } | null {
  const s = raw.trim();
  if (s.includes("@")) {
    const e = s.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? { kind: "email", value: e } : null;
  }
  let d = s.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("8")) d = "7" + d.slice(1);
  if (d.length === 10) d = "7" + d;
  return d.length === 11 && d.startsWith("7") ? { kind: "phone", value: "+" + d } : null;
}

export async function sendCode(target: { kind: "phone" | "email"; value: string }) {
  // Не чаще раза в минуту на один адрес
  const recent = await db.otpCode.findFirst({ where: { target: target.value, createdAt: { gt: new Date(Date.now() - 60_000) } } });
  if (recent) return { ok: false as const, error: "too_often" };

  const code = String(randomInt(1000, 10000));
  await db.otpCode.create({
    data: { target: target.value, codeHash: hash(target.value, code), expiresAt: new Date(Date.now() + TTL_MIN * 60_000) },
  });
  const text = `Код для входа в «Мой город»: ${code}. Никому его не сообщайте.`;
  if (target.kind === "email") await sendMail(target.value, "Код для входа", text);
  else await sendSms(target.value, text);
  return { ok: true as const };
}

export async function verifyCode(target: string, code: string): Promise<boolean> {
  const otp = await db.otpCode.findFirst({ where: { target, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  if (!otp || otp.attempts >= MAX_ATTEMPTS) return false;
  if (otp.codeHash !== hash(target, code)) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return false;
  }
  await db.otpCode.deleteMany({ where: { target } });
  return true;
}

async function sendSms(phone: string, text: string) {
  if (env.SMS_PROVIDER === "console") {
    console.info(`[sms → ${phone}] ${text}`);
    return;
  }
  if (env.SMS_PROVIDER === "smsru") {
    const url = new URL("https://sms.ru/sms/send");
    url.search = new URLSearchParams({ api_id: env.SMS_API_KEY ?? "", to: phone.replace("+", ""), msg: text, json: "1" }).toString();
    const r = await fetch(url);
    if (!r.ok) throw new Error(`sms.ru ${r.status}`);
    return;
  }
  // smsc.ru
  const url = new URL("https://smsc.ru/sys/send.php");
  url.search = new URLSearchParams({ apikey: env.SMS_API_KEY ?? "", phones: phone, mes: text, fmt: "3" }).toString();
  const r = await fetch(url);
  if (!r.ok) throw new Error(`smsc ${r.status}`);
}

let transport: nodemailer.Transporter | null = null;
async function sendMail(to: string, subject: string, text: string) {
  if (!env.SMTP_URL) {
    console.info(`[mail → ${to}] ${text}`);
    return;
  }
  transport ??= nodemailer.createTransport(env.SMTP_URL);
  await transport.sendMail({ from: env.MAIL_FROM, to, subject, text });
}
