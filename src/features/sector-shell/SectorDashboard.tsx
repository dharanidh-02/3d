import { Glyph } from '@/platform/ui/Glyph';
import { SECTOR } from '@/sector.config';
import { Link } from './nav';
import { SECTOR_NAV, findModule } from './navigation';
import { LayerChip, PhaseChip } from './ModulePlaceholder';

/**
 * Sector home: the intro and one card per page, grouped like the left nav.
 * A starting point only; the real dashboard (progress, next step, streak) comes later
 * as a shared module.
 */
export function SectorDashboard() {
    return (
        <div>
            <h1 className="text-[30px] font-extrabold leading-tight">{SECTOR.name}</h1>
            <p className="text-muted text-[16px] mt-2 max-w-[880px]">{SECTOR.intro}</p>
            {SECTOR_NAV.filter((g) => !g.items.some((i) => i.href === '/home')).map((g, gi) => (
                <section key={g.title || gi} className="mt-8">
                    {g.title && <h2 className="text-[13px] font-bold tracking-[0.08em] uppercase text-muted mb-3">{g.title}</h2>}
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {g.items.map((item) => {
                            const m = findModule(item.href);
                            if (!m) return null;
                            return (
                                <Link key={m.href} href={m.href} className="card card-hover p-5 flex flex-col gap-3">
                                    <div className="flex items-center gap-3">
                                        <Glyph e={m.icon} size={40} tile />
                                        <div className="font-bold text-[17px] leading-tight">{m.label}</div>
                                    </div>
                                    <p className="text-muted text-[14px] flex-1">{m.summary}</p>
                                    <div className="flex flex-wrap gap-2">
                                        <LayerChip layer={m.layer} />
                                        <PhaseChip phase={m.phase} />
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </section>
            ))}
        </div>
    );
}
