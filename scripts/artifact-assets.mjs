// Product photos: the artifact can't load images from other sites, so ship small transparent cut-outs.
import { cpSync } from 'node:fs';

cpSync('assets-artifact/cutouts', 'dist-artifact/cutouts', { recursive: true });
console.log('Copied product photos for the artifact build');
