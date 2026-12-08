/** Общие типы ответов API для сайта, приложения и админки */

export type CityHow = "geo" | "ip" | "manual";

export interface City {
  id: number;
  slug: string;
  name: string;
  region: string;
}

export interface NewsItem {
  id: number;
  citySlug: string;
  title: string;
  lead: string | null;
  body?: string;
  imageUrl: string | null;
  sourceName: string;
  sourceUrl: string | null;
  rubric: string;
  isHot: boolean;
  publishedAt: string;
}

export type ModerationStatus = "pending" | "published" | "rejected";

export interface AiVerdict {
  /** 0..1, выше — безопаснее */
  score: number;
  ok: boolean;
  flags: Array<"clickbait" | "unmarked_ad" | "profanity" | "extremism" | "personal_data" | "fake" | "other">;
  comment: string;
}

export interface EventItem {
  id: number;
  citySlug: string;
  title: string;
  description: string | null;
  place: string | null;
  startsAt: string;
  organizer: string | null;
  imageUrl: string | null;
}

/** Рекламное предложение уже с маркировкой (ст. 18.1 38-ФЗ «О рекламе») */
export interface AdOffer {
  id: number;
  citySlug: string;
  text: string;
  link: string | null;
  imageUrl: string | null;
  /** «Реклама. ООО «…», ИНН …» */
  advertiserLabel: string;
  erid: string;
}

export interface Phone {
  name: string;
  number: string;
  scope: "federal" | "city";
}

export interface Me {
  id: string;
  phone: string | null;
  email: string | null;
  name: string | null;
  vkLinked: boolean;
  citySlug: string | null;
  geoConsent: boolean;
  pushConsent: boolean;
  role: "user" | "moderator" | "manager" | "admin";
}

export const FEDERAL_PHONES: Phone[] = [
  { name: "Единый номер экстренных служб", number: "112", scope: "federal" },
  { name: "Пожарная охрана", number: "101", scope: "federal" },
  { name: "Полиция", number: "102", scope: "federal" },
  { name: "Скорая помощь", number: "103", scope: "federal" },
  { name: "Аварийная газовая служба", number: "104", scope: "federal" },
];
