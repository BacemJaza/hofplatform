import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Moon, Sun, Menu, X, ShoppingBag, Search } from "lucide-react";
import { useCart } from "@/stores/cart-store";
import { useTheme } from "@/hooks/use-theme";
import { useLanguage, useT, type Lang } from "@/hooks/use-language";
import { BrandLogo } from "@/components/brand-logo";

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const items = useCart((s) => s.items);
  const setOpen = useCart((s) => s.setOpen);
  const count = items.reduce((n, i) => n + i.qty, 0);
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const { lang, setLang } = useLanguage();
  const t = useT();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const langs: Lang[] = ["en", "fr"];

  const onSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = searchValue.trim();
    if (!query) {
      searchInputRef.current?.focus();
      return;
    }

    setSearchValue("");
    setSearchOpen(false);
    void navigate({ to: "/drops", search: { q: query } });
  };

  return (
    <header
      style={{ top: "var(--topbar-height, 0px)" }}
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
        scrolled || menuOpen
          ? "bg-background/90 backdrop-blur-md border-b hairline"
          : "bg-transparent border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-3 sm:px-6 md:px-10">
        <Link to="/" aria-label={t("header.home")} className="flex items-center">
          <BrandLogo className="h-8 w-auto select-none md:h-10" />
        </Link>
        <nav className="hidden items-center gap-10 text-xs uppercase tracking-[0.25em] text-muted-foreground md:flex">
          <Link
            to="/drops"
            activeProps={{ className: "text-foreground" }}
            className="transition-colors hover:text-foreground"
          >
            {t("nav.drops")}
          </Link>
          <Link
            to="/contact"
            activeProps={{ className: "text-foreground" }}
            className="transition-colors hover:text-foreground"
          >
            {t("nav.contact")}
          </Link>
        </nav>
        <div className="flex items-center gap-0.5 text-xs uppercase tracking-[0.2em] text-muted-foreground sm:gap-1 md:gap-5">
          {/* Language switcher */}
          <div className="hidden items-center gap-4 md:order-3 md:flex">
            <div className="flex items-center gap-1 text-[10px]">
              {langs.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  aria-label={t("header.switchLanguage").replace("{language}", l.toUpperCase())}
                  aria-pressed={lang === l}
                  className={`inline-flex h-10 min-w-7 items-center justify-center px-1 uppercase tracking-[0.12em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember ${
                    lang === l
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggle}
              aria-label={t("header.switchTheme").replace(
                "{theme}",
                t(theme === "dark" ? "header.themeLight" : "header.themeDark"),
              )}
              className="group inline-flex h-10 w-10 items-center justify-center text-foreground/80 transition-colors hover:text-ember focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 transition-transform duration-300 group-hover:rotate-12" />
              ) : (
                <Moon className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-12" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setSearchOpen((open) => !open);
            }}
            aria-label={t("drops.searchLabel")}
            title={t("drops.searchLabel")}
            aria-expanded={searchOpen}
            aria-controls="site-header-search"
            className="inline-flex h-10 w-10 items-center justify-center text-foreground/80 transition-colors hover:text-ember focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember md:order-1"
          >
            <Search aria-hidden="true" className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="relative inline-flex h-10 w-10 items-center justify-center text-foreground/80 transition-colors hover:text-ember focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember md:order-2 md:h-auto md:w-auto md:gap-2 md:text-muted-foreground md:hover:text-foreground"
            aria-label={t("header.openCart").replace("{count}", String(count))}
          >
            <ShoppingBag aria-hidden="true" className="h-5 w-5" />
            <span className="hidden md:inline">{t("nav.cart")}</span>
            {count > 0 && (
              <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-ember px-1 text-[9px] font-medium text-background md:static md:h-5 md:min-w-5 md:text-[10px]">
                {count}
              </span>
            )}
          </button>

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setMenuOpen((v) => !v);
            }}
            aria-label={menuOpen ? t("header.closeMenu") : t("header.openMenu")}
            aria-expanded={menuOpen}
            className="inline-flex h-10 w-10 items-center justify-center text-foreground/80 transition-colors hover:text-ember focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {searchOpen && (
        <form
          id="site-header-search"
          role="search"
          onSubmit={onSearchSubmit}
          className="border-t hairline bg-background/95 px-3 py-3 shadow-md backdrop-blur-md sm:px-6"
        >
          <div className="mx-auto flex max-w-[900px] items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchValue}
                onChange={(event) => setSearchValue(event.currentTarget.value)}
                placeholder={t("drops.searchPlaceholder")}
                aria-label={t("drops.searchLabel")}
                enterKeyHint="search"
                className="h-11 w-full border hairline bg-card/60 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-ember/60 focus:outline-none focus:ring-1 focus:ring-ember/30"
              />
            </div>
            <button
              type="submit"
              disabled={!searchValue.trim()}
              aria-label={t("drops.searchLabel")}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center bg-foreground text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label={t("header.closeSearch")}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </form>
      )}

      {/* Mobile slide-down nav */}
      <div
        className={`md:hidden overflow-hidden border-t hairline bg-background/95 backdrop-blur-md transition-[max-height,opacity] duration-300 ${
          menuOpen ? "max-h-96 opacity-100" : "max-h-0 opacity-0 border-transparent"
        }`}
        aria-hidden={!menuOpen}
        inert={!menuOpen}
      >
        <nav className="flex flex-col px-4 py-2 text-xs uppercase tracking-[0.24em]">
          <Link
            to="/drops"
            activeProps={{ className: "border-ember text-foreground" }}
            className="border-b hairline border-l-2 border-transparent py-3 pl-3 text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("nav.drops")}
          </Link>
          <Link
            to="/contact"
            activeProps={{ className: "border-ember text-foreground" }}
            className="border-l-2 border-transparent py-3 pl-3 text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("nav.contact")}
          </Link>
        </nav>
        <div className="flex items-center justify-between border-t hairline px-4 py-3">
          <div className="flex items-center border hairline text-[10px]">
            {langs.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-label={t("header.switchLanguage").replace("{language}", l.toUpperCase())}
                aria-pressed={lang === l}
                className={`h-9 min-w-9 px-2 uppercase tracking-[0.16em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ember ${
                  lang === l ? "bg-foreground text-background" : "hover:text-foreground"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={toggle}
            className="inline-flex min-h-10 items-center gap-2 text-xs uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {t(theme === "dark" ? "header.themeLight" : "header.themeDark")}
          </button>
        </div>
      </div>
    </header>
  );
}