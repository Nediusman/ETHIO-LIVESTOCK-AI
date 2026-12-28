import { z } from 'zod';
import {
  SUPPORTED_LANGUAGES,
  USER_ROLES,
  LIVESTOCK_SPECIES,
  FARM_TYPES,
  DISEASE_STATUS_LEVELS,
} from '@ethio/shared';

export const registerSchema = z.object({
  email: z.string().email().optional(),
  phone: z.string().min(9).max(20).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  fullName: z.string().min(2).max(120),
  preferredLanguage: z.enum(SUPPORTED_LANGUAGES).default('en'),
  role: z.enum(USER_ROLES).default('farmer'),
  regionCode: z.string().max(20).optional(),
}).refine((d) => Boolean(d.email || d.phone), {
  message: 'Either email or phone number is required',
});

export const loginSchema = z.object({
  identifier: z.string().min(3), // email or phone
  password: z.string().min(1),
});

export const createFarmSchema = z.object({
  name: z.string().min(2).max(150),
  farmType: z.enum(FARM_TYPES),
  regionId: z.string().uuid().optional(),
  zoneId: z.string().uuid().optional(),
  woredaId: z.string().uuid().optional(),
  kebeleId: z.string().uuid().optional(),
  localityName: z.string().max(120).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  sizeHectares: z.number().nonnegative().optional(),
  description: z.string().max(1000).optional(),
});

export const createAnimalSchema = z.object({
  farmId: z.string().uuid(),
  species: z.enum(LIVESTOCK_SPECIES),
  breedCode: z.string().max(40).optional(),
  tagNumber: z.string().min(1).max(64),
  name: z.string().max(100).optional(),
  sex: z.enum(['male', 'female', 'unknown']),
  dateOfBirth: z.string().datetime().optional(),
  estimatedAgeMonths: z.number().int().nonnegative().max(600).optional(),
  weightKg: z.number().positive().max(3000).optional(),
  color: z.string().max(60).optional(),
  acquisitionType: z.enum(['born_on_farm', 'purchased', 'gifted', 'inherited', 'cooperative']).default('born_on_farm'),
  metadata: z.record(z.unknown()).optional(),
});

