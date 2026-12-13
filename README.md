# eSIM Management System

A multi-channel eSIM commerce and back-office system built for **Website, Shopee MY and Lazada MY**.

The implementation focuses on the business rules behind catalogue grouping, channel-specific pricing, provider fulfilment, idempotency, refunds and profitability.

---

## ✦ What I Built

- **570 provider products** imported idempotently
- **56 channel listings / 1,710 variations**
- Listing grouping for Website, Shopee MY and Lazada MY
- Configurable **markup + USD/MYR FX pricing**
- Variation-level price overrides with marketplace validation
- Shopee/Lazada price synchronisation through adapter-based integrations
- One `ProviderPurchase` per eSIM
- Provider idempotency keys persisted before API requests
- Signed provider webhooks with duplicate-event protection
- QR/LPA stored only after successful fulfilment
- Partial/full buyer refunds
- Separate provider credit tracking
- Explainable order-level profit calculation
- Profit reporting by channel
- Next.js back-office UI

---

## ✦ Tech Stack

| Layer                    | Technology                   |
| ------------------------ | ---------------------------- |
| Backend                  | NestJS + TypeScript          |
| Frontend                 | Next.js + React              |
| Database                 | PostgreSQL + Prisma          |
| Testing                  | Jest                         |
| Infrastructure           | Docker                       |
| Marketplace integrations | Adapter + API client pattern |

---

## ✦ Architecture

The system separates **provider inventory** from **channel listings**.

```text
ProviderProduct
      │
      ├── Website Listing
      ├── Shopee Listing
      └── Lazada Listing
              │
              ▼
           Order
              │
         OrderItem
              │
      ProviderPurchase
              │
             ESIM
```

This allows the same provider catalogue to be reused across channels while keeping pricing, grouping and marketplace behaviour independent.

---

## ✦ Key Business Decisions

### Listing Grouping

The 570 provider products are grouped into channel-specific listings while respecting marketplace constraints such as SKU limits and price ratios.

Shopee uses a safety margin below its 7× price ratio limit so that manual price overrides have some headroom.

### Pricing

```text
Provider Cost USD
       ×
   Markup
       ×
    FX Rate
       =
Default Selling Price MYR
```

Admins can override individual variation prices. Website overrides are stored locally, while Shopee/Lazada changes are pushed through marketplace adapters.

### Provider Fulfilment

Each eSIM receives its own provider purchase and idempotency key.

The key is persisted **before** the provider request so that retries after a timeout reuse the same key instead of accidentally creating duplicate purchases.

### Profit

```text
Profit
= Net Settlement
- Buyer Refunds
- Provider Cost
+ Provider Credits
```

Historical provider cost and FX are preserved so that later pricing changes do not rewrite historical profitability.

---

## ✦ Back-office UI

The optional Next.js UI demonstrates the operational workflows:

### Catalogue

![Catalogue](docs/screenshots/catalogue.png)

### Orders

![Orders](docs/screenshots/orders.png)

### Order Financial Detail

![Order Detail](docs/screenshots/order-detail.png)

### Reports

![Reports](docs/screenshots/reports.png)

### Settings

![Settings](docs/screenshots/settings.png)

---

## ✦ Running Locally

### API

```bash
cd apps/api
npm install
npm run start:dev
```

API:

```text
http://localhost:3000
```

### Demo Data

```bash
npm run seed:demo
```

### Web

```bash
cd apps/web
npm install
npm run dev -- -p 3001
```

Back-office:

```text
http://localhost:3001
```

---

## ✦ Testing

```bash
cd apps/api
npm test
```

Current result:

```text
Test Suites: 15 passed, 15 total
Tests:       53 passed, 53 total
```

Tests cover provider webhooks, idempotency, order creation, refunds, provider credits, pricing validation, marketplace adapters and profit calculation.

---

## ✦ Current Scope & Production Gaps

The assessment implementation deliberately keeps external integrations mocked where live credentials are unavailable.

Remaining production work includes:

- Shopee/Lazada inbound order integration
- Automated provider retry workers / message queue
- Live marketplace settlement ingestion
- Refund HTTP endpoints
- Authentication and role-based access
- Production monitoring and reconciliation jobs

The core domain model is designed so these integrations can be added without changing the underlying catalogue, order, fulfilment and financial structures.

---

## ✦ Design Philosophy

I prioritised **business correctness and explainability over unnecessary infrastructure**.

The main questions driving the design were:

> What happens if the same order arrives twice?

> What happens if a provider request times out?

> What happens if a webhook arrives twice?

> What happens if only one eSIM in an order is refunded?

> Can we explain exactly where an order's profit came from?

These cases shaped the database constraints, service boundaries and financial model.
