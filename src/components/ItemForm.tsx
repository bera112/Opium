import { useState } from 'react';
import type { Item, Season, Shape, Style } from '../types';
import { CATEGORIES, CATEGORY_LABEL, SEASONS, SHAPES, STYLES } from '../types';
import { DEFAULT_STYLES, seasonsFor, stylesFor } from '../lib/styles';
import { PALETTE, colorName, metalName, pieceName } from '../lib/colors';
import { sits } from '../lib/board';
import { readLink } from '../lib/link';
import { colorIn, notClothes, shapeIn, usualColor } from '../lib/names';
import { lines, listIn, pieceFrom } from '../lib/owned';
import { PIECE, processPhoto } from '../lib/image';
import { uid } from '../lib/store';
import { ItemArt } from './GarmentArt';
import { StoredArt } from './Rails';
import { ConsentDeclined, describeGarment, NotConfigured } from '../lib/ai';
import { sameKind, similarOwned } from '../lib/outfits';
import { FilePick } from './FilePick';
import { Icon } from './Icon';
import { ShapeChips } from './ShapeChips';
import { displayCurrency } from '../lib/money';

interface Props {
  mode: 'wardrobe' | 'find';
  initial?: Item;
  onSubmit: (item: Item) => void;
  /** Add this piece and start a fresh form for the next one. */
  onSubmitAnother?: (item: Item) => void;
  /** "White tee, blue jeans" typed as a name: several pieces at once. */
  onSubmitAll?: (items: Item[]) => void;
  /** Claude can read the photo and fill the form. */
  autoFill?: boolean;
  /** What you own, to warn about duplicates. */
  wardrobe?: Item[];
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export function ItemForm({ mode, initial, onSubmit, onSubmitAnother, onSubmitAll, autoFill, wardrobe = [] }: Props) {
  const [reading, setReading] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const [nameTouched, setNameTouched] = useState(!!initial);
  const [seasonsTouched, setSeasonsTouched] = useState(!!initial);
  const [shapeTouched, setShapeTouched] = useState(!!initial);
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
  const [unread, setUnread] = useState(false);
  const [guesses, setGuesses] = useState<Shape[]>([]);
  const [colorTouched, setColorTouched] = useState(!!initial);
  const [touchedStyles, setTouchedStyles] = useState(!!initial);

  const draft: Item = {
    id: initial?.id ?? uid(mode === 'find' ? 'find' : 'own'),
    name: name.trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase()) || pieceName(color, SHAPES[shape].label),
    shape,
    category: SHAPES[shape].category,
    color,
    styles: styles.length ? styles : ['casual'],
    seasons,
    brand: mode === 'wardrobe' ? brand.trim() || undefined : undefined,
    store: mode === 'find' ? brand.trim() || 'Online find' : initial?.store,
    price: price ? Number(price) : undefined,
    currency: price ? (initial?.currency ?? displayCurrency()) : undefined,
    url: readLink(url)?.url,
    image,
    addedAt: initial?.addedAt ?? Date.now(),
  };

  // A list typed into the name: each gets its own hanger.
  const listed = onSubmitAll && !image && !shapeTouched && /,| and |&|\+|suit$|tuxedo$|kameez$|co-?ord| set$/i.test(name.trim()) ? listIn(name) : undefined;
  const several = listed && listed.names.length > 1 ? listed.names.map((n, k) => pieceFrom(n, `${draft.id}-${k}`)).filter((i): i is Item => !!i) : undefined;

