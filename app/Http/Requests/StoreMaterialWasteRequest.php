<?php

namespace App\Http\Requests;

use App\Models\MaterialWaste;
use App\Models\OrderItem;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreMaterialWasteRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, array<int, mixed>|string>
     */
    public function rules(): array
    {
        return [
            'order_id' => ['nullable', 'integer', 'exists:orders,id'],
            'order_item_id' => [
                'nullable',
                'integer',
                'exists:order_items,id',
                function (string $attribute, mixed $value, Closure $fail): void {
                    if ($value === null || $value === '') {
                        return;
                    }

                    $orderId = $this->input('order_id');
                    if (empty($orderId)) {
                        $fail('An order is required when selecting a line item.');

                        return;
                    }

                    if (OrderItem::where('id', $value)->where('order_id', $orderId)->doesntExist()) {
                        $fail('The selected line item does not belong to this order.');
                    }
                },
            ],
            'inventory_item_id' => ['required', 'integer', 'exists:inventory_items,id'],
            'quantity' => ['required', 'numeric', 'gt:0', 'max:999999'],
            'width' => ['nullable', 'numeric', 'gt:0', 'max:99999', 'required_with:height'],
            'height' => ['nullable', 'numeric', 'gt:0', 'max:99999', 'required_with:width'],
            'reason' => ['required', 'string', Rule::in(array_keys(MaterialWaste::REASONS))],
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'waste_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
