import type { Order } from "../types/order";

export const mockOrders: Order[] = [
  {
    id: "KT-2026-1203",
    status: "processing",
    currency: "GHS",
    createdAt: "2026-12-03T10:34:00.000Z",
    updatedAt: "2026-12-03T11:15:00.000Z",
    subtotal: 1780,
    tax: 89,
    shipping: 40,
    total: 1909,
    customer: {
      name: "Ama Mensah",
      email: "ama.mensah@example.com",
      phone: "+233 24 555 0184",
    },
    shippingAddress: {
      name: "Ama Mensah",
      line1: "14 Oxford Street",
      line2: "Apartment 3B",
      city: "Osu, Accra",
      region: "Greater Accra",
      country: "Ghana",
    },
    billingAddress: {
      name: "Ama Mensah",
      line1: "14 Oxford Street",
      line2: "Apartment 3B",
      city: "Osu, Accra",
      region: "Greater Accra",
      country: "Ghana",
    },
    items: [
      {
        id: "item-blazer",
        productName: "Tailored Contrast Blazer",
        sku: "KT-BLZ-042-BLK-M",
        quantity: 2,
        unitPrice: 680,
        imageUrl:
          "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=240&q=80",
      },
      {
        id: "item-dress",
        productName: "Sculpted Satin Midi Dress",
        sku: "KT-DRS-018-OLV-S",
        quantity: 1,
        unitPrice: 420,
        imageUrl:
          "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=240&q=80",
      },
    ],
    payment: {
      method: "Visa",
      last4: "4242",
      transactionId: "PSK_20261203_8F39A1",
      capturedAt: "2026-12-03T10:35:00.000Z",
    },
    activity: [
      {
        id: "placed",
        title: "Order placed",
        description: "Order received from Ama Mensah.",
        timestamp: "2026-12-03T10:34:00.000Z",
        completed: true,
      },
      {
        id: "captured",
        title: "Payment captured",
        description: "Visa payment ending in 4242 was captured.",
        timestamp: "2026-12-03T10:35:00.000Z",
        completed: true,
      },
      {
        id: "label",
        title: "Shipping label created",
        description: "Your fulfillment team is preparing this order.",
        timestamp: "2026-12-03T11:15:00.000Z",
        completed: true,
      },
      {
        id: "dispatch",
        title: "Handed to carrier",
        description: "This step will appear when the parcel is dispatched.",
        completed: false,
      },
    ],
  },
];

export async function getMockOrder(orderId: string): Promise<Order> {
  const order = mockOrders.find((entry) => entry.id === orderId);

  if (!order) {
    throw new Error(`Order ${orderId} could not be found.`);
  }

  return order;
}
