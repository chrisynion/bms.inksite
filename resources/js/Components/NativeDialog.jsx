import { useEffect, useRef } from 'react';

const MAX_WIDTH_CLASSES = {
    sm: 'sm:max-w-sm',
    md: 'sm:max-w-md',
    lg: 'sm:max-w-lg',
    xl: 'sm:max-w-xl',
    '2xl': 'sm:max-w-2xl',
    '3xl': 'sm:max-w-3xl',
};

export default function NativeDialog({
    open = false,
    onClose = () => {},
    titleId,
    maxWidth = 'lg',
    closeable = true,
    children,
}) {
    const dialogRef = useRef(null);
    const panelRef = useRef(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) {
            return;
        }

        if (open && !dialog.open) {
            dialog.showModal();
            const focusTarget = dialog.querySelector('[data-autofocus], [autofocus]');
            if (focusTarget instanceof HTMLElement) {
                focusTarget.focus();
            }
        } else if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog || !closeable || !open || 'closedBy' in HTMLDialogElement.prototype) {
            return undefined;
        }

        const isOutside = (event) => {
            const rect = dialog.getBoundingClientRect();
            const outsideRect =
                event.clientX < rect.left ||
                event.clientX > rect.right ||
                event.clientY < rect.top ||
                event.clientY > rect.bottom;
            const insidePanel = panelRef.current?.contains(event.target);

            return outsideRect && !insidePanel;
        };

        let pressedOutside = false;

        const handlePointerDown = (event) => {
            pressedOutside = isOutside(event);
        };

        const handlePointerUp = (event) => {
            if (pressedOutside && isOutside(event) && dialog.open) {
                dialog.close();
            }
            pressedOutside = false;
        };

        dialog.addEventListener('pointerdown', handlePointerDown);
        dialog.addEventListener('pointerup', handlePointerUp);

        return () => {
            dialog.removeEventListener('pointerdown', handlePointerDown);
            dialog.removeEventListener('pointerup', handlePointerUp);
        };
    }, [closeable, open]);

    const handleCancel = (event) => {
        if (!closeable) {
            event.preventDefault();
        }
    };

    const handleClose = () => {
        if (dialogRef.current) {
            dialogRef.current.returnValue = '';
        }
        if (open) {
            onClose();
        }
    };

    const maxWidthClass = MAX_WIDTH_CLASSES[maxWidth] || MAX_WIDTH_CLASSES.lg;

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            closedby={closeable ? 'any' : 'none'}
            onCancel={handleCancel}
            onClose={handleClose}
            className={`m-auto w-full max-w-[calc(100vw-2rem)] ${maxWidthClass} border-0 bg-transparent p-0 shadow-none overflow-visible`}
        >
            <div
                ref={panelRef}
                className="max-h-[90vh] overflow-y-auto rounded-xl border border-gray-200 bg-white text-left shadow-2xl dark:border-gray-700 dark:bg-gray-800"
            >
                {open ? children : null}
            </div>
        </dialog>
    );
}
