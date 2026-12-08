/**
 * Оператор рекламных данных (ОРД): регистрация контрагентов, договоров и креативов,
 * получение erid и ежемесячная отправка статистики показов в ЕРИР.
 * У каждого ОРД свой API — здесь общий интерфейс и mock для разработки.
 * Реальную реализацию подключаем после выбора ОРД и заключения договора с ним.
 */
import { randomBytes } from "node:crypto";
import { env } from "../env";

export interface OrdClient {
  upsertAdvertiser(a: { name: string; inn: string; kind: string }): Promise<string>;
  upsertContract(c: { advertiserOrdId: string; number: string; signedAt: Date; amount: number }): Promise<string>;
  /** Возвращает erid креатива */
  registerCreative(c: { contractOrdId: string; text: string; link: string | null; imageUrl: string | null }): Promise<string>;
  sendMonthlyStats(rows: Array<{ erid: string; impressions: number; amount: number; month: string }>): Promise<void>;
}

class MockOrd implements OrdClient {
  async upsertAdvertiser() { return "mock-adv-" + randomBytes(4).toString("hex"); }
  async upsertContract() { return "mock-ctr-" + randomBytes(4).toString("hex"); }
  async registerCreative() { return "2Vtzq" + randomBytes(5).toString("base64url").slice(0, 7); }
  async sendMonthlyStats(rows: unknown[]) { console.info(`[ОРД mock] отправлено строк статистики: ${rows.length}`); }
}

export function ord(): OrdClient {
  if (env.ORD_PROVIDER !== "mock") {
    // TODO: VK ОРД / Яндекс ОРД / ОЗОН ОРД — реализовать по документации выбранного оператора.
    throw new Error(`ОРД «${env.ORD_PROVIDER}» ещё не подключён, используйте ORD_PROVIDER=mock`);
  }
  return new MockOrd();
}

/** Сбор 3% с доходов от распространения интернет-рекламы (с 01.04.2025), считается с выручки без НДС */
export const AD_LEVY_RATE = 0.03;
export const adLevy = (revenue: number) => Math.round(revenue * AD_LEVY_RATE * 100) / 100;
