import { useState } from 'react';
import type { Item, Season, Shape, Style } from '../types';
import { CATEGORIES, CATEGORY_LABEL, SEASONS, SHAPES, STYLES } from '../types';
import { PALETTE, colorName } from '../lib/colors';
import { processPhoto } from '../lib/image';
import { uid } from '../lib/store';
import { ItemArt } from './GarmentArt';

interface Props {
  mode: 'wardrobe' | 'find';
  initial?: Item;
  onSubmit: (item: Item) => void;
  onCancel: () => void;
}

const DEFAULT_STYLES: Record<Shape, Style[]> = {
  tee: ['casual'], shirt: ['smart', 'casual'], knit: ['casual', 'smart'], hoodie: ['casual', 'street'],
  jacket: ['casual'], blazer: ['smart', 'formal'], coat: ['smart', 'casual'],
  jeans: ['casual', 'street'], trousers: ['smart'], shorts: ['casual'], skirt: ['casual', 'smart'],
  dress: ['casual', 'smart'], sneakers: ['casual', 'street'], boots: ['casual', 'smart'], dressShoes: ['smart', 'formal'],
  bag: ['casual', 'smart'], cap: ['casual', 'sporty'], beanie: ['casual', 'street'], scarf: ['casual', 'smart'],
};

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export function ItemForm({ mode, initial, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [shape, setShape] = useState<Shape>(initial?.shape ?? 'tee');
  const [color, setColor] = useState(initial?.color ?? '#1b1b1b');
  const [styles, setStyles] = useState<Style[]>(initial?.styles ?? DEFAULT_STYLES.tee);
  const [seasons, setSeasons] = useState<Season[]>(initial?.seasons ?? [...SEASONS]);
  const [brand, setBrand] = useState(initial?.brand ?? initial?.store ?? '');
  const [price, setPrice] = useState(initial?.price?.toString() ?? '');
  const [url, setUrl] = useState(initial?.url ?? '');
  const [image, setImage] = useState(initial?.image);
  const [busy, setBusy] = useState(false);
  const [touchedStyles, setTouchedStyles] = useState(!!initial);

  const draft: Item = {
    id: initial?.id ?? uid(mode === 'find' ? 'find' : 'own'),
    name: name.trim() || `${colorName(color)} ${SHAPES[shape].label.toLowerCase()}`,
    shape,
    category: SHAPES[shape].category,
    color,
    styles: styles.length ? styles : ['casual'],
    seasons,
    brand: mode === 'wardrobe' ? brand.trim() || undefined : undefined,
    store: mode === 'find' ? brand.trim() || 'Online find' : initial?.store,
    price: price ? Number(price) : undefined,
    url: url.trim() || undefined,
    image,
    addedAt: initial?.addedAt ?? Date.now(),
  };

  async function onPhoto(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const { dataUrl, color: detected } = await processPhoto(file);
      setImage(dataUrl);
      setColor(detected);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="item-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(draft);
      }}
    >
      <h2>{initial ? 'Edit item' : mode === 'find' ? 'Add a find from any store' : 'Add to your wardrobe'}</h2>
      {mode === 'find' && !initial && (
        <p className="muted">Spotted something online or in a shop? Add it here and see how many outfits it makes with what you already own — before you buy.</p>
      )}
      <div className="form-grid">
        <div className="form-preview">
          <ItemArt item={draft} className="big" />
          <label className="btn ghost small">
            {busy ? 'Processing…' : image ? 'Change photo' : 'Upload photo'}
            <input type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
          </label>
          {image && (
            <button type="button" className="link" onClick={() => setImage(undefined)}>
              Use illustration instead
            </button>
          )}
        </div>
        <div className="form-fields">
          <label>
            Type
            <select
              value={shape}
              onChange={(e) => {
                const s = e.target.value as Shape;
                setShape(s);
                if (!touchedStyles) setStyles(DEFAULT_STYLES[s]);
              }}
            >
              {CATEGORIES.map((c) => (
                <optgroup key={c} label={CATEGORY_LABEL[c]}>
                  {(Object.keys(SHAPES) as Shape[])
                    .filter((s) => SHAPES[s].category === c)
                    .map((s) => (
                      <option key={s} value={s}>
                        {SHAPES[s].label}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={draft.name} />
          </label>
          <div className="field">
            <span>
              Color <em className="muted">· {colorName(color)}</em>
            </span>
            <div className="swatches">
              {PALETTE.map((p) => (
                <button
                  type="button"
                  key={p.hex}
                  className={`swatch ${p.hex === color ? 'on' : ''}`}
                  style={{ background: p.hex }}
                  title={p.name}
                  aria-label={p.name}
                  onClick={() => setColor(p.hex)}
                />
              ))}
              <label className="swatch custom" title="Custom color">
                <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
              </label>
            </div>
          </div>
          <div className="field">
            <span>Good for</span>
            <div className="chips">
              {STYLES.map((s) => (
                <button
                  type="button"
                  key={s}
                  className={`chip ${styles.includes(s) ? 'on' : ''}`}
                  onClick={() => {
                    setTouchedStyles(true);
                    setStyles(toggle(styles, s));
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Seasons</span>
            <div className="chips">
              {SEASONS.map((s) => (
                <button type="button" key={s} className={`chip ${seasons.includes(s) ? 'on' : ''}`} onClick={() => setSeasons(toggle(seasons, s))}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            <label>
              {mode === 'find' ? 'Store' : 'Brand'}
              <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" />
            </label>
            <label>
              Price
              <input type="number" min="0" step="1" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$" />
            </label>
          </div>
          {mode === 'find' && (
            <label>
              Link
              <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
            </label>
          )}
        </div>
      </div>
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={busy}>
          {initial ? 'Save changes' : mode === 'find' ? 'Add to wishlist' : 'Add to wardrobe'}
        </button>
      </div>
    </form>
  );
}
