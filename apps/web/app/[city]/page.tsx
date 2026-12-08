import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { CITIES, type CityHow } from "@moy-gorod/shared";
import { ApiError, getCityData, API } from "@/lib/api";
import { Header } from "@/components/Header";
import { GeoConsentBanner } from "@/components/GeoConsentBanner";
import { Footer } from "@/components/Footer";

type Props = { params: Promise<{ city: string }> };

const cityName = (slug: string) => CITIES.find((c) => c.slug === slug)?.name;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city } = await params;
  const name = cityName(city) ?? "Город";
  return { title: `${name}: новости, афиша, телефоны`, description: `Главное в городе ${name}: новости, события, предложения и горячие телефоны.` };
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });
const day = (iso: string) => {
  const d = new Date(iso);
  return { d: d.getDate(), m: d.toLocaleString("ru-RU", { month: "short" }).replace(".", "") };
};

const HOW_TEXT: Record<CityHow, string> = {
  geo: "Определено по геолокации с вашего согласия. Координаты не сохраняются.",
  ip: "Определено приблизительно по IP-адресу. Можно выбрать город вручную.",
  manual: "Город выбран вручную.",
};

export default async function CityPage({ params }: Props) {
  const { city } = await params;
  let data;
  try {
    data = await getCityData(city);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const c = await cookies();
  const how = (c.get("mg_city_how")?.value as CityHow | undefined) ?? null;
  const name = cityName(city) ?? city;
  const [top, ...restHot] = data.hot;
  const feed = data.news.items.filter((n) => n.id !== top?.id);
  const fed = data.phones.filter((p) => p.scope === "federal");
  const loc = data.phones.filter((p) => p.scope === "city");

  return (
    <>
      <Header citySlug={city} cityName={name} howText={how ? HOW_TEXT[how] : "Свой город можно найти в поиске или определить автоматически."} />
      <main className="wrap page">
        <div>
          {top ? (
            <div className="hot" id="hot">
              {top.imageUrl ? <img src={top.imageUrl} alt="" /> : <div style={{ aspectRatio: "16/9", borderRadius: 12, background: "var(--redbg)" }} />}
              <div>
                <span className="tag">Горячее</span>
                <h2><a href={`/news/${top.id}`}>{top.title}</a></h2>
                <p className="mut small">{top.sourceName} · {time(top.publishedAt)}</p>
                {restHot.slice(0, 2).map((n) => (
                  <p key={n.id} style={{ margin: "10px 0 0", fontWeight: 600 }}><a href={`/news/${n.id}`}>{n.title}</a></p>
                ))}
              </div>
            </div>
          ) : null}
          <h2 style={{ fontSize: 22, marginBottom: 4 }} id="news">Лента города</h2>
          <div className="feed">
            {feed.length === 0 && <p className="mut">Новостей пока нет.</p>}
            {feed.map((n) => (
              <article key={n.id}>
                <time dateTime={n.publishedAt}>{time(n.publishedAt)}</time>
                <a href={`/news/${n.id}`}>
                  <h3>{n.title}</h3>
                  <span className="mut small">{n.sourceName}</span>
                </a>
              </article>
            ))}
          </div>
        </div>
        <aside className="rail">
          <section aria-labelledby="offers">
            <h2 id="offers">Предложения города</h2>
            {data.offers.length === 0 && <p className="mut small">Пока нет предложений. <a href="/advertise">Разместить рекламу</a></p>}
            {data.offers.map((o) => (
              // Переход через API: считаем клик для отчёта в ОРД, к ссылке добавляется erid
              <a key={o.id} className="ad" href={o.link ? `${API}/offers/${o.id}/go` : undefined} rel="sponsored noopener" target="_blank">
                <b>{o.text}</b>
                <small>{o.advertiserLabel} · erid: {o.erid}</small>
              </a>
            ))}
          </section>
          <section aria-labelledby="events">
            <h2 id="events">Афиша</h2>
            {data.events.length === 0 && <p className="mut small">Событий пока нет.</p>}
            {data.events.slice(0, 6).map((e) => {
              const d = day(e.startsAt);
              return (
                <div className="ev" key={e.id}>
                  <div className="d">{d.d}<small>{d.m}</small></div>
                  <div>{e.title}{e.place ? <div className="mut small">{e.place}</div> : null}</div>
                </div>
              );
            })}
          </section>
          <section aria-labelledby="phones">
            <h2 id="phones">Горячие телефоны</h2>
            <div className="ph">
              <span className="h">Экстренные службы, единые для России</span>
              {fed.map((p) => (<div className="pr" key={p.number}><span>{p.name}</span><b><a href={`tel:${p.number}`}>{p.number}</a></b></div>))}
              <span className="h">Городские службы: {name}</span>
              {loc.length === 0 && <span className="mut small" style={{ gridColumn: "1/-1" }}>Скоро добавим</span>}
              {loc.map((p) => (<div className="pr" key={p.name + p.number}><span>{p.name}</span><b><a href={`tel:${p.number.replace(/[^\d+]/g, "")}`}>{p.number}</a></b></div>))}
            </div>
          </section>
        </aside>
      </main>
      <Footer />
      <GeoConsentBanner askedBefore={!!how} />
    </>
  );
}
