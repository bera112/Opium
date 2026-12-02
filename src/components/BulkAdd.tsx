import { useEffect, useRef, useState } from 'react';
import type { Item, Season, Shape, Style } from '../types';
import { CATEGORIES, CATEGORY_LABEL, SEASONS, SHAPES } from '../types';
import { colorName } from '../lib/colors';
import { processPhoto } from '../lib/image';
import { describeGarment } from '../lib/ai';
import { uid } from '../lib/store';
import { DEFAULT_STYLES } from './ItemForm';
import { Icon } from './Icon';

interface Row {
  key: string;
  image: string;
  color: string;
  shape: Shape;
  name: string;
  styles: Style[];
  seasons: Season[];
  brand: string;
  status: 'reading' | 'ready' | 'failed';
  touched: boolean;
}

interface Props {
  files: File[];
  autoFill: boolean;
  onAdd: (items: Item[]) => void;
  onCancel: () => void;
}

/** Add a batch of photos at once; Claude fills in each piece while you review. */
export function BulkAdd({ files, autoFill, onAdd, onCancel }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [preparing, setPreparing] = useState(true);
  const started = useRef(false);

  const patch = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const prepared: Row[] = [];
      for (const f of files.slice(0, 24)) {
        try {
          const { dataUrl, color } = await processPhoto(f, 420, { cutout: true });
          prepared.push({ key: uid('row'), image: dataUrl, color, shape: 'tee', name: '', styles: DEFAULT_STYLES.tee, seasons: [...SEASONS], brand: '', status: autoFill ? 'reading' : 'ready', touched: false });
        } catch {
          /* skip unreadable files */
        }
      }
      setRows(prepared);
      setPreparing(false);
      if (!autoFill) return;
      // Two at a time keeps it quick without flooding the service.
      let next = 0;
      const worker = async () => {
        while (next < prepared.length) {
          const r = prepared[next++];
          try {
            const g = await describeGarment(r.image);
            setRows((rs) =>
              rs.map((x) =>
                x.key !== r.key || x.touched
                  ? x.key === r.key
                    ? { ...x, status: 'ready' }
                    : x
                  : {
                      ...x,
                      status: g.isClothing ? 'ready' : 'failed',
                      shape: g.isClothing ? g.shape : x.shape,
                      name: g.name || x.name,
                      color: g.color || x.color,
                      styles: g.styles.length ? g.styles : DEFAULT_STYLES[g.shape],
                      seasons: g.seasons.length ? g.seasons : x.seasons,
                      brand: g.brand,
                    },
              ),
            );
          } catch {
            setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, status: 'failed' } : x)));
          }
        }
      };
      await Promise.all([worker(), worker()]);
    })();
  }, [files, autoFill]);

  const reading = rows.filter((r) => r.status === 'reading').length;

  function submit() {
    const now = Date.now();
    onAdd(
      rows.map((r, n) => ({
        id: uid('own'),
        name: r.name.trim() || `${colorName(r.color)} ${SHAPES[r.shape].label.toLowerCase()}`,
        shape: r.shape,
        category: SHAPES[r.shape].category,
        color: r.color,
        styles: r.styles.length ? r.styles : ['casual'],
        seasons: r.seasons,
        brand: r.brand || undefined,
        image: r.image,
        addedAt: now + n,
      })),
    );
  }

  return (
    <div className="bulk">
      <h2>Add {files.length === 1 ? 'a photo' : `${files.length} photos`}</h2>
      <p className="muted">
        {preparing
          ? 'Preparing photos…'
          : autoFill
            ? reading
              ? `Claude is reading your photos (${rows.length - reading} of ${rows.length} done). Fix anything it gets wrong.`
              : 'Check the details, then add them to your wardrobe.'
            : 'Set the type and name for each piece, then add them.'}
      </p>
      <ul className="bulk-rows">
        {rows.map((r) => (
          <li key={r.key} className={`bulk-row ${r.status}`}>
            <img src={r.image} alt="" />
            <div className="bulk-fields">
              <input
                value={r.name}
                placeholder={r.status === 'reading' ? 'Reading…' : `${colorName(r.color)} ${SHAPES[r.shape].label.toLowerCase()}`}
                onChange={(e) => patch(r.key, { name: e.target.value, touched: true })}
                aria-label="Name"
              />
              <div className="bulk-line">
                <select
                  value={r.shape}
                  onChange={(e) => {
                    const s = e.target.value as Shape;
                    patch(r.key, { shape: s, styles: DEFAULT_STYLES[s], touched: true });
                  }}
                  aria-label="Type"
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
                <label className="bulk-color" title={colorName(r.color)}>
                  <input type="color" value={r.color} onChange={(e) => patch(r.key, { color: e.target.value, touched: true })} />
                  <span style={{ background: r.color }} />
                  {colorName(r.color)}
                </label>
                {r.status === 'reading' && (
                  <span className="bulk-status">
                    <Icon name="sparkle" size={13} /> Reading
                  </span>
                )}
                {r.status === 'failed' && <span className="bulk-status muted">Fill in by hand</span>}
              </div>
            </div>
            <button className="btn ghost small icon-only" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label="Leave this one out">
              <Icon name="close" size={14} />
            </button>
          </li>
        ))}
      </ul>
      <div className="form-actions">
        <button className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn primary" disabled={!rows.length || preparing} onClick={submit}>
          Add {rows.length} {rows.length === 1 ? 'piece' : 'pieces'}
        </button>
      </div>
    </div>
  );
}
