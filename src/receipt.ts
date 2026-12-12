import { generateJson, ScanError } from './gemini';
import type { ID } from './types';

export type CostKind = 'material' | 'worker';

export interface ReceiptLine {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
  kind: CostKind;
  /** suggested flat step, '' when unsure */
  stepId: ID | '';
}

export interface ReceiptResult {
  vendor: string;
  date: string;
  total: number;
  lines: ReceiptLine[];
}

export interface StepHint {
  id: ID;
  name: string;
  materials: string[];
}

const NO_STEP = 'none';

const schema = (stepIds: ID[]) => ({
  type: 'object',
  required: ['readable', 'vendor', 'date', 'total', 'lines'],
  properties: {
    readable: { type: 'boolean', description: 'false if the files are not a receipt/invoice or cannot be read' },
    vendor: { type: 'string', description: 'shop or supplier name, "" if not shown' },
    date: { type: 'string', description: 'receipt date as yyyy-mm-dd, "" if not shown' },
    total: { type: 'number', description: 'grand total printed on the receipt, 0 if not shown' },
    lines: {
      type: 'array',
      items: {
        type: 'object',
        required: ['description', 'quantity', 'unitPrice', 'total', 'kind', 'stepId'],
        properties: {
          description: { type: 'string' },
          quantity: { type: 'number', description: '0 if not shown' },
          unitPrice: { type: 'number', description: '0 if not shown' },
          total: { type: 'number', description: 'amount paid for this line; negative for discounts' },
          kind: { type: 'string', enum: ['material', 'worker'] },
          stepId: { type: 'string', enum: [...stepIds, NO_STEP] },
        },
      },
    },
  },
});

const instructions = (steps: StepHint[], currency: string) => `Extract the line items from this receipt or invoice for a flat finishing project in Egypt.

The receipt may be printed or handwritten, in Arabic, English or both, and may span several photos or pages: treat all files as one receipt.
- Convert Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩) to normal numbers. Amounts are in ${currency || 'the local currency'}.
- One entry per purchased item or service. If a line shows only quantity and unit price, compute its total; if it shows only a total, set unit price and quantity to 0 unless they are obvious.
- Include delivery, transport and loading charges as their own lines, and discounts as negative totals. Do not add a line for the grand total, subtotals or taxes already included in the line amounts; add tax as its own line only when it is charged on top.
- kind is "worker" for labour or workmanship (مصنعية, أجرة, عمالة, تركيب) and "material" for everything else, including delivery.
- stepId: the id of the finishing step below this line most likely belongs to, or "none" if none fits or you are unsure.
- Keep descriptions short, in the receipt's language.
- If the files are not a receipt or are unreadable, set readable to false and return no lines.

Steps of this flat:
${steps.map((s) => `- id "${s.id}": ${s.name}${s.materials.length ? ` (materials: ${s.materials.join(', ')})` : ''}`).join('\n') || '(none)'}`;

export async function scanReceipt(files: File[], steps: StepHint[], currency: string): Promise<ReceiptResult> {
  const out = await generateJson<ReceiptResult & { readable: boolean }>(files, instructions(steps, currency), schema(steps.map((s) => s.id)));
  if (!out.readable || !out.lines?.length) throw new ScanError('unreadable');
  return {
    vendor: out.vendor,
    date: out.date,
    total: out.total,
    lines: out.lines.map((l) => ({ ...l, stepId: l.stepId === NO_STEP ? '' : l.stepId })),
  };
}
