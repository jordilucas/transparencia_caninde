package br.gov.caninde.transparencia.domain

import kotlinx.serialization.Serializable

// ─── Mensagens WebSocket ──────────────────────────────────────────────────────

@Serializable
data class WsMessage(
    val type: String,
    val payload: WsPayload? = null,
    val timestamp: String = "",
)

@Serializable
data class WsPayload(
    val municipio: String? = null,
    val estado: String? = null,
    val fonte: String? = null,
    val contratos: List<Contrato>? = null,
    val licitacoes: List<Licitacao>? = null,
    val diariosOficiais: List<String>? = null,
    val diarios: List<DiarioOficial>? = null,
    val secretarias: List<Secretaria>? = null,
    val publicacoes: List<Publicacao>? = null,
    val obras: List<Obra>? = null,
    val lrf: List<LrfDocumento>? = null,
    val linksTransparencia: List<LinkExterno>? = null,
    val resumoFinanceiro: ResumoFinanceiroPortal? = null,
    val folhaPagamento: FolhaPagamentoResumo? = null,
    val saaeResumo: SaaeResumo? = null,
    val resumo: ResumoPrefeitura? = null,
    val resumoCamara: ResumoCamara? = null,
    val scrapedAt: String? = null,
    val error: String? = null,
    val parlamentares: List<Parlamentar>? = null,
    val sessoes: List<Sessao>? = null,
    val materias: List<Materia>? = null,
    val mesaDiretora: List<MembroMesa>? = null,
    val documentosTransparencia: List<DocumentoCamara>? = null,
    val documentoCamara: DocumentoCamara? = null,
    val graficos: GraficosPayload? = null,
    val entity: String? = null,
    val entityId: String? = null,
    val gestores: List<Gestor>? = null,
    val institucional: Institucional? = null,
    val parlamentar: Parlamentar? = null,
    val materia: Materia? = null,
    val secretaria: Secretaria? = null,
    val contrato: Contrato? = null,
    val licitacao: Licitacao? = null,
    val sessao: Sessao? = null,
    val publicacao: Publicacao? = null,
    val paginaPortal: PaginaPortal? = null,
    val version: String? = null,
    val sources: List<String>? = null,
    val intervals: Intervals? = null,
    val lastUpdated: LastUpdated? = null,
    val source: String? = null,
    val message: String? = null,
)

@Serializable
data class Contato(
    val email: String = "",
    val telefone: String = "",
    val whatsapp: String = "",
    val endereco: String = "",
    val horarioFuncionamento: String = "",
)

@Serializable
data class Institucional(
    val orgao: String = "",
    val endereco: String = "",
    val contato: Contato = Contato(),
    val siteUrl: String = "",
)

@Serializable
data class Gestor(
    val nome: String = "",
    val cargo: String = "",
    val foto: String = "",
    val contato: Contato = Contato(),
)

@Serializable
data class DetalheCampo(
    val rotulo: String = "",
    val valor: String = "",
)

@Serializable
data class DetalheAnexo(
    val titulo: String = "",
    val url: String = "",
    val extensao: String = "",
)

@Serializable
data class Contrato(
    val id: String = "",
    val numero: String = "",
    val objeto: String = "",
    val valor: String = "",
    val empresa: String = "",
    val data: String = "",
    val url: String = "",
    val cnpjCredor: String = "",
    val secretaria: String = "",
    val modalidade: String = "",
    val pdfUrl: String = "",
    val dataPublicacao: String = "",
    val vigenciaInicio: String = "",
    val vigenciaFim: String = "",
    val vigenciaStatus: String = "",
    val camposExtras: List<DetalheCampo> = emptyList(),
    val anexos: List<DetalheAnexo> = emptyList(),
)

@Serializable
data class Licitacao(
    val id: String = "",
    val numero: String = "",
    val modalidade: String = "",
    val objeto: String = "",
    val situacao: String = "",
    val url: String = "",
    val dataAbertura: String = "",
    val horaAbertura: String = "",
    val valorEstimado: String = "",
    val tipoJulgamento: String = "",
    val plataformaEletronica: String = "",
    val camposExtras: List<DetalheCampo> = emptyList(),
    val anexos: List<DetalheAnexo> = emptyList(),
    val andamentos: List<String> = emptyList(),
)

@Serializable
data class DiarioOficial(
    val id: String = "",
    val titulo: String = "",
    val numero: String = "",
    val data: String = "",
    val pdfUrl: String = "",
    val url: String = "",
)

@Serializable
data class GtFornecedorResumo(
    val nome: String = "",
    val cnpj: String = "",
    val valor: String = "",
)

@Serializable
data class GtRemessa(
    val dataUltimaRemessa: String = "",
    val dataPrimeiroMovimento: String = "",
    val dataUltimoMovimento: String = "",
    val dataConsulta: String = "",
)

