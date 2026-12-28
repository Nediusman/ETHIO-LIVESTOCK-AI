import type { LivestockSpecies } from './types.js';

export interface VaccineScheduleItem {
  code: string;
  species: LivestockSpecies;
  disease: string;
  localName?: string;
  vaccineName: string;
  frequency: string;
  timingNotes: string;
  source: string;
}

/**
 * Authoritative Ethiopian National Veterinary Institute (NVI, Bishoftu) & MoA
 * reference vaccination schedules. Configurable by Ethiopian veterinary authorities.
 */
export const ETHIOPIAN_VACCINE_SCHEDULES: VaccineScheduleItem[] = [
  {
    code: 'NVI-CAT-FMD',
    species: 'cattle',
    disease: 'Foot and Mouth Disease (FMD)',
    vaccineName: 'FMD Polyvalent Inactivated Vaccine (NVI)',
    frequency: 'Every 6 months',
    timingNotes: 'Prioritized in dairy, feedlot, and trade-corridor herds.',
    source: 'National Veterinary Institute (NVI), Bishoftu, Ethiopia',
  },
  {
    code: 'NVI-CAT-LSD',
    species: 'cattle',
    disease: 'Lumpy Skin Disease (LSD)',
    vaccineName: 'LSD Live Attenuated Vaccine (NVI)',
    frequency: 'Annually',
    timingNotes: 'Administer prior to wet/mosquito vector season.',
    source: 'National Veterinary Institute (NVI), Bishoftu, Ethiopia',
  },
  {
    code: 'NVI-CAT-BLK',
    species: 'cattle',
    disease: 'Blackleg',
    localName: 'Abä Gorba',
    vaccineName: 'Blackleg Bacterin Vaccine (NVI)',
    frequency: 'Annually',
    timingNotes: 'Administer before onset of rainy season; immunity takes ~10 days.',
    source: 'National Veterinary Institute (NVI), Bishoftu, Ethiopia',
  },
  {
    code: 'NVI-CAT-ANT',
    species: 'cattle',
    disease: 'Anthrax',
    localName: 'Abä Sänga',
    vaccineName: 'Anthrax Spore Vaccine (Sterne 34F2, NVI)',
    frequency: 'Annually',
    timingNotes: 'Timed ahead of seasonal outbreaks.',
    source: 'National Veterinary Institute (NVI), Bishoftu, Ethiopia',
  },
  {
    code: 'NVI-CAT-CBPP',
    species: 'cattle',
    disease: 'Contagious Bovine Pleuropneumonia (CBPP)',
    vaccineName: 'CBPP T1/44 or T1SR Vaccine (NVI)',
    frequency: 'Annually',
    timingNotes: 'High priority in lowland and pastoralist areas.',
    source: 'National Veterinary Institute (NVI), Bishoftu, Ethiopia',
  },
  {
    code: 'NVI-SR-PPR',
    species: 'goats',
    disease: 'Peste des Petits Ruminants (PPR)',
    vaccineName: 'PPR Live Attenuated Vaccine (NVI)',
    frequency: 'Starting at 4 months (long-lasting ~3 years)',
    timingNotes: 'Core national small-ruminant campaign vaccine.',
    source: 'National Veterinary Institute (NVI) / MoA Ethiopia',
  },
  {
    code: 'NVI-SR-CCPP',
    species: 'goats',
    disease: 'Contagious Caprine Pleuropneumonia (CCPP)',
    vaccineName: 'CCPP Inactivated Vaccine (NVI)',
    frequency: 'Annually',
    timingNotes: 'Recommended for goats in pastoral and mixed systems.',
    source: 'National Veterinary Institute (NVI), Bishoftu, Ethiopia',
  },
  {
    code: 'NVI-SHP-PPR',
    species: 'sheep',
    disease: 'Peste des Petits Ruminants (PPR)',
    vaccineName: 'PPR Live Attenuated Vaccine (NVI)',
    frequency: 'Starting at 4 months',
    timingNotes: 'Core protection against small-ruminant plague.',
    source: 'National Veterinary Institute (NVI) / MoA Ethiopia',
  },
  {
    code: 'NVI-SHP-SGP',
    species: 'sheep',
    disease: 'Sheep and Goat Pox (SGP)',
    vaccineName: 'Sheep & Goat Pox Vaccine (NVI)',
    frequency: 'Annually',
    timingNotes: 'Administer ahead of dry/windy transmission peaks.',
    source: 'National Veterinary Institute (NVI), Bishoftu, Ethiopia',
  },
  {
    code: 'NVI-PLT-NCD-I2',
    species: 'poultry',
    disease: 'Newcastle Disease (Village / Backyard)',
    vaccineName: 'Thermostable Newcastle I-2 Strain (NVI)',
    frequency: 'Every 3 months',
    timingNotes: 'Eye-drop or water delivery; suited for rural areas without cold chain.',
    source: 'National Veterinary Institute (NVI), Bishoftu, Ethiopia',
  },
  {
    code: 'NVI-PLT-LASOTA',
    species: 'poultry',
    disease: 'Newcastle Disease (Commercial)',
    vaccineName: 'Newcastle HB1 (Day 7) & LaSota (Day 21, Week 10, every 2-3 mo)',
    frequency: 'Age-scheduled + every 2-3 months in lay',
    timingNotes: 'Requires +4°C cold-chain storage.',
    source: 'National Veterinary Institute (NVI), Bishoftu, Ethiopia',
  },
];
