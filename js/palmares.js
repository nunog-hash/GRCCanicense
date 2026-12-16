/* =====================================================================
   PALMARÉS
   Edita-se na folha Google (separador "Palmarés"). Cole entre as aspas o link
   do separador publicado: Ficheiro > Partilhar > Publicar na Web > CSV.
   Sem link, ou se a folha não responder, usa a lista DADOS aqui em baixo.
   ===================================================================== */
(function () {
    'use strict';

    var LINK_PALMARES = "https://docs.google.com/spreadsheets/d/e/2PACX-1vToG3Uo1NfFXm82YLM8ZCLZDM2YYwI90zym3oDqShNoPO0RUFrcM09-g2Y9sy6Q28OfYQFjBrTYXnRi/pub?gid=810805839&single=true&output=csv";

    // [tipo, modalidade, escalão, competição, época, data, nota]
    var DADOS = [
        ['Título', 'Futebol', 'Seniores', 'Campeonato Regional AF Madeira', '2005/06', '', ''],
        ['Título', 'Futebol', 'Seniores', 'Campeonato Regional AF Madeira', '2006/07', '', 'Bicampeonato'],
        ['Título', 'Futebol', 'Seniores', 'Taça da Madeira', '2015/16', '', ''],
        ['Título', 'Futebol', 'Iniciados | Sub-15', 'Taça da Madeira - Taça de Prata', '2025/26', '24/05/2026', '2-0 ao CF Andorinha "B" na final'],
        ['Título', 'Futebol', 'Iniciados | Sub-15', 'Campeonato AF Madeira 1.ª Divisão (Juniores C)', '', '', ''],
        ['Título', 'Futebol', 'Infantis | Sub-12', 'Taça de Bronze', '', '', ''],
        ['Título', 'Futsal', 'Seniores', 'Campeonato Regional AF Madeira', '2014/15', '', ''],
        ['Título', 'Futsal', 'Seniores', 'Campeonato AF Madeira 2.ª Divisão', '2012/13', '', ''],
        ['Título', 'Futsal', 'Seniores', 'Taça AF Madeira', '', '', ''],
        ['Vice-campeão', 'Futebol', 'Seniores', 'Campeonato AF Madeira 1.ª Divisão', '2023/24', '', 'Subida à Divisão de Honra'],
        ['Vice-campeão', 'Futebol', 'Juvenis | Sub-17', 'Taça da Madeira - Taça de Prata', '2023/24', '02/06/2024', 'Final perdida nos penáltis, após 4-4 com o Juventude AC "B"'],
        ['Vice-campeão', 'Futebol', 'Iniciados | Sub-15', 'Taça da Madeira', '2016/17', '04/06/2017', 'Final com o CD Nacional'],
        ['Vice-campeão', 'Bilhar', 'Equipas', 'Torneio de Encerramento de Pool', '2025/26', '', 'Final com o FC Bom Sucesso "A"'],
        ['Participação', 'Futebol', 'Seniores', 'Taça de Portugal', '2009/10', '', '3.ª eliminatória'],
        ['Participação', 'Futebol', 'Seniores', 'Taça de Portugal', '2011/12', '', '1.ª eliminatória'],
        ['Participação', 'Futebol', 'Seniores', 'Taça de Portugal', '2016/17', '03/09/2016', '1.ª eliminatória'],
        ['Participação', 'Futebol', 'Seniores', 'III Divisão Nacional', '2009/10', '', 'Série Madeira'],
        ['Participação', 'Futebol', 'Seniores', 'III Divisão Nacional', '2011/12', '', 'Série Madeira'],
        ['Participação', 'Futsal', 'Seniores', 'II Divisão Nacional', '2015/16', '', 'Apurado como campeão regional'],
        ['Participação', 'Basquetebol', 'Sub-14 masculinos', 'Campeonato da Madeira', '2006', '', ''],
        ['Marco', '', '', 'Fundação do clube', '1938', '10/07/1938', 'Nasce o Grupo Recreativo Cruzado Canicense']
    ].map(function (l) { return { tipo: l[0], modalidade: l[1], escalao: l[2], competicao: l[3], epoca: l[4], data: l[5], nota: l[6] }; });

    var DURACAO = 350;   // milissegundos de cada movimento (sair / entrar)
    var ESPERA = 500;    // milissegundos até o menu recolher, depois de o rato sair
    var TODAS = 'Todas';
    var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    // nome que aparece, secção da linha do tempo
    var TIPOS = { titulo: 'Título', vice: 'Vice-campeão', part: 'Participação', marco: 'Marco do clube', futuro: 'A seguir' };

    var raiz = document.getElementById('palmares');
    if (!raiz) return;
    var conteudo = raiz.querySelector('.pm-conteudo');
    var menosMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');
    var linhas = [], modalidade = TODAS, tipoVisto = 'tudo';

    /* ---------- ajudas ---------- */
    function simples(t) {
        return String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    }
    function el(tag, classe, texto) {
        var e = document.createElement(tag);
        if (classe) e.className = classe;
        if (texto != null) e.textContent = texto;
        return e;
    }
    function endereco(t) { // só Web ou ficheiros do próprio site
        t = String(t || '').trim();
        return /^https?:/i.test(t) || (t && t.indexOf(':') < 0) ? t : '';
    }
    function lerData(t) { // 24/05/2026 ou 2026-05-24
        var m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(t || ''), i = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t || '');
        return m ? new Date(+m[3], m[2] - 1, +m[1]) : i ? new Date(+i[1], i[2] - 1, +i[3]) : null;
    }
    // completa cada linha com o tipo, a data e o valor que a põe por ordem
    function preparar(l) {
        var t = simples(l.tipo);
        l.t = t.indexOf('tit') === 0 ? 'titulo' : /^(vice|final)/.test(t) ? 'vice' : t.indexOf('part') === 0 ? 'part' :
            t.indexOf('marco') === 0 ? 'marco' : /^(futuro|a seguir|proxim)/.test(t) ? 'futuro' : '';
        l.d = lerData(l.data);
        var ano = /(\d{4})(?:\s*[\/-]\s*(\d{2,4}))?/.exec(l.epoca || '');
        if (!l.epoca && l.d) l.epoca = String(l.d.getFullYear());
        l.ordem = l.d ? +l.d : ano ? (ano[2] ? +new Date(+ano[1] + 1, 5, 30) : +new Date(+ano[1], 11, 31)) : null;
        l.ano = l.ordem == null ? null : new Date(l.ordem).getFullYear();
        return l;
    }
    function etiqueta(l) { return [l.modalidade, l.escalao].filter(Boolean).join(' · '); }
    // desenhos em images/palmares: sete troféus e um símbolo por modalidade.
    // Modalidade sem símbolo próprio usa a estrela.
    // O troféu sai do nome da competição (vale a primeira palavra encontrada; sem nenhuma, trofeu-taca).
    var TROFEUS = [[/prata/, 'prata'], [/bronze/, 'bronze'], [/torneio/, 'torneio'], [/regional/, 'regional'], [/divisao/, 'divisao'], [/campeonato|liga/, 'campeonato']];
    var SIMBOLOS = ['futebol', 'futsal', 'bilhar', 'basquetebol', 'karate', 'trail', 'pesca'];
    function desenho(nome, classe) {
        var i = el('i', classe);
        i.setAttribute('aria-hidden', 'true');
        i.style.setProperty('--forma', 'url("' + new URL('images/palmares/' + nome + '.svg', document.baseURI).href + '")');
        return i;
    }
    function simbolo(l) {
        var m = simples(l.modalidade);
        return SIMBOLOS.filter(function (d) { return m.indexOf(d) === 0; })[0] || 'estrela';
    }
    function icone(l) {
        if (l.t === 'marco') { var e = el('i', 'pm-icone pm-icone--emblema'); e.setAttribute('aria-hidden', 'true'); return e; }
        if (l.t === 'part' || l.t === 'futuro') return desenho(simbolo(l), 'pm-icone');
        var c = simples(l.competicao);
var modelo = TROFEUS.filter(function (t) { return t[0].test(c); })[0];
        return desenho('trofeu-' + (modelo ? modelo[1] : 'taca'), 'pm-icone');
    }

    /* ---------- vitrina e linha do tempo ---------- */
    function vitrina(lista) {
        var grupos = [], indice = {};
        lista.filter(function (l) { return l.t === 'titulo'; }).forEach(function (l) {
            var k = [l.modalidade, l.escalao, l.competicao].map(simples).join('|');
            if (!indice[k]) { indice[k] = { l: l, n: 0 }; grupos.push(indice[k]); }
            indice[k].n++;
        });
        if (!grupos.length) return null;
        grupos.sort(function (a, b) { return b.n - a.n; });
        var ul = el('ul', 'pm-vitrina');
        grupos.forEach(function (g) {
            var li = el('li');
            li.appendChild(icone(g.l));
            li.appendChild(el('strong', '', g.n));
            li.appendChild(el('span', 'pm-nome', g.l.competicao));
            var e = el('span', 'pm-etiqueta', etiqueta(g.l));
            if (g.l.modalidade) e.insertBefore(desenho(simbolo(g.l), 'pm-icone pm-simbolo'), e.firstChild);
            li.appendChild(e);
            ul.appendChild(li);
        });
        return ul;
    }

    function acontecimento(l) {
        var li = el('li', 'pm-evento pm-evento--' + l.t);
        li.dataset.ano = l.ano;
        var quando = el('div', 'pm-quando');
        quando.appendChild(el('strong', '', l.epoca));
        if (l.d) quando.appendChild(el('span', '', l.d.getDate() + ' de ' + MESES[l.d.getMonth()] + (l.epoca === String(l.ano) ? '' : ' de ' + l.ano)));
        var oque = el('div', 'pm-oque');
        oque.appendChild(icone(l));
        var txt = el('div');
        txt.appendChild(el('span', 'pm-tipo', TIPOS[l.t]));
        txt.appendChild(el('h4', '', l.competicao));
        if (etiqueta(l)) txt.appendChild(el('p', 'pm-etiqueta', etiqueta(l)));
        if (l.nota) txt.appendChild(el('p', 'pm-nota', l.nota));
        var img = endereco(l.imagem);
        if (img) {
            var f = el('img');
            f.src = img.indexOf('/') < 0 ? 'images/palmares/' + encodeURIComponent(img) : img;
            f.alt = l.competicao + ' ' + l.epoca;
            f.loading = 'lazy';
            txt.appendChild(f);
        }
        var link = endereco(l.link);
        if (link) {
            var a = el('a', '', 'Ver mais');
            a.href = link;
            if (/^https?:/i.test(link)) { a.target = '_blank'; a.rel = 'noopener'; }
            txt.appendChild(a);
        }
        oque.appendChild(txt);
        li.appendChild(quando);
        li.appendChild(oque);
        return li;
    }

    var observador = 'IntersectionObserver' in window && !menosMovimento.matches ? new IntersectionObserver(function (es) {
        es.forEach(function (e) {
            if (e.isIntersecting) { e.target.classList.add('visto'); observador.unobserve(e.target); }
        });
    }, { rootMargin: '0px 0px -18% 0px' }) : null;

    function linhaDoTempo(lista) {
        var caixa = el('section', 'pm-tempo');
        caixa.appendChild(el('h3', '', 'Linha do tempo'));
        var datados = lista.filter(function (l) { return l.ordem != null; });
        var ha = ['titulo', 'vice', 'part'].filter(function (t) { return datados.some(function (l) { return l.t === t; }); });
        if (ha.indexOf(tipoVisto) < 0) tipoVisto = 'tudo';

        // filtro por tipo
        if (ha.length > 1) {
            var f = el('div', 'pm-tipos');
            f.setAttribute('role', 'group');
            f.setAttribute('aria-label', 'Filtrar a linha do tempo');
            [['tudo', 'Tudo'], ['titulo', 'Títulos'], ['vice', 'Vice-campeão'], ['part', 'Participações']].forEach(function (o) {
                if (o[0] !== 'tudo' && ha.indexOf(o[0]) < 0) return;
                var b = el('button', '', o[1]);
                b.type = 'button';
                b.setAttribute('aria-pressed', String(tipoVisto === o[0]));
                b.addEventListener('click', function () {
                    tipoVisto = o[0];
                    var nova = linhaDoTempo(lista);
                    caixa.replaceWith(nova);
                    nova.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
                    progresso();
                });
                f.appendChild(b);
            });
            caixa.appendChild(f);
        }

        var vistos = datados.filter(function (l) { return tipoVisto === 'tudo' || l.t === tipoVisto; })
            .sort(function (a, b) { return b.ordem - a.ordem; });

        // atalhos por década, quando a lista já ocupa várias
        var decadas = [];
        vistos.forEach(function (l) { var d = Math.floor(l.ano / 10) * 10; if (decadas.indexOf(d) < 0) decadas.push(d); });
        if (decadas.length > 2) {
            var n = el('div', 'pm-decadas');
            n.setAttribute('role', 'group');
            n.setAttribute('aria-label', 'Ir para a década');
            n.appendChild(el('span', '', 'Ir para'));
            decadas.forEach(function (d) {
                var b = el('button', '', d);
                b.type = 'button';
                b.addEventListener('click', function () {
                    var alvo = [].filter.call(ol.children, function (li) { return Math.floor(li.dataset.ano / 10) * 10 === d; })[0];
                    window.scrollTo({ top: alvo.getBoundingClientRect().top + window.scrollY - 150, behavior: menosMovimento.matches ? 'auto' : 'smooth' });
                });
                n.appendChild(b);
            });
            caixa.appendChild(n);
        }

        var ol = el('ol');
        vistos.forEach(function (l) {
            var li = acontecimento(l);
            if (observador) { li.classList.add('pm-anima'); observador.observe(li); }
            ol.appendChild(li);
        });
        caixa.appendChild(ol);
        return caixa;
    }

    // a linha azul acompanha o scroll
    function progresso() {
        var ol = conteudo.querySelector('.pm-tempo ol');
        if (!ol) return;
        var r = ol.getBoundingClientRect();
        var p = menosMovimento.matches ? 1 : (window.innerHeight * 0.7 - r.top) / r.height;
        ol.style.setProperty('--progresso', Math.max(0, Math.min(1, p)));
    }
    window.addEventListener('scroll', progresso, { passive: true });
    window.addEventListener('resize', progresso);

    function desenhar() {
        var lista = linhas.filter(function (l) { return modalidade === TODAS || l.modalidade === modalidade; });
        conteudo.textContent = '';
        var v = vitrina(lista);
        if (v) conteudo.appendChild(v);
        conteudo.appendChild(linhaDoTempo(lista));
        progresso();
    }

    /* ---------- totais no topo: contam a partir do zero na primeira vez ---------- */
    var contou = false;
    function totais() {
        var grupos = [['titulo', 'Título', 'Títulos'], ['vice', 'Vice-campeão', 'Vice-campeão'], ['part', 'Participação', 'Participações']].map(function (t) {
            return { n: linhas.filter(function (l) { return l.t === t[0]; }).length, um: t[1], varios: t[2] };
        }).filter(function (g) { return g.n; });
        var animar = !contou && !menosMovimento.matches;
        contou = true;
        [].forEach.call(document.querySelectorAll('.pm-totais'), function (caixa) {
            caixa.textContent = '';
            grupos.forEach(function (g, i) {
                var d = el('div', animar ? 'pm-entra' : '');
                d.style.setProperty('--i', i);
                var n = el('strong', '', g.n);
                d.appendChild(n);
                d.appendChild(el('span', '', g.n === 1 ? g.um : g.varios));
                caixa.appendChild(d);
                if (!animar) return;
                var inicio = null;
                n.textContent = 0;
                requestAnimationFrame(function passo(ms) {
                    if (inicio === null) inicio = ms + 1000 + i * 150; // espera pela frase
                    var p = Math.max(0, Math.min(1, (ms - inicio) / 1100));
                    n.textContent = Math.round(g.n * (1 - Math.pow(1 - p, 3)));
                    if (p < 1) requestAnimationFrame(passo);
                });
            });
        });
    }

    /* ---------- menu deslizante, igual ao dos escalões ---------- */
    var caixaMenu = raiz.querySelector('.section-dropdown');
    var toggle = caixaMenu.querySelector('.section-dropdown__toggle');
    var titulo = caixaMenu.querySelector('.title-with-bar');
    var menu = caixaMenu.querySelector('.section-dropdown__menu');
    var barra = el('span', 'section-dropdown__barra');
    var pedido = 0, escolheu = false, temporizador = 0, alturaBase = 0, animacao = null;

    function opcoes() { return [].slice.call(menu.querySelectorAll('a')); }
    function aberto() { return toggle.getAttribute('aria-expanded') === 'true'; }

    function montarMenu() {
        var nomes = [TODAS];
        linhas.forEach(function (l) { if (l.modalidade && nomes.indexOf(l.modalidade) < 0) nomes.push(l.modalidade); });
        if (nomes.indexOf(modalidade) < 0) modalidade = TODAS;
        menu.textContent = '';
        nomes.forEach(function (n) {
            var a = el('a', '', n);
            a.href = '#' + simples(n).replace(/[^a-z0-9]+/g, '-');
            a.dataset.texto = n;
            a.dataset.modalidade = n;
            menu.appendChild(a);
        });
        barra.setAttribute('aria-hidden', 'true');
        menu.appendChild(barra);
        marcar();
    }

    function marcar() {
        var atual;
        opcoes().forEach(function (a) {
            if (a.dataset.modalidade === modalidade) { a.setAttribute('aria-current', 'true'); atual = a; }
            else a.removeAttribute('aria-current');
        });
        caixaMenu.classList.toggle('no-plantel', modalidade === TODAS); // "Palmarés" só recolhe nas outras opções
        menu.style.setProperty('--barra-x', atual.offsetLeft + 'px');
        menu.style.setProperty('--barra-l', atual.offsetWidth + 'px');
        menu.scrollTo({ left: atual.offsetLeft - 40, behavior: 'smooth' });
        var r = document.createRange();
        r.selectNodeContents(caixaMenu.querySelector('.section-dropdown__titulo span'));
        var pequeno = window.matchMedia('(max-width: 991.98px)').matches;
        var inicio = (pequeno && modalidade !== TODAS ? 0 : r.getBoundingClientRect().width + 10) + 22 + (pequeno ? 14 : 26);
        var ultima = opcoes().pop();
        caixaMenu.style.setProperty('--linha-l', Math.min(inicio + ultima.offsetLeft + ultima.offsetWidth, caixaMenu.clientWidth) + 'px');
    }

    function abrir() {
        var este = ++pedido;
        escolheu = false;
        alturaBase = window.scrollY;
        toggle.setAttribute('aria-expanded', 'true');
        caixaMenu.classList.add('barra-cheia');
        var espera = titulo.getAnimations ? titulo.getAnimations({ subtree: true })
            .filter(function (x) { return x.transitionProperty === 'width'; })
            .map(function (x) { return x.finished.catch(function () { }); }) : [];
        Promise.all(espera).then(function () {
            if (este !== pedido) return;
            marcar();
            menu.classList.add('aberto');
            caixaMenu.classList.add('menu-aberto');
            caixaMenu.classList.remove('barra-cheia');
            setTimeout(function () {
                if (este !== pedido) return;
                marcar();
                caixaMenu.classList.add('barra-no-menu');
            }, 380);
        });
    }
    function fechar() {
        pedido++;
        clearTimeout(temporizador);
        toggle.setAttribute('aria-expanded', 'false');
        menu.classList.remove('aberto');
        caixaMenu.classList.remove('barra-cheia', 'menu-aberto', 'barra-no-menu');
    }

    // troca de modalidade: o conteúdo sai pela esquerda e o novo entra
    function escolher(nova) {
        if (nova === modalidade) return;
        modalidade = nova;
        marcar();
        if (animacao) { animacao.onfinish = null; animacao.cancel(); animacao = null; }
        if (menosMovimento.matches || !conteudo.animate) { desenhar(); return; }
        raiz.classList.add('a-deslizar');
        animacao = conteudo.animate([{ transform: 'none' }, { transform: 'translateX(-100vw)' }], { duration: DURACAO, easing: 'ease-in', fill: 'both' });
        animacao.onfinish = function () {
            desenhar();
            animacao.cancel();
            animacao = conteudo.animate([{ transform: 'translateX(-100vw)' }, { transform: 'none' }], { duration: DURACAO, easing: 'ease-out' });
            animacao.onfinish = function () { animacao = null; raiz.classList.remove('a-deslizar'); progresso(); };
        };
    }

    toggle.addEventListener('click', function () {
        if (!aberto()) abrir();
        else if (modalidade !== TODAS) { escolheu = true; escolher(TODAS); } // a seta volta a "Todas"
        else fechar();
    });
    menu.addEventListener('click', function (e) {
        var a = e.target.closest('a');
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        escolheu = true;
        try { history.replaceState(null, '', a.getAttribute('href')); } catch (erro) { }
        escolher(a.dataset.modalidade);
    });
    caixaMenu.addEventListener('pointerleave', function (e) {
        if (e.pointerType !== 'mouse') return;
        clearTimeout(temporizador);
        temporizador = setTimeout(function () { if (!escolheu && aberto()) fechar(); }, ESPERA);
    });
    caixaMenu.addEventListener('pointerenter', function () { clearTimeout(temporizador); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fechar(); });
    window.addEventListener('resize', marcar);
    menu.addEventListener('scroll', function () { menu.classList.toggle('deslizado', menu.scrollLeft > 2); }, { passive: true });

    // rato nas pontas do menu: desliza sozinho
    var velocidade = 0, passo = 0;
    function deslizar() {
        var antes = menu.scrollLeft;
        menu.scrollLeft = antes + velocidade;
        passo = velocidade && menu.scrollLeft !== antes ? requestAnimationFrame(deslizar) : 0;
    }
    function parar() { velocidade = 0; cancelAnimationFrame(passo); passo = 0; }
    menu.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        var r = menu.getBoundingClientRect(), zona = Math.min(90, r.width * 0.3);
        velocidade = e.clientX < r.left + zona ? -4 : e.clientX > r.right - zona ? 4 : 0;
        if (!velocidade) parar(); else if (!passo) passo = requestAnimationFrame(deslizar);
    });
    menu.addEventListener('pointerleave', parar);
    menu.addEventListener('pointerdown', parar);

    /* ---------- arranque ---------- */
    function usar(lista) {
        linhas = lista.map(preparar).filter(function (l) { return l.competicao && l.t; });
        montarMenu();
        var pedida = opcoes().filter(function (a) { return a.getAttribute('href') === location.hash; })[0];
        if (pedida && modalidade === TODAS) { modalidade = pedida.dataset.modalidade; marcar(); }
        totais();
        desenhar();
    }
    usar(DADOS);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(marcar);

    if (LINK_PALMARES && window.Papa) {
        Papa.parse(LINK_PALMARES, {
            download: true, header: true, skipEmptyLines: true,
            complete: function (r) {
                var lista = r.data.map(function (o) {
                    var l = {};
                    Object.keys(o).forEach(function (k) { l[simples(k)] = String(o[k] || '').trim(); });
                    return l;
                }).filter(function (l) { return l.competicao && !/^(nao|n|0|false)$/.test(simples(l.ativo)); });
                if (lista.length) usar(lista);
            },
            error: function (e) { console.warn('Palmarés: não foi possível ler a folha Google', e); }
        });
    }
})();
