/**
 * Real product photos for the sample wardrobe and the shop catalog, from Unsplash
 * (free to use under the Unsplash License). Per Unsplash's guidelines the images are
 * hotlinked from images.unsplash.com and each one credits its photographer.
 * Items without an entry fall back to their drawn illustration.
 */
export interface StockPhoto {
  url: string;
  name: string;
  profile: string;
}

export const PHOTOS: Record<string, StockPhoto> = {};
