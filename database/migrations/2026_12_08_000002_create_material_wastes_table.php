<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('material_wastes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->nullable()->constrained('orders')->nullOnDelete();
            $table->foreignId('order_item_id')->nullable()->constrained('order_items')->nullOnDelete();
            $table->foreignId('inventory_item_id')->nullable()->constrained('inventory_items')->nullOnDelete();
            $table->string('inventory_item_name');
            $table->string('material_form')->nullable();
            $table->decimal('quantity', 12, 2);
            $table->decimal('width', 10, 2)->nullable();
            $table->decimal('height', 10, 2)->nullable();
            $table->decimal('deducted_amount', 12, 2);
            $table->decimal('unit_cost', 15, 4)->default(0);
            $table->decimal('total_cost', 12, 2)->default(0);
            $table->string('reason', 50);
            $table->foreignId('employee_id')->nullable()->constrained('employees')->nullOnDelete();
            $table->foreignId('logged_by')->nullable()->constrained('users')->nullOnDelete();
            $table->date('waste_date');
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['order_id', 'waste_date']);
            $table->index('waste_date');
            $table->index('inventory_item_id');
            $table->index('reason');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('material_wastes');
    }
};
