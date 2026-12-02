import type { Item, Season, Shape, Style } from '../types';
import { SHAPES } from '../types';
import { PHOTOS } from './photos';

const ALL: Season[] = ['spring', 'summer', 'fall', 'winter'];
const WARM: Season[] = ['spring', 'summer'];
const MILD: Season[] = ['spring', 'summer', 'fall'];
const COOL: Season[] = ['fall', 'winter'];
const NOT_SUMMER: Season[] = ['spring', 'fall', 'winter'];

function make(id: string, name: string, shape: Shape, color: string, styles: Style[], seasons: Season[], extra: Partial<Item> = {}): Item {
  const photo = PHOTOS[id];
  const image = photo ? { image: photo.url, imageCredit: { name: photo.name, url: `${photo.profile}?utm_source=hanger&utm_medium=referral` } } : {};
  return { id, name, shape, category: SHAPES[shape].category, color, styles, seasons, addedAt: 0, ...image, ...extra };
}

/** A small starter closet so the app is useful on first open. Users can clear it. */
export const STARTER_WARDROBE: Item[] = [
  make('own-white-tee', 'White cotton tee', 'tee', '#f4f4f0', ['casual', 'street', 'sporty'], ALL),
  make('own-black-tee', 'Black tee', 'tee', '#1b1b1b', ['casual', 'street'], ALL),
  make('own-oxford', 'Sky oxford shirt', 'shirt', '#a9c4e0', ['smart', 'casual'], MILD),
  make('own-grey-knit', 'Grey crewneck sweater', 'knit', '#9a9a9a', ['casual', 'smart'], COOL),
  make('own-hoodie', 'Charcoal hoodie', 'hoodie', '#3d3f43', ['casual', 'street', 'sporty'], NOT_SUMMER),
  make('own-jeans', 'Indigo straight jeans', 'jeans', '#2f4060', ['casual', 'street', 'smart'], ALL),
  make('own-chinos', 'Beige chinos', 'trousers', '#cdb894', ['smart', 'casual'], MILD),
  make('own-black-trousers', 'Black tailored trousers', 'trousers', '#1b1b1b', ['smart', 'formal'], ALL),
  make('own-olive-shorts', 'Olive shorts', 'shorts', '#556b2f', ['casual', 'sporty'], WARM),
  make('own-white-sneakers', 'White leather sneakers', 'sneakers', '#f2f2ee', ['casual', 'street', 'smart', 'sporty'], ALL),
  make('own-brown-boots', 'Brown leather boots', 'boots', '#6b4426', ['casual', 'smart'], COOL),
  make('own-loafers', 'Black loafers', 'dressShoes', '#1b1b1b', ['smart', 'formal'], ALL),
  make('own-camel-coat', 'Camel wool coat', 'coat', '#b98a55', ['smart', 'formal', 'casual'], COOL),
  make('own-denim-jacket', 'Denim jacket', 'jacket', '#5878a0', ['casual', 'street'], NOT_SUMMER),
  make('own-beanie', 'Burgundy beanie', 'beanie', '#6d2232', ['casual', 'street'], COOL),
  make('own-tote', 'Tan leather tote', 'bag', '#a8743f', ['casual', 'smart'], ALL),
];

const shop = (id: string, name: string, shape: Shape, color: string, styles: Style[], seasons: Season[], price: number, _store?: string) =>
  // Shopping ideas, not real listings: no store name, a typical price, and a store search in the app.
  make(`shop-${id}`, name, shape, color, styles, seasons, { price });

