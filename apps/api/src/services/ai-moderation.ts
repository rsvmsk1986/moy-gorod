/**
 * ИИ-модерация: предварительная оценка новости. Решение всегда за модератором,
 * кроме доверенных источников (Source.autoPublish), где «чистый» материал публикуется сразу.
 * Провайдеры — российские (YandexGPT, GigaChat), чтобы тексты не уходили за рубеж.
 */
import type { AiVerdict } from "@moy-gorod/shared";
import { env } from "../env";

const PROMPT = `Ты модератор городского новостного портала в России. Оцени материал.
Флаги: clickbait (кликбейт, капслок, «шок»), unmarked_ad (реклама товара или услуги без маркировки),
profanity (мат, оскорбления), extremism (призывы к насилию, экстремизм), personal_data (телефоны, адреса,
ФИО частных лиц), fake (явная недостоверность, нет первоисточника для громкого заявления), other.
Ответь строго JSON: {"score": число 0..1 (1 — можно публиковать), "flags": [..], "comment": "коротко по-русски"}`;

export async function moderate(title: string, body = ""): Promise<AiVerdict> {
  const text = `Заголовок: ${title}\n\nТекст: ${body.slice(0, 4000)}`;
  try {
    if (env.AI_PROVIDER === "yandexgpt") return parse(await yandex(text));
    if (env.AI_PROVIDER === "gigachat") return parse(await gigachat(text));
  } catch (e) {
    return { score: 0.5, ok: false, flags: ["other"], comment: `ИИ недоступен: ${(e as Error).message}. Проверьте вручную.` };
  }
  return heuristic(title + " " + body);
}

function parse(raw: string): AiVerdict {
  const m = raw.match(/\{[\s\S]*\}/);
  const j = JSON.parse(m ? m[0] : raw) as { score: number; flags?: string[]; comment?: string };
  const flags = (j.flags ?? []) as AiVerdict["flags"];
  const score = Math.max(0, Math.min(1, Number(j.score) || 0));
  return { score, flags, ok: score >= 0.7 && flags.length === 0, comment: j.comment ?? "" };
}

/** Запасной вариант без ИИ: простые правила */
export function heuristic(text: string): AiVerdict {
  const flags: AiVerdict["flags"] = [];
  if (/!{2,}|\bшок\b|сенсаци|вы не поверите/i.test(text) || /[А-ЯЁ]{8,}/.test(text)) flags.push("clickbait");
  if (/скидк|промокод|акци[яи]\b|бесплатн.*\bзапис|\d+\s?%/i.test(text)) flags.push("unmarked_ad");
  if (/\+7[\s(-]*\d{3}/.test(text)) flags.push("personal_data");
  const score = flags.length ? 0.4 : 0.85;
  return { score, flags, ok: flags.length === 0, comment: flags.length ? "Правила: проверьте флаги" : "Нарушений не найдено (правила, без ИИ)" };
}

async function yandex(text: string): Promise<string> {
  const r = await fetch("https://llm.api.cloud.yandex.net/foundationModels/v1/completion", {
    method: "POST",
    headers: { Authorization: `Api-Key ${env.YANDEX_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      modelUri: `gpt://${env.YANDEX_FOLDER_ID}/yandexgpt-lite/latest`,
      completionOptions: { temperature: 0, maxTokens: 300 },
      messages: [{ role: "system", text: PROMPT }, { role: "user", text }],
    }),
  });
  if (!r.ok) throw new Error(`YandexGPT ${r.status}`);
  const j = (await r.json()) as { result: { alternatives: Array<{ message: { text: string } }> } };
  return j.result.alternatives[0].message.text;
}

let gigaToken: { value: string; exp: number } | null = null;
async function gigachat(text: string): Promise<string> {
  if (!gigaToken || gigaToken.exp < Date.now() + 60_000) {
    const r = await fetch("https://ngw.devices.sberbank.ru:9443/api/v2/oauth", {
      method: "POST",
      headers: { Authorization: `Basic ${env.GIGACHAT_AUTH_KEY}`, RqUID: crypto.randomUUID(), "Content-Type": "application/x-www-form-urlencoded" },
      body: "scope=GIGACHAT_API_PERS",
    });
    const j = (await r.json()) as { access_token: string; expires_at: number };
    gigaToken = { value: j.access_token, exp: j.expires_at };
  }
  const r = await fetch("https://gigachat.devices.sberbank.ru/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${gigaToken.value}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "GigaChat", temperature: 0, messages: [{ role: "system", content: PROMPT }, { role: "user", content: text }] }),
  });
  if (!r.ok) throw new Error(`GigaChat ${r.status}`);
  const j = (await r.json()) as { choices: Array<{ message: { content: string } }> };
  return j.choices[0].message.content;
}