@Serializable
data class GtConvenio(
    val numero: String = "",
    val objeto: String = "",
    val parceiro: String = "",
    val valor: String = "",
    val situacao: String = "",
    val url: String = "",
)

@Serializable
data class GtReceitaRubrica(
    val nome: String = "",
    val codigo: String = "",
    val valorFormatado: String = "",
    val valorNumerico: Double = 0.0,
)

@Serializable
data class ComparativoAnoFinanceiro(
    val exercicio: Int = 0,
    val disponivel: Boolean = false,
    val receitaPrevista: String = "",
    val receitaPrevistaNumerico: Double = 0.0,
    val receitaArrecadada: String = "",
    val receitaArrecadadaNumerico: Double = 0.0,
    val despesaTotal: String = "",
    val despesaTotalNumerico: Double = 0.0,
    val folhaPagamento: String = "",
    val folhaPagamentoNumerico: Double = 0.0,
    val fornecedores: String = "",
    val fornecedoresNumerico: Double = 0.0,
    val pesoFolhaPercentual: String = "",
)

@Serializable
data class ComparativoVariacaoItem(
    val nome: String = "",
    val valorBase: String = "",
    val valorAtual: String = "",
    val diferenca: String = "",
    val diferencaNumerica: Double = 0.0,
    val percentual: String = "",
    val percentualNumerico: Double = 0.0,
)

@Serializable
data class ComparativoGastosResumo(
    val fonte: String = "",
    val periodoJanela: String = "",
    val anoBase: Int = 0,
    val anoAtual: Int = 0,
    val anosDisponiveis: List<Int> = emptyList(),
    val anosSemDados: List<Int> = emptyList(),
    val receitaPrevistaVariacao: String = "",
    val receitaArrecadadaVariacao: String = "",
    val despesaTotalVariacao: String = "",
    val folhaPagamentoVariacao: String = "",
    val fornecedoresVariacao: String = "",
    val anos: List<ComparativoAnoFinanceiro> = emptyList(),
    val topVariacoesFolha: List<ComparativoVariacaoItem> = emptyList(),
    val topVariacoesFornecedores: List<ComparativoVariacaoItem> = emptyList(),
    val observacao: String = "",
)

@Serializable
data class ResumoFinanceiroPortal(
    val totalContratosValor: String = "",
    val totalContratos: Int = 0,
    val contratosPeriodoReferencia: String = "",
    val licitacoesAbertas: Int = 0,
    val exercicio: Int = 0,
    val gtReceitasUrl: String = "",
    val gtDespesasUrl: String = "",
    val receitaArrecadada: String = "",
    val receitaPrevista: String = "",
    val despesaPaga: String = "",
    val percentualArrecadacao: String = "",
    val periodoReferencia: String = "",
    val dadosAtualizadosEm: String = "",
    val consultadoEm: String = "",
    val topFornecedores: List<GtFornecedorResumo> = emptyList(),
    val linksFinanceiros: List<LinkExterno> = emptyList(),
    val gtReceitasPainelUrl: String = "",
    val gtDespesasPainelUrl: String = "",
    val gtDadosAbertosUrl: String = "",
    val gtFonte: String = "",
    val gtDisponivel: Boolean = false,
    val linksPortal: List<LinkExterno> = emptyList(),
    val remessa: GtRemessa? = null,
    val ultimaRemessa: String = "",
    val convenios: List<GtConvenio> = emptyList(),
    val gtConveniosUrl: String = "",
    val receitasPorRubrica: List<GtReceitaRubrica> = emptyList(),
    val comparativoGastos: ComparativoGastosResumo? = null,
    val aviso: String = "",
)

@Serializable
data class FolhaCompetencia(
    val competencia: String = "",
    val tipoFolha: String = "",
    val proventos: String = "",
    val descontos: String = "",
    val liquido: String = "",
)

@Serializable
data class FolhaSetorResumo(
    val secretaria: String = "",
    val codigoOrgao: String = "",
    val totalPago: String = "",
    val totalPagoNumerico: Double = 0.0,
    val quantidadePagamentos: Int = 0,
)

@Serializable
data class FolhaPessoalAgregado(
    val nome: String = "",
    val servidores: Int = 0,
    val bruto: String = "",
    val brutoNumerico: Double = 0.0,
    val desconto: String = "",
    val liquido: String = "",
    val liquidoNumerico: Double = 0.0,
    val lei: String = "",
)

