import darkLogo from "@/assets/house-of-flags-logo.png";
import lightLogo from "@/assets/house-of-flags-logo-light.png";

export function BrandLogo({ className }: { className: string }) {
  return (
    <>
      <img
        src={lightLogo}
        alt=""
        aria-hidden="true"
        width={280}
        height={310}
        loading="lazy"
        decoding="async"
        className={`block ${className} dark:hidden`}
        draggable={false}
      />
      <img
        src={darkLogo}
        alt=""
        aria-hidden="true"
        width={280}
        height={310}
        loading="lazy"
        decoding="async"
        className={`hidden ${className} dark:block`}
        draggable={false}
      />
    </>
  );
}
