<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GlobalSearchController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:80'],
        ]);

        $query = trim((string) ($validated['q'] ?? ''));

        if (mb_strlen($query) < 2) {
            return response()->json([
                'orders' => [],
                'customers' => [],
                'inventory' => [],
            ]);
        }

        $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $query);
        $like = '%'.$escaped.'%';
        $numericCandidate = ltrim($query, '#');
        $numericId = ctype_digit($numericCandidate) ? (int) $numericCandidate : null;

        $isAdmin = $request->user() && strtolower((string) $request->user()->role) === 'admin';

        $orders = Order::with('customer:id,name')
            ->select(['id', 'order_number', 'customer_id', 'status', 'order_total'])
            ->where(function ($q) use ($like, $numericId) {
                $q->where('order_number', 'like', $like)
                    ->orWhereHas('customer', fn ($customerQuery) => $customerQuery->where('name', 'like', $like));

                if ($numericId !== null && $numericId > 0) {
                    $q->orWhere('id', $numericId);
                }
            })
            ->orderByDesc('id')
            ->limit(5)
            ->get()
            ->map(fn (Order $order) => [
                'id' => $order->id,
                'order_number' => $order->order_number ?: '#'.str_pad((string) $order->id, 4, '0', STR_PAD_LEFT),
                'customer_name' => $order->customer?->name ?? 'Walk-in Client',
                'status' => $order->status,
                'order_total' => $isAdmin ? (float) $order->order_total : null,
                'url' => route('orders.edit', $order->id),
            ])
            ->values();

        $customers = Customer::query()
            ->select(['id', 'name', 'company_name', 'phone'])
            ->where(function ($q) use ($like) {
                $q->where('name', 'like', $like)
                    ->orWhere('company_name', 'like', $like)
                    ->orWhere('phone', 'like', $like);
            })
            ->orderBy('name')
            ->limit(5)
            ->get()
            ->map(fn (Customer $customer) => [
                'id' => $customer->id,
                'name' => $customer->name,
                'company_name' => $customer->company_name,
                'phone' => $customer->phone,
                'url' => route('customers.edit', $customer->id),
            ])
            ->values();

        $inventory = InventoryItem::query()
            ->select(['id', 'name', 'form', 'stock'])
            ->where(function ($q) use ($like) {
                $q->where('name', 'like', $like)
                    ->orWhere('type', 'like', $like)
                    ->orWhere('form', 'like', $like);
            })
            ->orderBy('name')
            ->limit(5)
            ->get()
            ->map(fn (InventoryItem $item) => [
                'id' => $item->id,
                'name' => $item->name,
                'form' => $item->form,
                'stock' => $item->stock,
                'url' => route('inventory.edit', $item->id),
            ])
            ->values();

        return response()->json([
            'orders' => $orders,
            'customers' => $customers,
            'inventory' => $inventory,
        ]);
    }
}
