"use client";

/*
 * The frame every sector page sits in: left nav, top bar, phone drawer, and the
 * workspace variant for full-screen 3D labs. Shared by all sectors: do not edit.
 */

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import NextLink from "next/link";
import { shellText } from "./strings";
import { Glyph } from "@/platform/ui/Glyph";
import { ExitButton, Logo, SectorMark } from "./chrome";

export type EngineNavItem = {
  /** Engine-relative href ("/home", "/map"); `resolve` turns it into the real URL. */
  href: string;
  label: string;
  /** A Glyph id (see platform/ui/Glyph.tsx). */
  icon: string;
  /** Red count chip on the right; hidden at 0. */
  badge?: number;
};

export type EngineNavGroup = { title: string; items: EngineNavItem[] };

type SidebarProps = {
  groups: EngineNavGroup[];
  /** The current engine-relative path, for the active highlight. */
  path: string;
  resolve: (href: string) => string;
  /** Accessible name of the engine (the sector short name). */
  name: string;
  onNavigate?: () => void;
};

const isActive = (path: string, href: string) => path === href || path.startsWith(href + "/");

/**
 * What a `workspace` page needs from the frame: the header is gone there, so the
 * page's own top strip shows the burger (phones) and the engine's header controls.
 * Null on default-variant pages.
 */
export type EngineFrameContext = {
  variant: "default" | "workspace";
  /** Opens the phone navigation drawer. */
  openDrawer: () => void;
  drawerOpen: boolean;
  /** The engine's header controls (theme, credits, account menu) for the page to place. */
  headerRight: ReactNode;
  /** Workspace only: whether the left icon rail (with the logo) is shown. Pages without it show the logo themselves. */
  hasRail: boolean;
  /**
   * Workspace pages that place `headerRight` in their own strip call this (in a
   * layout effect) so the frame hides its fallback bar; returns the release.
   */
  claimChrome?: () => () => void;
};

const FrameCtx = createContext<EngineFrameContext | null>(null);

export function useEngineFrame(): EngineFrameContext | null {
  return useContext(FrameCtx);
}

/**
 * Workspace variant of the left side: NOT the engine navigation. A workspace page
 * (a 3D lab) owns its rail,: the square mark at the top (links to the engine home), a divider, then the page's own tools
 * (`railTools`) as tall icon + label items. The engine nav stays one click away
 * on the engine home.
 */
