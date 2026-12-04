import { redirect } from 'next/navigation';
import { SECTOR } from '@/sector.config';

/** The site root opens the sector. */
export default function Root() {
    redirect(SECTOR.base);
}
