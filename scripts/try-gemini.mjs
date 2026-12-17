// Usage : node scripts/try-gemini.mjs <clé> <photo.jpg> [note]
import { readFile } from 'node:fs/promises';
import { generateListing } from '../js/gemini.js';
const [key, photo, note = ''] = process.argv.slice(2);
const blob = new Blob([await readFile(photo)], { type: 'image/jpeg' });
console.log(JSON.stringify(await generateListing({ apiKey: key, images: [blob], note }), null, 2));
