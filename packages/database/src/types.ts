import type { Generated, ColumnType } from 'kysely';

export type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
export type GeneratedTimestamp = ColumnType<Date, Date | string | undefined, Date | string>;

export interface UsersTable {
  id: Generated<string>;
  email: string | null;
  phone: string | null;
  password_hash: string;
  full_name: string;
  preferred_language: string;
  calendar_preference: string;
  status: string;
  verified_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  deleted_at: Timestamp | null;
}

export interface RolesTable {
  id: Generated<string>;
  code: string;
  name: string;
  description: string | null;
  tier: string | null;
}

export interface UserRolesTable {
  id: Generated<string>;
  user_id: string;
  role_id: string;
  region_id: string | null;
  zone_id: string | null;
  woreda_id: string | null;
  kebele_id: string | null;
  created_at: Timestamp;
}

export interface SessionsTable {
  id: Generated<string>;
  user_id: string;
  token_hash: string;
  expires_at: Timestamp;
  ip_address: string | null;
  user_agent: string | null;
  revoked_at: Timestamp | null;
  created_at: Timestamp;
}

export interface ConsentRecordsTable {
  id: Generated<string>;
  user_id: string;
  consent_type: string;
  granted: boolean;
  granted_at: Timestamp;
  withdrawn_at: Timestamp | null;
  metadata: Record<string, unknown>;
}

export interface RegionsTable {
  id: Generated<string>;
  code: string;
  name: string;
  name_am: string | null;
  name_om: string | null;
  capital: string | null;
}

export interface ZonesTable {
  id: Generated<string>;
  region_id: string;
  code: string;
  name: string;
}

export interface WoredasTable {
  id: Generated<string>;
  zone_id: string;
  code: string;
  name: string;
}

export interface KebelesTable {
  id: Generated<string>;
  woreda_id: string;
  name: string;
}

export interface FarmsTable {
  id: Generated<string>;
  owner_id: string;
  name: string;
  farm_type: string;
  region_id: string | null;
  zone_id: string | null;
  woreda_id: string | null;
  kebele_id: string | null;
  locality_name: string | null;
  latitude: number | null;
  longitude: number | null;
  size_hectares: number | null;
  description: string | null;
  version: Generated<number>;
  created_at: Timestamp;
  updated_at: Timestamp;
  deleted_at: Timestamp | null;
}

export interface SpeciesTable {
  id: Generated<string>;
  code: string;
  name: string;
}

export interface BreedsTable {
  id: Generated<string>;
  species_id: string;
  code: string;
  name: string;
  origin: string | null;
  purpose: string | null;
  is_indigenous: boolean;
}

export interface AnimalsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  species_code: string;
  breed_code: string | null;
  tag_number: string;
  qr_code: string;
  name: string | null;
  sex: string;
  date_of_birth: Timestamp | null;
  estimated_age_months: number | null;
  weight_kg: number | null;
  color: string | null;
  status: string;
  acquisition_type: string;
  metadata: Record<string, unknown>;
  version: Generated<number>;
  created_at: Timestamp;
  updated_at: Timestamp;
  deleted_at: Timestamp | null;
}

export interface AnimalBatchesTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  species_code: string;
  breed_code: string | null;
  batch_code: string;
  name: string;
  initial_count: number;
  current_count: number;
  purpose: string | null;
  metadata: Record<string, unknown>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface ProductionRecordsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  animal_id: string | null;
  batch_id: string | null;
  species_code: string;
  product_type: string;
  quantity: number;
  unit: string;
  recorded_at: Timestamp;
  notes: string | null;
  created_at: Timestamp;
}

export interface VeterinaryProfilesTable {
  id: Generated<string>;
  user_id: string;
  license_number: string;
  specialization: string | null;
  verification_status: string;
  verified_by: string | null;
  verified_at: Timestamp | null;
  created_at: Timestamp;
}

export interface DiseaseReportsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  animal_id: string | null;
  batch_id: string | null;
  reported_by: string;
  symptoms: string[];
  severity: string;
  status_level: string;
  notes: string | null;
  diagnosis: string | null;
  treatment_plan: string | null;
  medications: Array<{ name: string; dosage: string; durationDays: number }>;
  diagnosed_by: string | null;
  diagnosed_at: Timestamp | null;
  follow_up_date: Timestamp | null;
  latitude: number | null;
  longitude: number | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface VaccinationsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  animal_id: string | null;
  batch_id: string | null;
  vaccine_name: string;
  administered_by: string | null;
  administered_at: Timestamp;
  next_due_at: Timestamp | null;
  batch_number: string | null;
  notes: string | null;
}

