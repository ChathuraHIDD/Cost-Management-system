// Predefined bill-of-materials lists, transcribed from the office system sheets.
// qty is the default quantity; the engineer ticks what is needed and can change quantities.

export type KitItem = { code: string; qty: number };
export type KitDef = { name: string; description: string; items: KitItem[] };

const one = (codes: string[]): KitItem[] => codes.map((code) => ({ code, qty: 1 }));

export const DEFAULT_KITS: KitDef[] = [
  {
    name: "5 kW system",
    description: "Full material list used for 5 kW systems. Tick the items the job needs.",
    items: one([
      "INVHUA1HY5", "INVHUA3HY5", "INVHUA3HY8", "INVHUA3HY10", "INVHUA3GT12", "INVHUA3GT15", "INVHUA3GT20",
      "INVSOL1GT2", "INVSLX1GT2", "INVSOL1GT5", "INVSOL3GT5", "INVSOL3GT8", "INVSOL3GT10", "INVSOL1HY5", "INVSOL3HY5",
      "INVSOL3HY6", "INVSOL3HY8", "INVSOL3HY10", "SLDYN5KW", "INVSOL3GT20", "GW5KW3",
      "PANJIN435", "PANJIN450", "PANJIN530", "PANJIN540", "PANAE630", "PANJA550",
      "MC4AELIFV", "DCSPDSUN", "DCSPDPHO", "DCMC1000V2P32A", "DCISO1000V2P32A", "DCISO1000V4P32A", "CABDC4B", "CABDC4R",
      "IPBOX12WSE", "IPBOX12W", "DCMCB250V2P125A", "CABDC25B", "CABDC25R", "IPBOX4W", "IPBOX9WSE", "IPBOX2231", "IPBOX4PLOSARATH",
      "ACSPD2P40KA", "ACISO4P40A", "EARTHLINK", "ATS3PT", "MCB2P32A", "MCB2P40ASIM", "MCB2P63ASIM", "Con2p", "INLIG", "INLIGBOX",
      "SCRWN1.5", "RAWPL6", "TAPE", "EARTHROD5", "LUG6MM", "LUG10MM", "FERUL6MM", "FERUL10MM", "CC6MM", "FLEXW1GR", "FLEXW0.5GR",
      "CABTIE12", "BUSBARBOX1P32A", "BUSBARBOX4P63A", "CAB6MMSCBL", "CAB6MMSCBR", "CAB10MMBLORG", "CAB10MMBRORG", "CAB6MMEARTH",
      "ACLAMP", "CAB16MMSCBL", "CAB16MMSCBR", "HEATSLEE10", "HEATSLEE6",
      "PVCPIPE1", "PVCBEND1", "PVCTSOCKET1", "PVCSOCKET1", "PVCELBOW1", "CLIP1",
      "PVCPIPE3.4", "PVCTSOCKET3.4", "PVCBEND3.4", "PVCELBOW3.4", "PVCSOCKET3.4", "CLIP3.4", "CAS2X2", "GUM",
      "PVCPIPE1.2", "CLIP1.2", "PVCBEND1.2", "PVCELBOW1.2", "PVCSOCKET1.2", "PVCSOCKET1.2E", "PVCSOCKET1.2T", "NOLEAK",
      "ALU-S58", "SERCLAMP40", "ANGLECLAMP40", "TCLAMP45", "ASBROOFBASE", "SILICONB", "SILICONW", "PG29", "PG7", "Spr0.5", "TT",
      "NUTBOLT8MM", "CONNCLAMP",
    ]),
  },
  {
    name: "10 kW system",
    description: "GoodWe 10 kW 3-phase LV hybrid with 16 kWh battery, with standard quantities.",
    items: [
      { code: "GW10KW3", qty: 1 }, { code: "GW16BAT", qty: 1 }, { code: "IPBOX4W", qty: 1 }, { code: "IPBOX9WSE", qty: 1 },
      { code: "IPBOX2231", qty: 1 }, { code: "ACSPDSUNT4P40KA", qty: 1 }, { code: "ATS3PT", qty: 1 }, { code: "MCBSUNT4P40ASIM", qty: 2 },
      { code: "INLIG", qty: 3 }, { code: "INLIGBOX", qty: 1 }, { code: "SCRWN1.5", qty: 100 }, { code: "RAWPL6", qty: 100 },
      { code: "TAPE", qty: 4 }, { code: "LUG6MM", qty: 10 }, { code: "FERUL6MM", qty: 10 }, { code: "CC6MM", qty: 30 },
      { code: "CC10MM", qty: 8 }, { code: "FLEXW1GR", qty: 3 }, { code: "FLEXW0.5GR", qty: 3 }, { code: "BUSBARBOX4P63A", qty: 1 },
      { code: "CAB6MMSCBL", qty: 33 }, { code: "CAB6MMSCBR", qty: 33 }, { code: "CAB10MMSCBL", qty: 26 }, { code: "CAB10MMSCBR", qty: 78 },
      { code: "CAB6MMEARTH", qty: 30 }, { code: "HEATSLEE10", qty: 4 }, { code: "HEATSLEE6", qty: 4 }, { code: "CAS2X2", qty: 7 },
      { code: "SILICONW", qty: 1 }, { code: "PG29", qty: 6 }, { code: "PG7", qty: 4 }, { code: "Spr0.5", qty: 1 },
      { code: "TT", qty: 2 }, { code: "NUTBOLT8MM", qty: 14 },
    ],
  },
];

/** Codes are matched loosely (case, spaces, quotes) so "PG 29" finds PG29 and CAS2X2' finds CAS2X2. */
export const normCode = (c: string) => c.toLowerCase().replace(/[\s'"`]/g, "");
