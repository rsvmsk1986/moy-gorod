/** Начальные данные: города, городские телефоны, первый администратор. Запуск: npm run db:seed */
import { PrismaClient } from "@prisma/client";
import { CITIES } from "@moy-gorod/shared";

const db = new PrismaClient();

// Городские службы заполняются из админки или здесь — только с официальных сайтов служб.
// Формат: { "kazan": [["Водоканал, аварийная", "+7 …"], ["Администрация", "+7 …"]] }
const PHONES: Record<string, Array<[string, string]>> = {};

async function main() {
  for (const c of CITIES) {
    await db.city.upsert({ where: { slug: c.slug }, update: { ...c }, create: { ...c } });
  }
  for (const [slug, list] of Object.entries(PHONES)) {
    const city = await db.city.findUniqueOrThrow({ where: { slug } });
    if (await db.localPhone.count({ where: { cityId: city.id } })) continue;
    await db.localPhone.createMany({ data: list.map(([name, number], i) => ({ cityId: city.id, name, number, sort: i })) });
  }
  const adminEmail = process.env.ADMIN_EMAIL;
  if (adminEmail) {
    await db.user.upsert({ where: { email: adminEmail }, update: { role: "admin" }, create: { email: adminEmail, role: "admin" } });
    console.log(`Администратор: ${adminEmail} (вход по коду на почту)`);
  }
  console.log(`Городов: ${CITIES.length}`);
}

main().finally(() => db.$disconnect());
