"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Sidebar from "@/components/sidebar";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";

type Channel =
  | "ALL"
  | "WEBSITE"
  | "SHOPEE_MY"
  | "LAZADA_MY";

type Variation = {
  id: string;
  productCode: string;
  sku: string;
  displayName: string;
  basePrice: string;
  sellingPrice: string;
  priceOverride: string | null;
  effectivePrice: string;
  priceSyncStatus: string;
  priceSyncedAt: string | null;
  priceSyncError: string | null;
  channelSku: string | null;
  variationTier1: string | null;
  variationTier2: string | null;
  isActive: boolean;
};

type Listing = {
  id: string;
  channel: string;
  channelName: string;
  title: string;
  destination: string;
  productType: string;
  tier1Name: string | null;
  tier2Name: string | null;
  skuCount: number;
  variationTierCount: number;
  lowestPrice: string | null;
  highestPrice: string | null;
  priceRatio: string | null;
  status: string;
  channelListingId: string | null;
  maxSkuCount: number | null;
  maxVariationTiers: number | null;
  maxPriceRatio: string | null;
  variations: Variation[];
};

function formatMoney(value: string | number | null) {
  if (value === null || value === undefined) {
    return "—";
  }

  return `RM ${Number(value).toFixed(2)}`;
}

function channelLabel(channel: string) {
  switch (channel) {
    case "SHOPEE_MY":
      return "Shopee Malaysia";
    case "LAZADA_MY":
      return "Lazada Malaysia";
    case "WEBSITE":
      return "Website";
    default:
      return channel;
  }
}

function syncClass(status: string) {
  switch (status) {
    case "SYNCED":
      return "catalogue-sync synced";
    case "FAILED":
      return "catalogue-sync failed";
    default:
      return "catalogue-sync pending";
  }
}

