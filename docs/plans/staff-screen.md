# Implementation Plan: Staff Screen

> Decision record: `docs/adr/008-staff-screen-device-pairing.md`.
> Branch: `feat/staff-screen` (from `main`).

## 1. Files

```
backend/src/
├─ config/env.ts                    MODIFY  STAFF_API_KEY, at least 32 characters
├─ middleware/requireStaffKey.ts    NEW     constant-time key check
├─ lib/orderTransitions.ts          NEW     the status map
├─ lib/staffOrders.ts               NEW     today's orders; locked status change
└─ routes/staff.ts                  NEW     /staff/ping, /staff/orders, PATCH status
frontend/src/
├─ app/staff/, app/staff/setup/     NEW     noindex pages
├─ components/staff/                NEW     setup, start-of-shift gate, board, card
├─ hooks/useStaffOrders.ts          NEW     polling, optimistic changes, rollback
├─ hooks/useWakeLock.ts             NEW     keeps the screen on
├─ lib/staffKey.ts                  NEW     reads and stores the key
├─ lib/staffBoard.ts                NEW     columns
├─ lib/orderChime.ts                NEW     new-order sound
└─ lib/api.ts, lib/strings.ts       MODIFY  staff calls, PATCH, 204; Spanish copy
```

CI and `tools/pesado-debug-mcp` get a placeholder `STAFF_API_KEY`.

## 2. Endpoints

All need `Authorization: Bearer <STAFF_API_KEY>`; anything else is 401.

**`GET /api/v1/staff/ping`** answers 204.

**`GET /api/v1/staff/orders`** returns today's unfinished orders (shop time),
soonest pickup first. ASAP orders count from when they came in.

```json
{
  "orders": [
    {
      "id": 37,
      "status": "created",
      "fulfillmentType": "scheduled",
      "requestedClockTime": "14:00",
      "createdClockTime": "10:05",
      "customerName": "Ana",
      "phoneLast4": "4567",
      "paymentMethod": "cash",
      "paymentStatus": "unpaid",
      "totalCents": 9000,
      "items": [
        { "id": 81, "name": "Asado", "categoryName": "Montadas", "quantity": 2, "notes": "sin cebolla" }
      ]
    }
  ]
}
```

**`PATCH /api/v1/staff/orders/:id/status`**

```json
{ "from": "ready", "to": "picked_up", "currencyPaid": "MXN" }
```

Answers `{ "id": 37, "status": "picked_up" }`, or:

| Status | Code | When |
|---|---|---|
| 400 | `validation_error` | bad id or body |
| 400 | `invalid_currency_paid` | currency missing for an unpaid cash pickup, or sent for anything else |
| 404 | `not_found` | no such order |
| 409 | `order_changed` | the order is no longer in `from` |
| 409 | `invalid_transition` | the map doesn't allow the move |

## 3. Status map

| From | To |
|---|---|
| `created`, `confirmed` | `preparing`, `cancelled` |
| `preparing` | `ready`, `created` (undo), `cancelled` |
| `ready` | `picked_up`, `no_show`, `preparing` (undo), `cancelled` |

`no_show` also adds one to `customers.no_show_count` in the same transaction.

## 4. Tests

- **Backend unit:** every pair of statuses; missing, wrong and wrong-length keys.
- **Backend integration:** masked phone, sort order, the shop-day boundary, full
  flow with payment, undo, no-show count and its rollback, two devices at once,
  an outdated screen, CORS preflight.
- **Frontend:** key parsing, setup page results, new-order sound, hidden tab,
  rollback, outdated polls, unpairing, confirmations.

## 5. Setup

1. Generate the key: `openssl rand -hex 32`.
2. Set `STAFF_API_KEY` on Railway **before merging**, and in `backend/.env`.
3. Open `https://<site>/staff/setup#key=<key>` on the shop device.
4. PC: turn off sleep, then run `chrome.exe --kiosk https://<site>/staff`.

## 6. Manual checks on the real devices

- [ ] Pair a tablet and a PC.
- [ ] "Iniciar turno" plays the sound; it is loud enough in the kitchen.
- [ ] A new order rings and appears within about 7 seconds.
- [ ] The screen stays on.
- [ ] Order numbers and items are readable from 1.5 m.
- [ ] Turning Wi-Fi off shows the warning; turning it on recovers.
- [ ] Changing `STAFF_API_KEY` unpairs the device.