/** The square mark at the top of the rail: the sector's own icon on a tile. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return <SectorMark size={size} />;
}

function EngineRail({ resolve, name, railTools, logo = true }: Pick<SidebarProps, "resolve" | "name"> & { railTools?: ReactNode; logo?: boolean }) {
  const t = shellText;
  const home = t("home", { name });
  return (
    <div className="h-full flex flex-col bg-surface border-r-2 border-line">
      {logo ? (
        <>
          <NextLink
            href={resolve("/home")}
            aria-label={home}
            title={home}
            className="shrink-0 mx-auto mt-3 mb-2 grid place-items-center w-12 h-12 rounded-sm hover:bg-sunk transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
          >
            <LogoMark size={40} />
          </NextLink>
          <hr className="mx-3 my-1 border-line" aria-hidden />
        </>
      ) : (
        <div className="h-2 shrink-0" aria-hidden />
      )}
      {railTools && (
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden py-1 px-1.5 flex flex-col items-center gap-1 [scrollbar-width:thin]" role="group" aria-label={t("pageTools")}>
          {railTools}
        </div>
      )}
    </div>
  );
}

function EngineSidebar({ groups, path, resolve, name, onNavigate, footer }: SidebarProps & { footer?: ReactNode }) {
  const t = shellText;
  return (
    <div className="h-full flex flex-col bg-surface border-r-2 border-line">
      <div className="h-[64px] shrink-0 flex items-center px-5 border-b-2 border-line">
        <NextLink href={resolve("/home")} aria-label={t("home", { name })} onClick={onNavigate} className="inline-flex">
          <Logo height={30} />
        </NextLink>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label={name}>
        {groups.map((g, gi) => (
          <div key={g.title || gi} className="mb-3">
            {g.title && <div className="px-3 pt-2 pb-1 text-[11px] font-bold tracking-[0.08em] uppercase text-muted">{g.title}</div>}
            <ul className="space-y-0.5">
              {g.items.map((n) => {
                const active = isActive(path, n.href);
                return (
                  <li key={n.href}>
                    <NextLink
                      href={resolve(n.href)}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-3 px-3 h-[42px] rounded-sm font-semibold text-[15px] transition-colors ${
                        active ? "bg-accent-soft text-accent" : "text-fg/80 hover:bg-sunk hover:text-fg"
                      }`}
                    >
                      <Glyph e={n.icon} size={30} tile className="w-6 text-center" />
                      <span className="truncate">{n.label}</span>
                      {!!n.badge && n.badge > 0 && <span className="ml-auto chip bg-bad text-white !px-1.5 !text-[11px]">{n.badge}</span>}
                    </NextLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {footer && (
        <div className="shrink-0 border-t-2 border-line p-2 flex flex-wrap gap-1" role="group" aria-label={t("pageTools")} onClickCapture={onNavigate}>
          {footer}
        </div>
      )}
    </div>
  );
}

/**
 * The full-screen engine frame shared by every engine: left navigation (fixed on
 * desktop, a drawer on phones), a sticky top bar with the burger + Exit on the
 * left and the engine's own controls (`headerRight`) on the right, and the page.
 * Each engine supplies only its nav groups, its URL resolver and its controls.
 *
 * `variant="workspace"` (3D workspace pages): an 88 px rail with only a back-to-
 * engine-home item and the page's `railTools` (no engine nav), no header (the
 * page's top strip takes Exit and `headerRight`, read via useEngineFrame()), and a
 * full-width, full-height main.
 */
