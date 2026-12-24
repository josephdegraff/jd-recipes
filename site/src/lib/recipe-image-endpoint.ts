import fs from 'node:fs';
import path from 'node:path';
import { getRecipes } from './recipes';

/* Image endpoints live at /recipe-images/<course>-<slug>.<ext> via
 * extension-suffixed route files ([file].jpg.ts etc.). A bare [file].ts
 * endpoint breaks in dev under trailingSlash: 'always' — Astro only
 * matches it with a trailing slash after the filename, so <img> requests
 * for ".../mains-foo.jpg" 404. Extension routes (like rss.xml.ts) are
 * exempt from trailing-slash handling in both dev and build. */

const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
};

export function imageStaticPaths(ext: string) {
  return getRecipes()
    .filter((r) => r.imageUrl && r.imagePath && r.imageUrl.toLowerCase().endsWith(ext))
    .map((r) => ({
      params: { file: path.basename(r.imageUrl!, path.extname(r.imageUrl!)) },
    }));
}

export function imageGET(ext: string) {
  return ({ params }: { params: { file: string } }) => {
    const recipe = getRecipes().find(
      (r) => r.imageUrl && r.imagePath &&
        path.basename(r.imageUrl).toLowerCase() === `${params.file}${ext}`.toLowerCase(),
    );
    if (!recipe?.imagePath || !fs.existsSync(recipe.imagePath)) {
      return new Response('not found', { status: 404 });
    }
    const bytes = fs.readFileSync(recipe.imagePath);
    return new Response(bytes, {
      headers: {
        'Content-Type': TYPES[path.extname(recipe.imagePath).toLowerCase()] ?? 'application/octet-stream',
      },
    });
  };
}
