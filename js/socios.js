/* =========================================================
   ZONA DE SÓCIO (ligada a uma Google Sheet, como a loja)
   ---------------------------------------------------------
   Quotas, direitos, benefícios, opções do formulário e
   dados de pagamento editam-se na folha de cálculo. Regras na folha
   "Instruções". O endereço da folha fica em js/socios-endereco.js.
   Requer antes: PapaParse, js/socios-endereco.js, js/cartao-socio.js
   e js/foto-socio.js.
   ========================================================= */

// o brasão fica no ecrã até a página estar pronta, como na loja
function tirarEntrada() {
    const entrada = document.getElementById('loja-carrega');
    if (!entrada || entrada.classList.contains('sai')) return;
    entrada.classList.add('sai');
    setTimeout(() => entrada.remove(), 600);
}

async function carregarSocios() {
    const $id = id => document.getElementById(id);
    const simples = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const escapar = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const euros = n => n.toLocaleString('pt-PT', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2, useGrouping: false }) + ' €';
    const lista = t => String(t ?? '').split('|').map(v => v.trim()).filter(Boolean);
    const hoje = new Date().toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');

    function lerPreco(texto) {
        let t = String(texto ?? '').replace(/[^\d.,]/g, '');
        if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
        const n = parseFloat(t);
        return n > 0 ? Math.round(n * 100) / 100 : null;
    }

    /* ---------- dados ---------- */

    async function lerFolha(nome) {
        const url = `dados/socios-${nome}.csv`;
        const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
        if (!res.ok) throw new Error(`${url}: ${res.status}`);
        return Papa.parse(await res.text(), { header: true, skipEmptyLines: 'greedy' }).data;
    }

    async function lerDados() {
        if (!URL_SOCIOS) {
            const [quotas, beneficios, parceiros, configuracao] = await Promise.all(['quotas', 'beneficios', 'parceiros', 'configuracao'].map(lerFolha));
            return { quotas, beneficios, parceiros, configuracao };
        }
        const res = await fetch(URL_SOCIOS, { signal: AbortSignal.timeout(30000) });
        const dados = await res.json();
        if (!dados.ok) throw new Error(dados.erro);
        return dados;
    }

    const dados = await lerDados();
    const todas = l => (l || []).map(o => Object.fromEntries(Object.entries(o).map(([k, v]) => [simples(k), String(v ?? '').trim()])));
    const linhas = l => todas(l).filter(o => simples(o.visivel) !== 'nao');
    const conf = {};
    linhas(dados.configuracao).forEach(l => { conf[simples(l.chave)] = l.valor; });

    const TEMAS = ['classico', 'jovem', 'atleta', 'premium'];
    const caminho = (pasta, t) => !t ? '' : /^https:\/\//.test(t) || t.includes('/') ? t : pasta + t;
    // com as escondidas: um cartão já emitido mantém o seu tema
    const todasQuotas = todas(dados.quotas).filter(q => q.nome).map(q => ({
        visivel: simples(q.visivel) !== 'nao', tema: TEMAS.includes(simples(q.tema)) ? simples(q.tema) : 'classico',
        cartao: lerPreco(q['preco cartao']) || 0, exemplo: caminho('images/socios/', q['foto exemplo']),
        nome: q.nome, descricao: q.descricao, preco: lerPreco(q.preco), periodo: q.periodo, direitos: lista(q.direitos), destaque: q.destaque,
        oferecer: simples(q.oferecer) === 'sim',
        min: parseInt(q['idade minima'], 10) || 0, max: parseInt(q['idade maxima'], 10) || 200
    })).filter(q => q.preco);
    // folha Configuração, "cartoes a lancar": Todos, ou o nome do único tipo a lançar
    const unica = todasQuotas.find(q => simples(q.nome) === simples(conf['cartoes a lancar']));
    const quotas = unica ? [unica] : todasQuotas.filter(q => q.visivel);
    // quem entra de novo vê as duas parcelas: a quota e o cartão físico
    const contas = (q, soma = true) => q.cartao ? `<dl class="contas"><div><dt>Quota${conf.epoca ? ' ' + escapar(conf.epoca) : ''}</dt><dd>${euros(q.preco)}</dd></div><div><dt>Cartão físico</dt><dd>+ ${euros(q.cartao)}</dd></div>${soma ? `<div class="soma"><dt>Novo sócio</dt><dd>${euros(precoNovo(q))}</dd></div>` : ''}</dl>` : '';
    const precoNovo = q => Math.round((q.preco + q.cartao) * 100) / 100; // quem entra paga também o cartão
    const temaDe = nome => (todasQuotas.find(q => simples(q.nome) === simples(nome)) || {}).tema || 'classico';

    document.querySelectorAll('[data-epoca]').forEach(e => { e.textContent = conf.epoca || ''; });
    if (conf['titulo topo']) $id('titulo-topo').innerHTML = lista(conf['titulo topo']).map(escapar).join('<br>');
    if (conf['texto topo']) $id('texto-topo').textContent = conf['texto topo'];
    $id('texto-consentimento').innerHTML = escapar(conf.consentimento || 'Autorizo o clube a usar estes dados para tratar da minha inscrição.')
        + ' <a href="privacidade.html" target="_blank">Política de Privacidade</a>';

    /* ---------- quotas, benefícios e opções do formulário ---------- */

    const idades = q => q.min && q.max < 200 ? `Dos ${q.min} aos ${q.max} anos` : q.max < 200 ? `Até aos ${q.max} anos` : q.min ? `A partir dos ${q.min} anos` : 'Todas as idades';

    const abas = $id('lista-quotas'), fundo = $id('nivel-fundo'), artes = $id('nivel-artes'), infos = $id('nivel-infos');
    let nivel = 0;
    let alvo = -1; // opção para onde o cartão vai a deslizar; os do caminho não contam

    abas.insertAdjacentHTML('beforeend', quotas.map((q, i) => `
        <button type="button" role="tab" class="nivel tema-${q.tema}" id="nivel-${i}" data-nivel="${i}" aria-controls="nivel-info-${i}">
            <span class="nivel-frase">${escapar(q.destaque || '')}</span>
            <span class="nivel-nome">${escapar(q.nome).replace(/^(s[óo]cio\s+)/i, '<span>$1</span>')}</span>
            <span class="nivel-preco"><b>${euros(q.preco)}</b> ${escapar(q.periodo || '')}</span>
        </button>`).join(''));
    infos.innerHTML = quotas.map((q, i) => `
        <article class="nivel-info tema-${q.tema}" id="nivel-info-${i}" role="tabpanel" aria-labelledby="nivel-${i}">
            <div>
                <h3>${escapar(q.nome)}</h3>
                <p>${escapar(q.descricao || '')}</p>
                <button type="button" class="ver-direitos" aria-expanded="false" aria-controls="direitos-${i}">Benefícios<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></button>
                <div class="direitos" id="direitos-${i}"><ul>${q.direitos.map(x => `<li>${escapar(x)}</li>`).join('')}</ul></div>
            </div>
            <div class="nivel-aderir">
                <p class="nivel-valor"><strong>${euros(q.preco)}</strong> ${escapar(q.periodo || '')}</p>
                ${contas(q)}
                <p class="nivel-idade">${idades(q)}</p>
                <button type="button" class="loja-btn" data-aderir="${i}">Aderir</button>
                ${q.oferecer ? `<button type="button" class="loja-btn socios-btn-claro" data-oferecer="${i}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7S10.5 3 8 3a2 2 0 0 0 0 4zM12 7s1.5-4 4-4a2 2 0 0 1 0 4z"/></svg>Oferecer este cartão</button>` : ''}
                <a class="socios-ligacao" href="#beneficios">Ver a rede de parceiros e patrocinadores atualmente em vigor</a>
            </div>
        </article>`).join('');
    const botoes = [...abas.querySelectorAll('.nivel')];
    quotas.forEach(q => {
        const casa = document.createElement('div');
        casa.innerHTML = `<div class="arte"><canvas class="arte-verso" width="900" height="1391"></canvas><canvas class="arte-frente" width="1340" height="868" role="img" aria-label="Cartão ${escapar(q.nome)}"></canvas></div>`;
        artes.append(casa);
        CartaoSocio.frente(casa.querySelector('.arte-frente'), { cartao: 'O teu nome', data: hoje, numero: 1938, estado: 'EFETIVO', tema: q.tema, tipo: q.nome, foto: q.exemplo }).catch(console.error);
        CartaoSocio.verso(casa.querySelector('.arte-verso'), { senha: conf.epoca, numero: 1938, prefixo: conf['prefixo codigo de barras'] }).catch(console.error);
    });

    // o fundo de cor desliza até à opção escolhida
    function medirNivel() {
        const b = botoes[nivel];
        if (!b || !b.offsetWidth) return;
        fundo.className = `nivel-fundo tema-${quotas[nivel].tema}`;
        fundo.style.width = b.offsetWidth + 'px';
        fundo.style.transform = `translateX(${b.offsetLeft}px)`;
    }
    // o cartão chega de frente, o verso sai de trás dele e vem à frente, e depois ficam os dois à vista
    let horasArte = [];
    function mostrarArte(i) {
        horasArte.forEach(clearTimeout);
        const cartoes = [...artes.querySelectorAll('.arte')];
        cartoes.forEach(c => c.classList.remove('verso-sai', 'verso-cima'));
        if (semMovimento.matches) return cartoes[i].classList.add('verso-sai');
        horasArte = [[950, 'verso-sai', true], [1500, 'verso-cima', true], [3700, 'verso-cima', false]]
            .map(([t, classe, sim]) => setTimeout(() => cartoes[i].classList.toggle(classe, sim), t));
    }
    // a passar de um para o outro, os cartões rodam em profundidade
    function inclinar() {
        const x = artes.scrollLeft / (artes.clientWidth || 1);
        [...artes.children].forEach((c, n) => c.style.setProperty('--longe', Math.max(-1, Math.min(1, n - x)).toFixed(3)));
    }

    // rolar = leva também o cartão. Quando é o dedo a passá-lo, já lá está
    function verNivel(i, rolar) {
        nivel = i;
        botoes.forEach((b, n) => { b.setAttribute('aria-selected', n === i); b.tabIndex = n === i ? 0 : -1; });
        [...infos.children].forEach((a, n) => {
            a.classList.toggle('ativo', n === i);
            if (n !== i) a.querySelectorAll('.ver-direitos').forEach(b => { b.setAttribute('aria-expanded', false); b.nextElementSibling.classList.remove('aberto'); });
        });
        medirNivel();
        mostrarArte(i);
        if (!rolar) return;
        alvo = i;
        artes.scrollTo({ left: i * artes.clientWidth, behavior: semMovimento.matches ? 'instant' : 'smooth' });
    }
    abas.addEventListener('click', e => { const b = e.target.closest('[data-nivel]'); if (b) verNivel(Number(b.dataset.nivel), true); });
    abas.addEventListener('keydown', e => {
        const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!passo) return;
        e.preventDefault();
        verNivel((nivel + passo + quotas.length) % quotas.length, true);
        botoes[nivel].focus();
    });
    artes.addEventListener('scroll', () => {
        if (!artes.clientWidth) return;
        if (!semMovimento.matches) inclinar();
        const x = artes.scrollLeft / artes.clientWidth, i = Math.round(x);
        if (alvo >= 0) { if (Math.abs(x - alvo) < .02) alvo = -1; return; }
        if (i !== nivel && quotas[i]) verNivel(i);
    }, { passive: true });
    ['pointerdown', 'wheel'].forEach(t => artes.addEventListener(t, () => { alvo = -1; }, { passive: true }));
    new ResizeObserver(() => { medirNivel(); artes.scrollTo({ left: nivel * artes.clientWidth, behavior: 'instant' }); }).observe(artes);
    document.fonts.ready.then(medirNivel);
    abas.hidden = quotas.length < 2;
    if (quotas.length) verNivel(0);

    /* no telemóvel os benefícios abrem ao toque. Se ninguém mexer, recolhem e passa o tipo de sócio seguinte */
    const telemovelEstreito = window.matchMedia('(max-width: 899.98px)');
    const abrirDireitos = (b, sim) => { b.setAttribute('aria-expanded', sim); b.nextElementSibling.classList.toggle('aberto', sim); };
    const recolher = () => infos.querySelectorAll('.ver-direitos[aria-expanded=true]').forEach(b => abrirDireitos(b, false));
    infos.addEventListener('click', e => {
        const b = e.target.closest('.ver-direitos');
        if (b) abrirDireitos(b, b.getAttribute('aria-expanded') !== 'true');
    });
    let ultimoGesto = Date.now(), niveisAVista = false;
    ['pointerdown', 'touchmove', 'wheel', 'keydown', 'scroll'].forEach(t => window.addEventListener(t, () => { ultimoGesto = Date.now(); }, { passive: true }));
    new IntersectionObserver(([e]) => { niveisAVista = e.isIntersecting; ultimoGesto = Date.now(); }, { threshold: .3 }).observe(artes);
    setInterval(() => {
        if (!telemovelEstreito.matches || !niveisAVista || quotas.length < 2 || semMovimento.matches || document.hidden || document.querySelector('dialog[open]')) return;
        const aberto = infos.querySelector('.ver-direitos[aria-expanded=true]');
        if (Date.now() - ultimoGesto < (aberto ? 10000 : 7000)) return;
        ultimoGesto = Date.now() + (aberto ? 450 : 0);
        recolher();
        setTimeout(() => verNivel((nivel + 1) % quotas.length, true), aberto ? 450 : 0);
    }, 500);

    const opcoesQuota = preco => quotas.map((q, i) => `
        <label class="opcao"><input type="radio" name="quota" value="${escapar(q.nome)}" ${i ? '' : 'required'} ${quotas.length > 1 ? '' : 'checked'}>
            <span><b>${escapar(q.nome)}</b><em>${euros(preco(q))}</em></span></label>`).join('');
    $id('ins-quotas').innerHTML = opcoesQuota(precoNovo);
    $id('quo-quotas').innerHTML = opcoesQuota(q => q.preco);
    $id('escolha-quota').hidden = quotas.length < 2;

    const formInscricao = $id('form-inscricao'), formQuota = $id('form-quota');
    const encher = (select, opcoes) => {
        select.innerHTML = '<option value="">Escolhe</option>' + opcoes.map(([v, t = v]) => `<option value="${escapar(v)}">${escapar(t)}</option>`).join('');
    };
    [['genero', 'generos'], ['civil', 'estados civis'], ['habilitacoes', 'habilitacoes']]
        .forEach(([campo, chave]) => encher(formInscricao.elements[campo], lista(conf[chave]).map(v => [v])));

    $id('lista-beneficios').innerHTML = linhas(dados.beneficios).filter(b => b.titulo).map(b => {
        const pontos = lista(b.texto);
        return `<article class="vantagem">
            ${b.imagem ? `<img src="${escapar(b.imagem)}" alt="">` : ''}
            <h3>${escapar(b.titulo)}</h3>
            ${pontos.length > 1 ? `<ul>${pontos.map(p => `<li>${escapar(p)}</li>`).join('')}</ul>` : `<p>${escapar(b.texto || '')}</p>`}
        </article>`;
    }).join('');

    /* ---------- rede de parceiros ---------- */

    const parceiros = linhas(dados.parceiros).filter(p => p.nome);
    $id('bloco-parceiros').hidden = !parceiros.length;
    // cada tipo de sócio tem a sua coluna na folha Parceiros. Igual para todos aparece uma vez; se não, diz-se a quem é
    const descontos = p => {
        const grupos = new Map();
        quotas.forEach(q => { const d = p[simples(q.nome)]; if (d) grupos.set(d, [...(grupos.get(d) || []), q.nome.replace(/^s[óo]cio\s+/i, '')]); });
        return [...grupos].map(([d, quem]) => `<p>${quem.length === quotas.length ? '' : `<strong>${escapar(quem.join(', ').replace(/, ([^,]*)$/, ' e $1'))}:</strong> `}${escapar(d)}</p>`).join('');
    };
    $id('lista-parceiros').innerHTML = parceiros.map(p => [p, descontos(p)]).filter(([, d]) => d).map(([p, d]) => `
        <article class="parceiro">
            <div class="parceiro-logo">${p.logotipo ? `<img src="${escapar(caminho('images/sponsors/scroll/', p.logotipo))}" alt="" loading="lazy">` : ''}</div>
            <h4>${escapar(p.nome)}</h4>
            ${d}
            ${simples(p.confirmado) === 'sim' ? '' : '<small>Exemplo, por confirmar</small>'}
        </article>`).join('');

    /* ---------- menu: o mesmo da loja e dos Seniores ---------- */

    const paineis = $id('paineis');
    const telas = [...paineis.children];
    const menu = $id('section-menu');
    const dropdown = menu.closest('.section-dropdown');
    const seta = dropdown.querySelector('.section-dropdown__toggle');
    const titulo = seta.closest('.title-with-bar') || dropdown;
    const opcoes = [...menu.querySelectorAll('a')];
    let atual = 0;

    // retângulo azul que desliza para baixo da opção escolhida (como nos Seniores)
    if (!menu.querySelector('.section-dropdown__barra')) {
        const barra = document.createElement('span');
        barra.className = 'section-dropdown__barra';
        barra.setAttribute('aria-hidden', 'true');
        menu.appendChild(barra);
    }
    opcoes.forEach(a => { a.dataset.texto = a.textContent; }); // reserva a largura do bold

    function medirMenu() {
        const escolhida = opcoes[atual];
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
        dropdown.style.setProperty('--linha-l', Math.min(inicio + ultima.offsetLeft + ultima.offsetWidth, dropdown.clientWidth) + 'px');
    }

    /* ---------- painéis: o antigo sai pela esquerda, o novo entra ---------- */

    const DURACAO = 350;
    const ENTRA_DE = 'esquerda'; // 'esquerda' ou 'direita'
    let animacao = null;

    // deixa visível só o painel atual e limpa qualquer animação a meio
    function arrumar() {
        if (animacao) { animacao.onfinish = null; animacao.cancel(); animacao = null; }
        paineis.classList.remove('a-deslizar');
        telas.forEach((t, n) => { t.hidden = n !== atual; });
    }
    function mover(tela, de, para, curva, fim) {
        animacao = tela.animate(
            [{ transform: `translateX(${de})` }, { transform: `translateX(${para})` }],
            { duration: DURACAO, easing: curva, fill: 'both' });
        animacao.onfinish = fim;
    }

    function escolher(i, animar, rolar) {
        const mudou = i !== atual;
        opcoes.forEach((a, n) => n === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
        dropdown.classList.toggle('no-plantel', i === 0);
        const velho = telas[atual], novo = telas[i];
        arrumar();
        atual = i;
        medirMenu();
        menu.scrollTo({ left: opcoes[i].offsetLeft - 40, behavior: animar ? 'smooth' : 'instant' });
        if (!mudou) return;

        // só rola quando o clique veio de fora do menu (botões do topo, "Pagar quota", etc.)
        const depois = () => {
            if (animar && rolar) $id('zona').scrollIntoView({ behavior: 'instant' });
        };
        if (!animar || semMovimento.matches || !novo.animate) { arrumar(); depois(); return; }

        paineis.classList.add('a-deslizar');
        mover(velho, '0', '-100vw', 'ease-in', () => {
            animacao.cancel();
            velho.hidden = true;
            novo.hidden = false;
            depois();
            mover(novo, ENTRA_DE === 'direita' ? '100vw' : '-100vw', '0', 'ease-out', arrumar);
        });
    }

    const indiceDe = hash => opcoes.findIndex(a => a.hash === hash);
    function irPara(hash, rolar) {
        const i = indiceDe(hash);
        if (i < 0) return;
        if (location.hash !== hash) history.pushState(null, '', hash);
        escolher(i, true, rolar);
    }

    /* ---------- abrir e fechar o menu (igual aos Seniores) ---------- */

    let pedido = 0, escolheu = false, temporizador = 0, alturaBase = 0;
    const ESPERA = 500; // ms até recolher, depois de o rato sair

    function esperarBarra() {
        if (!titulo.getAnimations) return Promise.resolve();
        return Promise.all(titulo.getAnimations({ subtree: true })
            .filter(an => an.transitionProperty === 'width')
            .map(an => an.finished.catch(() => { })));
    }
    function abrir() {
        const este = ++pedido;
        escolheu = false;
        alturaBase = Math.max(0, window.scrollY);
        seta.setAttribute('aria-expanded', 'true');
        dropdown.classList.add('barra-cheia');
        esperarBarra().then(() => {
            if (este !== pedido) return; // foi fechado entretanto
            medirMenu();
            menu.classList.add('aberto');
            dropdown.classList.add('menu-aberto');
            dropdown.classList.remove('barra-cheia');
            setTimeout(() => {
                if (este !== pedido) return;
                medirMenu();
                dropdown.classList.add('barra-no-menu');
            }, 380);
        });
    }
    function fechar() {
        pedido++;
        clearTimeout(temporizador);
        seta.setAttribute('aria-expanded', 'false');
        menu.classList.remove('aberto');
        dropdown.classList.remove('barra-cheia', 'menu-aberto', 'barra-no-menu');
    }

    seta.addEventListener('click', () => {
        if (seta.getAttribute('aria-expanded') !== 'true') abrir();
        else if (atual !== 0) opcoes[0].click(); // noutra opção, a seta volta ao primeiro painel
        else fechar();                           // já no primeiro, fecha
    });

    // rato fora do menu sem ter escolhido nada: recolhe
    dropdown.addEventListener('pointerleave', e => {
        if (e.pointerType !== 'mouse') return;
        clearTimeout(temporizador);
        temporizador = setTimeout(() => {
            if (!escolheu && seta.getAttribute('aria-expanded') === 'true') fechar();
        }, ESPERA);
    });
    dropdown.addEventListener('pointerenter', () => clearTimeout(temporizador));

    // no primeiro painel, ao descer a página o menu recolhe
    window.addEventListener('scroll', () => {
        const y = Math.max(0, window.scrollY);
        alturaBase = Math.min(alturaBase, y);
        if (atual === 0 && y - alturaBase > 30 && seta.getAttribute('aria-expanded') === 'true') fechar();
    }, { passive: true });

    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) fechar(); });

    // clicar numa opção do menu conta como "escolheu": o menu fica aberto nessa opção
    menu.addEventListener('click', () => { escolheu = true; });

    // menu, botões do topo e botões do cartão: todos os # desta página
    document.addEventListener('click', e => {
        const a = e.target.closest('a[href*="#"]'); // também os logótipos do rodapé
        // um # simples é sempre desta página, mesmo quando ela é mostrada dentro de outra
        if (!a || !(a.getAttribute('href')[0] === '#' || a.pathname === location.pathname) || e.ctrlKey || e.metaKey || e.shiftKey || indiceDe(a.hash) < 0) return;
        e.preventDefault();
        irPara(a.hash, !menu.contains(a));
        if (a.id === 'cartao-pagar') preencherQuota();
    });

    // rato sobre a ponta esquerda ou direita: o menu desliza sozinho para esse lado
    let velocidade = 0, posicao = 0, passo = 0;
    function deslizar() {
        const max = menu.scrollWidth - menu.clientWidth;
        posicao = Math.max(0, Math.min(max, posicao + velocidade));
        menu.scrollLeft = posicao;
        passo = velocidade && (velocidade < 0 ? posicao > 0 : posicao < max) ? requestAnimationFrame(deslizar) : 0;
    }
    const pararMenu = () => { velocidade = 0; cancelAnimationFrame(passo); passo = 0; };
    menu.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return;
        const r = menu.getBoundingClientRect(), zona = Math.min(90, r.width * .3);
        const esquerda = (r.left + zona - e.clientX) / zona, direita = (e.clientX - (r.right - zona)) / zona;
        velocidade = esquerda > 0 ? -(1 + esquerda * 5) : direita > 0 ? 1 + direita * 5 : 0;
        if (!velocidade) pararMenu();
        else if (!passo) { posicao = menu.scrollLeft; passo = requestAnimationFrame(deslizar); }
    });
    menu.addEventListener('pointerleave', pararMenu);
    menu.addEventListener('pointerdown', pararMenu);
    menu.addEventListener('scroll', () => menu.classList.toggle('deslizado', menu.scrollLeft > 2), { passive: true });
    window.addEventListener('resize', medirMenu);
    document.fonts.ready.then(medirMenu);

    /* ---------- fotografia: js/foto-socio.js ---------- */

    function ligarFoto(bloco, escolhida) {
        const usar = f => { bloco.querySelector('.produto-erro').textContent = ''; escolhida(f); };
        bloco.querySelector('[data-foto-tirar]').addEventListener('click', () => FotoSocio.tirar(usar));
        bloco.querySelector('[data-foto-escolher]').addEventListener('click', () => FotoSocio.escolher(usar));
    }

    /* ---------- pagamento: igual nos três formulários ---------- */

    const AVISO = conf['aviso pagamento'] || 'O pedido só fica completo depois de comprovado o recebimento do pagamento.';
    const metodos = [
        conf.iban && { nome: 'Transferência ou Multibanco', dados: [['IBAN', conf.iban, true]] },
        conf['mb way'] && { nome: 'MB WAY', dados: [['MB WAY', conf['mb way'], true]] }
    ].filter(Boolean);

    function novaReferencia(letra) {
        const d = new Date();
        const dois = n => String(n).padStart(2, '0');
        const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32: cada byte dá uma letra com igual probabilidade
        return letra + dois(d.getDate()) + dois(d.getMonth() + 1) + '-' + [...crypto.getRandomValues(new Uint8Array(6))].map(b => letras[b % 32]).join('');
    }

    // comFim: para as referências que dependem do que se preenche. Recebe o fim ao acaso, que não muda até ao envio
    function ligarPagamento(form, letra, total, comFim) {
        const bloco = form.querySelector('[data-pagamento]');
        let base = novaReferencia(letra);
        const p = { get referencia() { return comFim ? comFim(base.slice(-5)) : base; } };
        bloco.innerHTML = `
            <h4>Pagamento</h4>
            <p class="pagar-total"><span>Total</span><strong aria-live="polite"></strong></p>
            <div class="referencia">
                <span>Referência do pagamento</span>
                <strong aria-live="polite"></strong>
                <button type="button" aria-label="Copiar referência">Copiar</button>
                <p>Escreve-a no descritivo da transferência ou do MB WAY. É com ela que confirmamos o pagamento e te avisamos por email.</p>
            </div>
            <p class="loja-aviso">${escapar(AVISO)}</p>
            <div class="pagamento-opcoes" role="radiogroup" aria-label="Forma de pagamento">${metodos.map((m, i) => `
                <label><input type="radio" name="pagamento" value="${m.nome}" ${i ? '' : 'checked'}><span>${m.nome}</span></label>`).join('')}</div>
            <dl class="pagamento-dados" aria-live="polite"></dl>
            <label>Comprovativo (PDF ou imagem, até 9 MB)
                <input type="file" name="comprovativo" accept="application/pdf,image/jpeg,image/png"></label>
            <p class="nota" data-sem></p>
            <input type="text" name="armadilha" class="socios-honey" tabindex="-1" autocomplete="off" aria-hidden="true">`;
        const ficheiro = form.elements.comprovativo;

        p.atualizar = () => {
            const t = total();
            bloco.querySelector('.pagar-total strong').textContent = t ? euros(t) : '–';
            const metodo = metodos.find(m => m.nome === form.elements.pagamento.value) || metodos[0];
            bloco.querySelector('dl').innerHTML = [...(metodo ? metodo.dados : []),
            ...[['Titular', conf.titular], ['NIF', conf.nif]].filter(l => l[1]), ['Valor', t ? euros(t) : '–']]
                .map(([nome, valor, copiar]) => `<div><dt>${nome}</dt><dd><span>${escapar(valor)}</span>${copiar
                    ? `<button type="button" data-copiar="${escapar(valor)}" aria-label="Copiar ${nome}">Copiar</button>` : ''}</dd></div>`).join('');
            const copiar = bloco.querySelector('.referencia button');
            bloco.querySelector('.referencia strong').textContent = p.referencia || 'Escreve o número de atleta';
            bloco.querySelector('.referencia').classList.toggle('por-gerar', !p.referencia);
            copiar.hidden = !p.referencia;
            copiar.dataset.copiar = p.referencia;
            bloco.querySelector('[data-sem]').textContent = `Ainda não tens o comprovativo? Envia na mesma e manda-o depois para ${conf.email}, com a referência${p.referencia ? ' ' + p.referencia : ''}.`;
        };
        p.renovar = () => { base = novaReferencia(letra); p.atualizar(); };
        p.anexo = () => {
            const f = ficheiro.files[0];
            if (!f) return null;
            return new Promise((resolve, reject) => {
                const leitor = new FileReader();
                leitor.onload = () => resolve({
                    tipo: /\.pdf$/i.test(f.name) ? 'application/pdf' : /\.png$/i.test(f.name) ? 'image/png' : 'image/jpeg', dados: leitor.result.split(',')[1]
                });
                leitor.onerror = () => reject(leitor.error);
                leitor.readAsDataURL(f);
            });
        };
        ficheiro.addEventListener('change', () => {
            const f = ficheiro.files[0];
            ficheiro.setCustomValidity(f && !/\.(pdf|jpe?g|png)$/i.test(f.name) ? 'Escolhe um ficheiro PDF, JPG ou PNG.'
                : f && f.size > 9 * 1024 * 1024 ? 'O ficheiro tem mais de 9 MB. Escolhe um mais pequeno.' : '');
            if (!ficheiro.checkValidity()) ficheiro.reportValidity();
        });
        bloco.addEventListener('click', async e => {
            const b = e.target.closest('[data-copiar]');
            if (!b) return;
            try {
                await navigator.clipboard.writeText(b.dataset.copiar);
                b.textContent = 'Copiado';
                setTimeout(() => { b.textContent = 'Copiar'; }, 1800);
            } catch {
                getSelection().selectAllChildren(b.previousElementSibling);
            }
        });
        form.addEventListener('change', p.atualizar);
        p.atualizar();
        return p;
    }

    /* ---------- envio: igual em todos os formulários ---------- */

    document.querySelectorAll('[data-enviar]').forEach(b => {
        b.innerHTML = `<p class="produto-erro" role="alert"></p><button type="submit" class="loja-btn">${b.dataset.enviar}</button>`;
    });

    function ligarEnvio(form, montar, concluir) {
        const bloco = form.querySelector('[data-enviar]'), botao = bloco.querySelector('button'), erro = bloco.querySelector('p');
        form.addEventListener('submit', async e => {
            e.preventDefault();
            if (botao.disabled) return;
            erro.textContent = '';
            botao.disabled = true;
            botao.textContent = 'A enviar…';
            form.inert = true;
            try {
                const pedido = await montar();
                if (pedido) {
                    const r = await pedirSocios(pedido);
                    if (r.ok) await concluir(r, pedido);
                    else erro.textContent = r.erro;
                }
            } catch (err) {
                console.error('socios.js: envio falhou', err);
                // repetir é seguro: a mesma referência nunca é registada duas vezes
                erro.textContent = 'Não conseguimos confirmar o envio. Verifica a ligação à internet e carrega outra vez.';
            }
            form.inert = false;
            botao.disabled = false;
            botao.textContent = bloco.dataset.enviar;
            if (erro.textContent) erro.scrollIntoView({ block: 'center' });
        });
    }

    document.querySelectorAll('[data-telefone]').forEach(c => c.addEventListener('input', () => {
        const ok = /^\+?[\d\s().-]+$/.test(c.value) && c.value.replace(/\D/g, '').length >= 9;
        c.setCustomValidity(!c.value || ok ? '' : 'Escreve um número com pelo menos 9 algarismos.');
    }));

    const valor = (form, nome) => form.elements[nome].value.trim();
    const quotaEscolhida = form => quotas.find(q => q.nome === form.elements.quota.value);

    /* ---------- inscrição ---------- */

    const previa = CartaoSocio.rodar($id('previa-cartao'));
    const nascimento = formInscricao.elements.nascimento, nomeCartao = formInscricao.elements.cartao;
    let foto = '', nomeMexido = false;
    nascimento.max = new Date().toLocaleDateString('sv-SE'); // aaaa-mm-dd

    CartaoSocio.verso(previa.verso, { numero: 0, senha: '' }).catch(console.error);
    const desenharPrevia = () => CartaoSocio.frente(previa.frente, {
        cartao: nomeCartao.value || 'O teu nome', data: hoje, numero: 0, estado: 'PROVISÓRIO', foto, tema: temaDe(formInscricao.elements.quota.value), tipo: formInscricao.elements.quota.value
    }).catch(console.error);

    function idade(t) {
        const [a, m, d] = t.split('-').map(Number), h = new Date();
        return a ? h.getFullYear() - a - (h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < d) ? 1 : 0) : null;
    }

    function verIdade() {
        const anos = idade(nascimento.value), q = quotaEscolhida(formInscricao);
        const menor = anos !== null && anos < 18;
        $id('menores').hidden = !menor;
        ['encarregado', 'contactoEncarregado'].forEach(c => { formInscricao.elements[c].required = menor; if (!menor) formInscricao.elements[c].value = ''; });
        nascimento.setCustomValidity(anos !== null && q && (anos < q.min || anos > q.max) ? `A quota ${q.nome} é para: ${idades(q).toLowerCase()}. Escolhe outro tipo de sócio.` : '');
    }

    const pagInscricao = ligarPagamento(formInscricao, 'S', () => quotaEscolhida(formInscricao) && precoNovo(quotaEscolhida(formInscricao)));
    formInscricao.addEventListener('change', verIdade);
    $id('ins-quotas').addEventListener('change', desenharPrevia);
    formInscricao.elements.nome.addEventListener('input', e => {
        if (nomeMexido) return;
        const partes = e.target.value.trim().split(/\s+/); // no cartão: primeiro e último nome
        nomeCartao.value = (partes.length > 1 ? partes[0] + ' ' + partes.at(-1) : partes[0]).slice(0, 34);
        desenharPrevia();
    });
    nomeCartao.addEventListener('input', () => { nomeMexido = !!nomeCartao.value; desenharPrevia(); });
    formInscricao.elements.postal.addEventListener('input', e => {
        const n = e.target.value.replace(/\D/g, '').slice(0, 7);
        e.target.value = n.length > 4 ? n.slice(0, 4) + '-' + n.slice(4) : n;
    });
    const usarFoto = f => {
        $id('erro-foto').textContent = '';
        foto = f;
        formInscricao.querySelector('[data-foto-tirar]').textContent = 'Tirar outra';
        desenharPrevia();
    };
    ligarFoto(formInscricao.querySelector('[data-foto]'), usarFoto);

    infos.addEventListener('click', e => {
        const b = e.target.closest('[data-aderir]');
        if (b) aderir(Number(b.dataset.aderir));
        const o = e.target.closest('[data-oferecer]');
        if (o) abrirOferecer(quotas[o.dataset.oferecer]);
    });

    /* ---------- painel lateral por etapas, como o cesto da loja: aderir e oferecer ---------- */

    // emFalta(i): o que falta na etapa i além dos campos. Devolve [elemento, aviso] ou nada
    function criarPainel(painel, primeiraVolta, emFalta) {
        const form = painel.querySelector('form'), corpo = painel.querySelector('.carrinho-corpo');
        const etapas = [...painel.querySelectorAll('[data-etapa]')], passos = [...painel.querySelectorAll('[data-passos] button')];
        const continuar = painel.querySelector('[data-continuar]'), voltar = painel.querySelector('[data-voltar]');
        let etapa = 0, aPassar = false;

        function mostrar(i) {
            etapa = i;
            etapas.forEach((e, n) => { e.hidden = n !== i; });
            passos.forEach((b, n) => n === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
            const ultima = i === etapas.length - 1;
            continuar.hidden = ultima;
            form.querySelector('[data-enviar]').hidden = !ultima;
            voltar.textContent = i ? 'Voltar' : primeiraVolta;
            corpo.scrollTop = 0;
        }

        async function irPara(i) {
            if (aPassar || i === etapa) return;
            if (semMovimento.matches) return mostrar(i);
            aPassar = true;
            const lado = i > etapa ? 1 : -1;
            const mover = (de, para, tempo, curva) => corpo.animate([{ transform: `translateX(${de}%)` }, { transform: `translateX(${para}%)` }],
                { duration: tempo, easing: curva, fill: 'both' }).finished.catch(() => { });
            await mover(0, -100 * lado, 180, 'ease-in');
            mostrar(i);
            await mover(100 * lado, 0, 340, 'cubic-bezier(.16, 1, .3, 1)');
            corpo.getAnimations().forEach(a => a.cancel());
            aPassar = false;
        }

        const campoEmFalta = i => [...etapas[i].querySelectorAll('input, select')].find(c => !c.checkValidity());

        // só se avança com o que está para trás completo. Se faltar alguma coisa, vai lá
        async function avancarAte(destino) {
            for (let i = 0; i < destino; i++) {
                const campo = campoEmFalta(i), falta = !campo && emFalta(i);
                if (!campo && !falta) continue;
                await irPara(i);
                if (campo) return campo.reportValidity();
                falta[0].textContent = falta[1];
                return falta[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
            }
            if (destino < etapas.length) await irPara(destino);
        }

        // fechar não apaga o que se escreveu
        async function fechar() {
            if (!painel.open || form.inert || painel.classList.contains('a-fechar')) return;
            if (!semMovimento.matches) {
                painel.classList.add('a-fechar');
                await Promise.all(painel.getAnimations().map(a => a.finished)).catch(() => { });
                painel.classList.remove('a-fechar');
            }
            painel.close();
        }

        painel.querySelector('[data-fechar]').addEventListener('click', fechar);
        painel.addEventListener('click', e => { if (e.target === painel) fechar(); });
        painel.addEventListener('cancel', e => { if (e.target === painel) { e.preventDefault(); fechar(); } });
        continuar.addEventListener('click', () => avancarAte(etapa + 1));
        voltar.addEventListener('click', () => etapa ? irPara(etapa - 1) : fechar());
        passos.forEach((b, i) => b.addEventListener('click', () => i < etapa ? irPara(i) : avancarAte(i)));
        // antes do envio: a tecla Enter passa à etapa seguinte, e no fim confirma-se tudo outra vez
        form.addEventListener('submit', e => {
            if (etapa === etapas.length - 1 && etapas.every((_, i) => !campoEmFalta(i) && !emFalta(i))) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            avancarAte(etapa + 1);
        });

        return {
            abrir() {
                mostrar(0);
                if (!painel.open) painel.showModal();
                corpo.focus({ preventScroll: true });
            },
            fechar: () => painel.close()
        };
    }

    const painelAderir = criarPainel($id('aderir'), 'Escolher outro tipo de sócio', i => i === 0 && !foto ? [$id('erro-foto'), 'Falta a fotografia para o cartão.'] : null);
    let oferta = null; // cartão oferecido, aberto pela ligação #oferta=

    function aderir(i, comOferta = null) {
        oferta = comOferta;
        formInscricao.elements.quota.value = quotas[i].nome;
        $id('escolha-quota').hidden = !!oferta || quotas.length < 2;
        formInscricao.querySelector('[data-pagamento]').hidden = !!oferta;
        $id('oferta-faixa').hidden = !oferta;
        if (oferta) {
            $id('oferta-faixa').innerHTML = `<strong>${oferta.para ? escapar(oferta.para.split(/\s+/)[0]) + ', ' : ''}${escapar(oferta.de)} ofereceu-te este cartão.</strong>${oferta.mensagem ? `<span>“${escapar(oferta.mensagem)}”</span>` : ''}`;
        }
        $id('aderir').querySelector('[data-passos] li:last-child button').textContent = oferta ? '4. Enviar' : '4. Pagar';
        pagInscricao.atualizar();
        verTotal();
        verIdade();
        previa.virar(!!oferta); // um cartão oferecido aparece de costas e vira-se
        desenharPrevia();
        painelAderir.abrir();
        if (oferta) setTimeout(() => previa.virar(false), semMovimento.matches ? 0 : 1100);
        if (oferta) $id('aderir').querySelector('[data-voltar]').textContent = 'Agora não';
        // no telemóvel, o cartão começa pela selfie: pede logo a câmara
        if (!foto) setTimeout(() => { if ($id('aderir').open && !foto) FotoSocio.convidar(usarFoto); }, oferta ? 2400 : 900);
    }

    // o valor sobe ou desce até ao novo, em vez de saltar
    function contarAte(el, valorFinal) {
        const de = Number(el.dataset.valor) || 0, inicio = performance.now(), vez = (el.vez || 0) + 1;
        el.vez = vez;
        el.dataset.valor = valorFinal;
        if (!de || semMovimento.matches) { el.textContent = euros(valorFinal); return; }
        (function passo(agora) {
            if (el.vez !== vez) return;
            const t = Math.min(1, (agora - inicio) / 380);
            el.textContent = t < 1 ? euros(Math.round(de + (valorFinal - de) * (1 - (1 - t) ** 3))) : euros(valorFinal);
            if (t < 1) requestAnimationFrame(passo);
        })(inicio);
    }

    function verTotal() {
        const q = quotaEscolhida(formInscricao);
        $id('aderir-tipo').textContent = q ? q.nome : '';
        $id('aderir-contas').innerHTML = q && !oferta ? contas(q, false) : '';
        if (oferta || !q) $id('aderir-total').textContent = oferta ? 'Oferta' : '';
        else contarAte($id('aderir-total'), precoNovo(q));
    }
    $id('ins-quotas').addEventListener('change', verTotal);

    async function abrirOferta(vale) {
        avisarTopo('A abrir a tua oferta…');
        try {
            const r = await pedirSocios({ acao: 'oferta', vale });
            const i = r.ok ? quotas.findIndex(q => simples(q.nome) === simples(r.quota)) : -1;
            if (!r.ok || i < 0) return avisarTopo(r.erro || 'Não conseguimos abrir a oferta. Fala com o clube.');
            avisarTopo('');
            aderir(i, { ...r, vale });
        } catch {
            avisarTopo('Não conseguimos abrir a oferta. Verifica a internet e abre outra vez a ligação.');
        }
    }
    function avisarTopo(t) {
        $id('estado').hidden = !t;
        $id('estado').textContent = t;
    }

    ligarEnvio(formInscricao, async () => {
        const campos = {};
        ['nome', 'cartao', 'nascimento', 'genero', 'civil', 'nacionalidade', 'profissao', 'habilitacoes', 'morada', 'postal', 'freguesia', 'email', 'contacto',
            'encarregado', 'contactoEncarregado', 'quota', 'pagamento', 'armadilha'].forEach(c => { campos[c] = valor(formInscricao, c); });
        return {
            acao: 'inscricao', ...campos, referencia: pagInscricao.referencia, total: oferta ? 0 : precoNovo(quotaEscolhida(formInscricao)), oferta: oferta ? oferta.vale : '',
            consentimento: formInscricao.elements.consentimento.checked, foto: foto.split(',')[1], comprovativo: await pagInscricao.anexo()
        };
    }, (r, pedido) => {
        guardarCartao({ ...r, foto });
        avisar('');
        mostrarEnviado(r, pedido, foto);
        formInscricao.reset();
        painelAderir.fechar();
        oferta = null;
        foto = '';
        formInscricao.querySelector('[data-foto-tirar]').textContent = 'Tirar fotografia';
        nomeMexido = false;
        pagInscricao.renovar();
        verIdade();
        irPara('#o-meu-cartao', false);
    });

    /* ---------- janela "Enviado", igual à da loja e à dos contactos ---------- */

    const enviado = $id('enviado');
    const sair = () => { location.href = 'index.html'; };
    $id('enviado-x').addEventListener('click', sair);
    $id('enviado-fechar').addEventListener('click', sair);
    enviado.addEventListener('cancel', e => { e.preventDefault(); sair(); }); // tecla Esc

    function mostrarEnviado(r, pedido, fotografia) {
        // o cartão instala-se a partir da página dele, que já sabe de quem é
        const q = quotas.find(x => x.nome === r.quota) || {}, telemovel = window.matchMedia('(pointer: coarse)').matches;
        $id('enviado-texto').innerHTML = `
            <p>Bem-vindo, ${escapar(pedido.nome.split(/\s+/)[0])}! O teu cartão provisório está pronto. Aguarda a confirmação do clube.</p>
            <canvas width="1340" height="868" role="img" aria-label="O teu cartão provisório"></canvas>
            ${telemovel ? `<div class="enviado-botoes"><a class="destaque" href="cartao.html#cartao=${r.codigo}">Instalar o cartão</a></div>`
                : '<p>Para instalares o cartão, abre no telemóvel a ligação que enviámos por e-mail.</p>'}
            <p>N.º provisório: <strong>${CartaoSocio.seisDigitos(r.numero)}</strong><br>Referência: <strong>${escapar(pedido.referencia)}</strong></p>
            ${pedido.oferta ? '<p class="loja-estado-pagamento verde"><strong>Cartão oferecido</strong>Já está pago.</p>'
                : pedido.comprovativo ? '<p class="loja-estado-pagamento verde"><strong>Comprovativo enviado</strong>Vamos confirmar o pagamento.</p>'
                    : `<p class="loja-estado-pagamento vermelho"><strong>Falta o comprovativo</strong>Envia-o para ${escapar(conf.email)} com a referência ${escapar(pedido.referencia)}.</p>`}
            <p>${r.emails ? `Enviámos o acesso ao cartão para ${escapar(pedido.email)}. Vê também no spam.` : 'Não conseguimos enviar o e-mail. Instala já o cartão ou guarda a referência.'}</p>`;
        CartaoSocio.frente($id('enviado-texto').querySelector('canvas'), { ...r, tema: q.tema || 'classico', tipo: r.quota, foto: fotografia }).catch(console.error);
        enviado.showModal();
        enviado.scrollTop = 0;
    }

    /* ---------- pagamentos ---------- */

    // no lugar do formulário fica a confirmação, até se querer fazer outro pagamento
    function confirmarPagamento(form, pag, titulo, detalhe, outro = 'Fazer outro pagamento') {
        return (r, pedido) => {
            const caixa = document.createElement('div');
            caixa.className = 'pagamento-feito';
            caixa.tabIndex = -1;
            caixa.innerHTML = `<h3>${titulo}</h3><p class="feito-referencia">Referência <strong>${pedido.referencia}</strong></p><p>${detalhe(pedido)}</p>
                <p>${pedido.comprovativo ? 'Recebemos o comprovativo. Quando o clube confirmar o pagamento, recebes um email com esta referência.'
                    : `Falta o comprovativo: envia-o para ${escapar(conf.email)} com a referência ${pedido.referencia}.`}</p>
                ${r.emails ? `<p>Enviámos o resumo para <strong>${escapar(pedido.email)}</strong>.</p>` : '<p>O pedido ficou registado, mas o email não seguiu. Guarda a referência.</p>'}
                <button type="button" class="loja-btn loja-btn-claro">${outro}</button>`;
            form.hidden = true;
            form.after(caixa);
            caixa.querySelector('button').addEventListener('click', () => { caixa.remove(); form.hidden = false; });
            form.reset();
            pag.renovar();
            if (!form.closest('dialog')) $id('zona').scrollIntoView({ behavior: 'instant' });
            caixa.focus({ preventScroll: true });
        };
    }

    /* ---------- oferecer um cartão ---------- */

    const formOferecer = $id('form-oferecer'), previaOferta = CartaoSocio.rodar($id('previa-oferta'));
    let quotaOferta = quotas.find(q => q.oferecer);
    const pagOferta = ligarPagamento(formOferecer, 'O', () => quotaOferta && precoNovo(quotaOferta));
    const painelOferecer = criarPainel($id('oferecer'), 'Agora não', () => null);
    CartaoSocio.verso(previaOferta.verso, { numero: 0, senha: conf.epoca }).catch(console.error);
    const desenharOferta = () => {
        const nomes = valor(formOferecer, 'para').split(/\s+/);
        CartaoSocio.frente(previaOferta.frente, {
            cartao: (nomes.length > 1 ? nomes[0] + ' ' + nomes.at(-1) : nomes[0]).slice(0, 34) || 'Para ti', data: hoje, numero: 0, estado: 'OFERTA', tema: quotaOferta.tema, tipo: quotaOferta.nome
        }).catch(console.error);
    };
    formOferecer.elements.para.addEventListener('input', desenharOferta);

    const tiposOferta = $id('oferta-tipos'), ofereciveis = quotas.filter(q => q.oferecer);
    tiposOferta.innerHTML = ofereciveis.map((q, i) => `<label class="tema-${q.tema}"><input type="radio" name="cartaoOferta" value="${i}"><span>${escapar(q.nome.replace(/^s[óo]cio\s+/i, ''))}</span></label>`).join('');
    tiposOferta.hidden = ofereciveis.length < 2;

    function escolherOferta(q) {
        quotaOferta = q;
        $id('oferecer-tipo').textContent = q.nome;
        $id('oferta-contas').innerHTML = contas(q, false); // a soma está no rodapé do painel
        $id('oferta-idade').textContent = `Idade de quem recebe: ${idades(q).toLowerCase()}.`;
        contarAte($id('oferecer-total'), precoNovo(q));
        pagOferta.atualizar();
    }
    // o cartão roda de lado e volta com o desenho do tipo escolhido
    tiposOferta.addEventListener('change', async e => {
        const q = ofereciveis[e.target.value], toque = $id('previa-oferta').querySelector('.cartao-toque');
        escolherOferta(q);
        previaOferta.virar(false);
        if (semMovimento.matches) return desenharOferta();
        toque.getAnimations().forEach(a => a.cancel());
        await toque.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(90deg)' }], { duration: 190, easing: 'ease-in' }).finished.catch(() => { });
        if (q !== quotaOferta) return;
        desenharOferta();
        toque.animate([{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0)' }], { duration: 420, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    });

    function abrirOferecer(q) {
        tiposOferta.querySelectorAll('input')[ofereciveis.indexOf(q)].checked = true;
        escolherOferta(q);
        previaOferta.virar(false);
        desenharOferta();
        painelOferecer.abrir();
    }

    ligarEnvio(formOferecer, async () => ({
        acao: 'oferecer', referencia: pagOferta.referencia, quota: quotaOferta.nome, total: precoNovo(quotaOferta), pagamento: formOferecer.elements.pagamento.value,
        ...Object.fromEntries(['para', 'de', 'mensagem', 'email', 'contacto', 'armadilha'].map(c => [c, valor(formOferecer, c)])), comprovativo: await pagOferta.anexo()
    }), confirmarPagamento(formOferecer, pagOferta, 'Oferta registada',
        p => `${escapar(p.quota)} para ${escapar(p.para)}: <strong>${euros(p.total)}</strong>. Com o pagamento confirmado, recebes por email a ligação para entregares.`, 'Oferecer outro cartão'));

    const pagQuota = ligarPagamento(formQuota, 'Q', () => quotaEscolhida(formQuota)?.preco);
    ligarEnvio(formQuota, async () => ({
        acao: 'quota', referencia: pagQuota.referencia, numero: valor(formQuota, 'numero'), nome: valor(formQuota, 'nome'), email: valor(formQuota, 'email'),
        contacto: valor(formQuota, 'contacto'), quota: formQuota.elements.quota.value, pagamento: formQuota.elements.pagamento.value,
        armadilha: valor(formQuota, 'armadilha'), total: quotaEscolhida(formQuota).preco, comprovativo: await pagQuota.anexo()
    }), confirmarPagamento(formQuota, pagQuota, 'Pagamento enviado', p => `${escapar(p.quota)}, época ${escapar(conf.epoca)}: <strong>${euros(p.total)}</strong>. Com o pagamento confirmado, a senha aparece no teu cartão digital.`));

    /* ---------- o meu cartão ---------- */

    const GAVETA = 'grcc-cartao-socio'; // a mesma de js/cartao-app.js
    const cartaoMeu = CartaoSocio.rodar($id('cartao-roda'));
    let cartao = null;
    try { cartao = JSON.parse(localStorage.getItem(GAVETA)); if (cartao?.demo) cartao = null; } catch { /* sem memória: pede-se outra vez */ }

    function guardarCartao(c) {
        cartao = {
            codigo: c.codigo, numero: c.numero, estado: c.estado, cartao: c.cartao, quota: c.quota, data: c.data, quotaPaga: c.quotaPaga, foto: c.foto || '', wallet: c.wallet || '',
            tema: temaDe(c.quota), epoca: conf.epoca, prefixo: conf['prefixo codigo de barras'] || '', valido: !!c.valido, visto: c.visto || 0
        };
        try { localStorage.setItem(GAVETA, JSON.stringify(cartao)); } catch { /* navegação privada: vale só para esta visita */ }
        mostrarCartao();
    }

    function esquecerCartao() {
        cartao = null;
        try { localStorage.removeItem(GAVETA); } catch { /* nada a fazer */ }
        mostrarCartao();
    }

    function avisar(html, mau) {
        const a = $id('cartao-aviso');
        a.hidden = !html;
        a.classList.toggle('mau', !!mau);
        a.innerHTML = html || '';
    }

    const senhaDe = c => c.quotaPaga && c.quotaPaga === conf.epoca ? c.quotaPaga : '';

    function mostrarCartao() {
        $id('cartao-meu').hidden = !cartao;
        $id('cartao-pedir').hidden = !!cartao;
        if (!cartao) return;
        const efetivo = cartao.estado === 'EFETIVO', senha = senhaDe(cartao), numero = CartaoSocio.seisDigitos(cartao.numero);
        $id('cartao-titulo').textContent = cartao.cartao;
        $id('cartao-estado').innerHTML = `Sócio n.º <strong>${numero}</strong><br>${efetivo ? 'Sócio efetivo'
            : cartao.estado === 'PROVISÓRIO' ? 'Provisório, à espera da confirmação da direção' : escapar(cartao.estado)}<br>${senha ? `Quota ${escapar(senha)} confirmada`
                : `Quota ${escapar(conf.epoca)} por confirmar`}`;
        $id('cartao-instalar').href = 'cartao.html#cartao=' + cartao.codigo;
        $id('cartao-pagar').hidden = !!senha || cartao.estado === 'PROVISÓRIO'; // a inscrição já inclui a primeira quota
        $id('cartao-sem-foto').hidden = !!cartao.foto;
        $id('cartao-wallet').hidden = !/^https:\/\/pay\.google\.com\//.test(cartao.wallet);
        if (cartao.wallet) $id('cartao-wallet').href = cartao.wallet;
        cartaoMeu.frente.setAttribute('aria-label', `Cartão de sócio de ${cartao.cartao}, número ${numero}, ${cartao.estado}`);
        cartaoMeu.verso.setAttribute('aria-label', `Verso do cartão, ${senha ? 'com a senha da época ' + senha : 'sem a senha desta época'}`);
        return Promise.all([
            CartaoSocio.frente(cartaoMeu.frente, { ...cartao, tema: temaDe(cartao.quota), tipo: cartao.quota }),
            CartaoSocio.verso(cartaoMeu.verso, { numero: cartao.numero, prefixo: conf['prefixo codigo de barras'], senha })
        ]).catch(err => console.error('socios.js: cartão', err));
    }

    // vai buscar o cartão ao clube. false = o código não serve; uma falha passageira dá erro e fica o guardado
    async function atualizarCartao(codigo) {
        const r = await pedirSocios({ acao: 'cartao', codigo });
        if (r.anulado) return false;
        if (!r.ok) throw new Error(r.erro);
        guardarCartao({ ...r, codigo, visto: Date.now(), foto: r.foto ? 'data:image/jpeg;base64,' + r.foto : '' });
        return true;
    }

    function preencherQuota() {
        if (!cartao) return;
        if (quotas.some(q => q.nome === cartao.quota)) formQuota.elements.quota.value = cartao.quota;
        pagQuota.atualizar();
    }

    $id('cartao-sair').addEventListener('click', () => {
        if (confirm('Retirar o cartão deste aparelho? Podes voltar a pedi-lo por email.')) { avisar(''); esquecerCartao(); }
    });

    ligarFoto($id('cartao-sem-foto'), async f => {
        try {
            const r = await pedirSocios({ acao: 'foto', codigo: cartao.codigo, foto: f.split(',')[1] });
            if (r.ok) guardarCartao({ ...cartao, foto: f });
            else $id('erro-foto-cartao').textContent = r.erro;
        } catch {
            $id('erro-foto-cartao').textContent = 'Não conseguimos enviar a fotografia. Experimenta outra vez.';
        }
    });

    const formRecuperar = $id('form-recuperar'), formColar = $id('form-colar');
    ligarEnvio(formRecuperar, () => ({ acao: 'recuperar', numero: valor(formRecuperar, 'numero'), email: valor(formRecuperar, 'email') }), (r, p) => {
        avisar(`Se o número e o email estiverem certos, recebes a ligação em <strong>${escapar(p.email)}</strong> dentro de minutos. Vê também no spam. Se não chegar, liga para o ${escapar(conf.telefone || '291 934 017')}.`);
        formRecuperar.reset();
        $id('cartao-aviso').focus();
    });
    const codigoEm = t => (/(?:cartao=|^)([a-f0-9]{32})\b/.exec(t) || [])[1];
    ligarEnvio(formColar, () => {
        const codigo = codigoEm(valor(formColar, 'ligacao'));
        return codigo ? { acao: 'cartao', codigo } : { acao: 'cartao', codigo: '' };
    }, (r, p) => {
        avisar('');
        guardarCartao({ ...r, codigo: p.codigo, visto: Date.now(), foto: r.foto ? 'data:image/jpeg;base64,' + r.foto : '' });
        formColar.reset();
    });

    /* ---------- arranque ---------- */

    // topo: passam as frentes de todos os tipos de sócio, o verso fica
    const palco = $id('hero-cartoes'), tipos = $id('hero-tipos');
    const frentes = quotas.map(q => {
        const c = document.createElement('canvas');
        c.width = 1340;
        c.height = 868;
        c.className = 'hero-frente';
        palco.append(c);
        CartaoSocio.frente(c, { cartao: 'O teu nome', data: hoje, numero: 1938, estado: 'EFETIVO', tema: q.tema, tipo: q.nome, foto: q.exemplo }).catch(console.error);
        return c;
    });
    tipos.innerHTML = quotas.map((q, i) => `<button type="button" data-tipo="${i}">${escapar(q.nome.replace(/^s[óo]cio\s+/i, ''))}</button>`).join('');
    /* a seguir aos cartões passa a rede de parceiros, com os logótipos em fitas por todo o topo */
    const [fraseRede, ...restoRede] = lista(conf['texto rede']), conta = $id('hero-conta'), fitas = $id('hero-fitas');
    const comLogo = parceiros.filter(p => p.logotipo).map(p => caminho('images/sponsors/scroll/', p.logotipo));
    const temRede = !!(fraseRede && comLogo.length && quotas.length);
    const exemplo = (tela, q) => CartaoSocio.frente(tela, { cartao: 'O teu nome', data: hoje, numero: 1938, estado: 'EFETIVO', tema: q.tema, tipo: q.nome, foto: q.exemplo }).catch(console.error);
    if (temRede) {
        $id('rede-frase').textContent = fraseRede;
        $id('rede-resto').textContent = restoRede.join(' ');
        const n = [...fitas.children].length, logo = f => `<span><img src="${escapar(f)}" alt="" draggable="false"></span>`;
        [...fitas.children].forEach((f, i) => {
            // cada fita começa num parceiro diferente e vai duas vezes, para a volta não se notar
            const de = Math.round(i * comLogo.length / n), l = [...comLogo.slice(de), ...comLogo.slice(0, de)];
            while (l.length < 14) l.push(...comLogo);
            f.innerHTML = `<div>${[...l, ...l].map(logo).join('')}</div>`;
        });
        tipos.insertAdjacentHTML('beforeend', `<button type="button" data-tipo="${frentes.length}" aria-label="Rede de parceiros">Rede</button>`);
        frentes.push(conta);
        conta.addEventListener('click', () => { if (!arrastou) irPara('#beneficios', true); });
    } else { conta.remove(); fitas.remove(); }
    // um cartão, tantos parceiros: o número conta até ao total da folha, e o cartão muda de tipo de cada vez
    let contagem = 0, voltasRede = quotas.length - 1;
    function verRede(sim) {
        cancelAnimationFrame(contagem);
        palco.classList.toggle('com-rede', sim);
        fitas.classList.toggle('ativo', sim);
        if (!sim) return;
        exemplo(conta.querySelector('canvas'), quotas[voltasRede++ % quotas.length]);
        const n = conta.querySelector('strong'), total = parceiros.length;
        if (semMovimento.matches) { n.textContent = total; return; }
        const inicio = performance.now() + 500;
        (function passo(agora) {
            const t = Math.max(0, Math.min(1, (agora - inicio) / 1500));
            n.textContent = Math.round(total * (1 - (1 - t) ** 3));
            if (t < 1) contagem = requestAnimationFrame(passo);
        })(performance.now());
    }
    const verTexto = n => [...textos.children].forEach((t, i) => t.classList.toggle('ativo', i === n));
    tipos.insertAdjacentHTML('beforeend', `<button type="button" data-tipo="${frentes.length}" aria-label="Ver o cartão no telemóvel">App</button>`);
    const comRato = window.matchMedia('(hover: hover)');
    let naFrente = -1, relogio = 0, voltaVerso = 0;

    // depois dos cartões passa o telemóvel: toca na aplicação, ela abre, o clube confirma e o cartão vira
    const telemovel = $id('hero-telemovel'), textos = $id('hero-textos');
    const FASES = [['toca', 1400], ['abre', 1620], ['valido', 2350], ['vira', 4600]], DURACAO_TELEMOVEL = 7800;
    let horas = [], vezes = 0;
    CartaoSocio.verso($id('tlm-verso'), { senha: conf.epoca, numero: 1938, prefixo: conf['prefixo codigo de barras'] }).catch(console.error);
    function verTelemovel(sim) {
        horas.forEach(clearTimeout);
        horas = [];
        telemovel.classList.remove(...FASES.map(f => f[0]));
        $id('tlm-cartao').classList.remove('virado');
        telemovel.classList.toggle('ativo', sim);
        palco.classList.toggle('com-telemovel', sim);
        if (!sim || !quotas.length) return;
        const q = quotas[vezes++ % quotas.length]; // de cada vez mostra um tipo de sócio diferente, com o seu ícone
        $id('tlm-icone').src = CartaoSocio.icone(q.tema);
        $id('tlm-hora').textContent = new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
        CartaoSocio.frente($id('tlm-frente'), { cartao: 'O teu nome', data: hoje, numero: 1938, estado: 'EFETIVO', tema: q.tema, tipo: q.nome, foto: q.exemplo }).catch(console.error);
        if (semMovimento.matches) telemovel.classList.add('abre', 'valido');
        else horas = FASES.map(([fase, t]) => setTimeout(() => {
            telemovel.classList.add(fase);
            if (fase === 'vira') $id('tlm-cartao').classList.add('virado');
        }, t));
    }
    function mostrarFrente(i) {
        const antes = naFrente;
        const total = frentes.length + 1; // o último é o telemóvel
        naFrente = (i + total) % total;
        if (antes === naFrente) return;
        const naRede = frentes[naFrente] === conta, eraRede = frentes[antes] === conta;
        if (naRede || eraRede) verRede(naRede);
        verTexto(naRede ? 1 : naFrente === frentes.length ? 2 : 0);
        if (naFrente === frentes.length || antes === frentes.length) verTelemovel(naFrente === frentes.length);
        // o verso recolhe para trás do cartão que sai e volta a aparecer com o que entra
        const verso = $id('hero-verso');
        verso.classList.add('guardado');
        clearTimeout(voltaVerso);
        voltaVerso = setTimeout(() => verso.classList.remove('guardado'), antes < 0 ? 50 : 620);
        frentes.forEach((c, n) => {
            c.classList.toggle('ativo', n === naFrente);
            c.classList.toggle('sai', n === antes);
        });
        [...tipos.children].forEach((b, n) => b.setAttribute('aria-pressed', n === naFrente));
    }
    function passarFrentes() {
        clearTimeout(relogio);
        if (semMovimento.matches) return;
        relogio = setTimeout(() => {
            if (!document.hidden && !document.querySelector('dialog[open]') && !(comRato.matches && palco.matches(':hover'))) mostrarFrente(naFrente + 1);
            passarFrentes();
        }, naFrente === frentes.length ? DURACAO_TELEMOVEL : frentes[naFrente] === conta ? 8000 : 3800);
    }
    if (frentes.length) mostrarFrente(0);
    passarFrentes();
    tipos.addEventListener('click', e => { const b = e.target.closest('[data-tipo]'); if (b) { mostrarFrente(Number(b.dataset.tipo)); passarFrentes(); } });
    let toque = null, arrastou = false; // dedo ou rato: arrastar para o lado muda de cartão
    palco.addEventListener('pointerdown', e => { toque = e.clientX; arrastou = false; });
    window.addEventListener('pointerup', e => {
        if (toque !== null && Math.abs(e.clientX - toque) > 40) { arrastou = true; mostrarFrente(naFrente + (e.clientX < toque ? 1 : -1)); passarFrentes(); }
        toque = null;
    });
    CartaoSocio.verso($id('hero-verso'), { senha: conf.epoca }).catch(console.error);

    document.querySelectorAll('.socios form').forEach(f => {
        f.setAttribute('autocomplete', 'off');
        f.querySelectorAll('input:not([type=radio], [type=checkbox], [type=file])').forEach(c => c.setAttribute('autocomplete', 'grcc-' + (c.name || c.id)));
    });
    window.addEventListener('pageshow', e => { if (e.persisted) document.querySelectorAll('.socios form').forEach(f => f.reset()); });

    $id('estado').hidden = true;
    paineis.hidden = false;
    Promise.race([document.fonts.ready, new Promise(ok => setTimeout(ok, 3000))]).then(() => {
        tirarEntrada();
        abrir();           // menu aberto por defeito
        escolheu = true;   // o rato a sair do menu já não o recolhe
    });

    // ligação do email: #cartao=código. O código sai logo do endereço, para não ficar à vista nem no histórico
    const recebido = codigoEm(location.hash);
    if (recebido) history.replaceState(null, '', '#o-meu-cartao');
    const vale = (/#oferta=([A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4})$/.exec(location.hash) || [])[1];
    if (vale) history.replaceState(null, '', '#torna-te-socio');
    escolher(Math.max(0, indiceDe(location.hash)), false);
    window.addEventListener('popstate', () => escolher(Math.max(0, indiceDe(location.hash)), true));
    window.addEventListener('hashchange', () => { if (codigoEm(location.hash) || /^#oferta=/.test(location.hash)) location.reload(); });
    if (vale) abrirOferta(vale);

    mostrarCartao();
    const codigo = recebido || cartao?.codigo;
    if (recebido) $id('zona').scrollIntoView({ behavior: 'instant' });
    if (codigo && URL_SOCIOS) {
        try {
            if (recebido) avisar('A abrir o teu cartão…');
            const ok = await atualizarCartao(codigo);
            avisar(ok ? '' : 'Este cartão já não está disponível. Pede um novo acesso ou fala com o clube.', true);
            if (!ok && (!recebido || cartao?.codigo === recebido)) esquecerCartao();
        } catch { // sem rede: continua a valer o que ficou guardado
            avisar(recebido && !cartao ? 'Não conseguimos abrir o cartão. Verifica a ligação à internet e abre outra vez a ligação do email.'
                : 'Sem ligação ao clube. Este é o cartão guardado na última visita.', true);
        }
    }
    // com a página aberta, acompanha o que o clube confirmar na folha
    let ultimaVez = Date.now();
    const acompanhar = () => {
        if (!URL_SOCIOS || !cartao?.codigo || document.hidden || $id('o-meu-cartao').hidden) return;
        ultimaVez = Date.now();
        atualizarCartao(cartao.codigo).catch(err => console.error('socios.js:', err));
    };
    document.addEventListener('visibilitychange', () => { if (Date.now() - ultimaVez > 5000) acompanhar(); });
    setInterval(() => { if (Date.now() - ultimaVez > (cartao?.valido ? 120000 : 20000)) acompanhar(); }, 5000);
}

carregarSocios().catch(err => {
    tirarEntrada();
    console.error('socios.js:', err);
    document.getElementById('estado').textContent = 'Não foi possível carregar a zona de sócio. Atualiza a página ou liga para o 291 934 017.';
});