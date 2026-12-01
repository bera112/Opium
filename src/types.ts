export type Category = 'top' | 'bottom' | 'dress' | 'outerwear' | 'shoes' | 'accessory';
export type Style = 'casual' | 'smart' | 'formal' | 'sporty' | 'street';
export type Season = 'spring' | 'summer' | 'fall' | 'winter';
export type Shape =
  | 'tee' | 'shirt' | 'knit' | 'hoodie'
  | 'jacket' | 'blazer' | 'coat'
  | 'jeans' | 'trousers' | 'shorts' | 'skirt'
  | 'dress'
  | 'sneakers' | 'boots' | 'dressShoes'
  | 'bag' | 'cap' | 'beanie' | 'scarf';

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
  url?: string;
  /** Resized photo as a data URL */
  image?: string;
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
}

export const STYLES: Style[] = ['casual', 'smart', 'formal', 'sporty', 'street'];
export const SEASONS: Season[] = ['spring', 'summer', 'fall', 'winter'];
export const CATEGORIES: Category[] = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'];

export const CATEGORY_LABEL: Record<Category, string> = {
  top: 'Tops',
  bottom: 'Bottoms',
  dress: 'Dresses',
  outerwear: 'Outerwear',
  shoes: 'Shoes',
  accessory: 'Accessories',
};

export const SHAPES: Record<Shape, { label: string; category: Category }> = {
  tee: { label: 'T-shirt', category: 'top' },
  shirt: { label: 'Shirt', category: 'top' },
  knit: { label: 'Sweater', category: 'top' },
  hoodie: { label: 'Hoodie', category: 'top' },
  jacket: { label: 'Jacket', category: 'outerwear' },
  blazer: { label: 'Blazer', category: 'outerwear' },
  coat: { label: 'Coat', category: 'outerwear' },
  jeans: { label: 'Jeans', category: 'bottom' },
  trousers: { label: 'Trousers', category: 'bottom' },
  shorts: { label: 'Shorts', category: 'bottom' },
  skirt: { label: 'Skirt', category: 'bottom' },
  dress: { label: 'Dress', category: 'dress' },
  sneakers: { label: 'Sneakers', category: 'shoes' },
  boots: { label: 'Boots', category: 'shoes' },
  dressShoes: { label: 'Dress shoes', category: 'shoes' },
  bag: { label: 'Bag', category: 'accessory' },
  cap: { label: 'Cap', category: 'accessory' },
  beanie: { label: 'Beanie', category: 'accessory' },
  scarf: { label: 'Scarf', category: 'accessory' },
};
