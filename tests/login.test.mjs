import test from "node:test";
import assert from "node:assert/strict";
import { displayLoginName, loginAddress } from "../src/lib/studio-login.ts";

test("preserva o login existente por e-mail e aceita usuário sem e-mail", () => {
  assert.equal(loginAddress("  profissional@example.com "), "profissional@example.com");
  assert.equal(loginAddress(" Bela "), "bela@contas.studioemdia.invalid");
  assert.equal(displayLoginName("bela@contas.studioemdia.invalid"), "bela");
  assert.equal(loginAddress("usuário com espaços"), null);
});
