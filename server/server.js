/**
 * Servidor WebSocket — Portal da Transparência de Canindé
 * Estratégia: HTTP scraping periódico dos portais públicos,
 * dados distribuídos em tempo real via WebSocket para os clientes KMP.
 *
 * Fontes:
 *  - Prefeitura : https://www.caninde.ce.gov.br  (+ governotransparente.com.br id=11979490)
 *  - Câmara     : https://www.cmcaninde.ce.gov.br (+ governotransparente.com.br id=11979588)
 */

const http = require('http');
const WebSocket = require('ws');
const axios = require('axios');
const cheerio = require('cheerio');

const { config, httpAgent } = require('./lib/config');
const scrapeResult = require('./lib/scrape-result');
const { createRateLimiter, extractClientIp } = require('./lib/rate-limit');
const wsHandler = require('./lib/ws-handler');
const scraperCamara = require('./lib/scraper-camara');
const scraperPrefeitura = require('./lib/scraper-prefeitura');
const { attachCharts } = require('./lib/charts');
const { createDetailHandler } = require('./lib/detail-handler');
const dadosAbertos = require('./lib/scraper-prefeitura-dadosabertos');
const camaraTransp = require('./lib/scraper-camara-transparencia');
const { buildResumoFinanceiro } = require('./lib/finance-summary');
const { fetchComparativoGastos } = require('./lib/comparativo-gastos');
const scrapeFolha = require('./lib/scraper-folha-pagamento');
const scrapeGt = require('./lib/scraper-governo-transparente');
const mergeSources = require('./lib/merge-sources');
const mergeFolha = require('./lib/folha-gt-merge');
const scrapeSst = require('./lib/scraper-sst-pessoal');
const saaeScraper = require('./lib/scraper-saae');
const scrapeHub = require('./lib/scraper-acesso-informacao');
const scrapePortalHtml = require('./lib/scraper-portal-html-pages');
const mergeLinks = require('./lib/transparencia-links-merge');
const camaraWp = require('./lib/scraper-camara-wp');
const camaraPortal = require('./lib/scraper-camara-portal');
const mergeCamara = require('./lib/merge-camara-sources');
const { createGuardedHttp, createRefreshGuard, createScrapeLock, sleep } = require('./lib/scrape-guard');
const { corsHeaders, handleOptionsPreflight } = require('./lib/cors');
const { handleMediaProxy } = require('./lib/media-proxy');

const PORT = config.port;
const PREF_INTERVAL = config.prefInterval;
const CAMARA_INTERVAL = config.camaraInterval;

const rateLimit = createRateLimiter({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMax,
});

const PORTAL_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9',
};

const httpClient = axios.create({
  timeout: 25_000,
  httpsAgent: httpAgent,
  headers: PORTAL_HEADERS,
});

/** JSON de dados abertos — fila própria para não competir com HTML/GT na mesma fila serial. */
const jsonHttpClient = axios.create({
  timeout: 25_000,
  httpsAgent: httpAgent,
  headers: {
    ...PORTAL_HEADERS,
    Accept: 'application/json,text/plain,*/*',
    Referer: 'https://www.caninde.ce.gov.br/acessoainformacao.php',
  },
});

const scrapeHttp = createGuardedHttp(httpClient, { minDelayMs: config.fetchMinDelayMs });
const scrapeHttpJson = createGuardedHttp(jsonHttpClient, { minDelayMs: 250 });
const scrapeHttpGtExt = createGuardedHttp(httpClient, { minDelayMs: 250 });
const refreshGuard = createRefreshGuard(config.refreshCooldownMs);
const scrapeLock = createScrapeLock();

// ─── estado em memória ───────────────────────────────────────────────────────
let cache = {
  prefeitura: null,
  camara: null,
  lastUpdated: { prefeitura: null, camara: null }
};
let pendingPrefeituraExercicio = null;

const detailHandler = createDetailHandler({
  http: scrapeHttp,
  cheerio,
  getCache: () => cache,
});

// ─── helpers ─────────────────────────────────────────────────────────────────
function parseBRL(str) {
  if (!str) return 0;
  return parseFloat(str.replace(/[^\d,]/g, '').replace(',', '.')) || 0;
}

