<?php

namespace App\Http\Controllers;

use App\Models\Invoice;
use App\Models\Order;
use App\Services\OrderAuditService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;

class InvoiceController extends Controller
{
    public function __construct(protected OrderAuditService $auditService) {}

    public function index(Request $request)
    {
        return Inertia::render('Invoices/Index', [
            'invoices' => Invoice::whereHas('order')->with(['order.customer'])->latest()->get(),
            'can_delete_invoices' => $request->user()?->isAdmin() ?? false,
        ]);
    }

    public function show(Request $request, Invoice $invoice)
    {
        $invoice->load(['order.customer', 'order.items.service', 'order.payments']);
        abort_unless($invoice->order !== null, 404);

        $isAdmin = $request->user()?->isAdmin() ?? false;

        return Inertia::render('Invoices/Show', [
            'invoice' => $invoice,
            'can_delete_invoices' => $isAdmin,
            'can_edit_order' => $isAdmin || ! $invoice->order->isLockedForStaff(),
        ]);
    }

    public function store(Request $request)
    {
        $request->validate(['order_id' => 'required|exists:orders,id']);

        $order = Order::with('items', 'invoice')->findOrFail($request->order_id);

        if ($order->invoice) {
            return back()->with('error', 'Invoice already exists for this order.');
        }

        $itemsSubtotal = $order->items->isNotEmpty()
            ? round((float) $order->items->sum('total_price'), 2)
            : round((float) $order->order_total + (float) ($order->discount_amount ?? 0), 2);
        $discount_amount = round((float) ($order->discount_amount ?? 0), 2);
        $taxable_subtotal = max(0.0, round($itemsSubtotal - $discount_amount, 2));
        $tax_rate = 0; // Default tax rate could come from settings
        $tax_amount = round($taxable_subtotal * ($tax_rate / 100), 2);
        $total_amount = round($taxable_subtotal + $tax_amount, 2);

        $invoice = Invoice::create([
            'order_id' => $order->id,
            'invoice_number' => 'INV-'.strtoupper(Str::random(8)),
            'issue_date' => now(),
            'due_date' => now()->addDays(14),
            'subtotal' => $itemsSubtotal,
            'tax_rate' => $tax_rate,
            'tax_amount' => $tax_amount,
            'discount_amount' => $discount_amount,
            'total_amount' => $total_amount,
            'status' => 'draft',
        ]);

        $this->auditService->logInvoiceEvent(
            $order,
            'invoice_created',
            'Generated invoice '.$invoice->invoice_number.' (₱'.number_format((float) $invoice->total_amount, 2).')',
            $request->user(),
            [
                [
                    'field' => 'invoice',
                    'label' => 'Invoice Generated',
                    'before' => null,
                    'after' => $invoice->invoice_number.' · ₱'.number_format((float) $invoice->total_amount, 2),
                ],
            ],
            $request
        );

        return redirect()->route('invoices.show', $invoice->id)->with('success', 'Invoice generated successfully.');
    }

    public function update(Request $request, Invoice $invoice)
    {
        $order = $invoice->order;
        abort_unless($order !== null, 404);

        if (! ($request->user()?->isAdmin() ?? false) && $order->isLockedForStaff()) {
            abort(403, $order->getStaffLockReason() ?? 'This order is locked and can only be modified by an administrator.');
        }

        $validated = $request->validate([
            'status' => 'required|string',
            'due_date' => 'required|date',
            'notes' => 'nullable|string',
        ]);

        $beforeInvoiceStatus = (string) $invoice->status;
        $beforeOrderStatus = (string) $order->status;
        $beforePaymentStatus = (string) $order->payment_status;

        $invoice->update($validated);

        if ($validated['status'] == 'paid') {
            $order->update([
                'payment_status' => 'paid',
                'fully_paid_at' => $order->fully_paid_at ?? now(),
                'updated_by' => $request->user()?->id,
            ]);
        } elseif ($order->payment_status === 'paid') {
            $orderUpdates = [
                'payment_status' => $validated['status'] === 'partial' ? 'partial' : 'unpaid',
                'fully_paid_at' => null,
                'updated_by' => $request->user()?->id,
            ];
            if ($order->status === 'completed') {
                $orderUpdates['status'] = 'ready';
            }
            $order->update($orderUpdates);
        }

        $order->refresh();
        $changes = [];
        if ($beforeInvoiceStatus !== (string) $invoice->status) {
            $changes[] = [
                'field' => 'invoice_status',
                'label' => 'Invoice Status ('.$invoice->invoice_number.')',
                'before' => $beforeInvoiceStatus,
                'after' => (string) $invoice->status,
            ];
        }
        if ($beforePaymentStatus !== (string) $order->payment_status) {
            $changes[] = [
                'field' => 'payment_status',
                'label' => 'Payment Status',
                'before' => $beforePaymentStatus,
                'after' => (string) $order->payment_status,
            ];
        }
        if ($beforeOrderStatus !== (string) $order->status) {
            $changes[] = [
                'field' => 'status',
                'label' => 'Order Status',
                'before' => $beforeOrderStatus,
                'after' => (string) $order->status,
            ];
        }

        $this->auditService->logInvoiceEvent(
            $order,
            'invoice_updated',
            'Updated invoice '.$invoice->invoice_number.' (status: '.$invoice->status.')',
            $request->user(),
            $changes,
            $request
        );

        return back()->with('success', 'Invoice updated.');
    }

    public function destroy(Request $request, Invoice $invoice)
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Unauthorized access. Admins only.');

        $order = $invoice->order()->withTrashed()->first();
        $invoiceNumber = (string) $invoice->invoice_number;
        $invoiceTotal = (float) ($invoice->total_amount ?? 0);

        $invoice->delete();

        if ($order) {
            $this->auditService->logInvoiceEvent(
                $order,
                'invoice_deleted',
                'Deleted invoice '.$invoiceNumber.' (₱'.number_format($invoiceTotal, 2).')',
                $request->user(),
                [
                    [
                        'field' => 'invoice',
                        'label' => 'Invoice Deleted',
                        'before' => $invoiceNumber.' · ₱'.number_format($invoiceTotal, 2),
                        'after' => null,
                    ],
                ],
                $request
            );
        }

        return redirect()->route('invoices.index')->with('success', 'Invoice deleted successfully.');
    }
}
