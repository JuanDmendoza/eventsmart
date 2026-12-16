/* =========================================================
   Datos de contacto de ejemplo. Reemplazar por los reales.
   Títulos y notas de cada canal, y las preguntas frecuentes:
   t.contact (lib/i18n/dictionaries).
   ========================================================= */

export const contactChannels = [
  { id: "email", value: "soporte@eventsmart.com" },
  { id: "phone", value: "+57 601 555 0142" },
  { id: "whatsapp", value: "+57 300 555 0187" },
  { id: "office", value: "Calle 85 #15-20, Bogotá" },
] as const;

/**
 * Motivos del formulario de contacto. Se guardan tal cual (en español) en contact_messages.topic,
 * que es como los ve el panel de admin; la parte pública los traduce con t.contact.topics.
 */
export const contactTopics = [
  "Problema con mi boleto",
  "Acceso y validación QR",
  "Reembolsos y cambios",
  "Quiero organizar un evento",
  "Otro",
] as const;
