/* =========================================================
   Ciudades de Colombia para los eventos.
   Cada ciudad tiene un nombre oficial: lo que el admin escriba
   ("BOGOTA", "bogotá d.c.", "Cartagena de Indias") se convierte
   a ese nombre, así el filtro del catálogo no repite ciudades.
   ========================================================= */

type City = { name: string; department: string; aliases?: string[] };

/** Capitales de departamento y municipios con eventos frecuentes, por departamento. */
export const COLOMBIA_CITIES: City[] = [
  { name: "Bogotá", department: "Bogotá D.C.", aliases: ["Bogotá D.C.", "Bogota DC", "Santafé de Bogotá", "Santa Fe de Bogotá"] },

  { name: "Leticia", department: "Amazonas" },
  { name: "Medellín", department: "Antioquia" },
  { name: "Bello", department: "Antioquia" },
  { name: "Itagüí", department: "Antioquia", aliases: ["Itagui"] },
  { name: "Envigado", department: "Antioquia" },
  { name: "Sabaneta", department: "Antioquia" },
  { name: "Rionegro", department: "Antioquia" },
  { name: "Guatapé", department: "Antioquia" },
  { name: "Santa Fe de Antioquia", department: "Antioquia" },
  { name: "Apartadó", department: "Antioquia" },
  { name: "Turbo", department: "Antioquia" },
  { name: "Arauca", department: "Arauca" },
  { name: "Barranquilla", department: "Atlántico" },
  { name: "Soledad", department: "Atlántico" },
  { name: "Puerto Colombia", department: "Atlántico" },
  { name: "Cartagena", department: "Bolívar", aliases: ["Cartagena de Indias"] },
  { name: "Magangué", department: "Bolívar" },
  { name: "Mompox", department: "Bolívar", aliases: ["Mompós", "Santa Cruz de Mompox"] },
  { name: "Tunja", department: "Boyacá" },
  { name: "Duitama", department: "Boyacá" },
  { name: "Sogamoso", department: "Boyacá" },
  { name: "Villa de Leyva", department: "Boyacá", aliases: ["Villa de Leiva"] },
  { name: "Paipa", department: "Boyacá" },
  { name: "Manizales", department: "Caldas" },
  { name: "La Dorada", department: "Caldas" },
  { name: "Florencia", department: "Caquetá" },
  { name: "Yopal", department: "Casanare" },
  { name: "Popayán", department: "Cauca" },
  { name: "Valledupar", department: "Cesar" },
  { name: "Aguachica", department: "Cesar" },
  { name: "Quibdó", department: "Chocó" },
  { name: "Montería", department: "Córdoba" },
  { name: "Lorica", department: "Córdoba", aliases: ["Santa Cruz de Lorica"] },
  { name: "Soacha", department: "Cundinamarca" },
  { name: "Chía", department: "Cundinamarca" },
  { name: "Zipaquirá", department: "Cundinamarca" },
  { name: "Facatativá", department: "Cundinamarca" },
  { name: "Fusagasugá", department: "Cundinamarca" },
  { name: "Girardot", department: "Cundinamarca" },
  { name: "Mosquera", department: "Cundinamarca" },
  { name: "Madrid", department: "Cundinamarca" },
  { name: "Cajicá", department: "Cundinamarca" },
  { name: "Inírida", department: "Guainía", aliases: ["Puerto Inírida"] },
  { name: "San José del Guaviare", department: "Guaviare" },
  { name: "Neiva", department: "Huila" },
  { name: "Pitalito", department: "Huila" },
  { name: "Riohacha", department: "La Guajira" },
  { name: "Maicao", department: "La Guajira" },
  { name: "Santa Marta", department: "Magdalena" },
  { name: "Ciénaga", department: "Magdalena" },
  { name: "Villavicencio", department: "Meta" },
  { name: "Pasto", department: "Nariño", aliases: ["San Juan de Pasto"] },
  { name: "Ipiales", department: "Nariño" },
  { name: "Tumaco", department: "Nariño", aliases: ["San Andrés de Tumaco"] },
  { name: "Cúcuta", department: "Norte de Santander", aliases: ["San José de Cúcuta"] },
  { name: "Ocaña", department: "Norte de Santander" },
  { name: "Mocoa", department: "Putumayo" },
  { name: "Armenia", department: "Quindío" },
  { name: "Calarcá", department: "Quindío" },
  { name: "Salento", department: "Quindío" },
  { name: "Pereira", department: "Risaralda" },
  { name: "Dosquebradas", department: "Risaralda" },
  { name: "Santa Rosa de Cabal", department: "Risaralda" },
  { name: "San Andrés", department: "San Andrés y Providencia", aliases: ["San Andrés Isla"] },
  { name: "Bucaramanga", department: "Santander" },
  { name: "Floridablanca", department: "Santander" },
  { name: "Girón", department: "Santander", aliases: ["San Juan de Girón"] },
  { name: "Piedecuesta", department: "Santander" },
  { name: "Barrancabermeja", department: "Santander" },
  { name: "San Gil", department: "Santander" },
  { name: "Barichara", department: "Santander" },
  { name: "Sincelejo", department: "Sucre" },
  { name: "Ibagué", department: "Tolima" },
  { name: "Espinal", department: "Tolima", aliases: ["El Espinal"] },
  { name: "Melgar", department: "Tolima" },
  { name: "Honda", department: "Tolima" },
  { name: "Cali", department: "Valle del Cauca", aliases: ["Santiago de Cali"] },
  { name: "Palmira", department: "Valle del Cauca" },
  { name: "Buenaventura", department: "Valle del Cauca" },
  { name: "Tuluá", department: "Valle del Cauca" },
  { name: "Cartago", department: "Valle del Cauca" },
  { name: "Buga", department: "Valle del Cauca", aliases: ["Guadalajara de Buga"] },
  { name: "Jamundí", department: "Valle del Cauca" },
  { name: "Yumbo", department: "Valle del Cauca" },
  { name: "Mitú", department: "Vaupés" },
  { name: "Puerto Carreño", department: "Vichada" },
];

/** "  BOGOTÁ,  d.c. " → "bogota dc": sin tildes, mayúsculas, puntuación ni espacios de más. */
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const BY_KEY = new Map<string, string>();
for (const c of COLOMBIA_CITIES) {
  for (const variant of [c.name, ...(c.aliases ?? [])]) BY_KEY.set(normalize(variant), c.name);
}

/**
 * Nombre oficial de una ciudad escrita de cualquier forma, o null si no está en el catálogo.
 * Acepta también "Ciudad, Departamento" (lo que muestra la lista de sugerencias).
 */
export function canonicalCity(input: string | null | undefined): string | null {
  if (!input) return null;
  const key = normalize(input);
  return BY_KEY.get(key) ?? BY_KEY.get(normalize(input.split(",")[0])) ?? null;
}
