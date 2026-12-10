// Projektkatalog: einzige Quelle für 2D-Ansicht, 3D-Panels und Adressen.
// Nur Fakten, die Andrin selbst genannt hat oder die im Code nachweisbar sind.
// Unbestätigte Angaben bleiben `null` und erscheinen öffentlich nicht.

export type Status = 'dev' | 'experiment' | 'concept' | 'open';

/** Art eines Mediums: echte Aufnahme, NEXUS-Rendering oder erklärender Nachbau */
export type MediaKind = 'ingame' | 'screenshot' | 'render' | 'replica';

export interface Media {
  kind: MediaKind;
  /** Pfad relativ zur Website, ohne Schema */
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
  /** Herkunft, z. B. «NEXUS-Rendering des Mod-Modells» */
  origin: string;
  license: string | null;
}

/** Fallstudie. Jedes Feld bleibt `null`, bis Andrin es bestätigt hat. */
export interface CaseStudy {
  task: string | null;
  role: string | null;
  team: string | null;
  decision: string | null;
  result: string | null;
  limits: string | null;
  /** Überprüfbare Belege; nur HTTPS-Adressen */
  evidence: { label: string; url: string }[];
}

export interface Project {
  id: string;
  index: string;
  name: string;
  room: string;
  category: string;
  status: Status;
  /** Technologien des Originalprojekts */
  stack: string[];
  /** Technologien der NEXUS-Demo (nicht des Originalprojekts) */
  demoTech: string[];
  /** Was man im 3D-Raum selbst ausprobieren kann (Bedienelemente der NEXUS-Demo) */
  explore: string;
  /** Stellen im 3D-Raum, die sich aus der Projektansicht direkt ansteuern lassen (Schlüssel versteht das Exponat) */
  points: { key: string; label: string }[];
  summary: string;
  /** owner/repo auf GitHub, falls bekannt */
  repo: string | null;
  /** Hinweis, was an der Demo simuliert oder vereinfacht ist */
  demoNote: string;
  /** Raum ohne Oberlicht (Schattentheater) */
  darkRoom?: boolean;
  /** In der Übersicht als ausgewählte Arbeit hervorheben */
  featured: boolean;
  media: Media[];
  caseStudy: CaseStudy;
}

type ProjectInput = Omit<Project, 'demoTech' | 'explore' | 'points' | 'featured' | 'media' | 'caseStudy'> & Partial<Pick<Project, 'featured' | 'media' | 'caseStudy'>>;

const EMPTY_CASE: CaseStudy = { task: null, role: null, team: null, decision: null, result: null, limits: null, evidence: [] };

/** Was sich im Raum bedienen lässt. Beschreibt die Bedienelemente der NEXUS-Demo, wie sie im Code stehen. */
const EXPLORE: Record<string, string> = {
  umr: 'Das Modell Bild für Bild durchgehen, im Knochenbaum einen Knochen wählen und seine Werte ablesen, das Modell in seine Teile auseinanderziehen und zwei Posen übereinanderlegen. Eine Erklärung in sechs Schritten führt durch Würfel, Knochen, Drehpunkt, Transformationskette, Schlüsselbilder und Vergleich.',
  ferrum: 'Anzahl der Entities wählen und messen: Der Benchmark vergleicht zwei Speicherlayouts auf deinem Gerät.',
  agentdock: 'Aufgaben einreihen und die Verteilung umschalten; der Scheduler ordnet sie den simulierten Agenten zu.',
  orbit: 'Das Minispiel starten und mit Links, Rechts und Feuer spielen.',
  server: 'Dienste ein- und ausschalten; der Planer verteilt sie auf die Serverschränke.',
  countdown: 'Eine Prüfung mit Datum und Zeit eintragen; die Stele zählt bis dahin herunter.',
  classroom: 'Sender hinzufügen oder entfernen und die Sendeleistung verstellen; die Anzeige nennt die abgedeckten Plätze.',
  ml: 'Punkte beider Klassen auf den Tisch setzen, die Merkmale wählen und dem Training zusehen.',
  cvp: 'Objekt wählen, den Schimmer-Shader ein- und ausschalten und die Drehung verstellen.',
  befund: 'Text bearbeiten, Version sichern, mit einer Version vergleichen, wiederherstellen, exportieren und importieren.',
  umbra: 'Die Lampe mit dem Zeiger führen und Helligkeit und Weichheit der Schatten verstellen.',
  wildkamm: 'Eine neue Insel würfeln oder die Testinsel 1337 laden, die Tageszeit wechseln, die Glutmähne umherstreifen oder am Feuer ruhen lassen und dieselbe Insel im Spiel öffnen.'
};

