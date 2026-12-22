// Product photos: the artifact can't load images from other sites, so ship small transparent cut-outs.
import { cpSync, rmSync } from 'node:fs';

cpSync('assets-artifact/cutouts', 'dist-artifact/cutouts', { recursive: true });
// The outlines are only for photos loaded from stores.
rmSync('dist-artifact/masks', { recursive: true, force: true });
console.log('Copied product photos for the artifact build');
