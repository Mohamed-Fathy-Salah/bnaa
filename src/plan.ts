import { generateJson, ScanError } from './gemini';
import type { ID } from './types';

export interface PlanRoom {
  name: string;
  /** suggested room category, '' when unsure */
  categoryId: ID | '';
  length: number;
  width: number;
}

export interface CategoryHint {
  id: ID;
  name: string;
}

const NO_CATEGORY = 'none';

const schema = (categoryIds: ID[]) => ({
  type: 'object',
  required: ['readable', 'rooms'],
  properties: {
    readable: { type: 'boolean', description: 'false if the files are not a floor plan or its dimensions cannot be read' },
    rooms: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'categoryId', 'length', 'width'],
        properties: {
          name: { type: 'string', description: 'room label written on the plan, or a short descriptive name' },
          categoryId: { type: 'string', enum: [...categoryIds, NO_CATEGORY] },
          length: { type: 'number', description: 'longer side in metres' },
          width: { type: 'number', description: 'shorter side in metres' },
        },
      },
    },
  },
});

const instructions = (categories: CategoryHint[]) => `Read this floor plan of a flat and list its rooms with their inner dimensions, for a flat finishing estimate in Egypt.

The plan may be a photo taken at an angle or rotated, hand-drawn or printed, labelled in Arabic, English or both.
- Dimension lines are drawn inside or beside each room with arrows to the walls; their numbers are the room's inner sizes. Use each room's own dimension lines; do not use an overall flat dimension for one room.
- Convert Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩) to normal numbers. Give sizes in metres: convert centimetres (e.g. 366 → 3.66).
- One entry per enclosed space, including small ones such as bathrooms, kitchens, corridors and balconies. Skip wall thickness, shafts and spaces with no dimensions at all.
- Rooms are entered as rectangles. If a room is L-shaped or otherwise not a rectangle, split it into rectangles that together cover its floor without overlapping, and name them "<name> 1", "<name> 2".
- If only one side of a room is dimensioned, estimate the other from the neighbouring dimensions and the drawing's proportions.
- name: the label written in the room (e.g. "Bedroom", "حمام", "ريسبشن"), kept in its language. If there is no label, use the category's name below, numbered when there are several (e.g. "Bedroom 2").
- categoryId: the category below matching the label. With no label, infer it from size, shape and drawn fixtures (toilet, sink, stove), or "none" if unsure.
- If the files are not a floor plan or are unreadable, set readable to false and return no rooms.

Room categories:
${categories.map((c) => `- id "${c.id}": ${c.name}`).join('\n') || '(none)'}`;

export async function scanPlan(files: File[], categories: CategoryHint[]): Promise<PlanRoom[]> {
  // Matching dimension lines to rooms is spatial reasoning, so let the model think it through.
  const out = await generateJson<{ readable: boolean; rooms: PlanRoom[] }>(
    files,
    instructions(categories),
    schema(categories.map((c) => c.id)),
    'HIGH',
  );
  if (!out.readable || !out.rooms?.length) throw new ScanError('unreadable');
  return out.rooms.map((r) => ({ ...r, categoryId: r.categoryId === NO_CATEGORY ? '' : r.categoryId }));
}