function preserveArray(nextArr, prevArr) {
  return Array.isArray(nextArr) && nextArr.length > 0 ? nextArr : (prevArr || []);
}

function preservePrefeituraOnDegraded(next, prev) {
  if (!prev) return next;
  const contratos = preserveArray(next.contratos, prev.contratos);
  const licitacoes = preserveArray(next.licitacoes, prev.licitacoes);
  const secretarias = preserveArray(next.secretarias, prev.secretarias);
  const publicacoes = preserveArray(next.publicacoes, prev.publicacoes);
  const diarios = preserveArray(next.diarios, prev.diarios);
  const diariosOficiais = preserveArray(next.diariosOficiais, prev.diariosOficiais);
  const obras = preserveArray(next.obras, prev.obras);
  const lrf = preserveArray(next.lrf, prev.lrf);
  const gestores = preserveArray(next.gestores, prev.gestores);
  const linksTransparencia = preserveArray(next.linksTransparencia, prev.linksTransparencia);
  const resumoFinanceiro = next.resumoFinanceiro?.gtDisponivel
    ? next.resumoFinanceiro
    : (prev.resumoFinanceiro?.gtDisponivel ? prev.resumoFinanceiro : next.resumoFinanceiro);
  const comparativoGastos = next.resumoFinanceiro?.comparativoGastos?.anosDisponiveis?.length
    ? next.resumoFinanceiro.comparativoGastos
    : (prev.resumoFinanceiro?.comparativoGastos || null);
  const resumoFinanceiroMerged = resumoFinanceiro
    ? { ...resumoFinanceiro, comparativoGastos }
    : resumoFinanceiro;
  const folhaPagamento = next.folhaPagamento?.porSetor?.length
    ? next.folhaPagamento
    : (prev.folhaPagamento?.porSetor?.length ? prev.folhaPagamento : next.folhaPagamento);
  const saaeResumo = next.saaeResumo?.disponivel
    ? next.saaeResumo
    : (prev.saaeResumo?.disponivel ? prev.saaeResumo : next.saaeResumo);

  return {
    ...next,
    contratos,
    licitacoes,
    secretarias,
    publicacoes,
    diarios,
    diariosOficiais,
    obras,
    lrf,
    gestores,
    linksTransparencia,
    resumoFinanceiro: resumoFinanceiroMerged,
    folhaPagamento,
    saaeResumo,
    resumo: {
      ...(next.resumo || {}),
      totalContratos: contratos.length,
      totalLicitacoes: licitacoes.length,
      totalPublicacoes: publicacoes.length,
      totalObras: obras.length,
      totalLrf: lrf.length,
    },
  };
}

function preserveCamaraOnDegraded(next, prev) {
  if (!prev) return next;
  const parlamentares = preserveArray(next.parlamentares, prev.parlamentares);
  const sessoes = preserveArray(next.sessoes, prev.sessoes);
  const materias = preserveArray(next.materias, prev.materias);
  const mesaDiretora = preserveArray(next.mesaDiretora, prev.mesaDiretora);
  const documentosTransparencia = preserveArray(next.documentosTransparencia, prev.documentosTransparencia);
  const linksTransparencia = preserveArray(next.linksTransparencia, prev.linksTransparencia);

  return {
    ...next,
    parlamentares,
    sessoes,
    materias,
    mesaDiretora,
    documentosTransparencia,
    linksTransparencia,
    resumoCamara: {
      ...(next.resumoCamara || {}),
      totalParlamentares: parlamentares.length,
      totalSessoes2025: sessoes.length,
      totalMaterias: materias.length,
      totalDocumentosTransparencia: documentosTransparencia.length,
    },
  };
}

function now() { return wsHandler.now(); }

function broadcast(wss, type, payload) {
  const msg = JSON.stringify({ type, payload, timestamp: now() });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) client.send(msg);
  });
}

// ─── scraper: Prefeitura ─────────────────────────────────────────────────────
async function scrapePrefeitura() {
  return scrapeLock.run('prefeitura', scrapePrefeituraInner);
}

