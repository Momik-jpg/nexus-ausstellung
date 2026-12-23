// Alle Demos in einer eigenen Datei: Sie lädt neben der 3D-Engine und wächst, ohne diese zu vergrössern.
import type { PROJECTS } from '../data/projects';
import type { Exhibit, ExhibitEnv } from './types';
import { createUMR } from './umr';
import { createFerrum } from './ferrum';
import { createAgentDock } from './agentdock';
import { createOrbit } from './orbit';
import { createServer } from './server';
import { createCountdown } from './countdown';
import { createClassroom } from './classroom';
import { createML } from './ml';
import { createCVP } from './cvp';
import { createBefund } from './befund';
import { createUmbra } from './umbra';

export const FACTORIES: Record<string, (p: typeof PROJECTS[number], env: ExhibitEnv) => Exhibit> = {
  umr: createUMR, ferrum: createFerrum, agentdock: createAgentDock, orbit: createOrbit, server: createServer,
  countdown: createCountdown, classroom: createClassroom, ml: createML, cvp: createCVP, befund: createBefund, umbra: createUmbra
};
