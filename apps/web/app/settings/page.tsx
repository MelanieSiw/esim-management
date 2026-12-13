"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Sidebar from "@/components/sidebar";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

type PricingSettings = {
  markup: string;
  usdToMyr: string;
};

function formatMoney(value: number) {
  return `RM ${value.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function SettingsPage() {
  const [markup, setMarkup] = useState("");
  const [usdToMyr, setUsdToMyr] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    async function loadSettings() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `${API_URL}/settings/pricing`,
        );

        if (!response.ok) {
          throw new Error("Unable to load pricing settings.");
        }

        const data: PricingSettings = await response.json();

        setMarkup(data.markup);
        setUsdToMyr(data.usdToMyr);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load pricing settings.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, []);

  async function saveSettings() {
    setError("");
    setSuccess("");

    const markupValue = Number(markup);
    const fxValue = Number(usdToMyr);

    if (!Number.isFinite(markupValue) || markupValue <= 0) {
      setError("Markup must be greater than zero.");
      return;
    }

    if (!Number.isFinite(fxValue) || fxValue <= 0) {
      setError("USD to MYR exchange rate must be greater than zero.");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(
        `${API_URL}/settings/pricing`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            markup: markupValue,
            usdToMyr: fxValue,
          }),
        },
      );

      if (!response.ok) {
        const message = await response.text();

        throw new Error(
          message || "Unable to save pricing settings.",
        );
      }

      const data: PricingSettings = await response.json();

      setMarkup(data.markup);
      setUsdToMyr(data.usdToMyr);

      setSuccess("Pricing settings saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save pricing settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  const exampleCost = 8;
  const examplePrice =
    exampleCost *
    Number(usdToMyr || 0) *
    Number(markup || 0);

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">
              Configuration / Settings
            </div>

            <h1>Settings</h1>
          </div>

          <div className="topbar-date">
            <span>◷</span>
            <span>13 December 2026</span>
          </div>
        </header>

        <div className="content">
          <section className="welcome-row">
            <div>
              <p className="eyebrow">Pricing configuration</p>

              <h2>Settings</h2>

              <p className="welcome-copy">
                Configure the default pricing rules used for
                catalogue listings.
              </p>
            </div>
          </section>

          {loading && (
            <section className="settings-panel">
              <div className="settings-loading">
                <div className="empty-icon">◌</div>
                <h3>Loading settings</h3>
                <p>
                  Fetching the current pricing configuration.
                </p>
              </div>
            </section>
          )}

          {!loading && (
            <>
              {error && (
                <div className="settings-message settings-error">
                  <strong>Unable to update settings</strong>
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div className="settings-message settings-success">
                  <span className="settings-success-dot" />
                  <span>{success}</span>
                </div>
              )}

              <section className="settings-grid">
                <div className="settings-panel">
                  <div className="settings-panel-header">
                    <div>
                      <p className="panel-eyebrow">
                        Default pricing
                      </p>

                      <h3>Pricing rules</h3>

                      <p>
                        These values are used when calculating
                        default selling prices from provider costs.
                      </p>
                    </div>
                  </div>

                  <div className="settings-form">
                    <label className="settings-field">
                      <span className="settings-label">
                        USD → MYR exchange rate
                      </span>

                      <span className="settings-description">
                        Conversion rate used to convert provider
                        costs from USD into MYR.
                      </span>

                      <div className="input-with-suffix">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={usdToMyr}
                          onChange={(event) =>
                            setUsdToMyr(event.target.value)
                          }
                        />

                        <span>MYR / USD</span>
                      </div>
                    </label>

                    <label className="settings-field">
                      <span className="settings-label">
                        Default markup multiplier
                      </span>

                      <span className="settings-description">
                        Multiplier applied after converting the
                        provider cost into MYR.
                      </span>

                      <div className="input-with-suffix">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={markup}
                          onChange={(event) =>
                            setMarkup(event.target.value)
                          }
                        />

                        <span>×</span>
                      </div>
                    </label>

                    <div className="settings-actions">
                      <button
                        type="button"
                        className="settings-save-button"
                        onClick={saveSettings}
                        disabled={saving}
                      >
                        {saving
                          ? "Saving..."
                          : "Save changes"}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="settings-panel pricing-preview">
                  <div>
                    <p className="panel-eyebrow">
                      Pricing preview
                    </p>

                    <h3>Example calculation</h3>

                    <p>
                      See how the current settings affect a
                      provider product.
                    </p>
                  </div>

                  <div className="pricing-example">
                    <div className="pricing-line">
                      <span>Provider cost</span>
                      <strong>
                        USD {exampleCost.toFixed(2)}
                      </strong>
                    </div>

                    <div className="pricing-line">
                      <span>Exchange rate</span>
                      <strong>
                        × {Number(usdToMyr || 0).toFixed(2)}
                      </strong>
                    </div>

                    <div className="pricing-line">
                      <span>Markup</span>
                      <strong>
                        × {Number(markup || 0).toFixed(2)}
                      </strong>
                    </div>

                    <div className="pricing-divider" />

                    <div className="pricing-result">
                      <span>Default selling price</span>

                      <strong>
                        {formatMoney(examplePrice)}
                      </strong>
                    </div>
                  </div>

                  <div className="formula-box">
                    <span>Formula</span>

                    <code>
                      provider cost × FX rate × markup
                    </code>
                  </div>
                </div>
              </section>

              <section className="settings-panel settings-info-panel">
                <div className="settings-info-icon">i</div>

                <div>
                  <h3>Channel-specific pricing</h3>

                  <p>
                    Default pricing can be overridden for individual
                    listing variations on each sales channel.
                    Website, Shopee and Lazada prices can therefore
                    differ independently.
                  </p>

                  <p>
                    Marketplace price changes are synchronized
                    through the corresponding channel adapter.
                  </p>
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}