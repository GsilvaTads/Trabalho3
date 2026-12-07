import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:3007';

async function api(method, path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const rawText = await res.text();
  let json = null;
  try {
    json = rawText ? JSON.parse(rawText) : null;
  } catch {
    json = rawText;
  }

  return { status: res.status, json };
}

test('Contatos: validação, criação, listagem e busca por id', async () => {
  const invalidContact = await api('POST', '/contacts', {
    name: 'A',
    email: 'email-invalido',
  });
  assert.equal(invalidContact.status, 400);
  assert.ok(invalidContact.json?.error);

  const missingChannelInfo = await api('POST', '/contacts', {
    name: 'Contato Sem Canal',
  });
  assert.equal(missingChannelInfo.status, 400);

  const uniqueSuffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-6);
  const created = await api('POST', '/contacts', {
    name: `Teste ${uniqueSuffix}`,
    email: `aluno.${uniqueSuffix}@ifrs.edu.br`,
    phone: `+5551999${uniqueSuffix}`,
    optOut: ['sms'],
  });
  assert.equal(created.status, 201);
  assert.equal(typeof created.json.id, 'number');
  assert.deepEqual(created.json.optOut, ['sms']);

  const fetched = await api('GET', `/contacts/${created.json.id}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.json.id, created.json.id);

  const notFound = await api('GET', '/contacts/99999999');
  assert.equal(notFound.status, 404);
});

test('Notificações: envio multicanal, validações de canal, consulta e retry', async () => {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-6);
  const contactRes = await api('POST', '/contacts', {
    name: `Destinatário ${suffix}`,
    email: `dest.${suffix}@ifrs.edu.br`,
    phone: `+5551988${uniqueSuffixSafe(suffix)}`,
  });
  assert.equal(contactRes.status, 201);
  const contactId = contactRes.json.id;

  const sentMulti = await api('POST', '/notifications', {
    contactId,
    channels: ['fake', 'email'],
    subject: 'Aviso',
    message: 'Mensagem de teste',
  });
  assert.equal(sentMulti.status, 201);
  assert.equal(Array.isArray(sentMulti.json), true);
  assert.equal(sentMulti.json.length, 2);

  const fakeItem = sentMulti.json.find((n) => n.channel === 'fake');
  assert.ok(fakeItem);
  assert.equal(fakeItem.status, 'SENT');

  const inboxRes = await api('GET', `/fake-inbox/${contactId}`);
  assert.equal(inboxRes.status, 200);
  assert.ok(Array.isArray(inboxRes.json));
  assert.ok(inboxRes.json.some((m) => m.message === 'Mensagem de teste'));

  // E-mail sem subject deve falhar na regra do canal (status FAILED na notificação criada)
  const emailWithoutSubject = await api('POST', '/notifications', {
    contactId,
    channels: ['email'],
    message: 'Sem assunto',
  });
  assert.equal(emailWithoutSubject.status, 201);
  assert.equal(emailWithoutSubject.json[0].status, 'FAILED');

  const failedNotificationId = emailWithoutSubject.json[0].id;
  const detailRes = await api('GET', `/notifications/${failedNotificationId}`);
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.json.id, failedNotificationId);

  // Retry em notificação com falha (ainda sem subject no contato/notificação -> 422 no comportamento atual)
  const retryRes = await api('POST', `/notifications/${failedNotificationId}/retry`);
  assert.ok([200, 422, 502].includes(retryRes.status));
});

test('Notificações: limite de 5 por minuto retorna 429', async () => {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-6);
  const contactRes = await api('POST', '/contacts', {
    name: `Limite ${suffix}`,
    phone: `+5551977${uniqueSuffixSafe(suffix)}`,
  });
  assert.equal(contactRes.status, 201);
  const contactId = contactRes.json.id;

  const statuses = [];
  for (let i = 0; i < 6; i++) {
    const r = await api('POST', '/notifications', {
      contactId,
      channels: ['fake'],
      message: `Msg ${i + 1}`,
    });
    statuses.push(r.status);
  }

  assert.equal(statuses.slice(0, 5).every((s) => s === 201), true);
  assert.equal(statuses[5], 429);
});

function uniqueSuffixSafe(raw) {
  return String(raw).replace(/\D/g, '').slice(-6).padEnd(6, '1');
}