async function scrapePrefeituraInner() {
  console.log('[Prefeitura] iniciando scraping...');
  try {
    const year = pendingPrefeituraExercicio || new Date().getFullYear();
    pendingPrefeituraExercicio = null;

    const [jsonResult, htmlResult, folhaResult, gtResult, sstResult, hubResult, lrfHtmlResult, instResult, comparativoResult] = await Promise.allSettled([
      dadosAbertos.scrapePrefeituraDadosAbertos(scrapeHttpJson, year),
      scraperPrefeitura.scrapePrefeituraHtml(scrapeHttp, cheerio),
      scrapeFolha.scrapeFolhaPagamento(scrapeHttp, cheerio, year),
      scrapeGt.scrapeGtResumo(scrapeHttp, year, scrapeHttpGtExt),
      scrapeSst.scrapeSstPessoal(cheerio, year),
      scrapeHub.fetchAcessoInformacaoHub(scrapeHttp, cheerio),
      scrapePortalHtml.scrapeLrfPortalPages(scrapeHttp, cheerio),
      scrapePortalHtml.scrapeInstitucionalPortalPages(scrapeHttp, cheerio),
      fetchComparativoGastos(scrapeHttpGtExt, year),
    ]);

    const jsonBundle = jsonResult.status === 'fulfilled' ? jsonResult.value : null;
    const htmlBundle = htmlResult.status === 'fulfilled' ? htmlResult.value : null;
    const folhaRaw = folhaResult.status === 'fulfilled' ? folhaResult.value : null;
    const gtResumo = gtResult.status === 'fulfilled' ? gtResult.value : null;
    const sstFolha = sstResult.status === 'fulfilled' ? sstResult.value : null;
    const folhaPagamento = mergeFolha.mergeFolhaPagamento(
      folhaRaw,
      gtResumo?.folhaPorSetor,
      year,
      { gtFolhaConsultaUrl: gtResumo?.gtFolhaConsultaUrl },
      sstFolha,
    );

    if (jsonResult.status === 'rejected') {
      console.warn('[Prefeitura] dados abertos indisponível:', jsonResult.reason?.message || jsonResult.reason);
    }
    if (htmlResult.status === 'rejected') {
      console.warn('[Prefeitura] HTML indisponível:', htmlResult.reason?.message || htmlResult.reason);
    }
    if (folhaResult.status === 'rejected') {
      console.warn('[Prefeitura] folha de pagamento indisponível:', folhaResult.reason?.message || folhaResult.reason);
    }
    if (gtResult.status === 'rejected') {
      console.warn('[Prefeitura] Governo Transparente indisponível:', gtResult.reason?.message || gtResult.reason);
    }
    if (sstResult.status === 'rejected') {
      console.warn('[Prefeitura] quadro S&S indisponível:', sstResult.reason?.message || sstResult.reason);
    } else if (sstFolha?.disponivel) {
      console.log(
        `[Prefeitura] SST — ${sstFolha.porSecretaria.length} secretarias, `
        + `${sstFolha.porNatureza.length} naturezas, competência ${sstFolha.competencia || '?'}`,
      );
    }
    if (hubResult.status === 'fulfilled' && hubResult.value?.total) {
      console.log(`[Prefeitura] hub acesso à informação — ${hubResult.value.total} links`);
    } else if (hubResult.status === 'rejected') {
      console.warn('[Prefeitura] hub acesso à informação indisponível:', hubResult.reason?.message || hubResult.reason);
    }

    const lrfHtml = lrfHtmlResult.status === 'fulfilled' ? lrfHtmlResult.value : [];
    const htmlBundleWithLrf = { ...(htmlBundle || {}), lrfHtml };

    const merged = mergeSources.mergePrefeituraSources(jsonBundle || {}, htmlBundleWithLrf);

    const contratos = merged.contratos.slice(0, 30);
    const licitacoes = merged.licitacoes.slice(0, 25);
    const secretarias = merged.secretarias.slice(0, 20);
    const publicacoes = merged.publicacoes.slice(0, 30);
    const diarios = merged.diarios?.length
      ? merged.diarios
      : merged.diariosOficiais.slice(0, 15);
    const diariosStrings = merged.diariosOficiais.slice(0, 15);
    const gestores = merged.gestores.slice(0, 4);

    const comparativoGastos = comparativoResult.status === 'fulfilled' ? comparativoResult.value : null;
    if (comparativoResult.status === 'rejected') {
      console.warn('[Prefeitura] comparativo 4 anos indisponível:', comparativoResult.reason?.message || comparativoResult.reason);
    } else if (comparativoGastos?.anosDisponiveis?.length) {
      console.log(
        `[Prefeitura] comparativo ${comparativoGastos.periodoJanela} — `
        + `base ${comparativoGastos.anoBase} → ${comparativoGastos.anoAtual} `
        + `(despesa ${comparativoGastos.despesaTotalVariacao || '?'})`,
      );
    }

    const resumoFinanceiro = buildResumoFinanceiro(
      merged.contratos,
      merged.licitacoes,
      year,
      gtResumo,
      comparativoGastos,
    );
    const saaeResumo = saaeScraper.buildSaaeResumo(
      year,
      merged.contratos,
      merged.licitacoes,
      gtResumo?.fornecedoresRows,
      {
        dadosAtualizadosEm: gtResumo?.dadosAtualizadosEm,
        pagamentosSaae: gtResumo?.pagamentosSaae,
        totalPagamentosSaae: gtResumo?.totalPagamentosSaae,
        quantidadePagamentosSaae: gtResumo?.quantidadePagamentosSaae,
        saaeOrgaoNome: gtResumo?.saaeOrgaoNome,
      },
    );

    const fonteParts = [
      jsonBundle?.fonte,
      htmlBundle?.fonte,
    ].filter(Boolean);

    console.log(
      `[Prefeitura] merge — ${contratos.length} contratos, ${licitacoes.length} licitações`
      + ` (fontes: ${merged.fontesUtilizadas.join('+') || 'nenhuma'})`,
    );

    const obras = (merged.obras || jsonBundle?.obras || []).slice(0, 30);
    const lrf = (merged.lrf || jsonBundle?.lrf || []).slice(0, 30);

    const jsonScrapeError = jsonBundle?.scrapeError || null;
    const htmlScrapeError = htmlResult.status === 'rejected'
      ? (htmlResult.reason?.message || String(htmlResult.reason))
      : (htmlBundle?.scrapeError || null);
    const upstreamScrapeError = [jsonScrapeError, htmlScrapeError].filter(Boolean).join(' ') || null;

    const hubLinks = hubResult.status === 'fulfilled' ? (hubResult.value?.links || []) : [];
    const instLinks = instResult.status === 'fulfilled' ? instResult.value : [];
    const linksTransparencia = mergeLinks.mergeTransparenciaLinks(
      camaraTransp.buildLinksTransparenciaPrefeitura(),
      gtResumo?.linksPortal,
      hubLinks,
      instLinks,
    );

    const result = {
      ...scrapeResult.buildPrefeituraPayload({
        contratos,
        licitacoes,
        diariosOficiais: diariosStrings,
        diarios,
        secretarias,
        publicacoes,
        obras,
        lrf,
        gestores,
        linksTransparencia,
        resumoFinanceiro,
        folhaPagamento,
        saaeResumo,
        fonte: fonteParts.join(' + ') || 'https://www.caninde.ce.gov.br/acessoainformacao.php',
        fontesUtilizadas: merged.fontesUtilizadas,
        exercicio: year,
        scrapeError: upstreamScrapeError,
      }),
      scrapedAt: now(),
    };
    const stabilized = preservePrefeituraOnDegraded(result, cache.prefeitura);
    attachCharts(stabilized, cache.camara);

    cache.prefeitura = stabilized;
    cache.lastUpdated.prefeitura = now();
    console.log(`[Prefeitura] OK — ${stabilized.contratos.length} contratos, ${stabilized.licitacoes.length} licitações`
      + (stabilized.folhaPagamento?.porSetor?.length ? `, folha ${stabilized.folhaPagamento.porSetor.length} setores` : '')
      + (stabilized.saaeResumo?.disponivel ? ', SAAE OK' : '')
      + (stabilized.resumoFinanceiro?.gtDisponivel ? ', GT financeiro OK' : '')
      + (sstFolha?.disponivel ? ', SST pessoal OK' : ''));
    if (stabilized.error) console.warn(`[Prefeitura] aviso: ${stabilized.error}`);
    return stabilized;
  } catch (err) {
    console.error('[Prefeitura] erro no scraping:', err.message);
    if (cache.prefeitura) return cache.prefeitura;
    return { ...scrapeResult.basicPrefeituraShell(err.message), scrapedAt: now() };
  }
}

