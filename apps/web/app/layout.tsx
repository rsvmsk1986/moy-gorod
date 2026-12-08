import type { Metadata } from "next";
// Шрифт отдаём со своего сервера: сборка не зависит от Google Fonts,
// а IP посетителей не уходит третьим лицам
import "@fontsource/golos-text/cyrillic-400.css";
import "@fontsource/golos-text/cyrillic-600.css";
import "@fontsource/golos-text/cyrillic-800.css";
import "@fontsource/golos-text/latin-400.css";
import "@fontsource/golos-text/latin-600.css";
import "@fontsource/golos-text/latin-800.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Мой город", template: "%s — Мой город" },
  description: "Новости, афиша, предложения и полезные телефоны вашего города",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
