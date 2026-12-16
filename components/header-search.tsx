"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Package,
  Search,
  ShoppingBag,
  UserRound,
} from "lucide-react";

import { apiCall } from "@/hooks/use-api";
import { API_ROUTES } from "@/lib/api-routes";
import { formatAdminPhone } from "@/lib/admin-phone-display";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

type SearchSuggestion = {
  id: string;
  name: string;
  [key: string]: unknown;
};

type AdminSearchResponse = {
  message: string;
  query: string;
  suggestions: {
    customers: (SearchSuggestion & {
      phone?: string;
      email?: string;
    })[];
    products: (SearchSuggestion & {
      slug?: string;
      status?: string;
      imageUrl?: string;
      productImage?: string | null;
    })[];
    orders: (SearchSuggestion & {
      orderNumber?: string;
      customerName?: string;
      customerPhone?: string;
      orderStatus?: string;
      paymentStatus?: string;
    })[];
  };
};

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 300;
const HIGHLIGHTED_LIMIT = 5;

export function HeaderSearch() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<AdminSearchResponse["suggestions"] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const hasMatches =
    !!results &&
    (results.customers.length > 0 ||
      results.products.length > 0 ||
      results.orders.length > 0);

  const runSearch = async (value: string) => {
    const requestId = ++requestRef.current;
    if (value.trim().length < MIN_QUERY_LENGTH) {
      setResults(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ search: value.trim() });
    const { data, error: searchError } = await apiCall<AdminSearchResponse>(
      `${API_ROUTES.search.base}/admin/search?${params.toString()}`,
    );
    if (requestId !== requestRef.current) return;
    setLoading(false);
    if (searchError || !data?.suggestions) {
      setResults(null);
      setError(searchError || "Search failed");
      return;
    }
    setResults({
      customers: (data.suggestions.customers || []).slice(0, HIGHLIGHTED_LIMIT),
      products: (data.suggestions.products || []).slice(0, HIGHLIGHTED_LIMIT),
      orders: (data.suggestions.orders || []).slice(0, HIGHLIGHTED_LIMIT),
    });
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runSearch(query);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const goTo = (href: string) => {
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    router.push(href);
  };

  const onItem = (kind: "customer" | "product" | "order", id: string) => {
    if (kind === "customer") {
      goTo(`/customers/${encodeURIComponent(id)}`);
    } else if (kind === "product") {
      goTo(`/products/${encodeURIComponent(id)}`);
    } else {
      goTo(`/orders/${encodeURIComponent(id)}`);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        placeholder="Search customers, products, orders..."
        aria-label="Global search"
        aria-expanded={open}
        className="h-10 bg-white pl-9"
      />
      {open && (
        <div className="absolute left-0 right-0 top-full z-[220] mt-2 max-h-96 overflow-y-auto rounded-md border border-border bg-popover p-1.5 text-popover-foreground shadow-md">
          {loading && (
            <div className="flex items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching...
            </div>
          )}
          {!loading && error && (
            <p className="px-3 py-2.5 text-sm text-rose-600">{error}</p>
          )}
          {!loading && !error && !hasMatches && (
            <p className="px-3 py-2.5 text-sm text-muted-foreground">
              {query.trim().length < MIN_QUERY_LENGTH
                ? "Type at least 2 characters to search"
                : `No results for "${query.trim()}"`}
            </p>
          )}
          {!loading && results?.customers.length ? (
            <div className="mb-1">
              <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Customers
              </p>
              {results.customers.map((customer) => (
                <SuggestionRow
                  key={`customer-${customer.id}`}
                  icon={<UserRound className="h-4 w-4" />}
                  title={customer.name}
                  subtitle={[formatAdminPhone(customer.phone), customer.email]
                    .filter(Boolean)
                    .join(" · ")}
                  onSelect={() => onItem("customer", customer.id)}
                />
              ))}
            </div>
          ) : null}
          {!loading && results?.products.length ? (
            <div className="mb-1">
              <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Products
              </p>
              {results.products.map((product) => (
                <SuggestionRow
                  key={`product-${product.id}`}
                  image={product.productImage || product.imageUrl}
                  icon={<Package className="h-4 w-4" />}
                  title={product.name}
                  subtitle={[product.slug, product.status]
                    .filter(Boolean)
                    .join(" · ")}
                  onSelect={() => onItem("product", product.id)}
                />
              ))}
            </div>
          ) : null}
          {!loading && results?.orders.length ? (
            <div className="mb-1">
              <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Orders
              </p>
              {results.orders.map((order) => (
                <SuggestionRow
                  key={`order-${order.id}`}
                  icon={<ShoppingBag className="h-4 w-4" />}
                  title={order.name || order.orderNumber || "Order"}
                  subtitle={[
                    order.orderNumber !== order.name ? order.orderNumber : "",
                    order.customerName,
                    order.paymentStatus,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  onSelect={() => onItem("order", order.id)}
                />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function SuggestionRow({
  icon,
  image,
  title,
  subtitle,
  onSelect,
}: {
  icon: ReactNode;
  image?: string | null;
  title: string;
  subtitle?: string;
  onSelect: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = !!image && !imageFailed;

  return (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onSelect}
      className={cn(
        "flex w-full items-start gap-3 rounded-md px-3 py-2 text-left",
        "hover:bg-muted focus:bg-muted focus:outline-none",
      )}
    >
      {showImage ? (
        <img
          src={image}
          alt={`${title} thumbnail`}
          onError={() => setImageFailed(true)}
          className="mt-0.5 h-6 w-6 shrink-0 rounded object-cover"
        />
      ) : (
        <span className="mt-0.5 shrink-0 text-muted-foreground">{icon}</span>
      )}
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-foreground">
          {title}
        </span>
        {subtitle ? (
          <span className="block truncate text-xs text-muted-foreground">
            {subtitle}
          </span>
        ) : null}
      </span>
    </button>
  );
}
