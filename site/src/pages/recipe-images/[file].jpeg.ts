import { imageStaticPaths, imageGET } from '../../lib/recipe-image-endpoint';

export function getStaticPaths() {
  return imageStaticPaths('.jpeg');
}

export const GET = imageGET('.jpeg');