/** Demo store catalog (fictional brands). */
export const CATALOG: Item[] = [
  shop('rust-overshirt', 'Rust corduroy overshirt', 'jacket', '#b4532a', ['casual', 'street'], NOT_SUMMER, 78, 'Field & Fold'),
  shop('forest-knit', 'Forest merino sweater', 'knit', '#2f5d3a', ['casual', 'smart'], COOL, 95, 'Northline'),
  shop('mustard-hoodie', 'Mustard heavyweight hoodie', 'hoodie', '#d4a12a', ['street', 'casual'], NOT_SUMMER, 64, 'Common Thread'),
  shop('cream-cable', 'Cream cable-knit sweater', 'knit', '#efe6d2', ['casual', 'smart'], COOL, 110, 'Maison Ardent'),
  shop('pink-oxford', 'Pink oxford shirt', 'shirt', '#e8b4c0', ['smart', 'casual'], MILD, 58, 'Northline'),
  shop('sage-tee', 'Sage garment-dyed tee', 'tee', '#a7b89a', ['casual', 'street'], MILD, 28, 'Common Thread'),
  shop('cobalt-tee', 'Cobalt boxy tee', 'tee', '#2952a3', ['casual', 'street', 'sporty'], WARM, 26, 'Kiln Studio'),
  shop('linen-shirt', 'Ecru linen shirt', 'shirt', '#efe6d2', ['casual', 'smart'], WARM, 72, 'Field & Fold'),
  shop('lavender-knit', 'Lavender mohair knit', 'knit', '#b9a7d6', ['casual', 'street'], COOL, 120, 'Maison Ardent'),
  shop('navy-polo', 'Navy knit polo', 'shirt', '#22304f', ['smart', 'casual'], MILD, 68, 'Northline'),
  shop('black-denim', 'Black slim jeans', 'jeans', '#222222', ['casual', 'street', 'smart'], ALL, 85, 'Kiln Studio'),
  shop('light-jeans', 'Light-wash relaxed jeans', 'jeans', '#8fa9c9', ['casual', 'street'], MILD, 79, 'Common Thread'),
  shop('grey-wool', 'Grey wool trousers', 'trousers', '#7a7a7a', ['smart', 'formal'], NOT_SUMMER, 130, 'Maison Ardent'),
  shop('cord-trousers', 'Brown corduroy trousers', 'trousers', '#7a5132', ['casual', 'smart'], COOL, 89, 'Field & Fold'),
  shop('track-pants', 'Black track pants', 'trousers', '#1f1f1f', ['sporty', 'street'], ALL, 55, 'Kiln Studio'),
  shop('khaki-shorts', 'Khaki cargo shorts', 'shorts', '#b8a77c', ['casual', 'street'], WARM, 45, 'Common Thread'),
  shop('navy-skirt', 'Navy pleated midi skirt', 'skirt', '#283a5e', ['smart', 'casual'], MILD, 74, 'Maison Ardent'),
  shop('black-slip', 'Black slip dress', 'dress', '#1b1b1b', ['smart', 'formal', 'casual'], ALL, 98, 'Maison Ardent'),
  shop('terracotta-dress', 'Terracotta linen sundress', 'dress', '#c0643f', ['casual'], WARM, 88, 'Field & Fold'),
  shop('olive-bomber', 'Olive bomber jacket', 'jacket', '#556b2f', ['casual', 'street'], NOT_SUMMER, 120, 'Kiln Studio'),
  shop('trench', 'Stone trench coat', 'coat', '#c9b28a', ['smart', 'casual', 'formal'], ['spring', 'fall'], 210, 'Maison Ardent'),
  shop('leather-jacket', 'Black leather jacket', 'jacket', '#1b1b1b', ['street', 'casual'], NOT_SUMMER, 260, 'Kiln Studio'),
  shop('navy-blazer', 'Navy wool blazer', 'blazer', '#22304f', ['smart', 'formal'], NOT_SUMMER, 189, 'Northline'),
  shop('red-puffer', 'Red puffer jacket', 'jacket', '#b3282d', ['casual', 'street', 'sporty'], ['winter'], 165, 'Common Thread'),
  shop('runners', 'Grey running sneakers', 'sneakers', '#b8bcc2', ['sporty', 'casual', 'street'], ALL, 110, 'Kiln Studio'),
  shop('chunky', 'Off-white chunky sneakers', 'sneakers', '#ece7dc', ['street', 'casual'], ALL, 135, 'Common Thread'),
  shop('chelsea', 'Black chelsea boots', 'boots', '#1b1b1b', ['smart', 'casual', 'street'], COOL, 175, 'Northline'),
  shop('suede-loafers', 'Tan suede loafers', 'dressShoes', '#9c6b43', ['smart', 'casual'], MILD, 140, 'Field & Fold'),
  shop('black-tote', 'Black canvas tote', 'bag', '#1f1f1f', ['casual', 'street'], ALL, 35, 'Common Thread'),
  shop('camel-scarf', 'Camel wool scarf', 'scarf', '#b98a55', ['smart', 'casual'], ['winter', 'fall'], 48, 'Northline'),
  shop('navy-cap', 'Navy baseball cap', 'cap', '#22304f', ['casual', 'sporty', 'street'], MILD, 30, 'Kiln Studio'),
  shop('forest-beanie', 'Forest ribbed beanie', 'beanie', '#2f5d3a', ['casual', 'street'], COOL, 25, 'Field & Fold'),
  shop('silk-blouse', 'Ivory silk blouse', 'blouse', '#f1ead9', ['smart', 'formal'], ALL, 95),
  shop('puff-blouse', 'Sky puff-sleeve blouse', 'blouse', '#b9cfe6', ['smart', 'casual'], MILD, 62),
  shop('camel-cardigan', 'Camel button cardigan', 'cardigan', '#b98a55', ['casual', 'smart'], NOT_SUMMER, 88),
  shop('floral-midi', 'Rose floral midi dress', 'dress', '#c86b7a', ['casual', 'smart'], MILD, 115),
  shop('black-jumpsuit', 'Black wide-leg jumpsuit', 'jumpsuit', '#1d1d1d', ['smart', 'formal', 'casual'], ALL, 130),
  shop('denim-skirt', 'Denim A-line skirt', 'skirt', '#5878a0', ['casual', 'street'], MILD, 58),
  shop('black-midi-skirt', 'Black satin midi skirt', 'skirt', '#1b1b1b', ['smart', 'formal'], ALL, 79),
  shop('black-heels', 'Black pointed heels', 'heels', '#1b1b1b', ['smart', 'formal'], ALL, 120),
  shop('nude-heels', 'Sand block heels', 'heels', '#d2b48c', ['smart', 'formal', 'casual'], MILD, 98),
  shop('ballet-flats', 'Black ballet flats', 'flats', '#1f1f1f', ['casual', 'smart'], ALL, 70),
  shop('tan-sandals', 'Tan leather sandals', 'sandals', '#a8743f', ['casual'], WARM, 65),
  shop('brown-belt', 'Brown leather belt', 'belt', '#6b4426', ['casual', 'smart'], ALL, 40),
];
