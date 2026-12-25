export interface Choice {
  id: string;
  name: string;
  enable: boolean;
  price: number;
}

export interface Variation {
  id: string;
  name: string;
  is_required: boolean; // Mandatory (radio button) or optional (checkbox)
  enable: boolean;
  choices: Choice[];
}

export interface SizeOption {
  id: string | number;
  size: string;
  price?: string | number;
}

export interface ColorOption {
  id: string | number;
  color: string;
}

export interface CategoryType {
  id: number;
  name: string;
  icon: string;
  slug: string;
  subcategories?: CategoryType[];
  products?: ProductType[];
}


export interface ProductTag {
  id: number;
  name: string;
}

export interface ProductType {
  id: number;
  slug?: string;
  title: string;
  name: string;
  price: number;
  description: string;
  steps?: string[];
  description_steps?: string[];
  category?: CategoryType;
  sub_category?: CategoryType;
  /** The maker (Toshiba…), picked by the merchant; null or missing = none. */
  brand?: { id: number; name: string } | null;
  tags?: ProductTag[];
  /** Main product image from API (product_image field) */
  product_image?: string;
  image: string;
  main_image?: string;
  discount?: string | number;
  price_after?: number;
  is_variation?: boolean;
  variations?: Variation[];
  gallery?: Array<string>;
  gallery_images?: Array<string>;
  /** Every image URL for the product page gallery: main image first, then the gallery. */
  images?: string[];
  sizes?: SizeOption[];
  colors?: ColorOption[];
  count?: number;
  /** false = made from a recipe and an item ran out: shown, but can't be ordered. */
  in_stock?: boolean;
  /** Shown ratings only (docs/product-reviews.md); count 0 = none. Read it with productRating(). */
  rating?: { average: number; count: number } | null;
  technical_information?: Array<{
    id: number;
    product_id: string;
    key: string;
    value: string | number;
    created_at: string;
    updated_at: string;
    main_image?: string;
    gallery_images?: Array<any>;
  }>;
  technicalInformation?: Array<{
    id: number;
    key: string;
    value: string | number;
  }>;
}

export interface CartItem extends ProductType {
  quantity?: number;
  count?: number;
}

export type SettingsType = Record<string, any>;

export interface OrderType {
  id: number;
  order_type: number;
  order_status_id: number;
  order_status_name: string;
  sub_total: string;
  shipping: string;
  total: string;
  customer: string;
  phone: string;
  delivery_id: number;
  delivery: number;
  table_id: number;
  created_at: string;
  /** The customer's rating, once they rated the (delivered) order. */
  rating?: { rating: number; review: string | null; created_at: string | null } | null;
  /** Delivered and not rated yet. */
  can_rate?: boolean;
}

export type PaymentMethod = {
  paymentId: number;
  name_en: string;
  name_ar: string;
  redirect: string;
  logo: string;
};