/**
 * Direkt ansteuerbare Stellen. Die Schlüssel müssen zu dem passen, was das Exponat in showPoint() versteht
 * (UMR: die sechs Schritte der Erklärung im Inspektor; Ferrum: Messung starten; Befund: Entwurf und Versionsliste).
 */
const POINTS: Record<string, { key: string; label: string }[]> = {
  umr: [
    { key: 'cubes', label: 'Würfel: das Modell in seine Teile zerlegt' },
    { key: 'bones', label: 'Knochen: was an einem Knochen hängt' },
    { key: 'pivot', label: 'Drehpunkt: wie ein Bein sich dreht' },
    { key: 'chain', label: 'Kette: was ein Knochen von seinen Vorfahren erbt' },
    { key: 'keys', label: 'Schlüsselbilder: eine Animation Bild für Bild' },
    { key: 'compare', label: 'Vergleich: Pose gegen Ruhelage' }
  ],
  ferrum: [
    { key: 'run50k', label: 'Messung mit 50\u2009000 Entities starten' },
    { key: 'run500k', label: 'Messung mit 500\u2009000 Entities starten' }
  ],
  wildkamm: [
    { key: 'nacht', label: 'Die Insel bei Nacht' },
    { key: 'insel1337', label: 'Testinsel 1337 des Spiels' }
  ],
  befund: [
    { key: 'example', label: 'Beispieltext laden und mit der Version vergleichen' },
    { key: 'versions', label: 'Gesicherte Versionen zeigen' }
  ]
};

/** Was die jeweilige NEXUS-Demo technisch nutzt (aus dem Code von NEXUS, nicht aus den Originalprojekten) */
const DEMO_TECH: Record<string, string[]> = {
  umr: ['Three.js', 'Eigener Bedrock/GeckoLib-Loader'],
  ferrum: ['Web Worker', 'Typed Arrays', 'GLSL'],
  agentdock: ['Scheduler in TypeScript', 'GLSL'],
  orbit: ['Canvas 2D', 'Three.js'],
  server: ['First-Fit-Planer', 'InstancedMesh'],
  countdown: ['Canvas 2D', 'localStorage'],
  classroom: ['GLSL-Signalfeld'],
  ml: ['Logistische Regression in TypeScript'],
  cvp: ['InstancedMesh', 'GLSL'],
  befund: ['Web Crypto (SHA-256)', 'IndexedDB'],
  umbra: ['Shadow Mapping in Echtzeit'],
  wildkamm: ['Geländeverfahren aus WILDKAMM', 'InstancedMesh']
};

export const STATUS_LABEL: Record<Status, string> = {
  dev: 'In Entwicklung',
  experiment: 'Experiment',
  concept: 'Konzept',
  open: 'Status offen'
};

