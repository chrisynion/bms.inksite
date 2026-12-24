import AiChatWidget from '@/Components/AiChatWidget';
import ApplicationLogo from '@/Components/ApplicationLogo';
import Dropdown from '@/Components/Dropdown';
import GlobalSearchDialog from '@/Components/GlobalSearchDialog';
import ResponsiveNavLink from '@/Components/ResponsiveNavLink';
import {
    getQuickCreateActions,
    getSidebarGroups,
} from '@/config/navigation';
import { useTheme } from '@/hooks/useTheme';
import {
    Dialog,
    DialogPanel,
    Menu,
    MenuButton,
    MenuItem,
    MenuItems,
    Transition,
    TransitionChild,
} from '@headlessui/react';
import { Link, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';

const SIDEBAR_STORAGE_KEY = 'bms_sidebar_collapsed';

function getInitials(name = '') {
    return name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('');
}

function ThemeIcon({ isDark }) {
    if (isDark) {
        return (
            <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="1.75"
                stroke="currentColor"
                aria-hidden="true"
            >
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z"
                />
            </svg>
        );
    }

    return (
        <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="1.75"
            stroke="currentColor"
            aria-hidden="true"
        >
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z"
            />
        </svg>
    );
}

export default function AuthenticatedLayout({ header, children }) {
    const user = usePage().props.auth.user;
    const isAdmin = String(user?.role || '').toLowerCase() === 'admin';

    const sidebarGroups = getSidebarGroups(isAdmin);
    const quickCreateActions = getQuickCreateActions();
    const { isDark, toggleTheme } = useTheme();

    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [isMac, setIsMac] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        if (typeof window === 'undefined') {
            return false;
        }
        try {
            return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    });

    useEffect(() => {
        if (typeof navigator !== 'undefined') {
            setIsMac(
                /Mac|iPhone|iPad|iPod/i.test(
                    navigator.platform || navigator.userAgent || '',
                ),
            );
        }
    }, []);

    useEffect(() => {
        try {
            window.localStorage.setItem(
                SIDEBAR_STORAGE_KEY,
                String(sidebarCollapsed),
            );
        } catch {
            // Ignore storage errors in restricted environments
        }
    }, [sidebarCollapsed]);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (
                (event.metaKey || event.ctrlKey) &&
                event.key.toLowerCase() === 'k'
            ) {
                event.preventDefault();
                setSearchOpen((prev) => !prev);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const toggleSidebar = () => {
        setSidebarCollapsed((prev) => !prev);
    };

    return (
        <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 print:block print:min-h-0 print:!bg-transparent print:!text-black">
            {/* Desktop Collapsible Left Sidebar */}
            <aside
                aria-label="Primary navigation"
                className={`hidden shrink-0 border-r border-slate-200 bg-white transition-[width] duration-150 lg:flex lg:flex-col print:hidden dark:border-slate-800 dark:bg-slate-900 ${
                    sidebarCollapsed ? 'w-[68px]' : 'w-60'
                }`}
            >
                <div className="sticky top-0 flex h-screen flex-col">
                    {/* Sidebar Brand + Collapse Toggle */}
                    <div
                        className={`flex h-14 shrink-0 items-center border-b border-slate-200 dark:border-slate-800 ${
                            sidebarCollapsed
                                ? 'justify-center px-2'
                                : 'justify-between px-3.5'
                        }`}
                    >
                        {!sidebarCollapsed && (
                            <Link
                                href={route('dashboard')}
                                className="flex min-w-0 items-center gap-2.5 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                                <ApplicationLogo className="block h-7 w-auto shrink-0 fill-current text-slate-900 dark:text-white" />
                                <span className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                                    InkSite
                                </span>
                            </Link>
                        )}

                        <button
                            type="button"
                            onClick={toggleSidebar}
                            aria-label={
                                sidebarCollapsed
                                    ? 'Expand sidebar'
                                    : 'Collapse sidebar'
                            }
                            aria-expanded={!sidebarCollapsed}
                            title={
                                sidebarCollapsed
                                    ? 'Expand sidebar'
                                    : 'Collapse sidebar'
                            }
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                            {sidebarCollapsed ? (
                                <svg
                                    className="h-4 w-4"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    strokeWidth="1.75"
                                    stroke="currentColor"
                                    aria-hidden="true"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                                    />
                                </svg>
                            ) : (
                                <svg
                                    className="h-4 w-4"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    strokeWidth="1.75"
                                    stroke="currentColor"
                                    aria-hidden="true"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M15.75 19.5 8.25 12l7.5-7.5"
                                    />
                                </svg>
                            )}
                        </button>
                    </div>

                    {/* Sidebar Module Groups */}
                    <nav
                        aria-label="Sidebar modules"
                        className="flex-1 overflow-y-auto px-2.5 py-4"
                    >
                        <div className="space-y-5">
                            {sidebarGroups.map((group, groupIndex) => (
                                <div key={group.key}>
                                    {sidebarCollapsed ? (
                                        groupIndex > 0 && (
                                            <div className="mx-2 mb-3 border-t border-slate-200 dark:border-slate-800" />
                                        )
                                    ) : (
                                        <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                            {group.label}
                                        </p>
                                    )}

                                    <div className="space-y-0.5">
                                        {group.items.map((item) => {
                                            const active = route().current(
                                                item.activePattern,
                                            );
                                            return (
                                                <Link
                                                    key={item.key}
                                                    href={route(item.routeName)}
                                                    title={
                                                        sidebarCollapsed
                                                            ? item.label
                                                            : undefined
                                                    }
                                                    className={`flex items-center rounded-lg border text-sm transition ${
                                                        sidebarCollapsed
                                                            ? 'justify-center px-2 py-2.5'
                                                            : 'gap-2.5 px-2.5 py-2'
                                                    } ${
                                                        active
                                                            ? 'border-slate-200/90 bg-slate-100 font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
                                                            : 'border-transparent font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                                                    }`}
                                                >
                                                    {item.icon}
                                                    {!sidebarCollapsed && (
                                                        <span className="truncate">
                                                            {item.label}
                                                        </span>
                                                    )}
                                                </Link>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </nav>
                </div>
            </aside>

            {/* Right Main Column */}
            <div className="flex min-w-0 flex-1 flex-col">
                {/* Sticky Top Bar */}
                <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/95 backdrop-blur-sm print:hidden dark:border-slate-800 dark:bg-slate-900/95">
                    <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                        {/* Left: Mobile Drawer Trigger + Mobile Brand */}
                        <div className="flex items-center gap-2 lg:hidden">
                            <button
                                type="button"
                                onClick={() => setMobileDrawerOpen(true)}
                                aria-label="Open navigation menu"
                                className="-ms-1.5 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                            >
                                <svg
                                    className="h-5 w-5"
                                    stroke="currentColor"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    aria-hidden="true"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth="2"
                                        d="M4 6h16M4 12h16M4 18h16"
                                    />
                                </svg>
                            </button>
                            <Link
                                href={route('dashboard')}
                                className="flex shrink-0 items-center gap-2"
                            >
                                <ApplicationLogo className="block h-7 w-auto fill-current text-slate-900 dark:text-white" />
                                <span className="hidden text-sm font-bold tracking-tight text-slate-900 sm:inline dark:text-white">
                                    InkSite
                                </span>
                            </Link>
                        </div>

                        {/* Center / Left: Global Search Trigger */}
                        <div className="flex flex-1 items-center">
                            <button
                                type="button"
                                onClick={() => setSearchOpen(true)}
                                className="flex h-9 w-full max-w-md items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-left text-sm text-slate-500 transition hover:border-slate-300 hover:bg-white hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                                <span className="flex min-w-0 items-center gap-2">
                                    <svg
                                        className="h-4 w-4 shrink-0 text-slate-400"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        strokeWidth="1.75"
                                        stroke="currentColor"
                                        aria-hidden="true"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                                        />
                                    </svg>
                                    <span className="truncate">
                                        Search orders, clients, inventory...
                                    </span>
                                </span>
                                <kbd className="hidden shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-400 sm:inline-block dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400">
                                    {isMac ? '⌘K' : 'Ctrl K'}
                                </kbd>
                            </button>
                        </div>

                        {/* Right: Quick Create, Theme Toggle, Profile */}
                        <div className="flex shrink-0 items-center gap-2">
                            {/* Quick-Create Split Button */}
                            <div className="inline-flex items-stretch rounded-lg">
                                <Link
                                    href={route('orders.create')}
                                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-l-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:text-sm"
                                >
                                    <svg
                                        className="h-4 w-4 shrink-0"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        strokeWidth="2.2"
                                        stroke="currentColor"
                                        aria-hidden="true"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d="M12 4.5v15m7.5-7.5h-15"
                                        />
                                    </svg>
                                    <span className="hidden sm:inline">
                                        New Job Order
                                    </span>
                                    <span className="sm:hidden">New Order</span>
                                </Link>

                                <Menu as="div" className="relative flex">
                                    <MenuButton
                                        aria-label="More quick create actions"
                                        className="inline-flex items-center justify-center rounded-r-lg border-l border-blue-500/70 bg-blue-600 px-2 py-1.5 text-white transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                    >
                                        <svg
                                            className="h-3.5 w-3.5"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            strokeWidth="2.2"
                                            stroke="currentColor"
                                            aria-hidden="true"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                d="m19.5 8.25-7.5 7.5-7.5-7.5"
                                            />
                                        </svg>
                                    </MenuButton>

                                    <MenuItems className="absolute right-0 top-full z-50 mt-1.5 w-60 origin-top-right rounded-lg border border-slate-200 bg-white p-1 shadow-sm focus:outline-none dark:border-slate-700 dark:bg-slate-900">
                                        {quickCreateActions.map((action) => (
                                            <MenuItem key={action.key}>
                                                <Link
                                                    href={route(
                                                        action.routeName,
                                                    )}
                                                    className="flex flex-col rounded-md px-3 py-2 text-left transition data-[focus]:bg-slate-100 dark:data-[focus]:bg-slate-800"
                                                >
                                                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                                        {action.label}
                                                    </span>
                                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                                        {action.description}
                                                    </span>
                                                </Link>
                                            </MenuItem>
                                        ))}
                                    </MenuItems>
                                </Menu>
                            </div>

                            {/* Light / Dark Mode Toggle */}
                            <button
                                type="button"
                                onClick={toggleTheme}
                                aria-pressed={isDark}
                                aria-label={
                                    isDark
                                        ? 'Switch to light mode'
                                        : 'Switch to dark mode'
                                }
                                title={
                                    isDark
                                        ? 'Switch to light mode'
                                        : 'Switch to dark mode'
                                }
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                            >
                                <ThemeIcon isDark={isDark} />
                            </button>

                            {/* User Profile Dropdown */}
                            <div className="relative">
                                <Dropdown>
                                    <Dropdown.Trigger>
                                        <button
                                            type="button"
                                            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                                        >
                                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
                                                {getInitials(user.name)}
                                            </span>
                                            <span className="hidden max-w-[120px] truncate md:inline">
                                                {user.name}
                                            </span>
                                            <svg
                                                className="hidden h-4 w-4 text-slate-400 md:inline"
                                                xmlns="http://www.w3.org/2000/svg"
                                                viewBox="0 0 20 20"
                                                fill="currentColor"
                                                aria-hidden="true"
                                            >
                                                <path
                                                    fillRule="evenodd"
                                                    d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                                                    clipRule="evenodd"
                                                />
                                            </svg>
                                        </button>
                                    </Dropdown.Trigger>

                                    <Dropdown.Content>
                                        <div className="border-b border-slate-100 px-4 py-2 dark:border-slate-800">
                                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                                {user.name}
                                            </p>
                                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                                {user.email}
                                            </p>
                                        </div>
                                        <Dropdown.Link
                                            href={route('profile.edit')}
                                        >
                                            Profile
                                        </Dropdown.Link>
                                        <Dropdown.Link
                                            href={route('logout')}
                                            method="post"
                                            as="button"
                                        >
                                            Log Out
                                        </Dropdown.Link>
                                    </Dropdown.Content>
                                </Dropdown>
                            </div>
                        </div>
                    </div>
                </header>

                {/* Optional Page Subheader (used by non-Dashboard pages) */}
                {header && (
                    <div className="border-b border-slate-200 bg-white print:hidden dark:border-slate-800 dark:bg-slate-900">
                        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
                            {header}
                        </div>
                    </div>
                )}

                <main className={`flex-1 ${isAdmin ? 'pb-20 print:pb-0' : ''}`}>{children}</main>
            </div>

            {/* Mobile / Tablet Slide-Over Drawer */}
            <Transition show={mobileDrawerOpen}>
                <Dialog
                    as="div"
                    className="relative z-50 lg:hidden"
                    onClose={setMobileDrawerOpen}
                >
                    <TransitionChild
                        enter="transition-opacity ease-linear duration-200"
                        enterFrom="opacity-0"
                        enterTo="opacity-100"
                        leave="transition-opacity ease-linear duration-200"
                        leaveFrom="opacity-100"
                        leaveTo="opacity-0"
                    >
                        <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm" />
                    </TransitionChild>

                    <div className="fixed inset-0 flex">
                        <TransitionChild
                            enter="transition ease-in-out duration-200 transform"
                            enterFrom="-translate-x-full"
                            enterTo="translate-x-0"
                            leave="transition ease-in-out duration-200 transform"
                            leaveFrom="translate-x-0"
                            leaveTo="-translate-x-full"
                        >
                            <DialogPanel className="relative flex w-full max-w-xs flex-1 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
                                    <Link
                                        href={route('dashboard')}
                                        onClick={() =>
                                            setMobileDrawerOpen(false)
                                        }
                                        className="flex items-center gap-2"
                                    >
                                        <ApplicationLogo className="block h-7 w-auto fill-current text-slate-900 dark:text-white" />
                                        <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                                            InkSite
                                        </span>
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setMobileDrawerOpen(false)
                                        }
                                        aria-label="Close navigation menu"
                                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                    >
                                        <svg
                                            className="h-5 w-5"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            strokeWidth="2"
                                            stroke="currentColor"
                                            aria-hidden="true"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                d="M6 18L18 6M6 6l12 12"
                                            />
                                        </svg>
                                    </button>
                                </div>

                                <div className="border-b border-slate-200 p-3 dark:border-slate-800">
                                    <Link
                                        href={route('orders.create')}
                                        onClick={() =>
                                            setMobileDrawerOpen(false)
                                        }
                                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
                                    >
                                        <svg
                                            className="h-4 w-4"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            strokeWidth="2.2"
                                            stroke="currentColor"
                                            aria-hidden="true"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                d="M12 4.5v15m7.5-7.5h-15"
                                            />
                                        </svg>
                                        <span>New Job Order</span>
                                    </Link>
                                </div>

                                <div className="flex-1 overflow-y-auto py-4">
                                    {sidebarGroups.map((group) => (
                                        <div key={group.key} className="mb-5">
                                            <p className="mb-1.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                                {group.label}
                                            </p>
                                            <div className="space-y-0.5">
                                                {group.items.map((item) => (
                                                    <ResponsiveNavLink
                                                        key={item.key}
                                                        href={route(
                                                            item.routeName,
                                                        )}
                                                        active={route().current(
                                                            item.activePattern,
                                                        )}
                                                        icon={item.icon}
                                                        onClick={() =>
                                                            setMobileDrawerOpen(
                                                                false,
                                                            )
                                                        }
                                                    >
                                                        {item.label}
                                                    </ResponsiveNavLink>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Drawer Account + Theme Footer */}
                                <div className="border-t border-slate-200 pb-3 pt-3 dark:border-slate-800">
                                    <div className="mb-3 flex items-center justify-between gap-2 px-4">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
                                                {getInitials(user.name)}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                                    {user.name}
                                                </div>
                                                <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {user.email}
                                                </div>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={toggleTheme}
                                            aria-pressed={isDark}
                                            aria-label={
                                                isDark
                                                    ? 'Switch to light mode'
                                                    : 'Switch to dark mode'
                                            }
                                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                                        >
                                            <ThemeIcon isDark={isDark} />
                                        </button>
                                    </div>
                                    <ResponsiveNavLink
                                        href={route('profile.edit')}
                                        onClick={() =>
                                            setMobileDrawerOpen(false)
                                        }
                                    >
                                        Profile
                                    </ResponsiveNavLink>
                                    <ResponsiveNavLink
                                        method="post"
                                        href={route('logout')}
                                        as="button"
                                    >
                                        Log Out
                                    </ResponsiveNavLink>
                                </div>
                            </DialogPanel>
                        </TransitionChild>
                    </div>
                </Dialog>
            </Transition>

            <GlobalSearchDialog
                open={searchOpen}
                onClose={() => setSearchOpen(false)}
                isAdmin={isAdmin}
            />

            {isAdmin && <AiChatWidget />}
        </div>
    );
}
