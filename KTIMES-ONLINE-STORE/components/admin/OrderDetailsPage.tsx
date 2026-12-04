"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Check,
  Clock3,
  CreditCard,
  FileText,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  Printer,
  RefreshCw,
  ShieldCheck,
  Truck,
  UserRound,
} from "lucide-react";
import { getMockOrder } from "../../data/mockOrders";
import type { Order, OrderStatus } from "../../types/order";

interface OrderDetailsPageProps {
  orderId: string;
  onRefund?: (order: Order) => Promise<void>;
}

const currencyFormatter = new Intl.NumberFormat("en-GH", {
  style: "currency",
  currency: "GHS",
  minimumFractionDigits: 2,
});

function formatPrice(value: number) {
  return currencyFormatter.format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

function statusLabel(status: OrderStatus) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function StatusBadge({ status }: { status: OrderStatus }) {
  const styles: Record<OrderStatus, string> = {
    processing: "bg-amber-50 text-amber-800 ring-amber-200",
    shipped: "bg-sky-50 text-sky-800 ring-sky-200",
    delivered: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    cancelled: "bg-rose-50 text-rose-800 ring-rose-200",
    refunded: "bg-slate-100 text-slate-700 ring-slate-200",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${styles[status]}`}
      aria-label={`Order status: ${statusLabel(status)}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}

function Card({
  title,
  icon,
  children,
  className = "",
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}
      aria-label={title}
    >
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
        <span className="text-slate-500" aria-hidden="true">
          {icon}
        </span>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function AddressBlock({
  title,
  address,
}: {
  title: string;
  address: Order["shippingAddress"];
}) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h3>
      <address className="not-italic text-sm leading-6 text-slate-700">
        <span className="block font-medium text-slate-900">{address.name}</span>
        <span className="block">{address.line1}</span>
        {address.line2 && <span className="block">{address.line2}</span>}
        <span className="block">{address.city}</span>
        <span className="block">
          {[address.region, address.postalCode, address.country]
            .filter(Boolean)
            .join(", ")}
        </span>
      </address>
    </div>
  );
}

function OrderSkeleton() {
  return (
    <main
      className="min-h-screen bg-slate-50"
      aria-label="Loading order details"
      aria-busy="true"
    >
      <div className="mx-auto max-w-7xl animate-pulse px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 h-4 w-36 rounded bg-slate-200" />
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-3">
            <div className="h-8 w-64 rounded bg-slate-200" />
            <div className="h-4 w-44 rounded bg-slate-200" />
          </div>
          <div className="h-10 w-48 rounded-lg bg-slate-200" />
        </div>
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <div className="h-64 rounded-xl bg-white ring-1 ring-slate-200" />
            <div className="h-52 rounded-xl bg-white ring-1 ring-slate-200" />
          </div>
          <div className="space-y-6 lg:col-span-4">
            <div className="h-56 rounded-xl bg-white ring-1 ring-slate-200" />
            <div className="h-64 rounded-xl bg-white ring-1 ring-slate-200" />
          </div>
        </div>
        <span className="sr-only" role="status">
          Loading order details…
        </span>
      </div>
    </main>
  );
}

function OrderError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4">
      <section
        className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-7 text-center shadow-sm"
        role="alert"
        aria-labelledby="order-error-title"
      >
        <span className="mx-auto mb-4 grid h-11 w-11 place-items-center rounded-full bg-rose-50 text-rose-700">
          <AlertCircle size={21} aria-hidden="true" />
        </span>
        <h1 id="order-error-title" className="text-lg font-semibold text-slate-900">
          We couldn’t load this order
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2"
        >
          <RefreshCw size={15} aria-hidden="true" />
          Try again
        </button>
      </section>
    </main>
  );
}

