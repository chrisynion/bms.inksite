<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="color-scheme" content="light">
        <script>
            try {
                var storedTheme = localStorage.getItem('color-scheme');
                var resolvedTheme = storedTheme === 'dark' ? 'dark' : 'light';
                document.querySelector('meta[name="color-scheme"]').content = resolvedTheme;
                document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
            } catch (e) {}
        </script>

        <title inertia>InkSite</title>

        <!-- Fonts -->
        <link rel="preconnect" href="https://fonts.bunny.net">
        <link href="https://fonts.bunny.net/css?family=inter:400,500,600,700&display=swap" rel="stylesheet" />

        <!-- Scripts -->
        @routes
        @viteReactRefresh
        @vite(['resources/js/app.jsx', "resources/js/Pages/{$page['component']}.jsx"])
        @inertiaHead

        @php
            $logoPath = \App\Models\Setting::where('key', 'logo_path')->value('value');
            $faviconUrl = $logoPath ? asset('storage/' . $logoPath) : asset('favicon.ico');
        @endphp
        <link rel="icon" href="{{ $faviconUrl }}">
    </head>
    <body class="font-sans antialiased bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        @inertia
    </body>
</html>
