const base = "http://localhost:3007";

async function req(label, method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  console.log(`\n=== ${label} (${method} ${path}) -> HTTP ${res.status} ===`);
  console.log(text);
}

await req("Contato Ana", "POST", "/contacts", {
  name: "Ana",
  email: "ana@ifrs.edu.br",
  phone: "+5551999998888",
});

await req("Contato Beto (optOut sms)", "POST", "/contacts", {
  name: "Beto",
  email: "beto@ifrs.edu.br",
  optOut: ["sms"],
});

await req("Listar contatos", "GET", "/contacts");
await req("Detalhe contato 1", "GET", "/contacts/1");

await req("Envio 3 canais", "POST", "/notifications", {
  contactId: 1,
  channels: ["fake", "sms", "email"],
  subject: "Matrícula",
  message: "Sua matrícula foi confirmada",
});

await req("Envio com optOut e sem subject", "POST", "/notifications", {
  contactId: 2,
  channels: ["sms", "email"],
  message: "Mensagem sem assunto",
});

await req("Filtrar failed", "GET", "/notifications?status=failed");
await req("Filtrar sms + contactId=1", "GET", "/notifications?channel=sms&contactId=1");
await req("Detalhe notificação 1", "GET", "/notifications/1");
await req("Retry notificação 2", "POST", "/notifications/2/retry");
await req("Fake inbox contato 1", "GET", "/fake-inbox/1");

await req("Contato inválido (sem email/phone)", "POST", "/contacts", { name: "Carlos" });
await req("Contato inexistente", "GET", "/contacts/999");

for (let i = 1; i <= 4; i++) {
  await req(`Rate limit teste #${i}`, "POST", "/notifications", {
    contactId: 1,
    channels: ["fake"],
    message: `Teste limite ${i}`,
  });
}