"use client";

import Sidebar from "@/components/sidebar";
import Link from "next/link";
import { useEffect, useState } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

type Order = {
  id: string;
  channel: string;
  channelName: string;
  channelOrderId: string;
  currency: string;
  totalAmount: string;
  channelNetAmount: string | null;
  channelSettlementSource: string | null;
  settlementStatus: string;
  status: string;
  providerStatus: string;
  itemCount: number;
  createdAt: string;
  profit: string | null;
  profitBreakdown?: {
    channelGrossAmount: string;
    channelFeeAmount: string;
    channelNetAmount: string;
    channelSettlementSource: string | null;
    buyerRefunds: string;
    providerCost: string;
    providerCredits: string;
  };
};

type OrderProfit = {
  profit: string | null;
  status?: string;
};

function formatMoney(value: string | null) {
  if (value === null) return "—";

  return `RM ${Number(value).toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-MY", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function channelLabel(channel: string) {
  if (channel === "SHOPEE_MY") return "Shopee";
  if (channel === "LAZADA_MY") return "Lazada";
  return "Website";
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadOrders() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_URL}/orders`);

        if (!response.ok) {
          throw new Error("Failed to load orders");
        }

        const data = await response.json();

        setOrders(data.orders ?? []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load orders.",
        );
      } finally {
        setLoading(false);
      }
    }

    void loadOrders();
  }, []);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">e</div>

          <div>
            <div className="brand-name">eSIM Commerce</div>
            <div className="brand-subtitle">Back Office</div>
          </div>
        </div>

        <Sidebar />

        <div className="sidebar-bottom">
          <div className="system-status">
            <span className="status-dot" />

            <div>
              <div className="status-title">System operational</div>
              <div className="status-subtitle">All services healthy</div>
            </div>
          </div>

          <div className="user-card">
            <div className="avatar">A</div>

            <div>
              <div className="user-name">Admin</div>
              <div className="user-role">Administrator</div>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">Workspace / Orders</div>
            <h1>Orders</h1>
          </div>

          <div className="topbar-date">
            <span>◷</span>
            <span>13 December 2026</span>
          </div>
        </header>

        <div className="content">
          <section className="welcome-row">
            <div>
              <p className="eyebrow">Commerce operations</p>

              <h2>Orders</h2>

              <p className="welcome-copy">
                Monitor orders and provider fulfilment across your sales
                channels.
              </p>
            </div>
          </section>

          {loading && (
            <section className="panel orders-empty-panel">
              <div className="orders-empty">
                <div className="empty-icon">◌</div>
                <h3>Loading orders</h3>
                <p>Fetching the latest commerce activity.</p>
              </div>
            </section>
          )}

          {!loading && error && (
            <section className="panel orders-empty-panel">
              <div className="orders-empty">
                <div className="empty-icon">!</div>
                <h3>Unable to load orders</h3>
                <p>{error}</p>
              </div>
            </section>
          )}

          {!loading && !error && orders.length === 0 && (
            <section className="panel orders-empty-panel">
              <div className="orders-empty">
                <div className="empty-icon">▣</div>

                <h3>No orders yet</h3>

                <p>
                  Orders will appear here once the commerce channels send
                  their first order.
                </p>

                <span>Website · Shopee · Lazada</span>
              </div>
            </section>
          )}

          {!loading && !error && orders.length > 0 && (
            <section className="panel orders-panel">
              <div className="panel-header">
                <div>
                  <p className="panel-eyebrow">Latest activity</p>
                  <h3>{orders.length} orders</h3>
                </div>

                <span className="orders-live-badge">
                  <span className="status-badge-dot" />
                  Live data
                </span>
              </div>

              <div className="orders-table">
                <div className="table-row table-header">
                  <span>Order</span>
                  <span>Channel</span>
                  <span>Settlement</span>
                  <span>Profit</span>
                  <span>Status</span>
                </div>

                {orders.map((order) => (
                  <Link
                    key={order.id}
                    href={`/orders/${order.id}`}
                    className="table-row table-row-link"
                  >
                    <span>
                      <span className="order-id">
                        {order.channelOrderId}
                      </span>

                      <span className="table-subtext">
                        {formatDate(order.createdAt)}
                      </span>
                    </span>

                    <span>
                      <span className="channel-badge">
                        {channelLabel(order.channel)}
                      </span>
                    </span>

                    <span>
                      {formatMoney(order.channelNetAmount)}
                    </span>

                    <span className="profit-value">
                      {formatMoney(order.profit)}
                    </span>

                    <span>
                      <span
                        className={`status-badge ${
                          order.providerStatus === "ISSUED"
                            ? "issued"
                            : "processing"
                        }`}
                      >
                        <span className="status-badge-dot" />
                        {order.providerStatus}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
