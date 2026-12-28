export interface EthiopianRegionSeed {
  code: string;
  name: string;
  nameAm: string;
  nameOm: string;
  capital: string;
  zones: Array<{
    code: string;
    name: string;
    woredas: Array<{
      code: string;
      name: string;
      kebeles: string[];
    }>;
  }>;
}

export const ETHIOPIAN_REGIONS: EthiopianRegionSeed[] = [
  {
    code: 'ET-OR',
    name: 'Oromia',
    nameAm: 'ኦሮሚያ',
    nameOm: 'Oromiyaa',
    capital: 'Finfinne (Addis Ababa)',
    zones: [
      {
        code: 'OR-BOR',
        name: 'Borana',
        woredas: [
          { code: 'BOR-YAB', name: 'Yabello', kebeles: ['Did Yabello', 'Dharito', 'Harweyu'] },
          { code: 'BOR-DIR', name: 'Dire', kebeles: ['Mega', 'Romso', 'Magado'] },
        ],
      },
      {
        code: 'OR-ARS',
        name: 'Arsi',
        woredas: [
          { code: 'ARS-ASE', name: 'Asella', kebeles: ['Burka Chilalo', 'Hunde Gudina'] },
          { code: 'ARS-BEK', name: 'Bekoji', kebeles: ['Lemu Michael', 'Koma Kara'] },
        ],
      },
    ],
  },
  {
    code: 'ET-AM',
    name: 'Amhara',
    nameAm: 'አማራ',
    nameOm: 'Amaaraa',
    capital: 'Bahir Dar',
    zones: [
      {
        code: 'AM-WGO',
        name: 'West Gojjam',
        woredas: [
          { code: 'WGO-BDR', name: 'Bahir Dar Zuria', kebeles: ['Sebatamit', 'Andasa', 'Zenzelma'] },
        ],
      },
      {
        code: 'AM-NSH',
        name: 'North Shewa',
        woredas: [
          { code: 'NSH-DBR', name: 'Debre Berhan', kebeles: ['Faji', 'Chacha'] },
        ],
      },
    ],
  },
  {
    code: 'ET-SO',
    name: 'Somali',
    nameAm: 'ሶማሌ',
    nameOm: 'Soomaalii',
    capital: 'Jigjiga',
    zones: [
      {
        code: 'SO-FAF',
        name: 'Fafan',
        woredas: [{ code: 'FAF-JIG', name: 'Jigjiga', kebeles: ['Hadow', 'Lafa Ciise'] }],
      },
    ],
  },
  {
    code: 'ET-AF',
    name: 'Afar',
    nameAm: 'አፋር',
    nameOm: 'Afaar',
    capital: 'Semera',
    zones: [
      {
        code: 'AF-AWS',
        name: 'Awsi Rasu',
        woredas: [{ code: 'AWS-DUB', name: 'Dubti', kebeles: ['Semera', 'Logiya'] }],
      },
    ],
  },
  {
    code: 'ET-TI',
    name: 'Tigray',
    nameAm: 'ትግራይ',
    nameOm: 'Tigraay',
    capital: 'Mekelle',
    zones: [
      {
        code: 'TI-MEK',
        name: 'Mekelle',
        woredas: [{ code: 'MEK-HAW', name: 'Hawelti', kebeles: ['Adi Haki', 'Ayder'] }],
      },
    ],
  },
  {
    code: 'ET-SI',
    name: 'Sidama',
    nameAm: 'ሲዳማ',
    nameOm: 'Sidaamaa',
    capital: 'Hawassa',
    zones: [
      {
        code: 'SI-HAW',
        name: 'Hawassa',
        woredas: [{ code: 'HAW-TAB', name: 'Tabor', kebeles: ['Dato', 'Tula'] }],
      },
    ],
  },
  { code: 'ET-CE', name: 'Central Ethiopia', nameAm: 'ማዕከላዊ ኢትዮጵያ', nameOm: 'Itoophiyaa Giddugaleessaa', capital: 'Hosaena', zones: [] },
  { code: 'ET-SE', name: 'South Ethiopia', nameAm: 'ደቡብ ኢትዮጵያ', nameOm: 'Itoophiyaa Kibbaa', capital: 'Wolaita Sodo', zones: [] },
  { code: 'ET-SW', name: "Southwest Ethiopia Peoples' Region", nameAm: 'ደቡብ ምዕራብ ኢትዮጵያ', nameOm: 'Kibba Lixa Itoophiyaa', capital: 'Bonga', zones: [] },
  { code: 'ET-BG', name: 'Benishangul-Gumuz', nameAm: 'ቤኒሻንጉል ጉሙዝ', nameOm: 'Beenishaangul Gumuz', capital: 'Assosa', zones: [] },
  { code: 'ET-GA', name: 'Gambella', nameAm: 'ጋምቤላ', nameOm: 'Gaambeellaa', capital: 'Gambella', zones: [] },
  { code: 'ET-HA', name: 'Harari', nameAm: 'ሐረሪ', nameOm: 'Hararii', capital: 'Harar', zones: [] },
  { code: 'ET-AA', name: 'Addis Ababa', nameAm: 'አዲስ አበባ', nameOm: 'Finfinnee', capital: 'Addis Ababa', zones: [] },
  { code: 'ET-DD', name: 'Dire Dawa', nameAm: 'ድሬዳዋ', nameOm: 'Dirree Dhawaa', capital: 'Dire Dawa', zones: [] },
];
