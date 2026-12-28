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

export interface AnimalEventsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  animal_id: string | null;
  batch_id: string | null;
  species_code: string;
  event_type: string;
  event_date: Timestamp;
  details: Record<string, unknown>;
  notes: string | null;
  created_at: Timestamp;
}

export interface BreedingRecordsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  species_code: string;
  mother_animal_id: string | null;
  father_animal_id: string | null;
  batch_id: string | null;
  method: string;
  breeding_date: Timestamp;
  expected_birth_date: Timestamp | null;
  status: string;
  notes: string | null;
  created_at: Timestamp;
}

export interface OffspringRecordsTable {
  id: Generated<string>;
  breeding_record_id: string;
  farm_id: string;
  owner_id: string;
  offspring_animal_id: string | null;
  birth_date: Timestamp;
  count: number;
  survival_status: string;
  birth_weight_kg: number | null;
  notes: string | null;
  created_at: Timestamp;
}

export interface MortalityRecordsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  animal_id: string | null;
  batch_id: string | null;
  species_code: string;
  count: number;
  cause: string;
  occurred_at: Timestamp;
  notes: string | null;
  created_at: Timestamp;
}

export interface LivestockTransfersTable {
  id: Generated<string>;
  farm_id: string;
  to_farm_id: string | null;
  owner_id: string;
  animal_id: string | null;
  batch_id: string | null;
  species_code: string;
  transfer_type: string;
  count: number;
  counterparty_name: string | null;
  price_minor: number | null;
  occurred_at: Timestamp;
  notes: string | null;
  created_at: Timestamp;
}

export interface LivestockOwnershipRecordsTable {
  id: Generated<string>;
  animal_id: string;
  farm_id: string;
  owner_id: string;
  previous_owner_id: string | null;
  acquisition_type: string;
  effective_from: Timestamp;
  effective_to: Timestamp | null;
  notes: string | null;
  created_at: Timestamp;
}

export interface FarmWorkersTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  full_name: string;
  phone: string | null;
  role_title: string;
  responsibilities: string | null;
  status: string;
  hired_at: Timestamp;
  created_at: Timestamp;
}

export interface FarmAssetsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  asset_type: string;
  name: string;
  quantity: number;
  condition: string;
  estimated_value_minor: number | null;
  notes: string | null;
  created_at: Timestamp;
}

export interface FarmDocumentsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  document_type: string;
  title: string;
  reference_number: string | null;
  storage_key: string | null;
  notes: string | null;
  created_at: Timestamp;
}

export interface FarmActivitiesTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  activity_type: string;
  title: string;
  performed_by: string | null;
  activity_date: Timestamp;
  notes: string | null;
  created_at: Timestamp;
}

export interface FeedInventoryTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  feed_name: string;
  feed_type: string;
  quantity_kg: number;
  reorder_level_kg: number | null;
  unit_cost_minor: number | null;
  updated_at: Timestamp;
  created_at: Timestamp;
}

export interface WaterResourcesTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  name: string;
  source_type: string;
  capacity_liters: number | null;
  availability_status: string;
  notes: string | null;
  created_at: Timestamp;
}

export interface PastureRecordsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  paddock_name: string;
  area_hectares: number | null;
  forage_type: string | null;
  condition: string;
  grazing_status: string;
  assessed_at: Timestamp;
  notes: string | null;
  created_at: Timestamp;
}

export interface AppointmentsTable {
  id: Generated<string>;
  farm_id: string;
  farmer_id: string;
  veterinarian_id: string;
  animal_id: string | null;
  scheduled_at: Timestamp;
  duration_minutes: number;
  reason: string;
  status: string;
  notes: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface TreatmentsTable {
  id: Generated<string>;
  disease_report_id: string;
  farm_id: string;
  veterinarian_id: string;
  treatment_plan: string;
  status: string;
  started_at: Timestamp;
  ended_at: Timestamp | null;
  created_at: Timestamp;
}

export interface PrescriptionsTable {
  id: Generated<string>;
  treatment_id: string;
  medication_name: string;
  dosage: string;
  duration_days: number;
  instructions: string | null;
  created_at: Timestamp;
}

export interface VaccinationCampaignsTable {
  id: Generated<string>;
  created_by: string;
  title: string;
  species_code: string;
  vaccine_name: string;
  region_name: string | null;
  target_count: number;
  administered_count: number;
  start_date: Timestamp;
  end_date: Timestamp | null;
  status: string;
  created_at: Timestamp;
}

export interface AiInteractionsTable {
  id: Generated<string>;
  user_id: string;
  language: string;
  species_code: string | null;
  question: string;
  answer: string;
  provider: string;
  model_version: string;
  disclaimer: string;
  created_at: Timestamp;
}

export interface AiRecommendationsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  category: string;
  recommendation: string;
  rationale: string;
  supporting_records: string[];
  limitations: string;
  requires_vet_review: boolean;
  created_at: Timestamp;
}

