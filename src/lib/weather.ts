import type { Season } from '../types';
import { dayKey } from './outfits';
import { IS_ARTIFACT } from './platform';

/**
 * Today's weather for the daily outfit, from Open-Meteo (free, no API key, no account).
 * Only a city name is used, never the device location. Not available in the artifact,
 * which can't reach outside websites.
 */

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

export interface Weather {
  high: number;
  low: number;
  /** WMO weather code. */
  code: number;
  rainChance: number;
  label: string;
}

export const weatherAvailable = !IS_ARTIFACT;

const LABELS: [number[], string][] = [
  [[0], 'Clear'],
  [[1, 2], 'Partly cloudy'],
  [[3], 'Cloudy'],
  [[45, 48], 'Fog'],
  [[51, 53, 55, 56, 57], 'Drizzle'],
  [[61, 63, 65, 66, 67, 80, 81, 82], 'Rain'],
  [[71, 73, 75, 77, 85, 86], 'Snow'],
  [[95, 96, 99], 'Thunderstorms'],
];

const label = (code: number) => LABELS.find(([codes]) => codes.includes(code))?.[1] ?? 'Mixed';

export async function findPlace(query: string): Promise<Place[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Couldn’t look that place up.');
  const data = (await res.json()) as { results?: { name: string; country?: string; admin1?: string; latitude: number; longitude: number }[] };
  return (data.results ?? []).map((r) => ({
    name: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

const CACHE = 'hanger.weather';

/** The coming week, by day ("2026-12-27"). */
export type Forecast = Record<string, Weather>;

/** Today and the six days after, cached for the day so the app doesn't refetch on every screen. */
export async function forecastFor(place: Place): Promise<Forecast> {
  const day = new Date().toDateString();
  const key = `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`;
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE) ?? 'null');
    if (cached?.day === day && cached?.key === key && cached.week) return cached.week as Forecast;
  } catch {
    /* ignore */
  }
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7';
  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather unavailable');
  const d = (await res.json()).daily;
  const now = new Date();
  const week: Forecast = {};
  for (let n = 0; n < d.weather_code.length; n++) {
    if (d.temperature_2m_max[n] == null || d.temperature_2m_min[n] == null) continue;
    week[dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n))] = {
      high: Math.round(d.temperature_2m_max[n]),
      low: Math.round(d.temperature_2m_min[n]),
      code: d.weather_code[n],
      rainChance: d.precipitation_probability_max?.[n] ?? 0,
      label: label(d.weather_code[n]),
    };
  }
  try {
    localStorage.setItem(CACHE, JSON.stringify({ day, key, week }));
  } catch {
    /* ignore */
  }
  return week;
}

/** Just today's. */
export async function todaysWeather(place: Place): Promise<Weather> {
  const w = (await forecastFor(place))[dayKey()];
  if (!w) throw new Error('Weather unavailable');
  return w;
}

/** What the weather means for clothes. */
export function dressFor(w: Weather): { season: Season; needsLayer: boolean; wet: boolean; tip: string } {
  const t = (w.high + w.low) / 2;
  const season: Season = t >= 22 ? 'summer' : t >= 14 ? 'spring' : t >= 7 ? 'fall' : 'winter';
  const wet = w.rainChance >= 50 || /Rain|Drizzle|Snow|Thunder/.test(w.label);
  const needsLayer = w.low < 14 || wet;
  const tip = wet ? 'Bring a layer, rain is likely' : w.high >= 26 ? 'Keep it light' : needsLayer ? 'Cool morning, take a layer' : 'Easy weather';
  return { season, needsLayer, wet, tip };
}

const FEELS: Record<string, string> = { Clear: 'clear', 'Partly cloudy': 'partly cloudy', Cloudy: 'cloudy', Fog: 'foggy', Drizzle: 'drizzly', Rain: 'rainy', Snow: 'snowy', Thunderstorms: 'stormy' };
/** "41° and rainy". */
export const inWords = (w: Weather) => `${temp(w.high)}${FEELS[w.label] ? ` and ${FEELS[w.label]}` : ''}`;

/** "45°, rain". */
export const inShort = (w: Weather) => `${temp(w.high)}, ${w.label.toLowerCase()}`;

/** Celsius or Fahrenheit by the device's region. */
export function temp(c: number): string {
  const us = /^en-US|^en-LR|^my/.test(navigator.language);
  return us ? `${Math.round((c * 9) / 5 + 32)}°` : `${c}°`;
}