export function EngineFrame({
  groups,
  path,
  resolve,
  name,
  headerRight,
  children,
  variant = "default",
  railTools,
  workspaceBar = false,
  workspacePadded = false,
  contentWidth = "default",
  workspaceRail = true,
  railLogo = true,
  exitLabel,
  exitOnPhone = true,
}: Omit<SidebarProps, "onNavigate"> & {
  headerRight: ReactNode;
  children: ReactNode;
  variant?: "default" | "workspace";
  railTools?: ReactNode;
  /**
   * Workspace only: the frame draws a slim bar above the page (the square mark on
   * phones, `headerRight` on the right) for pages without their own strip. Hidden
   * while a page claims the chrome (claimChrome). Default false (unchanged frame).
   */
  workspaceBar?: boolean;
  /** Workspace only: the main gets the default page padding and scrolls (pages built for the default frame). */
  workspacePadded?: boolean;
  /**
   * Default variant only: how wide the page column may grow. "default" (1180 px) is the
   * reading width; "wide" (1600 px, the workspace width) suits card grids and 3D pages.
   */
  contentWidth?: "default" | "wide";
  /** Workspace only: show the left icon rail (default true). Without it the logo leads the top bar. */
  workspaceRail?: boolean;
  /** Workspace only: the rail's top logo (default true). Off when the page's top strip carries the logo. */
  railLogo?: boolean;
  /** Default variant: the top-left Exit button's text (default "Back to <page>"). */
  exitLabel?: string;
  /**
   * Default variant: show the Exit button on phones (< 640 px; default true). An engine sets it
   * false while the page header already has its own back control, so a phone shows one.
   */
  exitOnPhone?: boolean;
}) {
  const t = shellText;
  const [drawer, setDrawer] = useState(false);
  const [claims, setClaims] = useState(0);
  const claimChrome = useCallback(() => {
    setClaims((n) => n + 1);
    return () => setClaims((n) => n - 1);
  }, []);
  const ctx = useMemo<EngineFrameContext>(
    () => ({ variant, openDrawer: () => setDrawer(true), drawerOpen: drawer, headerRight, claimChrome, hasRail: variant === "workspace" && workspaceRail }),
    [variant, drawer, headerRight, claimChrome, workspaceRail],
  );

  if (variant === "workspace") {
    const bar = workspaceBar && claims === 0;
    // With the frame bar or padding (full-screen tools not built as a Workspace), the column is
    // exactly the viewport at every width and the main scrolls; otherwise the original layout.
    const fixedColumn = workspaceBar || workspacePadded;
    return (
      <FrameCtx.Provider value={ctx}>
        <div className="min-h-dvh">
          {workspaceRail && (
            <aside className={`hidden lg:block fixed bottom-0 left-0 z-30 w-[88px] ${railLogo ? "top-0" : "top-[64px]"}`}>
              <EngineRail resolve={resolve} name={name} railTools={railTools} logo={railLogo} />
            </aside>
          )}
          {/* No nav drawer here: on phones the page's own bottom tab bar and top strip take over. */}
          <div className={`${workspaceRail ? "lg:pl-[88px] " : ""}${fixedColumn ? "h-dvh flex flex-col" : "min-h-dvh lg:h-dvh flex flex-col"}`}>
            {bar && (
              <header className="shrink-0 z-20 bg-surface border-b-2 border-line" data-engine-workspace-bar="">
                <div className="h-[56px] px-3 lg:px-5 flex items-center justify-between gap-3">
                  <NextLink
                    href={resolve("/home")}
                    aria-label={t("home", { name })}
                    title={t("home", { name })}
                    className={`${workspaceRail ? "lg:hidden " : ""}shrink-0 grid place-items-center w-10 h-10 rounded-sm hover:bg-sunk`}
                  >
                    <LogoMark size={32} />
                  </NextLink>
                  <div className="ml-auto flex items-center gap-1.5 sm:gap-4 min-w-0">{headerRight}</div>
                </div>
              </header>
            )}
            <main
              className={
                workspacePadded
                  ? "flex-1 min-h-0 min-w-0 w-full overflow-y-auto"
                  : fixedColumn
                    ? "flex-1 min-h-0 min-w-0 w-full flex flex-col overflow-hidden"
                    : "flex-1 min-h-0 min-w-0 w-full flex flex-col"
              }
            >
              {workspacePadded ? <div className="w-full max-w-[1600px] mx-auto px-4 lg:px-8 pt-6 pb-10">{children}</div> : children}
            </main>
          </div>
        </div>
      </FrameCtx.Provider>
    );
  }

  return (
    <div className="min-h-dvh">
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-[256px]">
        <EngineSidebar groups={groups} path={path} resolve={resolve} name={name} />
      </aside>
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-50">
          <button className="absolute inset-0 bg-black/40" aria-label={t("closeMenu")} onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[272px] max-w-[85vw] slideright shadow-xl">
            <EngineSidebar groups={groups} path={path} resolve={resolve} name={name} onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-[256px] min-h-dvh flex flex-col">
        <header className="sticky top-0 z-20 bg-surface/95 backdrop-blur border-b-2 border-line">
          <div className="h-[64px] px-4 lg:px-8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setDrawer(true)}
                className="lg:hidden w-10 h-10 grid place-items-center rounded-sm hover:bg-sunk"
                aria-label={t("openMenu")}
                aria-expanded={drawer}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </button>
              {exitOnPhone ? (
                <ExitButton label={exitLabel} />
              ) : (
                <span className="hidden sm:contents">
                  <ExitButton label={exitLabel} />
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 sm:gap-4 min-w-0">{headerRight}</div>
          </div>
        </header>
        <main
          className={`flex-1 w-full ${contentWidth === "wide" ? "max-w-[1600px]" : "max-w-[1180px]"} mx-auto px-4 lg:px-8 pt-8 pb-12 min-w-0`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