export const createBatchSchema = z.object({
  farmId: z.string().uuid(),
  species: z.enum(LIVESTOCK_SPECIES),
  breedCode: z.string().max(40).optional(),
  batchCode: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  initialCount: z.number().int().positive(),
  purpose: z.string().max(100).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const createProductionSchema = z.object({
  farmId: z.string().uuid(),
  animalId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  species: z.enum(LIVESTOCK_SPECIES),
  productType: z.enum(['milk_liters', 'eggs_count', 'honey_kg', 'wool_kg', 'fish_kg', 'meat_kg', 'weight_kg']),
  quantity: z.number().positive(),
  unit: z.string().min(1).max(20),
  recordedAt: z.string().datetime().optional(),
  notes: z.string().max(500).optional(),
});

export const createHealthConcernSchema = z.object({
  farmId: z.string().uuid(),
  animalId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  symptoms: z.array(z.string().min(1)).min(1),
  severity: z.enum(['low', 'medium', 'high', 'emergency']),
  notes: z.string().max(2000).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export const vetDiagnosisSchema = z.object({
  diseaseReportId: z.string().uuid(),
  diagnosis: z.string().min(2).max(500),
  statusLevel: z.enum(DISEASE_STATUS_LEVELS),
  treatmentPlan: z.string().min(2).max(2000),
  medications: z.array(z.object({
    name: z.string().min(1),
    dosage: z.string().min(1),
    durationDays: z.number().int().positive(),
  })).default([]),
  followUpDate: z.string().datetime().optional(),
});

export const createTransactionSchema = z.object({
  farmId: z.string().uuid(),
  type: z.enum(['income', 'expense']),
  category: z.string().min(1).max(80),
  amount: z.number().positive().max(1_000_000_000),
  currency: z.string().length(3).default('ETB'),
  taxRatePercent: z.number().min(0).max(100).default(0),
  description: z.string().min(1).max(500),
  counterparty: z.string().max(150).optional(),
  occurredAt: z.string().datetime().optional(),
  idempotencyKey: z.string().uuid().optional(),
});

export const createListingSchema = z.object({
  farmId: z.string().uuid(),
  category: z.enum(['livestock', 'feed', 'veterinary_supply', 'equipment', 'beekeeping_product', 'aquaculture_equipment', 'veterinary_service', 'transport']),
  species: z.enum(LIVESTOCK_SPECIES).optional(),
  animalId: z.string().uuid().optional(),
  title: z.string().min(3).max(150),
  description: z.string().min(10).max(2000),
  askingPriceEtb: z.number().positive(),
  quantity: z.number().int().positive().default(1),
  locationName: z.string().min(2).max(150),
});

export const iotReadingSchema = z.object({
  deviceId: z.string().uuid(),
  sensorType: z.enum(['temperature', 'humidity', 'air_quality', 'water_temperature', 'water_ph', 'dissolved_oxygen', 'water_level', 'feed_consumption', 'equipment_health']),
  value: z.number(),
  unit: z.string().min(1).max(20),
  recordedAt: z.string().datetime().optional(),
});

export const syncBatchSchema = z.object({
  deviceId: z.string().min(3).max(100),
  operations: z.array(z.object({
    id: z.string().uuid(),
    idempotencyKey: z.string().uuid(),
    entityType: z.string().min(1),
    entityId: z.string().uuid(),
    operationType: z.enum(['create', 'update', 'delete']),
    payload: z.record(z.unknown()),
    createdAt: z.string().datetime(),
    expectedVersion: z.number().int().nonnegative().optional(),
  })).max(100),
});

export const issueCreditPassportSchema = z.object({
  farmId: z.string().uuid(),
  includeVetHistory: z.boolean().default(false),
  consentGranted: z.literal(true, {
    errorMap: () => ({ message: 'Explicit farmer consent is required to issue a Credit Passport' }),
  }),
  validityDays: z.number().int().min(7).max(365).default(90),
});

// Phase 2: Livestock Lifecycle Schemas
export const createAnimalEventSchema = z.object({
  farmId: z.string().uuid(),
  animalId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  species: z.enum(LIVESTOCK_SPECIES),
  eventType: z.enum([
    'feeding',
    'weight_check',
    'parasite_control',
    'aquaculture_water_quality',
    'aquaculture_stocking',
    'hive_inspection',
    'colony_health',
    'pest_control',
    'pregnancy_check',
    'general',
  ]),
  eventDate: z.string().datetime().optional(),
  details: z.record(z.unknown()).default({}),
  notes: z.string().max(1000).optional(),
});

export const createBreedingSchema = z.object({
  farmId: z.string().uuid(),
  species: z.enum(LIVESTOCK_SPECIES),
  motherAnimalId: z.string().uuid().optional(),
  fatherAnimalId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  method: z.enum(['natural', 'artificial_insemination', 'queen_mating', 'hatchery']).default('natural'),
  breedingDate: z.string().datetime().optional(),
  expectedBirthDate: z.string().datetime().optional(),
  status: z.enum(['bred', 'pregnant', 'delivered', 'failed']).default('bred'),
  notes: z.string().max(1000).optional(),
});

export const createOffspringSchema = z.object({
  breedingRecordId: z.string().uuid(),
  farmId: z.string().uuid(),
  offspringAnimalId: z.string().uuid().optional(),
  birthDate: z.string().datetime().optional(),
  count: z.number().int().positive().default(1),
  survivalStatus: z.enum(['alive', 'stillborn', 'died_neonatal']).default('alive'),
  birthWeightKg: z.number().positive().optional(),
  notes: z.string().max(1000).optional(),
});

export const createMortalitySchema = z.object({
  farmId: z.string().uuid(),
  animalId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  species: z.enum(LIVESTOCK_SPECIES),
  count: z.number().int().positive().default(1),
  cause: z.string().min(2).max(150),
  occurredAt: z.string().datetime().optional(),
  notes: z.string().max(1000).optional(),
});

export const createTransferSchema = z.object({
  farmId: z.string().uuid(),
  toFarmId: z.string().uuid().optional(),
  animalId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  species: z.enum(LIVESTOCK_SPECIES),
  transferType: z.enum(['internal_move', 'sale', 'purchase', 'gift', 'disposal']),
  count: z.number().int().positive().default(1),
  counterpartyName: z.string().max(150).optional(),
  priceEtb: z.number().nonnegative().optional(),
  occurredAt: z.string().datetime().optional(),
  notes: z.string().max(1000).optional(),
});

// Phase 2: Farm Management Schemas
export const createFarmWorkerSchema = z.object({
  fullName: z.string().min(2).max(150),
  phone: z.string().max(32).optional(),
  roleTitle: z.string().min(2).max(80),
  responsibilities: z.string().max(500).optional(),
});

export const createFarmAssetSchema = z.object({
  assetType: z.enum(['equipment', 'pond', 'tank', 'hive_equipment', 'housing', 'vehicle', 'other']),
  name: z.string().min(2).max(150),
  quantity: z.number().int().positive().default(1),
  condition: z.enum(['excellent', 'good', 'fair', 'needs_repair']).default('good'),
  estimatedValueEtb: z.number().nonnegative().optional(),
  notes: z.string().max(500).optional(),
});

export const createFeedInventorySchema = z.object({
  feedName: z.string().min(2).max(120),
  feedType: z.enum(['roughage', 'concentrate', 'mineral', 'silage', 'poultry_mash', 'fish_pellet', 'sugar_syrup', 'other']),
  quantityKg: z.number().nonnegative(),
  reorderLevelKg: z.number().nonnegative().optional(),
  unitCostEtb: z.number().nonnegative().optional(),
});

export const createWaterResourceSchema = z.object({
  name: z.string().min(2).max(120),
  sourceType: z.enum(['borehole', 'river', 'pond', 'spring', 'rainwater', 'piped']),
  capacityLiters: z.number().nonnegative().optional(),
  availabilityStatus: z.enum(['adequate', 'low', 'critical', 'dry']).default('adequate'),
  notes: z.string().max(500).optional(),
});

export const createPastureRecordSchema = z.object({
  paddockName: z.string().min(2).max(120),
  areaHectares: z.number().positive().optional(),
  forageType: z.string().max(100).optional(),
  condition: z.enum(['excellent', 'good', 'overgrazed', 'degraded']).default('good'),
  grazingStatus: z.enum(['active', 'resting', 'closed']).default('active'),
  notes: z.string().max(500).optional(),
});

export const createFarmActivitySchema = z.object({
  activityType: z.string().min(2).max(64),
  title: z.string().min(2).max(150),
  performedBy: z.string().max(150).optional(),
  activityDate: z.string().datetime().optional(),
  notes: z.string().max(1000).optional(),
});

export const createFarmDocumentSchema = z.object({
  documentType: z.enum(['ownership_deed', 'permit', 'certificate', 'inspection', 'other']),
  title: z.string().min(2).max(150),
  referenceNumber: z.string().max(80).optional(),
  storageKey: z.string().max(500).optional(),
  notes: z.string().max(500).optional(),
});

// Phase 3: Veterinary, Appointments, Campaigns & Sync Conflicts
export const registerVetProfileSchema = z.object({
  licenseNumber: z.string().min(3).max(80),
  specialization: z.string().max(120).optional(),
});

export const verifyVetProfileSchema = z.object({
  status: z.enum(['verified', 'rejected']),
});

export const createAppointmentSchema = z.object({
  farmId: z.string().uuid(),
  veterinarianId: z.string().uuid(),
  animalId: z.string().uuid().optional(),
  scheduledAt: z.string().datetime(),
  durationMinutes: z.number().int().min(10).max(240).default(30),
  reason: z.string().min(3).max(250),
  notes: z.string().max(1000).optional(),
});

export const updateAppointmentSchema = z.object({
  status: z.enum(['requested', 'confirmed', 'rescheduled', 'cancelled', 'completed']),
  scheduledAt: z.string().datetime().optional(),
  notes: z.string().max(1000).optional(),
});

export const createVaccinationCampaignSchema = z.object({
  title: z.string().min(3).max(150),
  species: z.enum(LIVESTOCK_SPECIES),
  vaccineName: z.string().min(2).max(150),
  regionName: z.string().max(120).optional(),
  targetCount: z.number().int().nonnegative().default(0),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

export const resolveConflictSchema = z.object({
  resolution: z.enum(['resolved_local', 'resolved_server']),
});
