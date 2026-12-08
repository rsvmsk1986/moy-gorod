import { test } from "node:test";
import assert from "node:assert/strict";
import { CITIES } from "./cities";
import { detectCity, distanceKm, searchCities, shouldSuggestSwitch } from "./geo";

test("центр Казани → Казань, inside", () => {
  const r = detectCity(55.79, 49.12, CITIES);
  assert.equal(r?.city.name, "Казань");
  assert.equal(r?.match, "inside");
});

test("Химки → Москва (пригород берёт ближайший крупный город)", () => {
  const r = detectCity(55.889, 37.445, CITIES);
  assert.equal(r?.city.name, "Москва");
});

test("Адлер → Сочи", () => {
  const r = detectCity(43.43, 39.92, CITIES);
  assert.equal(r?.city.name, "Сочи");
});

test("середина тайги → null, просим выбрать вручную", () => {
  assert.equal(detectCity(64.0, 100.0, CITIES), null);
});

test("мусорные координаты → null", () => {
  assert.equal(detectCity(Number.NaN, 10, CITIES), null);
  assert.equal(detectCity(120, 10, CITIES), null);
});

test("Москва—Петербург ≈ 634 км", () => {
  const d = distanceKm(55.7558, 37.6173, 59.9343, 30.3351);
  assert.ok(Math.abs(d - 634) < 5, String(d));
});

test("поиск: начало слова, ё = е", () => {
  assert.equal(searchCities("самар", CITIES)[0].name, "Самара");
  assert.equal(searchCities("новгор", CITIES)[0].name, "Нижний Новгород");
  assert.equal(searchCities("", CITIES).length, 0);
});

test("переключение предлагаем только при смене города", () => {
  const r = detectCity(53.2, 50.11, CITIES);
  assert.equal(shouldSuggestSwitch("samara", r), false);
  assert.equal(shouldSuggestSwitch("moskva", r), true);
});
