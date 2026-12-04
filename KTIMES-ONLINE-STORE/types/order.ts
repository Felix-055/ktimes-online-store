export type OrderStatus =
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export interface OrderAddress {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  region: string;
  postalCode?: string;
  country: string;
}

export interface OrderLineItem {
  id: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  imageUrl: string;
}

export interface OrderActivity {
  id: string;
  title: string;
  description: string;
  timestamp?: string;
  completed: boolean;
}

export interface Order {
  id: string;
  status: OrderStatus;
  currency: "GHS";
  createdAt: string;
  updatedAt: string;
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
  shippingAddress: OrderAddress;
  billingAddress: OrderAddress;
  items: OrderLineItem[];
  payment: {
    method: string;
    last4: string;
    transactionId: string;
    capturedAt: string;
  };
  activity: OrderActivity[];
}
