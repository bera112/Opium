import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Category, Item, Style } from './types';
import { CATALOG } from './lib/data';
import { EMPTY, STARTER, uid, useStore } from './lib/store';
import { Modal } from './components/Modal';
import { ItemForm } from './components/ItemForm';
import { ItemDetail } from './components/ItemDetail';
import { Wardrobe } from './views/Wardrobe';
import { Shop } from './views/Shop';
import { Outfits } from './views/Outfits';
import { Lookbook } from './views/Lookbook';
import { Stylist } from './views/Stylist';
import { TryOn } from './components/TryOn';
import { Icon, type IconName } from './components/Icon';
import { getCapabilities, type Capabilities } from './lib/ai';
import { generateOutfits } from './lib/outfits';

type Tab = 'wardrobe' | 'stylist' | 'shop' | 'outfits' | 'lookbook';
type ModalState = { kind: 'detail'; id: string } | { kind: 'form'; mode: 'wardrobe' | 'find'; item?: Item } | { kind: 'tryon'; items: Item[] } | null;

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'wardrobe', label: 'Wardrobe', icon: 'hanger' },
  { id: 'stylist', label: 'Stylist', icon: 'wand' },
  { id: 'shop', label: 'Shop', icon: 'bag' },
  { id: 'outfits', label: 'Outfits', icon: 'layers' },
  { id: 'lookbook', label: 'Lookbook', icon: 'book' },
];

