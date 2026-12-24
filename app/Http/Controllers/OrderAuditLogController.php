<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\OrderAuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;

class OrderAuditLogController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Unauthorized access. Admins only.');

        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:80'],
            'action' => ['nullable', 'string', 'in:'.implode(',', array_keys(OrderAuditLog::ACTIONS))],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
        ]);

        $query = OrderAuditLog::with(['order:id,order_number,deleted_at'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $search = trim((string) ($validated['search'] ?? ''));
        if ($search !== '') {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search);
            $like = '%'.$escaped.'%';
            $query->where(function ($q) use ($like) {
                $q->where('order_number', 'like', $like)
                    ->orWhere('customer_name', 'like', $like)
                    ->orWhere('actor_name', 'like', $like)
                    ->orWhere('summary', 'like', $like)
                    ->orWhere('reason', 'like', $like);
            });
        }

        if (! empty($validated['action'])) {
            $query->where('action', $validated['action']);
        }

        if (! empty($validated['user_id'])) {
            $query->where('user_id', (int) $validated['user_id']);
        }

        if (! empty($validated['date_from'])) {
            $query->whereDate('created_at', '>=', $validated['date_from']);
        }

        if (! empty($validated['date_to'])) {
            $query->whereDate('created_at', '<=', $validated['date_to']);
        }

        $logs = $query->paginate(25)
            ->withQueryString()
            ->through(fn (OrderAuditLog $log) => $log->toFrontendArray());

        $summaryStats = [
            'total_events' => OrderAuditLog::count(),
            'edits_count' => OrderAuditLog::where('action', 'updated')->count(),
            'cancellations_count' => OrderAuditLog::where('action', 'cancelled')->count(),
            'deletions_count' => OrderAuditLog::where('action', 'deleted')->count(),
            'deleted_orders_count' => Order::onlyTrashed()->count(),
        ];

        return Inertia::render('ActivityLogs/Index', [
            'logs' => $logs,
            'filters' => [
                'search' => $search,
                'action' => $validated['action'] ?? '',
                'user_id' => isset($validated['user_id']) ? (string) $validated['user_id'] : '',
                'date_from' => $validated['date_from'] ?? '',
                'date_to' => $validated['date_to'] ?? '',
            ],
            'actions' => OrderAuditLog::ACTIONS,
            'users' => User::orderBy('name')->get(['id', 'name', 'role']),
            'summary_stats' => $summaryStats,
        ]);
    }
}
