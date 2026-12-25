// Type definitions for Order components
export interface Address {
  city_id: number;
  city_name: string;
  area_id: number;
  area_name: string;
  street: string;
  building: string;
  floor: string;
  flat: string;
  special_sign: string;
  shipping: string;
  phone: string;
}

export interface Branch {
  id: number | null;
  name: string | null;
}

type VariationChoice = {
  id: number;
  name: string;
  price: number;
};

type OrderProductVariation = {
  variation_id: string;
  variation_name: string;
  choices: VariationChoice[];
  total_price: number;
};


export interface OrderProduct {
  id: number;
  order_id: string;
  qty: string;
  product_price: string;
  discount: string;
  product_wholesale_price: string;
  notes: string | null;
  table_id: string | null;
  created_at: string;
  updated_at: string;
  size: string | null;
  color: string | null;
  name?: string;
  main_image?: string;
  /** The order details API sends the product photo as `image` and its name as `name`. */
  image?: string;
  product_name?: string;
  variations?: OrderProductVariation[];
  product_note?: string;
  total_price: number;
  additional_price: number;
}

export interface OrderDetailType {
  id: number;
  table_id: number | null;
  order_type: string;
  sub_total: string;
  shipping: string;
  delivery_id: string;
  total: string;
  order_status_id: string;
  order_status_name: string;
  /** The customer may cancel it now (full e-commerce plans, before the store starts preparing it). */
  can_cancel?: boolean;
  is_paid?: boolean;
  /** Part of the order paid online first (src/lib/online-minimum.ts). */
  online_paid?: number;
  amount_to_collect?: number;
  /** The order's own page, sent only while its online payment is waited for. */
  pay_url?: string | null;
  updated_at?: string | null;
  address_id: string;
  customer_id: string;
  created_at: string;
  notes: string | null;
  customer: {
    name: string;
    phone: string;
    email: string
  };
  delivery: any;
  address: Address;
  branches: Branch[];
  order_products: OrderProduct[];
  vat: number;
  order_type_name: string
}

export interface OrderStatusState {
  waitingApproval: boolean;
  waitingPayment: boolean;
  waitingShipping: boolean;
  delivered: boolean;
  cancelled: boolean;
}

export interface OrderDetailProps {
  order: OrderDetailType;
}

export interface OrderStatusTrackerProps {
  orderStatus: string;
  orderId: string | number;
  createdAt?: string;
  updatedAt?: string | null;
  canCancel?: boolean;
  /** The page already shows its own pay button (the minimum paid online). */
  hidePay?: boolean;
  onCancelled?: () => void;
}

export interface OrderSummaryProps {
  order: OrderDetailType;
}

export interface OrderItemsProps {
  order: OrderDetailType;
}
