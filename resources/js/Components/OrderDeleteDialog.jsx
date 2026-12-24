import { useEffect, useId, useState } from 'react';
import NativeDialog from '@/Components/NativeDialog';

export default function OrderDeleteDialog({
    open = false,
    onClose = () => {},
    onConfirm = () => {},
    processing = false,
    order = null,
    error = '',
}) {
    const titleId = useId();
    const descId = useId();
    const reasonId = useId();
    const reasonErrorId = useId();
    const [reason, setReason] = useState('');

    useEffect(() => {
        if (open) {
            setReason('');
        }
    }, [open, order?.id]);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (processing) return;
        onConfirm(reason.trim());
    };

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
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div className="flex items-start gap-3">
                    <div className="shrink-0 flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300">
                        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    <div className="min-w-0">
                        <h1 id={titleId} className="text-lg font-bold text-gray-900 dark:text-white">
                            Delete &amp; Archive Order?
                        </h1>
                        <p id={descId} className="mt-1.5 text-sm text-gray-600 dark:text-gray-300">
                            {order ? (
                                <>
                                    Deleting{' '}
                                    <span className="font-semibold text-gray-900 dark:text-white">{order.order_number}</span>
                                    {order.customer?.name ? (
                                        <>
                                            {' '}for{' '}
                                            <span className="font-semibold text-gray-900 dark:text-white">{order.customer.name}</span>
                                        </>
                                    ) : null}
                                    {' '}(<span className="font-semibold text-gray-900 dark:text-white">₱{parseFloat(order.order_total || 0).toFixed(2)}</span>) will restore any deducted inventory stock and exclude it from active reports. The order will be safely archived so an admin can review or restore it later, and this action is recorded in Activity Logs.
                                </>
                            ) : (
                                'Deleting this order will restore any deducted inventory stock, exclude it from active reports, and archive it in Activity Logs.'
                            )}
                        </p>
                    </div>
                </div>

                <div>
                    <label
                        htmlFor={reasonId}
                        className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                        Reason for deletion <span className="text-xs font-normal text-gray-500 dark:text-gray-400">(optional, recommended)</span>
                    </label>
                    <textarea
                        id={reasonId}
                        rows={3}
                        maxLength={500}
                        value={reason}
                        disabled={processing}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="e.g. Duplicate order entry, test order, client requested removal..."
                        aria-invalid={error ? 'true' : 'false'}
                        aria-describedby={error ? reasonErrorId : undefined}
                        className="mt-1.5 block w-full rounded-lg border-gray-300 shadow-sm text-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-100 focus:border-rose-500 focus:ring-rose-500 disabled:opacity-50"
                    />
                    <div className="mt-1 flex items-center justify-between gap-2">
                        {error ? (
                            <p id={reasonErrorId} role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                                {error}
                            </p>
                        ) : (
                            <span />
                        )}
                        <span className="text-[11px] text-gray-400 dark:text-gray-500">
                            {reason.length}/500
                        </span>
                    </div>
                </div>

                <div className="flex flex-wrap justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-700">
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
                        type="submit"
                        disabled={processing}
                        className="px-4 py-2.5 min-h-[44px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                    >
                        {processing ? 'Deleting...' : 'Delete Order'}
                    </button>
                </div>
            </form>
        </NativeDialog>
    );
}
