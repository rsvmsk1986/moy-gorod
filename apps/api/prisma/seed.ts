/** Начальные данные: города, городские телефоны, первый администратор. Запуск: npm run db:seed */
import { PrismaClient } from "@prisma/client";
import { CITIES } from "@moy-gorod/shared";

const db = new PrismaClient();

// Городские службы заполняются из админки или здесь — только с официальных сайтов служб.
// Формат: { "kazan": [["Водоканал, аварийная", "+7 …"], ["Администрация", "+7 …"]] }
const PHONES: Record<string, Array<[string, string]>> = {};

/** Названия источников, которые раньше были в списке и оказались нерабочими */
const REMOVED: string[] = ["Фонтанка", "Бизнес Online", "MySlo.ru", "Клопс"];

/**
 * Источники новостей для старта. Берём только заголовок, анонс до 300 символов и ссылку на первоисточник.
 * autoPublish: на тестовом этапе материалы без флагов публикуются сразу, остальное ждёт модератора.
 * Нерабочие адреса видны в отчёте парсера при выкладке и удаляются из списка.
 */
const SOURCES: Array<{ city: string; name: string; url: string; autoPublish?: boolean }> = [
  { city: "moskva", name: "mos.ru", url: "https://www.mos.ru/rss", autoPublish: true },
  { city: "sankt-peterburg", name: "Фонтанка", url: "https://www.fontanka.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "sankt-peterburg", name: "Мой район", url: "https://mr-7.ru/rss", autoPublish: true },
  { city: "kazan", name: "Татар-информ", url: "https://www.tatar-inform.ru/rss", autoPublish: true },
  { city: "kazan", name: "Бизнес Online", url: "https://www.business-gazeta.ru/rss.xml", autoPublish: true },
  { city: "kazan", name: "Казань24", url: "https://kazan24.ru/rss", autoPublish: true },
  { city: "ekaterinburg", name: "E1.ru", url: "https://www.e1.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "ekaterinburg", name: "Ura.ru", url: "https://ura.news/rss", autoPublish: true },
  { city: "novosibirsk", name: "НГС", url: "https://ngs.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "samara", name: "63.ru", url: "https://63.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "nizhniy-novgorod", name: "NN.ru", url: "https://www.nn.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "krasnodar", name: "93.ru", url: "https://93.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "rostov-na-donu", name: "161.ru", url: "https://161.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "chelyabinsk", name: "74.ru", url: "https://74.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "ufa", name: "UFA1.ru", url: "https://ufa1.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "perm", name: "59.ru", url: "https://59.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "krasnoyarsk", name: "НГС24", url: "https://ngs24.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "voronezh", name: "VORONEZH1.ru", url: "https://voronezh1.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "volgograd", name: "V1.ru", url: "https://v1.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "omsk", name: "НГС55", url: "https://ngs55.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "tyumen", name: "72.ru", url: "https://72.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "yaroslavl", name: "76.ru", url: "https://76.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "tula", name: "MySlo.ru", url: "https://myslo.ru/rss.xml", autoPublish: true },
  { city: "tula", name: "Тульская пресса", url: "https://tulapressa.ru/feed/", autoPublish: true },
  { city: "kaliningrad", name: "Клопс", url: "https://klops.ru/rss.xml", autoPublish: true },
  { city: "kaliningrad", name: "Новый Калининград", url: "https://www.newkaliningrad.ru/rss/", autoPublish: true },
  { city: "sochi", name: "Sochi1.ru", url: "https://sochi1.ru/rss-feeds/rss.xml", autoPublish: true },
  { city: "vladivostok", name: "VL.ru", url: "https://www.newsvl.ru/rss/", autoPublish: true },
];

async function main() {
  for (const c of CITIES) {
    await db.city.upsert({ where: { slug: c.slug }, update: { ...c }, create: { ...c } });
  }
  for (const [slug, list] of Object.entries(PHONES)) {
    const city = await db.city.findUniqueOrThrow({ where: { slug } });
    if (await db.localPhone.count({ where: { cityId: city.id } })) continue;
    await db.localPhone.createMany({ data: list.map(([name, number], i) => ({ cityId: city.id, name, number, sort: i })) });
  }
  for (const src of SOURCES) {
    const city = await db.city.findUniqueOrThrow({ where: { slug: src.city } });
    const exists = await db.source.findFirst({ where: { url: src.url } });
    if (exists) await db.source.update({ where: { id: exists.id }, data: { name: src.name, cityId: city.id, autoPublish: !!src.autoPublish, isActive: true } });
    else await db.source.create({ data: { cityId: city.id, name: src.name, url: src.url, autoPublish: !!src.autoPublish } });
  }
  // Источники, убранные из списка, отключаем (только заведённые сидом, без ручных)
  await db.source.updateMany({ where: { url: { notIn: SOURCES.map((x) => x.url) }, name: { in: REMOVED } }, data: { isActive: false } });

  const adminEmail = process.env.ADMIN_EMAIL;
  if (adminEmail) {
    await db.user.upsert({ where: { email: adminEmail }, update: { role: "admin" }, create: { email: adminEmail, role: "admin" } });
    console.log(`Администратор: ${adminEmail} (вход по коду на почту)`);
  }
  console.log(`Городов: ${CITIES.length}`);
}

main().finally(() => db.$disconnect());