  const similar = several ? [] : similarOwned(draft, wardrobe);
  const kin = similar.length || several ? [] : sameKind(draft, wardrobe);
  const symbol = (() => {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: initial?.currency ?? displayCurrency() }).formatToParts(0).find((x) => x.type === 'currency')?.value ?? '';
    } catch {
      return '';
    }
  })();

  function pickShape(s: Shape) {
    setShape(s);
    setShapeTouched(true);
    if (!touchedStyles) setStyles(stylesFor(s, name));
    if (!seasonsTouched) setSeasons(seasonsFor(s, name));
  }

  /** "Navy wool coat" already says what it is and what color. */
  function onName(text: string) {
    const link = readLink(text);
    if (link) return onLink(text);
    setName(text);
    setNameTouched(true);
    learn(text);
  }

  function learn(text: string) {
    const kind = shapeIn(text);
    if (kind && !shapeTouched) setShape(kind);
    if (!touchedStyles) setStyles(stylesFor(kind && !shapeTouched ? kind : shape, text));
    if (!seasonsTouched) setSeasons(seasonsFor(kind && !shapeTouched ? kind : shape, text));
    const hue = colorIn(text) ?? usualColor(text);
    if (!colorTouched && !image && (hue || kind === 'jeans' || kind === 'jewelry')) setColor(hue ?? colorIn(kind === 'jeans' ? 'denim' : 'gold')!);
  }

  /** A store's link often spells out the piece, and always the store. */
  function onLink(text: string) {
    const link = readLink(text);
    setUrl(link && /\s/.test(text.trim()) ? link.url : text);
    if (!link) return;
    if (!brand) setBrand(link.store);
    if (link.name && !nameTouched) setName(link.name);
    if (link.name) learn(link.name);
  }

  async function onPhoto(file?: File) {
    if (!file) return;
    setBusy(true);
    setUnread(false);
    try {
      const { dataUrl, color: detected, shapes = [] } = await processPhoto(file, PIECE, { cutout: true });
      setImage(dataUrl);
      setColor(detected);
      setGuesses(shapes);
      if (shapes[0] && !shapeTouched) {
        setShape(shapes[0]);
        if (!touchedStyles) setStyles(stylesFor(shapes[0], name));
        if (!seasonsTouched) setSeasons(seasonsFor(shapes[0], name));
      }
      if (autoFill) void readPhoto(dataUrl);
    } catch {
      setUnread(true);
    } finally {
      setBusy(false);
    }
  }

  /** Let Claude fill in whatever the person hasn't set themselves. */
  async function readPhoto(dataUrl: string) {
    setReading('busy');
    try {
      const g = await describeGarment(dataUrl);
      if (!g.isClothing) return setReading('failed');
      if (!shapeTouched) setShape(g.shape);
      if (!nameTouched && g.name) setName(g.name);
      if (g.color) setColor(g.color);
      if (!touchedStyles && g.styles.length) setStyles(g.styles);
      if (!seasonsTouched && g.seasons.length) setSeasons(g.seasons);
      if (!brand && g.brand && mode === 'wardrobe') setBrand(g.brand);
      setReading('done');
    } catch (e) {
      setReading(e instanceof NotConfigured || e instanceof ConsentDeclined ? 'idle' : 'failed');
    }
  }

  const blank = mode === 'find' && !!url && !name.trim() && !shapeTouched && !image;

  return (
    <form
      className="item-form"
      onSubmit={(e) => {
        e.preventDefault();
        // Return on the link's own field: nothing says what it is yet, so ask for that first.
        if (blank) return e.currentTarget.querySelector<HTMLTextAreaElement>('[data-name]')?.focus();
        if (several?.length) return onSubmitAll!(several);
        onSubmit(draft);
      }}
    >
      <h2>{initial ? 'Edit item' : mode === 'find' ? 'Add a find' : 'Add a piece'}</h2>
      {mode === 'find' && !initial && (
        <p className="muted">See how many outfits it makes with your clothes before you buy it.</p>
      )}
      <div className="form-grid">
        <div className="form-preview">
          {several?.length ? (
            <div className="several">
              {several.map((i) => (
                <ItemArt key={i.id} item={i} laid />
              ))}
            </div>
          ) : (
            <div className="art-glow">
              <i className={sits(draft) ? 'shelf' : 'rod'} aria-hidden="true" />
              <StoredArt item={draft} className="big" />
            </div>
          )}
          {!several?.length && (
          <FilePick className="btn ghost small" accept="image/*" onFiles={(f) => onPhoto(f[0])}>
            {busy ? 'Cutting it out…' : image ? 'Change photo' : 'Add a photo'}
          </FilePick>
          )}
          {image && (
            <button type="button" className="link" onClick={() => setImage(undefined)}>
              Use illustration instead
            </button>
          )}
          {unread && <p className="autofill muted" role="alert">That file couldn’t be opened as a photo. Try another one.</p>}
          {reading === 'busy' && (
            <p className="autofill busy">
              Reading the photo…
            </p>
          )}
          {reading === 'done' && (
            <p className="autofill">
              Filled in from the photo. Check it over.
            </p>
          )}
          {reading === 'failed' && <p className="autofill muted">Couldn’t read that one. Fill it in below.</p>}
        </div>
        <div className="form-fields">
          {guesses.length > 0 && (
            <div className="field">
              <span>Looks like</span>
              <ShapeChips guesses={guesses} shape={shape} onPick={pickShape} />
            </div>
          )}
          {mode === 'find' && (
            <label>
              Link
              <input
                type="text"
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                value={url}
                onChange={(e) => onLink(e.target.value)}
                onBlur={() => {
                  // Words instead of a link: that's the piece's name, so put it where it belongs.
                  if (name.trim() || !shapeIn(url) || readLink(url)) return;
                  onName(url.trim());
                  setUrl('');
                }}
                placeholder="Paste it here"
              />
            </label>
          )}
          <label>
            Name
            <textarea
              data-name
              // A long list stays readable from its first word.
              rows={Math.min(5, Math.max(1, Math.ceil(name.length / 35)))}
              enterKeyHint="done"
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }}
              value={name}
              onChange={(e) => onName(e.target.value)}
              onPaste={(e) => {
                // A list pasted from Notes has one piece per line, and this field would run them together.
                const text = e.clipboardData.getData('text');
                if (!onSubmitAll || !text.trim().includes('\n')) return;
                e.preventDefault();
                onName(lines(text));
              }}
              placeholder={draft.name}
            />
          </label>
          {onSubmitAll && !name && !image && <p className="muted no-place">Several at once? Put commas between them.</p>}
          {!!several?.length && !!listed?.unknown.length && <p className="muted no-place">Hanger doesn’t know {listed.unknown.map((u) => `“${u}”`).join(' or ')}, so that stays out.</p>}
          {blank && <p className="muted no-place">The link doesn’t say what it is. Type a name, like “black wool coat”.</p>}
          {notClothes(name) && !shapeTouched && <p className="muted no-place">Hanger dresses you in what people see, so there’s no place for {notClothes(name)}.</p>}
          {!several?.length && (
          <label>
            Type
            <select
              value={shape}
              onChange={(e) => pickShape(e.target.value as Shape)}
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
          )}
          <details className="more-details" hidden={!!several?.length}>
            <summary>
              <i style={{ background: color }} />
              <span>
                {(shape === 'jewelry' ? metalName : colorName)(color)}, {styles.length ? styles.join(', ').replace(/, (\w+)$/, ' and $1') : 'casual'}
              </span>
              <Icon name="chevronDown" size={16} />
            </summary>
          <div className="field">
            <span>
              Color <em className="muted">· {(shape === 'jewelry' ? metalName : colorName)(color)}</em>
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
                  aria-pressed={p.hex === color}
                  onClick={() => (setColor(p.hex), setColorTouched(true))}
                />
              ))}
              <label className="swatch custom" title="Custom color">
                <input type="color" value={color} aria-label="Custom color" onChange={(e) => (setColor(e.target.value), setColorTouched(true))} />
              </label>
            </div>
          </div>
          <div className="field">
            <span>
              Good for{' '}
              {!touchedStyles && <em className="muted">· suggested for {SHAPES[shape].label.toLowerCase()}, tap to change</em>}
            </span>
            <div className="chips">
              {STYLES.map((s) => (
                <button
                  type="button"
                  key={s}
                  className={`chip ${styles.includes(s) ? 'on' : ''}`}
                  aria-pressed={styles.includes(s)}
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
                <button type="button" key={s} className={`chip ${seasons.includes(s) ? 'on' : ''}`} aria-pressed={seasons.includes(s)} onClick={() => (setSeasons(toggle(seasons, s)), setSeasonsTouched(true))}>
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
              <input type="number" min="0" step="1" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={symbol || 'Optional'} aria-label={`Price${symbol ? ` in ${symbol}` : ''}`} />
            </label>
          </div>
          </details>
        </div>
      </div>
      {!initial && (image || nameTouched || shapeTouched) && similar.length > 0 && (
        <p className="similar">
          {mode === 'find' ? 'Before you buy: you already own ' : 'Looks like you already have '}
          {similar.slice(0, 3).map((s) => s.name).join(', ')}.
        </p>
      )}
      {!initial && mode === 'find' && kin.length > 0 && (
        <p className="similar soft">
          You already have {kin.length === 1 ? `a ${SHAPES[shape].label.toLowerCase()}` : `${kin.length} ${SHAPES[shape].label.toLowerCase()}s`}: {kin.slice(0, 3).map((s) => s.name).join(', ')}. Is a {colorName(color).toLowerCase()} one different enough?
        </p>
      )}
      <div className="form-actions">
        {!initial && onSubmitAnother && !several?.length && (
          <button type="button" className="btn ghost" disabled={busy} onClick={() => onSubmitAnother(draft)}>
            Add another
          </button>
        )}
        <button type="submit" className="btn primary" disabled={busy}>
          {initial ? 'Save changes' : mode === 'find' ? 'Add to wishlist' : several?.length ? `Add all ${several.length}` : 'Add to closet'}
        </button>
      </div>
    </form>
  );
}
