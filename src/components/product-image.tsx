import { useEffect, useRef, useState } from "react";
import { productImageDeliveryUrl } from "@/lib/image-delivery";

type ProductImageProps = {
  src: string;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  fetchPriority?: "high" | "low" | "auto";
  sizes?: string;
  width?: number;
  height?: number;
  onLoad?: () => void;
  onError?: () => void;
};

type ImageState = "loading" | "loaded" | "error";

export function ProductImage({
  src,
  alt,
  className = "h-full w-full object-cover",
  loading = "lazy",
  fetchPriority = "auto",
  sizes = "(min-width: 1024px) 33vw, 100vw",
  width = 1024,
  height = 1280,
  onLoad,
  onError,
}: ProductImageProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const onLoadRef = useRef(onLoad);
  const onErrorRef = useRef(onError);
  const [state, setState] = useState<ImageState>(src ? "loading" : "error");

  useEffect(() => {
    onLoadRef.current = onLoad;
    onErrorRef.current = onError;
  }, [onError, onLoad]);

  useEffect(() => {
    setState(src ? "loading" : "error");

    const image = imageRef.current;
    if (!image || !src || !image.complete) return;

    if (image.naturalWidth > 0) {
      setState("loaded");
      onLoadRef.current?.();
    } else {
      setState("error");
      onErrorRef.current?.();
    }
  }, [src]);

  if (!src || state === "error") {
    return (
      <div
        role="img"
        aria-label={alt}
        className="flex h-full w-full items-center justify-center bg-muted px-4 text-center text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
      >
        Image unavailable
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-muted"
      aria-busy={state === "loading"}
    >
      {state === "loading" && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-linear-to-br from-muted via-card to-muted"
        >
          <div className="h-px w-14 overflow-hidden bg-foreground/15">
            <div className="loading-sweep h-full bg-ember" />
          </div>
        </div>
      )}
      <img
        ref={imageRef}
        src={productImageDeliveryUrl(src, width)}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        sizes={sizes}
        onLoad={() => {
          setState("loaded");
          onLoadRef.current?.();
        }}
        onError={() => {
          setState("error");
          onErrorRef.current?.();
        }}
        className={`${className} ${state === "loaded" ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}