// ─── scraper: Câmara Municipal de Canindé/CE (cmcaninde.ce.gov.br) ───────────
async function scrapeCamara() {
  return scrapeLock.run('camara', scrapeCamaraInner);
}

async function scrapeCamaraInner() {
  console.log('[Câmara] iniciando scraping (Canindé/CE)...');
  try {
    const [wpResult, htmlResult, portalResult] = await Promise.allSettled([
      camaraWp.scrapeCamaraWp(scrapeHttp, { pageDelayMs: config.wpPageDelayMs }),
      scraperCamara.scrapeCamaraHtml(scrapeHttp, cheerio),
      camaraPortal.scrapeCamaraPortal(scrapeHttp, cheerio),
    ]);

    const wpBundle = wpResult.status === 'fulfilled' ? wpResult.value : null;
    const htmlBundle = htmlResult.status === 'fulfilled' ? htmlResult.value : null;
    const portalBundle = portalResult.status === 'fulfilled' ? portalResult.value : null;

    if (wpResult.status === 'rejected') {
      console.warn('[Câmara] WP REST indisponível:', wpResult.reason?.message || wpResult.reason);
    }
    if (htmlResult.status === 'rejected') {
      console.warn('[Câmara] HTML indisponível:', htmlResult.reason?.message || htmlResult.reason);
    }
    if (portalResult.status === 'rejected') {
      console.warn('[Câmara] Portal transparência indisponível:', portalResult.reason?.message || portalResult.reason);
    }

    const merged = mergeCamara.mergeCamaraSources(wpBundle || {}, htmlBundle || {});
    const documentosTransparencia = portalBundle?.documentosTransparencia || [];
    const fontesUtilizadas = [
      ...(merged.fontesUtilizadas || []),
      ...(portalBundle?.fontesUtilizadas || []),
    ].filter((v, i, arr) => arr.indexOf(v) === i);

    console.log(
      `[Câmara] merge — ${merged.parlamentares.length} vereadores, ${merged.sessoes.length} sessões`
      + `, ${documentosTransparencia.length} docs portal`
      + ` (fontes: ${fontesUtilizadas.join('+') || 'nenhuma'})`,
    );

    const camaraScrapeError = [
      wpResult.status === 'rejected' ? `WP: ${wpResult.reason?.message || wpResult.reason}` : null,
      htmlResult.status === 'rejected'
        ? `HTML: ${htmlResult.reason?.message || htmlResult.reason}`
        : (htmlBundle?.scrapeError || null),
      portalResult.status === 'rejected' ? `Portal: ${portalResult.reason?.message || portalResult.reason}` : null,
    ].filter(Boolean).join(' ') || null;

    const result = {
      ...scrapeResult.buildCamaraPayload({
        parlamentares: merged.parlamentares,
        sessoes: merged.sessoes,
        materias: merged.materias,
        mesaDiretora: merged.mesaDiretora,
        documentosTransparencia,
        linksTransparencia: camaraTransp.buildLinksTransparenciaCamara(),
        fonte: merged.fonte,
        fontesUtilizadas,
        scrapeError: camaraScrapeError,
      }),
      scrapedAt: now(),
    };
    const stabilized = preserveCamaraOnDegraded(result, cache.camara);
    attachCharts(cache.prefeitura, stabilized);

    cache.camara = stabilized;
    cache.lastUpdated.camara = now();
    console.log(`[Câmara] OK — ${stabilized.parlamentares.length} parlamentares, ${stabilized.sessoes.length} sessões`);
    if (stabilized.error) console.warn(`[Câmara] aviso: ${stabilized.error}`);
    else if (merged.parlamentares.length > 0) {
      console.log(`[Câmara] vereadores: ${merged.parlamentares.map((p) => p.nome).join(', ')}`);
    }
    return stabilized;
  } catch (err) {
    console.error('[Câmara] erro no scraping:', err.message);
    if (cache.camara) return cache.camara;
    return { ...scrapeResult.basicCamaraShell(err.message), scrapedAt: now() };
  }
}

