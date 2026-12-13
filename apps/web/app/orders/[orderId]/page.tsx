"use client";

import Sidebar from "@/components/sidebar";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

type Esim = {
  id: string;
  status: string;
  iccid: string | null;
  qrCode: string | null;
  lpaCode: string | null;
  deliveredAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type ProviderPurchase = {
  id: string;
  unitIndex: number;
  status: string;
  attempts: number;
  idempotencyKey: string;
  providerOrderNo: string | null;
  requestedAt: string;
  completedAt: string | null;
  failureCode: string | null;
  failureMessage: string | null;
  esim: Esim | null;
};

type OrderItem = {
  id: string;
  listingVariationId: string;
  quantity: number;
  unitSellingPrice: string;
  providerUnitCost: string;
  exchangeRate: string;
  currency: string;
  providerCurrency: string;
  listingVariation: {
    id: string;
    sku: string | null;
    title: string;
  } | null;
  providerPurchases: ProviderPurchase[];
};

type OrderDetail = {
  id: string;
  channel: string;
  channelName: string;
  channelOrderId: string;
  status: string;
  buyerEmail: string | null;
  currency: string;
  totalAmount: string;
  channelGrossAmount: string | null;
  channelFeeAmount: string | null;
  channelNetAmount: string | null;
  channelSettlementSource: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
};

type OrderProfit = {
  orderId: string;
  channel: string;
  currency: string;
  status: string;
  profit: string | null;
  breakdown: {
    channelGrossAmount: string;
    channelFeeAmount: string;
    channelNetAmount: string;
    channelSettlementSource: string | null;
    buyerRefunds: string;
    providerCost: string;
    providerCredits: string;
  };
};

function formatMoney(value: string | null | undefined) {
  if (
    value === null ||
    value === undefined ||
    Number.isNaN(Number(value))
  ) {
    return "—";
  }

  return `RM ${Number(value).toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatUsd(value: string | null | undefined) {
  if (
    value === null ||
    value === undefined ||
    Number.isNaN(Number(value))
  ) {
    return "—";
  }

  return `USD ${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
}

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleString("en-MY", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusClass(status: string) {
  if (status === "ISSUED" || status === "COMPLETED") {
    return "issued";
  }

  if (status === "FAILED" || status === "REFUNDED") {
    return "failed";
  }

  return "processing";
}

function OrderDetailContent() {
  const params = useParams();
  const orderId = params.orderId as string;

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [profit, setProfit] = useState<OrderProfit | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadOrder() {
      try {
        setLoading(true);
        setError("");

        const [orderResponse, profitResponse] = await Promise.all([
          fetch(`${API_URL}/orders/${orderId}`),
          fetch(`${API_URL}/reports/profit/${orderId}`),
        ]);

        if (!orderResponse.ok) {
          throw new Error("Unable to load order.");
        }

        const orderData: OrderDetail = await orderResponse.json();
        setOrder(orderData);

        if (profitResponse.ok) {
          const profitData: OrderProfit = await profitResponse.json();
          setProfit(profitData);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load order.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadOrder();
  }, [orderId]);

  if (loading) {
    return (
      <div className="app-shell">
        <Sidebar />

        <main className="main-content">
          <header className="topbar">
            <div>
              <div className="breadcrumb">Workspace / Orders / Detail</div>
              <h1>Order detail</h1>
            </div>
          </header>

          <div className="content">
            <section className="panel orders-empty-panel">
              <div className="orders-empty">
                <div className="empty-icon">◌</div>
                <h3>Loading order</h3>
                <p>Fetching order and fulfilment details.</p>
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="app-shell">
        <Sidebar />

        <main className="main-content">
          <header className="topbar">
            <div>
              <div className="breadcrumb">Workspace / Orders / Detail</div>
              <h1>Order detail</h1>
            </div>
          </header>

          <div className="content">
            <section className="panel orders-empty-panel">
              <div className="orders-empty">
                <div className="empty-icon">!</div>
                <h3>Unable to load order</h3>
                <p>{error || "Order not found."}</p>

                <Link href="/orders" className="detail-back-link">
                  ← Back to orders
                </Link>
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  const totalProviderPurchases = order.items.reduce(
    (total, item) => total + item.providerPurchases.length,
    0,
  );

  const issuedEsims = order.items.reduce(
    (total, item) =>
      total +
      item.providerPurchases.filter(
        (purchase) => purchase.esim?.status === "ISSUED",
      ).length,
    0,
  );

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">
              Workspace / Orders / {order.channelOrderId}
            </div>

            <h1>{order.channelOrderId}</h1>
          </div>

          <div className="topbar-date">
            <span>◷</span>
            <span>{formatDate(order.createdAt)}</span>
          </div>
        </header>

        <div className="content">
          <Link href="/orders" className="detail-back-link">
            ← Back to orders
          </Link>

          <section className="detail-hero">
            <div>
              <p className="eyebrow">Order detail</p>

              <div className="detail-title-row">
                <h2>{order.channelOrderId}</h2>

                <span
                  className={`status-badge ${statusClass(order.status)}`}
                >
                  <span className="status-badge-dot" />
                  {order.status}
                </span>
              </div>

              <p className="welcome-copy">
                {order.channelName} · Created {formatDate(order.createdAt)}
              </p>
            </div>

            <span className="channel-badge">
              {order.channelName}
            </span>
          </section>

          <section className="detail-stat-grid">
            <div className="panel detail-stat-card">
              <span className="detail-stat-label">Gross Sales</span>
              <strong>{formatMoney(order.totalAmount)}</strong>
            </div>

            <div className="panel detail-stat-card">
              <span className="detail-stat-label">Net Settlement</span>
              <strong>
                {formatMoney(order.channelNetAmount)}
              </strong>
            </div>

            <div className="panel detail-stat-card">
              <span className="detail-stat-label">Provider Cost</span>
              <strong>
                {formatMoney(profit?.breakdown.providerCost ?? null)}
              </strong>
            </div>

            <div className="panel detail-stat-card profit-card">
              <span className="detail-stat-label">Profit</span>
              <strong>
                {formatMoney(profit?.profit ?? null)}
              </strong>
            </div>
          </section>

          <div className="detail-grid">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <p className="panel-eyebrow">Order information</p>
                  <h3>Financial snapshot</h3>
                </div>
              </div>

              <div className="detail-list">
                <div className="detail-row">
                  <span>Gross sales</span>
                  <strong>
                    {formatMoney(profit?.breakdown.channelGrossAmount ?? null)}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Channel fees</span>
                  <strong>
                    - {formatMoney(profit?.breakdown.channelFeeAmount ?? null)}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Net settlement</span>
                  <strong>
                    {formatMoney(profit?.breakdown.channelNetAmount ?? null)}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Settlement source</span>
                  <strong>
                    {profit?.breakdown.channelSettlementSource ??
                      order.channelSettlementSource ??
                      "—"}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Buyer refunds</span>
                  <strong>
                    - {formatMoney(profit?.breakdown.buyerRefunds ?? null)}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Provider cost</span>
                  <strong>
                    - {formatMoney(profit?.breakdown.providerCost ?? null)}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Provider credits</span>
                  <strong>
                    + {formatMoney(profit?.breakdown.providerCredits ?? null)}
                  </strong>
                </div>

                <div className="detail-row detail-row-total">
                  <span>Realized profit</span>
                  <strong>
                    {formatMoney(profit?.profit ?? null)}
                  </strong>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <div>
                  <p className="panel-eyebrow">Fulfilment</p>
                  <h3>Provider status</h3>
                </div>
              </div>

              <div className="fulfilment-summary">
                <div>
                  <span className="detail-stat-label">
                    eSIM purchases
                  </span>
                  <strong>{totalProviderPurchases}</strong>
                </div>

                <div>
                  <span className="detail-stat-label">
                    Issued eSIMs
                  </span>
                  <strong>{issuedEsims}</strong>
                </div>
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="panel-eyebrow">Order items</p>
                <h3>
                  {order.items.length}{" "}
                  {order.items.length === 1 ? "item" : "items"}
                </h3>
              </div>
            </div>

            <div className="detail-items">
              {order.items.map((item) => (
                <div className="detail-item" key={item.id}>
                  <div className="detail-item-header">
                    <div>
                      <span className="detail-item-name">
                        {item.listingVariation?.title ??
                          "Listing variation"}
                      </span>

                      {item.listingVariation?.sku && (
                        <span className="table-subtext">
                          {item.listingVariation.sku}
                        </span>
                      )}
                    </div>

                    <span className="channel-badge">
                      Qty {item.quantity}
                    </span>
                  </div>

                  <div className="item-financial-grid">
                    <div>
                      <span className="detail-stat-label">
                        Selling price
                      </span>
                      <strong>
                        {formatMoney(item.unitSellingPrice)}
                      </strong>
                    </div>

                    <div>
                      <span className="detail-stat-label">
                        Provider cost
                      </span>
                      <strong>
                        {formatUsd(item.providerUnitCost)}
                      </strong>
                    </div>

                    <div>
                      <span className="detail-stat-label">
                        Historical FX
                      </span>
                      <strong>
                        1 USD = RM {Number(item.exchangeRate).toFixed(4)}
                      </strong>
                    </div>

                    <div>
                      <span className="detail-stat-label">
                        MYR cost / unit
                      </span>
                      <strong>
                        {formatMoney(
                          (
                            Number(item.providerUnitCost) *
                            Number(item.exchangeRate)
                          ).toFixed(2),
                        )}
                      </strong>
                    </div>
                  </div>

                  <div className="purchase-list">
                    {item.providerPurchases.map((purchase) => (
                      <div
                        className="purchase-card"
                        key={purchase.id}
                      >
                        <div className="purchase-header">
                          <div>
                            <span className="detail-stat-label">
                              eSIM #{purchase.unitIndex}
                            </span>

                            <span
                              className={`status-badge ${statusClass(
                                purchase.status,
                              )}`}
                            >
                              <span className="status-badge-dot" />
                              {purchase.status}
                            </span>
                          </div>

                          <span className="table-subtext">
                            Attempt {purchase.attempts}
                          </span>
                        </div>

                        <div className="purchase-meta">
                          <div>
                            <span>Provider order</span>
                            <strong>
                              {purchase.providerOrderNo ?? "Pending"}
                            </strong>
                          </div>

                          <div>
                            <span>Requested</span>
                            <strong>
                              {formatDate(purchase.requestedAt)}
                            </strong>
                          </div>

                          <div>
                            <span>Completed</span>
                            <strong>
                              {formatDate(purchase.completedAt)}
                            </strong>
                          </div>
                        </div>

                        {purchase.failureMessage && (
                          <div className="failure-message">
                            {purchase.failureCode
                              ? `${purchase.failureCode}: `
                              : ""}
                            {purchase.failureMessage}
                          </div>
                        )}

                        {purchase.esim && (
                          <div className="esim-card">
                            <div className="esim-header">
                              <div>
                                <p className="panel-eyebrow">
                                  Issued eSIM
                                </p>
                                <h4>Customer delivery data</h4>
                              </div>

                              <span
                                className={`status-badge ${statusClass(
                                  purchase.esim.status,
                                )}`}
                              >
                                <span className="status-badge-dot" />
                                {purchase.esim.status}
                              </span>
                            </div>

                            <div className="esim-grid">
                              <div>
                                <span>ICCID</span>
                                <strong>
                                  {purchase.esim.iccid ?? "—"}
                                </strong>
                              </div>

                              <div>
                                <span>Delivered</span>
                                <strong>
                                  {formatDate(
                                    purchase.esim.deliveredAt,
                                  )}
                                </strong>
                              </div>
                            </div>

                            <div className="payload-box">
                              <span>LPA / QR payload</span>

                              <code>
                                {purchase.esim.lpaCode ??
                                  purchase.esim.qrCode ??
                                  "Not available"}
                              </code>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function OrderDetailPage() {
  return (
    <Suspense fallback={null}>
      <OrderDetailContent />
    </Suspense>
  );
}