export interface TransactionsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  type: 'income' | 'expense';
  category: string;
  amount_minor: number;
  currency: string;
  tax_rate_percent: number;
  tax_minor: number;
  total_minor: number;
  description: string;
  counterparty: string | null;
  idempotency_key: string | null;
  occurred_at: Timestamp;
  created_at: Timestamp;
}

export interface InvoicesTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  invoice_number: string;
  customer_name: string;
  subtotal_minor: number;
  tax_minor: number;
  total_minor: number;
  currency: string;
  status: string;
  issued_at: Timestamp;
  due_at: Timestamp | null;
}

export interface CreditPassportsTable {
  id: Generated<string>;
  passport_code: string;
  farmer_id: string;
  farm_id: string;
  payload: Record<string, unknown>;
  canonical_hash: string;
  signature: string;
  key_id: string;
  signature_version: string;
  status: string;
  include_vet_history: boolean;
  issued_at: Timestamp;
  expires_at: Timestamp;
  revoked_at: Timestamp | null;
}

export interface SigningKeyMetadataTable {
  id: Generated<string>;
  key_id: string;
  algorithm: string;
  public_key_jwk: Record<string, unknown>;
  status: string;
  created_at: Timestamp;
  rotated_at: Timestamp | null;
}

export interface VerificationEventsTable {
  id: Generated<string>;
  passport_id: string;
  verifier_ip: string | null;
  valid: boolean;
  reason: string | null;
  verified_at: Timestamp;
}

export interface ListingsTable {
  id: Generated<string>;
  farm_id: string;
  seller_id: string;
  category: string;
  species_code: string | null;
  animal_id: string | null;
  title: string;
  description: string;
  asking_price_minor: number;
  quantity: number;
  location_name: string;
  status: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface OrdersTable {
  id: Generated<string>;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  quantity: number;
  offered_price_minor: number;
  status: string;
  notes: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface DevicesTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  device_code: string;
  name: string;
  api_key_hash: string;
  status: string;
  last_seen_at: Timestamp | null;
  created_at: Timestamp;
}

export interface SensorReadingsTable {
  id: Generated<string>;
  device_id: string;
  farm_id: string;
  sensor_type: string;
  value: number;
  unit: string;
  recorded_at: Timestamp;
}

export interface FieldVisitsTable {
  id: Generated<string>;
  extension_worker_id: string;
  farm_id: string;
  purpose: string;
  observations: string;
  recommendations: string | null;
  latitude: number | null;
  longitude: number | null;
  gps_accuracy_meters: number | null;
  visited_at: Timestamp;
  created_at: Timestamp;
}

export interface SyncOperationsTable {
  id: Generated<string>;
  idempotency_key: string;
  device_id: string;
  user_id: string;
  entity_type: string;
  entity_id: string;
  operation_type: string;
  payload: Record<string, unknown>;
  status: string;
  created_at: Timestamp;
  synced_at: Timestamp;
}

export interface AuditLogsTable {
  id: Generated<string>;
  user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: Record<string, unknown>;
  created_at: Timestamp;
}

export interface Database {
  users: UsersTable;
  roles: RolesTable;
  user_roles: UserRolesTable;
  sessions: SessionsTable;
  consent_records: ConsentRecordsTable;
  regions: RegionsTable;
  zones: ZonesTable;
  woredas: WoredasTable;
  kebeles: KebelesTable;
  farms: FarmsTable;
  species: SpeciesTable;
  breeds: BreedsTable;
  animals: AnimalsTable;
  animal_batches: AnimalBatchesTable;
  production_records: ProductionRecordsTable;
  veterinary_profiles: VeterinaryProfilesTable;
  disease_reports: DiseaseReportsTable;
  vaccinations: VaccinationsTable;
  transactions: TransactionsTable;
  invoices: InvoicesTable;
  credit_passports: CreditPassportsTable;
  signing_key_metadata: SigningKeyMetadataTable;
  verification_events: VerificationEventsTable;
  listings: ListingsTable;
  orders: OrdersTable;
  devices: DevicesTable;
  sensor_readings: SensorReadingsTable;
  field_visits: FieldVisitsTable;
  sync_operations: SyncOperationsTable;
  audit_logs: AuditLogsTable;
}
