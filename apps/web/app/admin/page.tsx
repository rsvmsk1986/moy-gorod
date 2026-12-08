"use client";
import { useCallback, useEffect, useState } from "react";
import { CITIES, type Me } from "@moy-gorod/shared";
import { api, post, ApiError } from "@/lib/api";

type Tab = "queue" | "manual" | "events" | "ads" | "consents";
type QueueItem = { id: number; title: string; lead: string | null; sourceName: string; sourceUrl: string | null; aiScore: number | null; aiFlags: string[]; aiComment: string | null; city: { name: string } };
type Ev = { id: number; title: string; place: string | null; startsAt: string; organizer: string | null; contact: string | null; city: { name: string } };
type Ad = { id: number; text: string; erid: string | null; status: string; city: { name: string }; contract: { id: number; number: string; amountMonthly: string; advertiser: { name: string; inn: string } } };
type ConsentRow = { id: string; createdAt: string; who: string; channel: string; type: string; version: string; granted: boolean };

const FLAG: Record<string, string> = { clickbait: "кликбейт", unmarked_ad: "реклама без маркировки", profanity: "лексика", extremism: "экстремизм", personal_data: "персональные данные", fake: "недостоверность", other: "другое" };
const TYPE: Record<string, string> = { geo_active: "Геолокация", geo_background: "Геолокация (фон)", personal_data: "Персональные данные", push: "Уведомления" };
const rub = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 0 }) + " ₽";
const cityOptions = CITIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>);

export default function Admin() {
  const [me, setMe] = useState<Me | null>(null);
  const [tab, setTab] = useState<Tab>("queue");
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    api<Me>("/me").then((m) => (m.role === "user" ? setDenied(true) : setMe(m))).catch(() => setDenied(true));
  }, []);

  if (denied) return <main className="wrap" style={{ paddingBlock: 40 }}>Нет доступа. <a href="/">На главную</a></main>;
  if (!me) return <main className="wrap" style={{ paddingBlock: 40 }}>Загрузка…</main>;

  const can = (t: Tab) => me.role === "admin" || (t === "ads" ? me.role === "manager" : t === "consents" ? false : me.role === "moderator");
  const tabs: Array<[Tab, string]> = [["queue", "Новости на модерации"], ["manual", "Новая публикация"], ["events", "Афиша"], ["ads", "Реклама и сбор 3%"], ["consents", "Журнал согласий"]];

  return (
    <main className="wrap" style={{ paddingBlock: 24 }}>
      <p><a href="/">← На сайт</a></p>
      <h1 style={{ fontSize: 36 }}>Панель управления</h1>
      <div className="tabs" role="tablist">
        {tabs.filter(([t]) => can(t)).map(([t, l]) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{l}</button>)}
      </div>
      {tab === "queue" && <Queue />}
      {tab === "manual" && <Manual />}
      {tab === "events" && <Events />}
      {tab === "ads" && <Ads />}
      {tab === "consents" && <Consents />}
    </main>
  );
}

function Queue() {
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const load = useCallback(() => api<QueueItem[]>("/admin/news/queue").then(setItems), []);
  useEffect(() => { load(); }, [load]);
  if (!items) return <p>Загрузка…</p>;
  if (!items.length) return <p className="mut">Очередь пуста, всё проверено.</p>;
  const act = async (id: number, a: "publish" | "reject", extra: object = {}) => { await post(`/admin/news/${id}/${a}`, extra); load(); };
  return (
    <>
      <p className="small mut">Материалы собраны парсером. ИИ ставит предварительную оценку, решение за модератором. Сомнительное — сверху.</p>
      <div className="scroll"><table>
        <thead><tr><th>Город</th><th>Материал</th><th>Проверка ИИ</th><th>Действие</th></tr></thead>
        <tbody>{items.map((q) => {
          const ok = (q.aiScore ?? 0) >= 0.7 && q.aiFlags.length === 0;
          return (
            <tr key={q.id}>
              <td>{q.city.name}</td>
              <td><b>{q.title}</b>{q.lead && <div className="small">{q.lead}</div>}<div className="small mut">{q.sourceUrl ? <a href={q.sourceUrl} target="_blank" rel="noopener">{q.sourceName}</a> : q.sourceName}</div></td>
              <td><span className={`ai ${ok ? "ok" : "fl"}`}>{ok ? "Чисто" : "Флаг"} · {(q.aiScore ?? 0).toFixed(2)}</span><div className="small mut">{q.aiFlags.map((f) => FLAG[f] ?? f).join(", ") || q.aiComment}</div></td>
              <td><div className="row">
                <button className="pri" onClick={() => act(q.id, "publish")}>Опубликовать</button>
                <button onClick={() => act(q.id, "publish", { isHot: true, pushToCity: true })}>Горячее + пуш</button>
                <button onClick={() => act(q.id, "reject", { reason: "Модератор" })}>Отклонить</button>
              </div></td>
            </tr>
          );
        })}</tbody>
      </table></div>
    </>
  );
}

