import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import MaterialWasteModal from '@/Components/MaterialWasteModal';
import ConfirmDeleteDialog from '@/Components/ConfirmDeleteDialog';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { useState } from 'react';

export default function Index({
    auth,
    inventory,
    recent_wastes = [],
    employees = [],
    waste_reasons = {},
    can_manage_waste = false,
    flash,
}) {
    const { delete: destroy } = useForm();
    const [showWasteModal, setShowWasteModal] = useState(false);
    const [wasteToDelete, setWasteToDelete] = useState(null);
    const [deletingWaste, setDeletingWaste] = useState(false);

    const successMessage = flash?.success || auth?.flash?.success;

    const handleDeleteWaste = () => {
        if (!wasteToDelete) return;
        setDeletingWaste(true);
        router.delete(route('material-wastes.destroy', wasteToDelete.id), {
            preserveScroll: true,
            onSuccess: () => setWasteToDelete(null),
            onFinish: () => setDeletingWaste(false),
        });
    };

    return (
        <AuthenticatedLayout
            user={auth.user}
            header={<h2 className="font-semibold text-xl text-gray-800 dark:text-gray-200 leading-tight">Inventory</h2>}
        >
            <Head title="Inventory" />
            <div className="py-12">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {successMessage && (
                        <div className="bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-300 px-4 py-3 rounded-lg shadow-sm text-sm font-medium">
                            {successMessage}
                        </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-3">
                        <button
                            type="button"
                            onClick={() => setShowWasteModal(true)}
                            className="px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700 transition font-medium text-sm shadow-sm"
                        >
                            Log Shop Waste
                        </button>
                        <Link
                            href={route('inventory.create')}
                            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition font-medium text-sm shadow-sm"
                        >
                            Add New Item
                        </Link>
                    </div>

                    <div className="bg-white dark:bg-gray-800 overflow-hidden shadow-sm flex flex-col sm:rounded-lg">
                        <div className="p-6 text-gray-900 dark:text-gray-100 overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                                <thead>
                                    <tr>
                                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Name</th>
                                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Type</th>
                                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Price (₱)</th>
                                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Stock</th>
                                        <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                                    {inventory.map((item) => (
                                        <tr key={item.id}>
                                            <td className="px-6 py-4 whitespace-nowrap">{item.name}</td>
                                            <td className="px-6 py-4 whitespace-nowrap">{item.type || '-'}</td>
                                            <td className="px-6 py-4 whitespace-nowrap">₱{parseFloat(item.price).toFixed(2)}</td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <span className={`px-2 py-1 rounded-full text-xs ${item.stock > 10 ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'}`}>
                                                    {item.stock}{item.form ? ` ${item.form}` : ''}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium flex gap-4">
                                                <Link href={route('inventory.edit', item.id)} className="text-indigo-600 hover:text-indigo-900 dark:text-indigo-400 dark:hover:text-indigo-300">Edit</Link>
                                                <button type="button" onClick={() => { if (confirm('Delete this item?')) destroy(route('inventory.destroy', item.id)); }} className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300">Delete</button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {inventory.length === 0 && <div className="text-center py-8 text-gray-500 dark:text-gray-400">No inventory items found. Add some to get started!</div>}
                        </div>
                    </div>

                    {/* Recent Material Waste Log */}
                    <div className="bg-white dark:bg-gray-800 overflow-hidden shadow-sm sm:rounded-lg border border-rose-100 dark:border-rose-900/40">
                        <div className="p-6">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 dark:border-gray-700 pb-3 mb-4">
                                <div>
                                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                                        Recent Material Waste Log
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Latest order reprints, spoilage, and general shop waste deductions.
                                    </p>
                                </div>
                            </div>

                            {recent_wastes.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm">
                                        <thead className="bg-gray-50 dark:bg-gray-900/60">
                                            <tr>
                                                <th scope="col" className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Date</th>
                                                <th scope="col" className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Source</th>
                                                <th scope="col" className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Material</th>
                                                <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Deducted</th>
                                                <th scope="col" className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Reason</th>
                                                <th scope="col" className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Operator</th>
                                                {can_manage_waste && (
                                                    <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Cost</th>
                                                )}
                                                {can_manage_waste && (
                                                    <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Action</th>
                                                )}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                            {recent_wastes.map((waste) => (
                                                <tr key={waste.id} className="hover:bg-gray-50 dark:hover:bg-gray-900/30">
                                                    <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-600 dark:text-gray-300">
                                                        {waste.waste_date || '—'}
                                                    </td>
                                                    <td className="px-4 py-3 whitespace-nowrap text-xs">
                                                        {waste.order_id && waste.order_number ? (
                                                            waste.order_deleted ? (
                                                                <span className="font-medium text-gray-500 dark:text-gray-400">
                                                                    {waste.order_number} (Deleted)
                                                                </span>
                                                            ) : (
                                                                <Link
                                                                    href={route('orders.edit', waste.order_id)}
                                                                    className="font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400"
                                                                >
                                                                    {waste.order_number}
                                                                </Link>
                                                            )
                                                        ) : (
                                                            <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                                                Shop / General
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="font-medium text-gray-900 dark:text-gray-100">
                                                            {waste.inventory_item_name}
                                                        </div>
                                                        {waste.width && waste.height && (
                                                            <div className="text-xs text-gray-500 dark:text-gray-400">
                                                                {waste.width} × {waste.height} ft × {waste.quantity}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 whitespace-nowrap text-right font-semibold text-gray-900 dark:text-gray-100">
                                                        {Number(waste.deducted_amount).toFixed(2)} {waste.material_form || ''}
                                                    </td>
                                                    <td className="px-4 py-3 whitespace-nowrap">
                                                        <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                                            {waste.reason_label}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-xs text-gray-700 dark:text-gray-300">
                                                        <div>{waste.employee_name || 'Unassigned'}</div>
                                                        {waste.logged_by_name && (
                                                            <div className="text-[11px] text-gray-500 dark:text-gray-400">
                                                                by {waste.logged_by_name}
                                                            </div>
                                                        )}
                                                    </td>
                                                    {can_manage_waste && (
                                                        <td className="px-4 py-3 whitespace-nowrap text-right font-bold text-rose-700 dark:text-rose-400">
                                                            ₱{Number(waste.total_cost || 0).toFixed(2)}
                                                        </td>
                                                    )}
                                                    {can_manage_waste && (
                                                        <td className="px-4 py-3 whitespace-nowrap text-right">
                                                            <button
                                                                type="button"
                                                                onClick={() => setWasteToDelete(waste)}
                                                                className="text-xs font-semibold text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300"
                                                            >
                                                                Delete &amp; Restore
                                                            </button>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="py-6 text-center text-sm text-gray-500 dark:text-gray-400 border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">
                                    No material waste logged yet.
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <MaterialWasteModal
                open={showWasteModal}
                onClose={() => setShowWasteModal(false)}
                inventoryItems={inventory}
                wasteReasons={waste_reasons}
                employees={employees}
                showCosts={can_manage_waste}
            />

            <ConfirmDeleteDialog
                open={Boolean(wasteToDelete)}
                onClose={() => setWasteToDelete(null)}
                onConfirm={handleDeleteWaste}
                processing={deletingWaste}
                waste={wasteToDelete}
            />
        </AuthenticatedLayout>
    );
}
