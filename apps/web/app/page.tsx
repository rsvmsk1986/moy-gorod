import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/** Главная: ведём в выбранный город. Нет выбора — Москва, а баннер предложит определить город. */
export default async function Root() {
  const c = await cookies();
  const slug = c.get("mg_city")?.value;
  redirect(`/${slug && /^[a-z0-9-]+$/.test(slug) ? slug : "moskva"}`);
}