async function payloadForSource(source, forceScrape, exercicio) {
  if (forceScrape && !refreshGuard.canRefresh(source)) {
    const waitSec = Math.ceil(refreshGuard.remainingMs(source) / 1000);
    console.warn(`[WS] refresh ignorado (${source}): aguarde ${waitSec}s (cooldown)`);
    forceScrape = false;
  }
  if (source === 'prefeitura') {
    const cachedYear = cache.prefeitura?.resumo?.exercicio;
    const needsYear = exercicio && cachedYear && Number(cachedYear) !== Number(exercicio);
    if (forceScrape || !cache.prefeitura || needsYear) {
      if (forceScrape) refreshGuard.markRefreshed('prefeitura');
      if (exercicio) pendingPrefeituraExercicio = Number(exercicio);
      return scrapePrefeitura();
    }
    return cache.prefeitura;
  }
  if (source === 'camara') {
    if (forceScrape || !cache.camara) {
      if (forceScrape) refreshGuard.markRefreshed('camara');
      return scrapeCamara();
    }
    return cache.camara;
  }
  return null;
}

// ─── HTTP + WebSocket (mesma porta; /health para hospedagem) ─────────────────
const httpServer = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const cors = corsHeaders(origin);

  if (req.method === 'OPTIONS') {
    handleOptionsPreflight(req, res);
    return;
  }

  const path = (req.url || '/').split('?')[0];
  if (path === '/health' || path === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json', ...cors });
    res.end(JSON.stringify({
      ok: true,
      service: 'transparencia-caninde-ws',
      wsClients: wss.clients.size,
      lastUpdated: cache.lastUpdated,
      cache: {
        prefeitura: {
          contratos: cache.prefeitura?.contratos?.length ?? 0,
          licitacoes: cache.prefeitura?.licitacoes?.length ?? 0,
          secretarias: cache.prefeitura?.secretarias?.length ?? 0,
          error: cache.prefeitura?.error || null,
        },
        camara: {
          parlamentares: cache.camara?.parlamentares?.length ?? 0,
          sessoes: cache.camara?.sessoes?.length ?? 0,
          error: cache.camara?.error || null,
        },
      },
    }));
    return;
  }
  if (path === '/media' && req.method === 'GET') {
    await handleMediaProxy(req, res, scrapeHttp, cors);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain', ...cors });
  res.end('Not Found');
});

