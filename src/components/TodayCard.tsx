import { useEffect, useMemo, useState } from 'react';
import type { Item } from '../types';
import { dayKey, hasChoice, sortBySlot, todaysOutfit } from '../lib/outfits';
import { dressFor, temp, todaysWeather, weatherAvailable, type Place, type Weather } from '../lib/weather';
import { OutfitBoard } from './OutfitBoard';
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

export function TodayCard({ wardrobe, wornToday, planned, place, onWear, onOpen, logged: loggedItems, onUndo }: Props) {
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

  const more = hasChoice(wardrobe) || usePlan;
  const another = (step: 1 | -1) => {
    setPinned(null);
    setOffset(Math.max(0, offset + step));
  };

  return (
    <section className="today">
      <OutfitBoard stage cheer={logged} items={items} onPiece={onOpen} onNext={logged || !more ? undefined : another} />
      <div className="look-foot">
        <span>
          <b aria-live="polite">{title}</b>
          {weather ? `${temp(weather.high)}, ${weather.label.toLowerCase()}` : DATE.format(new Date())}
        </span>
        {logged ? (
          onUndo && (
            <button className="inline-link" onClick={onUndo}>
              Undo
            </button>
          )
        ) : (
          <>
            {more && (
              <button className="icon-btn" aria-label="Show another outfit" title="Another" onClick={() => another(1)}>
                <Icon name="shuffle" size={19} />
              </button>
            )}
            <button
              className="btn primary"
              onClick={() => {
                const ids = items.map((i) => i.id);
                setPinned(ids);
                onWear(ids);
              }}
            >
              Wear this
            </button>
          </>
        )}
      </div>
    </section>
  );
}
