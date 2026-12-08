/**
 * Стартовый справочник городов. Полный список (все города России, ~1100)
 * загружается в таблицу City скриптом apps/api/prisma/import-cities.ts
 * из открытого набора данных; этот массив нужен для сидов, тестов и офлайн-режима приложения.
 * Население — округлённо, тыс. человек (для выбора «крупного» города).
 */
export interface CityRef {
  slug: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
  populationK: number;
  /** Часовой пояс IANA — для времени публикаций и пушей */
  tz: string;
}

export const CITIES: CityRef[] = [
  { slug: "moskva", name: "Москва", region: "Москва", lat: 55.7558, lon: 37.6173, populationK: 13100, tz: "Europe/Moscow" },
  { slug: "sankt-peterburg", name: "Санкт-Петербург", region: "Санкт-Петербург", lat: 59.9343, lon: 30.3351, populationK: 5600, tz: "Europe/Moscow" },
  { slug: "novosibirsk", name: "Новосибирск", region: "Новосибирская область", lat: 55.0084, lon: 82.9357, populationK: 1630, tz: "Asia/Novosibirsk" },
  { slug: "ekaterinburg", name: "Екатеринбург", region: "Свердловская область", lat: 56.8389, lon: 60.6057, populationK: 1540, tz: "Asia/Yekaterinburg" },
  { slug: "kazan", name: "Казань", region: "Республика Татарстан", lat: 55.7961, lon: 49.1064, populationK: 1320, tz: "Europe/Moscow" },
  { slug: "nizhniy-novgorod", name: "Нижний Новгород", region: "Нижегородская область", lat: 56.3269, lon: 44.0059, populationK: 1200, tz: "Europe/Moscow" },
  { slug: "chelyabinsk", name: "Челябинск", region: "Челябинская область", lat: 55.1644, lon: 61.4368, populationK: 1180, tz: "Asia/Yekaterinburg" },
  { slug: "krasnoyarsk", name: "Красноярск", region: "Красноярский край", lat: 56.0153, lon: 92.8932, populationK: 1200, tz: "Asia/Krasnoyarsk" },
  { slug: "samara", name: "Самара", region: "Самарская область", lat: 53.1959, lon: 50.1002, populationK: 1160, tz: "Europe/Samara" },
  { slug: "ufa", name: "Уфа", region: "Республика Башкортостан", lat: 54.7388, lon: 55.9721, populationK: 1160, tz: "Asia/Yekaterinburg" },
  { slug: "rostov-na-donu", name: "Ростов-на-Дону", region: "Ростовская область", lat: 47.2357, lon: 39.7015, populationK: 1140, tz: "Europe/Moscow" },
  { slug: "krasnodar", name: "Краснодар", region: "Краснодарский край", lat: 45.0355, lon: 38.9753, populationK: 1150, tz: "Europe/Moscow" },
  { slug: "omsk", name: "Омск", region: "Омская область", lat: 54.9885, lon: 73.3242, populationK: 1100, tz: "Asia/Omsk" },
  { slug: "voronezh", name: "Воронеж", region: "Воронежская область", lat: 51.672, lon: 39.1843, populationK: 1050, tz: "Europe/Moscow" },
  { slug: "perm", name: "Пермь", region: "Пермский край", lat: 58.0105, lon: 56.2502, populationK: 1030, tz: "Asia/Yekaterinburg" },
  { slug: "volgograd", name: "Волгоград", region: "Волгоградская область", lat: 48.708, lon: 44.5133, populationK: 1000, tz: "Europe/Volgograd" },
  { slug: "tyumen", name: "Тюмень", region: "Тюменская область", lat: 57.153, lon: 65.5343, populationK: 850, tz: "Asia/Yekaterinburg" },
  { slug: "yaroslavl", name: "Ярославль", region: "Ярославская область", lat: 57.6261, lon: 39.8845, populationK: 570, tz: "Europe/Moscow" },
  { slug: "tula", name: "Тула", region: "Тульская область", lat: 54.1931, lon: 37.6173, populationK: 470, tz: "Europe/Moscow" },
  { slug: "kaliningrad", name: "Калининград", region: "Калининградская область", lat: 54.7104, lon: 20.4522, populationK: 490, tz: "Europe/Kaliningrad" },
  { slug: "sochi", name: "Сочи", region: "Краснодарский край", lat: 43.5855, lon: 39.7231, populationK: 450, tz: "Europe/Moscow" },
  { slug: "vladivostok", name: "Владивосток", region: "Приморский край", lat: 43.1155, lon: 131.8855, populationK: 600, tz: "Asia/Vladivostok" },
];