const RAW: ProjectInput[] = [
  {
    id: 'umr', index: '01', name: 'Useless Mobs Reworked', room: 'Creature Laboratory',
    category: 'Game Development & 3D Engineering', status: 'dev',
    stack: ['Java', 'Minecraft Forge', 'GeckoLib'],
    summary: 'Minecraft-Mod, die bestehende Kreaturen mit eigenen Modellen, Animationen, Fähigkeiten und KI-Verhalten überarbeitet.',
    repo: 'AleksZyro/UMR-Useless-mobs-reworked-Mod',
    demoNote: 'Zu sehen ist der Corrupted Silverfish aus einem UMR-Arbeitsstand: Geometrie, Textur und GeckoLib-Animationen sind Projektdateien, über einen eigenen Loader in Three.js dargestellt. Sie können vom aktuellen Stand der Mod abweichen; Beleuchtung und Grösse weichen vom Spiel ab.',
    featured: true,
    media: [{
      kind: 'render', src: 'images/umr_silverfish.webp', width: 1120, height: 630,
      alt: 'Corrupted Silverfish aus Useless Mobs Reworked: segmentierter grauer Panzer mit pinken Kristallen und violetten Beinen',
      caption: 'Corrupted Silverfish aus einem UMR-Arbeitsstand. Gerendert in NEXUS (Three.js), keine Aufnahme aus Minecraft.',
      origin: 'NEXUS-Rendering der UMR-Projektdateien (Geometrie V07, Textur V06)', license: null
    }],
    caseStudy: { ...EMPTY_CASE, evidence: [{ label: 'Repository auf GitHub', url: 'https://github.com/AleksZyro/UMR-Useless-mobs-reworked-Mod' }] }
  },
  {
    id: 'ferrum', index: '02', name: 'Project Ferrum', room: 'Performance Core',
    category: 'Systems & Performance Engineering', status: 'experiment',
    stack: ['Rust', 'Java', 'JNI', 'Fabric', 'NeoForge'],
    summary: 'Experimentelles Projekt, das Minecraft Java mit nativen Rust-Komponenten beschleunigen soll.',
    repo: null,
    demoNote: 'Der Benchmark misst auf deinem Gerät zwei Datenlayouts in JavaScript (Web Worker). Das sind keine Ferrum-Messwerte, und Rust/WASM ist in dieser Version noch nicht eingebaut.'
  },
  {
    id: 'agentdock', index: '03', name: 'AgentDock', room: 'Intelligence Network',
    category: 'AI Infrastructure', status: 'concept',
    stack: ['Coding-Agenten', 'GitHub'],
    summary: 'Plattformkonzept, über das mehrere Coding-Agenten zusammenarbeiten: Projektverwaltung, Aufgabenverteilung und GitHub-Integration.',
    repo: null,
    demoNote: 'Der Scheduler läuft echt im Browser, die Agenten und Aufgaben sind simuliert.'
  },
  {
    id: 'orbit', index: '04', name: 'Orbit Defender', room: 'Arcade Chamber',
    category: 'Game Development', status: 'open',
    stack: ['C#', 'MonoGame'],
    summary: '2D-Arcadespiel in C# mit MonoGame, steigender Schwierigkeit und lokal gespeicherten Highscores.',
    repo: 'Momik-jpg/orbit-defender-monogame',
    demoNote: 'Das spielbare Minispiel ist eine Hommage für NEXUS, nicht das C#-Original.'
  },
  {
    id: 'server', index: '05', name: 'ASA & AI Home Server', room: 'Infrastructure Room',
    category: 'Infrastructure & DevOps', status: 'concept',
    stack: ['Docker', 'Linux', 'Lokale KI'],
    summary: 'Geplanter eigener Server für Gameserver, Container, Datenbanken, Netzwerkdienste und lokale KI-Modelle.',
    repo: null,
    demoNote: 'Die Planung der Dienste läuft im Browser. Es gibt keine Verbindung zu echter Hardware.'
  },
  {
    id: 'countdown', index: '06', name: 'Prüfungs-Countdown', room: 'Time Monolith',
    category: 'Mobile Development', status: 'open',
    stack: ['Android'],
    summary: 'Android-App für Prüfungen, Stundenplan, Erinnerungen und Widgets.',
    repo: 'Momik-jpg/TestColdown',
    demoNote: 'Der Countdown funktioniert wirklich und speichert lokal in deinem Browser. Er ist ein Web-Nachbau der Idee, nicht die Android-App.'
  },
  {
    id: 'classroom', index: '07', name: 'Classroom Internet', room: 'Signal Field',
    category: 'Hackathon & Software Development', status: 'open',
    stack: ['Webentwicklung'],
    summary: 'Softwareprojekt aus einem Hackathon.',
    repo: null,
    demoNote: 'Das Signalfeld ist ein stark vereinfachtes Modell und keine echte Funkplanung. Details zum Hackathon-Projekt sind hier nicht hinterlegt.'
  },
  {
    id: 'ml', index: '08', name: 'LB259 Machine Learning', room: 'Learning Table',
    category: 'Artificial Intelligence', status: 'open',
    stack: ['Python', 'Jupyter', 'scikit-learn'],
    summary: 'Schulprojekt zur Frage, wie gut sich jährliche CO₂-Emissionen aus Bevölkerungs-, Wirtschafts- und Energiedaten abschätzen lassen.',
    repo: 'Momik-jpg/LB259',
    demoNote: 'Die logistische Regression trainiert wirklich im Browser auf deinen Punkten. Das LB259-Modell selbst ist nicht enthalten.'
  },
  {
    id: 'cvp', index: '09', name: 'Create Vanilla Plus', room: 'Armory',
    category: 'Game Development', status: 'open',
    stack: ['Minecraft', 'Modding'],
    summary: 'Minecraft-Modding-Projekt mit neuen Waffen, Rüstungen, Bossbelohnungen und Mod-Integrationen.',
    repo: null,
    demoNote: 'Die Objekte sind generische Beispiele im Voxel-Stil, keine Assets aus der Mod.'
  },
  {
    id: 'befund', index: '10', name: 'Befund', room: 'Version Vault',
    category: 'Full-Stack Web Development', status: 'open',
    stack: ['Firebase', 'GitHub'],
    summary: 'Entwicklerportfolio mit privater, versionierter Sicherung und Wiederherstellung von Projektinhalten.',
    repo: null,
    demoNote: 'Versionen werden hier lokal im Browser gespeichert (IndexedDB, SHA-256 als Prüfsumme). Es gibt keine Verbindung zu Firebase.'
  },
  {
    id: 'umbra', index: '11', name: 'Umbra', room: 'Shadow Theatre',
    category: 'Interactive Web & Gaming', status: 'open',
    stack: ['Webtechnologien'],
    summary: 'Eigenständiges Browser-Gaming-Studio.',
    repo: null,
    demoNote: 'Das Schattentheater ist eine Echtzeit-Demo für NEXUS, kein Spiel von Umbra.',
    darkRoom: true
  },
  {
    id: 'wildkamm', index: '12', name: 'WILDKAMM', room: 'Island Diorama',
    category: 'Game Development', status: 'dev',
    stack: ['TypeScript', 'Three.js', 'Vite'],
    summary: 'Survival-Crafting-Spiel im Browser: prozedurale Insel mit sechs Biomen, sammeln, fertigen, bauen und Tiere zähmen.',
    repo: null,
    caseStudy: { task: null, role: null, team: null, decision: null, result: null, limits: null, evidence: [{ label: 'WILDKAMM im Browser spielen', url: 'https://wildkamm.vercel.app/' }] },
    demoNote: 'Die Insel entsteht mit demselben Geländeverfahren wie im Spiel, stark verkleinert. Basis, Glutmähne und Tageszeit sind ein Modell für NEXUS, nicht das Spiel selbst.'
  }
];

