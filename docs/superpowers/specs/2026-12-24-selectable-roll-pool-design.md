# Selectable Roll Pool on Services — Design Spec

**Date:** 2026-12-24  
**Status:** Approved

## Problem
Currently, attaching multiple roll sizes (e.g., `3.3 ft`, `4.5 ft`, `5.3 ft`, `6.1 ft` Tarpaulin Regular 10oz) to a single `Service` causes `OrderItem::syncInventory()` to deduct from **all** attached rolls simultaneously. Because of this, staff have to create separate services per roll width.

## Solution Overview
Add a per-pivot `is_selectable` flag on `service_inventory` so a single `Service` can combine:
- **Fixed consumables (`is_selectable = false`, default):** Always deducted automatically (e.g., ink, eyelets, tape, and all existing services).
- **Selectable material pool (`is_selectable = true`):** Valid roll sizes offered for selection on an order line item (one chosen roll per line item).

Store the chosen roll on `order_items.selected_inventory_item_id`, deduct only that chosen roll plus fixed consumables when the order enters a deduction status (`in_progress`, `ready`, `completed`), and auto-fit the narrowest in-stock roll when dimensions are entered.

## 1. Database Changes (Non-Breaking)
1. **`service_inventory` pivot table**
   - Add `is_selectable` (`boolean`, default `false`, after `quantity`).
   - Migration: `2026_12_24_000001_add_is_selectable_to_service_inventory_table.php`.
2. **`order_items` table**
   - Add `selected_inventory_item_id` (nullable FK referencing `inventory_items.id`, `nullOnDelete()`, after `service_id`).
   - Migration: `2026_12_24_000002_add_selected_inventory_item_id_to_order_items_table.php`.
   - Existing `order_items.inventory_deductions` JSON map remains unchanged for restore/re-sync.

## 2. Backend Changes
- **`Service` model:** `inventoryItems()` includes `withPivot(['quantity', 'is_selectable'])`.
- **`OrderItem` model:**
  - Add `selectedInventoryItem()` `BelongsTo` relationship.
  - In `syncInventory()`, skip any pivot material with `is_selectable = true` unless its `id` matches `$this->selected_inventory_item_id`. Keep the existing area formula (`width × height × quantity × pivot.quantity`) for rolls and unit deduction for non-rolls.
- **`ServiceController`:**
  - Validate `inventory.*.id` (`required|exists:inventory_items,id`), `inventory.*.quantity` (`required|numeric|min:0`), and `inventory.*.is_selectable` (`nullable|boolean`).
  - Use `sync()` in both `store()` and `update()` with `['quantity' => ..., 'is_selectable' => (bool) ...]`.
- **`OrderController`:**
  - Eager-load `services` with safe, non-cost inventory columns only (`id`, `name`, `form`, `stock`, `roll_width`, `roll_width_unit`) in `create()` and `edit()`.
  - Eager-load `items.selectedInventoryItem` with the same non-cost columns in `edit()`.
  - Prioritize `$orderItem->selected_inventory_item_id` followed by fixed materials in `order_item_materials` / `order_material_ids` for `MaterialWasteModal`.
  - Validate `items.*.selected_inventory_item_id`:
    - Optional on `quote`, `pending`, `cancelled`.
    - Required on `in_progress`, `ready`, `completed` whenever a service has selectable materials **and** the line item is being synced (preserving legacy compatibility for already-deducted orders edited for unrelated fields).
    - Must belong to the service's selectable pool (except an unchanged legacy value when not re-syncing).
    - Normalized to `null` when a service has no selectable materials.
  - Include `selected_inventory_item_id` in `$specsChanged` during `update()` so switching rolls on an already-deducted order restores the old roll and deducts the new roll automatically.

## 3. Frontend Changes
- **`resources/js/utils/rollSelection.js`:**
  - Pure utilities for unit conversion to feet (`ft`, `in`, `m`, `cm`), selectable material filtering, deduction estimation (mirroring backend formula), best-fit roll matching (`min(width, height) <= rollWidthFt`, narrowest roll with sufficient stock, fallback to narrowest roll with `stock > 0`), and option label formatting.
- **`Services/Create.jsx` & `Services/Edit.jsx`:**
  - Add Deduction Mode `<select>` (`Always Deduct` vs `Choose on Order`) per material row, roll width in material labels, immutable `updateInventory`, inline validation errors, and a summary badge when selectable options exist.
- **`Orders/Create.jsx` & `Orders/Edit.jsx`:**
  - Render a **Roll / Material Size** `SearchableSelect` only when the chosen service has selectable materials (or a legacy saved `selected_inventory_item`).
  - Auto-select the best-fit roll on service/dimension/quantity change unless manually overridden by the user.
  - Preserve legacy saved roll option in `Edit.jsx` if no longer in the service's pool.
  - Display live estimated deduction, remaining stock, low-stock warnings, `exceeds_all` tiling guidance, inline validation errors, and a selected-roll pill in the line item header strip.

## 4. Verification
- Pest feature tests in `tests/Feature/SelectableRollPoolTest.php` covering service setup, quote-to-production validation, selective deduction, roll switching, status revert/delete restoration, invalid roll rejection, legacy order compatibility, non-leakage of cost props, waste modal material prioritization, and switching services.
- Laravel Pint formatting check on all touched PHP files.
- Full Pest suite (`php artisan test`) and Vite production build (`npm run build`).
