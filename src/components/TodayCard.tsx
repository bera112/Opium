import { useEffect, useMemo, useState } from 'react';
import type { Item } from '../types';
import { currentSeason, dayKey, scoreOutfit, sortBySlot, todaysOutfit } from '../lib/outfits';
import { dressFor, temp, todaysWeather, weatherAvailable, type Place, type Weather } from '../lib/weather';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';

interface Props {
  wardrobe: Item[];
  wornToday?: string;
  /** An outfit planned for today in the Planner, if any. */
  planned?: Item[];
  place?: Place;
  onWear: (ids: string[]) => void;
  onTryOn: (items: Item[]) => void;
  onOpen: (item: Item) => void;
  /** Pieces already logged for today: shown as-is, so the card always matches the log. */
  logged?: Item[];
  onUndo?: () => void;
}

const DATE = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

export function TodayCard({ wardrobe, wornToday, planned, place, onWear, onTryOn, onOpen, logged: loggedItems, onUndo }: Props) {
  const [offset, setOffset] = useState(0);
  const [weather, setWeather] = useState<Weather | null>(null);

  useEffect(() => {
    let live = true;
    setWeather(null);
    if (place && weatherAvailable) {
      todaysWeather(place)
        .then((w) => {
          if (live) setWeather(w);
        })
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [place]);

  const dress = weather ? dressFor(weather) : undefined;
  const suggested = useMemo(() => todaysOutfit(wardrobe, offset, dress), [wardrobe, offset, dress?.season, dress?.needsLayer, dress?.wet]); // eslint-disable-line react-hooks/exhaustive-deps
  const logged = wornToday === dayKey() && !!loggedItems?.length;
  const usePlan = !logged && !!planned?.length && offset === 0;
  const items = logged ? sortBySlot(loggedItems!) : usePlan ? sortBySlot(planned!) : suggested?.items;
  if (!items?.length) return null;
  const title = logged ? 'Wearing today' : usePlan ? 'Planned for today' : 'Today';
  const score = Math.round(scoreOutfit(items, dress?.season ?? currentSeason()).score * 100);

  return (
    <section className="today">
      <div className="today-top">
        <span className="eyebrow">{title}</span>
        <span className="muted">
          {DATE.format(new Date())}
          {weather && ` · ${temp(weather.high)} ${weather.label.toLowerCase()}`}
        </span>
      </div>
      <div className="today-pieces">
        {items.map((i) => (
          <button key={i.id} className="today-piece" onClick={() => onOpen(i)} aria-label={i.name}>
            <ItemArt item={i} />
          </button>
        ))}
      </div>
      <div className="today-actions">
        {logged ? (
          <>
            <span className="muted" role="status">
              <Icon name="check" size={15} /> Logged
            </span>
            {onUndo && (
              <button className="text-btn" onClick={onUndo}>
                Undo
              </button>
            )}
          </>
        ) : (
          <>
            <button className="pill solid" onClick={() => onWear(items.map((i) => i.id))}>
              Wear this
            </button>
            <button className="pill" onClick={() => onTryOn(items)}>
              Style it
            </button>
            <button className="pill" onClick={() => setOffset(offset + 1)}>
              Another
            </button>
          </>
        )}
        <span className="today-score muted" title="Match score">{score}</span>
      </div>
      {dress && <p className="muted tiny today-tip">{dress.tip}</p>}
    </section>
  );
}
