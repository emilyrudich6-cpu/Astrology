// The fixed-star catalog: one entry per star with a stable id, so alternate names resolve to the same star.
// Positions are tropical ecliptic longitudes at J2000.0; each chart precesses them to its own birth date at a
// standard 50.29″ a year (an approximation: no proper motion or latitude correction), so orbs are labelled approximate.
export const STAR_CATALOG_VERSION = "vp-stars-2, J2000, precessed 50.29″ a year";
export const PRECESSION_ARCSEC_PER_YEAR = 50.29;

export interface Star { id: string; name: string; lon: number; aliases: string[]; flavour: string }
export const STARS: Star[] = [
  { id: "alpheratz", name: "Alpheratz", lon: 14.30, aliases: [], flavour: "Independence, freedom of movement, a popular spirit" },
  { id: "mirach", name: "Mirach", lon: 30.40, aliases: [], flavour: "Charm, devotion and a talent for beauty" },
  { id: "hamal", name: "Hamal", lon: 37.67, aliases: [], flavour: "Drive and headstrong independence" },
  { id: "menkar", name: "Menkar", lon: 44.32, aliases: [], flavour: "Absorbing the moods of the collective" },
  { id: "algol", name: "Algol", lon: 56.17, aliases: ["Beta Persei", "Demon Star"], flavour: "Intense, primal power; strength from facing fears" },
  { id: "alcyone", name: "Alcyone (Pleiades)", lon: 59.99, aliases: ["Alcyone", "Pleiades", "Eta Tauri"], flavour: "Vision and sensitivity; seeing what others miss" },
  { id: "aldebaran", name: "Aldebaran", lon: 69.79, aliases: ["Alpha Tauri"], flavour: "Royal star: integrity and success through courage" },
  { id: "rigel", name: "Rigel", lon: 76.83, aliases: [], flavour: "Teaching, skill and rising through learning" },
  { id: "bellatrix", name: "Bellatrix", lon: 80.95, aliases: [], flavour: "Quick wits and a fighting spirit" },
  { id: "capella", name: "Capella", lon: 81.85, aliases: [], flavour: "Curiosity, love of learning and new things" },
  { id: "polaris", name: "Polaris", lon: 88.57, aliases: ["North Star", "Pole Star", "Alpha Ursae Minoris"], flavour: "A sense of direction; the guiding light for others" },
  { id: "betelgeuse", name: "Betelgeuse", lon: 88.75, aliases: [], flavour: "Success, honours and lasting achievement" },
  { id: "sirius", name: "Sirius", lon: 104.08, aliases: ["Dog Star", "Alpha Canis Majoris"], flavour: "Brilliance, ambition, a burning drive to shine" },
  { id: "canopus", name: "Canopus", lon: 104.97, aliases: [], flavour: "The navigator: guiding others through unknown waters" },
  { id: "castor", name: "Castor", lon: 110.23, aliases: [], flavour: "A brilliant, versatile mind; storytelling" },
  { id: "pollux", name: "Pollux", lon: 113.22, aliases: [], flavour: "Boldness and a sharp competitive edge" },
  { id: "procyon", name: "Procyon", lon: 115.79, aliases: [], flavour: "Quick rises, quick action, seize the moment" },
  { id: "praesepe", name: "Praesepe", lon: 127.33, aliases: ["Beehive Cluster", "Beehive", "M44"], flavour: "Industry and a busy, creative hive of ideas" },
  { id: "acubens", name: "Acubens", lon: 133.64, aliases: [], flavour: "Protection; a safe place for others" },
  { id: "alphard", name: "Alphard", lon: 147.29, aliases: [], flavour: "Deep emotional wisdom; strong passions" },
  { id: "regulus", name: "Regulus", lon: 149.83, aliases: ["Alpha Leonis", "Cor Leonis"], flavour: "Royal star: fame, leadership, honours; avoid revenge" },
  { id: "zosma", name: "Zosma", lon: 161.32, aliases: [], flavour: "A helper to others; strength through service" },
  { id: "denebola", name: "Denebola", lon: 171.63, aliases: [], flavour: "An independent streak; going against the crowd" },
  { id: "vindemiatrix", name: "Vindemiatrix", lon: 189.93, aliases: [], flavour: "Discerning, critical mind; prone to worry" },
  { id: "porrima", name: "Porrima", lon: 190.14, aliases: ["Gamma Virginis", "Gamma Vir"], flavour: "Refined judgment; a calm, reflective eye for detail" },
  { id: "algorab", name: "Algorab", lon: 193.45, aliases: [], flavour: "Resourcefulness; a strong will, best used generously" },
  { id: "spica", name: "Spica", lon: 203.84, aliases: ["Alpha Virginis", "Azimech"], flavour: "Gifts, talent and protection; brilliance in the arts" },
  { id: "arcturus", name: "Arcturus", lon: 204.23, aliases: [], flavour: "Prosperity by charting your own course" },
  { id: "zubenelgenubi", name: "Zuben Elgenubi", lon: 225.08, aliases: ["Zubenelgenubi", "Zuben el Genubi", "Alpha Librae"], flavour: "Social reform; fairness for the many" },
  { id: "zubeneschamali", name: "Zuben Eschamali", lon: 229.37, aliases: ["Zubeneschamali", "Zuben el Chamali", "Beta Librae"], flavour: "Ambition and lucky breaks after effort" },
  { id: "unukalhai", name: "Unukalhai", lon: 232.08, aliases: ["Unuk al Hai", "Unukalhai", "Alpha Serpentis"], flavour: "Penetrating, piercing presence" },
  { id: "toliman", name: "Toliman (Alpha Centauri)", lon: 239.48, aliases: ["Toliman", "Alpha Centauri", "Rigil Kentaurus", "Rigil Kent"], flavour: "Lofty aims; strong friendships and loyalty" },
  { id: "antares", name: "Antares", lon: 249.76, aliases: ["Alpha Scorpii", "Cor Scorpii"], flavour: "Royal star: intensity, courage, all-or-nothing" },
  { id: "rasalhague", name: "Ras Alhague", lon: 262.45, aliases: ["Rasalhague", "Ras Alhague", "Alpha Ophiuchi"], flavour: "Healing and the urge to make things whole" },
  { id: "vega", name: "Vega", lon: 285.32, aliases: ["Alpha Lyrae", "Wega"], flavour: "Charisma, artistry and magnetic appeal" },
  { id: "altair", name: "Altair", lon: 301.78, aliases: [], flavour: "Boldness, daring and fast ambition" },
  { id: "deneb-algedi", name: "Deneb Algedi", lon: 323.55, aliases: ["Delta Capricorni"], flavour: "Justice and the wisdom of the elder" },
  { id: "fomalhaut", name: "Fomalhaut", lon: 333.86, aliases: ["Alpha Piscis Austrini"], flavour: "Royal star: idealism, dreams and creative vision" },
  { id: "deneb-adige", name: "Deneb Adige", lon: 335.33, aliases: ["Deneb", "Alpha Cygni"], flavour: "Intelligence and a talent for the sciences or arts" },
  { id: "achernar", name: "Achernar", lon: 345.31, aliases: [], flavour: "Success in public life; ideals made real" },
  { id: "markab", name: "Markab", lon: 353.48, aliases: [], flavour: "Spirit and determination; going your own way" },
  { id: "scheat", name: "Scheat", lon: 359.37, aliases: [], flavour: "Independent thinking; ideas ahead of their time" },
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const BY_NAME = new Map<string, Star>();
for (const s of STARS) for (const n of [s.id, s.name, ...s.aliases]) BY_NAME.set(norm(n), s);

/** Any of a star's names (or its id) → the one catalog entry, or null */
export const resolveStar = (name: string): Star | null => BY_NAME.get(norm(name)) ?? null;
