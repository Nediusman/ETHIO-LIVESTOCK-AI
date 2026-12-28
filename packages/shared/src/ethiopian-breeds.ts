import type { LivestockSpecies } from './types.js';

export interface BreedDefinition {
  code: string;
  species: LivestockSpecies;
  name: string;
  origin: string;
  purpose: string;
  isIndigenous: boolean;
}

export const ETHIOPIAN_BREEDS: BreedDefinition[] = [
  // Cattle
  { code: 'CAT-BOR', species: 'cattle', name: 'Boran', origin: 'Borana (Oromia)', purpose: 'Beef / Dual-purpose', isIndigenous: true },
  { code: 'CAT-HOR', species: 'cattle', name: 'Horro', origin: 'Western Oromia', purpose: 'Dual-purpose / Draught', isIndigenous: true },
  { code: 'CAT-ARS', species: 'cattle', name: 'Arsi', origin: 'Arsi Highlands', purpose: 'Dairy / Draught', isIndigenous: true },
  { code: 'CAT-FOG', species: 'cattle', name: 'Fogera', origin: 'Lake Tana Basin (Amhara)', purpose: 'Dairy / Dual-purpose', isIndigenous: true },
  { code: 'CAT-BEG', species: 'cattle', name: 'Begait', origin: 'Western Tigray', purpose: 'Dairy / Beef', isIndigenous: true },
  { code: 'CAT-HGL', species: 'cattle', name: 'Ethiopian Highland Zebu', origin: 'Highlands', purpose: 'Draught / Dual-purpose', isIndigenous: true },
  { code: 'CAT-HFR', species: 'cattle', name: 'Holstein-Friesian Cross', origin: 'Commercial / Crossbred', purpose: 'Dairy', isIndigenous: false },

  // Sheep
  { code: 'SHP-ARB', species: 'sheep', name: 'Arsi-Bale', origin: 'Arsi & Bale', purpose: 'Meat / Wool', isIndigenous: true },
  { code: 'SHP-MNZ', species: 'sheep', name: 'Menz', origin: 'North Shewa (Amhara)', purpose: 'Meat / Coarse Wool', isIndigenous: true },
  { code: 'SHP-HOR', species: 'sheep', name: 'Horro Sheep', origin: 'Wollega / Oromia', purpose: 'Meat / Prolificacy', isIndigenous: true },
  { code: 'SHP-BHS', species: 'sheep', name: 'Blackhead Somali', origin: 'Somali Region', purpose: 'Meat / Hair', isIndigenous: true },
  { code: 'SHP-AFR', species: 'sheep', name: 'Afar Sheep', origin: 'Afar Region', purpose: 'Meat / Heat-tolerant', isIndigenous: true },

  // Goats
  { code: 'GOT-SOM', species: 'goats', name: 'Somali Goat', origin: 'Somali / Ogaden', purpose: 'Meat / Milk', isIndigenous: true },
  { code: 'GOT-AFR', species: 'goats', name: 'Afar Goat', origin: 'Afar Rift Valley', purpose: 'Milk / Meat', isIndigenous: true },
  { code: 'GOT-ARB', species: 'goats', name: 'Arsi-Bale Goat', origin: 'Arsi & Bale', purpose: 'Dual-purpose', isIndigenous: true },
  { code: 'GOT-BOR', species: 'goats', name: 'Borana Goat', origin: 'Borana', purpose: 'Meat / Drought-tolerant', isIndigenous: true },

  // Poultry
  { code: 'PLT-HOR', species: 'poultry', name: 'Horro Indigenous Chicken', origin: 'Ethiopia', purpose: 'Dual-purpose', isIndigenous: true },
  { code: 'PLT-KOE', species: 'poultry', name: 'Koekoek (Potchefstroom)', origin: 'Introduced / Smallholder', purpose: 'Dual-purpose', isIndigenous: false },
  { code: 'PLT-SAS', species: 'poultry', name: 'Sasso', origin: 'Commercial / Smallholder', purpose: 'Broiler / Dual-purpose', isIndigenous: false },
  { code: 'PLT-BOV', species: 'poultry', name: 'Bovans Brown', origin: 'Commercial', purpose: 'Layer', isIndigenous: false },

  // Aquaculture
  { code: 'AQU-TIL', species: 'aquaculture', name: 'Nile Tilapia (Oreochromis niloticus)', origin: 'Ethiopian Rift Lakes', purpose: 'Food fish', isIndigenous: true },
  { code: 'AQU-CAT', species: 'aquaculture', name: 'African Catfish (Clarias gariepinus)', origin: 'Ethiopian Freshwater', purpose: 'Food fish', isIndigenous: true },
  { code: 'AQU-CRP', species: 'aquaculture', name: 'Common Carp (Cyprinus carpio)', origin: 'Highland Ponds', purpose: 'Food fish', isIndigenous: false },

  // Beekeeping
  { code: 'BEE-MON', species: 'beekeeping', name: 'Apis mellifera monticola', origin: 'Ethiopian Highlands', purpose: 'Honey / Pollination', isIndigenous: true },
  { code: 'BEE-SCU', species: 'beekeeping', name: 'Apis mellifera scutellata', origin: 'Savannah / Mid-altitude', purpose: 'Honey', isIndigenous: true },
  { code: 'BEE-BAN', species: 'beekeeping', name: 'Apis mellifera bandasii', origin: 'Central Ethiopian Highlands', purpose: 'Honey', isIndigenous: true },
  { code: 'BEE-WOY', species: 'beekeeping', name: 'Apis mellifera woyi-gambella', origin: 'Southwest Ethiopia', purpose: 'Honey', isIndigenous: true },
];
