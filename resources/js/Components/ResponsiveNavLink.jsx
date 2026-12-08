import { Link } from '@inertiajs/react';

export default function ResponsiveNavLink({
    active = false,
    className = '',
    icon = null,
    children,
    ...props
}) {
    return (
        <Link
            {...props}
            className={`flex w-full items-center gap-3 border-l-4 py-2 pe-4 ps-3 ${
                active
                    ? 'border-slate-900 bg-slate-100 font-semibold text-slate-900 focus:border-slate-900 focus:bg-slate-100 dark:border-slate-100 dark:bg-slate-800 dark:text-white dark:focus:border-slate-100 dark:focus:bg-slate-800'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:border-slate-300 focus:bg-slate-50 focus:text-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800/60 dark:hover:text-slate-100 dark:focus:border-slate-700 dark:focus:bg-slate-800/60 dark:focus:text-slate-100'
            } text-sm font-medium transition duration-150 ease-in-out focus:outline-none ${className}`}
        >
            {icon}
            <span>{children}</span>
        </Link>
    );
}
