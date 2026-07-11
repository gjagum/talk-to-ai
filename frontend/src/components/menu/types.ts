// Shared menu/order shapes — loose but typed mirrors of the backend models.

export interface MenuItem {
  id: number | string;
  name: string;
  description?: string | null;
  category?: string | null;
  price_cents: number;
  [key: string]: unknown;
}

export interface OrderLine {
  id?: number | string;
  menu_item_id?: number | string;
  name?: string;
  name_snapshot?: string;
  quantity?: number;
  unit_price_cents?: number;
  notes?: string | null;
  [key: string]: unknown;
}

export interface Order {
  id: number | string;
  status?: string;
  order_type?: string;
  created_at?: string;
  customer_name?: string | null;
  items?: OrderLine[];
  total_cents?: number;
  [key: string]: unknown;
}
