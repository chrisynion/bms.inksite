<?php

namespace App\Http\Controllers;

use App\Models\Employee;
use App\Models\InventoryItem;
use App\Models\MaterialWaste;
use Illuminate\Http\Request;
use Inertia\Inertia;

class InventoryController extends Controller
{
    public function index(Request $request)
    {
        $isAdmin = $request->user()?->isAdmin() ?? false;

        $recentWastes = MaterialWaste::with(['order:id,order_number,deleted_at', 'employee', 'logger:id,name'])
            ->orderByDesc('waste_date')
            ->orderByDesc('id')
            ->take(20)
            ->get()
            ->map(fn (MaterialWaste $waste) => $waste->toFrontendArray($isAdmin))
            ->values()
            ->all();

        return Inertia::render('Inventory/Index', [
            'inventory' => InventoryItem::latest()->get(),
            'recent_wastes' => $recentWastes,
            'employees' => Employee::orderBy('name')->get(['id', 'name']),
            'waste_reasons' => MaterialWaste::REASONS,
            'can_manage_waste' => $isAdmin,
        ]);
    }

    public function create()
    {
        return Inertia::render('Inventory/Create');
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'type' => 'nullable|string',
            'color' => 'nullable|string',
            'finish' => 'nullable|string',
            'thickness' => 'nullable|numeric',
            'width' => 'nullable|numeric',
            'length' => 'nullable|numeric',
            'price' => 'required|numeric|min:0',
            'stock' => 'required|numeric|min:0',
            'location' => 'nullable|string',
            'form' => 'nullable|string',
            // Roll specific
            'purchase_price' => 'nullable|numeric|min:0',
            'roll_width' => 'nullable|numeric|min:0',
            'roll_width_unit' => 'nullable|string',
            'roll_length' => 'nullable|numeric|min:0',
            'roll_length_unit' => 'nullable|string',
            'price_sqft' => 'nullable|numeric|min:0',
            'price_sqin' => 'nullable|numeric|min:0',
            'price_sqm' => 'nullable|numeric|min:0',
            'price_sqcm' => 'nullable|numeric|min:0',
        ]);

        InventoryItem::create($validated);

        return redirect()->route('inventory.index')->with('success', 'Item created successfully.');
    }

    public function edit(InventoryItem $inventory)
    {
        return Inertia::render('Inventory/Edit', [
            'item' => $inventory,
        ]);
    }

    public function update(Request $request, InventoryItem $inventory)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'type' => 'nullable|string',
            'color' => 'nullable|string',
            'finish' => 'nullable|string',
            'thickness' => 'nullable|numeric',
            'width' => 'nullable|numeric',
            'length' => 'nullable|numeric',
            'price' => 'required|numeric|min:0',
            'stock' => 'required|numeric|min:0',
            'location' => 'nullable|string',
            'form' => 'nullable|string',
            // Roll specific
            'purchase_price' => 'nullable|numeric|min:0',
            'roll_width' => 'nullable|numeric|min:0',
            'roll_width_unit' => 'nullable|string',
            'roll_length' => 'nullable|numeric|min:0',
            'roll_length_unit' => 'nullable|string',
            'price_sqft' => 'nullable|numeric|min:0',
            'price_sqin' => 'nullable|numeric|min:0',
            'price_sqm' => 'nullable|numeric|min:0',
            'price_sqcm' => 'nullable|numeric|min:0',
        ]);

        $inventory->update($validated);

        return redirect()->route('inventory.index')->with('success', 'Item updated successfully.');
    }

    public function destroy(InventoryItem $inventory)
    {
        $inventory->delete();

        return redirect()->route('inventory.index')->with('success', 'Item deleted successfully.');
    }
}
