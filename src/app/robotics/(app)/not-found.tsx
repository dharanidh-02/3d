import { Link } from '@/features/sector-shell/nav';

export default function NotFound() {
    return (
        <div className="card p-6">
            <h1 className="text-[24px] font-extrabold">Page not found</h1>
            <p className="text-muted mt-2">This page does not exist in the sector.</p>
            <Link href="/home" className="btn btn-primary btn-sm mt-4">Back to the dashboard</Link>
        </div>
    );
}
