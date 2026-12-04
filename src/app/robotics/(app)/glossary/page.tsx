import { redirect } from 'next/navigation';
import { enginePath } from '@/features/sector-shell/paths';

/**
 * The Glossary lives at /terms. The shared shell highlights Learning Paths for any
 * /glossary URL (sector-shell/navigation.ts), so the Glossary could not show as the active
 * sidebar entry here. Old /glossary links are sent on to the new address.
 */
export default function Page() {
    redirect(enginePath('/terms'));
}
