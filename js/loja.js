/* =========================================================
   LOJA (lida de uma Google Sheet, como as notícias e os jogos)
   ---------------------------------------------------------
   Produtos, preços, stock, dados de pagamento e avisos editam-se
   na folha de cálculo. As regras estão na folha "Instruções".

   Requer o PapaParse carregado ANTES deste ficheiro.
   ========================================================= */

// Endereço do programa da Google Sheet (folha "Instruções"): começa por https://script.google.com/ e acaba em /exec
// Enquanto estiver vazio, a loja mostra os dados de exemplo da pasta dados/ e não aceita encomendas.
const URL_LOJA = 'https://script.google.com/macros/s/AKfycbzRLS2iJFjJlaXwQTiOuVLUi-vo0Ilp3GVG6gX5aQGKLbB6cuR0EAnUSyCCovMw-Sig/exec';

/* ---------- não é preciso mexer daqui para baixo ---------- */

async function carregarLoja() {
    const semAcentos = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const sim = t => semAcentos(t) === 'sim';
    const slug = t => semAcentos(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    async function lerDados() {
        if (!URL_LOJA) {
            const [produtos, configuracao, destaques] = await Promise.all(
                ['dados/loja-produtos.csv', 'dados/loja-configuracao.csv', 'dados/loja-destaques.csv'].map(lerFolha));
            return { produtos, configuracao, destaques };
        }
        const res = await fetch(URL_LOJA, { signal: AbortSignal.timeout(30000) });
        const dados = await res.json();
        if (!dados.ok) throw new Error(dados.erro);
        return dados;
    }

    async function lerFolha(url) {
        const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
        if (!res.ok) throw new Error(`${url}: ${res.status}`);
        return Papa.parse(await res.text(), { header: true, skipEmptyLines: 'greedy', transformHeader: h => h.trim() }).data;
    }

    // aceita 35 | 35,5 | 35,00 € | 1.200,50. Sem número devolve null.
    function lerPreco(texto) {
        let t = String(texto ?? '').replace(/[^\d.,]/g, '');
        if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
        const n = parseFloat(t);
        return n > 0 ? Math.round(n * 100) / 100 : null;
    }

    // sim = sem limite | número = unidades | qualquer outra coisa = sem stock
    function lerStock(texto) {
        if (sim(texto)) return Infinity;
        return /^\d+$/.test(texto.trim()) ? parseInt(texto, 10) : 0;
    }

    const caminho = t => !t ? '' : /^https:\/\//.test(t) || t.includes('/') ? t : 'images/loja/' + t;

    function lerProduto(linha) {
        const c = {};
        const stock = new Map(); // tamanho -> unidades; '' nos artigos sem tamanho
        Object.entries(linha).forEach(([coluna, valor]) => {
            valor = String(valor ?? '').trim();
            const m = coluna.match(/^stock\s+(.+)$/i);
            if (!m) c[semAcentos(coluna)] = valor;
            else if (valor) stock.set(semAcentos(m[1]) === 'unico' ? '' : m[1].trim(), lerStock(valor));
        });
        // "Tamanho das meias: 35-38 | 39-42" -> { nome, valores }
        const extra = (c['escolha extra'] || '').match(/^([^:]+):(.+)$/);
        if (stock.size > 1) stock.delete(''); // com tamanhos, o stock único não conta
        return {
            id: slug(c.nome),
            referencia: c.referencia || '',
            separador: c.separador,
            visivel: semAcentos(c.visivel) !== 'nao',
            nome: c.nome,
            descricao: c.descricao || '',
            preco: lerPreco(c.preco),
            stock,
            extra: extra && { nome: extra[1].trim(), valores: extra[2].split('|').map(v => v.trim()).filter(Boolean) },
            imagem: caminho(c.imagem),
            costas: caminho(c.costas),
            personalizar: { branco: '#ffffff', preto: '#1c1a19' }[semAcentos(c.personalizar)] || '',
            fundo: /^#[0-9a-f]{6}$/i.test(c.fundo) ? c.fundo : '#e4ebf3',
            largo: sim(c.largo),
            ilustracao: sim(c.ilustracao)
        };
    }

    const { produtos: linhas, configuracao, destaques, mbwayAutomatico, soNumero = !URL_LOJA,
        pedidoMbway = !URL_LOJA, promocoes = {}, descontos = {} } = await lerDados();
    const conf = {};
    configuracao.forEach(l => { conf[semAcentos(l.chave)] = String(l.valor ?? '').trim(); });

    // folha Destaques: as imagens do topo. Sem essa folha ficam as que vêm em loja.html
    function lerDestaque(linha) {
        const c = {};
        Object.entries(linha).forEach(([k, v]) => { c[semAcentos(k)] = String(v ?? '').trim(); });
        return {
            visivel: semAcentos(c.visivel) !== 'nao',
            titulo: (c.titulo || '').split(/\s*(?:\||\n)\s*/).filter(Boolean),
            texto: c.texto || '', botao: c.botao || '', artigo: c.artigo || '',
            fundo: /^#[0-9a-f]{6}$/i.test(c['cor fundo']) ? c['cor fundo'] : '#1D2756',
            claro: semAcentos(c['cor texto']) === 'azul',
            imagemFundo: caminho(c['imagem fundo']), imagem: caminho(c.imagem), imagemTras: caminho(c['imagem tras']),
            nome: c.nome || '', numero: c.numero || '',
            personalizar: semAcentos(c['cor letras']) === 'preto' ? '#1c1a19' : '#ffffff',
            animado: semAcentos(c.animacao) !== 'nao'
        };
    }

    const separadores = [];
    const vistos = new Set();
    linhas.map(lerProduto).forEach(p => {
        if (!p.visivel || !p.nome || !p.separador || vistos.has(p.id)) return;
        vistos.add(p.id);
        p.base = p.preco; // com promoção, "preco" passa a ser o que se paga e "base" o preço antigo
        const promo = promocoes[p.id];
        if (promo && promo.preco < p.base) {
            p.preco = promo.preco;
            p.promocao = `${promo.nome || 'Promoção'} -${Math.max(1, Math.round((1 - promo.preco / p.base) * 100))}%`;
        }
        let s = separadores.find(x => x.nome === p.separador);
        if (!s) separadores.push(s = { id: slug(p.separador), nome: p.separador, produtos: [] });
        s.produtos.push(p);
    });
    separadores.forEach(s => {
        const n = s.produtos.filter(p => !p.largo).length;
        s.colunas = n <= 2 ? 2 : n % 3 && n % 4 === 0 ? 4 : 3;
    });

    if (!separadores.length) throw new Error('a folha Produtos não tem artigos visíveis');
    if (!conf.iban && !conf['mb way'] && !mbwayAutomatico && !pedidoMbway) throw new Error('a folha Configuração não tem dados de pagamento');

    return {
        separadores,
        pedidoMbway: !!pedidoMbway, // o programa da folha aceita encomendas em que é o clube a pedir o MB WAY
        descontos, // que descontos se podem pedir: { codigo, socio, atleta }
        mbwayAutomatico: !!mbwayAutomatico, // só o programa da folha sabe se a chave da Ifthenpay existe
        destaques: (destaques || []).map(lerDestaque)
            .filter(d => d.visivel && (d.titulo.length || d.imagem || d.imagemFundo)),
        segundosDestaques: Math.max(3, parseFloat((conf['segundos destaques'] || '').replace(',', '.')) || 6),
        contacto: { morada: conf.morada, telefone: conf.telefone, telemovel: conf.telemovel },
        email: conf.email || 'geral@grccanicense.pt',
        pagamento: { titular: conf.titular, nif: conf.nif, iban: conf.iban, mbway: conf['mb way'] },
        efeito: semAcentos(conf['efeito camisolas']),
        personalizacao: { nome: lerPreco(conf['preco nome']), nomeNumero: lerPreco(conf['preco nome e numero']),
            numero: soNumero ? lerPreco(conf['preco numero']) : null }, // só número: precisa do programa da folha atualizado
        avisoPagamento: conf['aviso pagamento']
            || 'As encomendas só são processadas depois de comprovado o recebimento do pagamento.',
        avisoPersonalizacao: (conf['aviso personalizacao']
            || 'Confirma bem o nome e o número: em caso de erro, a personalização é da tua inteira responsabilidade.')
            .replace('da inteira responsabilidade do cliente', 'da tua inteira responsabilidade') // texto antigo da folha
    };
}

// o brasão fica no ecrã até a loja estar pronta: produtos desenhados e imagens à vista carregadas
async function tirarEntrada(esperarImagens) {
    const entrada = document.getElementById('loja-carrega');
    if (!entrada) return;
    if (esperarImagens) {
        const aVista = [...document.querySelectorAll('.loja-hero img, .loja-grelha:not([hidden]) .produto:nth-child(-n+3) img')].filter(i => i.loading !== 'lazy');
        await Promise.race([
            Promise.all([document.fonts.ready, ...aVista.map(i => i.decode().catch(() => { }))]),
            new Promise(r => setTimeout(r, 8000)) // uma imagem lenta não prende a loja
        ]);
    }
    entrada.classList.add('sai');
    setTimeout(() => entrada.remove(), 600);
}

(async function () {
    let LOJA;
    try {
        LOJA = await carregarLoja();
    } catch (err) {
        // sem dados atuais não se vende: evita preços, stock ou IBAN desatualizados
        console.error('loja.js: não foi possível carregar a loja', err);
        document.getElementById('loja-paineis').innerHTML = `
            <p class="loja-estado">Não foi possível carregar a loja. Atualiza a página ou liga para o
            <a href="tel:+351291934017">291 934 017</a>.</p>`;
        tirarEntrada(false);
        return;
    }

    const $id = id => document.getElementById(id);

    // o painel do cesto é desenhado aqui, e não no loja.html, para nunca depender da versão da página
    const traco = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    $id('carrinho').className = 'loja-carrinho compra';
    $id('carrinho').innerHTML = `
        <div class="compra-topo">
            <button type="button" class="compra-voltar" id="compra-voltar">${traco('<path d="M15 5l-7 7 7 7"/>')}<span></span></button>
            <button type="button" class="compra-seguinte" id="compra-seguinte"><span></span>${traco('<path d="M9 5l7 7-7 7"/>')}</button>
            <button type="button" class="compra-fechar" id="fechar-carrinho" aria-label="Fechar o cesto">${traco('<path d="M5 5l14 14M19 5L5 19"/>')}</button>
        </div>
        <ol class="compra-passos" aria-label="Passos da compra">
            <li><button type="button" data-ir-passo="cesto">Cesto</button></li>
            <li><button type="button" data-ir-passo="dados">Dados</button></li>
            <li><button type="button" data-ir-passo="pagar">Pagamento</button></li>
            <li class="compra-barra" aria-hidden="true"></li>
        </ol>
        <div class="carrinho-corpo" id="carrinho-corpo">
            <div class="compra-titulo">
                <h2 id="carrinho-titulo" tabindex="-1"></h2>
                <button type="button" class="so-cesto" id="esvaziar">${traco('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>')}<span></span></button>
            </div>
            <div id="carrinho-vazio" class="carrinho-vazio">
                ${traco('<path d="M3 9h18l-2 11H5zM8 9l5-6M16 9l-3-6"/>')}
                <h3>O teu cesto está vazio</h3>
                <p>Escolhe a tua camisola e veste as nossas cores.</p>
                <button type="button" class="loja-btn" id="carrinho-voltar">Ver produtos</button>
            </div>
            <div id="carrinho-cheio">
                <div class="so-cesto">
                    <p class="compra-nota" id="cesto-adicionado" role="status" hidden></p>
                    <p class="compra-nota atencao" id="carrinho-stock" hidden></p>
                    <ul class="carrinho-linhas" id="carrinho-linhas"></ul>
                    <p class="compra-nota" id="carrinho-personalizacao" hidden></p>
                    <section class="cesto-sugestoes" id="cesto-sugestoes" aria-label="Sugestões" hidden></section>
                </div>
                <form id="form-encomenda">
                    <div class="so-dados">
                        <label for="enc-nome">Nome</label>
                        <input type="text" id="enc-nome" name="Nome" autocomplete="name" maxlength="80" required>
                        <label for="enc-contacto">Telemóvel</label>
                        <input type="tel" id="enc-contacto" name="Contacto" autocomplete="tel" maxlength="30" required>
                        <label for="enc-email">E-mail</label>
                        <input type="email" id="enc-email" name="email" autocomplete="email" maxlength="120" required>
                        <label for="enc-notas">Observações <em>opcional</em></label>
                        <textarea id="enc-notas" name="Observações" rows="2" maxlength="500"></textarea>
                        <p class="compra-miudo"><a href="privacidade.html">Política de Privacidade</a></p>
                    </div>
                    <div class="so-pagar">
                        <div id="pagamento-opcoes"></div>
                        <dl class="pagamento-dados" id="pagamento-dados" aria-live="polite"></dl>
                        <div id="bloco-mbway" hidden>
                            <label for="enc-mbway">Número MB WAY</label>
                            <input type="tel" id="enc-mbway" name="Telemovel" autocomplete="tel" maxlength="20">
                            <p class="compra-miudo" id="mbway-nota"></p>
                        </div>
                        <div id="bloco-comprovativo">
                            <label for="enc-comprovativo">Comprovativo <em>PDF ou imagem</em></label>
                            <input type="file" id="enc-comprovativo" name="attachment" accept="application/pdf,image/jpeg,image/png">
                            <p id="sem-comprovativo"></p>
                        </div>
                        <p class="compra-miudo">Ao encomendar, aceitas as <button type="button" data-ver-condicoes>condições e devoluções</button></p>
                    </div>
                    <!-- invisível: só os robôs o preenchem -->
                    <input type="text" name="armadilha" class="loja-honey" tabindex="-1" autocomplete="off" aria-hidden="true">
                </form>
            </div>
        </div>
        <div class="compra-rodape" id="cesto-rodape">
            <div class="so-cesto" id="cesto-cupao"></div>
            <div class="cesto-contas" id="cesto-contas"></div>
            <p class="compra-total"><span>Total</span><strong id="carrinho-total" aria-live="polite"></strong></p>
            <p class="campo-erro" id="erro-envio" role="alert"></p>
            <button type="button" class="loja-btn so-cesto" id="finalizar">Finalizar compra</button>
            <button type="button" class="loja-btn so-dados" id="ir-pagar">Continuar</button>
            <button type="submit" form="form-encomenda" class="loja-btn so-pagar" id="enviar-encomenda">Encomendar e pagar</button>
        </div>`;
    const CHAVE = 'grcc-carrinho';
    const MAX = 20;

    const euros = v => v.toFixed(2).replace('.', ',') + '\u00a0€';
    const PRODUTOS = LOJA.separadores.flatMap(s => s.produtos);
    const produto = id => PRODUTOS.find(p => p.id === id);
    const aVenda = p => typeof p.preco === 'number';
    const tamanhosDe = p => [...p.stock.keys()].filter(t => t);
    const temStock = p => [...p.stock.values()].some(n => n > 0);
    const reservado = (id, tamanho) => carrinho.reduce((s, l) => s + (l.id === id && l.tamanho === tamanho ? l.qtd : 0), 0);
    const restante = (id, tamanho) => (produto(id).stock.get(tamanho) || 0) - reservado(id, tamanho);
    const escapar = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

    function ler(chave, vazio) {
        try { return JSON.parse(localStorage.getItem(chave)) || vazio; } catch { return vazio; }
    }
    function guardar(chave, valor) {
        try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { }
    }

    // o cesto e a referência duram só esta visita: ao sair do site ou fechar a aplicação ficam a zeros.
    // Alguns telemóveis repõem a página muito depois: passadas 3 horas também não contam
    const VALIDADE = 3 * 60 * 60 * 1000;
    function lerVisita(chave, vazio) {
        try {
            const g = JSON.parse(sessionStorage.getItem(chave));
            return g && Date.now() - g.em < VALIDADE ? g.valor : vazio;
        } catch { return vazio; }
    }
    function guardarVisita(chave, valor) {
        try { sessionStorage.setItem(chave, JSON.stringify({ em: Date.now(), valor })); } catch { }
    }
    // versões anteriores guardavam-nos para sempre
    try { [CHAVE, 'grcc-referencia'].forEach(c => localStorage.removeItem(c)); } catch { }

    const NOME_OK = /^[A-ZÀ-Ý][A-ZÀ-Ý .'-]{0,11}$/;
    const NUMERO_OK = /^\d{1,2}$/;

    // linhas do carrinho: { id, tamanho, nome, numero, qtd }. Ignora o que já não exista na loja.
    const guardado = lerVisita(CHAVE, []);
    let carrinho = (Array.isArray(guardado) ? guardado : []).filter(l => {
        const p = l && produto(l.id);
        if (!p || !aVenda(p) || !Number.isInteger(l.qtd) || l.qtd < 1 || l.qtd > MAX) return false;
        l.tamanho = l.tamanho || '';
        l.escolha = l.escolha || '';
        if (!p.stock.has(l.tamanho)) return false;
        if (p.extra ? !p.extra.valores.includes(l.escolha) : l.escolha) return false;
        if (l.nome && !(p.personalizar && NOME_OK.test(l.nome))) return false;
        return !l.numero || (NUMERO_OK.test(l.numero) && !!p.personalizar && (!!l.nome || !!LOJA.personalizacao.numero));
    });

    // o stock pode ter mudado desde a última visita
    let avisoStock = '';
    {
        const antes = carrinho;
        carrinho = [];
        antes.forEach(l => {
            const qtd = Math.min(l.qtd, restante(l.id, l.tamanho));
            if (qtd < l.qtd) avisoStock = 'O stock mudou e ajustámos a tua encomenda. Confirma os artigos.';
            if (qtd > 0) carrinho.push({ ...l, qtd });
        });
    }

    const personalizada = l => !!(l.nome || l.numero);
    const extra = l => l.nome && l.numero ? LOJA.personalizacao.nomeNumero : l.nome ? LOJA.personalizacao.nome
        : l.numero ? LOJA.personalizacao.numero : 0;
    const precoUnidade = l => produto(l.id).preco + extra(l);
    const centimos = n => Math.round(n * 100) / 100;
    const subtotal = () => centimos(carrinho.reduce((s, l) => s + precoUnidade(l) * l.qtd, 0));
    const total = () => centimos(subtotal() - valorDesconto());
    const precoHtml = (p, mais = 0, vezes = 1) => (p.promocao ? `<s>${euros((p.base + mais) * vezes)}</s> ` : '') + euros((p.preco + mais) * vezes);
    const unidades = () => carrinho.reduce((s, l) => s + l.qtd, 0);
    const nomeLinha = l => produto(l.id).nome
        + (produto(l.id).referencia ? ` [${produto(l.id).referencia}]` : '')
        + (l.tamanho ? `, tamanho ${l.tamanho}` : '')
        + (l.escolha ? `, ${produto(l.id).extra.nome.toLowerCase()} ${l.escolha}` : '')
        + (l.nome ? `, nome ${l.nome}` : '')
        + (l.numero ? `, número ${l.numero}` : '');

    /* ---------- produtos ---------- */

    const iconeZoom = atributo => `
        <button type="button" class="produto-ampliar" aria-label="Ampliar o nome e o número" title="Ampliar" ${atributo}>
            <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.2"
                stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M14.5 3.5h6v6M20.5 3.5l-7 7M9.5 20.5h-6v-6M3.5 20.5l7-7"/>
            </svg>
        </button>`;

    const svgCostas = p => `
        <svg viewBox="0 0 900 1197" fill="${p.personalizar}" aria-hidden="true">
            <text class="ver-nome" x="450" y="370"></text>
            <text class="ver-numero" x="450" y="750"></text>
        </svg>`;

    function htmlImagem(p) {
        if (!p.costas) return `
            <div class="produto-imagem" style="background-color:${p.fundo}">
                <img src="${escapar(p.imagem)}" alt="${escapar(p.nome)}">
                ${p.ilustracao ? '<span class="produto-ilustracao">Imagem ilustrativa</span>' : ''}
            </div>`;
        return `
            <div class="produto-imagem tem-costas" style="background-color:${p.fundo}">
                <span class="produto-faixa" aria-hidden="true"></span>
                <span class="produto-riscas" aria-hidden="true"></span>
                <div class="peca-inclina"><div class="peca">
                    <div class="lado lado-frente">
                        <img src="${escapar(p.imagem)}" alt="${escapar(p.nome)}, frente">
                    </div>
                    <div class="lado lado-costas">
                        <img src="${escapar(p.costas)}" alt="${escapar(p.nome)}, costas">
                        ${p.personalizar ? svgCostas(p) : ''}
                    </div>
                </div></div>
                ${p.personalizar ? iconeZoom('hidden') : ''}
            </div>`;
    }

    function htmlPersonalizar(p) {
        const { nome, numero, nomeNumero } = LOJA.personalizacao;
        const opcao = (valor, texto, preco) => `
            <label><input type="radio" name="pers-${p.id}" value="${valor}" ${valor ? '' : 'checked'}>
                <span>${texto}</span>${preco ? `<em>+${euros(preco)}</em>` : ''}</label>`;
        return `
            <fieldset class="produto-personalizar">
                <legend>Personalizar</legend>
                ${opcao('', 'Sem personalização')}
                ${nome ? opcao('nome', numero ? 'Só nome' : 'Nome', nome) : ''}
                ${numero ? opcao('so-numero', 'Só número', numero) : ''}
                ${nomeNumero ? opcao('numero', 'Nome e número', nomeNumero) : ''}
            </fieldset>
            <div class="produto-campos" hidden>
                <label class="so-nome">Nome <input type="text" class="campo-nome" maxlength="12" autocomplete="off" spellcheck="false"></label>
                <label class="so-numero">Número <input type="text" class="campo-numero" maxlength="2" inputmode="numeric" autocomplete="off"></label>
                <p class="produto-responsabilidade">${escapar(LOJA.avisoPersonalizacao)}</p>
            </div>`;
    }

    function htmlProduto(p) {
        const tams = tamanhosDe(p);
        return `
        <article class="produto${p.largo ? ' produto-largo' : ''}${aVenda(p) && !temStock(p) ? ' sem-stock' : ''}" data-id="${p.id}">
            ${htmlImagem(p)}
            ${p.promocao && temStock(p) ? `<span class="produto-promo">${escapar(p.promocao)}</span>` : ''}
            <div class="produto-info">
                <div class="produto-nome">
                    <h3>${escapar(p.nome)}</h3>
                    ${aVenda(p) ? `<span class="produto-preco" aria-live="polite">${precoHtml(p)}</span>` : ''}
                </div>
                ${p.referencia ? `<p class="produto-referencia">Ref. ${escapar(p.referencia)}</p>` : ''}
                ${p.descricao ? `<p class="produto-descricao">${escapar(p.descricao)}</p>` : ''}
                ${!aVenda(p) ? `
                <p class="produto-brevemente">Brevemente</p>` : !temStock(p) ? `
                <p class="produto-esgotado">Indisponível, sem stock</p>` : `
                ${tams.length ? `
                <fieldset class="produto-tamanhos">
                    <legend>Tamanho</legend>
                    ${tams.map(t => `
                    <label ${p.stock.get(t) ? '' : 'title="Sem stock"'}><input type="radio" name="tam-${p.id}" value="${escapar(t)}"
                        ${p.stock.get(t) ? '' : 'disabled'}><span>${escapar(t)}</span></label>`).join('')}
                </fieldset>
                ${tams.some(t => !p.stock.get(t)) ? '<p class="produto-descricao">Tamanhos riscados: sem stock.</p>' : ''}` : ''}
                ${p.extra ? `
                <fieldset class="produto-tamanhos">
                    <legend>${escapar(p.extra.nome)}</legend>
                    ${p.extra.valores.map(v => `
                    <label><input type="radio" name="extra-${p.id}" value="${escapar(v)}"><span>${escapar(v)}</span></label>`).join('')}
                </fieldset>` : ''}
                ${p.personalizar && Object.values(LOJA.personalizacao).some(Boolean) ? htmlPersonalizar(p) : ''}
                <p class="produto-erro" role="alert"></p>
                <button type="button" class="loja-btn produto-adicionar">Comprar</button>`}
            </div>
        </article>`;
    }

    const paineis = $id('loja-paineis');
    paineis.innerHTML = LOJA.separadores.map((s, i) => `
        <div class="loja-grelha colunas-${s.colunas}" role="region" data-painel="${s.id}"
            aria-label="${escapar(s.nome)}" ${i === 0 ? '' : 'hidden'}>${s.produtos.map(htmlProduto).join('')}</div>`).join('');

    /* ---------- separadores: o atual recolhe para baixo, o novo entra da esquerda ---------- */

    const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');
    // folha Configuração, linha "efeito camisolas": simples (só vira), especial (volta e meia) ou 3d (roda com volume)
    paineis.classList.toggle('efeito-especial', LOJA.efeito === 'especial');

    const telas = [...paineis.children];
    let atual = telas[0];
    let mudanca = 0;

    async function mostrarPainel(novo) {
        if (novo === atual) return;
        atual = novo;

        const minha = ++mudanca; // se houver outro clique a meio, esta mudança pára
        paineis.getAnimations({ subtree: true }).forEach(a => a.cancel());
        const velho = [...paineis.children].find(p => !p.hidden);

        const trocar = () => [...paineis.children].forEach(p => { p.hidden = p !== novo; });
        if (semMovimento.matches || !paineis.animate) { trocar(); return; }

        paineis.classList.add('a-mudar');
        const alturaAntes = paineis.offsetHeight;
        if (velho !== novo) {
            const saida = velho.animate([
                { transform: 'none', clipPath: 'inset(0 0 0 0)', opacity: 1 },
                { transform: 'translateY(70px)', clipPath: 'inset(100% 0 0 0)', opacity: 0 }
            ], { duration: 300, easing: 'cubic-bezier(.5, 0, .8, .4)', fill: 'forwards' });
            await saida.finished.catch(() => { });
            if (minha !== mudanca) return;
            trocar();
            saida.cancel();
        }

        const suave = 'cubic-bezier(.16, 1, .3, 1)';
        const entradas = [paineis.animate(
            [{ height: alturaAntes + 'px' }, { height: novo.offsetHeight + 'px' }],
            { duration: 450, easing: suave }
        )];
        [...novo.children].forEach((cartao, i) => entradas.push(cartao.animate([
            { transform: 'translateX(-110px)', opacity: 0 },
            { transform: 'none', opacity: 1 }
        ], { duration: 520, delay: i * 70, easing: suave, fill: 'backwards' })));
        await Promise.all(entradas.map(a => a.finished)).catch(() => { });
        if (minha === mudanca) paineis.classList.remove('a-mudar');
    }

    /* ---------- menu: o mesmo dos Seniores (js/plantel-senior.js), aqui já aberto ao entrar ---------- */

    const menu = $id('section-menu');
    const dropdown = menu.closest('.section-dropdown');
    const seta = dropdown.querySelector('.section-dropdown__toggle');

    menu.innerHTML = LOJA.separadores.map(s => `
        <a href="#${s.id}" data-texto="${escapar(s.nome)}">${escapar(s.nome)}</a>`).join('')
        + '<span class="section-dropdown__barra" aria-hidden="true"></span>';
    const opcoes = [...menu.querySelectorAll('a')];

    // barra azul sob a opção escolhida e linha branca até à última
    function medirMenu() {
        const escolhida = menu.querySelector('[aria-current]');
        menu.style.setProperty('--barra-x', escolhida.offsetLeft + 'px');
        menu.style.setProperty('--barra-l', escolhida.offsetWidth + 'px');

        let inicio = menu.offsetLeft;
        if (window.matchMedia('(max-width: 991.98px)').matches) {
            inicio = 36; // seta + espaço, com o título recolhido
            if (dropdown.classList.contains('no-plantel')) {
                const palavra = document.createRange();
                palavra.selectNodeContents(dropdown.querySelector('.section-dropdown__titulo span'));
                inicio += palavra.getBoundingClientRect().width + 10;
            }
        }
        const ultima = opcoes[opcoes.length - 1];
        dropdown.style.setProperty('--linha-l',
            Math.min(inicio + ultima.offsetLeft + ultima.offsetWidth, dropdown.clientWidth) + 'px');
    }

    function escolher(i, animar) {
        opcoes.forEach((a, n) => {
            if (n === i) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
        });
        dropdown.classList.toggle('no-plantel', i === 0); // telemóvel: o título só se vê na primeira opção
        medirMenu();
        menu.scrollTo({ left: opcoes[i].offsetLeft - 40, behavior: animar ? 'smooth' : 'instant' });
        if (animar) mostrarPainel(telas[i]);
        else {
            atual = telas[i];
            telas.forEach(t => { t.hidden = t !== atual; });
        }
    }

    function abrirMenu(aberto) {
        seta.setAttribute('aria-expanded', aberto);
        menu.classList.toggle('aberto', aberto);
        dropdown.classList.toggle('menu-aberto', aberto);
        dropdown.classList.toggle('barra-no-menu', aberto);
        medirMenu();
    }

    // sem # é a primeira opção; um # que não é do menu (ex.: #produtos) não muda nada
    const doEndereco = () => location.hash ? opcoes.findIndex(a => a.hash === location.hash) : 0;

    menu.addEventListener('click', e => {
        const a = e.target.closest('a');
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        if (a.hash !== location.hash) history.pushState(null, '', a.hash);
        escolher(opcoes.indexOf(a), true);
    });
    seta.addEventListener('click', () => {
        if (seta.getAttribute('aria-expanded') !== 'true') abrirMenu(true);
        else if (atual !== telas[0]) opcoes[0].click(); // noutra opção, a seta volta à primeira
        else abrirMenu(false);
    });
    // rato sobre a ponta esquerda ou direita: o menu desliza sozinho para esse lado, como no plantel
    const RAPIDEZ = 6; // píxeis por passo, junto à ponta
    let velocidade = 0, posicao = 0, passoMenu = 0;
    function deslizarMenu() {
        const max = menu.scrollWidth - menu.clientWidth;
        posicao = Math.max(0, Math.min(max, posicao + velocidade));
        menu.scrollLeft = posicao;
        const chegou = velocidade < 0 ? posicao <= 0 : posicao >= max;
        passoMenu = velocidade && !chegou ? requestAnimationFrame(deslizarMenu) : 0;
    }
    function pararMenu() {
        velocidade = 0;
        cancelAnimationFrame(passoMenu);
        passoMenu = 0;
    }
    menu.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return; // no telemóvel desliza-se com o dedo
        const r = menu.getBoundingClientRect();
        const zona = Math.min(90, r.width * .3);
        const esquerda = (r.left + zona - e.clientX) / zona;
        const direita = (e.clientX - (r.right - zona)) / zona;
        // quanto mais perto da ponta, mais depressa
        velocidade = esquerda > 0 ? -(1 + esquerda * (RAPIDEZ - 1)) : direita > 0 ? 1 + direita * (RAPIDEZ - 1) : 0;
        if (!velocidade) pararMenu();
        else if (!passoMenu) {
            posicao = menu.scrollLeft;
            passoMenu = requestAnimationFrame(deslizarMenu);
        }
    });
    menu.addEventListener('pointerleave', pararMenu);
    menu.addEventListener('pointerdown', pararMenu);
    menu.addEventListener('scroll', () => menu.classList.toggle('deslizado', menu.scrollLeft > 2), { passive: true });
    window.addEventListener('popstate', () => { if (doEndereco() >= 0) escolher(doEndereco(), true); });
    window.addEventListener('resize', medirMenu);
    document.fonts.ready.then(medirMenu);

    escolher(Math.max(0, doEndereco()), false);
    abrirMenu(true);

    /* ---------- destaques: passam sozinhos e também com o dedo, as setas ou os pontos ---------- */

    const hero = $id('loja-hero');
    const pista = hero.querySelector('.hero-pista');

    function htmlDestaque(d, i) {
        const artigo = PRODUTOS.find(p => d.artigo && p.referencia.toLowerCase() === d.artigo.toLowerCase());
        const titulo = i === 0 ? 'h1' : 'h2';
        const soFotografia = !d.titulo.length && !d.texto && !d.imagem;
        return `
            <article class="hero-slide${d.claro ? ' claro' : ''}${d.animado ? '' : ' parado'}${d.imagemFundo ? ' com-fundo' : ''}${
                soFotografia ? ' so-fotografia' : ''}" style="--fundo:${d.fundo}" aria-label="${i + 1} de ${LOJA.destaques.length}">
                ${d.imagemFundo ? `<img class="hero-fundo" src="${escapar(d.imagemFundo)}" alt="">` : ''}
                <div class="loja-hero-inner">
                    <div class="loja-hero-texto">
                        ${d.titulo.length ? `<${titulo} class="hero-titulo">${d.titulo.map(escapar).join('<br>')}</${titulo}>` : ''}
                        ${d.texto ? `<p>${escapar(d.texto)}</p>` : ''}
                        ${d.botao ? `<a class="loja-btn loja-btn-claro" href="#produtos" ${artigo ? `data-ir="${artigo.id}"
                            aria-label="${escapar(d.botao)}: ${escapar(artigo.nome)}"` : ''}>${escapar(d.botao)}</a>` : ''}
                    </div>
                    ${d.imagem ? `
                    <div class="loja-hero-imagem${d.imagemTras ? '' : ' uma'}">
                        ${d.imagemTras ? `<img class="costas" src="${escapar(d.imagemTras)}" alt="">` : ''}
                        <img class="frente" src="${escapar(d.imagem)}" alt="${artigo ? escapar(artigo.nome) : ''}">
                        ${d.nome || d.numero ? `<div class="frente hero-estampa">${svgCostas(d)}</div>` : ''}
                    </div>` : ''}
                </div>
            </article>`;
    }
    if (LOJA.destaques.length) {
        pista.innerHTML = LOJA.destaques.map(htmlDestaque).join('');
        [...pista.children].forEach((slide, i) => {
            const d = LOJA.destaques[i];
            if (slide.querySelector('.hero-estampa')) document.fonts.ready.then(() => estampar(slide, d.nome, d.numero));
            // imagens deitadas, como o cachecol, mostram-se inteiras
            const img = slide.querySelector('img.frente');
            if (img && !d.imagemTras) {
                const ver = () => { if (img.naturalWidth > img.naturalHeight) img.className = 'cachecol'; };
                if (img.complete) ver(); else img.addEventListener('load', ver);
            }
        });
    }
    hero.classList.toggle('um-so', pista.children.length < 2);

    const slides = [...pista.children];
    const pontos = hero.querySelector('.hero-pontos');
    const TEMPO = LOJA.segundosDestaques * 1000; // folha Configuração, linha "segundos destaques"
    let ratoEmCima = false;

    pontos.innerHTML = slides.map((s, i) => `<button type="button" aria-label="Imagem ${i + 1}"></button>`).join('');
    const slideAtual = () => Math.round(pista.scrollLeft / pista.clientWidth);
    const irPara = i => pista.scrollTo({
        left: (i + slides.length) % slides.length * pista.clientWidth,
        behavior: semMovimento.matches ? 'instant' : 'smooth'
    });

    function marcarSlide() {
        const atualSlide = slideAtual();
        [...pontos.children].forEach((p, i) => p.setAttribute('aria-current', i === atualSlide));
        slides.forEach((s, i) => { s.inert = i !== atualSlide; s.classList.toggle('ativo', i === atualSlide); });
        hero.classList.toggle('fundo-claro', slides[atualSlide].classList.contains('claro'));
    }

    let relogio = 0;
    function recomecar() {
        clearInterval(relogio);
        if (!semMovimento.matches && slides.length > 1) relogio = setInterval(() => {
            // pára com o rato em cima, com o teclado nos destaques, com a encomenda aberta ou noutro separador do browser
            if (document.hidden || hero.hidden || ratoEmCima || hero.querySelector(':focus-visible') || document.querySelector('dialog[open]')) return;
            irPara(slideAtual() + 1);
        }, TEMPO);
    }

    let fimScroll = 0;
    pista.addEventListener('scroll', () => {
        clearTimeout(fimScroll);
        fimScroll = setTimeout(marcarSlide, 90);
    }, { passive: true });
    pista.addEventListener('touchstart', recomecar, { passive: true });
    pista.addEventListener('keydown', e => {
        if (e.target !== pista || !/^Arrow(Left|Right)$/.test(e.key)) return;
        e.preventDefault();
        irPara(slideAtual() + (e.key === 'ArrowRight' ? 1 : -1));
    });
    // só o rato: num ecrã tátil, um toque não deixa as imagens paradas
    hero.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') ratoEmCima = true; });
    hero.addEventListener('pointerleave', () => { ratoEmCima = false; recomecar(); });
    hero.addEventListener('click', e => {
        const seta = e.target.closest('.hero-seta');
        const ponto = e.target.closest('.hero-pontos button');
        const botaoIr = e.target.closest('[data-ir]');
        if (seta) { irPara(slideAtual() + Number(seta.dataset.passo)); recomecar(); }
        if (ponto) { irPara([...pontos.children].indexOf(ponto)); recomecar(); }
        if (botaoIr) {
            const cartao = paineis.querySelector(`[data-id="${botaoIr.dataset.ir}"]`);
            if (!cartao) return; // artigo escondido na folha: segue para #produtos
            e.preventDefault();
            const i = telas.indexOf(cartao.parentElement);
            if (telas[i] !== atual) escolher(i, false);
            cartao.scrollIntoView({ behavior: semMovimento.matches ? 'instant' : 'smooth', block: 'start' });
        }
    });
    window.addEventListener('resize', () => {
        pista.scrollTo({ left: Math.max(0, slides.findIndex(s => s.classList.contains('ativo'))) * pista.clientWidth, behavior: 'instant' });
    });
    marcarSlide();
    recomecar();

    /* ---------- efeito 3D (js/loja-3d.js). Se o aparelho não conseguir, fica o simples ---------- */

    const pecas3d = new Map(); // cartão -> camisola

    async function ligar3D() {
        if (!window.criarCamisola3D) return;
        for (const caixa of paineis.querySelectorAll('.tem-costas')) {
            const cartao = caixa.closest('.produto');
            const p = produto(cartao.dataset.id);
            if (pecas3d.has(cartao)) continue;
            try {
                pecas3d.set(cartao, await window.criarCamisola3D(caixa, { frente: p.imagem, costas: p.costas, cor: p.personalizar || '#ffffff' }));
                caixa.classList.add('com-3d');
                atualizarCartao(cartao);
            } catch (err) {
                console.warn('loja.js: sem 3D, fica o efeito simples', err);
            }
        }
    }
    if (LOJA.efeito === '3d') ligar3D();

    /* ---------- efeito especial: as camisolas inclinam com o rato ---------- */

    if (window.matchMedia('(hover: hover)').matches && !semMovimento.matches) {
        paineis.querySelectorAll('.tem-costas').forEach(caixa => {
            const peca = caixa.querySelector('.peca-inclina');
            caixa.addEventListener('pointermove', e => {
                if (!paineis.classList.contains('efeito-especial')) return;
                const r = caixa.getBoundingClientRect();
                const x = (e.clientX - r.left) / r.width - .5;
                const y = (e.clientY - r.top) / r.height - .5;
                peca.style.transform = `rotateX(${(-y * 14).toFixed(2)}deg) rotateY(${(x * 22).toFixed(2)}deg)`;
            });
            caixa.addEventListener('pointerleave', () => { peca.style.transform = ''; });
        });
    }

    /* ---------- cartões ---------- */

    const marcado = (cartao, nome) => cartao.querySelector(`input[name^="${nome}-"]:checked`);

    // tipos de personalização: 'nome', 'so-numero' e 'numero' (os dois)
    const levaNome = tipo => tipo === 'nome' || tipo === 'numero';
    const levaNumero = tipo => tipo === 'so-numero' || tipo === 'numero';

    // lê as escolhas do cartão e atualiza o preço e a pré-visualização das costas
    function escolhas(cartao) {
        const tipo = (marcado(cartao, 'pers') || {}).value || '';
        const campo = c => cartao.querySelector(c).value.trim().replace(/\s+/g, ' ');
        return {
            id: cartao.dataset.id,
            tipo,
            tamanho: (marcado(cartao, 'tam') || {}).value || '',
            escolha: (marcado(cartao, 'extra') || {}).value || '',
            nome: levaNome(tipo) ? campo('.campo-nome') : '',
            numero: levaNumero(tipo) ? campo('.campo-numero') : ''
        };
    }

    function atualizarCartao(cartao) {
        const p = produto(cartao.dataset.id);
        if (!p.personalizar || !cartao.querySelector('.produto-campos')) return;
        const { tipo, nome, numero } = escolhas(cartao);
        const { personalizacao } = LOJA;
        cartao.querySelector('.produto-campos').hidden = !tipo;
        cartao.querySelector('.so-nome').hidden = !levaNome(tipo);
        cartao.querySelector('.so-numero').hidden = !levaNumero(tipo);
        cartao.querySelector('.produto-preco').innerHTML =
            precoHtml(p, { nome: personalizacao.nome, numero: personalizacao.nomeNumero, 'so-numero': personalizacao.numero }[tipo] || 0);
        cartao.classList.toggle('virado', !!tipo);
        cartao.querySelector('.produto-ampliar').hidden = !tipo;
        const peca = pecas3d.get(cartao);
        if (peca) {
            peca.fixarCostas(!!tipo);
            peca.estampar(levaNome(tipo) ? nome || 'NOME' : '', levaNumero(tipo) ? numero || '10' : '');
        }

        estampar(cartao, levaNome(tipo) ? nome || 'NOME' : '', levaNumero(tipo) ? numero || '10' : '');
    }

    // escreve o nome e o número nas costas da camisola, encolhendo os nomes compridos
    function estampar(onde, nome, numero) {
        const letras = onde.querySelector('.ver-nome');
        letras.textContent = nome;
        letras.style.fontSize = '150px';
        const largura = letras.getComputedTextLength();
        if (largura > 470) letras.style.fontSize = 150 * 470 / largura + 'px';
        onde.querySelector('.ver-numero').textContent = numero;
    }

    // zoom: só a parte das costas com o nome e o número
    const zoom = $id('zoom');
    function ampliar(p, nome, numero) {
        $id('zoom-imagem').style.backgroundColor = p.fundo;
        $id('zoom-imagem').innerHTML = `<div class="zoom-peca"><img src="${escapar(p.costas)}" alt="">${svgCostas(p)}</div>`;
        zoom.showModal();
        estampar(zoom, nome, numero);
    }
    zoom.addEventListener('click', () => zoom.close()); // um clique em qualquer sítio fecha

    // personalizadas: antes de adicionar, o cliente vê as costas em grande e confirma
    const confirmar = $id('confirmar');
    let aoConfirmar = null;

    function pedirConfirmacao(escolha, seguir) {
        const p = produto(escolha.id);
        $id('confirmar-imagem').style.backgroundColor = p.fundo;
        $id('confirmar-imagem').innerHTML = `
            <div class="confirmar-peca"><img src="${escapar(p.costas)}" alt="">${svgCostas(p)}</div>
            ${iconeZoom('')}`;
        $id('confirmar-imagem').onclick = () => ampliar(p, escolha.nome, escolha.numero);
        $id('confirmar-dados').innerHTML = `
            ${escolha.nome ? `<div><dt>Nome</dt><dd>${escapar(escolha.nome)}</dd></div>` : ''}
            ${escolha.numero ? `<div><dt>Número</dt><dd>${escapar(escolha.numero)}</dd></div>` : ''}
            <div><dt>Camisola</dt><dd>${escapar(p.nome)}${escolha.tamanho ? ', ' + escapar(escolha.tamanho) : ''}</dd></div>`;
        $id('confirmar-aviso').textContent = LOJA.avisoPersonalizacao;
        aoConfirmar = seguir;
        confirmar.showModal();
        estampar($id('confirmar-imagem'), escolha.nome, escolha.numero);
    }

    $id('confirmar-sim').addEventListener('click', () => { confirmar.close(); aoConfirmar(); });
    $id('confirmar-nao').addEventListener('click', () => confirmar.close());
    confirmar.addEventListener('click', e => { if (e.target === confirmar) confirmar.close(); });

    paineis.addEventListener('click', e => {
        const cartao = e.target.closest('.produto');
        if (!cartao) return;

        const caixa = e.target.closest('.tem-costas');
        if (caixa) {
            const { tipo, nome, numero } = escolhas(cartao);
            if (caixa.dataset.arrastou) {
                caixa.dataset.arrastou = ''; // esteve a rodar a camisola, não é um clique
            } else if (tipo) {
                ampliar(produto(cartao.dataset.id), levaNome(tipo) ? nome || 'NOME' : '', levaNumero(tipo) ? numero || '10' : '');
            } else if (window.matchMedia('(hover: none)').matches) {
                // em ecrãs táteis não há rato: um toque na imagem mostra as costas
                const virado = cartao.classList.toggle('virado');
                if (pecas3d.has(cartao)) pecas3d.get(cartao).fixarCostas(virado);
            }
        }
        if (e.target.closest('.produto-adicionar')) adicionar(cartao);
    });

    /* ---------- condições de compra: confirmam-se antes da primeira compra ----------
       O texto completo está em termos-e-condicoes.html, secção "Loja online". Se mudarem, muda a versão:
       toda a gente volta a confirmar, e a folha Encomendas regista que versão cada cliente aceitou. */

    const CONDICOES = {
        versao: '2026-12-17',
        pontos: [
            ['Preços e encomendas', [
                ['', 'Os preços são em euros e não incluem envio nem entrega de qualquer espécie. Ao encomendar, ficas com a obrigação de pagar o valor total indicado. A encomenda só é processada depois de comprovado o recebimento do pagamento.']
            ]],
            ['Levantamento', [
                ['', 'Todas as encomendas são levantadas na loja física do clube, na Rua Padre Agostinho Freitas, nº 7, Caniço. Avisamos-te quando a tua estiver pronta.']
            ]],
            ['Reclamações e devoluções', [
                ['Prazo', 'Tens 14 dias, a contar do dia do levantamento, para desistir da compra sem dar motivo. Avisa-nos por email dentro desse prazo e entrega o artigo na sede nos 14 dias seguintes.'],
                ['Estado do artigo', 'Podes ver e experimentar como numa loja. O artigo tem de vir por usar, por lavar, completo e, se possível, com as etiquetas e a embalagem. Se vier usado ou danificado, descontamos a perda de valor no reembolso.'],
                ['Reembolso', 'Devolvemos o dinheiro até 14 dias depois do teu aviso, pelo mesmo meio de pagamento, mas só após recebermos o artigo.'],
                ['Artigos personalizados', 'Uma peça com nome ou número é feita só para ti: não tem troca nem devolução. O nome e o número que escreves são da tua inteira responsabilidade. Se o erro for nosso ou a peça tiver defeito, resolvemos sem custos.'],
                ['Artigos com defeito', 'Todos os artigos têm a garantia legal de 3 anos. Tens direito à reparação ou substituição sem custos e, nos casos previstos na lei, à redução do preço ou ao reembolso.'],
                ['Reclamações', 'Escreve para <span class="como-esta">geral@grccanicense.pt</span> com a referência da encomenda. Tens também o Livro de Reclamações Eletrónico e o Centro de Arbitragem de Conflitos de Consumo da Madeira.']
            ]],
            ['Direitos reservados', [
                ['', 'O clube reserva-se o direito de alterar preços, artigos, promoções e condições, sem afetar as encomendas já pagas, e de limitar quantidades.'],
                ['', 'Reserva-se também o direito de recusar ou cancelar encomendas por falta de stock ou de pagamento, erro evidente no preço, uso abusivo de cupões, ou nomes ofensivos. Nesses casos devolve tudo o que tiver sido pago.'],
                ['', '© Grupo Recreativo Cruzado Canicense. Todos os direitos reservados. O nome, o emblema, as fotografias e o desenho dos equipamentos não podem ser copiados nem usados sem autorização do clube.']
            ]]
        ]
    };
    const CHAVE_CONDICOES = 'grcc-condicoes';
    let aceitou = false;
    try { aceitou = localStorage.getItem(CHAVE_CONDICOES) === CONDICOES.versao; } catch { /* sem memória: pergunta em cada visita */ }

    const htmlPonto = textos => textos.map(([sub, texto]) => `${sub ? `<h4>${sub}</h4>` : ''}<p>${texto}</p>`).join('');
    const TERMOS = '<p class="cond-tudo"><a href="termos-e-condicoes.html#loja-online" target="_blank">Ver os termos completos</a></p>';
    // na janela o texto vem todo seguido; na página vem em listas que descem
    const htmlSeguido = CONDICOES.pontos.map(([titulo, textos], i) => `<section><h3>${i + 1}. ${titulo}</h3>${htmlPonto(textos)}</section>`).join('') + TERMOS;
    const htmlCondicoes = prefixo => CONDICOES.pontos.map(([titulo, textos], i) => `
        <div class="loja-drop cond-ponto">
            <button type="button" class="drop-atual" aria-expanded="false" aria-controls="${prefixo}-${i}"><span><strong>${titulo}</strong></span><svg class="drop-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></button>
            <div class="drop-lista" id="${prefixo}-${i}"><div>${htmlPonto(textos)}</div></div>
        </div>`).join('') + TERMOS;
    const abreCondicoes = e => {
        const b = e.target.closest('.cond-ponto .drop-atual');
        if (!b) return;
        const ponto = b.parentElement, abrir = !ponto.classList.contains('aberto');
        ponto.parentElement.querySelectorAll('.cond-ponto').forEach(o => { // um de cada vez
            o.classList.toggle('aberto', o === ponto && abrir);
            o.firstElementChild.setAttribute('aria-expanded', o === ponto && abrir);
        });
    };

    const janelaCondicoes = document.createElement('dialog');
    janelaCondicoes.className = 'loja-condicoes compra-letra';
    janelaCondicoes.setAttribute('aria-labelledby', 'condicoes-titulo');
    janelaCondicoes.innerHTML = `
        <div class="cond-topo"><h2 id="condicoes-titulo" tabindex="-1"></h2><p></p></div>
        <div class="cond-progresso" aria-hidden="true"><i></i></div>
        <div class="cond-corpo" tabindex="0" role="region" aria-label="Texto das condições">${htmlSeguido}</div>
        <div class="cond-botoes">
            <button type="button" class="loja-btn" data-aceito>Confirmo e aceito</button>
            <button type="button" class="cond-sair" data-sair>Não aceito, sair da loja</button>
            <button type="button" class="loja-btn" data-fechar>Fechar</button>
        </div>`;
    document.body.append(janelaCondicoes);
    // o botão só fica ativo depois de o texto ser percorrido até ao fim
    const corpoCondicoes = janelaCondicoes.querySelector('.cond-corpo'), botaoAceito = janelaCondicoes.querySelector('[data-aceito]');
    let chegouAoFim = false;
    function verLeitura() {
        const resto = corpoCondicoes.scrollHeight - corpoCondicoes.clientHeight;
        janelaCondicoes.querySelector('.cond-progresso i').style.transform = `scaleX(${resto > 4 ? Math.min(1, corpoCondicoes.scrollTop / resto) : 1})`;
        if (janelaCondicoes.open && corpoCondicoes.clientHeight && corpoCondicoes.scrollTop >= resto - 12) chegouAoFim = true;
        botaoAceito.setAttribute('aria-disabled', !chegouAoFim);
        botaoAceito.textContent = chegouAoFim ? 'Confirmo e aceito' : 'Lê até ao fim para confirmar';
    }
    corpoCondicoes.addEventListener('scroll', verLeitura, { passive: true });
    addEventListener('resize', verLeitura);

    let depoisDeAceitar = null; // null = está só a consultar
    function mostrarCondicoes(depois = null) {
        depoisDeAceitar = depois;
        janelaCondicoes.classList.toggle('a-confirmar', !!depois);
        $id('condicoes-titulo').textContent = depois ? 'Antes de comprares' : 'Condições e devoluções';
        janelaCondicoes.querySelector('.cond-topo p').textContent = depois ? 'Desliza até ao fim para confirmar.' : '';
        chegouAoFim = false;
        janelaCondicoes.showModal();
        corpoCondicoes.scrollTop = 0;
        verLeitura();
        $id('condicoes-titulo').focus();
    }
    function comCondicoes(seguir) {
        if (aceitou) seguir();
        else mostrarCondicoes(seguir);
    }
    janelaCondicoes.addEventListener('click', e => {
        if (e.target.closest('[data-sair]')) location.href = 'index.html';
        if (e.target.closest('[data-fechar]') || (e.target === janelaCondicoes && !depoisDeAceitar)) janelaCondicoes.close();
        if (e.target.closest('[data-aceito]')) {
            if (!chegouAoFim) { // ainda falta ler: avança uma página
                corpoCondicoes.scrollBy({ top: corpoCondicoes.clientHeight * .85, behavior: semMovimento.matches ? 'instant' : 'smooth' });
                return;
            }
            aceitou = true;
            try { localStorage.setItem(CHAVE_CONDICOES, CONDICOES.versao); } catch { /* vale só para esta visita */ }
            const seguir = depoisDeAceitar;
            janelaCondicoes.close();
            seguir();
        }
    });
    // para confirmar é preciso escolher: a tecla Esc e o botão de voltar do telemóvel não fecham
    janelaCondicoes.addEventListener('cancel', e => { if (depoisDeAceitar) e.preventDefault(); });
    janelaCondicoes.addEventListener('close', () => { if (depoisDeAceitar && !aceitou) location.href = 'index.html'; });
    document.addEventListener('click', e => { if (e.target.closest('[data-ver-condicoes]')) mostrarCondicoes(); });

    // as mesmas condições na página, para consultar a qualquer momento
    const passosCompra = document.querySelector('.loja-levantamento .loja-passos');
    if (passosCompra) {
        const caixa = document.createElement('div');
        caixa.className = 'cond-pagina compra-letra';
        caixa.innerHTML = `<h3>Condições e devoluções</h3>${htmlCondicoes('cond-pagina')}`;
        caixa.addEventListener('click', abreCondicoes);
        passosCompra.parentElement.append(caixa);
    }

    // na loja, o botão direito do rato e o toque demorado não abrem o menu de guardar imagens. Nos campos continua, para se poder colar
    document.addEventListener('contextmenu', e => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
    document.addEventListener('dragstart', e => { if (e.target.closest('img')) e.preventDefault(); });

    function adicionar(cartao) {
        const { id, tipo, tamanho, escolha, nome, numero } = escolhas(cartao);
        const falha = (texto, seletor) => {
            cartao.querySelector('.produto-erro').textContent = texto;
            cartao.querySelector(seletor).focus();
        };
        if (tamanhosDe(produto(id)).length && !tamanho) return falha('Escolhe primeiro o tamanho.', 'input[name^="tam-"]:not(:disabled)');
        const { extra: segunda } = produto(id);
        if (segunda && !escolha) return falha(`Falta escolher: ${segunda.nome.toLowerCase()}.`, 'input[name^="extra-"]');
        if (levaNome(tipo) && !NOME_OK.test(nome)) return falha('Escreve o nome a estampar, só com letras.', '.campo-nome');
        if (levaNumero(tipo) && !NUMERO_OK.test(numero)) return falha('Escreve um número de 0 a 99.', '.campo-numero');

        if (restante(id, tamanho) < 1) return falha('Já tens na encomenda todas as unidades disponíveis.', '.produto-adicionar');

        const seguir = () => juntar(cartao, { id, tipo, tamanho, escolha, nome, numero });
        comCondicoes(() => {
            if (tipo) pedirConfirmacao({ id, tamanho, nome, numero }, seguir);
            else seguir();
        });
    }

    function juntar(cartao, { id, tipo, tamanho, escolha, nome, numero }) {
        const linha = carrinho.find(l => l.id === id && l.tamanho === tamanho && l.escolha === escolha
            && (l.nome || '') === nome && (l.numero || '') === numero);
        if (linha) linha.qtd = Math.min(MAX, linha.qtd + 1);
        else carrinho.push({ id, tamanho, escolha, nome, numero, qtd: 1 });

        // a próxima peça começa sem personalização
        if (tipo) {
            cartao.querySelector('input[name^="pers-"][value=""]').checked = true;
            cartao.querySelector('.campo-nome').value = '';
            cartao.querySelector('.campo-numero').value = '';
            atualizarCartao(cartao);
        }
        avisarAdicionado({ id, tamanho });
        atualizar();
        voarParaCesto(cartao).then(abrir);
    }

    paineis.addEventListener('input', e => {
        const campo = e.target;
        const cartao = campo.closest('.produto');
        if (campo.matches('.campo-nome')) {
            const pos = campo.selectionStart;
            campo.value = campo.value.toUpperCase();
            campo.setSelectionRange(pos, pos);
        }
        if (campo.matches('.campo-numero')) campo.value = campo.value.replace(/\D/g, '');
        cartao.querySelector('.produto-erro').textContent = '';
        atualizarCartao(cartao);
    });

    /* ---------- carrinho ---------- */

    const dialogo = $id('carrinho');

    // o cesto flutua na página e só aparece depois de se juntar o primeiro artigo
    const cesto = document.createElement('button');
    cesto.type = 'button';
    cesto.id = 'abrir-carrinho';
    cesto.className = 'loja-cesto';
    cesto.hidden = true;
    cesto.innerHTML = `
        <svg viewBox="0 0 48 48" width="34" height="34" fill="none" stroke="currentColor" stroke-width="3"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 19h38l-4 21H9zM15 19l7-12M33 19 26 7M17 26v8M24 26v8M31 26v8"/>
        </svg><strong></strong>`;
    document.body.append(cesto);

    // arrasta-se para qualquer sítio: ao largar encosta ao lado mais próximo, e o lugar fica guardado
    const CHAVE_LUGAR = 'grcc-cesto-lugar';
    const lugar = { lado: 'direita', altura: 1, ...ler(CHAVE_LUGAR, {}) }; // altura: 0 = em cima, 1 = em baixo
    if (!(lugar.altura >= 0 && lugar.altura <= 1)) lugar.altura = 1;

    // espaço livre entre o topo e o rodapé, que são fixos
    function limites() {
        const folga = 14;
        const topo = document.querySelector('#header .main-menu').getBoundingClientRect().bottom;
        const rodape = document.querySelector('#footer .footer');
        const fundo = rodape ? Math.min(innerHeight, rodape.getBoundingClientRect().top) : innerHeight;
        const cima = topo + folga;
        return {
            esquerda: folga, direita: document.documentElement.clientWidth - cesto.offsetWidth - folga,
            cima, baixo: Math.max(cima, fundo - cesto.offsetHeight - folga)
        };
    }
    function pousarCesto() {
        if (cesto.hidden) return;
        const l = limites();
        cesto.style.left = l[lugar.lado === 'esquerda' ? 'esquerda' : 'direita'] + 'px';
        cesto.style.top = l.cima + (l.baixo - l.cima) * lugar.altura + 'px';
    }
    window.addEventListener('resize', pousarCesto);

    let arrasto = null;
    let arrastou = false;
    cesto.addEventListener('pointerdown', e => {
        if (e.button) return;
        arrastou = false;
        arrasto = { x: e.clientX, y: e.clientY, esquerda: cesto.offsetLeft, cima: cesto.offsetTop };
        cesto.setPointerCapture(e.pointerId);
    });
    // senão o navegador começa a arrastar uma imagem da página e interrompe o movimento
    cesto.addEventListener('mousedown', e => e.preventDefault());
    cesto.addEventListener('pointermove', e => {
        if (!arrasto) return;
        const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
        if (!arrastou && Math.hypot(dx, dy) < 8) return; // um toque com a mão a tremer não é arrastar
        arrastou = true;
        cesto.classList.add('a-arrastar');
        const l = limites();
        arrasto.agoraX = Math.max(l.esquerda, Math.min(l.direita, arrasto.esquerda + dx));
        arrasto.agoraY = Math.max(l.cima, Math.min(l.baixo, arrasto.cima + dy));
        cesto.style.left = arrasto.agoraX + 'px';
        cesto.style.top = arrasto.agoraY + 'px';
    });
    function largarCesto() {
        if (!arrasto) return;
        const { agoraX, agoraY } = arrasto;
        arrasto = null;
        cesto.classList.remove('a-arrastar');
        if (!arrastou) return;
        const l = limites();
        lugar.lado = agoraX < (l.esquerda + l.direita) / 2 ? 'esquerda' : 'direita';
        lugar.altura = l.baixo > l.cima ? (agoraY - l.cima) / (l.baixo - l.cima) : 1;
        guardar(CHAVE_LUGAR, lugar);
        pousarCesto();
    }
    cesto.addEventListener('pointerup', largarCesto);
    cesto.addEventListener('pointercancel', largarCesto);
    cesto.addEventListener('keydown', e => { // com o teclado: setas
        if (!/^Arrow/.test(e.key)) return;
        e.preventDefault();
        if (e.key === 'ArrowLeft') lugar.lado = 'esquerda';
        if (e.key === 'ArrowRight') lugar.lado = 'direita';
        if (e.key === 'ArrowUp') lugar.altura = Math.max(0, lugar.altura - .25);
        if (e.key === 'ArrowDown') lugar.altura = Math.min(1, lugar.altura + .25);
        guardar(CHAVE_LUGAR, lugar);
        pousarCesto();
    });

    const PASSOS = { cesto: ['O teu cesto', 'Continuar a comprar'], dados: ['Os teus dados', 'Cesto'], pagar: ['Pagamento', 'Dados'] };
    const ORDEM = Object.keys(PASSOS);
    function mostrarPasso(passo) {
        dialogo.dataset.passo = passo; // 'cesto', 'dados' ou 'pagar': o css mostra só as partes .so-<passo>
        dialogo.querySelectorAll('[data-ir-passo]').forEach((b, i) => {
            b.classList.toggle('feito', i < ORDEM.indexOf(passo));
            if (b.dataset.irPasso === passo) b.setAttribute('aria-current', 'step');
            else b.removeAttribute('aria-current');
        });
        $id('carrinho-titulo').textContent = PASSOS[passo][0];
        $id('compra-voltar').lastElementChild.textContent = PASSOS[passo][1];
        const seguinte = ORDEM[ORDEM.indexOf(passo) + 1];
        $id('compra-seguinte').hidden = !seguinte;
        $id('compra-seguinte').firstElementChild.textContent = { dados: 'Dados', pagar: 'Pagamento' }[seguinte] || '';
        porBarra();
        $id('carrinho-corpo').scrollTop = 0;
        $id('erro-envio').textContent = '';
    }

    // a barra azul dos menus do site: assenta no passo atual e segue o rato
    const passosCesto = dialogo.querySelector('.compra-passos'), barraCesto = passosCesto.querySelector('.compra-barra');
    function porBarra(botaoPasso = passosCesto.querySelector('[aria-current]')) {
        if (!botaoPasso) return;
        barraCesto.style.left = botaoPasso.offsetLeft + 'px';
        barraCesto.style.width = botaoPasso.offsetWidth + 'px';
    }
    passosCesto.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.closest('button')) porBarra(e.target.closest('button')); });
    passosCesto.addEventListener('pointerleave', () => porBarra());
    passosCesto.addEventListener('focusin', e => porBarra(e.target));
    passosCesto.addEventListener('focusout', () => porBarra());
    addEventListener('resize', () => porBarra());

    // uma página empurra a outra: para a frente vêm da direita, para trás da esquerda
    let aDeslizar = false;
    async function irParaPasso(passo) {
        if (!carrinho.length) passo = 'cesto'; // sem artigos não há pagamento
        const antes = dialogo.dataset.passo;
        if (aDeslizar || passo === antes) return;
        if (passo === 'pagar' && !camposCertos('dados')) { // faltam dados: fica, ou vai, para esse passo
            if (antes === 'dados') return;
            passo = 'dados';
        }
        if (semMovimento.matches) { mostrarPasso(passo); return; }

        aDeslizar = true;
        const corpo = $id('carrinho-corpo'), rodape = $id('cesto-rodape');
        const sentido = ORDEM.indexOf(passo) > ORDEM.indexOf(antes) ? 1 : -1;
        // a página que sai é uma cópia, só para se ver: a verdadeira já é a que entra
        const copia = corpo.cloneNode(true), escritos = corpo.querySelectorAll('input:not([type=file]), textarea');
        copia.querySelectorAll('input:not([type=file]), textarea').forEach((c, i) => { c.value = escritos[i].value; });
        copia.querySelectorAll('.so-cesto, .so-dados, .so-pagar').forEach(e => {
            if (e.classList.contains('so-' + antes)) e.classList.remove('so-' + antes);
            else e.remove();
        });
        copia.inert = true;
        copia.setAttribute('aria-hidden', 'true');
        copia.classList.add('compra-sai');
        Object.assign(copia.style, { top: corpo.offsetTop + 'px', height: corpo.offsetHeight + 'px' });
        dialogo.append(copia);
        copia.scrollTop = corpo.scrollTop;
        const alturaAntes = rodape.offsetHeight;

        mostrarPasso(passo);
        const tempo = { duration: 460, easing: 'cubic-bezier(.65, 0, .15, 1)' };
        const x = v => ({ transform: `translateX(${v * sentido}%)` });
        const pecas = [...corpo.querySelectorAll(`.so-${passo} > *`)].filter(e => e.offsetHeight).slice(0, 10);
        const movimentos = [
            copia.animate([x(0), x(-100)], { ...tempo, fill: 'forwards' }),
            corpo.animate([x(100), x(0)], tempo),
            rodape.animate([{ height: alturaAntes + 'px', overflow: 'hidden' }, { height: rodape.offsetHeight + 'px', overflow: 'hidden' }], tempo),
            // os campos chegam um a seguir ao outro
            ...pecas.map((e, i) => e.animate([{ opacity: 0, transform: `translateX(${40 * sentido}px)` }, { opacity: 1, transform: 'none' }],
                { duration: 360, delay: 160 + i * 40, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' }))
        ];
        await Promise.all(movimentos.map(m => m.finished)).catch(() => { });
        copia.remove();
        aDeslizar = false;
    }

    function abrir() {
        mostrarPasso('cesto');
        if (!dialogo.open) dialogo.showModal();
        porBarra(); // só com o painel aberto há medidas
        document.fonts.ready.then(() => porBarra());
        verMembro();
        estamparLinhas(); // só com o painel aberto se consegue medir o texto
    }

    async function fechar() {
        if (!dialogo.open || dialogo.classList.contains('a-fechar')) return;
        if (!semMovimento.matches) {
            dialogo.classList.add('a-fechar');
            await Promise.all(dialogo.getAnimations().map(a => a.finished)).catch(() => { });
            dialogo.classList.remove('a-fechar');
        }
        dialogo.close();
        $id('cesto-adicionado').hidden = true;
    }

    cesto.addEventListener('click', () => { if (!arrastou) abrir(); arrastou = false; });
    ['fechar-carrinho', 'carrinho-voltar'].forEach(id => $id(id).addEventListener('click', fechar));
    dialogo.addEventListener('click', e => { if (e.target === dialogo) fechar(); }); // clique fora
    dialogo.addEventListener('cancel', e => { e.preventDefault(); if (!dialogo.inert) fechar(); }); // tecla Esc
    const avancar = async passo => {
        await irParaPasso(passo);
        $id('carrinho-titulo').focus({ preventScroll: true }); // quem usa leitor de ecrã ouve em que passo está
    };
    $id('finalizar').addEventListener('click', () => comCondicoes(() => avancar('dados')));
    $id('ir-pagar').addEventListener('click', async () => {
        if (!camposCertos('dados')) return;
        await avancar('pagar');
        if (!metodo && total() > 0) abrirDrop($id('pagamento-opcoes'), true);
    });
    $id('compra-seguinte').addEventListener('click', () => $id(dialogo.dataset.passo === 'cesto' ? 'finalizar' : 'ir-pagar').click());
    $id('compra-voltar').addEventListener('click', () => {
        const i = ORDEM.indexOf(dialogo.dataset.passo);
        if (i > 0 && carrinho.length) avancar(ORDEM[i - 1]);
        else fechar();
    });
    dialogo.querySelector('.compra-passos').addEventListener('click', e => {
        const b = e.target.closest('[data-ir-passo]');
        if (b) irParaPasso(b.dataset.irPasso);
    });

    // a imagem do artigo voa até ao cesto, e só depois o painel abre
    async function voarParaCesto(cartao) {
        const img = cartao && cartao.querySelector('.produto-imagem img');
        if (!img || semMovimento.matches) return;
        const de = cartao.querySelector('.produto-imagem').getBoundingClientRect();
        const ate = cesto.getBoundingClientRect();
        const voo = img.cloneNode();
        voo.className = 'cesto-voo';
        voo.alt = '';
        const lado = Math.min(de.width, de.height) * .8;
        Object.assign(voo.style, {
            left: de.left + (de.width - lado) / 2 + 'px', top: de.top + (de.height - lado) / 2 + 'px',
            width: lado + 'px', height: lado + 'px'
        });
        document.body.append(voo);
        const x = ate.left + ate.width / 2 - de.left - de.width / 2;
        const y = ate.top + ate.height / 2 - de.top - de.height / 2;
        await voo.animate([
            { transform: 'none', opacity: 1 },
            { transform: `translate(${x * .55}px, ${y * .75 - 40}px) scale(.5)`, opacity: 1, offset: .6 },
            { transform: `translate(${x}px, ${y}px) scale(.08)`, opacity: .4 }
        ], { duration: 620, easing: 'cubic-bezier(.4, 0, .3, 1)' }).finished.catch(() => { });
        voo.remove();
        cesto.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 320 });
    }

    // nas linhas personalizadas a miniatura mostra as costas com o nome e o número
    function estamparLinhas() {
        $id('carrinho-linhas').querySelectorAll('.linha-imagem.costas').forEach(caixa => {
            const l = carrinho[caixa.dataset.i];
            estampar(caixa, l.nome, l.numero);
        });
    }

    // artigos sem tamanho que ainda não estão no cesto: juntam-se com um clique
    function mostrarSugestoes() {
        const lista = PRODUTOS.filter(p => aVenda(p) && p.stock.has('') && !p.extra && !p.personalizar
            && restante(p.id, '') > 0 && !carrinho.some(l => l.id === p.id)).slice(0, 3);
        const caixa = $id('cesto-sugestoes');
        caixa.hidden = !lista.length;
        caixa.innerHTML = `<h3>Junta ao teu cesto</h3><ul>${lista.map(p => `
            <li>
                <div class="sugestao-imagem" style="background-color:${p.fundo}"><img src="${escapar(p.imagem)}" alt=""></div>
                <span>${escapar(p.nome)}</span>
                <strong>${precoHtml(p)}</strong>
                <button type="button" data-juntar="${p.id}" aria-label="Juntar ${escapar(p.nome)} ao cesto">+</button>
            </li>`).join('')}</ul>`;
    }
    $id('cesto-sugestoes').addEventListener('click', e => {
        const b = e.target.closest('[data-juntar]');
        if (!b) return;
        carrinho.push({ id: b.dataset.juntar, tamanho: '', escolha: '', nome: '', numero: '', qtd: 1 });
        avisarAdicionado(carrinho[carrinho.length - 1]);
        atualizar();
        $id('carrinho-corpo').scrollTo({ top: 0, behavior: semMovimento.matches ? 'instant' : 'smooth' });
        $id('finalizar').focus({ preventScroll: true });
    });

    const SETA = '<svg class="drop-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>';
    const abrirDrop = (caixa, sim) => {
        caixa.classList.toggle('aberto', sim);
        caixa.querySelector('.drop-atual').setAttribute('aria-expanded', sim);
        // depois de descer, a lista inteira fica à vista
        if (sim) setTimeout(() => caixa.scrollIntoView({ block: 'nearest', behavior: semMovimento.matches ? 'instant' : 'smooth' }), 380);
    };

    /* ---------- cupão, e desconto de quem entrou na área de sócio ou de atleta ----------
       Quem entra fica com a chave secreta guardada neste telemóvel. A loja só a lê e manda-a à folha, que diz o desconto.
       Área de sócio: já existe, a chave é a do cartão ('grcc-cartao-socio', escrita por js/socios.js e js/cartao-app.js).
       Área de atleta: quando existir, basta guardar { codigo } em 'grcc-atleta', com o codigo da folha Atletas. */

    const SESSOES = [['socio', 'grcc-cartao-socio'], ['atleta', 'grcc-atleta']].filter(([area]) => LOJA.descontos[area]);
    function lerSessao() {
        for (const [area, gaveta] of SESSOES) {
            try {
                const { codigo, demo } = JSON.parse(localStorage.getItem(gaveta)) || {};
                if (!demo && /^[a-f0-9]{32}$/.test(codigo)) return { tipo: 'membro', area, codigo };
            } catch { /* gaveta estragada: conta como quem não entrou */ }
        }
        return null;
    }

    const CHAVE_CUPAO = 'grcc-cupao';
    let cupao = LOJA.descontos.codigo ? lerVisita(CHAVE_CUPAO, null) : null; // { pedido, regra }, já confirmado pela folha
    if (!cupao?.regra) cupao = null;
    let membro = null; // { pedido, regra }, { pedido, erro } ou { pedido } enquanto a folha confirma
    let semMembro = false; // o sócio pode guardar o desconto para outra compra

    // a mesma conta de calcularDesconto, no programa da folha, que volta a confirmar tudo no envio
    function valorDe(d) {
        if (!d) return 0;
        const linhas = carrinho.map(l => ({ id: l.id, qtd: l.qtd, promo: produto(l.id).preco, base: produto(l.id).base }));
        if (linhas.reduce((s, l) => s + l.promo * l.qtd, 0) < d.minimo) return 0;
        const contam = linhas.filter(l => !d.artigos || d.artigos.includes(l.id));
        if (d.euros) return centimos(Math.min(d.euros, contam.filter(l => d.acumula || l.promo === l.base).reduce((s, l) => s + l.promo * l.qtd, 0)));
        return centimos(contam.reduce((s, l) => s + Math.max(0, l.promo - centimos((d.acumula ? l.promo : l.base) * (1 - d.percentagem / 100))) * l.qtd, 0));
    }
    // só conta um desconto: o que for melhor para o cliente
    function descontoAtivo() {
        const valorCupao = valorDe(cupao?.regra), valorMembro = semMembro ? 0 : valorDe(membro?.regra);
        if (!valorCupao && !valorMembro) return null;
        return valorCupao >= valorMembro ? cupao : membro;
    }
    const valorDesconto = () => valorDe(descontoAtivo()?.regra);

    function porqueNao(regra) {
        if (carrinho.reduce((s, l) => s + produto(l.id).preco * l.qtd, 0) < regra.minimo) return `Precisas de pelo menos ${euros(regra.minimo)} em artigos.`;
        if (regra.artigos && !carrinho.some(l => regra.artigos.includes(l.id))) return 'Não se aplica aos artigos do cesto.';
        return 'Os artigos do cesto já têm uma promoção igual ou melhor.';
    }

    const zonaCupao = $id('cesto-cupao');
    zonaCupao.innerHTML = `
        <form class="cupao-form" novalidate ${LOJA.descontos.codigo ? '' : 'hidden'}>
            <label for="cupao-codigo">Código de desconto ou cupão</label>
            <div><input type="text" id="cupao-codigo" maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done">
                <button type="submit">Aplicar</button></div>
            <p class="campo-erro" id="cupao-erro" role="alert"></p>
        </form>
        <div id="cupao-estado" role="status"></div>`;
    const formCupao = zonaCupao.querySelector('form'), erroCupao = $id('cupao-erro');
    formCupao.addEventListener('input', () => { erroCupao.textContent = ''; });
    formCupao.addEventListener('submit', async e => {
        e.preventDefault();
        const aplicar = formCupao.querySelector('button'), codigo = $id('cupao-codigo').value.trim();
        if (aplicar.disabled) return;
        erroCupao.textContent = codigo ? '' : 'Escreve o código.';
        if (!codigo) return;
        aplicar.disabled = true;
        aplicar.textContent = 'A ver…';
        try {
            const pedido = { tipo: 'codigo', codigo };
            const r = await enviarPedido({ acao: 'desconto', ...pedido });
            if (r.ok) { guardarCupao({ pedido, regra: r.desconto }); formCupao.reset(); atualizar(); }
            else erroCupao.textContent = r.erro;
        } catch (err) {
            console.error('loja.js: cupão por confirmar', err);
            erroCupao.textContent = 'Não conseguimos confirmar agora. Tenta outra vez.';
        }
        aplicar.disabled = false;
        aplicar.textContent = 'Aplicar';
    });
    function guardarCupao(novo) {
        cupao = novo;
        guardarVisita(CHAVE_CUPAO, cupao);
    }
    $id('cesto-rodape').addEventListener('click', e => {
        const { acao } = e.target.closest('button')?.dataset || {};
        if (acao === 'tirar-cupao') guardarCupao(null);
        else if (acao === 'tirar-membro') semMembro = true;
        else if (acao === 'usar-membro') semMembro = false;
        else return;
        atualizar();
        const seguinte = $id('cesto-rodape').querySelector('[data-acao]') || (formCupao.hidden ? $id('finalizar') : $id('cupao-codigo'));
        seguinte.focus({ preventScroll: true });
    });

    // quem entrou tem o desconto sem escrever nada
    async function verMembro() {
        const pedido = carrinho.length ? lerSessao() : null;
        if (pedido && membro?.pedido.codigo === pedido.codigo) return;
        membro = pedido && { pedido };
        mostrarCesto();
        if (!pedido) return;
        let r;
        try { r = await enviarPedido({ acao: 'desconto', ...pedido }); }
        catch (err) { console.error('loja.js: sessão por confirmar', err); r = { erro: 'Não conseguimos confirmar o teu desconto agora.' }; }
        if (membro?.pedido !== pedido) return; // entretanto saiu ou entrou outra pessoa
        membro = r.ok ? { pedido, regra: r.desconto } : { pedido, erro: r.erro };
        mostrarCesto();
    }
    addEventListener('storage', verMembro); // entrou ou saiu noutra janela
    addEventListener('pageshow', verMembro);
    const mostrarCesto = () => { if (carrinho.length) atualizar(); };

    const quanto = r => r.percentagem ? String(r.percentagem).replace('.', ',') + '%' : euros(r.euros);
    const htmlContas = retirar => valorDesconto() ? `
        <p><span>Subtotal</span><span>${euros(subtotal())}</span></p>
        <p class="menos"><span>${escapar(descontoAtivo().regra.rotulo)} (${quanto(descontoAtivo().regra)})${retirar ? ` <button type="button" data-acao="${descontoAtivo() === cupao ? 'tirar-cupao' : 'tirar-membro'}" aria-label="Retirar ${escapar(descontoAtivo().regra.rotulo)}">Retirar</button>` : ''}</span><span>-${euros(valorDesconto())}</span></p>` : '';

    function mostrarDesconto() {
        const ativo = descontoAtivo(), linhas = [];
        // o desconto em uso já está nas contas: aqui só se explica o que não está a contar
        const linha = (texto, nota, botao) => linhas.push(`<p class="cupao-linha">
            <span><strong>${texto}</strong>${nota ? ` ${nota}` : ''}</span>${botao || ''}</p>`);
        if (cupao && ativo !== cupao) {
            const nome = escapar(cupao.regra.rotulo);
            linha(nome, valorDe(cupao.regra) ? 'O teu desconto atual é melhor.' : porqueNao(cupao.regra), `<button type="button" data-acao="tirar-cupao" aria-label="Retirar ${nome}">Retirar</button>`);
        }
        if (membro?.regra) {
            const nome = escapar(membro.regra.rotulo);
            if (semMembro) linha(nome, 'Guardado para outra compra.', '<button type="button" data-acao="usar-membro">Usar</button>');
            else if (ativo !== membro) linha(nome, valorDe(membro.regra) ? 'O cupão é melhor.' : porqueNao(membro.regra));
        } else if (membro) linha(membro.erro ? '' : 'A confirmar o teu desconto…', membro.erro ? escapar(membro.erro) : '');
        else if (SESSOES.length) linhas.push(`<p class="cupao-entrar">${SESSOES.length > 1 ? 'Sócio ou atleta?' : SESSOES[0][0] === 'socio' ? 'Sócio?' : 'Atleta?'}
            <a href="socios.html#o-meu-cartao">Entrar</a></p>`);
        $id('cupao-estado').innerHTML = linhas.join('');
        formCupao.hidden = !LOJA.descontos.codigo || !!cupao;
        zonaCupao.hidden = formCupao.hidden && !linhas.length;
        $id('cesto-contas').innerHTML = htmlContas(true);
    }

    // pôr o cesto a zeros: pede um segundo toque, para não se perder tudo por engano
    const esvaziar = $id('esvaziar'), textoEsvaziar = esvaziar.lastElementChild;
    esvaziar.addEventListener('click', () => {
        const CONFIRMA = 'Confirmar?';
        if (textoEsvaziar.textContent !== CONFIRMA) {
            textoEsvaziar.textContent = CONFIRMA;
            setTimeout(() => { textoEsvaziar.textContent = 'Esvaziar'; }, 4000);
            return;
        }
        carrinho = [];
        avisoStock = '';
        $id('cesto-adicionado').hidden = true;
        guardarCupao(null);
        renovarReferencia();
        atualizar();
    });

    function avisarAdicionado(l) {
        $id('cesto-adicionado').textContent = `Adicionado ao cesto: ${produto(l.id).nome}${l.tamanho ? ', tamanho ' + l.tamanho : ''}`;
        $id('cesto-adicionado').hidden = false;
    }

    function atualizar() {
        guardarVisita(CHAVE, carrinho);
        esvaziar.hidden = !carrinho.length;
        textoEsvaziar.textContent = 'Esvaziar';
        const n = unidades();

        const conta = `${n} ${n === 1 ? 'artigo' : 'artigos'}`;
        cesto.setAttribute('aria-label', n ? `Ver cesto: ${conta}, ${euros(total())}` : 'Ver cesto: vazio');
        cesto.querySelector('strong').textContent = n || '';
        cesto.hidden = n === 0;
        pousarCesto();
        dialogo.classList.toggle('vazio', n === 0);
        dialogo.style.setProperty('--conta', `"${n}"`);
        if (!n) mostrarPasso('cesto');
        // primeiro artigo: "Comprar"; com a encomenda começada: "Adicionar à encomenda"
        paineis.querySelectorAll('.produto-adicionar').forEach(b => {
            b.textContent = n ? 'Adicionar à encomenda' : 'Comprar';
        });
        $id('confirmar-sim').textContent = n ? 'Confirmar e adicionar' : 'Confirmar e comprar';
        $id('carrinho-vazio').hidden = n > 0;
        $id('carrinho-cheio').hidden = n === 0;
        $id('carrinho-total').textContent = euros(total());
        $id('carrinho-stock').textContent = avisoStock;
        $id('carrinho-stock').hidden = !avisoStock;
        $id('carrinho-personalizacao').textContent = LOJA.avisoPersonalizacao;
        $id('carrinho-personalizacao').hidden = !carrinho.some(personalizada);
        mostrarDesconto();
        mostrarPagamento();

        $id('carrinho-linhas').innerHTML = carrinho.map((l, i) => {
            const p = produto(l.id);
            return `
            <li>
                <div class="linha-imagem${personalizada(l) ? ' costas' : ''}" data-i="${i}" style="background-color:${p.fundo}">${personalizada(l)
                    ? `<div class="linha-peca"><img src="${escapar(p.costas)}" alt="">${svgCostas(p)}</div>`
                    : `<img src="${escapar(p.imagem)}" alt="">`}</div>
                <div class="linha-nome">
                    <strong>${escapar(p.nome)}</strong>
                    <span>${[p.referencia && 'Ref. ' + p.referencia, l.tamanho && 'Tamanho ' + l.tamanho, l.escolha && p.extra.nome + ' ' + l.escolha].filter(Boolean).map(escapar).join(' · ')}</span>
                    ${personalizada(l) ? `<span>Com ${escapar([l.nome, l.numero && (l.nome ? '' : 'número ') + l.numero].filter(Boolean).join(' '))} (+${euros(extra(l))})</span>` : ''}
                    <button type="button" class="linha-remover" data-i="${i}" data-acao="remover"
                        aria-label="Remover ${escapar(nomeLinha(l))}">${traco('<path d="M5 5l14 14M19 5L5 19"/>')}</button>
                </div>
                <div class="linha-qtd">
                    <button type="button" data-i="${i}" data-acao="menos" ${l.qtd <= 1 ? 'disabled' : ''}
                        aria-label="Menos uma unidade de ${escapar(nomeLinha(l))}">&minus;</button>
                    <span>${l.qtd}</span>
                    <button type="button" data-i="${i}" data-acao="mais" ${l.qtd >= MAX || restante(l.id, l.tamanho) < 1 ? 'disabled' : ''}
                        aria-label="Mais uma unidade de ${escapar(nomeLinha(l))}">+</button>
                </div>
                <span class="linha-preco">${precoHtml(p, extra(l), l.qtd)}</span>
            </li>`;
        }).join('');
        estamparLinhas();
        mostrarSugestoes();
    }

    $id('carrinho-linhas').addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        const { i, acao } = b.dataset;
        if (acao === 'mais') carrinho[i].qtd++;
        if (acao === 'menos') carrinho[i].qtd--;
        if (acao === 'remover') carrinho.splice(i, 1);
        atualizar();
        // a lista foi redesenhada: devolve o foco ao mesmo botão
        const mesmo = $id('carrinho-linhas').querySelector(`[data-i="${i}"][data-acao="${acao}"]:not(:disabled)`);
        (mesmo || $id('fechar-carrinho')).focus();
    });

    /* ---------- sede: mapa dentro do site, telefone e telemóvel ---------- */

    const { morada, telefone, telemovel } = LOJA.contacto;
    const internacional = n => { // 912 345 678 -> 351912345678
        const d = n.replace(/\D/g, '').replace(/^00/, '');
        return d.length === 9 ? '351' + d : d;
    };
    // o código postal vai para uma linha só dele
    if (morada) $id('sede-morada').innerHTML = morada.split(/,\s*(?=\d{4}-\d{3})/).map(escapar).join('<br>');
    if (telefone) {
        $id('sede-telefone').href = 'tel:+' + internacional(telefone);
        $id('sede-telefone').querySelector('span').textContent = telefone;
    }
    $id('sede-email').href = 'mailto:' + LOJA.email;
    $id('sede-email').querySelector('span').textContent = LOJA.email;

    const contactar = $id('contactar');
    if (telemovel) {
        const numero = internacional(telemovel);
        const botaoMovel = $id('sede-telemovel');
        botaoMovel.parentElement.hidden = false;
        botaoMovel.querySelector('span').textContent = telemovel;
        botaoMovel.setAttribute('aria-label', `${telemovel}: ligar, enviar mensagem ou WhatsApp`);
        $id('contactar-titulo').textContent = telemovel;
        contactar.querySelector('[data-tipo=tel]').href = 'tel:+' + numero;
        contactar.querySelector('[data-tipo=sms]').href = 'sms:+' + numero;
        contactar.querySelector('[data-tipo=whatsapp]').href = 'https://wa.me/' + numero;
        botaoMovel.addEventListener('click', () => contactar.showModal());
        contactar.addEventListener('click', e => { if (e.target.closest('a')) contactar.close(); });
    }

    const mapa = $id('mapa');
    const MAPA = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d5243.990024057787!2d-16.838580423100872!3d32.66070168991918!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0xc6061df520e7be7%3A0xec6a805f7cf06bac!2sEst%C3%A1dio%20do%20G.R.%20Cruzado%20Canicense!5e1!3m2!1spt-PT!2spt!4v1796302645209!5m2!1spt-PT!2spt';
    $id('abrir-mapa').addEventListener('click', () => {
        // o Google só é contactado quando alguém pede o mapa
        if (!$id('mapa-caixa').firstChild) {
            const quadro = document.createElement('iframe');
            quadro.title = 'Mapa da sede do clube';
            quadro.allowFullscreen = true;
            quadro.referrerPolicy = 'strict-origin-when-cross-origin';
            quadro.src = MAPA;
            $id('mapa-caixa').append(quadro);
        }
        $id('mapa-morada').innerHTML = $id('sede-morada').innerHTML;
        mapa.showModal();
    });
    [mapa, contactar].forEach(d => d.addEventListener('click', e => {
        if (e.target === d || e.target.closest('[data-fechar]')) d.close();
    }));

    /* ---------- pagamento ---------- */

    const AVISO = LOJA.avisoPagamento;
    document.querySelectorAll('.aviso-pagamento').forEach(p => { p.textContent = AVISO; });
    const PAGAMENTOS = [
        { id: 'transferencia', valor: 'Transferência ou Multibanco', nome: 'Transferência ou Multibanco', texto: 'Para o IBAN do clube',
            icone: '<path d="M3 9l9-5 9 5zM5 9v9M10 9v9M14 9v9M19 9v9M3 20h18"/>', existe: LOJA.pagamento.iban, dados: [['IBAN', LOJA.pagamento.iban, true]] },
        { id: 'mbway', valor: 'MB WAY', nome: 'Depósito MB WAY', texto: 'Envias tu para o clube',
            icone: '<rect x="3" y="2" width="11" height="20" rx="2"/><path d="M7 18.5h3M12 10h9M18 7l3 3-3 3"/>',
            existe: LOJA.pagamento.mbway && (LOJA.pedidoMbway || !LOJA.mbwayAutomatico), dados: [['Número MB WAY', LOJA.pagamento.mbway, true]] },
        { id: 'pedido', valor: LOJA.pedidoMbway ? 'Pedido MB WAY' : 'MB WAY', nome: 'Pedido MB WAY', texto: 'Recebes o pedido e aceitas',
            icone: '<rect x="10" y="2" width="11" height="20" rx="2"/><path d="M14 18.5h3M3 10h9M9 7l3 3-3 3"/>', existe: true, dados: [] }
    ].filter(m => m.existe);

    // a referência existe antes do envio, para o cliente a pôr no descritivo do pagamento
    const CHAVE_REF = 'grcc-referencia';
    let referencia = lerVisita(CHAVE_REF, '');
    if (!/^\d{4}-[A-Z2-9]{4}$/.test(referencia)) renovarReferencia();

    function renovarReferencia() {
        referencia = novaReferencia();
        guardarVisita(CHAVE_REF, referencia);
    }

    // lista própria, que desce dentro da página: nada depende do telemóvel ou do navegador
    const drop = $id('pagamento-opcoes');
    const iconePagamento = m => `<svg class="drop-icone" viewBox="0 0 24 24" aria-hidden="true">${m.icone}</svg>`;
    const textoPagamento = m => `<span><strong>${m.nome}</strong><em>${m.texto}</em></span>`;
    drop.className = 'loja-drop';
    drop.setAttribute('role', 'group');
    drop.innerHTML = `
        <input type="hidden" name="Pagamento">
        <button type="button" class="drop-atual" aria-expanded="false" aria-controls="pagamento-lista"></button>
        <div class="drop-lista" id="pagamento-lista"><div><ul>${PAGAMENTOS.map(m => `
            <li><button type="button" data-metodo="${m.id}">${iconePagamento(m)}${textoPagamento(m)}<i aria-hidden="true"></i></button></li>`).join('')}</ul></div></div>`;
    const botaoDrop = drop.querySelector('.drop-atual');
    let metodo = null;
    function escolherPagamento(id) {
        metodo = PAGAMENTOS.find(m => m.id === id) || null;
        drop.querySelector('input').value = metodo ? metodo.valor : '';
        botaoDrop.innerHTML = (metodo ? iconePagamento(metodo) + textoPagamento(metodo)
            : `<svg class="drop-icone" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="1"/><path d="M2 10h20M6 15h4"/></svg>
               <span><strong>Escolhe como queres pagar</strong><em>${PAGAMENTOS.length} opções</em></span>`) + SETA;
        drop.querySelectorAll('[data-metodo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.metodo === id));
        drop.classList.remove('errado');
        mostrarPagamento();
    }
    drop.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b === botaoDrop) return abrirDrop(drop, !drop.classList.contains('aberto'));
        escolherPagamento(b.dataset.metodo);
        abrirDrop(drop, false);
        botaoDrop.focus({ preventScroll: true });
    });
    drop.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !drop.classList.contains('aberto')) return;
        e.preventDefault(); // fecha só a lista, não o cesto
        abrirDrop(drop, false);
        botaoDrop.focus();
    });

    const comPedido = () => metodo?.id === 'pedido' && total() > 0;

    // o número MB WAY é o do contacto, até o cliente escrever outro
    const numeroMbway = $id('enc-mbway');
    let outroNumero = false;
    numeroMbway.addEventListener('input', () => { outroNumero = !!numeroMbway.value; validarMbway(); });
    $id('enc-contacto').addEventListener('input', e => {
        if (!outroNumero) numeroMbway.value = e.target.value;
        validarMbway();
    });
    function validarMbway() {
        const n = numeroMbway.value.replace(/\D/g, '').replace(/^(00)?351(?=9\d{8}$)/, '');
        numeroMbway.setCustomValidity(!comPedido() || /^9[1236]\d{7}$/.test(n) ? ''
            : 'Escreve um telemóvel português com 9 algarismos.');
    }

    function mostrarPagamento() {
        const pedido = comPedido(), gratis = total() === 0, aMao = metodo && !pedido && !gratis;
        drop.hidden = gratis;
        $id('bloco-mbway').hidden = !pedido;
        $id('mbway-nota').textContent = LOJA.mbwayAutomatico
            ? 'Recebes o pedido ao enviar. Tens 4 minutos para aceitar.'
            : `O clube envia o pedido de ${euros(total())} para este número.`;
        $id('bloco-comprovativo').hidden = !aMao;
        $id('pagamento-dados').hidden = !aMao;
        validarMbway();
        if (!aMao) return;
        const linhas = [
            ...metodo.dados,
            ...[['Titular', LOJA.pagamento.titular], ['NIF', LOJA.pagamento.nif]].filter(l => l[1]),
            ['Valor', euros(total())],
            ['Descritivo', referencia, true]
        ];
        $id('pagamento-dados').innerHTML = linhas.map(([nome, valor, copiar]) => `
            <div><dt>${nome}</dt><dd><span>${escapar(valor)}</span>${copiar
                ? `<button type="button" data-copiar="${escapar(valor)}" aria-label="Copiar ${nome}">Copiar</button>` : ''}</dd></div>`).join('');
        mostrarComprovativo();
    }

    // botão do site por cima do campo de ficheiro do navegador
    const botaoFicheiro = document.createElement('label');
    botaoFicheiro.htmlFor = 'enc-comprovativo';
    botaoFicheiro.className = 'loja-ficheiro';
    botaoFicheiro.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/></svg><span></span>';
    $id('enc-comprovativo').classList.add('ficheiro-escondido');
    $id('enc-comprovativo').after(botaoFicheiro);

    // vermelho enquanto falta, verde quando está anexado
    function mostrarComprovativo() {
        const f = $id('enc-comprovativo').files[0], anexado = f && $id('enc-comprovativo').validity.valid;
        const nota = $id('sem-comprovativo');
        botaoFicheiro.lastElementChild.textContent = f ? 'Trocar o ficheiro' : 'Anexar comprovativo';
        nota.className = 'loja-estado-pagamento ' + (anexado ? 'verde' : 'vermelho');
        nota.innerHTML = anexado
            ? `<strong>Comprovativo anexado</strong>${escapar(f.name)}`
            : `<strong>Falta o comprovativo</strong>Podes enviar depois para <span class="como-esta">${escapar(LOJA.email)}</span>`;
    }

    $id('pagamento-dados').addEventListener('click', async e => {
        const b = e.target.closest('[data-copiar]');
        if (!b) return;
        try {
            await navigator.clipboard.writeText(b.dataset.copiar);
            b.textContent = 'Copiado';
            setTimeout(() => { b.textContent = 'Copiar'; }, 1800);
        } catch {
            getSelection().selectAllChildren(b.previousElementSibling); // sem permissão: deixa o texto selecionado
        }
    });

    const comprovativo = $id('enc-comprovativo');
    comprovativo.addEventListener('change', () => {
        const f = comprovativo.files[0];
        let erro = '';
        if (f && !/\.(pdf|jpe?g|png)$/i.test(f.name)) erro = 'Escolhe um ficheiro PDF, JPG ou PNG.';
        else if (f && f.size > 9 * 1024 * 1024) erro = 'O ficheiro tem mais de 9 MB. Escolhe um mais pequeno.';
        comprovativo.setCustomValidity(erro);
        mostrarComprovativo();
        mostrarErro(comprovativo);
    });

    /* ---------- envio ---------- */

    const form = $id('form-encomenda');
    const botao = $id('enviar-encomenda');
    const contacto = $id('enc-contacto');

    function validarContacto() {
        const ok = /^\+?[\d\s().-]+$/.test(contacto.value) && contacto.value.replace(/\D/g, '').length >= 9;
        contacto.setCustomValidity(!contacto.value || ok ? '' : 'Escreve um número com pelo menos 9 algarismos.');
    }
    contacto.addEventListener('input', validarContacto);
    // o navegador aceita "ana@gmail", a folha não
    function validarEmail() {
        const campo = $id('enc-email');
        campo.setCustomValidity(!campo.value.trim() || /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(campo.value.trim()) ? '' : 'Escreve um email válido.');
    }
    $id('enc-email').addEventListener('input', validarEmail);

    // os avisos dos campos são do site, não os balões do navegador
    form.noValidate = true;
    function mostrarErro(campo) {
        const { valid, customError, typeMismatch } = campo.validity;
        let nota = campo.parentElement.querySelector(`[data-erro="${campo.id}"]`);
        campo.setAttribute('aria-invalid', !valid);
        if (valid) return nota?.remove();
        if (!nota) {
            nota = document.createElement('p');
            nota.className = 'campo-erro';
            nota.dataset.erro = campo.id;
            nota.id = campo.id + '-erro';
            campo.setAttribute('aria-describedby', nota.id);
            (campo === comprovativo ? botaoFicheiro : campo).after(nota);
        }
        nota.textContent = customError ? campo.validationMessage : typeMismatch ? 'Escreve um email válido.' : 'Preenche este campo.';
    }
    form.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true') mostrarErro(e.target); });
    // confirma os campos de um passo, 'dados' ou 'pagar', e leva a pessoa ao primeiro que falta
    function camposCertos(passo) {
        validarContacto();
        validarEmail();
        validarMbway();
        const campos = [...form.querySelectorAll(`.so-${passo} :is(input[id], textarea)`)].filter(c => !c.closest('[hidden]'));
        campos.forEach(mostrarErro);
        const errado = campos.find(c => !c.validity.valid);
        if (errado && dialogo.dataset.passo === passo) {
            errado.focus({ preventScroll: true });
            errado.scrollIntoView({ block: 'center', behavior: semMovimento.matches ? 'instant' : 'smooth' });
        }
        if (errado) return false;
        if (passo !== 'pagar') return true;
        if (!metodo && total() > 0) {
            drop.classList.add('errado');
            abrirDrop(drop, true);
            return false;
        }
        return true;
    }
    escolherPagamento(null);

    function novaReferencia() {
        const d = new Date();
        const dois = n => String(n).padStart(2, '0');
        const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let fim = '';
        for (let i = 0; i < 4; i++) fim += letras[Math.floor(Math.random() * letras.length)];
        return `${dois(d.getDate())}${dois(d.getMonth() + 1)}-${fim}`;
    }

    function lerComprovativo() {
        const f = comprovativo.files[0];
        if (!f) return null;
        return new Promise((resolve, reject) => {
            const leitor = new FileReader();
            leitor.onload = () => resolve({
                tipo: /\.pdf$/i.test(f.name) ? 'application/pdf' : /\.png$/i.test(f.name) ? 'image/png' : 'image/jpeg',
                dados: leitor.result.split(',')[1]
            });
            leitor.onerror = () => reject(leitor.error);
            leitor.readAsDataURL(f);
        });
    }

    // fotografia de cada artigo para o email. As personalizadas levam as costas com o nome e o número escolhidos
    async function fotografar(l) {
        const p = produto(l.id), comNome = personalizada(l);
        const W = 360, H = 440, FOLGA = 22;
        try {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.src = comNome ? p.costas : p.imagem;
            await img.decode();
            if (comNome) await document.fonts.load('150px Sportecs', 'A1');
            const tela = document.createElement('canvas');
            tela.width = W;
            tela.height = H;
            const c = tela.getContext('2d');
            c.fillStyle = p.fundo;
            c.fillRect(0, 0, W, H);
            const largura = img.naturalWidth || 400, altura = img.naturalHeight || 400;
            const escala = Math.min((W - 2 * FOLGA) / largura, (H - 2 * FOLGA) / altura);
            const w = largura * escala, h = altura * escala, x = (W - w) / 2, y = (H - h) / 2;
            c.drawImage(img, x, y, w, h);
            if (comNome) {
                // as mesmas medidas de svgCostas e estampar
                const u = w / 900;
                c.fillStyle = p.personalizar;
                c.textAlign = 'center';
                if ('letterSpacing' in c) c.letterSpacing = 6 * u + 'px';
                let corpo = 150;
                const letra = t => { c.font = `${t * u}px Sportecs, Impact, sans-serif`; };
                letra(corpo);
                const comprimento = c.measureText(l.nome).width / u;
                if (comprimento > 470) letra(corpo *= 470 / comprimento);
                c.fillText(l.nome, x + w / 2, y + 370 * u);
                if ('letterSpacing' in c) c.letterSpacing = '0px';
                letra(400);
                c.fillText(l.numero, x + w / 2, y + 750 * u);
            }
            return tela.toDataURL('image/jpeg', .84);
        } catch (err) {
            console.error('loja.js: artigo sem fotografia no email', err);
            return ''; // a encomenda segue na mesma, com o texto
        }
    }

    // text/plain evita o pedido prévio de CORS, a que o Google não responde
    async function enviarPedido(pedido) {
        const res = await fetch(URL_LOJA, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(pedido)
        });
        return res.json();
    }

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (!carrinho.length || botao.disabled) return;
        const erro = $id('erro-envio');
        erro.textContent = '';
        if (!URL_LOJA) {
            erro.textContent = 'As encomendas ainda não estão ativas. Liga para o 291 934 017.';
            return;
        }

        if (dialogo.dataset.passo !== 'pagar') { $id('ir-pagar').click(); return; } // tecla Enter nos dados
        if (!camposCertos('dados')) { irParaPasso('dados'); return; }
        if (!camposCertos('pagar')) return;
        const campo = nome => form.elements[nome].value.trim();
        const email = campo('email');
        botao.disabled = true;
        botao.textContent = 'A enviar…';
        // enquanto envia, o painel não deixa mexer na encomenda
        dialogo.inert = true;
        let concluido = null;
        try {
            const pedido = comPedido(), pedidoAntigo = !LOJA.pedidoMbway && !LOJA.mbwayAutomatico;
            const anexo = pedido || total() === 0 ? null : await lerComprovativo();
            const fotografias = await Promise.all(carrinho.map(l => Promise.race([fotografar(l), new Promise(r => setTimeout(r, 6000, ''))])));
            const resposta = await enviarPedido({
                referencia, email,
                nome: campo('Nome'), contacto: campo('Contacto'),
                // o programa antigo da folha não conhece o pedido MB WAY: segue escrito nas observações, para o clube o fazer
                observacoes: (pedido && pedidoAntigo ? `PEDIR MB WAY de ${euros(total())} para ${campo('Telemovel')}. ` : '') + campo('Observações'),
                pagamento: campo('Pagamento'), telemovel: pedido ? campo('Telemovel') : '', armadilha: campo('armadilha'),
                total: total(), linhas: carrinho, comprovativo: anexo,
                desconto: descontoAtivo()?.pedido || null, condicoes: CONDICOES.versao,
                imagens: fotografias.map(f => f.split(',')[1] || '')
            });
            if (resposta.ok) concluido = [email, !!anexo, resposta.emails, resposta.mbway === 'pedido' ? campo('Telemovel') : '', fotografias,
                pedido && (LOJA.pedidoMbway || pedidoAntigo) ? campo('Telemovel') : ''];
            else erro.textContent = resposta.erro;
            if (resposta.repetida) { renovarReferencia(); mostrarPagamento(); }
        } catch (err) {
            console.error('loja.js: envio falhou', err);
            // repetir é seguro: a mesma referência nunca é registada duas vezes
            erro.textContent = 'Não conseguimos confirmar o envio. Verifica a ligação à internet e carrega outra vez em enviar.';
        }
        dialogo.inert = false;
        botao.disabled = false;
        botao.textContent = 'Encomendar e pagar';
        if (concluido) concluir(...concluido);
    });

    /* ---------- janela "Enviado" ---------- */

    // é criada aqui, e não no loja.html, para a confirmação nunca depender da versão da página
    document.getElementById('enviado')?.remove();
    const enviado = document.createElement('dialog');
    enviado.className = 'loja-enviado';
    enviado.id = 'enviado';
    enviado.setAttribute('aria-labelledby', 'enviado-titulo');
    enviado.innerHTML = `
        <button type="button" class="enviado-x" aria-label="Fechar e voltar à página inicial">${traco('<path d="M5 5l14 14M19 5L5 19"/>')}</button>
        <svg class="enviado-visto" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29"/><path d="M19 33l9 9 18-20"/></svg>
        <h2 id="enviado-titulo" tabindex="-1">Enviado</h2>
        <div id="enviado-texto"></div>
        <button type="button" class="enviado-ver" aria-expanded="false" aria-controls="enviado-encomenda">Ver a encomenda</button>
        <div id="enviado-encomenda" hidden></div>
        <div class="enviado-botoes">
            <button type="button" data-nova>Nova compra</button>
        </div>`;
    document.body.append(enviado);
    const sair = () => { location.href = 'index.html'; };
    enviado.querySelector('.enviado-x').addEventListener('click', sair);
    enviado.addEventListener('cancel', e => { e.preventDefault(); sair(); }); // tecla Esc
    enviado.querySelector('[data-nova]').addEventListener('click', () => {
        enviado.close();
        $id('produtos').scrollIntoView({ behavior: semMovimento.matches ? 'instant' : 'smooth' });
    });
    const ver = enviado.querySelector('.enviado-ver');
    function mostrarEncomenda(sim) {
        ver.setAttribute('aria-expanded', sim);
        ver.textContent = sim ? 'Esconder a encomenda' : 'Ver a encomenda';
        $id('enviado-encomenda').hidden = !sim;
    }
    ver.addEventListener('click', () => mostrarEncomenda(ver.getAttribute('aria-expanded') !== 'true'));

    // telemovel só vem preenchido quando seguiu um pedido MB WAY automático
    function concluir(email, anexado, emailsEnviados, telemovel, fotografias, pedidoMao) {
        $id('enviado-texto').innerHTML = `
            <p>${emailsEnviados
                ? `Recebemos a tua encomenda. Enviámos o resumo para ${escapar(email)}. Vê também no spam.`
                : 'Recebemos a tua encomenda, mas não conseguimos enviar o e-mail com o resumo. Guarda a referência.'}</p>
            <p>Referência: <strong>${referencia}</strong></p>
            ${telemovel ? '<div class="mbway-espera" id="mbway-espera" role="status"></div>' : ''}
            ${telemovel ? '' : total() === 0 ? '<p class="loja-estado-pagamento verde"><strong>Nada a pagar</strong>O desconto cobre a encomenda toda.</p>'
                : pedidoMao ? `<p class="loja-estado-pagamento amarelo"><strong>Vais receber um pedido MB WAY</strong>O clube vai pedir ${euros(total())} para o ${escapar(pedidoMao)}. Aceita-o na aplicação MB WAY.</p>`
                : anexado
                ? '<p class="loja-estado-pagamento verde"><strong>Comprovativo enviado</strong>Vamos confirmar o pagamento.</p>'
                : `<p class="loja-estado-pagamento vermelho"><strong>Falta o comprovativo</strong>Envia-o para ${escapar(LOJA.email)} com a referência ${referencia}.</p>`}`;
        $id('enviado-encomenda').innerHTML = `
            <ul>${carrinho.map((l, i) => {
                const p = produto(l.id);
                return `
                <li>
                    ${fotografias[i] ? `<img src="${fotografias[i]}" alt="" width="360" height="440">` : '<span></span>'}
                    <div>
                        <strong>${escapar(p.nome)}</strong>
                        <span>Quantidade: ${l.qtd}</span>
                        ${l.tamanho ? `<span>Tamanho: ${escapar(l.tamanho)}</span>` : ''}
                        ${l.escolha ? `<span>${escapar(p.extra.nome)}: ${escapar(l.escolha)}</span>` : ''}
                        ${l.nome ? `<span>Nome: ${escapar(l.nome)}</span>` : ''}
                        ${l.numero ? `<span>Número: ${escapar(l.numero)}</span>` : ''}
                    </div>
                    <b>${precoHtml(p, extra(l), l.qtd)}</b>
                </li>`;
            }).join('')}</ul>
            <div class="cesto-contas">${htmlContas()}</div>
            <p class="enviado-total"><span>Total</span><strong>${euros(total())}</strong></p>
            <p>Contactamos-te quando estiver pronta para levantar na sede.</p>`;
        mostrarEncomenda(false);

        if (telemovel) acompanharMbway(referencia, email, telemovel);

        // o que foi encomendado sai do stock desta página
        carrinho.forEach(l => {
            const { stock } = produto(l.id);
            stock.set(l.tamanho, stock.get(l.tamanho) - l.qtd);
        });
        carrinho = [];
        avisoStock = '';
        renovarReferencia();
        guardarCupao(null);
        membro = null; // o uso contou: na próxima compra volta a confirmar
        semMembro = false;
        form.reset();
        outroNumero = false;
        escolherPagamento(null);
        atualizar();
        dialogo.close();
        enviado.showModal();
        $id('enviado-titulo').focus(); // e não o X, que ficava com um quadrado azul à volta
        enviado.scrollTop = 0;
    }

    // espera que o cliente aceite o pedido no telemóvel e mostra o resultado
    async function acompanharMbway(ref, email, telemovel) {
        const caixa = $id('mbway-espera');
        const ESPERA = 5000, LIMITE = 5 * 60 * 1000; // o pedido vale 4 minutos
        const inicio = Date.now();
        caixa.className = 'mbway-espera';
        caixa.innerHTML = `<strong>Aceita o pagamento no teu telemóvel</strong>
            <p>Enviámos um pedido MB WAY para ${escapar(telemovel)}. Tens 4 minutos para o aceitar.</p>`;

        let estado = 'pendente';
        while (estado === 'pendente' && Date.now() - inicio < LIMITE) {
            await new Promise(r => setTimeout(r, ESPERA));
            try {
                const r = await enviarPedido({ acao: 'estado', referencia: ref, email });
                if (r.ok) estado = r.estado;
            } catch { /* falha de rede: tenta outra vez a seguir */ }
        }

        if (estado === 'paga') {
            caixa.classList.add('paga');
            caixa.innerHTML = '<strong>Pago MB WAY</strong><p>Recebemos o teu pagamento. Obrigado!</p>';
            return;
        }
        caixa.classList.add('falhou');
        caixa.innerHTML = `<strong>${estado === 'recusada' ? 'O pagamento foi recusado' : 'O pedido passou do tempo'}</strong>
            <p>A tua encomenda ficou guardada. Podes receber um novo pedido no telemóvel.</p>
            <button type="button" class="loja-btn loja-btn-claro">Pedir outra vez</button><p class="mbway-erro" role="alert"></p>`;
        const outra = caixa.querySelector('button');
        outra.addEventListener('click', async () => {
            outra.disabled = true;
            let erro = 'Não conseguimos pedir o pagamento. Tenta de novo daqui a pouco.';
            try {
                const r = await enviarPedido({ acao: 'repetir', referencia: ref, email, telemovel });
                if (r.ok) { acompanharMbway(ref, email, telemovel); return; }
                erro = r.erro;
            } catch { /* fica a mensagem geral */ }
            caixa.querySelector('.mbway-erro').textContent = erro;
            outra.disabled = false;
        });
    }

    atualizar();
    verMembro();
    tirarEntrada(true);
})().catch(err => {
    console.error('loja.js', err);
    tirarEntrada(false);
});
