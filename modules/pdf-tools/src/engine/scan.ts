export const scanLimits = { maxFiles:20, maxBytes:100_000_000 };
export const photoKinds = ["jpeg","png","webp","heic","heif","avif","gif","bmp","tiff"];
export const scanTypes = photoKinds.map(kind => "image/" + kind);

export type Turn = 0 | 90 | 180 | 270;
export const edges = ["top","right","bottom","left"] as const;
export type Edge = typeof edges[number];
export type Crop = Record<Edge,number>;
export const fullPage: Crop = { top:0, right:0, bottom:0, left:0 };

export function turnCrop({ top, right, bottom, left }: Crop): Crop {
  return { top:left, right:top, bottom:right, left:bottom };
}

/** Crop amounts refer to visible edges. Convert each edge to a pixel boundary only once. */
export function scanBounds(w: number, h: number, crop: Crop) {
  if (![w,h].every(n => Number.isInteger(n) && n > 0) ||
    !edges.every(edge => Number.isFinite(crop[edge]) && crop[edge] >= 0) ||
    crop.left+crop.right > 95 || crop.top+crop.bottom > 95) throw new RangeError();
  const x = Math.min(w-1, Math.round(w*crop.left/100));
  const y = Math.min(h-1, Math.round(h*crop.top/100));
  const width = Math.max(1,Math.round(w*(100-crop.right)/100)-x);
  const height = Math.max(1,Math.round(h*(100-crop.bottom)/100)-y);
  return {x,y,width,height};
}
