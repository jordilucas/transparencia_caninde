'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildComparativoGastos,
  calcPercentDelta,
  formatPercentDelta,
  fetchComparativoGastos,
  clearComparativoCache,
} = require('../lib/comparativo-gastos');

describe('comparativo-gastos', () => {
  it('calcPercentDelta e formatPercentDelta calculam variação corretamente', () => {
    assert.equal(calcPercentDelta(100, 111.8), 11.8);
    assert.equal(formatPercentDelta(11.8), '+11,8%');
    assert.equal(formatPercentDelta(-2.7), '-2,7%');
    assert.equal(calcPercentDelta(0, 100), null);
  });

  it('buildComparativoGastos compara primeiro e último ano disponíveis nos últimos 4 anos', () => {
    const out = buildComparativoGastos([
      { exercicio: 2023, receitasRows: [], fornecedoresRows: [] },
      {
        exercicio: 2024,
        receitasRows: [{ codigo: '001.0.0.0.00.0.0.00.00.00', previsao: 100, saldo: 100 }],
        fornecedoresRows: [
          { nome: 'FOLHA DE PAGAMENTO - FUNDAMENTAL', valor: 60 },
          { nome: 'HOSPITAL X', valor: 40 },
        ],
      },
      { exercicio: 2025, receitasRows: [], fornecedoresRows: [] },
      {
        exercicio: 2026,
        receitasRows: [{ codigo: '001.0.0.0.00.0.0.00.00.00', previsao: 120, saldo: 110 }],
        fornecedoresRows: [
          { nome: 'FOLHA DE PAGAMENTO - FUNDAMENTAL', valor: 66 },
          { nome: 'HOSPITAL X', valor: 44 },
        ],
      },
    ]);

    assert.equal(out.periodoJanela, '2023–2026');
    assert.equal(out.anoBase, 2024);
    assert.equal(out.anoAtual, 2026);
    assert.deepEqual(out.anosDisponiveis, [2024, 2026]);
    assert.deepEqual(out.anosSemDados, [2023, 2025]);
    assert.equal(out.receitaPrevistaVariacao, '+20,0%');
    assert.equal(out.receitaArrecadadaVariacao, '+10,0%');
    assert.equal(out.despesaTotalVariacao, '+10,0%');
    assert.equal(out.folhaPagamentoVariacao, '+10,0%');
    assert.equal(out.fornecedoresVariacao, '+10,0%');
    assert.equal(out.topVariacoesFolha.length, 1);
    assert.equal(out.topVariacoesFolha[0].nome, 'FUNDAMENTAL');
    assert.equal(out.topVariacoesFornecedores[0].nome, 'HOSPITAL X');
  });

  it('fetchComparativoGastos faz cache em memória quando há dados', async () => {
    clearComparativoCache();
    let calls = 0;
    const http = {
      async get(url) {
        calls += 1;
        if (url.includes('exer=15') && url.includes('receitasprevarrec')) {
          return { data: [{ codigo: '001.0.0.0.00.0.0.00.00.00', previsao: 100, saldo: 100 }] };
        }
        return { data: [] };
      },
    };
    const first = await fetchComparativoGastos(http, 2026, { cacheTtlMs: 60_000, delayMs: 0 });
    const callsAfterFirst = calls;
    const second = await fetchComparativoGastos(http, 2026, { cacheTtlMs: 60_000, delayMs: 0 });
    assert.equal(first.anosDisponiveis[0], 2024);
    assert.equal(second.anosDisponiveis[0], 2024);
    assert.equal(calls, callsAfterFirst);
  });
});
