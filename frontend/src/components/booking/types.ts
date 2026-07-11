// Shared booking shapes — loose but typed mirrors of the backend booking model.

export interface BookingSlot {
  start: string;
  end: string;
}

/** The `{ date, slot }` payload passed from BookingCalendar when a slot is picked. */
export interface BookingSelection {
  date: Date;
  slot: BookingSlot;
}

export type BookingStatus = string;

export interface BookingContact {
  full_name?: string;
  email?: string;
  phone?: string | null;
  timezone?: string | null;
  city?: string | null;
  [key: string]: unknown;
}

export interface Booking {
  id: number | string;
  full_name?: string;
  email?: string;
  phone?: string | null;
  timezone?: string | null;
  city?: string | null;
  requested_at: string;
  duration_minutes?: number;
  title?: string | null;
  notes?: string | null;
  status?: BookingStatus;
  contact?: BookingContact | null;
  [key: string]: unknown;
}