export default function App() {
  const [state, dispatch] = useStore();
  const [tab, setTab] = useState<Tab>('wardrobe');
  const [modal, setModal] = useState<ModalState>(null);
  const [lock, setLock] = useState<Item[]>([]);
  const [shopCategory, setShopCategory] = useState<Category | 'all'>('all');
  const [toast, setToast] = useState<string | null>(null);
  const [caps, setCaps] = useState<Capabilities>({ stylist: false, tryon: false });
  useEffect(() => {
    getCapabilities().then(setCaps);
  }, []);

  const owned = useMemo(() => new Set(state.wardrobe.map((i) => i.id)), [state.wardrobe]);
  const wished = useMemo(() => new Set(state.wishlist.map((i) => i.id)), [state.wishlist]);
  const lookup = useMemo(() => {
    const m = new Map<string, Item>();
    for (const i of [...CATALOG, ...state.wishlist, ...state.wardrobe]) m.set(i.id, i);
    return m;
  }, [state.wardrobe, state.wishlist]);
  const find = useCallback((id: string) => lookup.get(id), [lookup]);
  const tryCandidates = useMemo(() => {
    const seen = new Set<string>();
    return [...state.wardrobe, ...state.wishlist, ...CATALOG].filter((i) => !seen.has(i.id) && seen.add(i.id));
  }, [state.wardrobe, state.wishlist]);
  const tryOn = (items: Item[]) => {
    // A single piece: dress it with the best matching pieces you own.
    const full = items.length === 1 ? generateOutfits(state.wardrobe, { lock: items, limit: 1 })[0]?.items : undefined;
    setModal({ kind: 'tryon', items: full ?? items });
  };
  const savedKeys = useMemo(() => new Set(state.outfits.map((o) => [...o.itemIds].sort().join('|'))), [state.outfits]);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2200);
  };
  const close = useCallback(() => setModal(null), []);
  const open = (item: Item) => setModal({ kind: 'detail', id: item.id });
  const saveOutfit = (items: Item[], score: number, reasons: string[], occasion: Style | 'any' = 'any') => {
    dispatch({ type: 'saveOutfit', outfit: { id: uid('fit'), itemIds: items.map((i) => i.id), score, reasons, occasion, savedAt: Date.now(), worn: 0 } });
    flash('Saved to lookbook');
  };
  const toggleWish = (item: Item) => {
    if (wished.has(item.id)) dispatch({ type: 'unwish', id: item.id });
    else {
      dispatch({ type: 'wish', item });
      flash('Added to wishlist');
    }
  };

  const detailItem = modal?.kind === 'detail' ? lookup.get(modal.id) : undefined;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="logo-mark">
            <Icon name="hanger" size={20} />
          </span>
          <span className="logo">Opium</span>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
              <Icon name={t.icon} size={19} />
              {t.label}
              {t.id === 'lookbook' && state.outfits.length > 0 && <span className="count">{state.outfits.length}</span>}
            </button>
          ))}
        </nav>
      </header>

      <main>
        {tab === 'wardrobe' && (
          <Wardrobe
            wardrobe={state.wardrobe}
            onAdd={() => setModal({ kind: 'form', mode: 'wardrobe' })}
            onOpen={open}
            onShopCategory={(c) => {
              setShopCategory(c);
              setTab('shop');
            }}
            onLoadStarter={() => dispatch({ type: 'replace', state: { ...STARTER, outfits: state.outfits } })}
            onClear={() => dispatch({ type: 'replace', state: EMPTY })}
          />
        )}
        {tab === 'stylist' && (
          <Stylist
            wardrobe={state.wardrobe}
            wishlist={state.wishlist}
            saved={state.outfits}
            catalog={CATALOG}
            owned={owned}
            wished={wished}
            style={state.style}
            aiAvailable={caps.stylist}
            lookup={find}
            onStyle={(style) => dispatch({ type: 'style', style })}
            onOpen={open}
            onToggleWish={toggleWish}
            onTryOn={tryOn}
            onSaveOutfit={(items, score, reasons) => saveOutfit(items, score, reasons)}
          />
        )}
        {tab === 'shop' && (
          <Shop
            wardrobe={state.wardrobe}
            wishlist={state.wishlist}
            owned={owned}
            wished={wished}
            category={shopCategory}
            setCategory={setShopCategory}
            onOpen={open}
            onAddFind={() => setModal({ kind: 'form', mode: 'find' })}
            onToggleWish={toggleWish}
          />
        )}
        {tab === 'outfits' && (
          <Outfits
            wardrobe={state.wardrobe}
            wishlist={state.wishlist}
            owned={owned}
            lock={lock}
            setLock={setLock}
            savedKeys={savedKeys}
            onSave={saveOutfit}
            onOpen={open}
            onTryOn={tryOn}
          />
        )}
        {tab === 'lookbook' && (
          <Lookbook
            outfits={state.outfits}
            resolve={(id) => lookup.get(id)}
            owned={owned}
            onOpen={open}
            onWear={(id) => dispatch({ type: 'wearOutfit', id })}
            onRemove={(id) => dispatch({ type: 'removeOutfit', id })}
            onTryOn={tryOn}
            onBrowse={() => setTab('outfits')}
          />
        )}
      </main>

      {detailItem && (
        <Modal onClose={close} wide>
          <ItemDetail
            item={detailItem}
            wardrobe={state.wardrobe}
            owned={owned}
            wished={wished}
            savedKeys={savedKeys}
            onWish={toggleWish}
            onUnwish={(id) => dispatch({ type: 'unwish', id })}
            onBuy={(item) => {
              dispatch({ type: 'buy', item });
              flash(`${item.name} added to your wardrobe`);
            }}
            onEdit={(item) => setModal({ kind: 'form', mode: owned.has(item.id) ? 'wardrobe' : 'find', item })}
            onRemove={(item) => {
              if (!confirm(`Remove ${item.name} from your wardrobe?`)) return;
              dispatch({ type: 'removeItem', id: item.id });
              setLock((l) => l.filter((x) => x.id !== item.id));
              close();
            }}
            onBuildAround={(item) => {
              setLock([item]);
              setTab('outfits');
              close();
            }}
            onSaveOutfit={(items, score, reasons) => saveOutfit(items, score, reasons)}
            onTryOn={tryOn}
          />
        </Modal>
      )}

      {modal?.kind === 'form' && (
        <Modal onClose={close}>
          <ItemForm
            mode={modal.mode}
            initial={modal.item}
            onCancel={close}
            onSubmit={(item) => {
              if (modal.item) dispatch({ type: 'updateItem', item });
              else if (modal.mode === 'find') dispatch({ type: 'wish', item });
              else dispatch({ type: 'addItem', item });
              setModal({ kind: 'detail', id: item.id });
            }}
          />
        </Modal>
      )}

      {modal?.kind === 'tryon' && (
        <Modal onClose={close} wide>
          <TryOn
            initial={modal.items}
            candidates={tryCandidates}
            owned={owned}
            body={state.body}
            aiAvailable={caps.tryon}
            onBody={(body) => dispatch({ type: 'body', body })}
          />
        </Modal>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
