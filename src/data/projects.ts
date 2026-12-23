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
  umr: 'Eine von acht Kreaturen wählen, das Modell Bild für Bild durchgehen, im Knochenbaum einen Knochen wählen und seine Werte ablesen, das Modell in seine Teile auseinanderziehen und zwei Posen übereinanderlegen. Eine Erklärung in sechs Schritten führt durch Würfel, Knochen, Drehpunkt, Transformationskette, Schlüsselbilder und Vergleich.',
  ferrum: 'Anzahl der Entities wählen und messen: Der Benchmark vergleicht zwei Speicherlayouts auf deinem Gerät.',
  agentdock: 'Den Agenten Fragen stellen, die Freigabe erteilen oder widerrufen und die Verteilung umschalten.',
  orbit: 'Orbit Defender spielen: in vier Richtungen fliegen, Asteroiden abschiessen, keinen durchlassen und in die Bestenliste kommen.',
  server: 'Änderungen am ARK-Server einspielen, eine alte Datei hochladen und Dienste verteilen.',
  countdown: 'Eine Prüfung mit Datum und Zeit eintragen; das Handy zeigt sie wie die App, hell oder dunkel.',
  classroom: 'Das Internet je Schulzimmer ein- und ausschalten oder die Uhr vorstellen: Dann schaltet der Zeitplan, und das Audit-Log schreibt mit.',
  ml: 'In drei Schritten sehen, wie das Modell schätzt. In der Fachansicht einen Entscheidungsbaum wachsen lassen oder die lineare Regression wählen und den Fehler bei unbekannten Ländern ablesen.',
  cvp: 'Fahrzeuge auf die Drehbühne holen, Geräte anhängen, lenken und umfärben. Dazu Waffen und Rüstungen wechseln.',
  befund: 'Text bearbeiten, Version sichern, mit einer Version vergleichen, wiederherstellen, exportieren und importieren.',
  umbra: 'Die Lampe mit dem Zeiger führen und Helligkeit und Weichheit der Schatten verstellen.'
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
  befund: [
    { key: 'example', label: 'Beispieltext laden und mit der Version vergleichen' },
    { key: 'versions', label: 'Gesicherte Versionen zeigen' }
  ]
};

