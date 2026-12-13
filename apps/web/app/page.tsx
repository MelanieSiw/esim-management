"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Channel = "All" | "Website" | "Shopee" | "Lazada";

type ReportChannel = {
  channel: string;
  currency: string;
  settledOrders: number;
  unsettledOrders: number;
  grossSales: string;
  channelFees: string;
  netSettlement: string;
  buyerRefunds: string;
  providerCost: string;
  providerCredits: string;
  profit: string;
};

type ProfitReport = {
  currency: string;
  channels: ReportChannel[];
  totals: {
    settledOrders: number;
    unsettledOrders: number;
    grossSales: string;
    channelFees: string;
    netSettlement: string;
    buyerRefunds: string;
    providerCost: string;
    providerCredits: string;
    profit: string;
  };
};

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000";

const CHANNEL_CONFIG = {
  Website: {
    code: "WEBSITE",
    color: "#4E2E1B",
  },
  Shopee: {
    code: "SHOPEE_MY",
    color: "#765C48",
  },
  Lazada: {
    code: "LAZADA_MY",
    color: "#A48E7C",
  },
} as const;

function formatMoney(value: number) {
  return `RM ${value.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCompactMoney(value: number) {
  if (Math.abs(value) >= 1000) {
    return `RM ${(value / 1000).toFixed(1)}k`;
  }

  return formatMoney(value);
}

function parseMoney(value: string | number | null | undefined) {
  const parsed = Number(value ?? 0);

  return Number.isFinite(parsed) ? parsed : 0;
}

function getDisplayChannelName(channel: string): string | null {
  if (channel === "WEBSITE") return "Website";
  if (channel === "SHOPEE_MY") return "Shopee";
  if (channel === "LAZADA_MY") return "Lazada";

  return null;
}

function getChannelReport(
  report: ProfitReport | null,
  channel: Channel,
): ReportChannel | null {
  if (!report || channel === "All") {
    return null;
  }

  const code = CHANNEL_CONFIG[channel].code;

  return (
    report.channels.find((item) => item.channel === code) ?? null
  );
}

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
};

export default function Home() {
  const [channel, setChannel] = useState<Channel>("All");
  const [report, setReport] = useState<ProfitReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pathname = usePathname();

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  useEffect(() => {
    fetch(
      `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000"}/orders`,
    )
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to load orders");
        }

        return response.json();
      })
      .then((data) => {
        setOrders(data.orders ?? []);
      })
      .catch(() => {
        setOrders([]);
      })
      .finally(() => {
        setOrdersLoading(false);
      });
  }, []);

  const recentOrders = orders.slice(0, 4).map((order) => ({
    id: order.channelOrderId,
    channel:
      order.channel === "WEBSITE"
        ? "Website"
        : order.channel === "SHOPEE_MY"
          ? "Shopee"
          : "Lazada",
    settlement: order.channelNetAmount
      ? `RM ${order.channelNetAmount}`
      : "Unsettled",
    profit: "View",
    status:
      order.providerStatus === "ISSUED"
        ? "Issued"
        : order.providerStatus === "PROCESSING"
          ? "Processing"
          : order.providerStatus,
  }));

  useEffect(() => {
    let cancelled = false;

    async function loadReport() {
      try {
        setLoading(true);
        setError(null);

        const response = await fetch(
          `${API_BASE_URL}/reports/profit`,
          {
            cache: "no-store",
          },
        );

        if (!response.ok) {
          throw new Error(
            `Reporting API returned ${response.status}`,
          );
        }

        const data = (await response.json()) as ProfitReport;

        if (!cancelled) {
          setReport(data);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load reporting data.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadReport();

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedData = useMemo(() => {
    if (!report) {
      return {
        orders: 0,
        settlement: 0,
        providerCost: 0,
        profit: 0,
      };
    }

    if (channel === "All") {
      return {
        orders:
          report.totals.settledOrders +
          report.totals.unsettledOrders,
        settlement: parseMoney(report.totals.netSettlement),
        providerCost: parseMoney(report.totals.providerCost),
        profit: parseMoney(report.totals.profit),
      };
    }

    const selected = getChannelReport(report, channel);

    if (!selected) {
      return {
        orders: 0,
        settlement: 0,
        providerCost: 0,
        profit: 0,
      };
    }

    return {
      orders:
        selected.settledOrders + selected.unsettledOrders,
      settlement: parseMoney(selected.netSettlement),
      providerCost: parseMoney(selected.providerCost),
      profit: parseMoney(selected.profit),
    };
  }, [report, channel]);

  const channelRows = useMemo(() => {
    if (!report) {
      return [];
    }

    return (
      Object.entries(CHANNEL_CONFIG)
        .map(([name, config]) => {
          const data = report.channels.find(
            (item) => item.channel === config.code,
          );

          if (!data) {
            return null;
          }

          return {
            name: name as "Website" | "Shopee" | "Lazada",
            color: config.color,
            orders:
              data.settledOrders + data.unsettledOrders,
            settledOrders: data.settledOrders,
            unsettledOrders: data.unsettledOrders,
            settlement: parseMoney(data.netSettlement),
            providerCost: parseMoney(data.providerCost),
            profit: parseMoney(data.profit),
          };
        })
        .filter(Boolean) as Array<{
        name: "Website" | "Shopee" | "Lazada";
        color: string;
        orders: number;
        settledOrders: number;
        unsettledOrders: number;
        settlement: number;
        providerCost: number;
        profit: number;
      }>
    );
  }, [report]);

  const maxChannelProfit = Math.max(
    ...channelRows.map((item) => item.profit),
    1,
  );

  const selectedChannelProfit =
    channel === "All"
      ? selectedData.profit
      : selectedData.profit;

  const bestChannel = useMemo(() => {
    if (channelRows.length === 0) {
      return null;
    }

    return [...channelRows].sort(
      (a, b) => b.profit - a.profit,
    )[0];
  }, [channelRows]);

  const bestChannelProfitShare =
    bestChannel && selectedData.profit > 0
      ? Math.round(
          (bestChannel.profit / selectedData.profit) * 100,
        )
      : 0;

  return (
    <div className="app-shell">
      {/* =====================================================
          SIDEBAR
          ===================================================== */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">e</div>

          <div>
            <div className="brand-name">eSIM Commerce</div>
            <div className="brand-subtitle">Back Office</div>
          </div>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-label">Workspace</div>

          <nav className="navigation">
            <Link
              href="/"
              className={`nav-item ${
                pathname === "/" ? "active" : ""
              }`}
            >
              <span className="nav-icon">⌂</span>
              <span>Overview</span>
            </Link>

            <Link
              href="/catalogue"
              className={`nav-item ${
                pathname.startsWith("/catalogue") ? "active" : ""
              }`}
            >
              <span className="nav-icon">◇</span>
              <span>Catalogue</span>
            </Link>

            <Link
              href="/orders"
              className={`nav-item ${
                pathname.startsWith("/orders") ? "active" : ""
              }`}
            >
              <span className="nav-icon">▣</span>
              <span>Orders</span>
            </Link>

            <Link
              href="/reports"
              className={`nav-item ${
                pathname.startsWith("/reports") ? "active" : ""
              }`}
            >
              <span className="nav-icon">◫</span>
              <span>Reports</span>
            </Link>
          </nav>

          <div className="sidebar-section settings-sidebar-section">
            <div className="sidebar-label">Configuration</div>

            <nav className="navigation">
              <Link href="/settings" className="nav-item">
                <span className="nav-icon">⚙</span>
                <span>Settings</span>
              </Link>
            </nav>
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="system-status">
            <span className="status-dot" />

            <div>
              <div className="status-title">System operational</div>
              <div className="status-subtitle">
                All services healthy
              </div>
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

      {/* =====================================================
          MAIN
          ===================================================== */}
      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">
              Workspace / Overview
            </div>
            <h1>Overview</h1>
          </div>

          <div className="topbar-date">
            <span>◷</span>
            <span>13 December 2026</span>
          </div>
        </header>

        <div className="content">
          {/* =================================================
              INTRO
              ================================================= */}
          <section className="welcome-row">
            <div>
              <p className="eyebrow">Commerce overview</p>

              <h2>Good afternoon.</h2>

              <p className="welcome-copy">
                A quick look at your eSIM commerce performance.
              </p>
            </div>

            <button className="period-button">
              This month
              <span>⌄</span>
            </button>
          </section>

          {error && (
            <div className="api-error">
              <strong>Unable to load reporting data.</strong>
              <span>{error}</span>
            </div>
          )}

          {/* =================================================
              HERO METRICS
              ================================================= */}
          <section className="hero-metrics">
            <div className="profit-hero">
              <div className="profit-hero-top">
                <div>
                  <p className="eyebrow">Net profit</p>

                  <div className="profit-hero-value">
                    {loading
                      ? "Loading..."
                      : formatMoney(selectedData.profit)}
                  </div>
                </div>

                <div className="profit-arrow">↗</div>
              </div>

              <div className="profit-hero-bottom">
                <span className="positive">
                  {selectedData.profit > 0
                    ? "Settled"
                    : "No settled orders"}
                </span>

                <span>
                  {channel === "All"
                    ? "all channels"
                    : channel}
                </span>

                <span className="profit-period">
                  December
                </span>
              </div>

              <div className="profit-caption">
                After buyer refunds and provider credits
              </div>
            </div>

            <div className="secondary-metrics">
              <div className="metric-card">
                <div className="metric-top">
                  <span>Total orders</span>
                  <span className="metric-symbol">□</span>
                </div>

                <div className="metric-value">
                  {loading
                    ? "..."
                    : selectedData.orders.toLocaleString(
                        "en-MY",
                      )}
                </div>

                <div className="metric-bottom">
                  <span>
                    {report?.totals.unsettledOrders ?? 0}
                  </span>
                  <span>unsettled</span>
                </div>
              </div>

              <div className="metric-card">
                <div className="metric-top">
                  <span>Settlement</span>
                  <span className="metric-symbol">◇</span>
                </div>

                <div className="metric-value">
                  {loading
                    ? "..."
                    : formatMoney(
                        selectedData.settlement,
                      )}
                </div>

                <div className="metric-bottom">
                  <span>MYR</span>
                  <span>channel net amount</span>
                </div>
              </div>

              <div className="metric-card">
                <div className="metric-top">
                  <span>Provider cost</span>
                  <span className="metric-symbol">◇</span>
                </div>

                <div className="metric-value">
                  {loading
                    ? "..."
                    : formatMoney(
                        selectedData.providerCost,
                      )}
                </div>

                <div className="metric-bottom">
                  <span>Historical</span>
                  <span>cost basis</span>
                </div>
              </div>
            </div>
          </section>

          {/* =================================================
              PROFIT PERFORMANCE
              ================================================= */}
          <section className="performance-panel">
            <div className="performance-header">
              <div>
                <p className="panel-eyebrow">Performance</p>

                <div className="performance-title-row">
                  <h3>Profit by channel</h3>

                  <span className="live-indicator">
                    <span />
                    Live data
                  </span>
                </div>

                <p className="performance-description">
                  Net profit after settlement, provider costs,
                  refunds and credits.
                </p>
              </div>

              <div className="channel-switcher">
                {(
                  ["All", "Website", "Shopee", "Lazada"] as Channel[]
                ).map((item) => (
                  <button
                    key={item}
                    className={
                      channel === item ? "selected" : ""
                    }
                    onClick={() => setChannel(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="chart-empty-state">
                <div className="empty-state-dot" />
                <strong>Loading reporting data</strong>
                <span>
                  Fetching the latest settlement and profit
                  figures.
                </span>
              </div>
            ) : channelRows.length === 0 ||
              selectedChannelProfit === 0 ? (
              <div className="chart-empty">
                <p className="chart-empty-title">
                  No settled profit yet
                </p>

                <p className="chart-empty-description">
                  Profit performance will appear here once orders have
                  channel settlement data.
                </p>
              </div>
            ) : (
              <div className="profit-bars">
                {channelRows.map((item) => {
                  const isSelected =
                    channel === "All" ||
                    channel === item.name;

                  const height =
                    item.profit === 0
                      ? 4
                      : Math.max(
                          (item.profit /
                            maxChannelProfit) *
                            100,
                          8,
                        );

                  return (
                    <button
                      key={item.name}
                      className={`profit-bar-item ${
                        isSelected ? "visible" : "muted"
                      }`}
                      onClick={() =>
                        setChannel(item.name)
                      }
                    >
                      <div className="profit-bar-value">
                        {formatCompactMoney(item.profit)}
                      </div>

                      <div className="profit-bar-track">
                        <div
                          className="profit-bar-fill"
                          style={{
                            height: `${height}%`,
                            background:
                              item.color,
                          }}
                        />
                      </div>

                      <div className="profit-bar-label">
                        {item.name}
                      </div>

                      <div className="profit-bar-meta">
                        {item.orders} orders
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* =================================================
              INTELLIGENCE GRID
              ================================================= */}
          <section className="intelligence-grid">
            {/* Channel economics */}
            <div className="panel channel-panel">
              <div className="panel-header">
                <div>
                  <p className="panel-eyebrow">
                    Breakdown
                  </p>
                  <h3>Channel economics</h3>
                </div>

                <button className="panel-action">
                  View report →
                </button>
              </div>

              {loading ? (
                <div className="panel-empty">
                  Loading channel economics...
                </div>
              ) : channelRows.length === 0 ? (
                <div className="panel-empty">
                  No channel data available.
                </div>
              ) : (
                <div className="channel-list">
                  {channelRows.map((item) => {
                    const orderShare =
                      selectedData.orders > 0
                        ? Math.round(
                            (item.orders /
                              selectedData.orders) *
                              100,
                          )
                        : 0;

                    const profitShare =
                      selectedData.profit > 0
                        ? Math.round(
                            (item.profit /
                              selectedData.profit) *
                              100,
                          )
                        : 0;

                    return (
                      <button
                        key={item.name}
                        className={`channel-row ${
                          channel === item.name
                            ? "active"
                            : ""
                        }`}
                        onClick={() =>
                          setChannel(item.name)
                        }
                      >
                        <div className="channel-row-top">
                          <div>
                            <strong>{item.name}</strong>

                            <span>
                              {item.orders} orders
                            </span>
                          </div>

                          <strong>
                            {formatMoney(item.profit)}
                          </strong>
                        </div>

                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{
                              width: `${orderShare}%`,
                              background:
                                item.color,
                            }}
                          />
                        </div>

                        <div className="channel-row-bottom">
                          <span>
                            {orderShare}% of orders
                          </span>

                          <span>
                            {profitShare}% of profit
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="channel-total">
                <span>Total monthly profit</span>
                <strong>
                  {formatMoney(selectedData.profit)}
                </strong>
              </div>
            </div>

            {/* Profit intelligence */}
            <div className="insight-panel">
              <div className="insight-label">
                <span>✦</span>
                Profit intelligence
              </div>

              {bestChannel && selectedData.profit > 0 ? (
                <>
                  <h3>
                    {bestChannel.name} is your
                    <br />
                    strongest channel.
                  </h3>

                  <p>
                    {bestChannel.name} contributes{" "}
                    <strong>
                      {bestChannelProfitShare}%
                    </strong>{" "}
                    of total profit based on current
                    channel settlement data.
                  </p>

                  <div className="insight-stat">
                    <div>
                      <span>Profit per settled order</span>

                      <strong>
                        {bestChannel.settledOrders > 0
                          ? formatMoney(
                              bestChannel.profit /
                                bestChannel.settledOrders,
                            )
                          : "RM 0.00"}
                      </strong>
                    </div>

                    <div className="insight-stat-icon">
                      ↗
                    </div>
                  </div>

                  <div className="insight-footnote">
                    Based on channel settlement, historical
                    provider cost, buyer refunds and provider
                    credits.
                  </div>
                </>
              ) : (
                <>
                  <h3>
                    Profit intelligence
                    <br />
                    will appear here.
                  </h3>

                  <p>
                    Once settled orders are recorded, this
                    section will highlight the strongest
                    channel and its unit economics.
                  </p>

                  <div className="insight-stat">
                    <div>
                      <span>Current settled profit</span>

                      <strong>RM 0.00</strong>
                    </div>

                    <div className="insight-stat-icon">
                      ↗
                    </div>
                  </div>

                  <div className="insight-footnote">
                    Unsettled orders are excluded from realized
                    profit.
                  </div>
                </>
              )}
            </div>
          </section>

          {/* =================================================
              RECENT ORDERS
              ================================================= */}
          <section className="panel orders-panel">
            <div className="panel-header">
              <div>
                <p className="panel-eyebrow">
                  Latest activity
                </p>
                <h3>Recent orders</h3>
              </div>

              <button className="panel-action">
                View all orders →
              </button>
            </div>

            <div className="orders-table">
              {recentOrders.length === 0 ? (
                <div className="orders-empty">
                  <div className="orders-empty-icon">□</div>

                  <strong>No orders yet</strong>

                  <span>
                    Orders will appear here once the commerce workflow
                    receives its first order.
                  </span>
                </div>
              ) : (
                recentOrders.map((order) => (
                  <div className="table-row" key={order.id}>
                    <div>
                      <div className="order-id">{order.id}</div>
                      <span className="table-subtext">
                        Recent order
                      </span>
                    </div>

                    <div>
                      <span className="channel-badge">
                        {order.channel}
                      </span>
                    </div>

                    <div>{order.settlement}</div>

                    <div className="profit-value">
                      {order.profit}
                    </div>

                    <div>
                      <span
                        className={`status-badge ${
                          order.status.toLowerCase()
                        }`}
                      >
                        <span className="status-badge-dot" />
                        {order.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}