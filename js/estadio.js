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
            const { criarEstadio } = await import('./estadio-3d.js?v=20261217y');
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
    const PARADA = .36, LONAS = 4;
    function seguir() {
        if (!estadio) return;
        const topo = parseFloat(getComputedStyle(palco).top) || 0, alto = passos[0].offsetHeight;
        // a secção das lonas é mais comprida: enquanto se desce por ela, a câmara dá a volta ao campo
        const andado = topo - tour.getBoundingClientRect().top, fixo = (LONAS + .18) * alto, extra = passos[LONAS].offsetHeight - alto;
        const q = limita((andado < fixo ? andado : Math.max(fixo, andado - extra)) / alto, 0, passos.length - 1);
        estadio.ronda((andado - (LONAS - .12) * alto) / (extra + .62 * alto));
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
        palco.classList.toggle('com-etiquetas', n === 11);
        palco.classList.toggle('inicio', n === 0);
        contar(passos[n].querySelector('[data-conta]'));
        if (n === 10) passear(); else parar();
        if (n !== 12) porLed(true);
        ouvir();
    }
    /* ---------- som: música e público, só se a pessoa quiser ---------- */
    let som = null;
    // [música, público] em cada parte: o jogo corre na entrada, nas vistas de cima e no fim
    const AMBIENTE = { 0: [.8, 1], 1: [.65, .6], 2: [.6, .4], 5: [.7, .5], 6: [1, .5], 8: [.9, .9], 12: [.8, 1] };
    const ouvir = () => som?.ambiente(...(AMBIENTE[atual] || [.5, .12]));
    function ligarSom() {
        const b = $('#est-som');
        b.addEventListener('click', async () => {
            const sim = b.getAttribute('aria-pressed') !== 'true';
            b.setAttribute('aria-pressed', sim);
            b.lastElementChild.textContent = sim ? 'Desligar o som' : 'Ligar o som';
            const { criarSom } = await import('./estadio-som.js?v=20261217y');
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
            scrollTo({ top: tour.getBoundingClientRect().top + scrollY - topo + passos[0].offsetHeight * (+b.dataset.ir + .06) + (+b.dataset.ir > LONAS ? passos[LONAS].offsetHeight - passos[0].offsetHeight : 0), behavior: reduzido ? 'instant' : 'smooth' });
        });
    }

    // arrastar de lado roda a maquete; para cima e para baixo continua a ser scroll
    let x0 = null;
    tour.addEventListener('pointerdown', e => { if (!e.target.closest('button, a')) x0 = e.clientX; });
    addEventListener('pointermove', e => {
        if (!estadio) return;
        if (x0 !== null) { estadio.rodar((x0 - e.clientX) * .0045); x0 = e.clientX; palco.classList.add('rodou'); }
        else if (e.pointerType === 'mouse' && !reduzido && palco.getBoundingClientRect().bottom > 0) estadio.rato(e.clientX / innerWidth - .5, .5 - e.clientY / innerHeight);
    });
    ['pointerup', 'pointercancel'].forEach(t => addEventListener(t, () => { x0 = null; }));
    tour.addEventListener('dragstart', e => e.preventDefault());

    /* ---------- salas ---------- */
    const botoes = $$('.est-salas button'), frase = $('#est-sala');
    let relogio = null;
    function sala(i) {
        botoes.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
        frase.textContent = botoes[i].dataset.texto;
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
