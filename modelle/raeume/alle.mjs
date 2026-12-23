import * as a from './raeume1.mjs';
import * as b from './raeume2.mjs';
import { DETAILS } from './details.mjs';
/** Grundausstattung und danach die Kleinteile */
export const RAEUME = Object.fromEntries(Object.entries({ ...a, ...b }).map(([id, bau]) => [id, () => { const r = bau(); DETAILS[id]?.(r); return r; }]));