export default function CataloguePage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [channel, setChannel] = useState<Channel>("ALL");
  const [search, setSearch] = useState("");
  const [expandedListing, setExpandedListing] =
    useState<string | null>(null);
  const [editingVariation, setEditingVariation] =
    useState<string | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");

  async function fetchCatalogue(
  selectedChannel: Channel,
): Promise<Listing[]> {
  const query =
    selectedChannel === "ALL"
      ? ""
      : `?channel=${encodeURIComponent(selectedChannel)}`;

  const response = await fetch(
    `${API_URL}/catalogue${query}`,
  );

  if (!response.ok) {
    throw new Error("Unable to load catalogue.");
  }

  return response.json();
}

    async function loadCatalogue() {
        try {
            setLoading(true);
            setError("");

            const data = await fetchCatalogue(channel);

            setListings(data);
        } catch (err) {
            setError(
            err instanceof Error
                ? err.message
                : "Unable to load catalogue.",
            );
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
    let cancelled = false;

    async function load() {
        try {
        setError("");

        const data = await fetchCatalogue(channel);

        if (!cancelled) {
            setListings(data);
            setLoading(false);
        }
        } catch (err) {
        if (!cancelled) {
            setError(
            err instanceof Error
                ? err.message
                : "Unable to load catalogue.",
            );
            setLoading(false);
        }
        }
    }

    void load();

    return () => {
        cancelled = true;
    };
    }, [channel]);

  const filteredListings = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return listings;
    }

    return listings.filter((listing) => {
      return (
        listing.title.toLowerCase().includes(term) ||
        listing.destination.toLowerCase().includes(term) ||
        listing.channelName.toLowerCase().includes(term) ||
        listing.productType.toLowerCase().includes(term)
      );
    });
  }, [listings, search]);

  const stats = useMemo(() => {
    return {
      listings: filteredListings.length,
      variations: filteredListings.reduce(
        (total, listing) =>
          total + listing.variations.length,
        0,
      ),
      overrides: filteredListings.reduce(
        (total, listing) =>
          total +
          listing.variations.filter(
            (variation) =>
              variation.priceOverride !== null,
          ).length,
        0,
      ),
      failedSyncs: filteredListings.reduce(
        (total, listing) =>
          total +
          listing.variations.filter(
            (variation) =>
              variation.priceSyncStatus === "FAILED",
          ).length,
        0,
      ),
    };
  }, [filteredListings]);

  async function syncCatalogue() {
    try {
      setSyncing(true);
      setError("");

      const response = await fetch(
        `${API_URL}/catalogue/sync`,
        {
          method: "POST",
        },
      );

      if (!response.ok) {
        throw new Error("Catalogue sync failed.");
      }

      await loadCatalogue();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Catalogue sync failed.",
      );
    } finally {
      setSyncing(false);
    }
  }

  function startEditing(variation: Variation) {
    setEditingVariation(variation.id);
    setEditPrice(variation.effectivePrice);
  }

  function cancelEditing() {
    setEditingVariation(null);
    setEditPrice("");
  }

  async function savePrice(
    listingId: string,
    variationId: string,
  ) {
    const price = Number(editPrice);

    if (!Number.isFinite(price) || price <= 0) {
      setError("Enter a valid price greater than zero.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const response = await fetch(
        `${API_URL}/catalogue/listings/${listingId}/variations/${variationId}/price`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ price }),
        },
      );

      if (!response.ok) {
        const body = await response.json().catch(() => null);

        throw new Error(
          body?.message ??
            "Unable to update variation price.",
        );
      }

      cancelEditing();
      await loadCatalogue();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update variation price.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">
              Workspace / Catalogue
            </div>

            <h1>Catalogue</h1>
          </div>

          <div className="topbar-actions">
            <button
              className="catalogue-sync-button"
              onClick={syncCatalogue}
              disabled={syncing}
            >
              {syncing ? "Syncing..." : "Sync provider catalogue"}
            </button>
          </div>
        </header>

        <div className="content">
          <section className="welcome-row catalogue-intro">
            <div>
              <p className="eyebrow">
                Listings & pricing
              </p>

              <h2>Catalogue control centre.</h2>

              <p className="welcome-copy">
                Review grouped listings, channel constraints,
                and customer-facing prices.
              </p>
            </div>
          </section>

          {error && (
            <div className="catalogue-error">
              <strong>Something needs attention.</strong>
              <span>{error}</span>
            </div>
          )}

          <section className="catalogue-stat-grid">
            <div className="panel catalogue-stat">
              <span>Listings</span>
              <strong>{stats.listings}</strong>
              <small>
                {channel === "ALL"
                  ? "Across all channels"
                  : channelLabel(channel)}
              </small>
            </div>

            <div className="panel catalogue-stat">
              <span>Variations</span>
              <strong>{stats.variations}</strong>
              <small>
                Provider products mapped to listings
              </small>
            </div>

            <div className="panel catalogue-stat">
              <span>Price overrides</span>
              <strong>{stats.overrides}</strong>
              <small>
                Admin-defined channel prices
              </small>
            </div>

            <div className="panel catalogue-stat">
              <span>Sync issues</span>
              <strong>
                {stats.failedSyncs}
              </strong>
              <small>
                Marketplace prices requiring attention
              </small>
            </div>
          </section>

          <section className="panel catalogue-panel">
            <div className="catalogue-toolbar">
              <div className="catalogue-tabs">
                {(
                  [
                    ["ALL", "All channels"],
                    ["WEBSITE", "Website"],
                    ["SHOPEE_MY", "Shopee"],
                    ["LAZADA_MY", "Lazada"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    className={`catalogue-tab ${
                      channel === value
                        ? "active"
                        : ""
                    }`}
                    onClick={() => setChannel(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <input
                className="catalogue-search"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search destination, listing..."
              />
            </div>

            {loading ? (
              <div className="catalogue-empty">
                <div className="empty-icon">◌</div>
                <h3>Loading catalogue</h3>
                <p>
                  Fetching grouped listings and
                  variations.
                </p>
              </div>
            ) : filteredListings.length === 0 ? (
              <div className="catalogue-empty">
                <div className="empty-icon">◇</div>
                <h3>No listings found</h3>
                <p>
                  Try another channel or search term.
                </p>
              </div>
            ) : (
              <div className="catalogue-list">
                {filteredListings.map((listing) => {
                  const expanded =
                    expandedListing === listing.id;

                  return (
                    <div
                      className="catalogue-listing"
                      key={listing.id}
                    >
                      <button
                        className="catalogue-listing-header"
                        onClick={() =>
                          setExpandedListing(
                            expanded
                              ? null
                              : listing.id,
                          )
                        }
                      >
                        <div className="catalogue-listing-main">
                          <div className="catalogue-channel">
                            {channelLabel(
                              listing.channel,
                            )}
                          </div>

                          <div>
                            <h3>{listing.title}</h3>

                            <p>
                              {listing.destination}
                              {" · "}
                              {listing.productType}
                            </p>
                          </div>
                        </div>

                        <div className="catalogue-listing-meta">
                          <div>
                            <span>SKUs</span>
                            <strong>
                              {listing.skuCount}
                              {listing.maxSkuCount
                                ? ` / ${listing.maxSkuCount}`
                                : ""}
                            </strong>
                          </div>

                          <div>
                            <span>Variations</span>
                            <strong>
                              {listing.variationTierCount}
                              {" "}
                              tier
                              {listing.variationTierCount !==
                              1
                                ? "s"
                                : ""}
                            </strong>
                          </div>

                          <div>
                            <span>Price</span>
                            <strong>
                              {formatMoney(
                                listing.lowestPrice,
                              )}
                              {" – "}
                              {formatMoney(
                                listing.highestPrice,
                              )}
                            </strong>
                          </div>

                          <span
                            className={`catalogue-chevron ${expanded ? "expanded" : ""}`}
                            aria-hidden="true"
                            />
                        </div>
                      </button>

                      {expanded && (
                        <div className="catalogue-detail">
                          <div className="catalogue-detail-summary">
                            <div>
                              <span>
                                Variation structure
                              </span>
                              <strong>
                                {listing.tier1Name ??
                                  "Single tier"}
                                {listing.tier2Name
                                  ? ` × ${listing.tier2Name}`
                                  : ""}
                              </strong>
                            </div>

                            <div>
                              <span>
                                Channel limit
                              </span>
                              <strong>
                                {listing.maxSkuCount
                                  ? `${listing.maxSkuCount} SKUs`
                                  : "No SKU limit"}
                              </strong>
                            </div>

                            <div>
                              <span>
                                Price ratio
                              </span>
                              <strong>
                                {listing.maxPriceRatio
                                  ? `Max ${listing.maxPriceRatio}×`
                                  : "No limit"}
                              </strong>
                            </div>
                          </div>

                          <div className="catalogue-table-wrap">
                            <table className="catalogue-table">
                              <thead>
                                <tr>
                                  <th>Variation</th>
                                  <th>Provider cost</th>
                                  <th>Default price</th>
                                  <th>Override</th>
                                  <th>Effective</th>
                                  <th>Sync</th>
                                  <th />
                                </tr>
                              </thead>

                              <tbody>
                                {listing.variations.map(
                                  (variation) => {
                                    const editing =
                                      editingVariation ===
                                      variation.id;

                                    return (
                                      <tr
                                        key={
                                          variation.id
                                        }
                                      >
                                        <td>
                                          <strong>
                                            {
                                              variation.displayName
                                            }
                                          </strong>

                                          <small>
                                            {
                                              variation.productCode
                                            }
                                            {" · "}
                                            {variation.sku}
                                          </small>
                                        </td>

                                        <td>
                                          {formatMoney(
                                            variation.basePrice,
                                          )}
                                        </td>

                                        <td>
                                          {formatMoney(
                                            variation.sellingPrice,
                                          )}
                                        </td>

                                        <td>
                                          {editing ? (
                                            <input
                                              className="catalogue-price-input"
                                              value={
                                                editPrice
                                              }
                                              onChange={(
                                                event,
                                              ) =>
                                                setEditPrice(
                                                  event
                                                    .target
                                                    .value,
                                                )
                                              }
                                              autoFocus
                                            />
                                          ) : (
                                            <span
                                              className={
                                                variation.priceOverride
                                                  ? "override-price"
                                                  : "muted-price"
                                              }
                                            >
                                              {variation.priceOverride
                                                ? formatMoney(
                                                    variation.priceOverride,
                                                  )
                                                : "Default"}
                                            </span>
                                          )}
                                        </td>

                                        <td>
                                          <strong>
                                            {formatMoney(
                                              variation.effectivePrice,
                                            )}
                                          </strong>
                                        </td>

                                        <td>
                                          <span
                                            className={syncClass(
                                              variation.priceSyncStatus,
                                            )}
                                          >
                                            <span />
                                            {
                                              variation.priceSyncStatus
                                            }
                                          </span>

                                          {variation.priceSyncError && (
                                            <small className="sync-error">
                                              {
                                                variation.priceSyncError
                                              }
                                            </small>
                                          )}
                                        </td>

                                        <td className="catalogue-action-cell">
                                          {editing ? (
                                            <>
                                              <button
                                                className="small-action primary"
                                                onClick={() =>
                                                  savePrice(
                                                    listing.id,
                                                    variation.id,
                                                  )
                                                }
                                                disabled={
                                                  saving
                                                }
                                              >
                                                {saving
                                                  ? "Saving"
                                                  : "Save"}
                                              </button>

                                              <button
                                                className="small-action"
                                                onClick={
                                                  cancelEditing
                                                }
                                              >
                                                Cancel
                                              </button>
                                            </>
                                          ) : (
                                            <button
                                              className="small-action"
                                              onClick={() =>
                                                startEditing(
                                                  variation,
                                                )
                                              }
                                            >
                                              Edit price
                                            </button>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  },
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
