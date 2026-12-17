/* =========================================================
   PRESIDENTE: mensagem, percurso, vídeo e linha do tempo dos presidentes
   ---------------------------------------------------------
   Edita-se numa folha Google com dois separadores (passo a passo no LEIA-ME).
   Requer o PapaParse carregado ANTES deste ficheiro.
   ========================================================= */

// Endereços CSV da folha (Ficheiro > Partilhar > Publicar na Web > escolher o separador > CSV).
// Enquanto estiverem vazios, usa os textos que estão aqui em baixo.
const LINK_PRESIDENTE = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRB_4IWQ-hd2jzCGVt0nv9gty_un4ua88Mtl85uDdmdcVTG57nGmvZnzccKNg4nYw7RbosW6iI8b9Pl/pub?gid=1178925696&single=true&output=csv';   // separador "Presidente"
const LINK_LINHA = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRB_4IWQ-hd2jzCGVt0nv9gty_un4ua88Mtl85uDdmdcVTG57nGmvZnzccKNg4nYw7RbosW6iI8b9Pl/pub?gid=1068656830&single=true&output=csv';        // separador "Linha do tempo"

(() => {
    // Campo, valor, texto
    const PRESIDENTE = [
        ["Cargo", "Presidente em exercício", ""],
        ["Nome", "Alexio Silva", ""],
        ["Título da mensagem", "Mensagem do presidente", ""],
        ["Título do percurso", "De jogador a presidente", ""],
        ["Título dos números", "Enquanto jogador sénior", ""],
        ["Título dos presidentes", "Presidentes do clube", ""],
        ["Assina como", "Presidente do GRC Canicense", ""],
        ["Fotografia", "images/presidente/alexio-silva.jpg", ""],
        ["Assinatura", "images/presidente/assinatura.png", ""],
        ["Facto", "Nome completo", "Jorge Alexio Baptista Silva"],
        ["Facto", "Data de nascimento", ""],
        ["Facto", "Presidente desde", "24 de maio de 2024"],
        ["Facto", "Profissão", "Engenheiro civil"],
        ["Facto", "Família", "Casado, um filho"],
        ["Mensagem", "", "Cruzados,"],
        ["Mensagem", "", "Cheguei ao Canicense em criança, na época de 1999/2000. Cresci com esta camisola, da formação aos seniores, fui capitão nos diversos escalões do clube e foi aqui que aprendi a usar a braçadeira e, antes de tudo, a cuidar da equipa. Tornei-me homem."],
        ["Mensagem", "", "A 7 de maio de 2023 despedi-me dos relvados, com a braçadeira no braço. Enquanto jogador e capitão, o meu dever estava cumprido. No entanto, ainda dentro de campo, já sentia que o clube precisava de mim noutras funções. Começou assim uma nova etapa, como dirigente do Canicense."],
        ["Mensagem", "", "Quis aprender como se gere um clube por dentro: as contas, as instalações e o trabalho de quem dá o seu tempo sem pedir nada em troca. A 24 de maio de 2024, assumi a presidência."],
        ["Mensagem", "", "Maurílio Caires dedicou 25 anos a esta casa e merece o nosso reconhecimento. Agora cabe-nos a nós reerguer o Canicense: recuperar o campo e as instalações, dar melhores condições a quem treina e joga, e aproximar o clube dos sócios e do Caniço."],
        ["Mensagem", "", "Sendo homem de família, sei o que os pais nos confiam quando deixam um filho no treino. Por isso, a formação merece uma atenção especial."],
        ["Mensagem", "", "Os valores por que me guio foram adquiridos no Canicense, com o 16 nas costas. São esses valores que quero passar a quem hoje veste esta camisola."],
        ["Mensagem", "", "Recuperar um clube não é obra de uma pessoa. É de atletas, treinadores, dirigentes, famílias, sócios e parceiros. Conto contigo."],
        ["Mensagem", "", "Alma de Cruzado na conquista da vitória."],
        ["Percurso", "1999/00", "Chega ao Canicense, ainda em criança."],
        ["Percurso", "Da formação aos seniores", "Usa a braçadeira de capitão nos diversos escalões do clube."],
        ["Percurso", "2011/12", "Passa pelo CF Andorinha e volta ao Canicense na mesma época."],
        ["Percurso", "7 de maio de 2023", "Despede-se dos relvados em casa, frente ao Portosantense. Sai com a braçadeira de capitão no braço."],
        ["Percurso", "Depois de jogar", "Passa a dirigente para aprender a gestão do clube."],
        ["Percurso", "24 de maio de 2024", "Assume a presidência do GRC Canicense."],
        ["Testemunho", "Roberto Santos, árbitro do jogo de despedida", "Foste um Senhor em todos os jogos que tive o privilégio de arbitrar."],
        ["Foto de jogador", "", ""],
        ["Número", "16", "Foi com o 16 nas costas que Alexio Silva jogou, usou a braçadeira de capitão e se despediu dos relvados. O número ficou na camisola e os valores vieram com ele para a presidência."],
        ["Braçadeira", "CAPITÃO", ""],
        ["Cor da camisola", "#62C0EE", ""],
        ["Cor do número", "#DE2430", ""],
        ["Cor da gola e punhos", "#DE2430", ""],
        ["Estatística", "75", "Jogos"],
        ["Estatística", "4", "Golos"],
        ["Estatística", "0", "Assistências"],
        ["Estatística", "1", "Troféu"],
        ["Estatística", "14", "Vitórias"],
        ["Estatística", "12", "Empates"],
        ["Estatística", "49", "Derrotas"],
        ["Nota das estatísticas", "", ""],
        ["Valor", "Respeito", "Pelos colegas, pelos adversários e por quem arbitra o jogo."],
        ["Valor", "Responsabilidade", "A do capitão, que responde pela equipa e dá o exemplo."],
        ["Valor", "Fair play", "Reconhecido por todos, dentro e fora do campo."],
        ["Valor", "Dedicação", "Mais de vinte épocas ao serviço do Canicense, de criança a sénior."],
        ["Vídeo", "https://madeira.rtp.pt/desporto/alexio-silva-e-o-novo-presidente-do-cruzado-canicense-video/", "A tomada de posse"],
        ["Nota do vídeo", "RTP Madeira, 16 de junho de 2024", ""],
        ["Vídeo", "https://madeira.rtp.pt/desporto/alexio-silva-e-o-novo-presidente-do-canicense-video/", "A eleição do novo presidente"],
        ["Nota do vídeo", "RTP Madeira, 24 de maio de 2024", ""],
        ["Por identificar", "Presidentes por identificar", "Estamos a reconstruir esta parte da história. Tens nomes, fotografias ou documentos?"]
    ];

    // Tipo, início, fim, nome ou título, texto, fotografia, mostrar
    const LINHA = [
        ["Presidente", "24/05/2024", "", "Alexio Silva", "Antigo jogador do clube. Assume a presidência com a recuperação do campo como prioridade.", "", "Sim"],
        ["Marco", "11/07/2026", "", "88 anos do clube", "Na festa de aniversário, o representante do Governo Regional promete um campo relvado.", "", "Sim"],
        ["Marco", "24/05/2026", "", "Iniciados ganham a Taça de Prata", "Vitória por 2-0 sobre o CF Andorinha \"B\" na final da Taça da Madeira.", "", "Sim"],
        ["Presidente", "1999", "05/2024", "Maurílio Caires", "João Maurílio Nóbrega Caires liderou o clube durante 25 anos. Nos seus mandatos, os seniores ganharam dois campeonatos regionais e uma Taça da Madeira.", "", "Sim"],
        ["Marco", "18/07/2019", "", "Escola de futebol do Benfica", "Protocolo para a primeira escola do Benfica na Madeira.", "", "Sim"],
        ["Marco", "2016", "", "Taça da Madeira", "Conquistada pelos seniores na época 2015/16.", "", "Sim"],
        ["Marco", "2007", "", "Bicampeões regionais", "Os seniores vencem o campeonato da AF Madeira em 2005/06 e 2006/07.", "", "Sim"],
        ["Marco", "09/01/2001", "", "Campo de relva sintética", "Assinado o contrato-programa para construir o campo de futebol.", "", "Sim"],
        ["Marco", "09/11/1995", "", "Utilidade pública", "O clube é reconhecido como entidade de utilidade pública.", "", "Sim"],
        ["Marco", "10/07/1938", "", "Fundação", "Nasce o Grupo Recreativo Cruzado Canicense, no Caniço.", "", "Sim"]
    ];

    /* ---------- não é preciso mexer daqui para baixo ---------- */

    const $ = s => document.querySelector(s);
    const simples = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
    const el = (tag, classe, texto) => {
        const e = document.createElement(tag);
        if (classe) e.className = classe;
        if (texto) e.textContent = texto;
        return e;
    };
    const ficheiro = t => { // só Web ou ficheiros do próprio site
        t = String(t || '').trim();
        return /^https?:\/\//i.test(t) || (t && !t.includes(':')) ? t : '';
    };

    async function ler(link, cabecalho, origem) {
        if (!link) return origem;
        const chave = 'grcc-' + cabecalho;
        let texto = '';
        const linhas = t => {
            const d = t ? Papa.parse(t, { skipEmptyLines: 'greedy' }).data : [];
            const i = d.findIndex(l => simples(l[0]) === cabecalho);
            return i < 0 ? [] : d.slice(i + 1).filter(l => simples(l[0])).map(l => l.map(c => String(c).trim()));
        };
        try {
            const res = await fetch(link, { signal: AbortSignal.timeout(12000) });
            texto = await res.text();
            if (!res.ok || !linhas(texto).length) throw new Error('resposta inesperada ' + res.status);
            try { localStorage.setItem(chave, texto); } catch { }
        } catch (e) {
            console.error('presidente.js: não foi possível ler a folha', e);
            try { texto = localStorage.getItem(chave) || ''; } catch { texto = ''; } // a última que leu
        }
        const lista = linhas(texto);
        return lista.length ? lista : origem;
    }

    function imagem(img, src, alt) { // só aparece se o ficheiro existir
        src = ficheiro(src);
        if (!src) return;
        img.addEventListener('load', () => { img.hidden = false; img.closest('figure')?.removeAttribute('hidden'); });
        img.alt = alt || '';
        img.src = src;
    }

    /* ---------- movimento, como no palmarés ---------- */
    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const porVer = new Map();
    let pronta = false; // enquanto o brasão de carregamento está à frente, nada se mexe
    const quandoVir = (e, acao) => porVer.set(e, acao);
    function mostrarVistos(fundo) {
        if (!pronta) return;
        // tudo o que já passou dos 82% do ecrã, mesmo que se salte de repente
        porVer.forEach((acao, e) => {
            if (!e.isConnected) return porVer.delete(e);
            if (!fundo && e.getBoundingClientRect().top > innerHeight * .82) return;
            porVer.delete(e);
            acao();
        });
    }

    function surgir(e, acao, classe = 'pr-anima') { // entra quando se chega lá com o scroll
        if (parado) return;
        e.classList.add(classe);
        quandoVir(e, () => { e.classList.add('visto'); acao?.(); });
    }
    function contar(e) { // os números sobem a partir do zero
        const fim = /^\d+$/.test(e.textContent) ? +e.textContent : 0;
        if (parado || !fim) return;
        e.textContent = 0;
        quandoVir(e, () => {
            const inicio = performance.now();
            requestAnimationFrame(function passo(ms) {
                const p = Math.max(0, Math.min(1, (ms - inicio) / 1100));
                e.textContent = Math.round(fim * (1 - (1 - p) ** 3));
                if (p < 1) requestAnimationFrame(passo);
            });
        });
    }
    function progresso() { // a linha azul acompanha o scroll
        const fundo = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
        mostrarVistos(fundo);
        if (!parado) $('.pr-topo').style.setProperty('--desce', Math.min(1, scrollY / 600)); // a fotografia acompanha o scroll
        document.querySelectorAll('#pr-percurso, #pr-linha').forEach(ol => {
            const r = ol.getBoundingClientRect();
            ol.style.setProperty('--progresso', parado || fundo ? 1 : Math.max(0, Math.min(1, (innerHeight * .7 - r.top) / r.height)));
            if (ol.id === 'pr-percurso' && ol.lastElementChild) ol.style.setProperty('--fim', ol.lastElementChild.offsetHeight - 12 + 'px');
        });
    }
    addEventListener('scroll', progresso, { passive: true });
    addEventListener('resize', progresso);

    /* ---------- presidente ---------- */
    function mostrarPresidente(lista) {
        const todos = c => lista.filter(l => simples(l[0]) === simples(c));
        const um = c => todos(c)[0] || [c, '', ''];
        document.querySelectorAll('[data-pr]').forEach(e => { const l = todos(e.dataset.pr)[0]; if (l) e.textContent = l[1]; });
        const nome = um('Nome')[1];

        todos('Facto').filter(l => l[1] && l[2]).forEach(l => {
            const d = el('div');
            d.append(el('dt', '', l[1]), el('dd', '', l[2]));
            $('#pr-factos').append(d);
        });
        imagem($('#pr-retrato'), um('Fotografia')[1], nome);
        imagem($('#pr-assinatura'), um('Assinatura')[1], 'Assinatura de ' + nome);

        const paragrafos = todos('Mensagem').map(l => l[2] || l[1]).filter(Boolean);
        paragrafos.forEach(t => $('#pr-mensagem').append(el('p', '', t)));
        document.querySelectorAll('#pr-mensagem p, .pr-assina').forEach(e => surgir(e, null, 'pr-sobe'));
        document.querySelectorAll('.pr-titulo').forEach(e => surgir(e, null, 'pr-risca'));
        $('#pr-mensagem').closest('section').hidden = !paragrafos.length;

        const passos = todos('Percurso').filter(l => l[1] || l[2]);
        passos.forEach(l => {
            const li = el('li');
            li.append(el('b', '', l[1]), el('p', '', l[2]));
            $('#pr-percurso').append(li);
            surgir(li);
        });
        $('#pr-percurso').closest('section').hidden = !passos.length;
        todos('Testemunho').filter(l => l[2]).forEach(l => {
            const q = el('blockquote');
            q.append(el('p', '', '“' + l[2].replace(/^["“«]|["”»]$/g, '') + '”'), el('cite', '', l[1]));
            $('#pr-percurso').after(q);
            surgir(q, null, 'pr-sobe');
        });
        todos('Foto de jogador').filter(l => l[1]).forEach(l => {
            const f = el('figure'), img = el('img');
            f.hidden = img.hidden = true;
            img.addEventListener('load', () => $('.pr-caminho').classList.add('pr-com-fotos'));
            f.append(img, el('figcaption', '', l[2]));
            $('#pr-jogador').append(f);
            imagem(img, l[1], l[2]);
        });

        const numero = um('Número');
        $('.pr-numero').hidden = !numero[1];
        const camisola = $('.pr-camisola'), tinta = (campo, base) => /^#[0-9a-f]{6}$/i.test(um(campo)[1]) ? um(campo)[1] : base;
        $('.pr-capitao').textContent = um('Braçadeira')[1].charAt(0); // no desenho a contorno só cabe a inicial
        $('.pr-dorsal').style.color = tinta('Cor do número', '#de2430');
        const tres = numero[1] && window.camisola3D?.(camisola, {
            numero: numero[1], letra: um('Braçadeira')[1], cor: tinta('Cor da camisola', '#62c0ee'), corNumero: tinta('Cor do número', '#de2430'), corGola: tinta('Cor da gola e punhos', '#de2430')
        }, parado);
        surgir(camisola, () => tres?.entrar()); // desliza da esquerda para o lugar, a rodar
        $('#pr-numero').textContent = numero[2];
        todos('Valor').filter(l => l[1]).forEach(l => {
            const d = el('div');
            d.append(el('dt', '', l[1]), el('dd', '', l[2]));
            $('#pr-valores').append(d);
            surgir(d, null, 'pr-sobe');
        });

        todos('Estatística').filter(l => l[1]).forEach(l => {
            const d = el('div'), n = el('dd', '', l[1]);
            d.append(n, el('dt', '', l[2]));
            $('#pr-contas').append(d);
            surgir(d, null, 'pr-sobe');
            contar(n);
        });
        $('#pr-nota').textContent = um('Nota das estatísticas')[2];
        $('#pr-nota').hidden = !um('Nota das estatísticas')[2];

        // a nota pertence ao vídeo da linha de cima
        lista.forEach((l, i) => {
            if (simples(l[0]) === 'video') mostrarVideo(l, simples(lista[i + 1]?.[0]) === 'nota do video' ? lista[i + 1][1] : '');
        });
        return um('Por identificar');
    }

    function mostrarVideo([, link, titulo], nota) {
        link = ficheiro(link);
        if (!link) return;
        const yt = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/.exec(link);
        const mp4 = /\.(mp4|webm)(\?.*)?$/i.test(link);
        const aqui = yt || mp4; // YouTube e ficheiros do site tocam na página; o resto abre onde está
        const caixa = el(aqui ? 'button' : 'a', 'pr-cartao');
        if (aqui) caixa.type = 'button';
        else { caixa.href = link; caixa.target = '_blank'; caixa.rel = 'noopener'; }
        const texto = el('span', 'pr-cartao-texto');
        texto.append(el('small', '', nota), el('b', '', titulo || 'Ver vídeo'), el('span', '', aqui ? 'Ver o vídeo' : 'Ver o vídeo em ' + new URL(link, location.href).hostname.replace(/^www\./, '')));
        caixa.append(el('i', 'pr-play'), texto);
        if (aqui) caixa.addEventListener('click', () => {
            const v = document.createElement(yt ? 'iframe' : 'video');
            v.className = 'pr-leitor';
            v.title = titulo;
            if (yt) { v.src = `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1`; v.allow = 'autoplay; fullscreen; picture-in-picture'; v.allowFullscreen = true; }
            else { v.src = link; v.controls = v.autoplay = v.playsInline = true; }
            caixa.replaceWith(v);
        });
        $('#pr-video').append(caixa);
        $('.pr-video').hidden = false;
    }

    /* ---------- linha do tempo ---------- */
    const FUNDACAO = 1938;
    function data(t) { // 24/05/2024, 05/2024, 2024, 2005/06
        const m = /^(?:(?:(\d{1,2})[\/.-])?(\d{1,2})[\/.-])?(\d{4})(?:[\/-]\d{2,4})?$/.exec(String(t || '').trim());
        if (!m) return null;
        return { ano: +m[3], n: +m[3] * 10000 + (+m[2] || 0) * 100 + (+m[1] || 0) };
    }

    function mostrarLinha(lista, porIdentificar) {
        const itens = lista.filter(l => simples(l[6]) !== 'nao' && l[3])
            .map(([tipo, de, ate, nome, texto, foto]) => ({ marco: simples(tipo) !== 'presidente', de: data(de), ate: data(ate), nome, texto, foto }))
            .filter(i => i.de);
        const ordem = (a, b) => b.de.n - a.de.n;
        const presidentes = itens.filter(i => !i.marco).sort(ordem);
        const marcos = itens.filter(i => i.marco).sort(ordem);

        // Anos sem presidente conhecido: aparecem sozinhos e encolhem à medida que a folha é preenchida.
        const blocos = [];
        presidentes.forEach((p, k) => {
            blocos.push(p);
            const antes = presidentes[k + 1];
            const inicio = antes ? (antes.ate || p.de) : { ano: FUNDACAO, n: FUNDACAO * 10000 };
            if (p.de.ano - inicio.ano > (antes ? 1 : 0)) blocos.push({ vazio: true, de: inicio, ate: p.de });
        });

        // cada acontecimento fica a seguir a quem presidia nessa data
        const eventos = [];
        blocos.forEach((b, k) => {
            const fim = k ? blocos[k - 1].de.n : Infinity;
            eventos.push({ ...b, tipo: b.vazio ? 'vazio' : 'presidente', atual: !b.vazio && k === 0 && !b.ate });
            marcos.filter(m => m.de.n < fim && (m.de.n >= b.de.n || k === blocos.length - 1)).forEach(m => eventos.push({ ...m, tipo: 'marco' }));
        });

        const ol = $('#pr-linha');
        const desenhar = visto => {
            ol.textContent = '';
            eventos.filter(e => visto === 'tudo' || (visto === 'marco') === (e.tipo === 'marco')).forEach(e => {
                const li = evento(e, porIdentificar);
                ol.append(li);
                surgir(li);
            });
            progresso();
        };
        desenhar('tudo');
        montarMenu(marcos.length ? [['tudo', 'Tudo'], ['presidente', 'Presidentes'], ['marco', 'Acontecimentos']] : [], ol, desenhar);
        ol.closest('section').hidden = !eventos.length;
    }

    /* ---------- menu deslizante, igual ao das outras secções ---------- */
    function montarMenu(opcoes, ol, desenhar) {
        const caixa = $('#pr-menu'), seta = caixa.querySelector('.section-dropdown__toggle'), menu = $('#pr-opcoes');
        const titulo = caixa.querySelector('.title-with-bar'), barra = el('span', 'section-dropdown__barra');
        if (!opcoes.length) { seta.disabled = true; seta.querySelector('svg').remove(); return; }
        let atual = 'tudo', pedido = 0, escolheu = false, temporizador = 0, animacao = null;
        const links = opcoes.map(([tipo, nome]) => {
            const a = el('a', '', nome);
            a.href = '#' + tipo;
            a.dataset.tipo = tipo;
            a.dataset.texto = nome;
            return a;
        });
        barra.setAttribute('aria-hidden', 'true');
        menu.append(...links, barra);

        const aberto = () => seta.getAttribute('aria-expanded') === 'true';
        function marcar() {
            links.forEach(a => a.dataset.tipo === atual ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
            const a = links.find(x => x.dataset.tipo === atual), ultima = links[links.length - 1];
            const pequeno = matchMedia('(max-width: 991.98px)').matches;
            caixa.classList.toggle('no-plantel', !pequeno); // no telemóvel o título recolhe, para caberem as opções
            menu.style.setProperty('--barra-x', a.offsetLeft + 'px');
            menu.style.setProperty('--barra-l', a.offsetWidth + 'px');
            menu.scrollTo({ left: a.offsetLeft - 40, behavior: parado ? 'auto' : 'smooth' });
            const r = document.createRange();
            r.selectNodeContents(caixa.querySelector('.section-dropdown__titulo span'));
            const inicio = (pequeno ? 0 : r.getBoundingClientRect().width + 10) + 22 + (pequeno ? 14 : 26);
            caixa.style.setProperty('--linha-l', Math.min(inicio + ultima.offsetLeft + ultima.offsetWidth, caixa.clientWidth) + 'px');
        }
        function abrir() {
            const este = ++pedido;
            escolheu = false;
            seta.setAttribute('aria-expanded', 'true');
            caixa.classList.add('barra-cheia');
            const espera = titulo.getAnimations({ subtree: true }).filter(x => x.transitionProperty === 'width').map(x => x.finished.catch(() => { }));
            Promise.all(espera).then(() => {
                if (este !== pedido) return;
                marcar();
                menu.classList.add('aberto');
                caixa.classList.add('menu-aberto');
                caixa.classList.remove('barra-cheia');
                setTimeout(() => {
                    if (este !== pedido) return;
                    marcar();
                    caixa.classList.add('barra-no-menu');
                }, 380);
            });
        }
        function fechar() {
            pedido++;
            clearTimeout(temporizador);
            seta.setAttribute('aria-expanded', 'false');
            menu.classList.remove('aberto');
            caixa.classList.remove('barra-cheia', 'menu-aberto', 'barra-no-menu');
        }
        function escolher(tipo) { // a linha sai pela esquerda e a nova entra
            if (tipo === atual) return;
            atual = tipo;
            marcar();
            if (animacao) { animacao.onfinish = null; animacao.cancel(); animacao = null; }
            if (parado) return desenhar(tipo);
            animacao = ol.animate([{ transform: 'none' }, { transform: 'translateX(-100vw)' }], { duration: 350, easing: 'ease-in', fill: 'both' });
            animacao.onfinish = () => {
                desenhar(tipo);
                animacao.cancel();
                animacao = ol.animate([{ transform: 'translateX(-100vw)' }, { transform: 'none' }], { duration: 350, easing: 'ease-out' });
                animacao.onfinish = () => { animacao = null; progresso(); };
            };
        }
        seta.addEventListener('click', () => {
            if (!aberto()) abrir();
            else if (atual !== 'tudo') { escolheu = true; escolher('tudo'); } // a seta volta a "Tudo"
            else fechar();
        });
        menu.addEventListener('click', e => {
            const a = e.target.closest('a');
            if (!a) return;
            e.preventDefault();
            escolheu = true;
            escolher(a.dataset.tipo);
        });
        caixa.addEventListener('pointerleave', e => {
            if (e.pointerType !== 'mouse') return;
            clearTimeout(temporizador);
            temporizador = setTimeout(() => { if (!escolheu && aberto()) fechar(); }, 500);
        });
        caixa.addEventListener('pointerenter', () => clearTimeout(temporizador));
        caixa.addEventListener('keydown', e => { if (e.key === 'Escape') { fechar(); seta.focus(); } });
        addEventListener('resize', marcar);
        menu.addEventListener('scroll', () => menu.classList.toggle('deslizado', menu.scrollLeft > 2), { passive: true });
    }

    const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    function evento(e, porIdentificar) {
        const li = el('li', 'pr-evento pr-evento--' + e.tipo), quando = el('div', 'pr-quando'), oque = el('div', 'pr-oque');
        const dia = e.de.n % 100, mes = MESES[(e.de.n / 100 | 0) % 100 - 1];
        quando.append(el('strong', '', e.de.ano + (e.atual ? ' até hoje' : e.tipo !== 'marco' && e.ate && e.ate.ano !== e.de.ano ? '–' + e.ate.ano : '')));
        if (e.tipo === 'marco' && mes) quando.append(el('span', '', (dia ? dia + ' de ' : '') + mes));
        if (e.tipo === 'vazio') {
            const p = el('p', '', porIdentificar[2] + ' '), a = el('a', '', 'Fala connosco');
            a.href = 'contact.html';
            p.append(a);
            oque.append(el('h3', '', porIdentificar[1]), p);
        } else {
            if (e.tipo !== 'marco') oque.append(el('small', '', e.atual ? 'Presidente em exercício' : 'Presidente'));
            oque.append(el('h3', '', e.nome));
            if (e.texto) oque.append(el('p', '', e.texto));
            if (ficheiro(e.foto)) {
                const img = el('img');
                img.hidden = true;
                imagem(img, e.foto, e.nome);
                oque.append(img);
            }
        }
        li.append(quando, oque);
        return li;
    }

    // o rodapé do site está fixo em baixo: guarda-se a altura dele para não tapar o fim da página
    const rodape = document.getElementById('footer');
    const folga = () => $('.pr').style.setProperty('--rodape', (getComputedStyle(rodape).position === 'fixed' ? rodape.offsetHeight : 0) + 'px');
    if (rodape) { new ResizeObserver(folga).observe(rodape); folga(); }

    // o brasão de carregamento sai quando o topo está pronto, e só então começa a entrada
    async function abrir() {
        const imgs = [...document.querySelectorAll('.pr-topo img')].filter(i => i.src);
        const pronto = i => new Promise(r => { if (i.complete) r(); else { i.addEventListener('load', r); i.addEventListener('error', r); } });
        await Promise.race([
            Promise.all([document.fonts.ready, ...imgs.map(pronto)]),
            new Promise(r => setTimeout(r, 8000)) // uma imagem lenta não prende a página
        ]);
        const brasao = document.getElementById('loja-carrega');
        brasao?.classList.add('sai');
        setTimeout(() => brasao?.remove(), 600);
        setTimeout(() => {
            pronta = true;
            $('.pr-topo').classList.add('entra');
            progresso();
        }, parado ? 0 : 250);
    }

    Promise.all([ler(LINK_PRESIDENTE, 'campo', PRESIDENTE), ler(LINK_LINHA, 'tipo', LINHA)])
        .then(([p, l]) => mostrarLinha(l, mostrarPresidente(p)))
        .finally(abrir);
})();
