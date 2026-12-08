import { useId } from 'react';
import NativeDialog from '@/Components/NativeDialog';

export default function ConfirmDeleteDialog({
    open = false,
    onClose = () => {},
    onConfirm = () => {},
    processing = false,
    waste = null,
}) {
    const titleId = useId();
    const descId = useId();

    return (
        <NativeDialog
            open={open}
            onClose={() => {
                if (!processing) {
                    onClose();
                }
            }}
            titleId={titleId}
            maxWidth="md"
            closeable={!processing}
        >
            <div className="p-6 space-y-4">
                <div className="flex items-start gap-3">
                    <div className="shrink-0 flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300">
                        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    <div>
                        <h1 id={titleId} className="text-lg font-bold text-gray-900 dark:text-white">
                            Remove Waste Entry &amp; Restore Stock?
                        </h1>
                        <p id={descId} className="mt-1.5 text-sm text-gray-600 dark:text-gray-300">
                            {waste ? (
                                <>
                                    Removing this <span className="font-semibold text-gray-900 dark:text-white">{waste.reason_label}</span> record for{' '}
                                    <span className="font-semibold text-gray-900 dark:text-white">{waste.inventory_item_name}</span> will restore{' '}
                                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                        {Number(waste.deducted_amount || 0).toFixed(2)} {waste.material_form || 'units'}
                                    </span>{' '}
                                    back to inventory stock.
                                </>
                            ) : (
                                'Removing this waste entry will restore its deducted amount back to inventory stock.'
                            )}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                    <button
                        type="button"
                        autoFocus
                        data-autofocus="true"
                        disabled={processing}
                        onClick={onClose}
                        className="px-4 py-2.5 min-h-[44px] rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={processing}
                        onClick={onConfirm}
                        className="px-4 py-2.5 min-h-[44px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                    >
                        {processing ? 'Restoring...' : 'Delete & Restore Stock'}
                    </button>
                </div>
            </div>
        </NativeDialog>
    );
}
