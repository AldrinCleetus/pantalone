import { desc, eq, inArray } from "drizzle-orm";
import { formatInr } from "../config/store.js";
import { db } from "../db/index.js";
import { orderItems, orders } from "../db/schema.js";

export interface CustomerOrderSummary {
  id: number;
  publicNumber: string;
  status: string;
  subtotalFormatted: string;
  shippingFormatted: string;
  totalFormatted: string;
  trackingNumber: string | null;
  createdAtFormatted: string;
  items: Array<{
    nameSnapshot: string;
    priceSnapshotFormatted: string;
    qty: number;
  }>;
}

export async function listOrdersForUser(userId: string): Promise<CustomerOrderSummary[]> {
  const userOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt))
    .limit(50);

  if (userOrders.length === 0) {
    return [];
  }

  const orderIds = userOrders.map((o) => o.id);
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds));

  const itemsByOrder = new Map<number, typeof items>();
  for (const item of items) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push(item);
    itemsByOrder.set(item.orderId, list);
  }

  return userOrders.map((order) => ({
    id: order.id,
    publicNumber: order.publicNumber,
    status: order.status,
    subtotalFormatted: formatInr(order.subtotalPaise),
    shippingFormatted: formatInr(order.shippingPaise),
    totalFormatted: formatInr(order.totalPaise),
    trackingNumber: order.trackingNumber,
    createdAtFormatted: order.createdAt.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    items: (itemsByOrder.get(order.id) ?? []).map((item) => ({
      nameSnapshot: item.nameSnapshot,
      priceSnapshotFormatted: formatInr(item.priceSnapshotPaise),
      qty: item.qty,
    })),
  }));
}
