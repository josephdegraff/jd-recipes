import { imageStaticPaths, imageGET } from '../../lib/recipe-image-endpoint';

export function getStaticPaths() {
  return imageStaticPaths('.avif');
}

export const GET = imageGET('.avif');
