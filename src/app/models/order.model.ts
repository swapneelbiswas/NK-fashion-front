/** One product in an order. */
export interface OrderItem {
  name: string;
  qty: number;
  price: number;
  sku: string;
}

/** Where an order is delivered. */
export interface DeliveryDetails {
  name: string;
  phone: string;
  /** Street address. */
  address: string;
  suburb: string;
  state: string;
  postcode: string;
  country: string;
}

/** An online order. */
export interface ShopOrder {
  id: string;
  orderNumber: string;
  /** User ID of the customer, or `null` for a guest. */
  loginId: string | null;
  items: OrderItem[];
  total: number;
  /** Currency code or symbol shown in front of amounts. */
  currency: string;
  status: 'Placed' | 'Confirmed' | 'Dispatched' | 'Delivered';
  /** 1: Placed, 2: Confirmed, 3: Dispatched, 4: Delivered. */
  stepIndex: number;
  courier: string | null;
  trackingNumber: string | null;
  date: string;
  delivery?: DeliveryDetails;
}

/** What the shop sends to place an order. */
export type NewShopOrder = Required<Pick<ShopOrder, 'loginId' | 'items' | 'currency' | 'delivery'>>;
