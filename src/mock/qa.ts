import type { Source } from '../services/ai/types';

export interface ScriptedQa {
  id: string;
  label: string;
  sampleQuestion: string;
  matchAny: string[];
  docIds: string[];
  passagesCount: number;
  pagesOverride?: number;
  answer: string;
  sources: Source[];
}

export const SCRIPTED_QAS: ScriptedQa[] = [
  {
    id: 'qa-abuja-rate',
    label: 'Price per kg to Abuja',
    sampleQuestion: 'What is our price per kg to Abuja?',
    matchAny: ['abuja', 'price', 'kg', 'rate card', 'tariff', 'per kg'],
    docIds: ['doc-rates'],
    passagesCount: 2,
    pagesOverride: 4,
    answer:
      'For Lagos to Abuja road haulage, the standard rate is ₦680 per kg for palletised cargo under 500\u00A0kg, and ₦540 per kg for consignments of 500\u00A0kg or more. Every booking carries a ₦45,000 minimum consignment fee. Express 24-hour van runs are billed at ₦920 per kg, excluding port detention.',
    sources: [
      {
        docId: 'doc-rates',
        docName: 'Lagos_Abuja_Rate_Card_2026.xlsx',
        locator: 'row 12',
        excerpt: 'Lagos–Abuja standard palletised: ₦680/kg (<500 kg), ₦540/kg (≥500 kg), min ₦45,000.',
      },
      {
        docId: 'doc-rates',
        docName: 'Lagos_Abuja_Rate_Card_2026.xlsx',
        locator: 'row 15',
        excerpt: 'Express 24h dedicated van Lagos–Abuja: ₦920/kg, fuel surcharge included.',
      },
    ],
  },
  {
    id: 'qa-overtime',
    label: 'Driver overtime rule',
    sampleQuestion: 'What is the driver overtime rule for night runs?',
    matchAny: ['overtime', 'driver', 'night', 'rest stop', 'hours', 'shift', 'allowance'],
    docIds: ['doc-handbook'],
    passagesCount: 2,
    pagesOverride: 6,
    answer:
      'Drivers who exceed 10 driving hours on an interstate run earn 1.5× their base hourly allowance, up to a strict cap of 3 overtime hours. After 13 hours on duty, the driver must take an 8-hour rest stop at an approved depot (Ore, Lokoja, or Mokwa), and Dispatch must log the rest stamp before releasing the return waybill.',
    sources: [
      {
        docId: 'doc-handbook',
        docName: 'Okafor_Driver_Operations_Handbook.pdf',
        locator: 'p. 14',
        excerpt: 'Interstate overtime pays 1.5× base hourly rate after 10h, capped at 3h per duty cycle.',
      },
      {
        docId: 'doc-handbook',
        docName: 'Okafor_Driver_Operations_Handbook.pdf',
        locator: 'p. 15',
        excerpt: 'Mandatory 8h rest at Ore, Lokoja, or Mokwa depot before return waybill sign-off.',
      },
    ],
  },
  {
    id: 'qa-apapa-customs',
    label: 'Apapa customs checklist',
    sampleQuestion: 'What is on our customs checklist for Apapa?',
    matchAny: ['apapa', 'customs', 'checklist', 'paar', 'eto', 'gate-in', 'port clearance'],
    docIds: ['doc-apapa'],
    passagesCount: 2,
    pagesOverride: 5,
    answer:
      'Before a truck enters the Apapa gate queue, Dispatch must verify five documents: the approved Form M, the PAAR certificate, the endorsed Bill of Lading, the Commercial Invoice with packing list, and a confirmed Eto electronic call-up ticket booked at least 24 hours ahead. Missing the Eto window adds a ₦65,000 re-booking delay.',
    sources: [
      {
        docId: 'doc-apapa',
        docName: 'Apapa_Port_Customs_Clearance_Checklist.pdf',
        locator: 'p. 2',
        excerpt: 'Gate-in packet: Form M, PAAR, endorsed Bill of Lading, Commercial Invoice + packing list, Eto ticket.',
      },
      {
        docId: 'doc-apapa',
        docName: 'Apapa_Port_Customs_Clearance_Checklist.pdf',
        locator: 'p. 4',
        excerpt: 'Book Eto call-up 24h ahead; missed slots incur ₦65,000 yard holding and re-slot cost.',
      },
    ],
  },
  {
    id: 'qa-penalty-clause',
    label: 'Contract penalty clause',
    sampleQuestion: 'What is the contract penalty clause for late delivery?',
    matchAny: ['penalty', 'contract', 'clause', 'late', 'deduction', 'grace', 'force majeure'],
    docIds: ['doc-contract'],
    passagesCount: 2,
    pagesOverride: 18,
    answer:
      'Under Clause 14.2 of the Northern Corridor Master Haulage Agreement, deliveries arriving past the 6-hour grace window incur a deduction of 1.5% of the trip fee for each 12-hour block, capped at 10% total. Delays caused by Apapa or Tin Can port gridlock are exempt if Dispatch attaches a stamped terminal gate slip within 24 hours.',
    sources: [
      {
        docId: 'doc-contract',
        docName: 'Northern_Corridor_Master_Haulage_Agreement_2026.pdf',
        locator: 'p. 11',
        excerpt: 'Clause 14.2: 6-hour grace window; 1.5% trip fee deduction per 12h late, capped at 10%.',
      },
      {
        docId: 'doc-contract',
        docName: 'Northern_Corridor_Master_Haulage_Agreement_2026.pdf',
        locator: 'p. 12',
        excerpt: 'Port access delays exempt upon submission of stamped Apapa or Tin Can gate timestamp.',
      },
    ],
  },
  {
    id: 'qa-cross-doc-comparison',
    label: 'Cross-document margin comparison',
    sampleQuestion:
      'Compare our Abuja rates, driver overtime rules, and 2025 corridor report to find where margins dropped',
    matchAny: ['compare', 'comparison', 'margin', 'corridor report', 'across', 'three documents', '84 pages', 'dropped'],
    docIds: ['doc-rates', 'doc-handbook', 'doc-lane-report'],
    passagesCount: 12,
    pagesOverride: 84,
    answer:
      'Across the 2025 corridor report, the driver handbook, and the 2026 rate card, margin compression on Lagos–Abuja runs came from two factors: night-shift overtime triggered on 38% of northbound trips after Lokoja roadworks added 3.4 hours, while the bulk tier above 500\u00A0kg stayed flat at ₦540 per kg. Raising the bulk tier to ₦595 per kg or shifting departure slots to 05:00 recovers roughly 6.2% gross margin per truck.',
    sources: [
      {
        docId: 'doc-lane-report',
        docName: 'West_Africa_Corridor_Freight_Performance_2025.pdf',
        locator: 'p. 34',
        excerpt: 'Lagos–Abuja northbound transit rose +3.4h in Q3–Q4; 38% of trips crossed the 10h duty threshold.',
      },
      {
        docId: 'doc-handbook',
        docName: 'Okafor_Driver_Operations_Handbook.pdf',
        locator: 'p. 14',
        excerpt: 'Overtime triggers at 1.5× hourly base plus 8h rest stop holding cost at Lokoja depot.',
      },
      {
        docId: 'doc-rates',
        docName: 'Lagos_Abuja_Rate_Card_2026.xlsx',
        locator: 'row 12',
        excerpt: 'Bulk pallet tier (≥500 kg) unchanged at ₦540/kg since Q1 2025.',
      },
    ],
  },
  {
    id: 'qa-confidential-audit',
    label: 'Full 68-page confidential audit',
    sampleQuestion: 'Summarise the full 68-page fleet insurance and customs audit schedule',
    matchAny: ['audit', 'insurance', '68-page', '68 page', 'consolidated schedule', 'fleet liability'],
    docIds: ['doc-audit-long'],
    passagesCount: 14,
    pagesOverride: 68,
    answer:
      'Across all 19 trucks in the consolidated audit schedule, cargo-in-transit cover stands at ₦120M per conveyance with a ₦1.5M deductible, and customs bond renewals are due by 15 January 2027.',
    sources: [
      {
        docId: 'doc-audit-long',
        docName:
          'Annual_Fleet_Insurance_And_Customs_Audit_2025_2026_Confidential_Lagos_Apapa_TinCan_Terminal_Consolidated_Schedule.pdf',
        locator: 'p. 4',
        excerpt: 'Fleet policy summary: 19 active prime movers, ₦120M cargo limit, bond renewal 15 Jan 2027.',
      },
    ],
  },
];

export const UNKNOWN_QA_ANSWER =
  'I could not find an answer to that in Okafor Freight’s current files. If you are looking for cold-chain tariffs, cross-border ECOWAS permits, or a specific client quote, upload the latest tariff sheet or customer SLA in Knowledge so I can read it.';

export const SUGGESTED_QUESTIONS: string[] = [
  'What is our price per kg to Abuja?',
  'What is the driver overtime rule for night runs?',
  'Compare our Abuja rates, driver overtime rules, and 2025 corridor report to find where margins dropped',
];
