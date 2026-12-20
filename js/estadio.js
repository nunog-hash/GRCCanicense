/* =========================================================
   PÁGINA DO ESTÁDIO
   ---------------------------------------------------------
   Liga o scroll à maquete 3D (js/estadio-3d.js) e anima o resto da página.
   Sem WebGL, a página mostra a fotografia da maquete e o texto todo seguido.
   ========================================================= */
(function () {
    const $ = (s, o = document) => o.querySelector(s), $$ = (s, o = document) => [...o.querySelectorAll(s)];
    const tour = $('#est-tour'), palco = $('#est-palco'), passos = $$('.est-passo'), tela = $('#est-tela');
    const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const limita = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    let estadio = null, atual = -1;

    // o rodapé é fixo e muda de altura com os logótipos: a maquete ocupa exatamente o que sobra
    const rodape = $('#footer'), medirRodape = () => { $('.est').style.setProperty('--fundo', rodape.offsetHeight + 'px'); };
    new ResizeObserver(() => { medirRodape(); seguir(); }).observe(rodape);

    const pronto = () => {
        const c = $('#loja-carrega');
        if (!c) return;
        c.classList.add('sai');
        setTimeout(() => c.remove(), 600);
    };

    /* ---------- maquete ---------- */
    async function ligar() {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return pronto();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        try {
            const { criarEstadio } = await import('./estadio-3d.js?v=20261220d');
            // os letreiros do estádio são desenhados com as letras do site, por isso têm de estar carregadas
            await Promise.all(['Gilroy-Regular', 'Gilroy-Bold'].map(f => document.fonts.load(`20px ${f}`).catch(() => 0)));
            estadio = criarEstadio(tela, { etiquetas: $$('[data-etiqueta]'), reduzido });
        } catch (err) {
            console.error('estadio.js: maquete indisponível', err);
            return pronto();
        }
        tour.classList.remove('sem-3d');
        pintarMapa();
        seguir();
        new IntersectionObserver(([e]) => estadio.andar(e.isIntersecting && !document.hidden)).observe(palco);
        document.addEventListener('visibilitychange', () => estadio.andar(!document.hidden && palco.getBoundingClientRect().bottom > 0));
        tela.addEventListener('webglcontextlost', () => { estadio.andar(false); tour.classList.add('sem-3d'); });
        ligarSom();
        pronto();
        window.estadio = estadio;
    }

    // cada secção tem um tempo parada e um tempo de viagem até à seguinte
    const PARADA = .36, LONAS = 4, SOM = 6, IDENTIDADE = 7, EDIFICIO = 9, CABINES = 10;
    function seguir() {
        if (!estadio) return;
        const topo = parseFloat(getComputedStyle(palco).top) || 0, alto = passos[0].offsetHeight;
        // a secção das lonas é mais comprida: enquanto se desce por ela, a câmara dá a volta ao campo
        const andado = topo - tour.getBoundingClientRect().top, extra = n => passos[n].offsetHeight - alto;
        // cinco secções são mais compridas: a volta às lonas, da bancada à cabine de som, das bandeiras ao brasão, do edifício ao arraial e das cabines ao DAE
        const encurta = (a, n) => { const fixo = (n + .18) * alto; return a < fixo ? a : Math.max(fixo, a - extra(n)); };
        const semLonas = encurta(andado, LONAS), semSom = encurta(semLonas, SOM), semId = encurta(semSom, IDENTIDADE), semEd = encurta(semId, EDIFICIO), q = limita(encurta(semEd, CABINES) / alto, 0, passos.length - 1);
        estadio.ronda((andado - (LONAS + .1) * alto) / (extra(LONAS) + .3 * alto));
        estadio.som(limita(((semLonas - (SOM + .1) * alto) / (extra(SOM) + .2 * alto) - .2) / .4)); // a bancada com o Wi-Fi e depois a cabine
        const f = (semSom - (IDENTIDADE + .1) * alto) / (extra(IDENTIDADE) + .2 * alto);
        estadio.porta(limita((f - .3) / .36)); // primeiro as bandeiras, depois o brasão
        const ar = limita(((semId - (EDIFICIO + .1) * alto) / (extra(EDIFICIO) + .2 * alto) - .2) / .4); // primeiro o edifício, depois o arraial
        estadio.arraial(ar);
        passos[EDIFICIO].classList.toggle('no-atrio', ar > .45); passos[EDIFICIO].classList.toggle('a-mudar', ar > .1 && ar < .75); // um texto por vista: o primeiro sai antes de a câmara andar e o segundo só entra quando ela chega
        const d = limita(((semEd - (CABINES + .1) * alto) / (extra(CABINES) + .2 * alto) - .2) / .4); // primeiro as portas, depois o DAE no átrio
        estadio.atrio(d);
        passos[CABINES].classList.toggle('no-atrio', d > .45); passos[CABINES].classList.toggle('a-mudar', d > .1 && d < .75);
        const i = Math.floor(q), p = i + limita((q - i - PARADA) / (1 - PARADA));
        estadio.ir(p);
        passos.forEach((s, n) => {
            const longe = Math.abs(p - n), v = limita(1.5 - longe * 4);
            s.firstElementChild.style.opacity = v;
            s.firstElementChild.style.transform = reduzido ? '' : `translateY(${(limita(n - p, -1, 1) * 60).toFixed(1)}px)`;
            s.firstElementChild.style.visibility = v ? 'visible' : 'hidden';
        });
        palco.style.setProperty('--avanco', p / (passos.length - 1));
        const perto = Math.round(p);
        if (perto !== atual) entrar(perto);
    }
    function entrar(n) {
        atual = n;
        $$('#est-mapa button').forEach((b, i) => i === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
        palco.classList.toggle('com-etiquetas', n === 12);
        palco.classList.toggle('inicio', n === 0);
        palco.classList.toggle('nas-lonas', n === LONAS);
        contar(passos[n].querySelector('[data-conta]'));
        if (n === 11) passear(); else parar();
        if (n !== 13) porLed(true);
        ouvir();
    }
    /* ---------- som: música e público, só se a pessoa quiser ---------- */
    let som = null;
    // [música, público] em cada parte: o jogo corre na entrada, nas vistas de cima e no fim
    const AMBIENTE = { 0: [.8, 1], 1: [.65, .6], 2: [.6, .4], 5: [.7, .5], 6: [1, .5], 7: [.8, .4], 9: [.9, .9], 13: [.8, 1] };
    const ouvir = () => som?.ambiente(...(AMBIENTE[atual] || [.5, .12]));
    function ligarSom() {
        const b = $('#est-som');
        b.addEventListener('click', async () => {
            const sim = b.getAttribute('aria-pressed') !== 'true';
            b.setAttribute('aria-pressed', sim);
            b.lastElementChild.textContent = sim ? 'Desligar o som' : 'Ligar o som';
            const { criarSom } = await import('./estadio-som.js?v=20261220d');
            som ||= criarSom();
            som.ligar(b.getAttribute('aria-pressed') === 'true');
            ouvir();
        });
        // cala-se fora da visita e quando se muda de separador
        let longe = false;
        const ver = () => som?.pausa(longe || document.hidden);
        new IntersectionObserver(([e]) => { longe = !e.isIntersecting; ver(); }).observe(palco);
        document.addEventListener('visibilitychange', ver);
    }
    addEventListener('scroll', seguir, { passive: true });
    addEventListener('resize', seguir);

    function pintarMapa() {
        $('#est-mapa').innerHTML = passos.map((s, i) => `<button type="button" data-ir="${i}"><span>${s.dataset.nome}</span></button>`).join('');
        $('#est-mapa').addEventListener('click', e => {
            const b = e.target.closest('[data-ir]');
            if (!b) return;
            const topo = parseFloat(getComputedStyle(palco).top) || 0;
            scrollTo({ top: tour.getBoundingClientRect().top + scrollY - topo + passos[0].offsetHeight * (+b.dataset.ir + .06) + [LONAS, SOM, IDENTIDADE, EDIFICIO, CABINES].reduce((h, n) => h + (+b.dataset.ir > n ? passos[n].offsetHeight - passos[0].offsetHeight : 0), 0), behavior: reduzido ? 'instant' : 'smooth' });
        });
    }

    // arrastar de lado roda; para cima e para baixo continua a ser scroll. Com as opções abertas, dois dedos ampliam e um toque aproxima a lona
    const dedos = new Map(), afastamento = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const aberto = () => palco.classList.contains('a-ver');
    let x0 = null, toque = null, abertos = 0;
    tour.addEventListener('pointerdown', e => {
        if (!estadio || e.target.closest('button, a, .est-salas')) return;
        dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        x0 = e.clientX;
        toque = dedos.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
        if (dedos.size === 2) abertos = afastamento();
    });
    addEventListener('pointermove', e => {
        if (!estadio) return;
        if (dedos.has(e.pointerId)) dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (dedos.size === 2) {
            const d = afastamento();
            if (aberto() && abertos) estadio.ampliar(d / abertos);
            abertos = d;
            return;
        }
        if (x0 !== null) {
            if (toque && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 7) toque = null;
            if (toque) return;
            estadio.rodar((x0 - e.clientX) * (atual === LONAS ? -.003 : .0045));
            x0 = e.clientX;
            palco.classList.add('rodou');
        } else if (e.pointerType === 'mouse' && !reduzido && palco.getBoundingClientRect().bottom > 0) estadio.rato(e.clientX / innerWidth - .5, .5 - e.clientY / innerHeight);
    });
    ['pointerup', 'pointercancel'].forEach(t => addEventListener(t, e => {
        if (!dedos.delete(e.pointerId)) return;
        if (t === 'pointerup' && toque && atual === LONAS && aberto() && e.timeStamp - toque.t < 450) estadio.tocar(e.clientX, e.clientY);
        x0 = toque = null;
    }));
    // beliscar no trackpad, ou Ctrl e roda do rato
    tour.addEventListener('wheel', e => { if (!e.ctrlKey || !aberto() || !estadio) return; e.preventDefault(); estadio.ampliar(Math.exp(-e.deltaY * .01)); }, { passive: false });

    /* ---------- ícone que aparece quando se para, e abre as opções ---------- */
    const abrir = $('#est-abrir'), opcoes = $('#est-opcoes');
    let parou = 0, yAntes = scrollY;
    function mostrarOpcoes(sim) {
        palco.classList.toggle('a-ver', sim);
        abrir.setAttribute('aria-expanded', sim);
        abrir.setAttribute('aria-label', sim ? 'Fechar as opções' : 'Rodar e ampliar');
    }
    const descansar = () => { clearTimeout(parou); parou = setTimeout(() => palco.classList.add('parado'), 450); };
    addEventListener('scroll', () => {
        if (Math.abs(scrollY - yAntes) > 2) { palco.classList.remove('parado'); if (aberto()) mostrarOpcoes(false); }
        yAntes = scrollY;
        descansar();
    }, { passive: true });
    descansar();
    abrir.addEventListener('click', () => mostrarOpcoes(!aberto()));
    addEventListener('keydown', e => { if (e.key === 'Escape' && aberto()) { mostrarOpcoes(false); abrir.focus(); } });
    opcoes.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b || !estadio) return;
        if (b.dataset.lado) estadio.vizinha(+b.dataset.lado);
        else if (b.dataset.roda) estadio.rodar(+b.dataset.roda * (atual === LONAS ? -.5 : .4));
        else estadio.ampliar(+b.dataset.amplia);
    });
    tour.addEventListener('dragstart', e => e.preventDefault());

    /* ---------- salas ---------- */
    const botoes = $$('.est-passo .est-salas button'), frase = $('#est-sala');
    let relogio = null;
    function sala(i) {
        botoes.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
        frase.textContent = botoes[i].dataset.texto;
        $('#est-contactos').hidden = !('contactos' in botoes[i].dataset); // a Cozinha pode ser alugada
        estadio?.sala(i);
    }
    // mostra-as uma a uma, até a pessoa escolher
    function passear() {
        if (passear.escolheu || relogio) return;
        let i = 0;
        sala(0);
        if (!reduzido) relogio = setInterval(() => sala(i = (i + 1) % botoes.length), 3200);
    }
    function parar() { clearInterval(relogio); relogio = null; }
    botoes.forEach((b, i) => b.addEventListener('click', () => { passear.escolheu = true; parar(); sala(i); }));

    /* ---------- próximos anos: fora do scroll, só quando se carrega ---------- */
    const futuro = $('#est-futuro'), anos = $('#est-anos'), escolhas = $$('#est-anos .est-salas button');
    let yFuturo = null;
    function ano(i) {
        escolhas.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
        $('#est-ano').textContent = escolhas[i].dataset.texto;
        estadio?.futuro(i);
    }
    function abrirFuturo(sim) {
        if (sim === !anos.hidden) return;
        if (sim) abrirParque(false);
        anos.hidden = !sim;
        futuro.setAttribute('aria-expanded', sim);
        tour.classList.toggle('no-futuro', sim);
        yFuturo = sim ? scrollY : null;
        if (sim) { mostrarOpcoes(false); ano(0); } else estadio?.futuro(-1);
    }
    /* estacionamento: da estrada até ao portão, que abre para se ver o parque */
    const parque = $('#est-parque'), estaciona = $('#est-estaciona');
    function abrirParque(sim) {
        if (sim === !estaciona.hidden) return;
        if (sim) abrirFuturo(false);
        estaciona.hidden = !sim;
        parque.setAttribute('aria-expanded', sim);
        tour.classList.toggle('no-futuro', sim);
        yFuturo = sim ? scrollY : null;
        if (sim) mostrarOpcoes(false);
        estadio?.futuro(sim ? 9 : -1);
    }
    parque.addEventListener('click', () => abrirParque(estaciona.hidden));
    $('#est-sair').addEventListener('click', () => { abrirParque(false); parque.focus({ preventScroll: true }); });
    futuro.addEventListener('click', () => abrirFuturo(anos.hidden));
    $('#est-voltar').addEventListener('click', () => { abrirFuturo(false); futuro.focus({ preventScroll: true }); });
    escolhas.forEach((b, i) => b.addEventListener('click', () => ano(i)));
    addEventListener('keydown', e => { if (e.key === 'Escape') { abrirFuturo(false); abrirParque(false); } });
    addEventListener('scroll', () => { if (yFuturo !== null && Math.abs(scrollY - yFuturo) > 140) { abrirFuturo(false); abrirParque(false); } }, { passive: true }); // quem continua a descer volta ao passeio

    /* ---------- no telemóvel, as escolhas são uma doca: uma fila só, com a escolhida maior e ao centro; ao passar o dedo, crescem as que vão ao meio ---------- */
    const estreito = matchMedia('(max-width: 767.98px)');
    $$('.est-salas').forEach(doca => {
        const bs = $$('button', doca); let pede = 0;
        const onda = () => {
            pede = 0;
            const meio = doca.scrollLeft + doca.clientWidth / 2;
            bs.forEach(b => b.style.setProperty('--perto', estreito.matches ? limita(1 - Math.abs(b.offsetLeft + b.offsetWidth / 2 - meio) / 130).toFixed(2) : 0));
        };
        const centrar = suave => { const b = bs.find(q => q.getAttribute('aria-pressed') === 'true'); if (b && estreito.matches) doca.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - doca.clientWidth / 2, behavior: suave && !reduzido ? 'smooth' : 'instant' }); pede ||= requestAnimationFrame(onda); };
        doca.addEventListener('scroll', () => { pede ||= requestAnimationFrame(onda); }, { passive: true });
        new MutationObserver(() => centrar(true)).observe(doca, { subtree: true, attributeFilter: ['aria-pressed'] });
        new ResizeObserver(() => centrar(false)).observe(doca);
    });

    /* ---------- luz antiga e LED ---------- */
    function porLed(sim) {
        $$('[data-led]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.led === '1') === sim));
        estadio?.led(sim);
    }
    $$('[data-led]').forEach(b => b.addEventListener('click', () => porLed(b.dataset.led === '1')));

    /* ---------- números a contar ---------- */
    function contar(el) {
        if (!el || el.dataset.feito || reduzido) return;
        el.dataset.feito = 1;
        const fim = +el.dataset.conta, t0 = performance.now();
        (function passo(t) {
            const k = limita((t - t0) / 1300), v = Math.round(fim * (1 - Math.pow(1 - k, 4)));
            el.textContent = v >= 1000 ? `${Math.floor(v / 1000)} ${String(v % 1000).padStart(3, '0')}` : v;
            if (k < 1) requestAnimationFrame(passo);
        })(t0);
    }

    /* ---------- obras ---------- */
    const linha = $('#est-linha'), obras = $$('.est-obra');
    linha.classList.add('animada');
    function desenharLinha() {
        const r = linha.getBoundingClientRect(), meio = innerHeight * .6, deitada = matchMedia('(min-width: 992px)').matches;
        const k = deitada ? limita((innerHeight * .78 - r.top) / (innerHeight * .42)) : limita((meio - r.top) / r.height);
        linha.style.setProperty('--feito', k);
        obras.forEach((o, i) => o.classList.toggle('vista', deitada ? k > i / obras.length + .04 : k * r.height > o.offsetTop - 10));
    }
    addEventListener('scroll', desenharLinha, { passive: true });
    addEventListener('resize', desenharLinha);
    desenharLinha();

    $('#est-google button').addEventListener('click', e => {
        const q = document.createElement('iframe');
        q.title = 'Mapa do estádio do GRC Canicense';
        q.allowFullscreen = true;
        q.referrerPolicy = 'strict-origin-when-cross-origin';
        q.src = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d5243.990024057787!2d-16.838580423100872!3d32.66070168991918!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0xc6061df520e7be7%3A0xec6a805f7cf06bac!2sEst%C3%A1dio%20do%20G.R.%20Cruzado%20Canicense!5e1!3m2!1spt-PT!2spt!4v1796302645209!5m2!1spt-PT!2spt';
        e.target.replaceWith(q);
    });

    ligar();
})();
