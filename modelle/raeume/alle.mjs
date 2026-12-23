import * as a from './raeume1.mjs';
import * as b from './raeume2.mjs';
import { DETAILS } from './details.mjs';
import { FEIN } from './feinschliff.mjs';
/** Grundausstattung, danach Kleinteile und Feinschliff */
export const RAEUME = Object.fromEntries(Object.entries({ ...a, ...b }).map(([id, bau]) => [id, () => { const r = bau(); DETAILS[id]?.(r); FEIN[id]?.(r); return r; }]));
