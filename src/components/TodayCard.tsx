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
  onSetupWeather: () => void;
  /** Pieces already logged for today: shown as-is, so the card always matches the log. */
  logged?: Item[];
  /** What's planned for tomorrow, if anything. */
  tomorrow?: Item[];
  onPlanTomorrow: () => void;
  onUndo?: () => void;
}

const DATE = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

export function TodayCard({ wardrobe, wornToday, planned, place, onWear, onTryOn, onOpen, onSetupWeather, logged: loggedItems, tomorrow, onPlanTomorrow, onUndo }: Props) {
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
  const reasons = logged || usePlan ? scoreOutfit(items, dress?.season ?? currentSeason()).reasons : suggested!.reasons;
  const title = logged ? 'You’re wearing' : usePlan ? 'Your planned outfit' : 'Today’s outfit';

  return (
    <section className="today">
      <div className="today-text">
        <h2>{title}</h2>
        <p className="weather">
          <span>{DATE.format(new Date())}</span>
          {weather && (
            <>
              <b>{temp(weather.high)}</b>
              <span>
                {weather.label}, low {temp(weather.low)}
                {dress && `. ${dress.tip}`}
              </span>
            </>
          )}
        </p>
        {!weather && weatherAvailable && !place && (
          <button className="link small" onClick={onSetupWeather}>
            Add your city for weather-aware outfits
          </button>
        )}
        <p className="today-why">{reasons.slice(0, 2).join(' · ')}</p>
        <div className="actions">
          {logged ? (
            <>
              <span className="logged-pill" role="status">
                <Icon name="check" size={16} /> Logged for today
              </span>
              {onUndo && (
                <button className="btn ghost" onClick={onUndo}>
                  <Icon name="undo" size={16} /> Undo
                </button>
              )}
            </>
          ) : (
            <>
              <button className="btn primary" onClick={() => onWear(items.map((i) => i.id))}>
                Wearing it today
              </button>
              <button className="btn ghost" onClick={() => onTryOn(items)}>
                Try on
              </button>
              <button className="btn ghost" onClick={() => setOffset(offset + 1)} title="Show another outfit">
                <Icon name="shuffle" size={16} /> Another
              </button>
            </>
          )}
        </div>
        <button className="tomorrow" onClick={onPlanTomorrow}>
          <Icon name="calendar" size={16} />
          {tomorrow?.length ? (
            <span>
              <b>Tomorrow:</b> {tomorrow.map((i) => i.name).join(', ')}
            </span>
          ) : (
            <span>Plan tomorrow’s outfit</span>
          )}
          <Icon name="arrowRight" size={15} />
        </button>
      </div>
      <div className={`today-pieces n${items.length}`}>
        {items.map((i) => (
          <button key={i.id} className="today-piece" onClick={() => onOpen(i)} title={i.name} aria-label={i.name}>
            <ItemArt item={i} />
            <span>{i.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
