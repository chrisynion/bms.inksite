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
        Schema::table('order_items', function (Blueprint $table) {
            if (! Schema::hasColumn('order_items', 'discount_type')) {
                $table->string('discount_type', 20)->default('fixed')->after('unit_price');
            }
            if (! Schema::hasColumn('order_items', 'discount_value')) {
                $table->decimal('discount_value', 12, 2)->default(0)->after('discount_type');
            }
            if (! Schema::hasColumn('order_items', 'discount_amount')) {
                $table->decimal('discount_amount', 12, 2)->default(0)->after('discount_value');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $columns = array_values(array_filter(
                ['discount_type', 'discount_value', 'discount_amount'],
                fn (string $column) => Schema::hasColumn('order_items', $column)
            ));

            if (! empty($columns)) {
                $table->dropColumn($columns);
            }
        });
    }
};
