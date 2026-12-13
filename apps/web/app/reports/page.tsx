"use client";

import Sidebar from "@/components/sidebar";
import Link from "next/link";
import { useEffect, useState } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

type ChannelReport = {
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
  profit: string | null;
};

type ProfitReport = {
  currency: string;
  channels: ChannelReport[];
  totals: {
    settledOrders: number;
    unsettledOrders: number;
    grossSales: string;
    channelFees: string;
    netSettlement: string;
    buyerRefunds: string;
    providerCost: string;
    providerCredits: string;
    profit: string | null;
  };
};

function formatMoney(value: string | null) {
  if (value === null) return "—";

  return `RM ${Number(value).toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function channelLabel(channel: string) {
  if (channel === "SHOPEE_MY") return "Shopee";
  if (channel === "LAZADA_MY") return "Lazada";
  return "Website";
}

export default function ReportsPage() {
  const [report, setReport] = useState<ProfitReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadReport() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_URL}/reports/profit`);

        if (!response.ok) {
          throw new Error("Failed to load profit report");
        }

        const data: ProfitReport = await response.json();
        setReport(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load profit report.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadReport();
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
            <div className="breadcrumb">Workspace / Reports</div>
            <h1>Reports</h1>
          </div>

          <div className="topbar-date">
            <span>◷</span>
            <span>13 December 2026</span>
          </div>
        </header>

        <div className="content">
          <section className="welcome-row">
            <div>
              <p className="eyebrow">Financial reporting</p>

              <h2>Profit report</h2>

              <p className="welcome-copy">
                Understand realized profit after settlement, provider costs,
                buyer refunds and provider credits.
              </p>
            </div>
          </section>

          {loading && (
            <section className="panel">
              <div className="report-empty">
                <p className="eyebrow">Realized profit</p>
                <h3>Loading report</h3>
                <p>Calculating the latest settled order performance.</p>
              </div>
            </section>
          )}

          {!loading && error && (
            <section className="panel">
              <div className="report-empty">
                <p className="eyebrow">Realized profit</p>
                <h3>Unable to load report</h3>
                <p>{error}</p>
              </div>
            </section>
          )}

          {!loading && !error && report && (
            <>
              <section className="panel report-summary">
                <div className="report-summary-header">
                  <div>
                    <p className="eyebrow">Realized profit</p>

                    <div className="report-profit-value">
                      {formatMoney(report.totals.profit)}
                    </div>

                    <p className="report-summary-copy">
                      Across {report.totals.settledOrders} settled orders.
                    </p>
                  </div>

                  <div className="report-summary-stat">
                    <span>Net settlement</span>
                    <strong>
                      {formatMoney(report.totals.netSettlement)}
                    </strong>
                  </div>

                  <div className="report-summary-stat">
                    <span>Provider cost</span>
                    <strong>
                      {formatMoney(report.totals.providerCost)}
                    </strong>
                  </div>
                </div>
              </section>

              <section className="report-channel-grid">
                {report.channels.map((channel) => (
                  <article
                    className="panel report-channel-card"
                    key={channel.channel}
                  >
                    <div className="report-channel-top">
                      <div>
                        <p className="panel-eyebrow">
                          {channelLabel(channel.channel)}
                        </p>

                        <h3>
                          {formatMoney(channel.profit)}
                        </h3>
                      </div>

                      <span className="channel-badge">
                        {channel.settledOrders} settled
                      </span>
                    </div>

                    <div className="report-breakdown">
                      <div>
                        <span>Gross sales</span>
                        <strong>
                          {formatMoney(channel.grossSales)}
                        </strong>
                      </div>

                      <div>
                        <span>Settlement</span>
                        <strong>
                          {formatMoney(channel.netSettlement)}
                        </strong>
                      </div>

                      <div>
                        <span>Provider cost</span>
                        <strong>
                          {formatMoney(channel.providerCost)}
                        </strong>
                      </div>

                      <div>
                        <span>Buyer refunds</span>
                        <strong>
                          {formatMoney(channel.buyerRefunds)}
                        </strong>
                      </div>

                      <div>
                        <span>Provider credits</span>
                        <strong>
                          {formatMoney(channel.providerCredits)}
                        </strong>
                      </div>
                    </div>
                  </article>
                ))}
              </section>
            </>
          )}

          <section className="profit-method">
            <p className="eyebrow">Calculation method</p>

            <h3>How realized profit is calculated</h3>

            <div className="profit-flow">
              <span>Channel settlement</span>
              <span>− Buyer refunds</span>
              <span>− Historical provider cost</span>
              <span>+ Provider credits</span>
              <strong>= Realized profit</strong>
            </div>

            <p className="report-method-note">
              Profit only becomes realized when channel settlement is
              available. Provider cost uses the historical FX rate captured
              on the order item.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
