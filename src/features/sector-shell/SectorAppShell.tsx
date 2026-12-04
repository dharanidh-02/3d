'use client';

import { useState, type ReactNode } from 'react';
import { EngineFrame } from '@/platform/engine-shell/EngineFrame';
import { ThemeChoice, ThemeToggle } from '@/platform/engine-shell/chrome';
import { SECTOR } from '@/sector.config';
import { Link, enginePath, usePathname } from './nav';
import { SECTOR_NAV, findModule, navPath } from './navigation';

/**
 * The sector chrome: left nav, top bar with Exit, theme switch and account menu,
 * drawn from the sector config (src/features/<sector>/sector.ts).
 */
export function SectorAppShell({ children }: { children: ReactNode }) {
    const path = usePathname();
    const [menu, setMenu] = useState(false);
    // Full-screen 3D tools (labs marked `workspace` in sector.ts) get the icon rail + full-width main.
    const workspace = findModule(path)?.workspace === true;

    return (
        <EngineFrame
            variant={workspace ? 'workspace' : 'default'}
            workspaceBar={workspace}
            contentWidth="wide"
            railLogo
            exitLabel={`Exit ${SECTOR.shortName}`}
            groups={SECTOR_NAV}
            path={navPath(path)}
            resolve={enginePath}
            name={SECTOR.shortName}
            headerRight={
                <>
                    <span className="hidden sm:contents">
                        <ThemeToggle />
                    </span>
                    <div className="relative">
                        <button
                            onClick={() => setMenu((m) => !m)}
                            className="w-10 h-10 rounded-full bg-stamp text-white font-bold grid place-items-center"
                            aria-label="Account menu"
                            aria-expanded={menu}
                        >
                            DL
                        </button>
                        {menu && (
                            <div className="absolute right-0 mt-2 w-64 card p-2 shadow-lg pop z-40" onMouseLeave={() => setMenu(false)}>
                                <div className="px-3 py-2">
                                    <div className="font-bold">Demo Learner</div>
                                    <div className="text-muted text-[14px] truncate">Learner account</div>
                                </div>
                                <hr className="border-line my-1" />
                                <div className="sm:hidden px-1 py-1">
                                    <ThemeChoice />
                                </div>
                                <Link href="/settings" className="block px-3 py-2 rounded-sm hover:bg-sunk" onClick={() => setMenu(false)}>
                                    Profile and Settings
                                </Link>
                            </div>
                        )}
                    </div>
                </>
            }
        >
            {children}
        </EngineFrame>
    );
}