/** Was die jeweilige NEXUS-Demo technisch nutzt (aus dem Code von NEXUS, nicht aus den Originalprojekten) */
const DEMO_TECH: Record<string, string[]> = {
  umr: ['Three.js', 'Eigener Bedrock/GeckoLib-Loader'],
  ferrum: ['Web Worker', 'Typed Arrays', 'GLSL'],
  agentdock: ['Scheduler in TypeScript', 'Canvas 2D', 'GLSL'],
  orbit: ['Canvas 2D', 'Three.js'],
  server: ['INI-Prüfung in TypeScript', 'First-Fit-Planer', 'Canvas 2D'],
  countdown: ['Canvas 2D', 'localStorage'],
  classroom: ['Canvas 2D', 'InstancedMesh'],
  ml: ['Regressionsbaum in TypeScript', 'InstancedMesh'],
  cvp: ['Fahrzeugmodelle aus dem Java-Code der Mod', 'Three.js'],
  befund: ['Web Crypto (SHA-256)', 'IndexedDB'],
  umbra: ['Shadow Mapping in Echtzeit']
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
    demoNote: 'Zu sehen sind acht Kreaturen der Mod, in echter Grösse und mit dem Licht des Spiels: Geometrie, Texturen und GeckoLib-Animationen sind Projektdateien (Stand 17. Dezember 2026), dargestellt über einen eigenen Loader in Three.js. Die Bodenblöcke sind eigene Zeichnungen.',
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
    category: 'AI Infrastructure', status: 'dev',
    stack: ['Electron', 'JavaScript', 'Matrix', 'Codex'],
    summary: 'Windows-App für Chats, in denen auch Coding-Agenten antworten: verschlüsselt über Matrix und nur mit befristeter Freigabe.',
    repo: null,
    demoNote: 'Der Bildschirm ist der App nachgebaut. Freigabe und Verteilung laufen im Browser, Agenten und Chats sind erfunden.'
  },
  {
    id: 'orbit', index: '04', name: 'Orbit Defender', room: 'Arcade Chamber',
    category: 'Game Development', status: 'open',
    stack: ['C#', 'MonoGame'],
    summary: '2D-Arcadespiel in C# mit MonoGame, steigender Schwierigkeit und lokal gespeicherten Highscores.',
    repo: 'Momik-jpg/orbit-defender-monogame',
    demoNote: 'Spielbarer Nachbau für den Browser: Regeln, Masse und Farben sind aus dem C#-Original übertragen, die Schrift ist grösser. Die Bestenliste liegt nur in deinem Browser.'
  },
  {
    id: 'server', index: '05', name: 'ASA & AI Home Server', room: 'Infrastructure Room',
    category: 'Infrastructure & DevOps', status: 'concept',
    stack: ['ARK: Survival Ascended', 'Python', 'Docker', 'Linux'],
    summary: 'Gemieteter ARK-Server mit eigenen Werkzeugen für sichere Änderungen. Geplant ist ein eigener Server, auch für lokale KI-Modelle.',
    repo: null,
    demoNote: 'Die Einstellungen stammen gekürzt vom ARK-Server, die Serverschränke sind geplant. Es gibt keine Verbindung zu echter Hardware.'
  },
  {
    id: 'countdown', index: '06', name: 'Prüfungs-Countdown', room: 'Time Monolith',
    category: 'Mobile Development', status: 'open',
    stack: ['Kotlin', 'Jetpack Compose', 'Android'],
    summary: 'Android-App für Prüfungen, Stundenplan, Erinnerungen und Widgets.',
    repo: 'Momik-jpg/TestColdown',
    demoNote: 'Der Countdown funktioniert wirklich und speichert lokal in deinem Browser. Das Handy zeigt vier Ansichten der App als Nachbau, nicht die Android-App selbst. Ohne eigene Prüfungen stehen dort erfundene Beispiele.'
  },
  {
    id: 'classroom', index: '07', name: 'Classroom Internet', room: 'Control Room',
    category: 'Hackathon & Software Development', status: 'open',
    stack: ['Python', 'FastAPI', 'SQLAlchemy', 'Docker'],
    summary: 'Hackathon-Prototyp, mit dem Lehrpersonen das Internet je Schulzimmer ein- und ausschalten, von Hand oder nach Zeitplan.',
    repo: null,
    demoNote: 'Übersicht, Zimmeransicht und Audit-Log sind nachgebaut, Zimmer und Zeiten sind Beispieldaten. Es wird kein echtes Netzwerk gesteuert.'
  },
  {
    id: 'ml', index: '08', name: 'LB259 Machine Learning', room: 'Learning Table',
    category: 'Artificial Intelligence', status: 'open',
    stack: ['Python', 'Jupyter', 'scikit-learn'],
    summary: 'Schulprojekt zur Frage, wie gut sich jährliche CO₂-Emissionen aus Bevölkerungs-, Wirtschafts- und Energiedaten abschätzen lassen.',
    repo: 'Momik-jpg/LB259',
    demoNote: 'Drei Schritte erklären die Frage, danach folgt die Fachansicht. Baum und lineare Regression trainieren wirklich im Browser, auf den 1000 Datenzeilen des Projekts; die Fachansicht nutzt zwei statt vier Merkmale. Daten: Our World in Data, CC BY.'
  },
  {
    id: 'cvp', index: '09', name: 'Create Vanilla Plus', room: 'Armory',
    category: 'Game Development', status: 'dev',
    stack: ['Minecraft 1.21.1', 'NeoForge', 'Java', 'Create'],
    summary: 'Minecraft-Modpack rund um Create mit eigener Mod: fahrbare Traktoren mit Anbaugeräten und Anhängern.',
    repo: null,
    demoNote: 'Die Fahrzeuge stammen verkleinert aus der eigenen Mod. Waffen, Rüstungen und Trophäe sind Originalmodelle aus der Mod UMR.'
  },
  {
    id: 'befund', index: '10', name: 'Befund', room: 'Version Vault',
    category: 'Full-Stack Web Development', status: 'open',
    stack: ['Firebase', 'GitHub'],
    summary: 'Entwicklerportfolio mit privater, versionierter Sicherung und Wiederherstellung von Projektinhalten.',
    repo: null,
    demoNote: 'Das Versionsarchiv ist nachgebaut. Deine Versionen werden lokal im Browser gespeichert (IndexedDB, SHA-256 als Prüfsumme), die drei Beispiele nie. Es gibt keine Verbindung zu Firebase.'
  },
  {
    id: 'umbra', index: '11', name: 'Umbra', room: 'Shadow Theatre',
    category: 'Interactive Web & Gaming', status: 'open',
    stack: ['Webtechnologien'],
    summary: 'Eigenständiges Browser-Gaming-Studio.',
    repo: null,
    demoNote: 'Das Schattentheater ist eine Echtzeit-Demo für NEXUS, kein Spiel von Umbra.',
    darkRoom: true
  }
];

