import { findPlace, forecastFor, weatherAvailable, type Forecast } from './lib/weather';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Orb } from './components/Orb';
import { Launch } from './components/Launch';
import { useAiBusy } from './lib/aiBusy';
import { useGlide } from './lib/glide';
import { useMicro } from './lib/micro';
import { celebrate, markLaunched, reducedMotion } from './lib/motion';
import { NavBar, type Shortcut } from './components/NavBar';
import { SearchSheet } from './components/SearchSheet';
import { useSwipe } from './lib/gestures';
import type { Category, Item, Style } from './types';
import { CATALOG } from './lib/data';
import { matchBrowserBar } from './lib/wall';
import { waiting } from './lib/move';
import { pieceFrom } from './lib/owned';
import { EMPTY, STARTER, uid, useStore } from './lib/store';
import { Modal } from './components/Modal';
import { ItemForm } from './components/ItemForm';
import { ItemDetail } from './components/ItemDetail';
import { Wardrobe } from './views/Wardrobe';
import { Shop } from './views/Shop';
import { Outfits } from './views/Outfits';
import { Planner } from './components/Planner';
import { SavedLooks } from './components/SavedLooks';
import { PackPlanner } from './components/PackPlanner';
import { localCurrency, setDisplayCurrency } from './lib/money';
import { AddSheet } from './components/AddSheet';
import type { OutfitsView } from './views/Outfits';
import { Stylist } from './views/Stylist';
import { Ask } from './views/Ask';
import { TodayCard } from './components/TodayCard';
import { shopPicks, type AssistantAction, type AssistantContext } from './lib/assistant';
import { configureShop } from './lib/buy';
import { dataUrlToBlob } from './lib/platform';
import { TryOn } from './components/TryOn';
import { BulkAdd } from './components/BulkAdd';
import { exportBackup, readBackup } from './lib/backup';
import type { State } from './lib/store';
import { Icon, type IconName } from './components/Icon';
import { fetchFinds, getCapabilities, NotConfigured, searchStores, type Capabilities } from './lib/ai';
import { LiveFinds } from './components/LiveFinds';
import { StoreSearch } from './components/StoreSearch';
import { keepStorePhoto } from './lib/image';
import { notify } from './lib/notify';
import { plural, dayKey, generateOutfits, matchStats, currentSeason, scoreOutfit } from './lib/outfits';
import { useCloudSync } from './lib/cloud';
import { backupMentioned, backupWorthMentioning, deleteBackup } from './lib/remote';
import { ConsentDialog, Settings, Welcome } from './components/AppScreens';
import { hasAiConsent, registerConsentAsker, setConsentState } from './lib/consent';
import { hideSplash, syncStatusBar, tap } from './lib/native';
import { IS_ARTIFACT } from './lib/platform';

type Tab = 'ask' | 'wardrobe' | 'stylist' | 'shop' | 'outfits';
type ModalState = { kind: 'detail'; id: string } | { kind: 'form'; mode: 'wardrobe' | 'find'; item?: Item } | { kind: 'tryon'; items: Item[] } | { kind: 'bulk'; files: File[] } | { kind: 'settings' } | { kind: 'add' } | { kind: 'lens' } | null;

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'ask', label: 'Ask', icon: 'chat' },
  { id: 'wardrobe', label: 'Closet', icon: 'hanger' },
  { id: 'outfits', label: 'Outfits', icon: 'layers' },
  { id: 'shop', label: 'Shop', icon: 'bag' },
];