function Manual() {
  const [f, setF] = useState({ citySlug: "moskva", rubric: "Новости", title: "", lead: "", body: "", isHot: false });
  const [res, setRes] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  async function check() {
    const v = await post<{ ok: boolean; comment: string; flags: string[] }>("/admin/news/check", { title: f.title, body: f.body });
    setRes(v.ok ? "ИИ: нарушений не найдено" : `ИИ: ${v.flags.map((x) => FLAG[x] ?? x).join(", ") || v.comment}`);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await post("/admin/news", { ...f, lead: f.lead || undefined, body: f.body || undefined });
      setRes("Опубликовано");
      setF({ ...f, title: "", lead: "", body: "", isHot: false });
    } catch (err) {
      setRes(err instanceof ApiError ? err.message : "Ошибка");
    }
  }
  return (
    <form className="frm" onSubmit={submit}>
      <label>Город<select id="m-city" value={f.citySlug} onChange={set("citySlug")}>{cityOptions}</select></label>
      <label>Рубрика<select id="m-rubric" value={f.rubric} onChange={set("rubric")}>{["Новости", "Происшествия", "ЖКХ", "Транспорт", "Культура", "Спорт"].map((r) => <option key={r}>{r}</option>)}</select></label>
      <label className="full">Заголовок<input id="m-title" required minLength={5} maxLength={200} value={f.title} onChange={set("title")} /></label>
      <label className="full">Анонс<input id="m-lead" maxLength={500} value={f.lead} onChange={set("lead")} /></label>
      <label className="full">Текст<textarea id="m-body" rows={8} value={f.body} onChange={set("body")} /></label>
      <label className="chk full"><input id="m-hot" type="checkbox" checked={f.isHot} onChange={set("isHot")} /> <span>В «Горячее»</span></label>
      <div className="full row"><button className="pri">Опубликовать</button><button type="button" onClick={check} disabled={!f.title}>Проверить ИИ</button>{res && <span className="small" style={{ alignSelf: "center" }}>{res}</span>}</div>
    </form>
  );
}

