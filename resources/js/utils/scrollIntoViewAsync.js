export function scrollIntoViewAsync(element, options) {
    if (!element || typeof window === 'undefined') {
        return Promise.resolve();
    }

    const result = element.scrollIntoView(options);
    if (result instanceof Promise) {
        return result;
    }

    return new Promise((resolve) => {
        let timeoutId;

        const finish = () => {
            clearTimeout(timeoutId);
            window.removeEventListener('scrollend', finish);
            window.removeEventListener('scroll', onScroll);
            resolve();
        };

        const onScroll = () => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(finish, 120);
        };

        window.addEventListener('scrollend', finish, { once: true });
        window.addEventListener('scroll', onScroll, { passive: true });
        timeoutId = setTimeout(finish, 120);
    });
}
