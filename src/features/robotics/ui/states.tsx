import type { ReactNode } from 'react';

/**
 * UI foundation: the shared empty, loading and error states and the progress indicator.
 * Built from the existing platform classes (card, btn, text-muted) and theme tokens only.
 */

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
    return (
        <div className="card p-5 space-y-2">
            <p className="font-semibold text-[15px]">{title}</p>
            {children && <div className="text-muted text-[14px]">{children}</div>}
            {action && <div className="pt-1">{action}</div>}
        </div>
    );
}

export function LoadingState({ label }: { label: string }) {
    return (
        <div className="card p-5 text-muted text-[14px]" role="status" aria-busy="true">
            {label}
        </div>
    );
}

export function ErrorState({ title, message, onRetry }: { title: string; message?: string; onRetry?: () => void }) {
    return (
        <div className="card p-5 space-y-3" role="alert">
            <p className="font-semibold text-[15px]">{title}</p>
            {message && <p className="text-muted text-[14px]">{message}</p>}
            {onRetry && (
                <button type="button" className="btn btn-sm" onClick={onRetry}>
                    Try again
                </button>
            )}
        </div>
    );
}

export function ProgressIndicator({ value, label }: { value: number; label: string }) {
    const v = Math.max(0, Math.min(100, value));
    return (
        <div role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} className="h-2 w-full rounded-full bg-sunk overflow-hidden">
            <div className="h-full rounded-full bg-accent" style={{ width: `${v}%` }} />
        </div>
    );
}
