/**
 * Frame messages as a tiny lookup: t('home', { name }).
 */
const MESSAGES: Record<string, string> = {
    home: '{name} home',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    pageTools: 'Page tools',
};

export function shellText(key: string, values: Record<string, string> = {}): string {
    return (MESSAGES[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? '');
}
