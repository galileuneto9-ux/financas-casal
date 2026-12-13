/** Sem senha padrão e sem senha igual ao CPF. Mínimo de 10 caracteres. */
export function validatePassword(password: string, email?: string): string | null {
  if (typeof password !== "string" || password.length < 10) {
    return "A senha precisa ter pelo menos 10 caracteres.";
  }
  if (password.length > 200) {
    return "A senha é longa demais.";
  }
  if (/^\d{11}$/.test(password)) {
    return "A senha não pode ser um CPF.";
  }
  if (email && password.toLowerCase() === email.trim().toLowerCase()) {
    return "A senha não pode ser igual ao e-mail.";
  }
  return null;
}

export function validateEmail(email: string): string | null {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return "Informe um e-mail válido.";
  if (e.length > 200) return "E-mail longo demais.";
  return null;
}
