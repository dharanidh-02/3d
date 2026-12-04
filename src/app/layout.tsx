import type { Metadata } from 'next';
import { THEME_BOOT_SCRIPT } from '@/platform/theme/useTheme';
import './globals.css';

export const metadata: Metadata = {
    title: "Robotics | Industry Skills",
    description: "Robotics, Physical AI & Industrial Automation",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                {/* Applies the saved light/dark choice before first paint. */}
                <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
            </head>
            <body className="antialiased">{children}</body>
        </html>
    );
}
