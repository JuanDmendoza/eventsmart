/** Mensajes para los errores de Supabase al cambiar la contraseña. */
export const passwordErrorMessage = (code?: string) =>
  code === "same_password"
    ? "La contraseña nueva debe ser distinta de la anterior."
    : code === "weak_password"
      ? "Esa contraseña es muy débil: usa más caracteres y mezcla letras, números y símbolos."
      : code === "reauthentication_needed"
        ? "Por seguridad, cierra sesión y usa ¿Olvidaste tu contraseña? para cambiarla."
        : "No se pudo cambiar la contraseña. Intenta de nuevo.";