@Serializable
data class FolhaPagamentoResumo(
    val exercicio: Int = 0,
    val referenciaExercicio: Int = 0,
    val referenciaCompetencia: String = "",
    val competencias: List<FolhaCompetencia> = emptyList(),
    val porSetor: List<FolhaSetorResumo> = emptyList(),
    val porNatureza: List<FolhaPessoalAgregado> = emptyList(),
    val porFuncao: List<FolhaPessoalAgregado> = emptyList(),
    val competenciaSst: String = "",
    val totalServidoresSst: Int = 0,
    val totalPagoSetores: String = "",
    val avisoPrivacidade: String = "",
    val avisoDados: String = "",
    val fontePorSetor: String = "",
    val fonteUrl: String = "",
    val fontePagamentosUrl: String = "",
    val fonteSstUrl: String = "",
    val gtConsultaUrl: String = "",
)

@Serializable
data class SaaeLinhaFinanceira(
    val descricao: String = "",
    val valor: String = "",
    val tipo: String = "",
)

@Serializable
data class SaaePagamento(
    val data: String = "",
    val credor: String = "",
    val valor: String = "",
    val natureza: String = "",
    val documento: String = "",
)

@Serializable
data class SaaeResumo(
    val exercicio: Int = 0,
    val titulo: String = "",
    val codigoOrgao: String = "",
    val folhaPagamento: String = "",
    val totalDespesasGt: String = "",
    val totalPagamentosOrgao: String = "",
    val quantidadePagamentosOrgao: Int = 0,
    val totalContratos: String = "",
    val quantidadeContratos: Int = 0,
    val quantidadeLicitacoes: Int = 0,
    val linhasFinanceiras: List<SaaeLinhaFinanceira> = emptyList(),
    val pagamentos: List<SaaePagamento> = emptyList(),
    val contratos: List<Contrato> = emptyList(),
    val licitacoes: List<Licitacao> = emptyList(),
    val links: List<LinkExterno> = emptyList(),
    val fonte: String = "",
    val aviso: String = "",
    val dadosAtualizadosEm: String = "",
    val orgaoNome: String = "",
    val disponivel: Boolean = false,
)

@Serializable
data class Publicacao(
    val id: String = "",
    val titulo: String = "",
    val tipo: String = "",
    val data: String = "",
    val url: String = "",
    val resumo: String = "",
    val linkArquivo: String = "",
    val camposExtras: List<DetalheCampo> = emptyList(),
    val anexos: List<DetalheAnexo> = emptyList(),
)

@Serializable
data class Obra(
    val id: String = "",
    val titulo: String = "",
    val descricao: String = "",
    val valor: String = "",
    val secretaria: String = "",
    val situacao: String = "",
    val data: String = "",
    val url: String = "",
)

@Serializable
data class LrfDocumento(
    val id: String = "",
    val titulo: String = "",
    val tipo: String = "",
    val exercicio: String = "",
    val data: String = "",
    val url: String = "",
)

@Serializable
data class PaginaPortal(
    val titulo: String = "",
    val url: String = "",
    val categoria: String = "",
    val resumo: String = "",
    val origem: String = "",
    val camposExtras: List<DetalheCampo> = emptyList(),
    val anexos: List<DetalheAnexo> = emptyList(),
    val aviso: String = "",
)

@Serializable
data class LinkExterno(
    val titulo: String = "",
    val url: String = "",
    val categoria: String = "",
    val secao: String = "",
)

@Serializable
data class SecretariaResumoFinanceiro(
    val totalContratos: Int = 0,
    val totalLicitacoes: Int = 0,
    val totalProjetosAndamento: Int = 0,
    val totalGastos: String = "",
)

@Serializable
data class ProjetoAndamento(
    val titulo: String = "",
    val tipo: String = "",
    val situacao: String = "",
    val valor: String = "",
    val url: String = "",
    val numero: String = "",
)

@Serializable
data class Secretaria(
    val id: String = "",
    val nome: String = "",
    val secretario: String = "",
    val cargoGestor: String = "",
    val url: String = "",
    val contato: Contato = Contato(),
    val resumoFinanceiro: SecretariaResumoFinanceiro = SecretariaResumoFinanceiro(),
    val contratos: List<Contrato> = emptyList(),
    val licitacoes: List<Licitacao> = emptyList(),
    val projetosAndamento: List<ProjetoAndamento> = emptyList(),
)

@Serializable
data class ResumoPrefeitura(
    val totalContratos: Int = 0,
    val totalLicitacoes: Int = 0,
    val totalPublicacoes: Int = 0,
    val totalObras: Int = 0,
    val totalLrf: Int = 0,
    val exercicio: Int = 2025,
    val fontesUtilizadas: List<String> = emptyList(),
)

@Serializable
data class Parlamentar(
    val nome: String = "",
    val nomeCompleto: String = "",
    val partido: String = "",
    val cargo: String = "",
    val vinculo: String = "",
    val legislatura: String = "",
    val foto: String = "",
    val slug: String = "",
    val profileUrl: String = "",
    val totalMaterias: Int = 0,
    val totalSessoes: Int = 0,
    val mandatoInicio: String = "",
    val mandatoFim: String = "",
    val naturalidade: String = "",
    val dataNascimento: String = "",
    val estadoCivil: String = "",
    val sessoesPresentes: List<Sessao> = emptyList(),
    val modifiedAt: String = "",
    val contato: Contato = Contato(),
    val biografia: String = "",
)

