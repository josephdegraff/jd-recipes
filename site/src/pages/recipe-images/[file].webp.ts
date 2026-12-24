import { imageStaticPaths, imageGET } from '../../lib/recipe-image-endpoint';

export function getStaticPaths() {
  return imageStaticPaths('.webp');
}

export const GET = imageGET('.webp');
