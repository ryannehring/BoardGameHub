import type {
  BusinessDealCard,
  CompanyDef,
  ExportCard,
  HegemonyCard,
  ImmigrationCard,
  Industry,
  MarketGoodType,
  PolicyId,
  PolicySection,
  PoliticalAgendaCard,
  RoleId,
  StateEventCard,
} from './types';

export const HEGEMONY_ASSETS = {
  board: '/assets/hegemony/board.webp',
  cover: '/assets/hub/cover-hegemony.webp',
  mats: {
    working: '/assets/hegemony/mat-working.webp',
    middle: '/assets/hegemony/mat-middle.webp',
    capitalist: '/assets/hegemony/mat-capitalist.webp',
    state: '/assets/hegemony/mat-state.webp',
  },
  aids: {
    working: '/assets/hegemony/aid-working.webp',
    middle: '/assets/hegemony/aid-middle.webp',
    capitalist: '/assets/hegemony/aid-capitalist.webp',
    state: '/assets/hegemony/aid-state.webp',
  },
  tokens: {
    demo: '/assets/hegemony/token-demo.webp',
    strike: '/assets/hegemony/token-strike.webp',
    machinery: '/assets/hegemony/token-machinery.webp',
  },
} as const;

export const ROLE_META: Record<
  RoleId,
  {
    name: string;
    shortName: string;
    color: string;
    accent: string;
    bg: string;
    tagline: string;
    goal: string;
  }
> = {
  working: {
    name: 'Working Class',
    shortName: 'Working',
    color: '#ef4444',
    accent: '#fca5a5',
    bg: 'rgba(185, 28, 28, 0.22)',
    tagline: 'Unions, Wages & Social Welfare',
    goal: 'Raise Prosperity, form Trade Unions, and enact Socialist (A) policies.',
  },
  middle: {
    name: 'Middle Class',
    shortName: 'Middle',
    color: '#eab308',
    accent: '#fde047',
    bg: 'rgba(161, 98, 7, 0.22)',
    tagline: 'Small Business & Balanced Growth',
    goal: 'Run thriving Small Businesses, raise Prosperity, and maintain Section B policies.',
  },
  capitalist: {
    name: 'Capitalist Class',
    shortName: 'Capitalist',
    color: '#3b82f6',
    accent: '#93c5fd',
    bg: 'rgba(29, 78, 216, 0.22)',
    tagline: 'Corporations, Exports & Capital',
    goal: 'Grow Revenue into Capital, climb the Wealth Track, and enact Neoliberal (C) policies.',
  },
  state: {
    name: 'The State',
    shortName: 'State',
    color: '#94a3b8',
    accent: '#e2e8f0',
    bg: 'rgba(71, 85, 105, 0.28)',
    tagline: 'Public Services, Legitimacy & Stability',
    goal: 'Balance Legitimacy across all classes, fulfill Political Agendas, and avoid IMF debt crises.',
  },
};

export const INDUSTRY_META: Record<Industry | 'unskilled', { name: string; color: string; short: string }> = {
  agriculture: { name: 'Agriculture', color: '#84cc16', short: 'Agri' },
  luxury: { name: 'Luxury', color: '#0ea5e9', short: 'Lux' },
  healthcare: { name: 'Healthcare', color: '#ef4444', short: 'Health' },
  education: { name: 'Education', color: '#f59e0b', short: 'Edu' },
  media: { name: 'Media', color: '#a855f7', short: 'Media' },
  unskilled: { name: 'Unskilled', color: '#94a3b8', short: 'Any' },
};

export const GOOD_META: Record<
  MarketGoodType | 'influence',
  { name: string; color: string; short: string }
> = {
  food: { name: 'Food', color: '#84cc16', short: 'Food' },
  luxury: { name: 'Luxury', color: '#38bdf8', short: 'Luxury' },
  health: { name: 'Health', color: '#f43f5e', short: 'Health' },
  education: { name: 'Education', color: '#fbbf24', short: 'Edu' },
  influence: { name: 'Influence', color: '#c084fc', short: 'Inf' },
};

export const POLICY_ORDER: PolicyId[] = [
  'fiscal',
  'labor',
  'taxation',
  'healthcare',
  'education',
  'foreignTrade',
  'immigration',
];

export const STARTING_POLICIES: Record<PolicyId, PolicySection> = {
  fiscal: 'C',
  labor: 'B',
  taxation: 'A',
  healthcare: 'B',
  education: 'C',
  foreignTrade: 'B',
  immigration: 'B',
};

export interface PolicyDef {
  id: PolicyId;
  number: number;
  name: string;
  color: string;
  axisLeft: string;
  axisRight: string;
  sections: Record<PolicySection, { title: string; summary: string }>;
}

export const POLICY_DEFS: Record<PolicyId, PolicyDef> = {
  fiscal: {
    id: 'fiscal',
    number: 1,
    name: 'Fiscal Policy',
    color: '#0284c7',
    axisLeft: 'Socialism',
    axisRight: 'Neoliberalism',
    sections: {
      A: { title: '1A · Expansive State', summary: '9 Public Companies • IMF at 2× Loans' },
      B: { title: '1B · Mixed Economy', summary: '6 Public Companies • IMF at 2× Loans' },
      C: { title: '1C · Austerity', summary: '3 Public Companies • IMF at 1× Loan' },
    },
  },
  labor: {
    id: 'labor',
    number: 2,
    name: 'Labor Market',
    color: '#9333ea',
    axisLeft: 'Socialism',
    axisRight: 'Neoliberalism',
    sections: {
      A: { title: '2A · Strong Protections', summary: 'Min Wage L3 (Highest)' },
      B: { title: '2B · Regulated Market', summary: 'Min Wage L2 (Medium)' },
      C: { title: '2C · Deregulated', summary: 'Min Wage L1 (Lowest)' },
    },
  },
  taxation: {
    id: 'taxation',
    number: 3,
    name: 'Taxation',
    color: '#a21caf',
    axisLeft: 'Socialism',
    axisRight: 'Neoliberalism',
    sections: {
      A: { title: '3A · Progressive High', summary: 'Base 3 + 2× Welfare Mod • High Corp Tax' },
      B: { title: '3B · Moderate', summary: 'Base 2 + 1× Welfare Mod • Med Corp Tax' },
      C: { title: '3C · Flat Low', summary: 'Tax Mult = 1 • Low Corp Tax' },
    },
  },
  healthcare: {
    id: 'healthcare',
    number: 4,
    name: 'Healthcare & Benefits',
    color: '#dc2626',
    axisLeft: 'Socialism',
    axisRight: 'Neoliberalism',
    sections: {
      A: { title: '4A · Free Public Care', summary: 'Public Health = 0₻ • Tax Mod +2' },
      B: { title: '4B · Subsidized Care', summary: 'Public Health = 5₻ • Tax Mod +1' },
      C: { title: '4C · Private Care', summary: 'Public Health = 10₻ • Tax Mod +0' },
    },
  },
  education: {
    id: 'education',
    number: 5,
    name: 'Education',
    color: '#ea580c',
    axisLeft: 'Socialism',
    axisRight: 'Neoliberalism',
    sections: {
      A: { title: '5A · Free Public Edu', summary: 'Public Edu = 0₻ • Tax Mod +2' },
      B: { title: '5B · Subsidized Edu', summary: 'Public Edu = 5₻ • Tax Mod +1' },
      C: { title: '5C · Private Edu', summary: 'Public Edu = 10₻ • Tax Mod +0' },
    },
  },
  foreignTrade: {
    id: 'foreignTrade',
    number: 6,
    name: 'Foreign Trade',
    color: '#b45309',
    axisLeft: 'Nationalism',
    axisRight: 'Globalism',
    sections: {
      A: { title: '6A · Protectionist', summary: 'Import: Food 20₻ / Lux 12₻ • 0 Deals' },
      B: { title: '6B · Balanced Tariffs', summary: 'Import: Food 15₻ / Lux 9₻ • 1 Deal' },
      C: { title: '6C · Free Trade', summary: 'Import: Food 10₻ / Lux 6₻ • 2 Deals' },
    },
  },
  immigration: {
    id: 'immigration',
    number: 7,
    name: 'Immigration',
    color: '#475569',
    axisLeft: 'Nationalism',
    axisRight: 'Globalism',
    sections: {
      A: { title: '7A · Closed Borders', summary: '+0 Immigrants / Round' },
      B: { title: '7B · Controlled', summary: '+1 Immigrant / Round' },
      C: { title: '7C · Open Borders', summary: '+2 Immigrants / Round' },
    },
  },
};

