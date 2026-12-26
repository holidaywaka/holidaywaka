# Holidaywaka: ETG API certification submission

Product: **holidaywaka.com website** (hotel search and booking for end users). We do not resell the ETG API to third parties,
so the API-provider materials (client API docs) do not apply.

Contract model: **B2B, `deposit` payment type.** The guest pays Holidaywaka first. The ETG booking starts only after the
payment is confirmed, and ETG is paid from our deposit.

ETG process steps ([certification](https://docs.emergingtravel.com/docs/certification/)) and where each one stands:

| # | Step | Status | Where |
|---|---|---|---|
| 1 | Execute test cases (sandbox) | Done | [README.md](README.md): results table + full request/response JSON per case |
| 2 | Provide access and materials | Ready, see section 2 | Website access + logs |
| 3 | Pre-Certification Checklist | **To request from ETG API support** | Answers in section 4 are pre-filled |
| 4–6 | Review, approval, production key | After submission | Then the API partnership formalisation |

---

## 1. Test cases (step 1)

All 7 mandatory sandbox cases pass through the same code path a customer uses. See [README.md](README.md) for the
latest run: `partner_order_id`, ETG `order_id`, outcome, and a JSON log with every ETG request and response.

| Case | Hotel | Setup |
|---|---|---|
| Multiroom, mixed adults and children | 10004834 | Room 1: 2 adults + child 3. Room 2: 2 adults + children 1, 5, 17 |
| Booking with children | 10004834 | 1 room, 2 adults + children 0 and 17 |
| Uzbekistan citizenship | 10004834 | `residency: "uz"`, 1 room, 2 adults |
| Price increase at prebook | 8819557 | `price_increase_percent: 10`; new price shown to the guest before payment |
| Success after `unknown` | any | `partner_order_id` ending `unknown_success`; polled until `ok` |
| `soldout` after `unknown` | any | ending `unknown_soldout`; polled until `soldout`, booking failed |
| `book_limit` after `unknown` | any | ending `unknown_book_limit`; booking failed |

Re-run: `cd backend && node src/scripts/ratehawk-certification.js` (refuses to run unless `RATEHAWK_API_URL` is the sandbox).

## 2. Access and materials (step 2)

- **Website access:** hotels are live on **dev.holidaywaka.com** (connected to the sandbox key). The public
  holidaywaka.com keeps hotels hidden until production access is granted. Reviewers can search and book without an
  account and look a booking up by reference + email at `/manage-booking`, where the guest sends a change or
  cancellation request. Our team cancels from the admin panel (`/hotel/order/cancel/`).
  With `HOTEL_TEST_MODE=true` (sandbox key only) the booking page also offers "Confirm test payment" and "Cancel
  booking", so reviewers can finish and cancel a test booking themselves.
- **Logs:** one JSON file per test booking in `runs/<run-id>/`. Each holds the ETG request and response for hotelpage,
  prebook, booking form, finish, every finish-status poll, order info and cancel.
- **Workflow diagram:** section 3.
- **IP addresses for whitelisting:** 162.254.39.6 (production: website, booking flow, static data job), 162.0.209.6 (dev.holidaywaka.com and its static data job). We do not need ETG IPs whitelisted on our side.
  The booking-status webhook is verified by HMAC-SHA256 signature instead.

## 3. Workflow diagram

```mermaid
sequenceDiagram
    autonumber
    participant G as Guest (browser)
    participant H as Holidaywaka backend
    participant DB as Our DB (static content)
    participant E as ETG API

    Note over H,E: Offline, never during a guest session
    H->>E: /hotel/static/ (monthly), content/v1/filter_values (monthly)
    H->>E: content/v1/hotel_ids_by_filter with updated_since (nightly)
    H->>E: content/v1/hotel_content_by_ids (queue, every 15 min)
    H->>DB: store hotels, rooms, metapolicy, images

    G->>H: search region + dates + guests + citizenship
    H->>E: /search/serp/region/ (residency, timeout=40)
    H->>DB: hotel content for the returned hids
    H-->>G: results (approximate prices, cached ≤10 min)

    G->>H: open hotel page
    H->>E: /search/hp/ (always live, never cached)
    H-->>G: rates: room name, ETG meal name, cancellation policies, taxes paid at hotel, metapolicy

    G->>H: reserve a rate
    H->>E: /hotel/prebook/ (h- hash, price_increase_percent=10)
    E-->>H: p- hash (+ price change flag)
    H-->>G: price change shown, guest must accept

    G->>H: guest names + pay (card or bank transfer)
    Note over H: payment confirmed → booking starts
    H->>E: /hotel/order/booking/form/ (p- hash, partner_order_id)
    H->>E: /hotel/order/booking/finish/ (deposit, guests per room)
    loop every 3 s until ok / final error / 10-min cut-off
        H->>E: /hotel/order/booking/finish/status/
    end
    E-->>H: webhook POST /api/hotels/bookings/webhook (second channel)
    H-->>G: confirmed only after ok / confirmed

    H->>E: /hotel/order/info/ (2 min after confirmation: hotel confirmation no.)
    G->>H: download voucher
    H->>E: /hotel/order/document/voucher/download/
    G->>H: cancellation request (/manage-booking)
    Note over H: admin cancels
    H->>E: /hotel/order/cancel/ (one retry on timeout)
```

## 4. Integration answers (for the Pre-Certification Checklist)

**Static content and mapping**
- Content comes only from the Content API and hotel static dump, in background jobs. Nothing is requested from the
  Content API during a guest search or booking.
- Schedule: hotel static data and filter values monthly; `hotel_ids_by_filter` nightly at 02:30 with `updated_since`
  (incremental); new or changed hotels are queued and fetched by `hotel_content_by_ids` every 15 minutes.
- Mapping: we use ETG `hid` as our hotel key, so no third-party mapping is needed. Hotels that show up in search
  before their content is synced are hidden from results and queued for the next content run.
- `metapolicy_struct` and `metapolicy_extra_info` are parsed and shown in the hotel page "Policies" section. Fees paid
  on the spot are labelled as not included in the online price.

**Search**
- `residency` (first guest's citizenship) is sent in every search and hotelpage request. The guest picks it on the
  search form, and the same value is used for every room.
- `timeout`: 40 s sent to ETG on SERP and hotelpage (HTTP client timeout 45 s).
- Children: ages sent per room in `guests[].children`; up to 6 adults and 4 children per room, 9 rooms, 30 nights.
- Multiroom: supported, one rate for all rooms.
- Caching: SERP is cached up to 10 minutes and shows approximate prices. The hotelpage is always requested live, and
  prebook is never cached.

**Rate display**
- Price: `show_amount` of the deposit payment type, plus our markup. Taxes with `included_by_supplier: false` are not
  added to the price. They are shown separately as "paid at the hotel" on the rate, in the prebook dialog and at checkout.
- Cancellation: `cancellation_penalties.policies` shown per rate (free until / partial / full penalty, ETG UTC
  times); `free_cancellation_before` drives the "Free cancellation until" label.
- Meals: ETG meal name from `meal_data.value`, translated with the static-data `meals` list. Grouped categories are
  used only for the filter, never as the displayed name. `no_child_meal` is flagged.
- Room name: `rates.room_name` as returned, including `misc_room_type`.
- Check-in and check-out times from static content.

**Prebook**
- Hotelpage → prebook → booking flow (`h-` → `p-`). `price_increase_percent = 10`. When the price changed, the guest
  sees old and new price and must accept before paying. Prebook timeout 60 s.

**Booking**
- Form errors `double_booking_form`, `duplicate_reservation`, `timeout`, `unknown`, 5xx: retried with a new
  `partner_order_id`, max 10 attempts. Every other form error is final (`rate_not_found`, `contract_mismatch`,
  `insufficient_b2b_balance`, `reservation_is_not_allowed`, `sandbox_restriction`, ...): booking failed.
- Finish `ok`, `timeout`, `unknown`, 5xx: move to status checks. Every other finish error is final, including
  `booking_form_expired`, `rate_not_found` and `return_path_required`: booking failed, no retry, no new hash.
- Booking failed = the guest sees "Not confirmed" with the reason, is refunded in full, and gets a "Search again"
  button (same hotel and stay, while the dates are ahead).
- Expired price hold (payment confirmed more than 60 minutes after prebook, typically a bank transfer): before the
  booking form, a new `/search/hp/` is made and the rate is matched on room name, meal, payment type, cancellation
  policy and hotel-paid taxes, at or below the price paid. `match_hash` is not used. A match is prebooked again; no
  match = booking failed, refund and "Search again".
- Finish status: polled every 3 s. `processing`, `timeout`, `unknown`, 5xx keep polling. `ok` = confirmed. `block`,
  `charge`, `3ds`, `soldout`, `provider`, `book_limit`, `not_allowed`, `booking_finish_did_not_succeed` = failed.
  One last check is made just before our 10-minute cut-off; still not final = failed and the guest is refunded.
- Webhook implemented as a second channel (`confirmed` / `failed`), answers `200 OK`.
- Confirmation email to ETG: one fixed corporate address on our domain (`RATEHAWK_BOOKING_EMAIL`).
- Guest names: real names for every adult in every room; children sent with `is_child` and age. No placeholder names.
- Retrieve bookings (order info) is not part of the status flow. It runs 2 minutes after confirmation, only to read
  the hotel confirmation number.

**Post-booking**
- Cancel via `/hotel/order/cancel/`; one retry on `timeout`.
- Vouchers from `/hotel/order/document/voucher/download/`.

## 5. Still to provide (owner: Holidaywaka)

- [ ] Request the **Pre-Certification Checklist** from ETG API support and fill it from section 4.
- [ ] Production server **egress IP(s)** for whitelisting (section 2).
- [ ] Confirm **dev.holidaywaka.com** is deployed with the current code and the sandbox key, and share the URL with ETG.
- [ ] Optional: a screen recording of search → booking → cancellation on dev.holidaywaka.com, in case reviewers cannot reach the site.