export default function OrderDetailsPage({
  orderId,
  onRefund,
}: OrderDetailsPageProps) {
  const [order, setOrder] = useState<Order | null>(null);
  const [loadError, setLoadError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefunding, setIsRefunding] = useState(false);
  const [actionMessage, setActionMessage] = useState("");

  const loadOrder = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const result = await getMockOrder(orderId);
      setOrder(result);
    } catch (error) {
      setOrder(null);
      setLoadError(
        error instanceof Error ? error.message : "An unexpected error occurred.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  async function handleRefund() {
    setActionMessage("");
    if (!order) return;
    if (!onRefund) {
      setActionMessage(
        "Refunds are not connected in this demo. Connect your payment provider before enabling refunds.",
      );
      return;
    }

    setIsRefunding(true);
    try {
      await onRefund(order);
      setActionMessage(`Refund request for ${order.id} was submitted.`);
    } catch (error) {
      setActionMessage(
        error instanceof Error ? error.message : "The refund request failed.",
      );
    } finally {
      setIsRefunding(false);
    }
  }

  if (isLoading) return <OrderSkeleton />;
  if (loadError || !order) {
    return (
      <OrderError
        message={loadError || "The requested order is unavailable."}
        onRetry={() => void loadOrder()}
      />
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6">
          <a
            href="/admin.html"
            className="print:hidden inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back to admin
          </a>
        </nav>

        <header className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                Order details
              </p>
              <StatusBadge status={order.status} />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              {order.id}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <CalendarDays size={15} aria-hidden="true" />
              Placed {formatDate(order.createdAt)}
              <span aria-hidden="true">·</span>
              Updated {formatDate(order.updatedAt)}
            </p>
          </div>

          <div className="print:hidden flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2"
              aria-label={`Print invoice for order ${order.id}`}
            >
              <Printer size={16} aria-hidden="true" />
              Print invoice
            </button>
            <button
              type="button"
              onClick={() => void handleRefund()}
              disabled={isRefunding || order.status === "refunded"}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 text-sm font-medium text-white shadow-sm hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2"
              aria-label={`Request refund for order ${order.id}`}
            >
              <RefreshCw
                size={15}
                className={isRefunding ? "animate-spin" : ""}
                aria-hidden="true"
              />
              {isRefunding ? "Requesting…" : "Refund"}
            </button>
          </div>
        </header>

        {actionMessage && (
          <p
            className="mb-5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"
            role="status"
            aria-live="polite"
          >
            {actionMessage}
          </p>
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <Card title="Order items" icon={<PackageCheck size={17} />}>
              <div className="-mx-5 overflow-x-auto px-5">
                <table className="w-full min-w-[560px] text-left">
                  <caption className="sr-only">
                    Products included in order {order.id}
                  </caption>
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-medium uppercase tracking-wide text-slate-500">
                      <th scope="col" className="pb-3 pr-4">Product</th>
                      <th scope="col" className="pb-3 px-3">SKU</th>
                      <th scope="col" className="pb-3 px-3 text-center">Qty</th>
                      <th scope="col" className="pb-3 pl-3 text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-4 pr-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <img
                              src={item.imageUrl}
                              alt=""
                              className="h-14 w-12 shrink-0 rounded-md bg-slate-100 object-cover"
                              loading="lazy"
                            />
                            <span className="max-w-56 text-sm font-medium text-slate-900">
                              {item.productName}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-4 text-xs text-slate-500">{item.sku}</td>
                        <td className="px-3 py-4 text-center text-sm text-slate-700">
                          {item.quantity}
                        </td>
                        <td className="py-4 pl-3 text-right text-sm font-medium text-slate-900">
                          {formatPrice(item.unitPrice * item.quantity)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-right text-xs text-slate-500">
                {order.items.reduce((quantity, item) => quantity + item.quantity, 0)}{" "}
                items
              </p>
            </Card>

            <div className="grid gap-6 md:grid-cols-2">
              <Card title="Customer" icon={<UserRound size={17} />}>
                <p className="text-sm font-semibold text-slate-900">
                  {order.customer.name}
                </p>
                <a
                  href={`mailto:${order.customer.email}`}
                  className="mt-4 flex items-center gap-2 text-sm text-slate-600 hover:text-slate-950"
                >
                  <Mail size={15} className="text-slate-400" aria-hidden="true" />
                  {order.customer.email}
                </a>
                <a
                  href={`tel:${order.customer.phone.replace(/\s/g, "")}`}
                  className="mt-3 flex items-center gap-2 text-sm text-slate-600 hover:text-slate-950"
                >
                  <Phone size={15} className="text-slate-400" aria-hidden="true" />
                  {order.customer.phone}
                </a>
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <AddressBlock title="Billing address" address={order.billingAddress} />
                </div>
              </Card>

              <Card title="Shipping address" icon={<MapPin size={17} />}>
                <AddressBlock
                  title="Deliver to"
                  address={order.shippingAddress}
                />
                <div className="mt-5 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                  <Truck size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
                  Standard delivery
                </div>
              </Card>
            </div>
          </div>

          <aside className="space-y-6 lg:col-span-4" aria-label="Order summary">
            <Card title="Order summary" icon={<FileText size={17} />}>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Subtotal</dt>
                  <dd>{formatPrice(order.subtotal)}</dd>
                </div>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Tax</dt>
                  <dd>{formatPrice(order.tax)}</dd>
                </div>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Shipping</dt>
                  <dd>{formatPrice(order.shipping)}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-slate-200 pt-4 text-base font-semibold text-slate-950">
                  <dt>Total</dt>
                  <dd>{formatPrice(order.total)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-right text-xs text-slate-500">
                All amounts in Ghanaian cedi (GHS)
              </p>
            </Card>

            <Card title="Payment" icon={<CreditCard size={17} />}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {order.payment.method} ···· {order.payment.last4}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Payment captured</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700">
                  <ShieldCheck size={13} aria-hidden="true" />
                  Paid
                </span>
              </div>
              <dl className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Transaction ID</dt>
                  <dd className="max-w-[58%] break-all text-right font-medium text-slate-700">
                    {order.payment.transactionId}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Captured</dt>
                  <dd className="text-right font-medium text-slate-700">
                    {formatDate(order.payment.capturedAt)}
                  </dd>
                </div>
              </dl>
            </Card>

            <Card title="Activity" icon={<Clock3 size={17} />}>
              <ol className="space-y-0">
                {order.activity.map((activity, index) => (
                  <li key={activity.id} className="relative flex gap-3 pb-5 last:pb-0">
                    {index < order.activity.length - 1 && (
                      <span
                        className="absolute left-[9px] top-5 h-full w-px bg-slate-200"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`relative z-10 grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                        activity.completed
                          ? "bg-emerald-100 text-emerald-700"
                          : "border border-slate-200 bg-white text-slate-400"
                      }`}
                      role="img"
                      aria-label={activity.completed ? "Completed" : "Upcoming"}
                    >
                      {activity.completed ? (
                        <Check size={12} aria-hidden="true" />
                      ) : (
                        <Clock3 size={11} aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">
                        {activity.title}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        {activity.description}
                      </p>
                      {activity.timestamp && (
                        <time
                          dateTime={activity.timestamp}
                          className="mt-1.5 block text-[11px] text-slate-400"
                        >
                          {formatDate(activity.timestamp)}
                        </time>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </aside>
        </div>
      </div>
    </main>
  );
}
