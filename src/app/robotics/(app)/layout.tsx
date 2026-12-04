import { SectorFrameLayout } from '@/features/sector-shell/SectorFrameLayout';

/** Every page of the sector sits in the shared frame (left nav + top bar). */
export default function RoboticsLayout({ children }: { children: React.ReactNode }) {
    return <SectorFrameLayout>{children}</SectorFrameLayout>;
}
