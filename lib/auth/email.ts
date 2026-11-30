/** Email canónico: sin espacios en los extremos y en minúsculas (I22). */
export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}
