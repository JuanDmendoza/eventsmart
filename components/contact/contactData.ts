/* =========================================================
   Datos de contacto de ejemplo. Reemplazar por los reales.
   ========================================================= */

export const contactChannels = [
  { id: "email", title: "Correo", value: "soporte@eventsmart.com", note: "Respuesta en menos de 24 h" },
  { id: "phone", title: "Teléfono", value: "+57 601 555 0142", note: "Lun a Vie · 8:00 – 18:00" },
  { id: "whatsapp", title: "WhatsApp", value: "+57 300 555 0187", note: "Atención inmediata en eventos" },
  { id: "office", title: "Oficina", value: "Calle 85 #15-20, Bogotá", note: "Con cita previa" },
] as const;

export const contactTopics = [
  "Problema con mi boleto",
  "Acceso y validación QR",
  "Reembolsos y cambios",
  "Quiero organizar un evento",
  "Otro",
] as const;

export const contactFaq = [
  { q: "¿Qué hago si mi QR no escanea?", a: "Sube el brillo de tu pantalla o muestra tu documento: el personal puede validar tu entrada de forma manual." },
  { q: "¿Puedo transferir mi boleto?", a: "Escríbenos con el código de tu boleto y los datos de la otra persona; lo gestionamos en menos de 24 h." },
  { q: "¿Cuánto tarda un reembolso?", a: "Entre 5 y 10 días hábiles, según tu medio de pago, una vez aprobado." },
];