/**
 * Aufnahmen der Räume aus der laufenden 3D-Ausstellung (Stufe Ultra, 23. Dezember 2026).
 * Sie zeigen die NEXUS-Demo im Raum, nicht das Originalprojekt; so sind sie auch beschriftet.
 */
const ROOM_ALT: Record<string, string> = {
  ferrum: 'Raum Performance Core: grosser Prozessorkühler mit Kupferrohren auf einer grünen Platine, daneben die Infotafel',
  agentdock: 'Raum Intelligence Network: fünf weisse Roboter um eine Säule mit Glaskugel, dahinter ein Bildschirm mit der App AgentDock',
  orbit: 'Raum Arcade Chamber: grosse Leinwand mit einer laufenden Runde Orbit Defender, davor ein Pult mit Steuerknüppel und zwei Spielautomaten in blauem Licht',
  server: 'Raum Infrastructure Room: drei bestückte Serverschränke, darüber ein Bildschirm mit der Konfiguration des ARK-Servers',
  countdown: 'Raum Time Monolith: übergrosses Handy mit der App Prüfungen, links eine Standuhr mit offenen Zahnrädern, rechts ein Wandkalender',
  classroom: 'Raum Control Room: drei Schulzimmer mit Pulten und Laptops, das linke rot und ohne Internet, an der Wand das Dashboard Classroom Control',
  ml: 'Raum Learning Table: Tisch mit einer Kugel je Land, angeschrieben von Afghanistan bis Österreich, an der Wand die Frage «Wie viel CO₂ stösst ein Land aus?»',
  cvp: 'Raum Armory: Traktor auf einer runden Drehbühne, rechts eine weiss-goldene Rüstung und ein Pokal, an der Wand vier Waffen',
  befund: 'Raum Version Vault: runde Tresortür mit Handrad neben Eichenschubladen, davor ein Gestell mit Glasplatten und dem Bildschirm Versionsarchiv',
  umbra: 'Raum Shadow Theatre: drei schwarze Figuren (Baum, Tänzerin, gotischer Bogen) werfen Schatten auf eine helle Wand'
};
function roomMedia(id: string, room: string): Media[] {
  const alt = ROOM_ALT[id];
  return alt ? [{
    kind: 'render', src: `images/room_${id}.webp`, width: 1120, height: 630, alt,
    caption: `Raum «${room}» in der 3D-Ausstellung. Zu sehen ist die NEXUS-Demo, nicht das Originalprojekt.`,
    origin: 'Aufnahme aus der NEXUS-3D-Ausstellung, Stufe Ultra', license: null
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
