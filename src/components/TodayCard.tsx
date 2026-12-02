import { useEffect, useMemo, useState } from 'react';
import type { Item } from '../types';
import { dayKey, scoreOutfit, sortBySlot, todaysOutfit } from '../lib/outfits';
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
}

const DATE = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

export function TodayCard({ wardrobe, wornToday, planned, place, onWear, onTryOn, onOpen, onSetupWeather }: Props) {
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
  const usePlan = !!planned?.length && offset === 0;
  const items = usePlan ? sortBySlot(planned!) : suggested?.items;
  if (!items?.length) return null;
  const reasons = usePlan ? scoreOutfit(planned!).reasons : suggested!.reasons;
  const logged = wornToday === dayKey();

  return (
    <section className="today">
      <div className="today-text">
        <h2>{usePlan ? 'Your planned outfit' : 'Today’s outfit'}</h2>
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
          <button className="btn primary" disabled={logged} onClick={() => onWear(items.map((i) => i.id))}>
            {logged ? (
              <>
                <Icon name="check" size={16} /> Logged for today
              </>
            ) : (
              'Wearing it today'
            )}
          </button>
          <button className="btn ghost" onClick={() => onTryOn(items)}>
            Try on
          </button>
          <button className="btn ghost" onClick={() => setOffset(offset + 1)} aria-label="Show another outfit">
            <Icon name="shuffle" size={16} /> <span className="hide-sm">Another</span>
          </button>
        </div>
      </div>
      <div className={`today-pieces n${items.length}`}>
        {items.map((i) => (
          <button key={i.id} className="today-piece" onClick={() => onOpen(i)} title={i.name}>
            <ItemArt item={i} />
            <span>{i.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
