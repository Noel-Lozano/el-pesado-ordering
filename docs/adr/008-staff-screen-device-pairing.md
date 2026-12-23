# ADR-008: Staff screen with a device pairing key and polling

**Status:** Proposed

**Date:** 2026-12-23

**Deciders:** Noel Lozano

## Context

Customers can place orders, but nothing moves an order past `created`: there
is no staff screen, so statuses can only be changed by hand in the database.
The customer's status page (ADR-002 decision 9) already shows each status.

Facts that bear on this:

- One shop, one or two shared devices (a tablet or a PC), several employees
  per shift. No staff accounts exist.
- The frontend (Vercel) and API (Railway) are on different sites (ADR-005).
- About 500 orders a day, so the board makes a small, constant load.
- `orders.status` already allows `created`, `confirmed`, `preparing`,
  `ready`, `picked_up`, `no_show` and `cancelled`. `payment_status`,
  `currency_paid` and `customers.no_show_count` also exist.
- `architecture.md` §2 plans a WebSocket with polling as a fallback, and §4
  has staff mark cash as paid at handoff.

## Decision

1. **Pairing.** Staff routes require one shared secret, `STAFF_API_KEY`. The
   owner opens `/staff/setup#key=<secret>` once on each shop device, which
   checks the key and keeps it in `localStorage`. Changing the secret unpairs
   every device.
2. **Updates.** The board polls every 7 seconds. There is no WebSocket yet.
3. **Status changes** follow one server-side map
   (`backend/src/lib/orderTransitions.ts`) and lock the order's row. Each
   request sends the status the device was showing (`from`) as well as the
   new one (`to`). If the order has moved since, the answer is 409.
4. **Undo.** `preparing` and `ready` can go back one step. `picked_up`,
   `no_show` and `cancelled` are final.
5. **Cash.** Handing over an unpaid cash order records MXN or USD and marks
   it paid in the same change.

## Options considered

### Who can use the board

- **Device key (chosen).** Pros: no login during a rush, and little to build.
  Cons: no record of which employee did what. A copied key works until it is
  changed.
- **Shared PIN.** Pros: familiar. Cons: short enough to guess, so it needs
  rate limits and lockouts, and it still doesn't identify anyone.
- **Staff accounts (own JWT or Supabase Auth).** Pros: an audit trail, and
  access can be removed per person. Cons: accounts, password resets and
  logins on a shared tablet, for a handful of people.

### Where the setup link carries the key

- **URL fragment, `#key=` (chosen).** Browsers don't send it to servers, so it
  stays out of request logs. The page also removes it from the address bar.
- **Query string, `?key=`.** Would be written to hosting logs.

### How orders reach the board

- **Polling (chosen).** Pros: recovers from dropped Wi-Fi by itself, no
  connection state, and the same pattern as the customer page. Cons: an order
  can take up to 7 seconds to appear.
- **WebSocket.** Pros: instant. Cons: reconnection, heartbeats and
  authentication, and it still needs polling as a backup.

### How a status change is checked

- **`from` + `to` (chosen).** With undo, `ready -> preparing` is legal. A
  tablet still showing `created` that sends only `preparing` would silently
  pull a finished order back.
- **`to` only.** Simpler, but has that bug.

## Rationale

The shop has one kitchen and a solo developer, so each choice is the simplest
one that is still correct (`architecture.md` §1). Seven seconds is small next
to the minutes a burrito takes. The parts that touch money, no-shows and two
devices acting at once are enforced by the server and the database, not by the
screen.

## Consequences

- **Easier:** staff can run an order from start to finish, and customers with
  the page open see it. Adding accounts later means replacing only
  `requireStaffKey`; the screens stay the same.
- **Harder / debt:**
  - No per-employee history. Logs show what changed and when, not who.
  - `localStorage` is per browser profile. On a shared PC, use a separate
    profile for the shop.
  - The API won't start without `STAFF_API_KEY`, so set it on Railway
    **before** deploying this.
- **Differences from a customer page:** the board keeps polling while its tab
  is hidden, so it can still ring for a new order. Browsers may slow a hidden
  tab to about one check a minute, so keep the board in front.
- **Gaps:**
  - The board shows only today's orders. Ones left unfinished at closing stay
    unfinished in the database until the automatic no-show job
    (`architecture.md` §4 step 8) is built.
  - `no_show_count` is recorded, but nothing blocks a customer over it yet.
  - `capacity_slots` is still not enforced.
  - Customers are told an order is ready only while their page is open.
  - `orders.created_at` has no index. At this volume the scan is cheap; add
    one if the query shows up as slow.
- **Revisit if:** the shop needs to know who changed an order, a key leaks, or
  7 seconds proves too slow.

## Related

- `architecture.md` §2 (Store screen): updated to polling first.
- ADR-002 decision 9 and ADR-003: how customers learn an order is ready.
- `docs/plans/staff-screen.md`: endpoints, tests and setup.
