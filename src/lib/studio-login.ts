const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,39}$/;
const usernameDomain = "@contas.studioemdia.invalid";

export function loginAddress(identifier: string) {
  const value = identifier.trim();
  if (value.includes("@")) return value;
  const username = value.toLowerCase();
  return usernamePattern.test(username) ? username + usernameDomain : null;
}

export function displayLoginName(email?: string) {
  if (!email) return "Conta do studio";
  return email.endsWith(usernameDomain) ? email.slice(0, -usernameDomain.length) : email;
}
