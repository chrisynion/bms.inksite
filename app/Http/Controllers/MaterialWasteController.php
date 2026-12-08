<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreMaterialWasteRequest;
use App\Models\MaterialWaste;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class MaterialWasteController extends Controller
{
    public function store(StoreMaterialWasteRequest $request): RedirectResponse
    {
        MaterialWaste::recordWaste($request->validated(), $request->user());

        return redirect()->back()->with('success', 'Material waste logged and inventory stock updated.');
    }

    public function destroy(Request $request, MaterialWaste $materialWaste): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Unauthorized access. Admins only.');

        $materialWaste->deleteAndRestoreStock();

        return redirect()->back()->with('success', 'Waste entry removed and inventory stock restored.');
    }
}
