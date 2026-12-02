import { price, total } from '../lib/money';
import { useEffect, useMemo, useState } from 'react';
import type { BodyProfile, Category, Item } from '../types';
import { CATEGORY_LABEL } from '../types';
import { composeOutfit, drawAvatar, garmentImageForAI, preparePhoto, type Body } from '../lib/tryon';
import { aiTryOn, NotConfigured } from '../lib/ai';
import { processPhoto } from '../lib/image';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';
import { capability, dataUrlToBlob, IS_ARTIFACT } from '../lib/platform';

const SKINS = ['#f1d3bd', '#e0b394', '#c99a76', '#a87452', '#7d5236', '#55372a'];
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
type Downloads = { save(r: { filename: string; data: Blob }): Promise<unknown> };

async function saveImage(src: string) {
  if (IS_ARTIFACT) {
    const dl = await capability<Downloads>('downloads');
    if (!dl) return;
    const data = src.startsWith('data:') ? dataUrlToBlob(src) : await (await fetch(src)).blob();
    await dl.save({ filename: 'opium-try-on.jpg', data }).catch(() => undefined);
    return;
  }
  try {
    const blob = await (await fetch(src)).blob();
    const file = new File([blob], 'opium-try-on.jpg', { type: blob.type || 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'My Opium try-on' });
      return;
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
  }
  const a = document.createElement('a');
  a.href = src;
  a.download = 'opium-try-on.jpg';
  a.click();
}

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

  useEffect(() => setAi({ state: 'idle' }), [items, body.photo]);

  const swapOptions = useMemo(() => (swapCat ? candidates.filter((c) => c.category === swapCat) : []), [swapCat, candidates]);

  const swap = (item: Item) => {
    let next = items.filter((i) => i.category !== item.category);
    if (item.category === 'dress') next = next.filter((i) => i.category !== 'top' && i.category !== 'bottom');
    if (item.category === 'top' || item.category === 'bottom') next = next.filter((i) => i.category !== 'dress');
    setItems([...next, item]);
  };
  const remove = (c: Category) => setItems(items.filter((i) => i.category !== c));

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
      setAi({ state: 'error', message: e instanceof NotConfigured ? 'AI try-on isn’t set up on the server yet (needs a FASHN API key).' : (e as Error).message });
    }
  }

  const cost = total(items.filter((i) => !owned.has(i.id)));

  return (
    <div className="tryon">
      <div className="tryon-stage">
        {result ? <img src={result} alt="You wearing this outfit" /> : <div className="tryon-empty">{busy ? 'Getting ready…' : mode === 'photo' && !body.photo ? 'Add a full-body photo to see clothes on you.' : ''}</div>}
        {busy && result && <div className="tryon-busy">Dressing…</div>}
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
            <label className="btn ghost small">
              <Icon name="camera" size={15} /> {body.photo ? 'Change my photo' : 'Add a full-body photo'}
              <input type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
            </label>
            <p className="muted tiny">Stand facing the camera, head to toe, plain background. Your photo stays on this device.</p>
          </div>
        ) : (
          <div className="field">
            <div className="swatches">
              {SKINS.map((s) => (
                <button key={s} className={`swatch ${body.skin === s ? 'on' : ''}`} style={{ background: s }} aria-label="Skin tone" onClick={() => onBody({ skin: s })} />
              ))}
            </div>
            <div className="chips">
              {(['slim', 'regular', 'broad'] as const).map((b) => (
                <button key={b} className={`chip ${body.build === b ? 'on' : ''}`} onClick={() => onBody({ build: b })}>
                  {b}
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
                <button className="wear-main" onClick={() => setSwapCat(swapCat === c ? null : c)}>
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
                  <button className="link small" onClick={() => remove(c)}>
                    Remove
                  </button>
                )}
              </div>
            );
          })}
          {!items.some((i) => i.category === 'dress') && (
            <button className="link small" onClick={() => setSwapCat(swapCat === 'dress' ? null : 'dress')}>
              Try a dress instead
            </button>
          )}
        </div>

        {swapCat && (
          <div className="swap-strip">
            {swapOptions.map((o) => (
              <button key={o.id} className={`strip-item ${items.some((i) => i.id === o.id) ? 'on' : ''}`} title={`${o.name}${owned.has(o.id) ? '' : o.price ? ` · ${price(o)}` : ''}`} onClick={() => swap(o)}>
                <ItemArt item={o} className="mini" />
                {!owned.has(o.id) && <span className="strip-price">{o.price ? price(o) : 'shop'}</span>}
              </button>
            ))}
          </div>
        )}

        <div className="actions">
          {result && (
            <button className="btn ghost small" onClick={() => saveImage(ai.image ?? result)}>
              <Icon name="share" size={15} /> {!IS_ARTIFACT && typeof navigator.share === 'function' ? 'Share' : 'Save image'}
            </button>
          )}
          {mode === 'photo' && body.photo && (
            <button className="btn primary small" onClick={runAi} disabled={ai.state === 'busy' || !aiAvailable} title={aiAvailable ? '' : 'Needs a FASHN API key on the server'}>
              <Icon name="sparkle" size={15} />
              {ai.state === 'busy' ? 'Rendering, about 30s' : 'Photoreal AI try-on'}
            </button>
          )}
        </div>
        {mode === 'photo' && body.photo && !aiAvailable && !IS_ARTIFACT && <p className="muted tiny">Photoreal AI try-on turns on when the server has a FASHN API key.</p>}
        {ai.state === 'error' && <p className="error">{ai.message}</p>}
        {mode === 'photo' && body.photo && aiAvailable && <p className="muted tiny">AI try-on sends your photo and the garment images to the try-on service.</p>}
      </div>
    </div>
  );
}
