/** Return an ImageKit URL for files stored in the public Supabase product bucket. */
export function productImageDeliveryUrl(sourceUrl: string, width: number): string {
  const endpoint = (
    import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT || "https://ik.imagekit.io/batudhs2m"
  ).trim().replace(/\/+$/, "");
  if (!endpoint || !sourceUrl) return sourceUrl;

  try {
    const source = new URL(sourceUrl);
    const marker = "/storage/v1/object/public/product-images/";
    const markerIndex = source.pathname.indexOf(marker);
    if (markerIndex < 0) return sourceUrl;

    const objectPath = source.pathname.slice(markerIndex + marker.length);
    if (!objectPath) return sourceUrl;

    const safePath = objectPath.split("/").map((part) => encodeURIComponent(decodeURIComponent(part))).join("/");
    const pixelWidth = Math.min(2400, Math.max(64, Math.round(width)));
    return `${endpoint}/tr:w-${pixelWidth},q-80,f-auto/${safePath}`;
  } catch {
    return sourceUrl;
  }
}
