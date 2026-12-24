import fs from 'node:fs';
import path from 'node:path';
import { getRecipes } from '../../lib/recipes';

export function getStaticPaths() {
  return getRecipes()
    .filter((r) => r.imageUrl && r.imagePath)
    .map((r) => ({
      params: { file: path.basename(r.imageUrl!) },
      props: { imagePath: r.imagePath! },
    }));
}

const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
};

export function GET({ props }: { props: { imagePath: string } }) {
  const bytes = fs.readFileSync(props.imagePath);
  return new Response(bytes, {
    headers: { 'Content-Type': TYPES[path.extname(props.imagePath).toLowerCase()] ?? 'application/octet-stream' },
  });
}