const wss = new WebSocket.Server({ server: httpServer });

wss.on('connection', (ws, req) => {
  const ip = extractClientIp(req);

  if (!wsHandler.checkWsAuth(req, config.wsAuthToken)) {
    ws.close(4001, 'Unauthorized');
    console.warn(`[WS] conexão recusada (auth): ${ip}`);
    return;
  }

  if (!rateLimit(ip)) {
    ws.close(4029, 'Too Many Requests');
    console.warn(`[WS] rate limit: ${ip}`);
    return;
  }

  console.log(`[WS] cliente conectado: ${ip}  total: ${wss.clients.size}`);

  if (cache.prefeitura) {
    ws.send(JSON.stringify({ type: 'PREFEITURA_DATA', payload: cache.prefeitura, timestamp: now() }));
  }
  if (cache.camara) {
    ws.send(JSON.stringify({ type: 'CAMARA_DATA', payload: cache.camara, timestamp: now() }));
  }

  ws.send(JSON.stringify({
    type: 'SERVER_STATUS',
    payload: wsHandler.buildServerStatusPayload(cache, {
      prefeitura: PREF_INTERVAL,
      camara: CAMARA_INTERVAL,
    }),
    timestamp: now(),
  }));

  ws.on('message', async (raw) => {
    if (!rateLimit(ip)) {
      ws.send(JSON.stringify({
        type: 'ERROR',
        payload: { message: 'Rate limit excedido' },
        timestamp: now(),
      }));
      return;
    }

    try {
      const msg = wsHandler.parseWsMessage(raw);
      console.log(`[WS] mensagem recebida: ${msg.type}`);

      const responses = wsHandler.handleWsMessage(msg);
      for (const r of responses) {
        let payload = r.payload;
        if (r.detailRequest) {
          try {
            const detail = await detailHandler.loadDetail(r.entity, r.entityId);
            payload = {
              entity: detail.entity || r.entity,
              entityId: detail.entityId || r.entityId,
              error: detail.error || null,
              parlamentar: detail.parlamentar,
              materia: detail.materia,
              secretaria: detail.secretaria,
              contrato: detail.contrato,
              licitacao: detail.licitacao,
              sessao: detail.sessao,
              publicacao: detail.publicacao,
              paginaPortal: detail.paginaPortal,
              gestores: detail.gestores,
              institucional: detail.institucional,
            };
          } catch (err) {
            payload = {
              entity: r.entity,
              entityId: r.entityId,
              error: err.message,
            };
          }
        } else if (r.source) {
          payload = await payloadForSource(r.source, r.forceScrape, r.exercicio);
        }
        const envelope = { type: r.type, timestamp: r.timestamp || now() };
        if (payload !== undefined) envelope.payload = payload;

        if (r.broadcast) {
          broadcast(wss, r.type, payload);
        } else {
          ws.send(JSON.stringify(envelope));
        }
      }
    } catch (e) {
      ws.send(JSON.stringify({ type: 'ERROR', payload: { message: e.message }, timestamp: now() }));
    }
  });

  ws.on('close', () => console.log(`[WS] cliente desconectado. total: ${wss.clients.size}`));
  ws.on('error', (e) => console.error('[WS] erro no cliente:', e.message));
});

