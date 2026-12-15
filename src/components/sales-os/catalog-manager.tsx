"use client";

import { useState, useTransition } from "react";
import { Package, Plus, Trash2, Search, Pencil } from "lucide-react";
import { createCatalogItem, deleteCatalogItem, updateCatalogItem } from "@/actions/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney, SUPPORTED_CURRENCIES } from "@/lib/intl/format";
import {
  BILLING_INTERVAL_LABELS,
  CATALOG_ITEM_TYPE_LABELS,
  type CatalogItem,
} from "@/types/sales-os";

interface CatalogManagerProps {
  initialItems: CatalogItem[];
  defaultCurrency: string;
}

export function CatalogManager({ initialItems, defaultCurrency }: CatalogManagerProps) {
  const [items, setItems] = useState<CatalogItem[]>(initialItems);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(initialItems.length === 0);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [itemType, setItemType] = useState("service");
  const [category, setCategory] = useState("");
  const [unitPrice, setUnitPrice] = useState("0");
  const [currency, setCurrency] = useState(defaultCurrency || "USD");
  const [billingInterval, setBillingInterval] = useState("one_time");
  const [description, setDescription] = useState("");
  const [targetSegments, setTargetSegments] = useState("");
  const [keyBenefits, setKeyBenefits] = useState("");

  const filtered = items.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      (item.category ?? "").toLowerCase().includes(q) ||
      (item.sku ?? "").toLowerCase().includes(q)
    );
  });

  function resetForm() {
    setEditingId(null); setName(""); setSku(""); setItemType("service");
    setCategory(""); setUnitPrice("0"); setCurrency(defaultCurrency || "USD");
    setBillingInterval("one_time"); setDescription(""); setTargetSegments(""); setKeyBenefits("");
    setError(null);
  }

  function handleEdit(item: CatalogItem) {
    setEditingId(item.id); setName(item.name); setSku(item.sku ?? "");
    setItemType(item.item_type); setCategory(item.category ?? ""); setUnitPrice(String(item.unit_price));
    setCurrency(item.currency); setBillingInterval(item.billing_interval);
    setDescription(item.description ?? ""); setTargetSegments((item.target_segments ?? []).join(", "));
    setKeyBenefits((item.key_benefits ?? []).join("\n")); setError(null); setShowForm(true);
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const payload = {
        name,
        sku,
        item_type: itemType,
        category,
        unit_price: Number(unitPrice || 0),
        currency,
        billing_interval: billingInterval,
        description,
        target_segments: targetSegments
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        key_benefits: keyBenefits
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const res = editingId ? await updateCatalogItem(editingId, payload) : await createCatalogItem(payload);
      if (res.success) {
        setItems((prev) => editingId ? prev.map((item) => item.id === editingId ? res.data : item) : [res.data, ...prev]);
        resetForm();
        setShowForm(false);
      } else {
        setError(res.error);
      }
    });
  }

  function handleArchive(id: string) {
    setError(null);
    startTransition(async () => {
      const res = await deleteCatalogItem(id);
      if (res.success) {
        setItems((prev) => prev.filter((item) => item.id !== id));
        if (editingId === id) { resetForm(); setShowForm(false); }
      } else { setError(res.error); }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-text-secondary" />
          <Input
            placeholder="Filter offerings by name, SKU, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Button type="button" disabled={isPending} onClick={() => { resetForm(); setShowForm((v) => !v); }}>
          <Plus className="h-4 w-4" />
          {showForm ? "Close Form" : "Add Product or Service"}
        </Button>
      </div>

      {!showForm && error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-border bg-surface p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-base font-semibold text-text-primary">
              {editingId ? "Edit Catalogue Offering" : "New Catalogue Offering"}
            </h2>
          </div>

          {error && (
            <div className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label htmlFor="cat-name">Offering Name</Label>
              <Input
                id="cat-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Advisory Retainer, Pro Plan"
                className="mt-1.5"
              />
            </div>

            <div>
              <Label htmlFor="cat-type">Type</Label>
              <select
                id="cat-type"
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              >
                {Object.entries(CATALOG_ITEM_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="cat-cat">Category</Label>
              <Input
                id="cat-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Consulting, Software, Hardware"
                className="mt-1.5"
              />
            </div>

            <div>
              <Label htmlFor="cat-price">Unit Price</Label>
              <Input
                id="cat-price"
                type="number"
                min={0}
                step="0.01"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="mt-1.5 font-mono tabular-nums"
              />
            </div>

            <div>
              <Label htmlFor="cat-cur">Currency</Label>
              <select
                id="cat-cur"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="cat-interval">Billing Cadence</Label>
              <select
                id="cat-interval"
                value={billingInterval}
                onChange={(e) => setBillingInterval(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              >
                {Object.entries(BILLING_INTERVAL_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="cat-sku">SKU / Code (Optional)</Label>
              <Input
                id="cat-sku"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g., PRO-ANN-01"
                className="mt-1.5"
              />
            </div>

            <div className="sm:col-span-2">
              <Label htmlFor="cat-seg">Target Buyer Segments (comma-separated)</Label>
              <Input
                id="cat-seg"
                value={targetSegments}
                onChange={(e) => setTargetSegments(e.target.value)}
                placeholder="e.g., Independent clinics, Solo founders, E-commerce brands"
                className="mt-1.5"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <Label htmlFor="cat-desc">Description</Label>
              <textarea
                id="cat-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scope, deliverables, or product specifications..."
                className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <Label htmlFor="cat-benefits">Key Benefits (one per line)</Label>
              <textarea
                id="cat-benefits"
                rows={2}
                value={keyBenefits}
                onChange={(e) => setKeyBenefits(e.target.value)}
                placeholder="Reduces onboarding time by 40%&#10;Includes quarterly performance review"
                className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving..." : "Save Offering"}
            </Button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-10 text-center">
          <Package className="mx-auto h-8 w-8 text-text-secondary" />
          <h3 className="mt-3 text-base font-semibold text-text-primary">
            No products or services yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-text-secondary">
            Add your offerings with currencies and key benefits so deals, quotes, and Opportunity Matchmaker work against your real portfolio.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-text-primary">{item.name}</h3>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {CATALOG_ITEM_TYPE_LABELS[item.item_type] ?? item.item_type}
                      {item.category ? ` · ${item.category}` : ""}
                      {item.sku ? ` · ${item.sku}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm font-semibold tabular-nums text-text-primary">
                      {formatMoney(item.unit_price, item.currency)}
                    </p>
                    <p className="text-[11px] text-text-secondary">
                      {BILLING_INTERVAL_LABELS[item.billing_interval] ?? item.billing_interval}
                    </p>
                  </div>
                </div>

                {item.description && (
                  <p className="mt-3 text-sm text-text-secondary">{item.description}</p>
                )}

                {item.key_benefits?.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-text-primary">
                    {item.key_benefits.slice(0, 3).map((b) => (
                      <li key={b}>· {b}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-text-secondary">
                <span>
                  {item.target_segments?.length > 0
                    ? `For: ${item.target_segments.join(", ")}`
                    : "All buyer segments"}
                </span>
                <div className="flex gap-3">
                <button type="button" disabled={isPending} onClick={() => handleEdit(item)} className="inline-flex items-center gap-1 hover:text-text-primary">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button" disabled={isPending}
                  onClick={() => handleArchive(item.id)}
                  className="inline-flex items-center gap-1 text-text-secondary hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Archive
                </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
