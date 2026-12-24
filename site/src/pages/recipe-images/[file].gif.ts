import { imageStaticPaths, imageGET } from '../../lib/recipe-image-endpoint';

export function getStaticPaths() {
  return imageStaticPaths('.gif');
}

export const GET = imageGET('.gif');