// ─── ciclos periódicos de scraping ───────────────────────────────────────────
async function initAndSchedule() {
  console.log('[Init] fazendo scraping inicial...');
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const pref = await scrapePrefeitura();
      const hasPrefData = (pref?.contratos?.length ?? 0) > 0
        || (pref?.secretarias?.length ?? 0) > 0
        || (pref?.licitacoes?.length ?? 0) > 0;
      cache.prefeitura = pref;
      if (hasPrefData || attempt === 2) break;
      console.warn(`[Init] prefeitura sem dados (tentativa ${attempt}/2), repetindo em 5s...`);
      await sleep(5000);
    } catch (err) {
      console.error('[Init] prefeitura falhou:', err.message);
      if (attempt === 2) break;
      await sleep(5000);
    }
  }
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const cam = await scrapeCamara();
      const hasCamData = (cam?.parlamentares?.length ?? 0) > 0
        || (cam?.sessoes?.length ?? 0) > 0;
      cache.camara = cam;
      if (hasCamData || attempt === 2) break;
      console.warn(`[Init] câmara sem dados (tentativa ${attempt}/2), repetindo em 5s...`);
      await sleep(5000);
    } catch (err) {
      console.error('[Init] câmara falhou:', err.message);
      if (attempt === 2) break;
      await sleep(5000);
    }
  }
  console.log('[Init] scraping inicial concluído.');

  setInterval(async () => {
    const data = await scrapePrefeitura();
    if (data) broadcast(wss, 'PREFEITURA_DATA', data);
  }, PREF_INTERVAL);

  setInterval(async () => {
    const data = await scrapeCamara();
    if (data) broadcast(wss, 'CAMARA_DATA', data);
  }, CAMARA_INTERVAL);
}

httpServer.listen(PORT, () => {
  console.log(`\n🚀 Servidor WebSocket rodando na porta ${PORT}`);
  console.log(`   ws://localhost:${PORT}`);
  console.log(`   health: http://localhost:${PORT}/health`);
  console.log(`   NODE_ENV=${process.env.NODE_ENV || 'development'} TLS verify=${config.isProduction}`);
  if (config.wsAuthToken) console.log('   Autenticação WS: token obrigatório (?token=...)');
  console.log('');
  initAndSchedule();
});

httpServer.on('error', (err) => console.error('[WS Server] erro:', err));
