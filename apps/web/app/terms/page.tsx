export const metadata = { title: "Пользовательское соглашение" };

export default function Terms() {
  return (
    <main className="wrap" style={{ paddingBlock: 40, maxWidth: 760 }}>
      <p><a href="/">← На главную</a></p>
      <h1 style={{ fontSize: 36, marginBottom: 12 }}>Пользовательское соглашение</h1>
      <p className="mut">Текст готовится юристом проекта. Согласия на обработку персональных данных и геоданных в это соглашение не входят и даются отдельно.</p>
    </main>
  );
}
