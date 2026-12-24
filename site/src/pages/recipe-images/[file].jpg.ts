import { imageStaticPaths, imageGET } from '../../lib/recipe-image-endpoint';

export function getStaticPaths() {
  return imageStaticPaths('.jpg');
}

export const GET = imageGET('.jpg');
