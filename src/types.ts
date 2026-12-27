export type Category = 'top' | 'bottom' | 'dress' | 'outerwear' | 'shoes' | 'accessory';
export type Style = 'casual' | 'smart' | 'formal' | 'sporty' | 'street';
export type Season = 'spring' | 'summer' | 'fall' | 'winter';
export type Shape =
  | 'tee' | 'shirt' | 'blouse' | 'knit' | 'cardigan' | 'hoodie'
  | 'jacket' | 'blazer' | 'coat'
  | 'jeans' | 'trousers' | 'shorts' | 'skirt'
  | 'dress' | 'jumpsuit'
  | 'sneakers' | 'boots' | 'dressShoes' | 'heels' | 'flats' | 'sandals'
  | 'bag' | 'cap' | 'beanie' | 'scarf' | 'belt' | 'tie' | 'sunglasses' | 'watch' | 'jewelry' | 'gloves';

export interface Item {
  id: string;
  name: string;
  shape: Shape;
  category: Category;
  /** Hex color, e.g. #1b1b1b */
  color: string;
  styles: Style[];
  seasons: Season[];
  brand?: string;
  /** Shop-only fields */
  store?: string;
  price?: number;
  /** ISO currency code; USD when missing. */
  currency?: string;
  /** Live web finds: why it was picked, and when. */
  why?: string;
  foundAt?: number;
  /** Store search by photo: the exact product, or a look-alike. */
  match?: 'exact' | 'similar';
  /** Wear tracking for owned pieces. */
  worn?: number;
  lastWorn?: number;
  /** In the wash / at the tailor: skipped by outfit suggestions until it's back. */
  away?: boolean;
  url?: string;
  /** Photo: a data URL (your own upload) or an https URL (stock / store photo). */
  image?: string;
  /** Attribution for stock photos, e.g. the Unsplash photographer. */
  imageCredit?: { name: string; url: string };
  /** Signed path to Hanger's shopping link (/api/go?...), set by the server for store finds. */
  buy?: string;
  addedAt: number;
}

export interface SavedOutfit {
  id: string;
  itemIds: string[];
  score: number;
  reasons: string[];
  occasion: Style | 'any';
  savedAt: number;
  worn: number;
  /** Your own name for the look, e.g. "Monday meetings". */
  name?: string;
}

export const STYLES: Style[] = ['casual', 'smart', 'formal', 'sporty', 'street'];
export const SEASONS: Season[] = ['spring', 'summer', 'fall', 'winter'];
export const CATEGORIES: Category[] = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'];

export const CATEGORY_LABEL: Record<Category, string> = {
  top: 'Tops',
  bottom: 'Bottoms',
  dress: 'Dresses & jumpsuits',
  outerwear: 'Outerwear',
  shoes: 'Shoes',
  accessory: 'Accessories',
};

export const SHAPES: Record<Shape, { label: string; category: Category }> = {
  tee: { label: 'T-shirt', category: 'top' },
  shirt: { label: 'Shirt', category: 'top' },
  blouse: { label: 'Blouse', category: 'top' },
  knit: { label: 'Sweater', category: 'top' },
  cardigan: { label: 'Cardigan', category: 'top' },
  hoodie: { label: 'Hoodie', category: 'top' },
  jacket: { label: 'Jacket', category: 'outerwear' },
  blazer: { label: 'Blazer', category: 'outerwear' },
  coat: { label: 'Coat', category: 'outerwear' },
  jeans: { label: 'Jeans', category: 'bottom' },
  trousers: { label: 'Trousers', category: 'bottom' },
  shorts: { label: 'Shorts', category: 'bottom' },
  skirt: { label: 'Skirt', category: 'bottom' },
  dress: { label: 'Dress', category: 'dress' },
  jumpsuit: { label: 'Jumpsuit', category: 'dress' },
  sneakers: { label: 'Sneakers', category: 'shoes' },
  boots: { label: 'Boots', category: 'shoes' },
  dressShoes: { label: 'Loafers / dress shoes', category: 'shoes' },
  heels: { label: 'Heels', category: 'shoes' },
  flats: { label: 'Flats', category: 'shoes' },
  sandals: { label: 'Sandals', category: 'shoes' },
  bag: { label: 'Bag', category: 'accessory' },
  cap: { label: 'Cap', category: 'accessory' },
  beanie: { label: 'Beanie', category: 'accessory' },
  scarf: { label: 'Scarf', category: 'accessory' },
  belt: { label: 'Belt', category: 'accessory' },
  tie: { label: 'Tie', category: 'accessory' },
  sunglasses: { label: 'Sunglasses', category: 'accessory' },
  watch: { label: 'Watch', category: 'accessory' },
  jewelry: { label: 'Jewelry', category: 'accessory' },
  gloves: { label: 'Gloves', category: 'accessory' },
};

export interface StyleProfile {
  styleName: string;
  summary: string;
  keywords: string[];
  palette: { name: string; hex: string }[];
  recommendations: { itemId: string; reason: string }[];
  outfits: { title: string; itemIds: string[]; why: string }[];
  lookFor: { name: string; why: string }[];
  tips: string[];
  source: 'ai' | 'device';
  createdAt: number;
}

export interface FindsSettings {
  /** Look for new finds automatically. */
  enabled: boolean;
  every: 'day' | '3days' | 'week';
  notify: boolean;
  maxPrice?: number;
  currency: string;
  region?: string;
}

export interface BodyProfile {
  /** Full-body photo used for try-on (data URL). Stays on this device unless you use AI try-on. */
  photo?: string;
  skin: string;
  build: 'slim' | 'regular' | 'broad';
  /** Avatar figure: straight or curvy (narrower waist, fuller hips). */
  figure?: 'straight' | 'curvy';
}

/** Something you did with a piece. The recommender learns your taste from these. */
export type SignalKind = 'view' | 'click' | 'wish' | 'unwish' | 'dismiss' | 'buy' | 'tryon';

export interface Signal {
  k: SignalKind;
  id: string;
  shape: Shape;
  color: string;
  styles: Style[];
  price?: number;
  store?: string;
  t: number;
}