export interface PredictionRecordsTable {
  id: Generated<string>;
  owner_id: string;
  product_type: string;
  forecast_period_days: number;
  sufficient_data: boolean;
  predicted_value: number | null;
  lower_bound: number | null;
  upper_bound: number | null;
  confidence: number;
  model_version: string;
  assumptions: string[];
  limitations: string[];
  generated_at: Timestamp;
}

export interface SyncConflictsTable {
  id: Generated<string>;
  operation_id: string;
  user_id: string;
  device_id: string;
  entity_type: string;
  entity_id: string;
  local_payload: Record<string, unknown>;
  server_payload: Record<string, unknown>;
  reason: string;
  status: string;
  resolved_by: string | null;
  resolved_at: Timestamp | null;
  created_at: Timestamp;
}

export interface SynchronizationLogsTable {
  id: Generated<string>;
  user_id: string;
  device_id: string;
  applied_count: number;
  duplicate_count: number;
  conflict_count: number;
  failed_count: number;
  synced_at: Timestamp;
}

export interface BudgetsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  category: string;
  period_type: string;
  period_label: string;
  planned_minor: number;
  currency: string;
  created_at: Timestamp;
}

export interface PaymentsTable {
  id: Generated<string>;
  invoice_id: string;
  farm_id: string;
  owner_id: string;
  amount_minor: number;
  currency: string;
  payment_method: string;
  reference_number: string | null;
  paid_at: Timestamp;
  created_at: Timestamp;
}

export interface ExchangeRatesTable {
  id: Generated<string>;
  base_currency: string;
  target_currency: string;
  rate: number;
  source: string;
  effective_at: Timestamp;
}

export interface PassportSharingPermissionsTable {
  id: Generated<string>;
  passport_id: string;
  farmer_id: string;
  recipient_name: string;
  recipient_type: string;
  purpose: string;
  allowed_fields: string[];
  expires_at: Timestamp;
  withdrawn_at: Timestamp | null;
  created_at: Timestamp;
}

export interface PassportAccessLogsTable {
  id: Generated<string>;
  passport_id: string;
  accessor_type: string;
  accessor_id: string | null;
  purpose: string | null;
  accessed_at: Timestamp;
}

export interface MarketplaceMessagesTable {
  id: Generated<string>;
  listing_id: string;
  order_id: string | null;
  sender_id: string;
  receiver_id: string;
  body: string;
  created_at: Timestamp;
}

export interface ReviewsTable {
  id: Generated<string>;
  order_id: string;
  listing_id: string;
  reviewer_id: string;
  seller_id: string;
  rating: number;
  comment: string | null;
  created_at: Timestamp;
}

export interface DisputesTable {
  id: Generated<string>;
  order_id: string;
  raised_by: string;
  reason: string;
  status: string;
  resolution_notes: string | null;
  created_at: Timestamp;
}

export interface ListingReportsTable {
  id: Generated<string>;
  listing_id: string;
  reported_by: string;
  reason: string;
  status: string;
  created_at: Timestamp;
}

export interface SavedListingsTable {
  id: Generated<string>;
  user_id: string;
  listing_id: string;
  created_at: Timestamp;
}

export interface NotificationsTable {
  id: Generated<string>;
  user_id: string;
  category: string;
  title: string;
  body: string;
  channel: string;
  status: string;
  idempotency_key: string | null;
  read_at: Timestamp | null;
  created_at: Timestamp;
}

export interface NotificationPreferencesTable {
  id: Generated<string>;
  user_id: string;
  in_app_enabled: boolean;
  push_enabled: boolean;
  sms_enabled: boolean;
  email_enabled: boolean;
  language: string;
  updated_at: Timestamp;
}