/** Official Income Tax per Population (WC) or per external Company worked (MC) */
export const INCOME_TAX_TABLE: Record<PolicySection, Record<PolicySection, number>> = {
  A: { A: 7, B: 6, C: 5 }, // Labor 2A
  B: { A: 4, B: 4, C: 4 }, // Labor 2B
  C: { A: 1, B: 2, C: 3 }, // Labor 2C
};

/** Official Capitalist Corporate Tax brackets by Revenue & Policy #3 */
export function getCorporateTax(revenue: number, taxPolicy: PolicySection): number {
  if (revenue < 5) return 0;
  if (revenue <= 9) return taxPolicy === 'A' ? 2 : taxPolicy === 'B' ? 1 : 0;
  if (revenue <= 24) return taxPolicy === 'A' ? 5 : taxPolicy === 'B' ? 5 : 2;
  if (revenue <= 49) return taxPolicy === 'A' ? 12 : taxPolicy === 'B' ? 10 : 4;
  if (revenue <= 99) return taxPolicy === 'A' ? 24 : taxPolicy === 'B' ? 15 : 7;
  if (revenue <= 199) return taxPolicy === 'A' ? 40 : taxPolicy === 'B' ? 30 : 10;
  if (revenue <= 299) return taxPolicy === 'A' ? 100 : taxPolicy === 'B' ? 70 : 20;
  return taxPolicy === 'A' ? 160 : taxPolicy === 'B' ? 120 : 40;
}

/** Official Tax Multiplier from Policies #3, #4, #5 */
export function computeTaxMultiplier(policies: Record<PolicyId, PolicySection>): number {
  const healthMod = policies.healthcare === 'A' ? 2 : policies.healthcare === 'B' ? 1 : 0;
  const eduMod = policies.education === 'A' ? 2 : policies.education === 'B' ? 1 : 0;
  if (policies.taxation === 'A') return 3 + 2 * (healthMod + eduMod);
  if (policies.taxation === 'B') return 2 + (healthMod + eduMod);
  return 1;
}

/** Official Population level from total workers owned (10..30+ -> 3..10) */
export function workersToPopulation(totalWorkers: number): number {
  if (totalWorkers <= 11) return 3;
  if (totalWorkers <= 14) return 4;
  if (totalWorkers <= 17) return 5;
  if (totalWorkers <= 20) return 6;
  if (totalWorkers <= 23) return 7;
  if (totalWorkers <= 26) return 8;
  if (totalWorkers <= 29) return 9;
  return 10;
}

export const WORKING_PROSPERITY_VP = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const MIDDLE_PROSPERITY_VP = [0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7] as const;

export const CAPITALIST_WEALTH_THRESHOLDS = [
  0, 10, 25, 50, 75, 100, 125, 150, 175, 200, 250, 300, 350, 400, 450, 500,
] as const;

export function capitalToWealthLevel(capital: number): number {
  let lvl = 0;
  for (let i = 1; i < CAPITALIST_WEALTH_THRESHOLDS.length; i++) {
    if (capital >= CAPITALIST_WEALTH_THRESHOLDS[i]) lvl = i;
  }
  return lvl;
}

export const ENDGAME_POLICY_VP_EXTREME = [0, 1, 4, 8, 12, 18] as const; // WC (A) & CC (C)
export const ENDGAME_POLICY_VP_MIDDLE = [0, 1, 3, 6, 10, 15] as const; // MC (B)

export function getPublicServicePrice(policies: Record<PolicyId, PolicySection>, good: 'health' | 'education' | 'influence'): number {
  if (good === 'influence') return 10;
  const sec = good === 'health' ? policies.healthcare : policies.education;
  return sec === 'A' ? 0 : sec === 'B' ? 5 : 10;
}

export function getForeignImportPrice(policies: Record<PolicyId, PolicySection>, good: 'food' | 'luxury'): { base: number; tariff: number; total: number } {
  const base = good === 'food' ? 10 : 6;
  const tariff =
    policies.foreignTrade === 'A'
      ? good === 'food'
        ? 10
        : 6
      : policies.foreignTrade === 'B'
      ? good === 'food'
        ? 5
        : 3
      : 0;
  return { base, tariff, total: base + tariff };
}

export function getMinWageLevel(policies: Record<PolicyId, PolicySection>): 1 | 2 | 3 {
  return policies.labor === 'A' ? 3 : policies.labor === 'B' ? 2 : 1;
}

export function getPublicSectorLimit(policies: Record<PolicyId, PolicySection>): number {
  return policies.fiscal === 'A' ? 9 : policies.fiscal === 'B' ? 6 : 3;
}

export function getStateLoanLimit(policies: Record<PolicyId, PolicySection>): number {
  return policies.fiscal === 'C' ? 1 : 2;
}

export function getBusinessDealSlots(policies: Record<PolicyId, PolicySection>): number {
  return policies.foreignTrade === 'A' ? 0 : policies.foreignTrade === 'B' ? 1 : 2;
}

