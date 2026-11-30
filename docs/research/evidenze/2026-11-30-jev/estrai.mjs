import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

// From the la-mia-bolletta project directory, run "node /path/to/estrai.mjs",
// then repeat with --audit to process the complementary set separately.
const root = dirname(fileURLToPath(import.meta.url));
const model = 'openai/gpt-5.4-mini';
const endpoint = 'https://ai-gateway.vercel.sh/v1/chat/completions';
const prompt = `Leggi il testo di una singola offerta italiana luce o gas. Estrai esclusivamente condizioni commerciali esplicite nei seguenti ambiti.
1. Un requisito che deve soddisfare il cliente per ricevere uno sconto, bonus o credito commerciale dell'offerta. Tralascia i benefici che richiedono soltanto la normale attivazione o durata della fornitura, il decorso del tempo o una soglia di consumo.
2. Un obbligo di acquistare, attivare o già possedere un altro prodotto o servizio per aderire all'offerta o per ottenere un suo sconto.
Distingui i requisiti di un beneficio dai termini generali dell'offerta. Non dedurre condizioni implicite. I servizi solo facoltativi e i metodi di pagamento semplicemente ammessi non sono vincoli.
Riporta l'id fornito. Per ciascun vincolo indica il suo target ("Adesione" per l'accesso alla fornitura, "Sconto N" con il numero originale per uno sconto numerato, altrimenti un'etichetta specifica del beneficio). Usa "bundle_access" per un altro prodotto necessario all'adesione, "bundle_discount" per un altro prodotto necessario al beneficio, "bonus" per le altre condizioni di un beneficio. Sintetizza in italiano tutti i requisiti espliciti del singolo vincolo, mantenendo alternative e condizioni congiunte. In quote copia un passaggio letterale continuo del testo fornito a sostegno dell'estrazione. Se non ci sono condizioni pertinenti restituisci conditions vuoto.`;
const text = { type: 'string' };
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const schema = object({
  id: text,
  conditions: { type: 'array', items: object({
    target: text, kind: { type: 'string', enum: ['bonus','bundle_access','bundle_discount'] },
    requirement: text, quote: text,
  }) },
});
const settings = {
  model, reasoning_effort: 'low', max_completion_tokens: 3500, stream: false,
  response_format: { type: 'json_schema', json_schema: { name: 'offerta', strict: true, schema } },
};
const ratesUSDPerToken = { input: 0.00000075, cachedInput: 0.000000075, output: 0.0000045 };
const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 1 && args[0] === '--audit'), 'Usage: estrai.mjs [--audit]');
const audit = args[0] === '--audit';
const stage = audit ? 'audit' : 'cascade';
const digest = input => createHash('sha256').update(input).digest('hex');
const get = name => readFileSync(join(root, name), 'utf8');
function put(name, value) {
  const path = join(root, name);
  const tmp = path + '.' + process.pid + '.tmp';
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  renameSync(tmp, path);
}
const blind = get('blind.txt');
const offers = blind.trimEnd().split(/\n\n(?=R\d+\n)/).map(record => {
  const newline = record.indexOf('\n');
  return { id: record.slice(0,newline), text: record.slice(newline+1) };
});
const expected = offers.map(o => o.id);
assert.equal(new Set(expected).size, 36);
assert.equal(expected.length, 36);
async function waitForTriage() {
  while (true) {
    if (existsSync(join(root,'jev.json'))) {
      const rows = JSON.parse(get('jev.json'));
      if (rows.length === expected.length) {
        assert.deepEqual(rows.map(row => row.id).sort(), [...expected].sort());
        assert(rows.every(row => typeof row.route === 'boolean'));
        return new Map(rows.map(row => [row.id, row.route]));
      }
      assert(rows.length < expected.length);
    }
    await delay(2000);
  }
}
const routes = await waitForTriage();
const pinned = {
  endpoint, settings, prompt, priceSource:'https://ai-gateway.vercel.sh/v1/models', ratesUSDPerToken,
  inputSha256:digest(blind), routingSha256:digest(JSON.stringify([...routes].sort())),
};
const fingerprint = digest(JSON.stringify(pinned));
const ledgerName = 'api-usage.json';
const ledger = existsSync(join(root,ledgerName)) ? JSON.parse(get(ledgerName)) : {
  fingerprint, ...pinned, frozenAt:new Date().toISOString(), calls:[],
};
assert.equal(ledger.fingerprint, fingerprint, 'Input, route or settings changed since first run');
const completed = new Map(ledger.calls.filter(c => c.status === 'ok').map(c => [c.id, c]));
if (audit) assert(offers.filter(o => routes.get(o.id)).every(o => completed.has(o.id)), 'Complete the cascade before the audit');
function save() {
  put(ledgerName, ledger);
  put('estrazioni-api.json', offers.filter(o => completed.has(o.id)).map(o => completed.get(o.id).result));
}
save();
const selected = offers.filter(o => routes.get(o.id) === !audit && !completed.has(o.id));
if (selected.length === 0) {
  console.log(stage, 'already complete', completed.size);
  process.exit(0);
}
const project = JSON.parse(readFileSync('.vercel/project.json','utf8'));
const token = parseEnv(readFileSync('.env.local','utf8')).VERCEL_OIDC_TOKEN;
assert(token, 'Missing local project OIDC token');
const claims = JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
assert(project.projectName === 'la-mia-bolletta' && claims.project_id === project.projectId && claims.environment === 'development', 'Use development OIDC for la-mia-bolletta');
assert(claims.exp*1000 > Date.now(), 'Refresh expired development OIDC for this project');
async function infer(offer) {
  const request = { ...settings, messages: [{role:'system',content:prompt}, {role:'user',content:offer.id+'\n'+offer.text}] };
  const body = JSON.stringify(request);
  const call = { id:offer.id, stage, requestSha256:digest(body), startedAt:new Date().toISOString() };
  ledger.calls.push(call);
  save();
  try {
    const response = await fetch(endpoint, { method:'POST', redirect:'error',
      headers:{ authorization:'Bearer '+token, 'content-type':'application/json' },
      body, signal:AbortSignal.timeout(150000),
    });
    call.httpStatus = response.status;
    const data = await response.json();
    if (!response.ok) throw new Error('Gateway '+response.status+' '+(data.error?.type || data.error?.code || '')+' '+String(data.error?.message || '').slice(0,350));
    call.gatewayId = data.id;
    call.returnedModel = data.model;
    call.usage = data.usage;
    call.provider = data.provider || data.providerMetadata?.gateway?.routing?.finalProvider || null;
    call.finishReason = data.choices?.[0]?.finish_reason;
    const { prompt_tokens:input, completion_tokens:output, prompt_tokens_details:details } = data.usage;
    const cached = details?.cached_tokens ?? 0;
    call.estimatedCostUsd = (input-cached)*ratesUSDPerToken.input + cached*ratesUSDPerToken.cachedInput + output*ratesUSDPerToken.output;
    const result = JSON.parse(data.choices[0].message.content);
    assert.equal(result.id,offer.id);
    assert(Array.isArray(result.conditions));
    call.result = result;
    call.literalQuotes = result.conditions.map(c => c.quote.length > 0 && offer.text.includes(c.quote));
    call.status = 'ok';
    completed.set(offer.id,call);
  } catch (e) {
    call.status = 'error';
    call.error = e.cause?.code || e.message;
    throw e;
  } finally {
    call.finishedAt = new Date().toISOString();
    save();
    console.log(stage,offer.id,call.status,completed.size);
  }
}
assert(!ledger.calls.some(c => c.stage === stage && !['ok','error'].includes(c.status)), 'Previous request has an unknown outcome; reconcile before resuming');
await infer(selected.shift());
while (selected.length) {
  const batch = selected.splice(0,4);
  const parts = await Promise.allSettled(batch.map(infer));
  const failure = parts.find(p => p.status === 'rejected');
  if (failure) throw failure.reason;
}