fun Parlamentar.withoutContato(): Parlamentar = copy(contato = Contato())

@Serializable
data class Sessao(
    val titulo: String = "",
    val data: String = "",
    val url: String = "",
    val slug: String = "",
    val resumo: String = "",
    val modifiedAt: String = "",
    val videoEmbedUrl: String = "",
    val camposExtras: List<DetalheCampo> = emptyList(),
    val anexos: List<DetalheAnexo> = emptyList(),
)

@Serializable
data class Materia(
    val titulo: String = "",
    val tipo: String = "",
    val slug: String = "",
    val url: String = "",
    val autor: String = "",
    val dataPublicacao: String = "",
    val pdfUrl: String = "",
    val resumo: String = "",
    val modifiedAt: String = "",
)

@Serializable
data class MembroMesa(
    val nome: String = "",
    val cargo: String = "",
)

@Serializable
data class DocumentoCamara(
    val titulo: String = "",
    val data: String = "",
    val url: String = "",
    val categoria: String = "",
    val resumo: String = "",
    val camposExtras: List<DetalheCampo> = emptyList(),
    val anexos: List<DetalheAnexo> = emptyList(),
)

@Serializable
data class ResumoCamara(
    val totalParlamentares: Int = 0,
    val totalSessoes2025: Int = 0,
    val totalMaterias: Int = 0,
    val totalDocumentosTransparencia: Int = 0,
    val exercicio: Int = 2025,
    val fontesUtilizadas: List<String> = emptyList(),
)

@Serializable
data class ChartSeries(
    val titulo: String = "",
    val labels: List<String> = emptyList(),
    val valores: List<Int> = emptyList(),
)

@Serializable
data class GraficosPayload(
    val prefeitura: List<ChartSeries> = emptyList(),
    val camara: List<ChartSeries> = emptyList(),
)

@Serializable
data class Intervals(
    val prefeitura: Long = 60000,
    val camara: Long = 90000,
)

@Serializable
data class LastUpdated(
    val prefeitura: String? = null,
    val camara: String? = null,
)

// ─── Detalhe (UI) ───────────────────────────────────────────────────────────

enum class DetailEntity {
    Vereador, Materia, Secretaria, Contrato, Licitacao, Sessao, Gestores,
    InstitucionalCamara, InstitucionalPrefeitura, Publicacao, PaginaPortal,
    DocumentoCamara,
}

data class DetailUiState(
    val isLoading: Boolean = false,
    val entity: DetailEntity? = null,
    val entityId: String = "",
    val payload: WsPayload? = null,
    val error: String? = null,
)

sealed class ConnectionState {
    object Connecting : ConnectionState()
    object Connected : ConnectionState()
    object Reconnecting : ConnectionState()
    object Error : ConnectionState()
}

@Serializable
data class PrefeituraUiState(
    val isLoading: Boolean = true,
    val contratos: List<Contrato> = emptyList(),
    val licitacoes: List<Licitacao> = emptyList(),
    val gestores: List<Gestor> = emptyList(),
    val diariosOficiais: List<String> = emptyList(),
    val diarios: List<DiarioOficial> = emptyList(),
    val publicacoes: List<Publicacao> = emptyList(),
    val obras: List<Obra> = emptyList(),
    val lrf: List<LrfDocumento> = emptyList(),
    val secretarias: List<Secretaria> = emptyList(),
    val linksTransparencia: List<LinkExterno> = emptyList(),
    val resumoFinanceiro: ResumoFinanceiroPortal? = null,
    val folhaPagamento: FolhaPagamentoResumo? = null,
    val saaeResumo: SaaeResumo? = null,
    val graficos: GraficosPayload? = null,
    val resumo: ResumoPrefeitura = ResumoPrefeitura(),
    val lastUpdated: String = "",
    val error: String? = null,
)

@Serializable
data class CamaraUiState(
    val isLoading: Boolean = true,
    val parlamentares: List<Parlamentar> = emptyList(),
    val sessoes: List<Sessao> = emptyList(),
    val materias: List<Materia> = emptyList(),
    val mesaDiretora: List<MembroMesa> = emptyList(),
    val documentosTransparencia: List<DocumentoCamara> = emptyList(),
    val linksTransparencia: List<LinkExterno> = emptyList(),
    val graficos: GraficosPayload? = null,
    val resumo: ResumoCamara = ResumoCamara(),
    val lastUpdated: String = "",
    val error: String? = null,
)