/**
 * Aufnahmen der Räume aus der laufenden 3D-Ausstellung (Stufe Hoch, 2. Dezember 2026; WILDKAMM am 10. Dezember 2026, Software-Grafik in der Cloud).
 * Sie zeigen die NEXUS-Demo im Raum, nicht das Originalprojekt; so sind sie auch beschriftet.
 */
const ROOM_ALT: Record<string, string> = {
  ferrum: 'Raum Performance Core: flacher Sockel mit einer kupferfarbenen Chipfläche, daneben Pflanzkübel und die Infotafel zu Project Ferrum',
  agentdock: 'Raum Intelligence Network: fünf hohe Glasstelen im Halbkreis um eine schwarze Säule auf blauem Teppich',
  orbit: 'Raum Arcade Chamber: grosse Leinwand mit dem Titel Orbit Defender, davor ein Pult mit Steuerknüppel und zwei Spielautomaten in violettem Licht',
  server: 'Raum Infrastructure Room: drei schwarze Serverschränke auf einem Doppelboden unter einer Kabeltrasse',
  countdown: 'Raum Time Monolith: dunkle Stele mit der Anzeige «Keine Prüfung», dahinter ein Kalenderraster an der Wand',
  classroom: 'Raum Signal Field von oben: Schulpulte mit Laptops auf einem Boden mit kreisförmigen Signalwellen um einen Sender in der Mitte',
  ml: 'Raum Learning Table: Tisch mit blauer Fläche, darauf weisse und orange Punkte und eine kreisförmige Trennlinie',
  cvp: 'Raum Armory: drei Sockel mit Voxel-Objekten (Klinge, Rüstung und ein Pokal als Bossbelohnung) vor einer hellen Wand',
  befund: 'Raum Version Vault: Eichenschubladen an der Rückwand, davor ein schwarzes Gestell und die Infotafel',
  umbra: 'Raum Shadow Theatre: drei schwarze Figuren (Baum, Mensch, Torbogen) werfen Schatten auf eine helle Wand, davor eine Lampe',
  wildkamm: 'Raum Island Diorama: runder Sockel mit einem Inselmodell aus Wald, Wiesen und verschneitem Grat in blauem Wasser, davor eine kleine Hütte, an der Wand das Schild WILDKAMM, Insel 1337'
};
function roomMedia(id: string, room: string): Media[] {
  const alt = ROOM_ALT[id];
  return alt ? [{
    kind: 'render', src: `images/room_${id}.webp`, width: 1120, height: 630, alt,
    caption: `Raum «${room}» in der 3D-Ausstellung. Zu sehen ist die NEXUS-Demo, nicht das Originalprojekt.`,
    origin: 'Aufnahme aus der NEXUS-3D-Ausstellung, Stufe Hoch', license: null
  }] : [];
}

export const PROJECTS: Project[] = RAW.map((p) => ({
  ...p,
  demoTech: DEMO_TECH[p.id] ?? [],
  explore: EXPLORE[p.id] ?? '',
  points: POINTS[p.id] ?? [],
  featured: p.featured ?? false,
  media: p.media ?? roomMedia(p.id, p.room),
  caseStudy: p.caseStudy ?? EMPTY_CASE
}));