function Events() {
  const [items, setItems] = useState<Ev[] | null>(null);
  const [f, setF] = useState({ citySlug: "moskva", title: "", place: "", startsAt: "", organizer: "", contact: "" });
  const load = useCallback(() => api<Ev[]>("/admin/events").then(setItems), []);
  useEffect(() => { load(); }, [load]);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    await post("/admin/events", { ...f, startsAt: new Date(f.startsAt).toISOString(), publish: false });
    setF({ ...f, title: "", place: "", startsAt: "", organizer: "", contact: "" });
    load();
  }
  const s = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <p className="small mut">Организатор связывается с администрацией, событие заносится сюда и проверяется перед публикацией.</p>
      <form className="frm" onSubmit={add}>
        <label>Город<select id="e-city" value={f.citySlug} onChange={s("citySlug")}>{cityOptions}</select></label>
        <label>Начало<input id="e-start" type="datetime-local" required value={f.startsAt} onChange={s("startsAt")} /></label>
        <label className="full">Название<input id="e-title" required value={f.title} onChange={s("title")} /></label>
        <label>Место<input id="e-place" value={f.place} onChange={s("place")} /></label>
        <label>Организатор<input id="e-org" value={f.organizer} onChange={s("organizer")} /></label>
        <label>Контакт организатора<input id="e-contact" value={f.contact} onChange={s("contact")} /></label>
        <div className="full"><button className="pri">Добавить на проверку</button></div>
      </form>
      {!items ? <p>Загрузка…</p> : !items.length ? <p className="mut">Новых событий нет.</p> : (
        <div className="scroll"><table>
          <thead><tr><th>Дата</th><th>Город</th><th>Событие</th><th>Действие</th></tr></thead>
          <tbody>{items.map((e) => (
            <tr key={e.id}>
              <td className="n">{new Date(e.startsAt).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
              <td>{e.city.name}</td>
              <td><b>{e.title}</b><div className="small mut">{[e.place, e.organizer, e.contact].filter(Boolean).join(" · ")}</div></td>
              <td><div className="row"><button className="pri" onClick={async () => { await post(`/admin/events/${e.id}/publish`, {}); load(); }}>В афишу</button><button onClick={async () => { await post(`/admin/events/${e.id}/reject`, {}); load(); }}>Отклонить</button></div></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}

function Ads() {
  const [data, setData] = useState<{ items: Ad[]; totals: { monthly: number; levy: number } } | null>(null);
  const today = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const plus30 = new Date(today.getTime() + 30 * 86400_000);
  const [f, setF] = useState({ name: "", inn: "", number: "", amount: "15000", citySlug: "moskva", text: "", link: "", from: iso(today), to: iso(plus30) });
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(() => api<typeof data>("/admin/ads").then(setData), []);
  useEffect(() => { load(); }, [load]);
  const s = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const { contract } = await post<{ contract: { id: number } }>("/admin/ads/contracts", {
        advertiser: { name: f.name, inn: f.inn }, number: f.number, signedAt: f.from, amountMonthly: Number(f.amount), startsAt: f.from, endsAt: f.to,
      });
      const c = await post<{ erid: string }>("/admin/ads/creatives", { contractId: contract.id, citySlug: f.citySlug, text: f.text, link: f.link || undefined, startsAt: f.from, endsAt: f.to });
      setMsg(`Размещено, erid ${c.erid}`);
      load();
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Ошибка");
    }
  }

  return (
    <>
      {data && (
        <div className="kpi">
          <div><span className="small mut">Креативов</span><b>{data.items.length}</b></div>
          <div><span className="small mut">Выручка в месяц</span><b>{rub(data.totals.monthly)}</b></div>
          <div><span className="small mut">Сбор 3% в бюджет</span><b>{rub(data.totals.levy)}</b></div>
        </div>
      )}
      <form className="frm" onSubmit={add}>
        <label>Рекламодатель<input id="a-name" required placeholder="ООО «Пример»" value={f.name} onChange={s("name")} /></label>
        <label>ИНН<input id="a-inn" required pattern="\d{10}|\d{12}" value={f.inn} onChange={s("inn")} /></label>
        <label>№ договора<input id="a-num" required value={f.number} onChange={s("number")} /></label>
        <label>Сумма в месяц без НДС, ₽<input id="a-sum" type="number" min="1" required value={f.amount} onChange={s("amount")} /></label>
        <label>Город<select id="a-city" value={f.citySlug} onChange={s("citySlug")}>{cityOptions}</select></label>
        <label>Показ с<input id="a-from" type="date" required value={f.from} onChange={s("from")} /></label>
        <label>по<input id="a-to" type="date" required value={f.to} onChange={s("to")} /></label>
        <label className="full">Текст предложения<input id="a-text" required maxLength={200} value={f.text} onChange={s("text")} /></label>
        <label className="full">Ссылка<input id="a-link" type="url" value={f.link} onChange={s("link")} /></label>
        <div className="full row"><button className="pri">Получить erid в ОРД и разместить</button>{msg && <span className="small" style={{ alignSelf: "center" }}>{msg}</span>}</div>
      </form>
      {data && (
        <div className="scroll"><table>
          <thead><tr><th>Рекламодатель</th><th>Город</th><th>Креатив</th><th>erid</th><th>Статус</th><th style={{ textAlign: "right" }}>В месяц</th><th style={{ textAlign: "right" }}>3%</th></tr></thead>
          <tbody>{data.items.map((a) => {
            const m = Number(a.contract.amountMonthly);
            return (
              <tr key={a.id}>
                <td>{a.contract.advertiser.name}<div className="small mut">ИНН {a.contract.advertiser.inn} · дог. {a.contract.number}</div></td>
                <td>{a.city.name}</td><td>{a.text}</td><td><code>{a.erid}</code></td>
                <td><button onClick={async () => { await post(`/admin/ads/creatives/${a.id}/status`, { status: a.status === "active" ? "paused" : "active" }); load(); }}>{a.status === "active" ? "Пауза" : "Включить"}</button></td>
                <td className="n">{rub(m)}</td><td className="n">{rub(m * 0.03)}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </>
  );
}

function Consents() {
  const [rows, setRows] = useState<ConsentRow[] | null>(null);
  useEffect(() => { api<ConsentRow[]>("/admin/consents").then(setRows); }, []);
  if (!rows) return <p>Загрузка…</p>;
  return (
    <>
      <p className="small mut">Только чтение. Кто, когда, через какой канал и какую редакцию текста видел. Отзыв — отдельной строкой.</p>
      <div className="scroll"><table>
        <thead><tr><th>Когда</th><th>Кто</th><th>Канал</th><th>Согласие</th><th>Редакция</th><th>Решение</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td className="n">{new Date(r.createdAt).toLocaleString("ru-RU")}</td><td>{r.who}</td><td>{r.channel}</td><td>{TYPE[r.type] ?? r.type}</td><td>{r.version}</td>
            <td><span className={`ai ${r.granted ? "ok" : "fl"}`}>{r.granted ? "дано" : "отказ / отзыв"}</span></td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  );
}
