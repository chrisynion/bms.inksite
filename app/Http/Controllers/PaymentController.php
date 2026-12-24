<?php

namespace App\Http\Controllers;

use App\Models\Invoice;
use App\Models\Payment;
use App\Services\OrderAuditService;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    public function __construct(protected OrderAuditService $auditService) {}

    public function store(Request $request)
    {
        $validated = $request->validate([
            'invoice_id' => 'required|exists:invoices,id',
            'amount' => 'required|numeric|min:0.01',
            'payment_method' => 'required|string',
            'payment_date' => 'required|date',
            'reference_number' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $invoice = Invoice::with('payments', 'order')->findOrFail($validated['invoice_id']);
        abort_unless($invoice->order !== null, 404);

        if (! ($request->user()?->isAdmin() ?? false) && $invoice->order->isLockedForStaff()) {
            abort(403, $invoice->order->getStaffLockReason() ?? 'This order is locked and can only be modified by an administrator.');
        }

        $payment = Payment::create($validated);
        $invoice->load('payments');
        $totalPaid = $invoice->payments->sum('amount');

        if ($totalPaid >= $invoice->total_amount) {
            $invoice->update(['status' => 'paid']);
            $invoice->order->update([
                'payment_status' => 'paid',
                'payment_amount' => $invoice->order->order_total,
                'fully_paid_at' => $invoice->order->fully_paid_at ?? now(),
                'updated_by' => $request->user()?->id,
            ]);

            $orderPaymentsTotal = (float) $invoice->order->payments()->sum('amount');
            if ($orderPaymentsTotal < (float) $invoice->order->order_total) {
                $invoice->order->payments()->create([
                    'payment_mode' => $validated['payment_method'],
                    'amount' => (float) $invoice->order->order_total - $orderPaymentsTotal,
                    'reference_number' => $validated['reference_number'] ?? ('Invoice '.$invoice->invoice_number),
                    'payment_date' => $validated['payment_date'],
                ]);
            }
        } elseif ($totalPaid > 0) {
            $invoice->order->update([
                'payment_status' => 'partial',
                'payment_amount' => $totalPaid,
                'fully_paid_at' => null,
                'updated_by' => $request->user()?->id,
            ]);
        }

        $this->auditService->logPaymentEvent(
            $invoice->order,
            'payment_added',
            'Recorded payment of ₱'.number_format((float) $payment->amount, 2).' via '.$validated['payment_method'].' (Invoice '.$invoice->invoice_number.')',
            $request->user(),
            [
                [
                    'field' => 'payment',
                    'label' => 'Payment Added',
                    'before' => null,
                    'after' => $validated['payment_method'].' · ₱'.number_format((float) $payment->amount, 2).' · '.$validated['payment_date'],
                ],
            ],
            $request
        );

        return back()->with('success', 'Payment recorded successfully.');
    }

    public function destroy(Request $request, Payment $payment)
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Unauthorized access. Admins only.');

        $invoice = $payment->invoice;
        $order = $invoice?->order()->withTrashed()->first();
        $amount = (float) $payment->amount;
        $method = (string) $payment->payment_method;
        $invoiceNumber = $invoice?->invoice_number;

        $payment->delete();

        if ($invoice) {
            // Recalculate invoice status
            $totalPaid = $invoice->payments()->sum('amount');
            if ($totalPaid < $invoice->total_amount && $totalPaid > 0) {
                $invoice->update(['status' => 'sent']);
                if ($order) {
                    $orderUpdates = [
                        'payment_status' => 'partial',
                        'fully_paid_at' => null,
                        'updated_by' => $request->user()?->id,
                    ];
                    if ($order->status === 'completed') {
                        $orderUpdates['status'] = 'ready';
                    }
                    $order->update($orderUpdates);
                }
            } elseif ($totalPaid <= 0) {
                $invoice->update(['status' => 'sent']);
                if ($order) {
                    $orderUpdates = [
                        'payment_status' => 'unpaid',
                        'fully_paid_at' => null,
                        'updated_by' => $request->user()?->id,
                    ];
                    if ($order->status === 'completed') {
                        $orderUpdates['status'] = 'ready';
                    }
                    $order->update($orderUpdates);
                }
            }
        }

        if ($order) {
            $this->auditService->logPaymentEvent(
                $order,
                'payment_deleted',
                'Deleted payment of ₱'.number_format($amount, 2).' via '.$method.($invoiceNumber ? ' (Invoice '.$invoiceNumber.')' : ''),
                $request->user(),
                [
                    [
                        'field' => 'payment',
                        'label' => 'Payment Deleted',
                        'before' => $method.' · ₱'.number_format($amount, 2),
                        'after' => null,
                    ],
                ],
                $request
            );
        }

        return back()->with('success', 'Payment deleted successfully.');
    }
}