export interface NotificationDeliveriesTable {
  id: Generated<string>;
  notification_id: string;
  channel: string;
  provider: string;
  status: string;
  attempt_count: number;
  error_message: string | null;
  delivered_at: Timestamp;
}

export interface SensorThresholdRulesTable {
  id: Generated<string>;
  device_id: string;
  farm_id: string;
  owner_id: string;
  sensor_type: string;
  min_value: number | null;
  max_value: number | null;
  severity: string;
  active: boolean;
  created_at: Timestamp;
}

export interface DeviceAlertsTable {
  id: Generated<string>;
  device_id: string;
  farm_id: string;
  owner_id: string;
  rule_id: string | null;
  sensor_type: string;
  observed_value: number;
  threshold_note: string;
  severity: string;
  status: string;
  acknowledged_by: string | null;
  resolved_at: Timestamp | null;
  created_at: Timestamp;
}

export interface DeviceAssignmentsTable {
  id: Generated<string>;
  device_id: string;
  farm_id: string;
  assigned_by: string;
  notes: string | null;
  assigned_at: Timestamp;
}

export interface ClimateAlertsTable {
  id: Generated<string>;
  farm_id: string;
  owner_id: string;
  alert_type: string;
  severity: string;
  message: string;
  source: string;
  status: string;
  observed_at: Timestamp;
}

export interface ExtensionWorkersTable {
  id: Generated<string>;
  user_id: string;
  organization: string;
  region_id: string | null;
  zone_id: string | null;
  woreda_id: string | null;
  verification_status: string;
  verified_by: string | null;
  verified_at: Timestamp | null;
  created_at: Timestamp;
}

export interface FarmerTrainingRecordsTable {
  id: Generated<string>;
  extension_worker_id: string;
  farm_id: string;
  topic: string;
  attendee_count: number;
  notes: string | null;
  conducted_at: Timestamp;
}

export interface DistrictReportsTable {
  id: Generated<string>;
  submitted_by: string;
  woreda_name: string;
  period_label: string;
  summary: string;
  status: string;
  reviewed_by: string | null;
  created_at: Timestamp;
}

export interface ReportGenerationLogsTable {
  id: Generated<string>;
  user_id: string;
  report_type: string;
  format: string;
  scope_tier: string;
  generated_at: Timestamp;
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
  animal_events: AnimalEventsTable;
  breeding_records: BreedingRecordsTable;
  offspring_records: OffspringRecordsTable;
  mortality_records: MortalityRecordsTable;
  livestock_transfers: LivestockTransfersTable;
  livestock_ownership_records: LivestockOwnershipRecordsTable;
  farm_workers: FarmWorkersTable;
  farm_assets: FarmAssetsTable;
  farm_documents: FarmDocumentsTable;
  farm_activities: FarmActivitiesTable;
  feed_inventory: FeedInventoryTable;
  water_resources: WaterResourcesTable;
  pasture_records: PastureRecordsTable;
  appointments: AppointmentsTable;
  treatments: TreatmentsTable;
  prescriptions: PrescriptionsTable;
  vaccination_campaigns: VaccinationCampaignsTable;
  ai_interactions: AiInteractionsTable;
  ai_recommendations: AiRecommendationsTable;
  prediction_records: PredictionRecordsTable;
  sync_conflicts: SyncConflictsTable;
  synchronization_logs: SynchronizationLogsTable;
  budgets: BudgetsTable;
  payments: PaymentsTable;
  exchange_rates: ExchangeRatesTable;
  passport_sharing_permissions: PassportSharingPermissionsTable;
  passport_access_logs: PassportAccessLogsTable;
  marketplace_messages: MarketplaceMessagesTable;
  reviews: ReviewsTable;
  disputes: DisputesTable;
  listing_reports: ListingReportsTable;
  saved_listings: SavedListingsTable;
  notifications: NotificationsTable;
  notification_preferences: NotificationPreferencesTable;
  notification_deliveries: NotificationDeliveriesTable;
  sensor_threshold_rules: SensorThresholdRulesTable;
  device_alerts: DeviceAlertsTable;
  device_assignments: DeviceAssignmentsTable;
  climate_alerts: ClimateAlertsTable;
  extension_workers: ExtensionWorkersTable;
  farmer_training_records: FarmerTrainingRecordsTable;
  district_reports: DistrictReportsTable;
  report_generation_logs: ReportGenerationLogsTable;
}
