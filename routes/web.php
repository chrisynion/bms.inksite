<?php

use App\Http\Controllers\ContractorController;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\EmployeeController;
use App\Http\Controllers\EmployeeOvertimeController;
use App\Http\Controllers\EquipmentController;
use App\Http\Controllers\GlobalSearchController;
use App\Http\Controllers\InventoryController;
use App\Http\Controllers\InvoiceController;
use App\Http\Controllers\MaterialWasteController;
use App\Http\Controllers\OrderAuditLogController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\QuotationController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\ServiceController;
use App\Http\Controllers\SettingController;
use App\Http\Controllers\SupplierController;
use App\Http\Controllers\SystemInstallController;
use App\Http\Controllers\TransactionController;
use App\Http\Controllers\UserController;
use App\Http\Middleware\AdminMiddleware;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/system/install', [SystemInstallController::class, 'install'])->name('system.install');

Route::get('/', function () {
    return Inertia::render('Welcome', [
        'canLogin' => Route::has('login'),
        'canRegister' => Route::has('register'),
        'laravelVersion' => Application::VERSION,
        'phpVersion' => PHP_VERSION,
    ]);
});

Route::get('/portfolio', function () {
    return Inertia::render('Portfolio');
})->name('portfolio');

Route::get('/resume', function () {
    return Inertia::render('Resume');
})->name('resume');

Route::get('/dashboard', [DashboardController::class, 'index'])->middleware(['auth', 'verified'])->name('dashboard');

Route::middleware('auth')->group(function () {
    Route::get('global-search', [GlobalSearchController::class, 'index'])->name('global-search');
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
    Route::resource('inventory', InventoryController::class);
    Route::resource('services', ServiceController::class);
    Route::resource('orders', OrderController::class)->except(['destroy']);
    Route::post('material-wastes', [MaterialWasteController::class, 'store'])->name('material-wastes.store');
    Route::resource('invoices', InvoiceController::class)->except(['destroy']);
    Route::resource('payments', PaymentController::class)->except(['destroy']);
    Route::resource('customers', CustomerController::class);
    Route::get('quotation', [QuotationController::class, 'index'])->name('quotation.index');
    Route::post('quotation/settings', [QuotationController::class, 'updateSettings'])->name('quotation.settings.update');

    Route::get('settings', [SettingController::class, 'index'])->name('settings.index');
    Route::post('settings', [SettingController::class, 'update'])->name('settings.update');

    Route::post('employees/{employee}/overtimes', [EmployeeOvertimeController::class, 'store'])->name('employee-overtimes.store');
    Route::delete('employee-overtimes/{overtime}', [EmployeeOvertimeController::class, 'destroy'])->name('employee-overtimes.destroy');

    Route::middleware(AdminMiddleware::class)->group(function () {
        Route::get('reports', [ReportController::class, 'index'])->name('reports.index');
        Route::post('reports/generate', [ReportController::class, 'generate'])->name('reports.generate');
        Route::post('reports/sync-paid-orders', [ReportController::class, 'syncPaidOrders'])->name('reports.sync-paid-orders');
        Route::resource('transactions', TransactionController::class)->only(['index', 'store', 'destroy']);
        Route::resource('employees', EmployeeController::class);
        Route::resource('equipment', EquipmentController::class);
        Route::resource('suppliers', SupplierController::class);
        Route::resource('contractors', ContractorController::class);
        Route::resource('users', UserController::class);
        Route::delete('orders/{order}', [OrderController::class, 'destroy'])->name('orders.destroy');
        Route::post('orders/{order}/restore', [OrderController::class, 'restore'])->withTrashed()->name('orders.restore');
        Route::delete('invoices/{invoice}', [InvoiceController::class, 'destroy'])->name('invoices.destroy');
        Route::delete('payments/{payment}', [PaymentController::class, 'destroy'])->name('payments.destroy');
        Route::get('activity-logs', [OrderAuditLogController::class, 'index'])->name('activity-logs.index');
        Route::delete('material-wastes/{materialWaste}', [MaterialWasteController::class, 'destroy'])->name('material-wastes.destroy');
    });
});

require __DIR__.'/auth.php';
