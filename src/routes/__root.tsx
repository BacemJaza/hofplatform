import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { SiteHeader } from "@/components/site-header";
import { BrandLogo } from "@/components/brand-logo";
import { SiteFooter } from "@/components/site-footer";
import { CartDrawer } from "@/components/cart-drawer";
import { ContactDock } from "@/components/contact-dock";
import { PublicCampaignBanner } from "@/components/public-campaign-banner";
import { MetaPixelConsent, MetaPixelPageTracking } from "@/components/meta-pixel";
import { Toaster } from "@/components/ui/sonner";
import { useT } from "@/hooks/use-language";
import { getActivePublicDiscount } from "@/lib/discounts.functions.server";
import { getMaintenanceMode } from "@/lib/settings.server";

function NotFoundComponent() {
  const t = useT();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">404</p>
        <h1 className="mt-6 font-display text-7xl">{t("common.notFoundTitle")}</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          {t("common.notFoundBody")}
        </p>
        <div className="mt-8">
          <Link
            to="/drops"
            className="inline-flex items-center justify-center border hairline px-6 py-3 text-xs uppercase tracking-[0.3em] text-foreground transition-colors hover:bg-foreground hover:text-background"
          >
            {t("common.backToCollection")}
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  loader: async () => ({
    publicDiscount: await getActivePublicDiscount(),
    maintenanceMode: await getMaintenanceMode(),
  }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "HOUSE OF FLAGS — Fabric Wall Art" },
      {
        name: "description",
        content:
          "Discover distinctive fabric wall art from HOUSE OF FLAGS. Explore limited releases designed to bring character to your space.",
      },
      { name: "author", content: "HOUSE OF FLAGS" },
      { property: "og:title", content: "HOUSE OF FLAGS — Fabric Wall Art" },
      {
        property: "og:description",
        content: "Explore distinctive fabric wall art and current releases from HOUSE OF FLAGS.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "HOUSE OF FLAGS — Fabric art for identity" },
      { name: "twitter:description", content: "Discover distinctive fabric wall art from HOUSE OF FLAGS." },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/e1fd6657-7a32-4884-826d-ccc9cdbf3a90/id-preview-d9b20260--db8732d6-ef8b-4dac-9bad-ae1f2ca28349.lovable.app-1777540798037.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/e1fd6657-7a32-4884-826d-ccc9cdbf3a90/id-preview-d9b20260--db8732d6-ef8b-4dac-9bad-ae1f2ca28349.lovable.app-1777540798037.png" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "preconnect",
        href: "https://i.postimg.cc",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Archivo+Black&family=Inter:wght@300;400;500;600&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  const themeInit = `(function(){try{var t=localStorage.getItem('house-of-flags-theme');var d=t==='dark';var r=document.documentElement;if(d){r.classList.add('dark');}r.style.colorScheme=d?'dark':'light';}catch(e){}})();`;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { publicDiscount, maintenanceMode } = Route.useLoaderData();
  if (maintenanceMode) return <MaintenanceNotice />;
  const topBarStyle = {
    "--topbar-height": publicDiscount ? "36px" : "0px",
  } as React.CSSProperties;

  return (
    <div style={topBarStyle}>
      <div className="grain" aria-hidden="true" />
      {publicDiscount && (
        <PublicCampaignBanner
          discountPercent={publicDiscount.discountValue}
          expiresAt={publicDiscount.expiresAt}
          promoName={publicDiscount.code}
        />
      )}
      <SiteHeader />
      <main className="min-h-screen">
        <Outlet />
      </main>
      <SiteFooter />
      <ContactDock />
      <MetaPixelConsent />
      <MetaPixelPageTracking />
      <CartDrawer publicDiscountPercent={publicDiscount?.discountValue ?? 0} />
      <Toaster position="bottom-right" />
      <Toaster
        id="cart-feedback"
        position="top-center"
        offset={{ top: "calc(var(--topbar-height, 0px) + 72px)" }}
      />
    </div>
  );
}

function MaintenanceNotice() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-16 text-foreground">
      <section className="w-full max-w-xl text-center">
        <BrandLogo className="mx-auto h-16 w-auto sm:h-20" />
        <div className="mx-auto my-8 h-px w-16 bg-foreground/30" />
        <h1 className="font-display text-4xl leading-tight sm:text-6xl">We’re building something here.</h1>
        <p className="mx-auto mt-6 max-w-lg text-base leading-7 text-muted-foreground">
          Our website hasn’t broken. We’re working on improvements and will be back soon. In the meantime, you can contact us or place an order through our social pages.
        </p>
        <a href="https://www.instagram.com/houseofflagstn" target="_blank" rel="noreferrer" className="mt-8 inline-flex min-h-14 w-full max-w-sm items-center justify-center rounded-md border-2 border-accent bg-accent px-8 py-4 text-sm font-bold uppercase tracking-[0.16em] text-accent-foreground shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          Contact or order on Instagram <span aria-hidden="true" className="ml-2 text-lg">↗</span>
        </a>
        <p className="mt-4 text-xs text-muted-foreground">You can also find us on <a className="underline underline-offset-4" href="https://www.tiktok.com/@houseofflagstn" target="_blank" rel="noreferrer">TikTok</a>.</p>
      </section>
    </main>
  );
}
