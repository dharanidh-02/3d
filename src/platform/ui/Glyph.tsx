import {
    Activity,
    Atom,
    Award,
    Binary,
    Bot,
    BrainCircuit,
    Briefcase,
    ClipboardCheck,
    Eye,
    Factory,
    Gauge,
    LayoutDashboard,
    Library,
    Map as MapIcon,
    MonitorSmartphone,
    Navigation,
    Rocket,
    Route,
    Search,
    SearchCheck,
    Settings,
    ShieldCheck,
    type LucideIcon,
} from 'lucide-react';

/**
 * Coloured line icons by id; no emoji anywhere in the UI. To add an icon, add one
 * line to GLYPHS (lucide-react icon + colour family).
 */

/** Colour families, defined light + dark in platform/styles/engine.css (--hue-<name>, --hue-<name>-soft). */
export type Hue = 'indigo' | 'violet' | 'blue' | 'sky' | 'teal' | 'green' | 'amber' | 'orange' | 'red' | 'pink' | 'slate' | 'silver' | 'bronze';

const GLYPHS: Record<string, { icon: LucideIcon; hue: Hue }> = {
    // shared module icons (same in every sector)
    'nav-dashboard': { icon: LayoutDashboard, hue: 'indigo' },
    'nav-teardowns': { icon: MonitorSmartphone, hue: 'sky' },
    'nav-parts': { icon: Atom, hue: 'violet' },
    'nav-map': { icon: MapIcon, hue: 'teal' },
    'nav-paths': { icon: Route, hue: 'indigo' },
    'nav-glossary': { icon: Library, hue: 'violet' },
    'nav-scenarios': { icon: SearchCheck, hue: 'amber' },
    'nav-capstone': { icon: Rocket, hue: 'pink' },
    'nav-progress': { icon: Award, hue: 'amber' },
    'nav-prep': { icon: ClipboardCheck, hue: 'blue' },
    'nav-career': { icon: Briefcase, hue: 'bronze' },
    'nav-settings': { icon: Settings, hue: 'slate' },
    'nav-search': { icon: Search, hue: 'slate' },
    // robotics sector labs
    'robo-arm': { icon: Bot, hue: 'sky' },
    'robo-plc': { icon: Binary, hue: 'violet' },
    'robo-safety': { icon: ShieldCheck, hue: 'green' },
    'robo-commissioning': { icon: Factory, hue: 'blue' },
    'robo-signal': { icon: Activity, hue: 'red' },
    'robo-vision': { icon: Eye, hue: 'teal' },
    'robo-amr': { icon: Navigation, hue: 'orange' },
    'robo-line': { icon: Gauge, hue: 'amber' },
    'robo-ai': { icon: BrainCircuit, hue: 'pink' },
};

/**
 * A coloured line icon. `tile` sets it on a soft square of its own colour (cards,
 * nav rows); `mono` drops the colour for icons on solid buttons.
 */
export function Glyph({ e, size = 18, tile = false, mono = false, className = '' }: { e: string; size?: number; tile?: boolean; mono?: boolean; className?: string }) {
    const g = GLYPHS[e];
    if (!g) return <span aria-hidden className={className} />;
    const { icon: Icon, hue } = g;
    if (!tile) {
        return <Icon size={size} strokeWidth={2.2} aria-hidden className={`inline-block shrink-0 align-[-0.15em] ${className}`} style={mono ? undefined : { color: `var(--hue-${hue})` }} />;
    }
    return (
        <span
            aria-hidden
            className={`inline-grid place-items-center shrink-0 rounded-sm ${className}`}
            style={{ width: size, height: size, color: `var(--hue-${hue})`, background: `var(--hue-${hue}-soft)` }}
        >
            <Icon size={Math.round(size * 0.52)} strokeWidth={2.2} />
        </span>
    );
}
