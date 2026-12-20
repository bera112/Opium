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
  /** The outfit you tapped Wear on: kept on screen after Undo instead of re-ranking. */
  const [pinned, setPinned] = useState<string[] | null>(null);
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
  const pinnedItems = pinned?.map((id) => wardrobe.find((w) => w.id === id)).filter((i): i is Item => !!i);
  const items = logged
    ? sortBySlot(loggedItems!)
    : pinnedItems?.length
      ? sortBySlot(pinnedItems)
      : usePlan
        ? sortBySlot(planned!)
        : suggested?.items;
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
          <span className="today-score" title="How well these pieces go together">
            {' · '}
            {score}% match
          </span>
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
            <button className="pill solid" onClick={() => {
                const ids = items.map((i) => i.id);
                setPinned(ids);
                onWear(ids);
              }}>
              Wear this
            </button>
            <button className="pill" onClick={() => onTryOn(items)}>
              Style it
            </button>
            <button className="pill" onClick={() => {
                setPinned(null);
                setOffset(offset + 1);
              }}>
              Another
            </button>
          </>
        )}

      </div>
      {dress && <p className="muted tiny today-tip">{dress.tip}</p>}
    </section>
  );
}
