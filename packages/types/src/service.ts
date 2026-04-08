export type ServiceCategory =
  | 'home_services'
  | 'tutoring'
  | 'healthcare'
  | 'legal'
  | 'finance'
  | 'beauty'
  | 'fitness'
  | 'food'
  | 'transport'
  | 'events'
  | 'tech_support'
  | 'other';

export interface ServiceManifest {
  id: string;
  tenant_id: string;
  slug: string;
  name: string;
  description: string;
  category: ServiceCategory;
  schema_version: string;
  schema: Record<string, unknown>;
  ui_components: Record<string, unknown>;
  pricing: ServicePricing | null;
  location: ServiceLocation | null;
  hours: ServiceHours | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServicePricing {
  type: 'fixed' | 'hourly' | 'quote';
  amount_paise?: number;
  currency: string;
  description?: string;
}

export interface ServiceLocation {
  address: string | null;
  city: string;
  state: string;
  pincode: string;
  lat: number | null;
  lng: number | null;
  service_radius_km: number | null;
}

export interface ServiceHours {
  timezone: string;
  days: {
    mon: DayHours | null;
    tue: DayHours | null;
    wed: DayHours | null;
    thu: DayHours | null;
    fri: DayHours | null;
    sat: DayHours | null;
    sun: DayHours | null;
  };
}

export interface DayHours {
  open: string;  // HH:MM
  close: string; // HH:MM
}

export interface ServiceSchemaVersion {
  id: string;
  service_id: string;
  version: string;
  schema: Record<string, unknown>;
  is_breaking: boolean;
  created_at: string;
}
