'use strict';

const BASE = 'https://www.caninde.ce.gov.br';
const { parseContratoHtmlRow } = require('./contrato-html');
const { scrapeGestoresFromHtml } = require('./gestor-html');

function scrapeSecretariasFromHtml($m) {
  const secretarias = [];
  const seen = new Set();
  $m('a[href*="secretaria.php?sec="]').each((_, el) => {
    const href = $m(el).attr('href') || '';
    const m = href.match(/sec=(\d+)/);
    const id = m ? m[1] : '';
    const nome = $m(el).text().trim();
    if (!nome || seen.has(id || nome)) return;
    seen.add(id || nome);
    secretarias.push({
      id,
      nome,
      secretario: '',
      url: href.startsWith('http') ? href : `${BASE}/${href.replace(/^\//, '')}`,
      contato: { email: '', telefone: '', whatsapp: '', endereco: '', horarioFuncionamento: '' },
    });
  });
  return secretarias;
}

function scrapeContratos($c, limit = 30) {
  const contratos = [];
  $c('table tbody tr').each((i, row) => {
    if (i >= limit) return false;
    const cols = $c(row).find('td');
    if (cols.length < 3) return;
    const texts = cols.map((_, td) => $c(td).text().trim()).get();
    const link = $c(row).find('a').attr('href') || '';
    const parsed = parseContratoHtmlRow(texts, link);
    if (!parsed || (!parsed.numero && !parsed.objeto)) return;
    contratos.push({
      ...parsed,
      url: parsed.url.startsWith('http')
        ? parsed.url
        : (parsed.url ? `${BASE}/${parsed.url.replace(/^\//, '')}` : ''),
    });
  });
  return contratos;
}

function scrapeLicitacoes() {
  // licitacao.php lista apenas comissão e locais — licitações reais vêm do JSON (dados abertos).
  return [];
}

function resolveUrl(href) {
  if (!href || typeof href !== 'string') return '';
  const t = href.trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return t;
  return `${BASE}${t.startsWith('/') ? '' : '/'}${t}`;
}

function scrapeDiarios($d, limit = 15) {
  const diarios = [];
  $d('table tbody tr, .lista-publicacoes li, ul.publicacoes li').each((i, el) => {
    if (i >= limit) return false;
    const txt = $d(el).text().trim();
    if (txt.length > 5) diarios.push(txt.substring(0, 200));
  });
  return diarios;
}

function scrapeDiariosEstruturados($d, limit = 30) {
  const diarios = [];
  $d("a.list-group-item[href*='diario/']").each((i, el) => {
    if (i >= limit) return false;
    const href = $d(el).attr('href') || '';
    const pdfUrl = resolveUrl(href);
    const text = $d(el).text().replace(/\s+/g, ' ').trim();
    const numM = text.match(/DIÁRIO:\s*(\d+\/\d+)/i);
    const dateM = text.match(/(\d{2}\/\d{2}\/\d{4})/);
    const idM = href.match(/diario\/(\d+)\//);
    if (!pdfUrl) return;
    diarios.push({
      id: idM ? idM[1] : String(i + 1),
      titulo: numM ? `Diário ${numM[1]}` : text.substring(0, 120),
      numero: numM ? numM[1] : '',
      data: dateM ? dateM[1] : '',
      pdfUrl,
      url: pdfUrl,
    });
  });
  return diarios;
}

async function scrapePrefeituraHtml(http, cheerio, limits = {}) {
  const maxContratos = limits.contratos ?? 30;
  const maxDiarios = limits.diarios ?? 15;
  const maxSecretarias = limits.secretarias ?? 20;

  const [mainRes, contratosRes, diarioRes, gestoresRes] = await Promise.allSettled([
    http.get(`${BASE}/acessoainformacao.php`),
    http.get(`${BASE}/contratos.php`),
    http.get(`${BASE}/diariolista.php`),
    http.get(`${BASE}/gestores.php`, { responseType: 'text', transformResponse: [(r) => r] }),
  ]);

  const failures = [];
  const collectError = (page, res) => {
    if (res.status === 'rejected') {
      const msg = res.reason?.message || String(res.reason);
      failures.push(`${page}: ${msg}`);
      console.warn(`[Prefeitura HTML] ${page} falhou:`, msg);
    }
  };
  collectError('acessoainformacao.php', mainRes);
  collectError('contratos.php', contratosRes);
  collectError('diariolista.php', diarioRes);
  collectError('gestores.php', gestoresRes);

  const secretarias = mainRes.status === 'fulfilled'
    ? scrapeSecretariasFromHtml(cheerio.load(mainRes.value.data)).slice(0, maxSecretarias)
    : [];
  const contratos = contratosRes.status === 'fulfilled'
    ? scrapeContratos(cheerio.load(contratosRes.value.data), maxContratos)
    : [];
  const gestores = gestoresRes.status === 'fulfilled'
    ? scrapeGestoresFromHtml(gestoresRes.value.data, cheerio)
    : [];
  const diarios = diarioRes.status === 'fulfilled'
    ? scrapeDiarios(cheerio.load(diarioRes.value.data), maxDiarios)
    : [];
  const diariosEstruturados = diarioRes.status === 'fulfilled'
    ? scrapeDiariosEstruturados(cheerio.load(diarioRes.value.data), maxDiarios)
    : [];

  const tag = (list) => list.map((item) => ({ ...item, fonteOrigem: 'html' }));

  return {
    contratos: tag(contratos),
    licitacoes: tag(scrapeLicitacoes()),
    gestores: tag(gestores),
    secretarias: tag(secretarias),
    diarios,
    diariosEstruturados,
    fonte: `${BASE}/acessoainformacao.php (HTML)`,
    scrapeError: failures.length > 0 ? `HTML parcial (${failures.join('; ')})` : null,
  };
}

module.exports = {
  BASE,
  scrapeSecretariasFromHtml,
  scrapeContratos,
  scrapeLicitacoes,
  scrapeDiarios,
  scrapeDiariosEstruturados,
  scrapePrefeituraHtml,
};
