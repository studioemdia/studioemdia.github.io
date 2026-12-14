import { createClient } from "npm:@supabase/supabase-js@2.109.0";

const allowedOrigins = new Set([
  "https://studioemdia.github.io",
]);
const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,39}$/;
const loginDomain = "contas.studioemdia.invalid";
const projectUrl = Deno.env.get("SUPABASE_URL") ?? "";
const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(projectUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", clientOptions);

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  const headers = {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "null",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
    Vary: "Origin",
  };
  const reply = (status: number, body: unknown) => Response.json(body, { status, headers });
  if (origin && !allowedOrigins.has(origin)) return reply(403, { error: "Origem não autorizada." });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, { error: "Método não permitido." });
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401, { error: "Entre novamente." });
  const { data: identity, error: identityError } = await service.auth.getUser(token);
  if (identityError || !identity.user) return reply(401, { error: "Entre novamente." });
  const actor = identity.user;
  const { data: current, error: actorError } = await service.auth.admin.getUserById(actor.id);
  if (actorError || current.user?.app_metadata.studio_role !== "admin" ||
    (current.user.banned_until && Date.parse(current.user.banned_until) > Date.now())) {
    return reply(403, { error: "Acesso administrativo necessário." });
  }
  let body;
  try { body = await request.json(); } catch { return reply(400, { error: "Pedido inválido." }); }
  if (!body || typeof body !== "object") return reply(400, { error: "Pedido inválido." });

  if (body.action === "list") {
    const page = Number(body.page ?? 1);
    if (!Number.isSafeInteger(page) || page < 1) return reply(400, { error: "Página inválida." });
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 50 });
    if (error) return reply(502, { error: "Não foi possível carregar as contas." });
    return reply(200, { accounts: data.users.map((user) => ({
      id: user.id,
      login: user.email?.replace(new RegExp('@' + loginDomain.replaceAll('.', '\\.') + '$'), '') ?? "Conta sem e-mail",
      admin: user.app_metadata.studio_role === "admin",
      suspended: !!user.banned_until && Date.parse(user.banned_until) > Date.now(),
      lastLogin: user.last_sign_in_at ?? null,
    })), nextPage: data.nextPage ?? null });
  }

  if (!["create", "reset", "suspend", "reactivate"].includes(body.action)) return reply(400, { error: "Operação inválida." });
  const password = typeof body.password === "string" ? body.password : "";
  if (["create", "reset"].includes(body.action) && (password.length < 14 || new TextEncoder().encode(password).length > 72)) {
    return reply(400, { error: "Use uma senha de pelo menos 14 caracteres e até 72 bytes." });
  }
  let targetId: string;
  if (body.action === "create") {
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    if (!usernamePattern.test(username) || username.startsWith("admin")) return reply(400, { error: "Escolha um usuário válido para a profissional." });
    const { data, error } = await service.auth.admin.createUser({
      email: `${username}@${loginDomain}`, password, email_confirm: true,
      app_metadata: { studio_role: "professional" },
    });
    if (error || !data.user) return reply(409, { error: "Não foi possível criar a conta. Confira se o usuário já existe." });
    targetId = data.user.id;
  } else {
    if (typeof body.id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.id) || body.id === actor.id) {
      return reply(400, { error: "Conta inválida." });
    }
    const { data, error } = await service.auth.admin.getUserById(body.id);
    if (error || !data.user || data.user.app_metadata.studio_role === "admin") return reply(404, { error: "Conta indisponível." });
    const patch = body.action === "reset" ? { password }
      : { ban_duration: body.action === "suspend" ? "876000h" : "none" };
    const updated = await service.auth.admin.updateUserById(body.id, patch);
    if (updated.error) return reply(502, { error: "Não foi possível atualizar a conta." });
    targetId = body.id;
  }
  const audit = await service.from("studio_admin_audit").insert({
    admin_id: actor.id, owner_id: targetId, action: body.action, entity: "account",
  });
  if (audit.error) return reply(200, { warning: "Conta atualizada. O registro da auditoria precisa ser conferido." });
  return reply(200, { ok: true });
});
