/**
 * Plain-text excerpts for the fictional "Okafor Freight" sample workspace. These are real, searchable
 * text (not scripted answers) so retrieval and models have something to read. The page counts on the
 * sample documents are nominal; these excerpts cover the pages the demo questions touch.
 */
export interface SamplePart {
  locator: string;
  text: string;
}

export const SAMPLE_CORPUS: Record<string, SamplePart[]> = {
  'doc-rates': [
    {
      locator: 'row 12',
      text:
        'Lane: Lagos–Abuja | Service: Standard palletised road haulage | Under 500 kg: ₦680 per kg | 500 kg and over: ₦540 per kg | Minimum consignment fee: ₦45,000 per booking.',
    },
    {
      locator: 'row 15',
      text:
        'Lane: Lagos–Abuja | Service: Express 24-hour dedicated van | Rate: ₦920 per kg, fuel surcharge included | Minimum consignment fee: ₦45,000 per booking.',
    },
    {
      locator: 'row 18',
      text:
        'Lane: Lagos–Ibadan | Service: Standard palletised road haulage | Rate: ₦310 per kg | Minimum consignment fee: ₦22,000 per booking.',
    },
    {
      locator: 'row 24',
      text:
        'Lane: Lagos–Port Harcourt | Service: Standard palletised road haulage | Rate: ₦590 per kg | Full truck (30 tonne): ₦1,850,000 per trip. Bulk pallet tier (500 kg and over) unchanged since Q1 2025.',
    },
  ],
  'doc-handbook': [
    {
      locator: 'p. 14',
      text:
        'Overtime. On interstate runs a driver who exceeds 10 driving hours earns 1.5 times the base hourly allowance for the extra hours, capped at 3 overtime hours per duty cycle. Overtime is approved by Dispatch at waybill sign-off, never after the fact.',
    },
    {
      locator: 'p. 15',
      text:
        'Rest stops. After 13 hours on duty the driver must take an 8-hour rest at an approved depot: Ore, Lokoja, or Mokwa. Night allowance is paid for any run that crosses 10 pm to 5 am. The return waybill is not signed until the rest stop is logged. Depot holding cost at Lokoja applies when a rest stop is triggered.',
    },
    {
      locator: 'p. 22',
      text:
        'Dispatch sign-off. Every trip needs a waybill signed by the driver and by the Dispatch officer on duty. Missing signatures delay payment of the trip allowance until the next pay cycle.',
    },
  ],
  'doc-apapa': [
    {
      locator: 'p. 2',
      text:
        'Gate-in packet for Apapa. Before a truck joins the gate queue, Dispatch verifies five documents: the approved Form M, the PAAR certificate, the endorsed Bill of Lading, the Commercial Invoice with packing list, and a confirmed Eto electronic call-up ticket.',
    },
    {
      locator: 'p. 4',
      text:
        'Eto call-up. Book the Eto call-up at least 24 hours ahead. A missed slot costs ₦65,000 in yard holding and re-slot fees. Keep the stamped gate timestamp: contracts exempt port-access delays only when that stamp is submitted.',
    },
    {
      locator: 'p. 7',
      text:
        'Customs release. Do not release the truck from the terminal until the customs release note is checked against the container number and seal number on the waybill.',
    },
  ],
  'doc-contract': [
    {
      locator: 'p. 11',
      text:
        'Clause 14.2 Late delivery. A delivery arriving after the 6-hour grace window incurs a deduction of 1.5 percent of the trip fee for each full 12-hour block of delay, capped at 10 percent of the trip fee in total.',
    },
    {
      locator: 'p. 12',
      text:
        'Clause 14.3 Port access. Delays caused by gate or terminal congestion at Apapa or Tin Can are exempt from the Clause 14.2 deduction when the Carrier submits the stamped gate timestamp within 48 hours. Force majeure notices must be sent in writing within 24 hours.',
    },
  ],
  'doc-lane-report': [
    {
      locator: 'p. 34',
      text:
        'Lagos–Abuja northbound. Average transit time rose by 3.4 hours across Q3 and Q4 2025 after roadworks near Lokoja. 38 percent of northbound trips crossed the 10-hour duty threshold, which triggers overtime and an 8-hour rest stop.',
    },
    {
      locator: 'p. 36',
      text:
        'Corridor margins. Lagos–Abuja contribution margin fell from 17.2 percent to 12.9 percent over 2025. Fuel variance explains 1.6 points; overtime and rest-stop holding cost explain 2.1 points. Lagos–Ibadan margin was stable at 21 percent.',
    },
  ],
  'doc-audit-long': [
    {
      locator: 'p. 4',
      text:
        'Fleet policy summary. 19 active prime movers. Cargo-in-transit cover is ₦120,000,000 per conveyance with a ₦1,500,000 deductible. Customs bond renewals fall due on 15 January 2027.',
    },
    {
      locator: 'p. 31',
      text:
        'Hull cover. Comprehensive hull cover applies to all 19 prime movers. Claims above ₦5,000,000 require a police report and a survey within 72 hours.',
    },
  ],
};