/** Today, even when the app was left open overnight. */
function useToday() {
  const [day, setDay] = useState(dayKey);
  useEffect(() => {
    const look = () => setDay(dayKey());
    const t = window.setInterval(look, 30_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  return day;
}

export default function App() {
  const [state, dispatch, unsaved] = useStore();
  const cloud = useCloudSync(state, dispatch);
  const [tab, setTabRaw] = useState<Tab>('ask');
  const [swipeDir, setSwipeDir] = useState<'left' | 'right' | null>(null);
  const [flip, setFlip] = useState(0);
  const setTab = useCallback((t: Tab, dir: 'left' | 'right' | null = null) => {
    setSwipeDir(dir);
    setFlip((n) => n + 1);
    setTabRaw(t);
    window.scrollTo({ top: 0 });
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [askDraft, setAskDraft] = useState<{ text: string; n: number }>({ text: '', n: 0 });
  const [drawerSignal, setDrawerSignal] = useState(0);
  const [small, setSmall] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  // Phones: scrolling down slims the tab bar to icons; scrolling up brings the labels back.
  useEffect(() => {
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setSmall(y > 120 && y > last);
      last = y;
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => setSmall(false), [tab]);
  const [modal, setModal] = useState<ModalState>(null);
  /** Bumped to start a fresh add form after "Add and add another". */
  const [formKey, setFormKey] = useState(0);
  const [lock, setLock] = useState<Item[]>([]);
  const [shopCategory, setShopCategory] = useState<Category | 'all'>('all');
  const [toast, setToast] = useState<{ msg: string; undo?: () => void; action?: { label: string; run: () => void } } | null>(null);
  const [caps, setCaps] = useState<Capabilities>({ stylist: false, finds: false, tryon: false });
  const [shopView, setShopView] = useState<'catalog' | 'live'>('catalog');
  const [checking, setChecking] = useState(false);
  const [findsError, setFindsError] = useState<string>();
  const [restoring, setRestoring] = useState<State | null>(null);
  const [consentAsk, setConsentAsk] = useState<((ok: boolean) => void) | null>(null);
  const [welcome, setWelcome] = useState(false);
  const [outfitsView, setOutfitsView] = useState<OutfitsView>('mix');
  /** Day the Planner opens on (set by "Plan tomorrow"); the key remounts it there. */
  const [plannerDay, setPlannerDay] = useState<{ day: string; n: number } | null>(null);

  // Typical shop prices follow your currency (Settings, or the phone's region).
  setDisplayCurrency(state.currency ?? localCurrency());

  // ---------- App shell: consent, theme, status bar, splash, first launch ----------
  const provider = caps.provider ?? 'anthropic';
  // Permission is per company: a switch to another one asks again.
  const aiConsent = state.aiConsent === 'granted' && (state.aiConsentFor ?? 'anthropic') !== provider ? undefined : state.aiConsent;
  useEffect(() => setConsentState(aiConsent), [aiConsent]);
  useEffect(() => {
    registerConsentAsker(() => new Promise<boolean>((resolve) => setConsentAsk(() => resolve)));
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    const theme = state.theme ?? 'dark';
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      // In the artifact the viewer sets the theme unless the person picked one here.
      if (theme !== 'system' || !IS_ARTIFACT) root.setAttribute('data-theme', dark ? 'dark' : 'light');
      syncStatusBar(dark);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [state.theme]);
  // Each tab is a room with its own wall color (rooms.css); the browser's bar matches it.
  useEffect(matchBrowserBar, [state.theme]);
  useEffect(() => {
    void hideSplash();
    // First launch: introduce the app. People who already added their own clothes skip it.
    if (!state.welcomed) {
      if (state.wardrobe.some((i) => !i.id.startsWith('own-') || i.image?.startsWith('data:'))) dispatch({ type: 'prefs', prefs: { welcomed: true } });
      else setWelcome(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Came from the old web address with a closet, but there's one here too: offer the old one.
  useEffect(() => {
    if (!waiting) return;
    const { state: old, taken } = waiting;
    const before = state;
    setToast({
      msg: `Use the closet from the old address (${old.wardrobe.length} pieces)?`,
      action: {
        label: 'Use it',
        run: () => {
          taken();
          dispatch({ type: 'replace', state: old });
          setToast({ msg: 'Closet moved', undo: () => (dispatch({ type: 'replace', state: before }), setToast(null)) });
        },
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A save that didn't fit must never pass quietly.
  useEffect(() => {
    if (unsaved) setToast({ msg: 'This phone is out of room. Your latest changes aren’t saved.', action: { label: 'Save a copy', run: () => void exportBackup(state).catch(() => {}) } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unsaved]);
  useEffect(() => {
    getCapabilities().then(setCaps);
  }, []);
  // Shop buttons: commission links when the server is there, and every click teaches the recommender.
  useEffect(() => {
    configureShop({ server: !!caps.shopLinks, affiliate: !!caps.affiliate, onClick: (item) => dispatch({ type: 'signal', kind: 'click', item }) });
  }, [caps.shopLinks, caps.affiliate, dispatch]);

  /** Pieces in the closet right now (not in the wash). */
  const available = useMemo(() => state.wardrobe.filter((i) => !i.away), [state.wardrobe]);
  const owned = useMemo(() => new Set(state.wardrobe.map((i) => i.id)), [state.wardrobe]);
  const wished = useMemo(() => new Set(state.wishlist.map((i) => i.id)), [state.wishlist]);
  const lookup = useMemo(() => {
    const m = new Map<string, Item>();
    for (const i of [...CATALOG, ...state.finds, ...state.wishlist, ...state.wardrobe]) m.set(i.id, i);
    return m;
  }, [state.wardrobe, state.wishlist, state.finds]);
  const find = useCallback((id: string) => lookup.get(id), [lookup]);
  const tryCandidates = useMemo(() => {
    const seen = new Set<string>();
    return [...state.wardrobe, ...state.wishlist, ...state.finds, ...CATALOG].filter((i) => !seen.has(i.id) && seen.add(i.id));
  }, [state.wardrobe, state.wishlist, state.finds]);
  const tryOn = (items: Item[]) => {
    for (const i of items) if (!state.wardrobe.some((w) => w.id === i.id)) dispatch({ type: 'signal', kind: 'tryon', item: i });
    // A single piece: dress it with the best matching pieces you own.
    const full = items.length === 1 ? generateOutfits(available, { lock: items, limit: 1 })[0]?.items : undefined;
    setModal({ kind: 'tryon', items: full ?? items });
  };
  // ---------- Live finds ----------
  const checkFinds = useCallback(
    async (auto = false) => {
      if (checking) return;
      // Background checks never prompt; they wait until AI has been allowed.
      if (auto && !hasAiConsent()) return;
      setChecking(true);
      setFindsError(undefined);
      try {
        const items = (
          await fetchFinds({ wardrobe: state.wardrobe, style: state.style, settings: state.findsSettings, seen: state.findsSeen })
        ).filter((f) => !state.wardrobe.some((w) => w.url && w.url === f.url));
        dispatch(items.length ? { type: 'findsAdd', items } : { type: 'findsChecked' });
        if (items.length) {
          const title = `${items.length} new ${items.length === 1 ? 'find' : 'finds'} for you`;
          const body = items.slice(0, 3).map((i) => i.name).join(', ');
          if (state.findsSettings.notify) notify(title, body, () => (setTab('shop'), setShopView('live')));
          if (!auto) flash(title);
        } else if (!auto) flash('Nothing new right now. I’ll keep looking.');
      } catch (e) {
        if (!auto) setFindsError(e instanceof NotConfigured ? undefined : (e as Error).message);
      } finally {
        setChecking(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [checking, state.wardrobe, state.style, state.findsSettings, state.findsSeen],
  );

  // Check automatically when the app opens or comes back to the foreground, if it's due.
  useEffect(() => {
    const due = () => {
      const s = state.findsSettings;
      if (!caps.finds || !s.enabled || checking) return;
      const every = { day: 1, '3days': 3, week: 7 }[s.every] * 24 * 3600 * 1000;
      if (!state.findsCheckedAt || Date.now() - state.findsCheckedAt >= every) checkFinds(true);
    };
    due();
    const onVis = () => document.visibilityState === 'visible' && due();
    document.addEventListener('visibilitychange', onVis);
    const timer = window.setInterval(due, 30 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(timer);
    };
  }, [caps.finds, state.findsSettings, state.findsCheckedAt, checking, checkFinds]);

  const liveNew = state.finds.filter((f) => (f.foundAt ?? 0) > (state.findsViewedAt ?? 0)).length;

  const savedKeys = useMemo(() => new Set(state.outfits.map((o) => [...o.itemIds].sort().join('|'))), [state.outfits]);

  const flash = (msg: string, undo?: () => void, action?: { label: string; run: () => void }) => {
    void tap(undo ? 'light' : 'success');
    const t = { msg, undo, action };
    setToast(t);
    window.setTimeout(() => setToast((cur) => (cur === t ? null : cur)), undo || action ? 6000 : 2400);
  };
  // Once, after someone has put real work into their closet: a lost phone shouldn't mean a lost closet.
  const ownPieces = state.wardrobe.filter((i) => !i.id.startsWith('own-')).length;
  useEffect(() => {
    if (modal || toast || !backupWorthMentioning(ownPieces)) return;
    const t = window.setTimeout(() => {
      backupMentioned();
      flash('Your closet is only on this phone', undefined, {
        label: 'Back it up',
        run: () => {
          setToast(null);
          setModal({ kind: 'settings' });
          window.setTimeout(() => document.querySelector('.settings .backup')?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }), 500);
        },
      });
    }, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownPieces, modal, toast]);
  /** Log a whole outfit for today, with Undo. */
  /** Makes a change and offers to take it back. */
  const undoable = (change: () => void, msg: string) => {
    const before = state;
    change();
    flash(msg, () => {
      dispatch({ type: 'replace', state: before });
      setToast(null);
    });
  };
  const wearToday = (ids: string[]) => {
    const before = state;
    dispatch({ type: 'wearItems', ids, day: dayKey(), outfit: true });
    flash('Logged for today', () => {
      dispatch({ type: 'replace', state: before });
      setToast(null);
    });
  };
  const planAll = (days: { day: string; itemIds: string[] }[]) => {
    const before = state.plans ?? {};
    days.forEach((d) => dispatch({ type: 'plan', ...d }));
    flash(`Planned ${days.length} ${days.length === 1 ? 'day' : 'days'}`, () => {
      days.forEach((d) => dispatch({ type: 'plan', day: d.day, itemIds: before[d.day] ?? null }));
      setToast(null);
    });
  };
  const today = useToday();
  const tomorrow = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return dayKey(d);
  })();
  const loggedToday = (state.wearLog?.find((e) => e.day === today)?.itemIds ?? []).map((id) => lookup.get(id)).filter((i): i is Item => !!i);
  const close = useCallback(() => setModal(null), []);
  const open = (item: Item) => {
    if (!owned.has(item.id)) dispatch({ type: 'signal', kind: 'view', item });
    setModal({ kind: 'detail', id: item.id });
  };
  const saveOutfit = (items: Item[], score: number, reasons: string[], occasion: Style | 'any' = 'any') => {
    // On a main look the orb does the celebrating.
    if (!document.querySelector('main .look.staged')) celebrate(document.activeElement);
    dispatch({ type: 'saveOutfit', outfit: { id: uid('fit'), itemIds: items.map((i) => i.id), score, reasons, occasion, savedAt: Date.now(), worn: 0 } });
    flash('Outfit saved', undefined, {
      label: 'See saved',
      run: () => {
        setModal(null);
        setTab('outfits');
        setOutfitsView('saved');
        setToast(null);
      },
    });
  };
  /** A store find you own: copy the store's photo onto the device (background removed) and add it. */
  const ownFromStore = async (item: Item) => {
    const image = (item.image && (await keepStorePhoto(item.image))) || item.image;
    const piece: Item = { ...item, image, why: undefined, foundAt: undefined, match: undefined, addedAt: Date.now() };
    dispatch(wished.has(item.id) ? { type: 'buy', item: piece } : { type: 'addItem', item: piece });
    flash(`Added ${item.name} to your closet`);
  };

  const toggleWish = (item: Item) => {
    if (wished.has(item.id)) dispatch({ type: 'unwish', id: item.id });
    else {
      dispatch({ type: 'wish', item });
      flash('Added to wishlist');
    }
  };

  // ---------- The assistant ----------
  const shopPool = useMemo(() => {
    const seen = new Set<string>();
    return [...state.finds, ...(state.picks ?? []), ...state.wishlist, ...CATALOG].filter((i) => !owned.has(i.id) && !seen.has(i.id) && seen.add(i.id));
  }, [state.finds, state.picks, state.wishlist, owned]);
  const [forecast, setForecast] = useState<Forecast>();
  useEffect(() => {
    let live = true;
    setForecast(undefined);
    if (state.weatherPlace && weatherAvailable) forecastFor(state.weatherPlace).then((w) => live && setForecast(w), () => undefined);
    return () => {
      live = false;
    };
  }, [state.weatherPlace, today]);
  const assistantCtx = useMemo<AssistantContext>(
    () => ({
      wardrobe: state.wardrobe,
      shop: shopPool,
      wishlist: state.wishlist,
      saved: state.outfits,
      signals: state.signals ?? [],
      plans: state.plans ?? {},
      wearLog: state.wearLog ?? [],
      styleName: state.style?.styleName,
      lookup: find,
      canSearch: caps.finds,
      forecast,
      maxPrice: state.findsSettings.maxPrice,
      shopNudges: state.shopNudges !== false,
    }),
    [state.wardrobe, shopPool, state.wishlist, state.outfits, state.signals, state.plans, state.wearLog, state.style, find, caps.finds, forecast, state.findsSettings.maxPrice, state.shopNudges],
  );
  const shopRank = useMemo(() => (tab === 'shop' ? shopPicks(assistantCtx, 80).map((p) => p.item.id) : undefined), [tab, assistantCtx]);
  // Work out what each Shop piece does for this closet while nothing else is going on, one at a time, so Shop opens at once.
  useEffect(() => {
    let n = 0;
    let timer = 0;
    const next = () => {
      const piece = CATALOG[n++];
      if (!piece) return;
      matchStats(piece, state.wardrobe);
      timer = window.setTimeout(next, 40);
    };
    timer = window.setTimeout(next, 4000);
    return () => window.clearTimeout(timer);
  }, [state.wardrobe]);
  const runAction = async (a: AssistantAction, photo?: string): Promise<Item[] | void> => {
    const items = (ids: string[]) => ids.map((id) => lookup.get(id)).filter((i): i is Item => !!i);
    switch (a.type) {
      case 'tryOn':
        return setModal({ kind: 'tryon', items: items(a.itemIds) });
      case 'wear':
        if (!a.day) return wearToday(a.itemIds);
        return undoable(() => dispatch({ type: 'wearItems', ids: a.itemIds, day: a.day!, outfit: true }), 'Added to your diary');
      case 'save': {
        const pieces = items(a.itemIds);
        const { score, reasons } = scoreOutfit(pieces, currentSeason());
        return saveOutfit(pieces, score, reasons);
      }
      case 'away':
        return undoable(() => dispatch({ type: 'setAway', ids: a.itemIds, away: a.away }), a.away ? 'Left out for now' : 'Back in your closet');
      case 'remove':
        return undoable(() => a.itemIds.forEach((id) => dispatch({ type: 'removeItem', id })), a.itemIds.length > 1 ? 'Removed' : `${lookup.get(a.itemIds[0])?.name ?? 'Piece'} removed`);
      case 'plan':
        dispatch({ type: 'plan', day: a.day, itemIds: a.itemIds });
        return flash(`Planned for ${new Date(`${a.day}T12:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}`, undefined, {
          label: 'Open Planner',
          run: () => {
            setPlannerDay({ day: a.day, n: Date.now() });
            setOutfitsView('planner');
            setTab('outfits');
            setToast(null);
          },
        });
      case 'addToCloset':
        if (photo) return setModal({ kind: 'bulk', files: [new File([dataUrlToBlob(photo)], 'photo.jpg', { type: 'image/jpeg' })] });
        return setModal({ kind: 'add' });
      case 'own': {
        const pieces = a.names.map((n) => pieceFrom(n, uid('own'))).filter((i): i is Item => !!i);
        dispatch({ type: 'addItems', items: pieces });
        return;
      }
      case 'city': {
        const [place] = await findPlace(a.city);
        if (!place) throw new Error(`I couldn’t find ${a.city}. Try the nearest bigger city.`);
        return dispatch({ type: 'prefs', prefs: { weatherPlace: place } });
      }
      case 'search': {
        const found = await searchStores({ query: a.query, wardrobe: state.wardrobe, settings: state.findsSettings });
        if (!found.length) flash('No store results for that right now.');
        return found;
      }
      case 'go': {
        const to = a.to;
        if (to === 'closet') return setTab('wardrobe');
        if (to === 'style') return setTab('stylist');
        if (to === 'shop' || to === 'finds') {
          setShopView(to === 'finds' ? 'live' : 'catalog');
          return setTab('shop');
        }
        if (to === 'pack' && a.pack && Object.keys(a.pack).length) dispatch({ type: 'pack', pack: a.pack });
        setOutfitsView(to === 'planner' ? 'planner' : to === 'pack' ? 'pack' : 'mix');
        return setTab('outfits');
      }
    }
  };

  const detailItem = modal?.kind === 'detail' ? lookup.get(modal.id) : undefined;

  const goOutfits = (v: OutfitsView) => {
    setOutfitsView(v);
    setTab('outfits');
  };
  const goShop = (v: 'live' | 'catalog') => {
    setShopView(v);
    setTab('shop');
  };
  const createActions: Shortcut[] = [
    ...(caps.finds ? [{ label: 'From a screenshot', icon: 'search' as const, run: () => setModal({ kind: 'lens' }) }] : []),
    { label: 'Type them in', icon: 'edit', run: () => setModal({ kind: 'form', mode: 'wardrobe' }) },
    { label: 'Something from a store', icon: 'heart', run: () => setModal({ kind: 'form', mode: 'find' }) },
  ];
  const shortcuts: Partial<Record<Tab, Shortcut[]>> = {
    ask: [
      { label: 'New chat', icon: 'newChat', run: () => (dispatch({ type: 'newChat' }), setTab('ask')) },
      { label: 'Past chats', icon: 'menu', run: () => (setTab('ask'), setDrawerSignal((n) => n + 1)) },
      { label: 'Settings', icon: 'settings', run: () => setModal({ kind: 'settings' }) },
    ],
    wardrobe: [
      { label: 'Add a piece', icon: 'plus', run: () => setModal({ kind: 'form', mode: 'wardrobe' }) },
      { label: 'Search the closet', icon: 'search', run: () => setSearchOpen(true) },
    ],
    outfits: [
      { label: 'Mix and match', icon: 'shuffle', run: () => goOutfits('mix') },
      { label: 'Plan the week', icon: 'calendar', run: () => goOutfits('planner') },
      { label: 'Pack a trip', icon: 'bag', run: () => goOutfits('pack') },
      { label: 'Saved looks', icon: 'heart', run: () => goOutfits('saved') },
    ],
    shop: [
      { label: 'Picked for you', icon: 'sparkle', run: () => goShop('live') },
      { label: 'Browse the shop', icon: 'bag', run: () => goShop('catalog') },
      { label: 'Save from a store', icon: 'heart', run: () => setModal({ kind: 'form', mode: 'find' }) },
    ],
  };
  const order = TABS.map((t) => t.id);
  /** A page swiped past its last word carries on to the next tab. */
  const onEdge = (dir: 'left' | 'right') => {
    const next = order[order.indexOf(tab) + (dir === 'left' ? 1 : -1)];
    if (next) setTab(next, dir);
  };
  useSwipe(mainRef, {
    enabled: !modal && !searchOpen,
    onLeft: () => {
      const i = order.indexOf(tab);
      if (i < order.length - 1) setTab(order[i + 1], 'left');
    },
    onRight: () => {
      const i = order.indexOf(tab);
      if (i > 0) setTab(order[i - 1], 'right');
      else if (tab === 'ask') setDrawerSignal((n) => n + 1);
    },
  });

  const onRestore = async (file: File) => {
              try {
                setRestoring(await readBackup(file));
              } catch (e) {
                flash((e as Error).message);
              }
            };
  const restorePending =
              restoring
                ? {
                    count: restoring.wardrobe.length,
                    confirm: () => {
                      const before = state;
                      dispatch({ type: 'replace', state: restoring });
                      setRestoring(null);
                      flash('Wardrobe restored', () => {
                        dispatch({ type: 'replace', state: before });
                        setToast(null);
                      });
                    },
                    cancel: () => setRestoring(null),
                  }
                : undefined;
  const aiBusy = useAiBusy();
  const [launching, setLaunching] = useState(true);
  // After the opening has fully left, so its clean-up doesn't take the next entrance with it.
  useEffect(() => {
    if (!launching) markLaunched();
  }, [launching]);
  useGlide();
  useMicro();
  useEffect(() => {
    // Pause the ambient background when the app is not on screen.
    const sync = () => document.documentElement.classList.toggle('hidden-tab', document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  return (
    <>
    <div className="app">
      <header className={`top on-${tab}`}>
        <div className="brand">
          <span className="logo-mark">
            <Orb size={34} mood={aiBusy ? 'thinking' : 'hello'} alive={aiBusy} />
          </span>
          <span className="logo">
            <span className="logo-word">Hanger</span>
            <span className="logo-page" aria-hidden="true">
              Hanger
            </span>
          </span>
        </div>
        <NavBar
          tabs={TABS}
          tab={tab}
          onTab={(t) => {
            setToast((cur) => (cur?.undo ? cur : null));
            setTab(t);
          }}
          badge={{ shop: liveNew }}
          small={small}
          onSearch={() => setSearchOpen(true)}
          onPhotos={(files) => setModal({ kind: 'bulk', files })}
          create={createActions}
          shortcuts={shortcuts}
        />
        <button className="gear" onClick={() => setModal({ kind: 'settings' })} aria-label="Settings">
          <Icon name="settings" size={20} />
        </button>
      </header>

      <main ref={mainRef} className={swipeDir ? `enter-${swipeDir}-${flip % 2}` : undefined}>
        {tab === 'ask' && (
          <Ask
            key={askDraft.n}
            draft={askDraft.text}
            drawerSignal={drawerSignal}
            ctx={assistantCtx}
            turns={state.chat ?? []}
            setTurns={(turns) => dispatch({ type: 'chat', turns })}
            chats={state.chats ?? []}
            onNewChat={() => dispatch({ type: 'newChat' })}
            onOpenChat={(id) => dispatch({ type: 'openChat', id })}
            onDeleteChat={(id) => dispatch({ type: 'deleteChat', id })}
            ai={caps.stylist}
            wished={wished}
            onOpen={open}
            onTryOn={tryOn}
            onSaveOutfit={(items, score, reasons) => saveOutfit(items, score, reasons)}
            onToggleWish={toggleWish}
            onAction={runAction}
            onPlanAll={planAll}
            onPhotos={(files) => setModal({ kind: 'bulk', files })}
            onManual={() => setModal({ kind: 'form', mode: 'wardrobe' })}
            today={
              // Waits for the welcome screen to close, so your first look makes its entrance in front of you.
              welcome ? undefined : <TodayCard key={today}
                planned={(state.plans?.[today] ?? []).map((id) => lookup.get(id)).filter((i): i is Item => !!i && !i.away)}
                logged={loggedToday}
                onUndo={
                  loggedToday.length
                    ? () => {
                        dispatch({ type: 'wearItems', ids: [], day: today, outfit: true });
                        flash('Today’s log removed');
                      }
                    : undefined
                }
                place={state.weatherPlace}
                wardrobe={available}
                wornToday={state.wornToday}
                // The card itself turns to "Wearing today … Undo": no second note over it.
                onWear={(ids) => {
                  dispatch({ type: 'wearItems', ids, day: dayKey(), outfit: true });
                  void tap('success');
                }}
                onTryOn={tryOn}
                onOpen={open}
              />
            }
          />
        )}
        {tab === 'wardrobe' && (
          <Wardrobe
            wardrobe={state.wardrobe}
            onOpen={open}
            onShopCategory={(c) => {
              setShopCategory(c);
              setTab('shop');
            }}
            onManual={() => setModal({ kind: 'form', mode: 'wardrobe' })}
            onLoadStarter={() => dispatch({ type: 'replace', state: { ...STARTER, outfits: state.outfits } })}
            onClear={() => {
              const before = state;
              dispatch({ type: 'replace', state: { ...EMPTY, body: state.body, findsSettings: state.findsSettings } });
              flash('Closet cleared', () => {
                dispatch({ type: 'replace', state: before });
                setToast(null);
              });
            }}
            cloud={cloud}
            wornToday={state.wornToday}
            sampleNoticeHidden={state.sampleNoticeHidden}
            onWear={wearToday}
            loggedToday={loggedToday}
            onUndoWear={
              loggedToday.length
                ? () => {
                    dispatch({ type: 'wearItems', ids: [], day: today, outfit: true });
                    flash('Today’s log removed');
                  }
                : undefined
            }
            plannedTomorrow={(state.plans?.[tomorrow] ?? []).map((id) => lookup.get(id)).filter((i): i is Item => !!i)}
            onPlanTomorrow={() => {
              setPlannerDay({ day: tomorrow, n: Date.now() });
              setOutfitsView('planner');
              setTab('outfits');
            }}
            shopNudges={state.shopNudges !== false}
            onTryOn={tryOn}
            onHideSample={() => dispatch({ type: 'hideSampleNotice' })}
            onBulk={(files) => setModal({ kind: 'bulk', files })}
            plannedToday={(state.plans?.[today] ?? []).map((id) => lookup.get(id)).filter((i): i is Item => !!i && !i.away)}
            weatherPlace={state.weatherPlace}
            onSetupWeather={() => setModal({ kind: 'settings' })}
            onSearch={() => setSearchOpen(true)}
            onEdge={onEdge}
            onAllBack={() => {
              dispatch({ type: 'setAway', ids: state.wardrobe.map((i) => i.id), away: false });
              flash('Everything is back in the closet');
            }}
            onBackup={async () => {
              try {
                if ((await exportBackup(state)) === 'saved') flash('Backup saved');
              } catch (e) {
                flash((e as Error).message);
              }
            }}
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
            view={shopView}
            setView={setShopView}
            liveNew={liveNew}
            hasLive={caps.finds || state.finds.length > 0}
            rank={shopRank}
            onSearch={() => setSearchOpen(true)}
            onEdge={onEdge}
            live={
              <LiveFinds
                finds={state.finds.filter((f) => !owned.has(f.id))}
                wardrobe={state.wardrobe}
                settings={state.findsSettings}
                available={caps.finds}
                checkedAt={state.findsCheckedAt}
                viewedAt={state.findsViewedAt}
                checking={checking}
                error={findsError}
                wished={wished}
                owned={owned}
                onOwn={ownFromStore}
                onCheck={() => checkFinds(false)}
                onSettings={(settings) => dispatch({ type: 'findsSettings', settings })}
                onViewed={() => dispatch({ type: 'findsViewed' })}
                onOpen={open}
                onToggleWish={toggleWish}
              />
            }
          />
        )}
        {tab === 'outfits' && (
          <Outfits
            onPhotos={(files) => setModal({ kind: 'bulk', files })}
            onManual={() => setModal({ kind: 'form', mode: 'wardrobe' })}
            wardrobe={available}
            wishlist={state.wishlist}
            owned={owned}
            lock={lock}
            setLock={setLock}
            savedKeys={savedKeys}
            onSave={saveOutfit}
            onTryOn={tryOn}
            view={outfitsView}
            setView={(v) => {
              setToast((cur) => (cur?.undo ? cur : null));
              setOutfitsView(v);
            }}
            onEdge={onEdge}
            saved={
              <SavedLooks
                outfits={state.outfits}
                owned={owned}
                resolve={(id) => lookup.get(id)}
                onTryOn={tryOn}
                onWear={(o) => {
                  const before = state;
                  dispatch({ type: 'wearOutfit', id: o.id });
                  flash('Logged for today', () => {
                    dispatch({ type: 'replace', state: before });
                    setToast(null);
                  });
                }}
                onRename={(id, name) => dispatch({ type: 'renameOutfit', id, name })}
                onGoMix={() => setOutfitsView('mix')}
                onRemove={(id) => {
                  const before = state.outfits;
                  dispatch({ type: 'removeOutfit', id });
                  flash('Outfit removed', () => {
                    dispatch({ type: 'replace', state: { ...state, outfits: before } });
                    setToast(null);
                  });
                }}
              />
            }
            pack={
              <PackPlanner
                wardrobe={available}
                onOpen={open}
                onTryOn={tryOn}
                state={state.pack}
                onChange={(pack) => dispatch({ type: 'pack', pack })}
                plans={state.plans ?? {}}
                onPlan={(start, days) => {
                  const before = state;
                  const [y, m, d] = start.split('-').map(Number);
                  const plans: Record<string, string[]> = {};
                  days.forEach((ids, n) => (plans[dayKey(new Date(y, m - 1, d + n))] = ids));
                  dispatch({ type: 'planMany', plans });
                  flash(`Planned ${days.length} ${days.length === 1 ? 'day' : 'days'}`, () => {
                    dispatch({ type: 'replace', state: before });
                    setToast(null);
                  }, {
                    label: 'Open Planner',
                    run: () => {
                      setPlannerDay({ day: start, n: Date.now() });
                      setOutfitsView('planner');
                      setToast(null);
                    },
                  });
                }}
              />
            }
            planner={
              <Planner
                key={plannerDay?.n ?? 0}
                initialDay={plannerDay?.day}
                forecast={forecast}
                wardrobe={available}
                outfits={state.outfits}
                wearLog={state.wearLog ?? []}
                plans={state.plans ?? {}}
                owned={owned}
                resolve={(id) => lookup.get(id)}
                onPlan={(day, itemIds) => {
                  dispatch({ type: 'plan', day, itemIds });
                  void tap('success');
                }}
                onPlanAll={planAll}
                onWear={wearToday}
                onLog={(day, ids) => {
                  const before = state;
                  dispatch({ type: 'wearItems', ids, day, outfit: true });
                  flash(ids.length ? 'Added to your diary' : 'Cleared', () => {
                    dispatch({ type: 'replace', state: before });
                    setToast(null);
                  });
                }}
                onOpen={open}
                onTryOn={tryOn}
              />
            }
          />
        )}
      </main>

      {detailItem && (
        <Modal onClose={close} wide>
          <ItemDetail
            item={detailItem}
            wardrobe={available}
            owned={owned}
            wished={wished}
            savedKeys={savedKeys}
            onWish={toggleWish}
            onUnwish={(id) => dispatch({ type: 'unwish', id })}
            onPhotos={(files) => setModal({ kind: 'bulk', files })}
            onBuy={(item) => {
              dispatch({ type: 'buy', item });
              flash(`${item.name} added to your closet`);
            }}
            onEdit={(item) => setModal({ kind: 'form', mode: owned.has(item.id) ? 'wardrobe' : 'find', item })}
            onRemove={(item) => {
              const index = state.wardrobe.findIndex((w) => w.id === item.id);
              dispatch({ type: 'removeItem', id: item.id });
              flash(`Removed ${item.name}`, () => {
                dispatch({ type: 'restoreItem', item, index });
                setToast(null);
              });
              setLock((l) => l.filter((x) => x.id !== item.id));
              close();
            }}
            onDismiss={
              state.finds.some((f) => f.id === detailItem.id)
                ? (item) => {
                    dispatch({ type: 'findDismiss', id: item.id });
                    close();
                  }
                : undefined
            }
            onBuildAround={(item) => {
              setLock([item]);
              setTab('outfits');
              setOutfitsView('ideas');
              close();
            }}
            onSaveOutfit={(items, score, reasons) => saveOutfit(items, score, reasons)}
            onTryOn={tryOn}
            onAway={(item, away) => {
              dispatch({ type: 'setAway', ids: [item.id], away });
              flash(away ? `${item.name} is in the laundry` : `${item.name} is back in your closet`);
            }}
            onWore={(item) => {
              const before = state;
              dispatch({ type: 'wearItems', ids: [item.id] });
              flash(`Logged ${item.name} for today`, () => {
                dispatch({ type: 'replace', state: before });
                setToast(null);
              });
            }}
          />
        </Modal>
      )}

      {modal?.kind === 'form' && (
        <Modal onClose={close}>
          <ItemForm
            key={formKey}
            mode={modal.mode}
            initial={modal.item}
            autoFill={!!caps.describe && hasAiConsent()}
            wardrobe={state.wardrobe}
            onSubmit={(item) => {
              if (modal.item) dispatch({ type: 'updateItem', item });
              else if (modal.mode === 'find') dispatch({ type: 'wish', item });
              else dispatch({ type: 'addItem', item });
              setModal({ kind: 'detail', id: item.id });
            }}
            onSubmitAll={
              modal.mode === 'wardrobe' && !modal.item
                ? (items) => {
                    dispatch({ type: 'addItems', items });
                    flash(`Added ${items.length} pieces`);
                    close();
                    setTab('wardrobe');
                  }
                : undefined
            }
            onSubmitAnother={
              modal.mode === 'wardrobe' && !modal.item
                ? (item) => {
                    dispatch({ type: 'addItem', item });
                    flash(`Added ${item.name}`);
                    setFormKey((k) => k + 1);
                  }
                : undefined
            }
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
            onSave={(items, score, reasons) => {
              saveOutfit(items, score, reasons);
              flash('Outfit saved');
            }}
          />
        </Modal>
      )}

      {modal?.kind === 'bulk' && (
        <Modal onClose={close} wide>
          <BulkAdd
            files={modal.files}
            autoFill={!!caps.describe && hasAiConsent()}
            onCancel={close}
            onLeft={(items) =>
              flash(`${plural(items.length, 'piece')} not added`, undefined, {
                label: items.length === 1 ? 'Add it' : 'Add them',
                run: () => {
                  dispatch({ type: 'addItems', items });
                  flash(`Added ${plural(items.length, 'piece')}`);
                },
              })
            }
            onAdd={(items) => {
              dispatch({ type: 'addItems', items });
              close();
              flash(`Added ${plural(items.length, 'piece')}`);
            }}
          />
        </Modal>
      )}

      {searchOpen && (
        <SearchSheet
          closet={state.wardrobe}
          saved={[...state.wishlist, ...state.finds]}
          shop={CATALOG}
          onClose={() => setSearchOpen(false)}
          onPick={(item) => {
            setSearchOpen(false);
            open(item);
          }}
          onAsk={(text) => {
            setSearchOpen(false);
            setAskDraft((d) => ({ text, n: d.n + 1 }));
            setTab('ask');
          }}
        />
      )}
      {modal?.kind === 'add' && (
        <Modal onClose={close}>
          <AddSheet
            onPhotos={(files) => setModal({ kind: 'bulk', files })}
            onManual={() => setModal({ kind: 'form', mode: 'wardrobe' })}
            onFind={() => setModal({ kind: 'form', mode: 'find' })}
            onLens={() => setModal({ kind: 'lens' })}
          />
        </Modal>
      )}

      {modal?.kind === 'lens' && (
        <Modal onClose={close} wide>
          <StoreSearch
            mode="own"
            wardrobe={state.wardrobe}
            settings={state.findsSettings}
            available={caps.finds}
            wished={wished}
            owned={owned}
            onToggleWish={toggleWish}
            onOwn={ownFromStore}
          />
        </Modal>
      )}

      {modal?.kind === 'settings' && (
        <Modal onClose={close}>
          <Settings
            state={{ ...state, aiConsent }}
            cloud={cloud}
            onTheme={(theme) => dispatch({ type: 'prefs', prefs: { theme } })}
            onCurrency={(currency) => dispatch({ type: 'prefs', prefs: { currency } })}
            onShopNudges={(shopNudges) => dispatch({ type: 'prefs', prefs: { shopNudges } })}
            onPlace={(weatherPlace) => dispatch({ type: 'prefs', prefs: { weatherPlace } })}
            onConsent={(aiConsent) => dispatch({ type: 'prefs', prefs: { aiConsent, aiConsentFor: provider } })}
            provider={provider}
            onBackup={async () => {
              try {
                if ((await exportBackup(state)) === 'saved') flash('Backup saved');
              } catch (e) {
                flash((e as Error).message);
              }
            }}
            onDeleteAll={async () => {
              try {
                await deleteBackup();
              } catch {
                flash('The online copy couldn’t be reached, so nothing was deleted. Try again when you’re online.');
                return;
              }
              dispatch({ type: 'replace', state: { ...EMPTY, welcomed: true, theme: state.theme } });
              close();
              setTab('wardrobe');
              flash('All your data was deleted');
            }}
            onShowWelcome={() => (close(), setWelcome(true))}
            onRestore={onRestore}
            restorePending={restorePending}
            hasAi={caps.stylist || caps.finds || caps.tryon || !!caps.describe}
          />
        </Modal>
      )}

      {welcome && (
        <Modal onClose={() => (setWelcome(false), dispatch({ type: 'prefs', prefs: { welcomed: true } }))}>
          <Welcome
            onDone={(start) => {
              setWelcome(false);
              dispatch({ type: 'prefs', prefs: { welcomed: true } });
              setTab(start === 'own' ? 'wardrobe' : 'ask');
              window.setTimeout(() => window.scrollTo({ top: 0 }), 50);
              if (start === 'own') {
                if (state.wardrobe.every((i) => i.id.startsWith('own-') && !i.image?.startsWith('data:'))) dispatch({ type: 'replace', state: { ...state, ...EMPTY, welcomed: true, theme: state.theme, aiConsent: state.aiConsent, aiConsentFor: state.aiConsentFor } });
              }
            }}
          />
        </Modal>
      )}

      {consentAsk && (
        <Modal onClose={() => (consentAsk(false), setConsentAsk(null))}>
          <ConsentDialog
            provider={provider}
            onChoose={(ok) => {
              dispatch({ type: 'prefs', prefs: { aiConsent: ok ? 'granted' : 'denied', aiConsentFor: provider } });
              setConsentState(ok ? 'granted' : 'denied');
              consentAsk(ok);
              setConsentAsk(null);
            }}
          />
        </Modal>
      )}

      {toast && (
        <div className="toast" role="status">
          {toast.msg}
          {toast.undo && (
            <button className="toast-undo" onClick={toast.undo}>
              Undo
            </button>
          )}
          {toast.action && (
            <button className="toast-undo" onClick={toast.action.run}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
      {launching && <Launch onDone={() => setLaunching(false)} />}
    </div>
    </>
  );
}
