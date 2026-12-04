import { Suspense, type ReactNode } from 'react';
import { SectorAppShell } from './SectorAppShell';

/**
 * The sector frame for a route layout: the engine design tokens (.le-root,
 * platform/styles/engine.css), the engine fonts and the shared shell.
 */
export function SectorFrameLayout({ children }: { children: ReactNode }) {
    return (
        <div className="le-host">
            <div className="le-root ff-bricolage ff-source-sans flex flex-col">
                {/* The shell reads the URL, so it renders on the client. */}
                <Suspense fallback={<div className="min-h-dvh" />}>
                    <SectorAppShell>{children}</SectorAppShell>
                </Suspense>
            </div>
        </div>
    );
}
