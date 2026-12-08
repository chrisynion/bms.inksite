import { useCallback, useEffect, useState } from 'react';

const THEME_STORAGE_KEY = 'color-scheme';

function readStoredTheme() {
    if (typeof window === 'undefined') {
        return 'light';
    }
    try {
        return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
        return 'light';
    }
}

function applyThemeToDocument(nextTheme) {
    if (typeof document === 'undefined') {
        return;
    }
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
        meta.setAttribute('content', nextTheme);
    }
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
}

export function useTheme() {
    const [theme, setThemeState] = useState(readStoredTheme);

    useEffect(() => {
        applyThemeToDocument(theme);
    }, [theme]);

    useEffect(() => {
        if (typeof window === 'undefined') {
            return undefined;
        }
        const handleStorage = (event) => {
            if (event.key !== THEME_STORAGE_KEY) {
                return;
            }
            const nextTheme = event.newValue === 'dark' ? 'dark' : 'light';
            applyThemeToDocument(nextTheme);
            setThemeState(nextTheme);
        };
        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, []);

    const setTheme = useCallback((nextTheme) => {
        const normalized = nextTheme === 'dark' ? 'dark' : 'light';
        applyThemeToDocument(normalized);
        try {
            window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
        } catch {
            // Keep DOM theme applied even if storage is blocked
        }
        setThemeState(normalized);
    }, []);

    const toggleTheme = useCallback(() => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
    }, [theme, setTheme]);

    return {
        theme,
        isDark: theme === 'dark',
        setTheme,
        toggleTheme,
    };
}