// ============================================================================
// OFFICIAL COMPANIES (extracted directly from Workshop 2652586902!)
// ============================================================================

export const CAPITALIST_STARTER_COMPANIES: CompanyDef[] = [
  {
    id: 'cap_start_supermarket',
    name: 'Supermarket',
    ownerType: 'capitalist',
    industry: 'agriculture',
    cost: 16,
    produces: 'food',
    baseOutput: 4,
    machineryBonus: 1,
    slots: ['agriculture', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/cap_supermarket.webp',
    starter: 'all',
  },
  {
    id: 'cap_start_mall',
    name: 'Shopping Mall',
    ownerType: 'capitalist',
    industry: 'luxury',
    cost: 16,
    produces: 'luxury',
    baseOutput: 6,
    machineryBonus: 2,
    slots: ['luxury', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/cap_shopping_mall.webp',
    starter: 'all',
  },
  {
    id: 'cap_start_college',
    name: 'College',
    ownerType: 'capitalist',
    industry: 'education',
    cost: 16,
    produces: 'education',
    baseOutput: 6,
    machineryBonus: 2,
    slots: ['education', 'unskilled'],
    wages: [10, 20, 30],
    image: '/assets/hegemony/companies/cap_college.webp',
    starter: 'all',
  },
  {
    id: 'cap_start_clinic',
    name: 'Clinic',
    ownerType: 'capitalist',
    industry: 'healthcare',
    cost: 16,
    produces: 'health',
    baseOutput: 6,
    machineryBonus: 2,
    slots: ['healthcare', 'unskilled'],
    wages: [10, 20, 30],
    image: '/assets/hegemony/companies/cap_clinic.webp',
    starter: 'all',
  },
];

export const CAPITALIST_MARKET_COMPANIES: CompanyDef[] = [
  {
    id: 'cap_veg_farm',
    name: 'Vegetable Farm',
    ownerType: 'capitalist',
    industry: 'agriculture',
    cost: 15,
    produces: 'food',
    baseOutput: 5,
    slots: ['agriculture', 'unskilled', 'unskilled'],
    wages: [20, 25, 30],
    image: '/assets/hegemony/companies/cap_vegetable_farm.webp',
  },
  {
    id: 'cap_fast_food',
    name: 'Fast Food Chain',
    ownerType: 'capitalist',
    industry: 'agriculture',
    cost: 8,
    produces: 'food',
    baseOutput: 3,
    slots: ['unskilled', 'unskilled'],
    wages: [10, 15, 20],
    image: '/assets/hegemony/companies/cap_fast_food_chain.webp',
  },
  {
    id: 'cap_fish_farm',
    name: 'Fish Farm',
    ownerType: 'capitalist',
    industry: 'agriculture',
    cost: 20,
    produces: 'food',
    baseOutput: 6,
    machineryBonus: 1,
    slots: ['agriculture', 'unskilled', 'unskilled'],
    wages: [25, 30, 35],
    image: '/assets/hegemony/companies/cap_fish_farm.webp',
  },
  {
    id: 'cap_auto_grain',
    name: 'Automated Grain Farm',
    ownerType: 'capitalist',
    industry: 'agriculture',
    cost: 25,
    produces: 'food',
    baseOutput: 2,
    automated: true,
    slots: [],
    wages: [0, 0, 0],
    image: '/assets/hegemony/companies/cap_automated_grain_farm.webp',
  },
  {
    id: 'cap_auto_dairy',
    name: 'Automated Dairy Farm',
    ownerType: 'capitalist',
    industry: 'agriculture',
    cost: 45,
    produces: 'food',
    baseOutput: 3,
    automated: true,
    slots: [],
    wages: [0, 0, 0],
    image: '/assets/hegemony/companies/cap_automated_dairy_farm.webp',
  },
  {
    id: 'cap_hotel',
    name: 'Hotel',
    ownerType: 'capitalist',
    industry: 'luxury',
    cost: 15,
    produces: 'luxury',
    baseOutput: 7,
    slots: ['luxury', 'unskilled', 'unskilled'],
    wages: [20, 25, 30],
    image: '/assets/hegemony/companies/cap_hotel.webp',
  },
  {
    id: 'cap_fashion',
    name: 'Fashion Company',
    ownerType: 'capitalist',
    industry: 'luxury',
    cost: 8,
    produces: 'luxury',
    baseOutput: 4,
    machineryBonus: 2,
    slots: ['luxury', 'unskilled'],
    wages: [10, 15, 20],
    image: '/assets/hegemony/companies/cap_fashion_company.webp',
  },
  {
    id: 'cap_stadium',
    name: 'Stadium',
    ownerType: 'capitalist',
    industry: 'luxury',
    cost: 20,
    produces: 'luxury',
    baseOutput: 8,
    machineryBonus: 3,
    slots: ['luxury', 'unskilled', 'unskilled'],
    wages: [25, 30, 35],
    image: '/assets/hegemony/companies/cap_stadium.webp',
  },
  {
    id: 'cap_electronics',
    name: 'Electronics Manufacturer',
    ownerType: 'capitalist',
    industry: 'luxury',
    cost: 25,
    produces: 'luxury',
    baseOutput: 3,
    automated: true,
    slots: [],
    wages: [0, 0, 0],
    image: '/assets/hegemony/companies/cap_electronics_manufacturer.webp',
  },
  {
    id: 'cap_car_mfg',
    name: 'Car Manufacturer',
    ownerType: 'capitalist',
    industry: 'luxury',
    cost: 45,
    produces: 'luxury',
    baseOutput: 5,
    automated: true,
    slots: [],
    wages: [0, 0, 0],
    image: '/assets/hegemony/companies/cap_car_manufacturer.webp',
  },
  {
    id: 'cap_hospital',
    name: 'Hospital',
    ownerType: 'capitalist',
    industry: 'healthcare',
    cost: 20,
    produces: 'health',
    baseOutput: 7,
    slots: ['healthcare', 'unskilled'],
    wages: [10, 20, 30],
    image: '/assets/hegemony/companies/cap_hospital.webp',
  },
  {
    id: 'cap_pharma',
    name: 'Pharmaceutical Co.',
    ownerType: 'capitalist',
    industry: 'healthcare',
    cost: 20,
    produces: 'health',
    baseOutput: 8,
    machineryBonus: 3,
    slots: ['healthcare', 'unskilled', 'unskilled'],
    wages: [20, 30, 40],
    image: '/assets/hegemony/companies/cap_pharmaceutical_company.webp',
  },
  {
    id: 'cap_med_village',
    name: 'Medical Village',
    ownerType: 'capitalist',
    industry: 'healthcare',
    cost: 24,
    produces: 'health',
    baseOutput: 9,
    machineryBonus: 2,
    slots: ['healthcare', 'unskilled', 'unskilled'],
    wages: [20, 30, 40],
    image: '/assets/hegemony/companies/cap_medical_village.webp',
  },
  {
    id: 'cap_academy',
    name: 'Academy',
    ownerType: 'capitalist',
    industry: 'education',
    cost: 20,
    produces: 'education',
    baseOutput: 7,
    slots: ['education', 'unskilled'],
    wages: [10, 20, 30],
    image: '/assets/hegemony/companies/cap_academy.webp',
  },
  {
    id: 'cap_tech_inst',
    name: 'Institute of Tech',
    ownerType: 'capitalist',
    industry: 'education',
    cost: 20,
    produces: 'education',
    baseOutput: 8,
    machineryBonus: 3,
    slots: ['education', 'unskilled', 'unskilled'],
    wages: [20, 30, 40],
    image: '/assets/hegemony/companies/cap_institute_of_technology.webp',
  },
  {
    id: 'cap_university',
    name: 'University',
    ownerType: 'capitalist',
    industry: 'education',
    cost: 24,
    produces: 'education',
    baseOutput: 9,
    machineryBonus: 2,
    slots: ['education', 'unskilled', 'unskilled'],
    wages: [20, 30, 40],
    image: '/assets/hegemony/companies/cap_university.webp',
  },
  {
    id: 'cap_radio',
    name: 'Radio Station',
    ownerType: 'capitalist',
    industry: 'media',
    cost: 8,
    produces: 'influence',
    baseOutput: 2,
    slots: ['media', 'unskilled'],
    wages: [10, 15, 20],
    image: '/assets/hegemony/companies/cap_radio_station.webp',
  },
  {
    id: 'cap_publishing',
    name: 'Publishing House',
    ownerType: 'capitalist',
    industry: 'media',
    cost: 12,
    produces: 'influence',
    baseOutput: 3,
    slots: ['media', 'unskilled', 'unskilled'],
    wages: [20, 25, 30],
    image: '/assets/hegemony/companies/cap_publishing_house.webp',
  },
  {
    id: 'cap_lobbying',
    name: 'Lobbying Firm',
    ownerType: 'capitalist',
    industry: 'media',
    cost: 16,
    produces: 'influence',
    baseOutput: 3,
    slots: ['media', 'unskilled'],
    wages: [10, 20, 30],
    image: '/assets/hegemony/companies/cap_lobbying_firm.webp',
  },
  {
    id: 'cap_tv_station',
    name: 'TV Station',
    ownerType: 'capitalist',
    industry: 'media',
    cost: 24,
    produces: 'influence',
    baseOutput: 4,
    slots: ['media', 'unskilled', 'unskilled'],
    wages: [20, 30, 40],
    image: '/assets/hegemony/companies/cap_tv_station.webp',
  },
];

export const MIDDLE_STARTER_COMPANIES: CompanyDef[] = [
  {
    id: 'mid_start_conv_store',
    name: 'Convenience Store',
    ownerType: 'middle',
    industry: 'agriculture',
    cost: 14,
    produces: 'food',
    baseOutput: 2,
    slots: ['agriculture'],
    middleBonusWcSkill: 'unskilled',
    middleBonusOutput: 1,
    wages: [6, 8, 10],
    image: '/assets/hegemony/companies/mid_convenience_store.webp',
    starter: '3p4p',
  },
  {
    id: 'mid_start_doctors',
    name: "Doctor's Office",
    ownerType: 'middle',
    industry: 'healthcare',
    cost: 12,
    produces: 'health',
    baseOutput: 2,
    slots: ['healthcare'],
    middleBonusWcSkill: 'unskilled',
    middleBonusOutput: 2,
    wages: [6, 8, 10],
    image: '/assets/hegemony/companies/mid_doctors_office.webp',
    starter: '3p4p',
  },
];

export const MIDDLE_MARKET_COMPANIES: CompanyDef[] = [
  {
    id: 'mid_organic_farm',
    name: 'Organic Farm',
    ownerType: 'middle',
    industry: 'agriculture',
    cost: 20,
    produces: 'food',
    baseOutput: 2,
    slots: ['agriculture'],
    middleBonusWcSkill: 'agriculture',
    middleBonusOutput: 2,
    wages: [9, 12, 15],
    image: '/assets/hegemony/companies/mid_organic_farm.webp',
  },
  {
    id: 'mid_fast_food',
    name: 'Fast Food Diner',
    ownerType: 'middle',
    industry: 'agriculture',
    cost: 20,
    produces: 'food',
    baseOutput: 3,
    slots: ['agriculture', 'unskilled'],
    wages: [0, 0, 0],
    image: '/assets/hegemony/companies/mid_fast_food_restaurant.webp',
  },
  {
    id: 'mid_game_store',
    name: 'Game Store',
    ownerType: 'middle',
    industry: 'luxury',
    cost: 12,
    produces: 'luxury',
    baseOutput: 2,
    slots: ['luxury'],
    middleBonusWcSkill: 'unskilled',
    middleBonusOutput: 2,
    wages: [6, 8, 10],
    image: '/assets/hegemony/companies/mid_game_store.webp',
  },
  {
    id: 'mid_jewelry',
    name: 'Jewelry Store',
    ownerType: 'middle',
    industry: 'luxury',
    cost: 16,
    produces: 'luxury',
    baseOutput: 4,
    slots: ['luxury', 'unskilled'],
    wages: [0, 0, 0],
    image: '/assets/hegemony/companies/mid_jewelry_store.webp',
  },
  {
    id: 'mid_electronics_store',
    name: 'Electronics Store',
    ownerType: 'middle',
    industry: 'luxury',
    cost: 20,
    produces: 'luxury',
    baseOutput: 2,
    slots: ['luxury'],
    middleBonusWcSkill: 'luxury',
    middleBonusOutput: 4,
    wages: [9, 12, 15],
    image: '/assets/hegemony/companies/mid_electronics_store.webp',
  },
  {
    id: 'mid_pharmacy',
    name: 'Pharmacy',
    ownerType: 'middle',
    industry: 'healthcare',
    cost: 16,
    produces: 'health',
    baseOutput: 4,
    slots: ['healthcare', 'unskilled'],
    wages: [0, 0, 0],
    image: '/assets/hegemony/companies/mid_pharmacy.webp',
  },
  {
    id: 'mid_med_lab',
    name: 'Medical Laboratory',
    ownerType: 'middle',
    industry: 'healthcare',
    cost: 20,
    produces: 'health',
    baseOutput: 2,
    slots: ['healthcare'],
    middleBonusWcSkill: 'healthcare',
    middleBonusOutput: 4,
    wages: [9, 12, 15],
    image: '/assets/hegemony/companies/mid_medical_lab.webp',
  },
  {
    id: 'mid_tutoring',
    name: 'Tutoring Company',
    ownerType: 'middle',
    industry: 'education',
    cost: 12,
    produces: 'education',
    baseOutput: 2,
    slots: ['education'],
    middleBonusWcSkill: 'unskilled',
    middleBonusOutput: 2,
    wages: [6, 8, 10],
    image: '/assets/hegemony/companies/mid_tutoring_company.webp',
  },
  {
    id: 'mid_training',
    name: 'Training Center',
    ownerType: 'middle',
    industry: 'education',
    cost: 16,
    produces: 'education',
    baseOutput: 4,
    slots: ['education', 'unskilled'],
    wages: [0, 0, 0],
    image: '/assets/hegemony/companies/mid_training_center.webp',
  },
  {
    id: 'mid_private_school',
    name: 'Private School',
    ownerType: 'middle',
    industry: 'education',
    cost: 20,
    produces: 'education',
    baseOutput: 2,
    slots: ['education'],
    middleBonusWcSkill: 'education',
    middleBonusOutput: 4,
    wages: [9, 12, 15],
    image: '/assets/hegemony/companies/mid_private_school.webp',
  },
  {
    id: 'mid_newspaper',
    name: 'Local Newspaper',
    ownerType: 'middle',
    industry: 'media',
    cost: 14,
    produces: 'influence',
    baseOutput: 2,
    slots: ['media'],
    middleBonusWcSkill: 'unskilled',
    middleBonusOutput: 1,
    wages: [6, 8, 10],
    image: '/assets/hegemony/companies/mid_local_newspaper.webp',
  },
  {
    id: 'mid_pr_agency',
    name: 'PR Agency',
    ownerType: 'middle',
    industry: 'media',
    cost: 20,
    produces: 'influence',
    baseOutput: 3,
    slots: ['media', 'unskilled'],
    wages: [0, 0, 0],
    image: '/assets/hegemony/companies/mid_pr_agency.webp',
  },
  {
    id: 'mid_regional_radio',
    name: 'Regional Radio',
    ownerType: 'middle',
    industry: 'media',
    cost: 20,
    produces: 'influence',
    baseOutput: 2,
    slots: ['media'],
    middleBonusWcSkill: 'media',
    middleBonusOutput: 2,
    wages: [9, 12, 15],
    image: '/assets/hegemony/companies/mid_regional_radio.webp',
  },
];

export const PUBLIC_SECTOR_COMPANIES_2P: CompanyDef[] = [
  // Row 1 (active under 1C/1B/1A)
  {
    id: 'pub_hosp_1',
    name: 'Public Hospital',
    ownerType: 'state',
    industry: 'healthcare',
    cost: 20,
    produces: 'health',
    baseOutput: 4,
    slots: ['healthcare', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/pub_hospital.webp',
  },
  {
    id: 'pub_univ_1',
    name: 'Public University',
    ownerType: 'state',
    industry: 'education',
    cost: 20,
    produces: 'education',
    baseOutput: 4,
    slots: ['education', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/pub_university.webp',
  },
  {
    id: 'pub_tv_1',
    name: 'Regional TV Station',
    ownerType: 'state',
    industry: 'media',
    cost: 20,
    produces: 'influence',
    baseOutput: 3,
    slots: ['media', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/pub_regional_tv.webp',
  },
  // Row 2 (active under 1B/1A)
  {
    id: 'pub_hosp_2',
    name: 'Public Hospital II',
    ownerType: 'state',
    industry: 'healthcare',
    cost: 20,
    produces: 'health',
    baseOutput: 4,
    slots: ['healthcare', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/pub_hospital.webp',
  },
  {
    id: 'pub_univ_2',
    name: 'Public University II',
    ownerType: 'state',
    industry: 'education',
    cost: 20,
    produces: 'education',
    baseOutput: 4,
    slots: ['education', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/pub_university.webp',
  },
  {
    id: 'pub_tv_2',
    name: 'Regional TV II',
    ownerType: 'state',
    industry: 'media',
    cost: 20,
    produces: 'influence',
    baseOutput: 3,
    slots: ['media', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/pub_regional_tv.webp',
  },
  // Row 3 (active under 1A)
  {
    id: 'pub_hosp_3',
    name: 'Public Hospital III',
    ownerType: 'state',
    industry: 'healthcare',
    cost: 20,
    produces: 'health',
    baseOutput: 4,
    slots: ['healthcare', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/pub_hospital.webp',
  },
  {
    id: 'pub_univ_3',
    name: 'Public University III',
    ownerType: 'state',
    industry: 'education',
    cost: 20,
    produces: 'education',
    baseOutput: 4,
    slots: ['education', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/pub_university.webp',
  },
  {
    id: 'pub_tv_3',
    name: 'Regional TV III',
    ownerType: 'state',
    industry: 'media',
    cost: 20,
    produces: 'influence',
    baseOutput: 3,
    slots: ['media', 'unskilled'],
    wages: [15, 20, 25],
    image: '/assets/hegemony/companies/pub_regional_tv.webp',
  },
];

export const PUBLIC_SECTOR_COMPANIES_3P4P: CompanyDef[] = [
  // Row 1 (3P/4P larger facilities!)
  {
    id: 'pub_univ_hosp_1',
    name: 'University Hospital',
    ownerType: 'state',
    industry: 'healthcare',
    cost: 30,
    produces: 'health',
    baseOutput: 6,
    slots: ['healthcare', 'unskilled', 'unskilled'],
    wages: [25, 30, 35],
    image: '/assets/hegemony/companies/pub_university_hospital.webp',
  },
  {
    id: 'pub_tech_univ_1',
    name: 'Technical University',
    ownerType: 'state',
    industry: 'education',
    cost: 30,
    produces: 'education',
    baseOutput: 6,
    slots: ['education', 'unskilled', 'unskilled'],
    wages: [25, 30, 35],
    image: '/assets/hegemony/companies/pub_technical_university.webp',
  },
  {
    id: 'pub_nat_broadcast_1',
    name: 'National Broadcasting',
    ownerType: 'state',
    industry: 'media',
    cost: 30,
    produces: 'influence',
    baseOutput: 4,
    slots: ['media', 'unskilled', 'unskilled'],
    wages: [25, 30, 35],
    image: '/assets/hegemony/companies/pub_national_broadcasting.webp',
  },
  // Row 2 & 3
  ...PUBLIC_SECTOR_COMPANIES_2P.slice(3),
];

export const COOP_FARM_DEF: CompanyDef = {
  id: 'wc_coop_farm',
  name: 'Cooperative Farm',
  ownerType: 'working',
  industry: 'agriculture',
  cost: 0,
  produces: 'food',
  baseOutput: 2,
  slots: ['unskilled', 'unskilled', 'unskilled'],
  wages: [0, 0, 0],
  image: '/assets/hegemony/companies/coop_farm.webp',
};

// ============================================================================
// EXPORT, BUSINESS DEAL, IMMIGRATION, EVENT & AGENDA DECKS
// ============================================================================

export const EXPORT_DECK_BASE: ExportCard[] = [
  { id: 'exp_1', offers: { food: { qty: 3, payout: 30 }, luxury: { qty: 4, payout: 30 }, health: { qty: 3, payout: 20 }, education: { qty: 2, payout: 15 } } },
  { id: 'exp_2', offers: { food: { qty: 4, payout: 45 }, luxury: { qty: 3, payout: 20 }, health: { qty: 2, payout: 15 }, education: { qty: 3, payout: 20 } } },
  { id: 'exp_3', offers: { food: { qty: 3, payout: 35 }, luxury: { qty: 3, payout: 25 }, health: { qty: 4, payout: 25 }, education: { qty: 3, payout: 20 } } },
  { id: 'exp_4', offers: { food: { qty: 2, payout: 25 }, luxury: { qty: 4, payout: 30 }, health: { qty: 3, payout: 25 }, education: { qty: 3, payout: 20 } } },
  { id: 'exp_5', offers: { food: { qty: 4, payout: 50 }, luxury: { qty: 3, payout: 20 }, health: { qty: 3, payout: 20 }, education: { qty: 2, payout: 15 } } },
  { id: 'exp_6', offers: { food: { qty: 3, payout: 30 }, luxury: { qty: 3, payout: 25 }, health: { qty: 3, payout: 25 }, education: { qty: 4, payout: 25 } } },
  { id: 'exp_7', offers: { food: { qty: 2, payout: 20 }, luxury: { qty: 4, payout: 25 }, health: { qty: 3, payout: 20 }, education: { qty: 3, payout: 25 } } },
  { id: 'exp_8', offers: { food: { qty: 4, payout: 40 }, luxury: { qty: 3, payout: 25 }, health: { qty: 2, payout: 15 }, education: { qty: 3, payout: 20 } } },
];

export const BUSINESS_DEAL_DECK_BASE: BusinessDealCard[] = [
  { id: 'deal_1', name: 'Grain Freighter', cost: 20, goods: { food: 4 }, tariff: 10 },
  { id: 'deal_2', name: 'Consumer Imports', cost: 20, goods: { luxury: 5 }, tariff: 10 },
  { id: 'deal_3', name: 'Mixed Cargo', cost: 25, goods: { food: 3, luxury: 3 }, tariff: 10 },
  { id: 'deal_4', name: 'Bulk Harvest Deal', cost: 30, goods: { food: 6 }, tariff: 15 },
  { id: 'deal_5', name: 'Electronics Shipment', cost: 30, goods: { luxury: 7 }, tariff: 15 },
  { id: 'deal_6', name: 'Medical Supply Contract', cost: 22, goods: { health: 4 }, tariff: 8 },
  { id: 'deal_7', name: 'Global Tech Partnership', cost: 22, goods: { education: 4 }, tariff: 8 },
  { id: 'deal_8', name: 'Continental Trade Pact', cost: 32, goods: { food: 4, luxury: 4 }, tariff: 12 },
];

export const IMMIGRATION_DECK_BASE: ImmigrationCard[] = [
  { id: 'imm_1', workingSkill: 'unskilled', middleSkill: 'education' },
  { id: 'imm_2', workingSkill: 'healthcare', middleSkill: 'unskilled' },
  { id: 'imm_3', workingSkill: 'education', middleSkill: 'unskilled' },
  { id: 'imm_4', workingSkill: 'unskilled', middleSkill: 'luxury' },
  { id: 'imm_5', workingSkill: 'luxury', middleSkill: 'unskilled' },
  { id: 'imm_6', workingSkill: 'unskilled', middleSkill: 'agriculture' },
  { id: 'imm_7', workingSkill: 'agriculture', middleSkill: 'unskilled' },
  { id: 'imm_8', workingSkill: 'unskilled', middleSkill: 'media' },
  { id: 'imm_9', workingSkill: 'media', middleSkill: 'unskilled' },
  { id: 'imm_10', workingSkill: 'unskilled', middleSkill: 'healthcare' },
  { id: 'imm_11', workingSkill: 'agriculture', middleSkill: 'luxury' },
  { id: 'imm_12', workingSkill: 'luxury', middleSkill: 'education' },
];

export const STATE_EVENT_DECK_BASE: StateEventCard[] = [
  {
    id: 'ev_housing',
    title: 'Urban Housing Crunch',
    description: 'Fund emergency municipal housing to reassure workers & middle class.',
    actionCostMoney: 25,
    rewardVp: 3,
    rewardLegitimacy: { working: 1, middle: 1 },
    penaltyLegitimacy: { working: -1, middle: -1 },
  },
  {
    id: 'ev_flu',
    title: 'Seasonal Outbreak',
    description: 'Deploy public Health clinics to contain a winter epidemic.',
    actionCostMoney: 15,
    actionCostGood: { good: 'health', qty: 2 },
    rewardVp: 3,
    rewardLegitimacy: { working: 2 },
    penaltyLegitimacy: { working: -2, middle: -1 },
  },
  {
    id: 'ev_port',
    title: 'Port Infrastructure Upgrade',
    description: 'Modernize maritime terminals to boost commercial confidence.',
    actionCostMoney: 30,
    rewardVp: 3,
    rewardLegitimacy: { capitalist: 2, middle: 1 },
    penaltyLegitimacy: { capitalist: -2 },
  },
  {
    id: 'ev_schools',
    title: 'National Curriculum Reform',
    description: 'Invest in STEM classrooms and vocational grants.',
    actionCostMoney: 20,
    actionCostGood: { good: 'education', qty: 2 },
    rewardVp: 3,
    rewardLegitimacy: { middle: 2, working: 1 },
    penaltyLegitimacy: { middle: -2 },
  },
  {
    id: 'ev_energy',
    title: 'Energy Grid Stabilization',
    description: 'Subsidize grid modernization to prevent industrial blackouts.',
    actionCostMoney: 30,
    rewardVp: 4,
    rewardLegitimacy: { capitalist: 1, working: 1, middle: 1 },
    penaltyLegitimacy: { capitalist: -1, working: -1, middle: -1 },
  },
  {
    id: 'ev_drought',
    title: 'Agricultural Relief Fund',
    description: 'Distribute emergency food reserves and drought subsidies.',
    actionCostMoney: 20,
    rewardVp: 3,
    rewardLegitimacy: { working: 1, capitalist: 1 },
    penaltyLegitimacy: { working: -1, capitalist: -1 },
  },
  {
    id: 'ev_audit',
    title: 'Anti-Corruption Commission',
    description: 'Launch an independent oversight board across ministries.',
    actionCostMoney: 15,
    rewardVp: 2,
    rewardLegitimacy: { working: 1, middle: 1, capitalist: 1 },
    penaltyLegitimacy: { middle: -1, capitalist: -1 },
  },
  {
    id: 'ev_summit',
    title: 'International Economic Summit',
    description: 'Host global delegates to elevate national prestige.',
    actionCostMoney: 25,
    rewardVp: 4,
    rewardLegitimacy: { capitalist: 2 },
    penaltyLegitimacy: { capitalist: -1, middle: -1 },
  },
];

export const POLITICAL_AGENDA_DECK_BASE: PoliticalAgendaCard[] = [
  { id: 'ag_social_dem', title: 'Social Democracy', targets: { fiscal: 'A', healthcare: 'A', education: 'B' } },
  { id: 'ag_centrist', title: 'Pragmatic Center', targets: { labor: 'B', taxation: 'B', foreignTrade: 'B' } },
  { id: 'ag_market_ref', title: 'Market Modernization', targets: { fiscal: 'C', taxation: 'C', foreignTrade: 'C' } },
  { id: 'ag_welfare_pact', title: 'Welfare Consensus', targets: { labor: 'A', healthcare: 'A', taxation: 'A' } },
  { id: 'ag_open_growth', title: 'Open Growth Compact', targets: { education: 'B', foreignTrade: 'C', immigration: 'C' } },
  { id: 'ag_national_ind', title: 'National Industry', targets: { fiscal: 'B', foreignTrade: 'A', immigration: 'A' } },
];

// ============================================================================
// ASYMMETRIC ACTION DECKS (24 rich cards per class — play for Effect OR Basic Action!)
// ============================================================================

function makeDeck(role: RoleId, templates: Array<Omit<HegemonyCard, 'id' | 'role'> & { copies?: number }>): HegemonyCard[] {
  const out: HegemonyCard[] = [];
  let idx = 1;
  for (const t of templates) {
    const copies = t.copies ?? 2;
    for (let c = 0; c < copies; c++) {
      out.push({
        id: `${role}_card_${idx++}`,
        role,
        title: t.title,
        subtitle: t.subtitle,
        effectText: t.effectText,
        effects: t.effects,
      });
    }
  }
  return out;
}

export const WORKING_DECK_BASE: HegemonyCard[] = makeDeck('working', [
  {
    title: 'Grassroots Organizing',
    subtitle: 'Labor Mobilization',
    effectText: 'Add 4 Working cubes to Voting Bag & gain +1 Influence.',
    effects: [
      { kind: 'add_voting_cubes', amount: 4 },
      { kind: 'gain_influence', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Community Pantry',
    subtitle: 'Mutual Aid',
    effectText: 'Gain 2 Food & +10₻ directly for Working Class needs.',
    effects: [
      { kind: 'gain_good', good: 'food', amount: 2 },
      { kind: 'gain_money', amount: 10 },
    ],
    copies: 3,
  },
  {
    title: 'Cooperative Farm Initiative',
    subtitle: 'Worker-Owned Production',
    effectText: 'Build a Cooperative Farm (3 unskilled WC workers -> 2 Food/round) & gain +1 VP.',
    effects: [
      { kind: 'build_coop_farm' },
      { kind: 'gain_vp', amount: 1 },
    ],
    copies: 2,
  },
  {
    title: 'Night School Scholarship',
    subtitle: 'Skill Empowerment',
    effectText: 'Gain 2 Education tokens & +1 Influence.',
    effects: [
      { kind: 'gain_good', good: 'education', amount: 2 },
      { kind: 'gain_influence', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Solidarity Clinic',
    subtitle: 'Public Health Push',
    effectText: 'Gain 2 Health tokens & +1 Prosperity (+VP).',
    effects: [
      { kind: 'gain_good', good: 'health', amount: 2 },
      { kind: 'gain_prosperity', amount: 1 },
    ],
    copies: 2,
  },
  {
    title: 'Wildcat Strike Wave',
    subtitle: 'Industrial Action',
    effectText: 'Place Strike on up to 1 low-wage company & gain +2 Influence.',
    effects: [
      { kind: 'strike_wave' },
      { kind: 'gain_influence', amount: 2 },
    ],
    copies: 2,
  },
  {
    title: 'Union Dues Windfall',
    subtitle: 'Collective Fund',
    effectText: 'Gain +20₻ (plus +5₻ per active Trade Union) & +1 VP.',
    effects: [
      { kind: 'gain_money', amount: 20 },
      { kind: 'gain_vp', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Labor Manifesto',
    subtitle: 'Parliamentary Pressure',
    effectText: 'Gain +2 Influence & add 3 Working cubes to Voting Bag.',
    effects: [
      { kind: 'gain_influence', amount: 2 },
      { kind: 'add_voting_cubes', amount: 3 },
    ],
    copies: 2,
  },
  {
    title: 'Neighborhood Festival',
    subtitle: 'Civic Morale',
    effectText: 'Gain 2 Luxury & +1 Prosperity (+VP).',
    effects: [
      { kind: 'gain_good', good: 'luxury', amount: 2 },
      { kind: 'gain_prosperity', amount: 1 },
    ],
    copies: 2,
  },
  {
    title: 'Apprenticeship Drive',
    subtitle: 'Workforce Growth',
    effectText: 'Gain 1 new Unskilled Working Class Worker & +10₻.',
    effects: [
      { kind: 'spawn_worker', amount: 1 },
      { kind: 'gain_money', amount: 10 },
    ],
    copies: 2,
  },
]);

export const MIDDLE_DECK_BASE: HegemonyCard[] = makeDeck('middle', [
  {
    title: 'Small Business Grant',
    subtitle: 'Entrepreneurial Boost',
    effectText: 'Gain +25₻ & +1 Influence.',
    effects: [
      { kind: 'gain_money', amount: 25 },
      { kind: 'gain_influence', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Artisan Trade Fair',
    subtitle: 'Local Commerce',
    effectText: 'Gain 2 Food, 2 Luxury & +2 VP.',
    effects: [
      { kind: 'gain_good', good: 'food', amount: 2 },
      { kind: 'gain_good', good: 'luxury', amount: 2 },
      { kind: 'gain_vp', amount: 2 },
    ],
    copies: 3,
  },
  {
    title: 'Suburban Wellness Plan',
    subtitle: 'Quality of Life',
    effectText: 'Gain 2 Health & +1 Prosperity (+VP).',
    effects: [
      { kind: 'gain_good', good: 'health', amount: 2 },
      { kind: 'gain_prosperity', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Chamber of Commerce',
    subtitle: 'Civic Influence',
    effectText: 'Add 4 Middle cubes to Voting Bag & gain +2 Influence.',
    effects: [
      { kind: 'add_voting_cubes', amount: 4 },
      { kind: 'gain_influence', amount: 2 },
    ],
    copies: 3,
  },
  {
    title: 'Vocational Certification',
    subtitle: 'Professional Training',
    effectText: 'Gain 2 Education & +1 Prosperity (+VP).',
    effects: [
      { kind: 'gain_good', good: 'education', amount: 2 },
      { kind: 'gain_prosperity', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Family Savings Bond',
    subtitle: 'Financial Stability',
    effectText: 'Gain +20₻ & +2 VP.',
    effects: [
      { kind: 'gain_money', amount: 20 },
      { kind: 'gain_vp', amount: 2 },
    ],
    copies: 3,
  },
  {
    title: 'Local Recruitment',
    subtitle: 'Growing Workforce',
    effectText: 'Gain 1 new Middle Class Worker & +10₻.',
    effects: [
      { kind: 'spawn_worker', amount: 1 },
      { kind: 'gain_money', amount: 10 },
    ],
    copies: 3,
  },
  {
    title: 'Centrist Coalition',
    subtitle: 'Moderate Politics',
    effectText: 'Gain +2 Influence & +15₻.',
    effects: [
      { kind: 'gain_influence', amount: 2 },
      { kind: 'gain_money', amount: 15 },
    ],
    copies: 3,
  },
]);

export const CAPITALIST_DECK_BASE: HegemonyCard[] = makeDeck('capitalist', [
  {
    title: 'Industrial Automation',
    subtitle: 'Machinery Upgrade',
    effectText: 'Install a Machinery token on an eligible company (+output) & gain +1 VP.',
    effects: [
      { kind: 'install_machinery' },
      { kind: 'gain_vp', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Venture Capital Injection',
    subtitle: 'Corporate Financing',
    effectText: 'Gain +35₻ straight to Revenue.',
    effects: [{ kind: 'gain_money', amount: 35 }],
    copies: 3,
  },
  {
    title: 'Think Tank Campaign',
    subtitle: 'Political Lobbying',
    effectText: 'Add 4 Capitalist cubes to Voting Bag & gain +2 Influence.',
    effects: [
      { kind: 'add_voting_cubes', amount: 4 },
      { kind: 'gain_influence', amount: 2 },
    ],
    copies: 3,
  },
  {
    title: 'Supply Chain Efficiency',
    subtitle: 'Logistics Boom',
    effectText: 'Gain 2 Food & 3 Luxury into your storage.',
    effects: [
      { kind: 'gain_good', good: 'food', amount: 2 },
      { kind: 'gain_good', good: 'luxury', amount: 3 },
    ],
    copies: 3,
  },
  {
    title: 'Private Sector Innovation',
    subtitle: 'Healthcare & Tech',
    effectText: 'Gain 3 Health & 3 Education into your storage.',
    effects: [
      { kind: 'gain_good', good: 'health', amount: 3 },
      { kind: 'gain_good', good: 'education', amount: 3 },
    ],
    copies: 3,
  },
  {
    title: 'Offshore Tax Haven',
    subtitle: 'Capital Shield',
    effectText: 'Gain +25₻ directly into Capital & +1 Influence.',
    effects: [
      { kind: 'tax_subsidy', amount: 25 },
      { kind: 'gain_influence', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Quarterly Market Rally',
    subtitle: 'Investor Surge',
    effectText: 'Gain +20₻ Revenue & +2 VP.',
    effects: [
      { kind: 'gain_money', amount: 20 },
      { kind: 'gain_vp', amount: 2 },
    ],
    copies: 3,
  },
  {
    title: 'Corporate Media Blitz',
    subtitle: 'Public Relations',
    effectText: 'Gain +3 Influence & +1 VP.',
    effects: [
      { kind: 'gain_influence', amount: 3 },
      { kind: 'gain_vp', amount: 1 },
    ],
    copies: 3,
  },
]);

export const STATE_DECK_BASE: HegemonyCard[] = makeDeck('state', [
  {
    title: 'Sovereign Treasury Bond',
    subtitle: 'Public Finance',
    effectText: 'Add +35₻ to the State Treasury & gain +1 VP.',
    effects: [
      { kind: 'gain_money', amount: 35 },
      { kind: 'gain_vp', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'National Address',
    subtitle: 'Public Approval',
    effectText: 'Gain +1 Legitimacy with ALL 3 classes & +1 Influence.',
    effects: [
      { kind: 'gain_legitimacy', amount: 1 },
      { kind: 'gain_influence', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Public Services Expansion',
    subtitle: 'Social Infrastructure',
    effectText: 'Stock +3 Health, +3 Education & +2 Influence in Public Services.',
    effects: [{ kind: 'public_investment', amount: 3 }],
    copies: 3,
  },
  {
    title: 'Bipartisan Accord',
    subtitle: 'Coalition Building',
    effectText: 'Gain +2 Influence & +2 VP.',
    effects: [
      { kind: 'gain_influence', amount: 2 },
      { kind: 'gain_vp', amount: 2 },
    ],
    copies: 3,
  },
  {
    title: 'Social Relief Package',
    subtitle: 'Working & Middle Support',
    effectText: 'Gain +2 Working Legitimacy & +1 Middle Legitimacy.',
    effects: [
      { kind: 'gain_legitimacy', targetRole: 'working', amount: 2 },
      { kind: 'gain_legitimacy', targetRole: 'middle', amount: 1 },
    ],
    copies: 3,
  },
  {
    title: 'Business Confidence Summit',
    subtitle: 'Capitalist Outreach',
    effectText: 'Gain +2 Capitalist Legitimacy & +20₻ Treasury.',
    effects: [
      { kind: 'gain_legitimacy', targetRole: 'capitalist', amount: 2 },
      { kind: 'gain_money', amount: 20 },
    ],
    copies: 3,
  },
  {
    title: 'Middle Class Tax Rebate',
    subtitle: 'Suburban Stability',
    effectText: 'Gain +2 Middle Legitimacy & +2 VP.',
    effects: [
      { kind: 'gain_legitimacy', targetRole: 'middle', amount: 2 },
      { kind: 'gain_vp', amount: 2 },
    ],
    copies: 3,
  },
  {
    title: 'Ministry of Information',
    subtitle: 'Media Reach',
    effectText: 'Gain +3 Personal Influence & +15₻ Treasury.',
    effects: [
      { kind: 'gain_influence', amount: 3 },
      { kind: 'gain_money', amount: 15 },
    ],
    copies: 3,
  },
]);
