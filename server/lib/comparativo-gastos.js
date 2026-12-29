'use strict';

const {
  GT_PREFEITURA_ID,
  GT_BASE,
  GT_DADOS_ABERTOS_URL,
  yearToExer,
  formatBRL,
  sumReceitasTopLevel,
} = require('./scraper-governo-transparente');
const { sleep } = require('./scrape-guard');

const FOLHA_FORNECEDOR = /folha de pagamento/i;
const FOLHA_LABEL_PREFIX = /^folha de pagamento\s*-?\s*/i;
const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const memoryCache = new Map();

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function calcPercentDelta(base, atual) {
  if (!base || base <= 0 || atual == null || atual < 0) return null;
  return Math.round(((atual - base) / base) * 1000) / 10;
}

function formatPercentDelta(pct) {
  if (pct == null || Number.isNaN(pct)) return '';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

function normalizeName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function summarizeYear({ exercicio, receitasRows = [], fornecedoresRows = [] }) {
  const { arrecadada, prevista } = sumReceitasTopLevel(receitasRows);
  let folha = 0;
  let fornecedores = 0;

  if (Array.isArray(fornecedoresRows)) {
    for (const row of fornecedoresRows) {
      if (!row) continue;
      const valor = Number(row.valor) || 0;
      if (valor <= 0) continue;
      if (FOLHA_FORNECEDOR.test(String(row.nome || ''))) {
        folha += valor;
      } else {
        fornecedores += valor;
      }
    }
  }

  const despesaTotal = round2(folha + fornecedores);
  const receitaPrevista = round2(prevista);
  const receitaArrecadada = round2(arrecadada);
  const folhaPagamento = round2(folha);
  const fornecedoresTotal = round2(fornecedores);
  const disponivel = receitaPrevista > 0 || receitaArrecadada > 0 || despesaTotal > 0;

  return {
    exercicio: Number(exercicio),
    disponivel,
    receitaPrevista: receitaPrevista > 0 ? formatBRL(receitaPrevista) : '',
    receitaPrevistaNumerico: receitaPrevista,
    receitaArrecadada: receitaArrecadada > 0 ? formatBRL(receitaArrecadada) : '',
    receitaArrecadadaNumerico: receitaArrecadada,
    despesaTotal: despesaTotal > 0 ? formatBRL(despesaTotal) : '',
    despesaTotalNumerico: despesaTotal,
    folhaPagamento: folhaPagamento > 0 ? formatBRL(folhaPagamento) : '',
    folhaPagamentoNumerico: folhaPagamento,
    fornecedores: fornecedoresTotal > 0 ? formatBRL(fornecedoresTotal) : '',
    fornecedoresNumerico: fornecedoresTotal,
    pesoFolhaPercentual: despesaTotal > 0
      ? `${((folhaPagamento / despesaTotal) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
      : '',
  };
}

function aggregateNamedValues(rows, { isFolha }) {
  const map = new Map();
  if (!Array.isArray(rows)) return map;
  for (const row of rows) {
    if (!row) continue;
    const rawName = String(row.nome || '');
    const matchFolha = FOLHA_FORNECEDOR.test(rawName);
    if (isFolha !== matchFolha) continue;
    const valor = Number(row.valor) || 0;
    if (valor <= 0) continue;
    const label = (isFolha ? rawName.replace(FOLHA_LABEL_PREFIX, '') : rawName)
      .replace(/\s+/g, ' ')
      .trim();
    if (!label) continue;
    const key = normalizeName(label);
    const prev = map.get(key) || { nome: label, valor: 0 };
    prev.valor = round2(prev.valor + valor);
    map.set(key, prev);
  }
  return map;
}

function buildTopVariacoes(baseRows, atualRows, { isFolha, limit = 5 }) {
  const baseMap = aggregateNamedValues(baseRows, { isFolha });
  const atualMap = aggregateNamedValues(atualRows, { isFolha });
  const keys = new Set([...baseMap.keys(), ...atualMap.keys()]);
  const out = [];

  for (const key of keys) {
    const b = baseMap.get(key);
    const a = atualMap.get(key);
    if (!b || !a || b.valor <= 0 || a.valor <= 0) continue;
    const diff = round2(a.valor - b.valor);
    const pct = calcPercentDelta(b.valor, a.valor);
    out.push({
      nome: a.nome || b.nome,
      valorBase: formatBRL(b.valor),
      valorAtual: formatBRL(a.valor),
      diferenca: `${diff > 0 ? '+' : ''}${formatBRL(diff)}`,
      diferencaNumerica: diff,
      percentual: formatPercentDelta(pct),
      percentualNumerico: pct ?? 0,
    });
  }

  return out
    .sort((x, y) => Math.abs(y.diferencaNumerica) - Math.abs(x.diferencaNumerica))
    .slice(0, limit);
}

function buildComparativoGastos(yearEntries = []) {
  const sorted = [...yearEntries].sort((a, b) => Number(a.exercicio) - Number(b.exercicio));
  const anos = sorted.map(summarizeYear);
  const available = anos.filter((a) => a.disponivel);
  const anosSemDados = anos.filter((a) => !a.disponivel).map((a) => a.exercicio);

  let anoBase = 0;
  let anoAtual = 0;
  let receitaPrevistaVariacao = '';
  let receitaArrecadadaVariacao = '';
  let despesaTotalVariacao = '';
  let folhaPagamentoVariacao = '';
  let fornecedoresVariacao = '';
  let topVariacoesFolha = [];
  let topVariacoesFornecedores = [];

  if (available.length >= 2) {
    const first = available[0];
    const last = available[available.length - 1];
    anoBase = first.exercicio;
    anoAtual = last.exercicio;
    receitaPrevistaVariacao = formatPercentDelta(
      calcPercentDelta(first.receitaPrevistaNumerico, last.receitaPrevistaNumerico),
    );
    receitaArrecadadaVariacao = formatPercentDelta(
      calcPercentDelta(first.receitaArrecadadaNumerico, last.receitaArrecadadaNumerico),
    );
    despesaTotalVariacao = formatPercentDelta(
      calcPercentDelta(first.despesaTotalNumerico, last.despesaTotalNumerico),
    );
    folhaPagamentoVariacao = formatPercentDelta(
      calcPercentDelta(first.folhaPagamentoNumerico, last.folhaPagamentoNumerico),
    );
    fornecedoresVariacao = formatPercentDelta(
      calcPercentDelta(first.fornecedoresNumerico, last.fornecedoresNumerico),
    );

    const firstRaw = sorted.find((e) => Number(e.exercicio) === anoBase);
    const lastRaw = sorted.find((e) => Number(e.exercicio) === anoAtual);
    topVariacoesFolha = buildTopVariacoes(
      firstRaw?.fornecedoresRows || [],
      lastRaw?.fornecedoresRows || [],
      { isFolha: true, limit: 5 },
    );
    topVariacoesFornecedores = buildTopVariacoes(
      firstRaw?.fornecedoresRows || [],
      lastRaw?.fornecedoresRows || [],
      { isFolha: false, limit: 5 },
    );
  } else if (available.length === 1) {
    anoBase = available[0].exercicio;
    anoAtual = available[0].exercicio;
  }

  return {
    fonte: 'Governo Transparente',
    periodoJanela: anos.length > 0 ? `${anos[0].exercicio}–${anos[anos.length - 1].exercicio}` : '',
    anoBase,
    anoAtual,
    anosDisponiveis: available.map((a) => a.exercicio),
    anosSemDados,
    receitaPrevistaVariacao,
    receitaArrecadadaVariacao,
    despesaTotalVariacao,
    folhaPagamentoVariacao,
    fornecedoresVariacao,
    anos,
    topVariacoesFolha,
    topVariacoesFornecedores,
    observacao: anosSemDados.length > 0
      ? `API do Governo Transparente sem dados publicados para: ${anosSemDados.join(', ')}.`
      : '',
  };
}

async function fetchGtJsonSafe(http, url) {
  const res = await http.get(url, {
    headers: {
      Referer: GT_DADOS_ABERTOS_URL,
      Accept: 'application/json, text/plain, */*',
    },
    timeout: 30_000,
    validateStatus: (status) => status >= 200 && status < 400,
  });
  return Array.isArray(res?.data) ? res.data : [];
}

async function fetchComparativoGastos(
  http,
  baseYear = new Date().getFullYear(),
  { cacheTtlMs = DEFAULT_CACHE_TTL_MS, yearsCount = 4, delayMs = 1200 } = {},
) {
  const cacheKey = `${baseYear}:${yearsCount}`;
  const cached = memoryCache.get(cacheKey);
  if (cached && (Date.now() - cached.fetchedAt) < cacheTtlMs) {
    return cached.data;
  }

  const years = [];
  for (let y = baseYear - (yearsCount - 1); y <= baseYear; y += 1) {
    years.push(y);
  }

  const entries = [];
  for (const exercicio of years) {
    const exer = yearToExer(exercicio);
    let receitasRows = [];
    let fornecedoresRows = [];
    try {
      receitasRows = await fetchGtJsonSafe(
        http,
        `${GT_BASE}/portal/api/v2/json/receitasprevarrec/${GT_PREFEITURA_ID}?exer=${exer}`,
      );
    } catch (err) {
      console.warn(`[Comparativo] receitas ${exercicio} indisponível:`, err.message || err);
    }
    if (delayMs > 0) await sleep(Math.min(delayMs, 600));
    try {
      fornecedoresRows = await fetchGtJsonSafe(
        http,
        `${GT_BASE}/portal/api/v1/json/totalporfornecedor/${GT_PREFEITURA_ID}?exer=${exer}`,
      );
    } catch (err) {
      console.warn(`[Comparativo] fornecedores ${exercicio} indisponível:`, err.message || err);
    }
    entries.push({ exercicio, receitasRows, fornecedoresRows });
    if (delayMs > 0) await sleep(delayMs);
  }

  const data = buildComparativoGastos(entries);
  if (data.anosDisponiveis.length > 0) {
    memoryCache.set(cacheKey, { fetchedAt: Date.now(), data });
  }
  return data;
}

function clearComparativoCache() {
  memoryCache.clear();
}

module.exports = {
  buildComparativoGastos,
  fetchComparativoGastos,
  clearComparativoCache,
  calcPercentDelta,
  formatPercentDelta,
};
