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
