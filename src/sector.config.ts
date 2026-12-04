/**
 * The one line that makes this project the Robotics sector. The shared shell and
 * shared modules import SECTOR from here, never from a sector folder, so the same
 * shell code runs unchanged in all 5 sector projects.
 */
export { ROBOTICS as SECTOR } from '@/features/robotics/sector';

/** This sector's content, for the shared modules: import { CONTENT } from '@/sector.config'. */
export * as CONTENT from '@/features/robotics/content';
