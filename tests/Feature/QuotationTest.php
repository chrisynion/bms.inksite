<?php

use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Inertia\Testing\AssertableInertia as Assert;

test('unauthenticated users cannot view or update quotation settings', function () {
    $this->get(route('quotation.index'))
        ->assertRedirect(route('login'));

    $this->post(route('quotation.settings.update'), [
        'totalPriceLabel' => 'Total:',
    ])->assertRedirect(route('login'));
});

test('authenticated user can view quotation generator with expected dbSettings keys', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get(route('quotation.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Quotation/Index')
            ->has('dbSettings', fn (Assert $settings) => $settings
                ->has('showTotalPrice')
                ->has('totalPriceLabel')
                ->has('totalPrice')
                ->has('tableFooterNote')
                ->etc()
            )
        );
});

test('authenticated user can save and reload total price settings and strips html tags', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('quotation.settings.update'), [
            'showTotalPrice' => '1',
            'totalPriceLabel' => '<b>Total Price:</b>',
            'totalPrice' => '<script>alert(1)</script>₱28,000.00',
            'tableFooterNote' => 'Mockups are attached.',
        ])
        ->assertRedirect();

    expect(Setting::where('key', 'quotation_show_total_price')->value('value'))->toBe('1')
        ->and(Setting::where('key', 'quotation_total_price_label')->value('value'))->toBe('Total Price:')
        ->and(Setting::where('key', 'quotation_total_price')->value('value'))->toBe('alert(1)₱28,000.00')
        ->and(Setting::where('key', 'quotation_table_footer')->value('value'))->toBe('Mockups are attached.');

    $this->actingAs($user)
        ->get(route('quotation.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Quotation/Index')
            ->where('dbSettings.showTotalPrice', true)
            ->where('dbSettings.totalPriceLabel', 'Total Price:')
            ->where('dbSettings.totalPrice', 'alert(1)₱28,000.00')
            ->where('dbSettings.tableFooterNote', 'Mockups are attached.')
        );

    $this->actingAs($user)
        ->post(route('quotation.settings.update'), [
            'showTotalPrice' => '0',
        ])
        ->assertRedirect();

    $this->actingAs($user)
        ->get(route('quotation.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Quotation/Index')
            ->where('dbSettings.showTotalPrice', false)
        );
});

test('clearing totalPrice and tableFooterNote overwrites previous values with empty strings', function () {
    $user = User::factory()->create();

    Setting::create([
        'key' => 'quotation_total_price',
        'value' => '₱28,000.00',
        'group' => 'quotation',
        'type' => 'string',
    ]);
    Setting::create([
        'key' => 'quotation_table_footer',
        'value' => 'Previous note',
        'group' => 'quotation',
        'type' => 'string',
    ]);

    $this->actingAs($user)
        ->post(route('quotation.settings.update'), [
            'totalPrice' => '',
            'tableFooterNote' => '',
        ])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    expect(Setting::where('key', 'quotation_total_price')->value('value'))->toBe('')
        ->and(Setting::where('key', 'quotation_table_footer')->value('value'))->toBe('');

    $this->actingAs($user)
        ->get(route('quotation.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Quotation/Index')
            ->where('dbSettings.totalPrice', '')
            ->where('dbSettings.tableFooterNote', '')
        );
});

test('quotation settings update rejects invalid showTotalPrice and non-image logo uploads', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('quotation.settings.update'), [
            'showTotalPrice' => 'not-a-boolean',
            'logo' => UploadedFile::fake()->create('malware.txt', 10, 'text/plain'),
        ])
        ->assertSessionHasErrors(['showTotalPrice', 'logo']);
});
