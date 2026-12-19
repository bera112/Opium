import { price, total } from '../lib/money';
import { useEffect, useMemo, useState } from 'react';
import type { BodyProfile, Category, Item } from '../types';
import { CATEGORY_LABEL } from '../types';
import { composeOutfit, drawAvatar, garmentImageForAI, preparePhoto, type Body } from '../lib/tryon';
import { aiTryOn, NotConfigured } from '../lib/ai';
import { processPhoto } from '../lib/image';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';
import { FilePick } from './FilePick';
import { IS_ARTIFACT } from '../lib/platform';
import { saveImage } from '../lib/share';

const SKINS: [string, string][] = [
  ['#f1d3bd', 'Very light'],
  ['#e0b394', 'Light'],
  ['#c99a76', 'Medium'],
  ['#a87452', 'Tan'],
  ['#7d5236', 'Brown'],
  ['#55372a', 'Deep brown'],
];
const SWAP_ORDER: Category[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];

interface Props {
  initial: Item[];
  candidates: Item[];
  owned: Set<string>;
  body: BodyProfile;
  aiAvailable: boolean;
  onBody: (b: Partial<BodyProfile>) => void;
}

/** On iPhone (and the iOS app) use the share sheet so it can go to Photos; elsewhere download. */
export function TryOn({ initial, candidates, owned, body, aiAvailable, onBody }: Props) {
  const [items, setItems] = useState<Item[]>(initial);
  const [mode, setMode] = useState<'photo' | 'avatar'>(body.photo ? 'photo' : 'avatar');
  const [result, setResult] = useState<string>();
  const [note, setNote] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [swapCat, setSwapCat] = useState<Category | null>(null);
  const [ai, setAi] = useState<{ state: 'idle' | 'busy' | 'done' | 'error'; image?: string; message?: string }>({ state: 'idle' });
  const [base, setBase] = useState<{ canvas: HTMLCanvasElement; body: Body } | null>(null);

  // Prepare the base (photo with detected pose, or the avatar).
  useEffect(() => {
    let live = true;
    setError(undefined);
    if (mode === 'avatar') {
      setBase(drawAvatar(body));
      return;
    }
    if (!body.photo) {
      setBase(null);
      return;
    }
    setBusy(true);
    preparePhoto(body.photo)
      .then((b) => live && setBase(b))
      .catch((e: Error) => live && (setBase(null), setError(e.message)))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [mode, body]);

  // Re-dress whenever the outfit or base changes.
  useEffect(() => {
    if (!base) {
      setResult(undefined);
      return;
    }
    let live = true;
    setBusy(true);
    composeOutfit(base.canvas, base.body, items)
      .then(({ canvas, usedIllustrations }) => {
        if (!live) return;
        setResult(canvas.toDataURL('image/jpeg', 0.9));
        setNote(usedIllustrations ? 'Some pieces have no cut-out photo, so their illustration is shown.' : undefined);
      })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [base, items]);

  useEffect(() => {
    setAi({ state: 'idle' });
  }, [items, body.photo]);

  const swapOptions = useMemo(() => (swapCat ? candidates.filter((c) => c.category === swapCat) : []), [swapCat, candidates]);
  // Only offer one-pieces to people who own or want one.
  const hasOnePieces = useMemo(() => candidates.some((c) => c.category === 'dress' && (owned.has(c.id) || !c.id.startsWith('shop-'))), [candidates, owned]);

  const swap = (item: Item) => {
    let next = items.filter((i) => i.category !== item.category);
    if (item.category === 'dress') next = next.filter((i) => i.category !== 'top' && i.category !== 'bottom');
    if (item.category === 'top' || item.category === 'bottom') next = next.filter((i) => i.category !== 'dress');
    setItems([...next, item]);
  };
  const remove = (c: Category) => setItems(items.filter((i) => i.category !== c));

  // Dress the figure in a random outfit from the closet (or everything on offer if the closet is empty).
  const closet = useMemo(() => {
    const mine = candidates.filter((c) => owned.has(c.id));
    return mine.length >= 3 ? mine : candidates;
  }, [candidates, owned]);
  const shuffle = () => {
    const pick = (c: Category) => {
      const opts = closet.filter((i) => i.category === c && !items.some((w) => w.id === i.id));
      const all = opts.length ? opts : closet.filter((i) => i.category === c);
      return all[Math.floor(Math.random() * all.length)];
    };
    const next = [pick('top'), pick('bottom'), pick('shoes')];
    if (Math.random() < 0.5) next.push(pick('outerwear'));
    if (Math.random() < 0.35) next.push(pick('accessory'));
    const chosen = next.filter((i): i is Item => !!i);
    if (chosen.length) setItems(chosen);
  };

  async function onPhoto(file?: File) {
    if (!file) return;
    const { dataUrl } = await processPhoto(file, IS_ARTIFACT ? 900 : 1100);
    onBody({ photo: dataUrl });
    setMode('photo');
  }

  async function runAi() {
    if (!body.photo) return;
    setAi({ state: 'busy' });
    try {
      const order: Category[] = ['dress', 'top', 'outerwear', 'bottom'];
      const garments = [];
      for (const c of order) {
        const it = items.find((i) => i.category === c);
        if (!it) continue;
        garments.push({ image: await garmentImageForAI(it), category: c === 'bottom' ? ('bottoms' as const) : c === 'dress' ? ('one-pieces' as const) : ('tops' as const) });
      }
      if (!garments.length) throw new Error('Add a top, bottom or dress to try on.');
      const res = await aiTryOn(body.photo, garments.slice(0, 3));
      setAi({ state: 'done', image: res.image });
    } catch (e) {
      setAi({ state: 'error', message: e instanceof NotConfigured ? 'Photoreal try-on isn’t available in this version yet.' : (e as Error).message });
    }
  }

  const cost = total(items.filter((i) => !owned.has(i.id)));

  return (
    <div className="tryon">
      <div className={`tryon-stage ${mode}`}>
        {result ? (
          <img src={result} alt={mode === 'avatar' ? `Avatar wearing ${items.map((i) => i.name).join(', ')}` : `You wearing ${items.map((i) => i.name).join(', ')}`} />
        ) : (
          <div className="tryon-empty">
            {busy ? (
              'Getting ready…'
            ) : mode === 'photo' ? (
              <>
                <Icon name="person" size={40} />
                <p>{error ? 'That photo didn’t work. Try another one: head to toe, facing the camera.' : 'Add a full-body photo to see the clothes on you.'}</p>
                <button className="btn ghost small" onClick={() => setMode('avatar')}>
                  Use the avatar instead
                </button>
              </>
            ) : (
              ''
            )}
          </div>
        )}
        {busy && result && <div className="tryon-busy">Dressing…</div>}
        {result && (
          <button className="stage-btn" onClick={shuffle} aria-label="Try a random outfit from your closet">
            <Icon name="shuffle" size={16} /> Shuffle
          </button>
        )}
        {ai.state === 'done' && ai.image && (
          <figure className="tryon-ai">
            <img src={ai.image} alt="AI photoreal try-on" />
            <figcaption>AI photoreal</figcaption>
          </figure>
        )}
      </div>

      <div className="tryon-side">
        <h2>Virtual try-on</h2>
        <div className="seg">
          <button className={mode === 'photo' ? 'on' : ''} onClick={() => setMode('photo')}>
            <Icon name="person" size={15} /> On me
          </button>
          <button className={mode === 'avatar' ? 'on' : ''} onClick={() => setMode('avatar')}>
            Avatar
          </button>
        </div>

        {mode === 'photo' ? (
          <div className="field">
            <FilePick className="btn ghost small" accept="image/*" onFiles={(f) => onPhoto(f[0])}>
              <Icon name="camera" size={15} /> {body.photo ? 'Change my photo' : 'Add a full-body photo'}
            </FilePick>
            <p className="muted tiny">Stand facing the camera, head to toe, plain background. Your photo stays on this device.</p>
          </div>
        ) : (
          <div className="field">
            <span className="field-label">Skin tone</span>
            <div className="swatches" role="group" aria-label="Skin tone">
              {SKINS.map(([hex, name]) => (
                <button key={hex} className={`swatch ${body.skin === hex ? 'on' : ''}`} style={{ background: hex }} aria-label={`${name} skin`} title={name} aria-pressed={body.skin === hex} onClick={() => onBody({ skin: hex })} />
              ))}
            </div>
            <span className="field-label">Body</span>
            <div className="chips" role="group" aria-label="Build">
              {(['slim', 'regular', 'broad'] as const).map((b) => (
                <button key={b} className={`chip ${body.build === b ? 'on' : ''}`} aria-pressed={body.build === b} onClick={() => onBody({ build: b })}>
                  {b}
                </button>
              ))}
            </div>
            <div className="chips" role="group" aria-label="Figure">
              {(['straight', 'curvy'] as const).map((f) => (
                <button key={f} className={`chip ${(body.figure ?? 'straight') === f ? 'on' : ''}`} aria-pressed={(body.figure ?? 'straight') === f} onClick={() => onBody({ figure: f })}>
                  {f}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <p className="error">{error}</p>}
        {note && !error && <p className="muted tiny">{note}</p>}

        <h3>Wearing {cost && <span className="buy-note">{cost} to buy</span>}</h3>
        <div className="wearing">
          {SWAP_ORDER.map((c) => {
            const it = items.find((i) => i.category === c);
            if (!it && (c === 'dress' || (c === 'top' && items.some((i) => i.category === 'dress')) || (c === 'bottom' && items.some((i) => i.category === 'dress')))) return null;
            return (
              <div key={c} className={`wear-slot ${swapCat === c ? 'on' : ''}`}>
                <button className="wear-main" onClick={() => setSwapCat(swapCat === c ? null : c)} aria-expanded={swapCat === c} aria-label={it ? `Change ${it.name}` : `Add ${CATEGORY_LABEL[c].toLowerCase()}`}>
                  {it ? (
                    <ItemArt item={it} className="mini" />
                  ) : (
                    <span className="mini add">
                      <Icon name="plus" size={18} />
                    </span>
                  )}
                  <span className={it ? '' : 'muted'}>{it ? it.name : `Add ${CATEGORY_LABEL[c].toLowerCase()}`}</span>
                </button>
                {it && (
                  <button className="link small" onClick={() => remove(c)} aria-label={`Take off ${it.name}`}>
                    Take off
                  </button>
                )}
              </div>
            );
          })}
          {!items.some((i) => i.category === 'dress') && hasOnePieces && (
            <button className="link small" onClick={() => setSwapCat(swapCat === 'dress' ? null : 'dress')}>
              Swap in a dress or jumpsuit
            </button>
          )}
        </div>

        {swapCat && (
          <div className="swap-strip">
            {swapOptions.map((o) => (
              <button key={o.id} className={`strip-item ${items.some((i) => i.id === o.id) ? 'on' : ''}`} aria-label={`Wear ${o.name}`} aria-pressed={items.some((i) => i.id === o.id)} title={`${o.name}${owned.has(o.id) ? '' : o.price ? ` · ${price(o)}` : ''}`} onClick={() => swap(o)}>
                <ItemArt item={o} className="mini" />
                {!owned.has(o.id) && <span className="strip-price">{o.price ? price(o) : 'shop'}</span>}
              </button>
            ))}
          </div>
        )}

        <div className="actions">
          {result && (
            <button className="btn ghost small" onClick={() => saveImage(ai.image ?? result, 'hanger-try-on.jpg', 'My Hanger try-on')}>
              <Icon name="share" size={15} /> {!IS_ARTIFACT && typeof navigator.share === 'function' ? 'Share' : 'Save image'}
            </button>
          )}
          {mode === 'photo' && body.photo && (
            <button className="btn primary small" onClick={runAi} disabled={ai.state === 'busy' || !aiAvailable} title={aiAvailable ? '' : 'Not available in this version'}>
              <Icon name="sparkle" size={15} />
              {ai.state === 'busy' ? 'Rendering, about 30s' : 'Photoreal AI try-on'}
            </button>
          )}
        </div>
        {mode === 'photo' && body.photo && !aiAvailable && !IS_ARTIFACT && <p className="muted tiny">Photoreal AI try-on isn’t available in this version yet.</p>}
        {ai.state === 'error' && <p className="error">{ai.message}</p>}
        {mode === 'photo' && body.photo && aiAvailable && <p className="muted tiny">AI try-on sends your photo and the garment images to the try-on service.</p>}
      </div>
    </div>
  );
}
