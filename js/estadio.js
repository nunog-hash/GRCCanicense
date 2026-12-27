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
    const rodape = $('#footer'), medirRodape = () => { // se o rodapé muda de altura a meio da visita, fica-se no mesmo sítio do passeio
        const n = passos.findIndex(p => { const r = p.getBoundingClientRect(); return r.top <= 70 && r.bottom > 70; }), r0 = passos[n]?.getBoundingClientRect(), k = r0 ? (70 - r0.top) / r0.height : 0;
        $('.est').style.setProperty('--fundo', rodape.offsetHeight + 'px');
        if (n > 0) { const r1 = passos[n].getBoundingClientRect(), d = r1.top + k * r1.height - 70; if (Math.abs(d) > 1) scrollTo({ top: scrollY + d, behavior: 'instant' }); }
    };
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
            const { criarEstadio } = await import('./estadio-3d.js?v=20261227a');
            // os letreiros do estádio são desenhados com as letras do site, por isso têm de estar carregadas
            await Promise.all(['Gilroy-Regular', 'Gilroy-Bold'].map(f => document.fonts.load(`20px ${f}`).catch(() => 0)));
            estadio = criarEstadio(tela, { etiquetas: $$('[data-etiqueta]'), reduzido });
        } catch (err) {
            console.error('estadio.js: maquete indisponível', err);
            return pronto();
        }
        tour.classList.remove('sem-3d');
        pintarMapa(); mostrarDentro(false);
        seguir();
        new IntersectionObserver(([e]) => estadio.andar(e.isIntersecting && !document.hidden)).observe(palco);
        document.addEventListener('visibilitychange', () => estadio.andar(!document.hidden && palco.getBoundingClientRect().bottom > 0));
        tela.addEventListener('webglcontextlost', () => { estadio.andar(false); tour.classList.add('sem-3d'); });
        ligarSom();
        pronto();
        comecarPasseio();
        window.estadio = estadio;
        import('./paragens.js?v=20261227a').then(m => m.ligarParagens(tour, estadio)).catch(e => console.warn('paragens', e)); // carregar numa paragem de autocarro mostra os horários
    }

    // cada secção tem um tempo parada e um tempo de viagem até à seguinte
    let dentroVisivel = false; // a secção «Por dentro» só existe quando se carrega no botão
    const PARADA = .36, LONAS = 4, SOM = 6, IDENTIDADE = 7, CABINES = 10;
    function seguir() {
        if (!estadio) return;
        const topo = parseFloat(getComputedStyle(palco).top) || 0, alto = passos[0].offsetHeight;
        // a secção das lonas é mais comprida: enquanto se desce por ela, a câmara dá a volta ao campo
        const andado = topo - tour.getBoundingClientRect().top, extra = n => passos[n].offsetHeight - alto;
        // três secções são mais compridas: a volta às lonas, da bancada à cabine de som e das bandeiras ao brasão
        const encurta = (a, n) => { const fixo = (n + .18) * alto; return a < fixo ? a : Math.max(fixo, a - extra(n)); };
        const semLonas = encurta(andado, LONAS), semSom = encurta(semLonas, SOM), semId = encurta(semSom, IDENTIDADE), q0 = limita(encurta(semId, CABINES) / alto, 0, passos.length - 1), q = !dentroVisivel && q0 >= 11 ? q0 + 1 : q0; // sem o botão, «Por dentro» não está no tour: das cabines passa-se logo ao relvado
        if (dentroVisivel && (q0 >= 12 || q0 <= 10) && !dentroAberto()) { const h = passos[11].offsetHeight; esconderDentro(); if (q0 >= 12) scrollBy({ top: -h, behavior: 'instant' }); return; }
        estadio.cabines?.(limita((semId - (CABINES + .12) * alto) / (extra(CABINES) + .06 * alto))); // nas cinco cabines, a câmara passa da 7 à 1
        estadio.ronda((andado - (LONAS + .1) * alto) / (extra(LONAS) + .3 * alto));
        estadio.som(limita(((semLonas - (SOM + .1) * alto) / (extra(SOM) + .2 * alto) - .2) / .4)); // a bancada com o Wi-Fi e depois a cabine
        const f = (semSom - (IDENTIDADE + .1) * alto) / (extra(IDENTIDADE) + .2 * alto);
        estadio.porta(limita((f - .3) / .36)); // primeiro as bandeiras, depois o brasão
        const i = Math.floor(q), fica = i === 0 ? .03 : [LONAS, SOM, IDENTIDADE, CABINES, 11].includes(i) ? PARADA : Math.min(PARADA, 260 / alto), /* num ecrã grande a paragem não cresce com ele: com a roda do rato parecia preso. Na entrada, mexe logo ao primeiro toque */ p = i + limita((q - i - fica) / (1 - fica));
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
    const dentroAberto = () => $('#est-dentro')?.getAttribute('aria-pressed') === 'true';
    function mostrarDentro(sim) { dentroVisivel = sim; passos[11].hidden = !sim; const m = $('#est-mapa [data-ir="11"]'); if (m) m.hidden = !sim; estadio?.dentroNoTour?.(sim); }
    function esconderDentro() { mostrarDentro(false); }
    function entrar(n) {
        atual = n;
        $$('#est-mapa button').forEach((b, i) => i === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
        palco.classList.toggle('com-etiquetas', n === 12);
        palco.classList.toggle('inicio', n === 0);
        palco.classList.toggle('nas-lonas', n === LONAS); if (n !== LONAS) estadio?.campo?.(false);
        contar(passos[n].querySelector('[data-conta]'));
        if (n !== 11) passear.escolheu = false;
        if (dentroVisivel && (n === 11 || Math.abs(n - 11) === 1)) passear();
        tema();
        if (n !== 13) porLed(true);
        ouvir();
    }
    /* ---------- som: música e público, só se a pessoa quiser ---------- */
    let som = null;
    // [música, público] em cada parte: o jogo corre na entrada, nas vistas de cima e no fim
    const AMBIENTE = { 0: [.8, 1], 1: [.65, .6], 2: [.6, .4], 5: [.7, .5], 6: [1, .5], 7: [.8, .4], 9: [.9, .9], 13: [.8, 1] };
    const ouvir = () => som?.ambiente(...(AMBIENTE[atual] || [.5, .12]));
    function ligarSom() {
        const b = $('#est-som'); let fecha = 0;
        // com o som ligado, o botão fica só no ícone: um toque mostra «Desligar o som», outro desliga; sem toque, volta a recolher
        b.addEventListener('click', e => { clearTimeout(fecha); if (b.getAttribute('aria-pressed') === 'true' && !b.classList.contains('mostra')) { e.stopImmediatePropagation(); b.classList.add('mostra'); fecha = setTimeout(() => b.classList.remove('mostra'), 2600); return; } b.classList.remove('mostra'); b.classList.add('curto'); }, true);
        b.addEventListener('click', async () => {
            const sim = b.getAttribute('aria-pressed') !== 'true';
            b.setAttribute('aria-pressed', sim);
            b.lastElementChild.textContent = sim ? 'Desligar o som' : 'Ligar o som';
            const { criarSom } = await import('./estadio-som.js?v=20261227a');
            som ||= criarSom();
            tema();
            som.ligar(b.getAttribute('aria-pressed') === 'true');
            ouvir();
            if (sim && !anos.hidden && escolhas[6].getAttribute('aria-pressed') === 'true') festejarGolo(600);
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
            const topo = parseFloat(getComputedStyle(palco).top) || 0, vai = +b.dataset.ir, livres = [0, 1, 2, 3, 4, 12, 13]; // vistas de fora: entre elas a câmara pode ir a direito
            const direto = estadio && !reduzido && anos.hidden && estaciona.hidden && Math.abs(vai - atual) > 1 && livres.includes(vai) && livres.includes(atual);
            if (direto) estadio.saltar(vai);
            scrollTo({ top: tour.getBoundingClientRect().top + scrollY - topo + passos[0].offsetHeight * (+b.dataset.ir - (!dentroVisivel && +b.dataset.ir > 11 ? 1 : 0) + (+b.dataset.ir ? .06 : 0)) + [LONAS, SOM, IDENTIDADE, CABINES].reduce((h, n) => h + (+b.dataset.ir > n ? passos[n].offsetHeight - passos[0].offsetHeight : 0), 0), behavior: reduzido || direto ? 'instant' : 'smooth' });
        });
    }

    // placas na parede do parque: ao passar o rato (ou com um toque), aparece quem é e o botão para a página
    const placa = $('#est-placa'), PLACAS = [['Parceiro na formação até Sub-13', 'Facebook da escola', 'https://www.facebook.com/efbmadeira/'], ['Associação Madeirense de Bilhar', 'Ir para a página da associação', 'https://www.ambilhar.com/']];
    let largar = 0;
    function verPlaca(x, y) {
        const q = estadio.placa(x, y);
        tour.style.cursor = q ? 'pointer' : '';
        if (!q) { if (!placa.hidden && !largar) largar = setTimeout(() => { largar = 0; placa.hidden = true; }, 700); return; }
        clearTimeout(largar); largar = 0;
        const [t, b, l] = PLACAS[q.n], r = palco.getBoundingClientRect();
        placa.querySelector('p').textContent = t; placa.querySelector('span').textContent = b; placa.querySelector('a').href = l; placa.hidden = false;
        const w = placa.offsetWidth / 2 + 10, h = placa.offsetHeight + 12, em = q.y - r.top; placa.style.left = Math.min(r.width - w, Math.max(w, q.x - r.left)) + 'px'; placa.style.top = Math.max(h + 70, em - 8) + 'px';
    }
    placa.addEventListener('pointerenter', () => { clearTimeout(largar); largar = 0; });
    placa.addEventListener('pointerleave', () => { largar = setTimeout(() => { largar = 0; placa.hidden = true; }, 500); });
    addEventListener('scroll', () => { placa.hidden = true; }, { passive: true });

    // arrastar de lado roda; para cima e para baixo continua a ser scroll. Com as opções abertas, dois dedos ampliam e um toque aproxima a lona
    const dedos = new Map(), afastamento = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const aberto = () => palco.classList.contains('a-ver');
    let x0 = null, toque = null, abertos = 0;
    let y0 = null;
    const podeAmpliar = () => aberto() || !subBar.hidden || !subBancadas.hidden || !subAcessos.hidden || !estaciona.hidden || !anos.hidden || !!estadio?.imersivo?.() || $('#est-dentro')?.getAttribute('aria-pressed') === 'true' || $('#est-campo [data-campo]')?.getAttribute('aria-pressed') === 'true'; // dentro de qualquer espaço, dois dedos aproximam e afastam
    // só se ouve a roda do rato quando é preciso travá-la: a ouvir sempre, o browser esperava pela maquete antes de andar com a página, e a roda ficava presa
    const GUARDAS = [], guarda = (alvo, faz, quando) => GUARDAS.push({ alvo, faz, quando, posta: false });
    setInterval(() => GUARDAS.forEach(g => { const sim = g.quando(); if (sim === g.posta) return; g.posta = sim; g.alvo[sim ? 'addEventListener' : 'removeEventListener']('wheel', g.faz, { passive: false }); }), 120);
    { /* dentro de uma divisão não se passa para outra: a roda, os dedos e as teclas não mexem a página */ const prende = e => { if (!e.cancelable) return; if (e.touches?.length > 1 ? tour.contains(e.target) && podeAmpliar() : estadio?.imersivo?.() && !e.ctrlKey) e.preventDefault(); }; /* com dois dedos, o telefone não rouba o gesto para andar na página nem para ampliar a página toda */ ['gesturestart', 'gesturechange'].forEach(t => tour.addEventListener(t, e => { if (podeAmpliar()) e.preventDefault(); }, { passive: false })); guarda(window, prende, () => !!estadio?.imersivo?.()); addEventListener('touchmove', prende, { passive: false }); addEventListener('keydown', e => { if (estadio?.imersivo?.() && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'Home', 'End'].includes(e.key)) e.preventDefault(); }); }
    tour.addEventListener('pointerdown', e => {
        if (!estadio || e.target.closest('button, a')) return;
        dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        x0 = e.clientX; y0 = e.clientY;
        toque = dedos.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
        if (dedos.size === 2) { abertos = afastamento(); toque = null; }
    });
    addEventListener('pointermove', e => {
        if (!estadio) return;
        if (e.pointerType === 'mouse' && !e.buttons && x0 !== null) { dedos.clear(); x0 = y0 = toque = null; } // o botão foi largado fora da janela: deixa de rodar
        if (dedos.has(e.pointerId)) dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (dedos.size === 2) {
            const d = afastamento();
            if (podeAmpliar() && abertos) estadio.ampliar(d / abertos);
            abertos = d;
            return;
        }
        if (x0 !== null) {
            if (toque && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 7) toque = null;
            if (toque) return;
            estadio.rodar((x0 - e.clientX) * (atual === LONAS ? -.003 : .0045));
            if (y0 !== null) estadio.inclinar?.((y0 - e.clientY) * .004); y0 = e.clientY;
            x0 = e.clientX;
            palco.classList.add('rodou');
        } else if (e.pointerType === 'mouse') { if (!e.target.closest?.('button, a, .est-placa')) verPlaca(e.clientX, e.clientY); if (!reduzido && palco.getBoundingClientRect().bottom > 0) estadio.rato(e.clientX / innerWidth - .5, .5 - e.clientY / innerHeight); }
    });
    ['pointerup', 'pointercancel'].forEach(t => addEventListener(t, e => {
        if (!dedos.delete(e.pointerId)) return;
        if (t === 'pointerup' && toque && e.pointerType !== 'mouse') verPlaca(e.clientX, e.clientY);
        if (t === 'pointerup' && toque && atual === LONAS && aberto() && e.timeStamp - toque.t < 450) estadio.tocar(e.clientX, e.clientY);
        toque = null; const resta = dedos.size === 1 ? [...dedos.values()][0] : null; x0 = resta ? resta.x : null; y0 = resta ? resta.y : null; // levantado um dedo, o outro continua a rodar sem saltos
    }));
    // beliscar no trackpad, ou Ctrl e roda do rato
    guarda(tour, e => { if (!e.ctrlKey || !podeAmpliar() || !estadio) return; e.preventDefault(); estadio.ampliar(Math.exp(-e.deltaY * .01)); }, () => !!estadio && podeAmpliar());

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
    const botoes = $$('.est-passo .est-salas button'), frase = $('#est-sala'), subBancadas = $('#est-bancadas'), tresBancadas = $$('#est-bancadas [data-bancada]'), sentar = $('#est-bancadas [data-sentar]');
    tresBancadas.forEach(b => b.addEventListener('click', () => { const ja = b.getAttribute('aria-pressed') === 'true'; tresBancadas.forEach(o => o.setAttribute('aria-pressed', o === b && !ja)); estadio?.bancada(ja ? 3 : +b.dataset.bancada); frase.textContent = ja ? botoes.find(o => o.dataset.sala === '11').dataset.texto : b.dataset.texto; sentar.hidden = ja; }));
    sentar.addEventListener('click', () => { const sim = sentar.getAttribute('aria-pressed') !== 'true', b = tresBancadas.find(o => o.getAttribute('aria-pressed') === 'true'); if (b) estadio?.bar(sim, +b.dataset.bancada); }); // sentado na bancada escolhida, a ver tudo à volta
    $('#est-bancadas [data-parar]').addEventListener('click', e => estadio?.parar(e.target.getAttribute('aria-pressed') !== 'true')); // carregar outra vez volta às três
    const subBar = $('#est-bar'), DENTRO = { // de fora, e os sítios onde se entra para a volta de 360 graus
        3: [['Entrada', 'A entrada, com as casas de banho e a porta do bar.'], ['Balcão', 'Ao balcão, com a parede em ripas de madeira e o brasão iluminado.'], ['Sala de jogos', 'Ao fundo, os matraquilhos, o bilhar e a televisão grande.']],
        4: [['Entrada', 'A entrada do museu, com as taças e as camisolas de outros tempos.'], ['Ao fundo', 'O recanto do fundo, com a história do clube.'], ['À volta da taça', 'A Taça da Madeira de 2015/16. Arrasta para andares à volta dela.']],
        5: [['À espera', 'Sentado no banco azul, à espera de ser atendido. Ao lado, o expositor da loja.'], ['Atendimento', 'O balcão onde se recebem sócios, atletas e famílias.']],
        6: [['Churrasqueira', 'A churrasqueira e o fogão, ao lado da bancada.'], ['Mesas', 'As mesas corridas, para festas e convívios.']],
        7: [['Entrada', 'As primeiras mesas, junto à porta do patamar.'], ['Ao fundo', 'As mesas do fundo do salão.']],
        8: [['Lobby', 'O lobby com o emblema e os gabinetes.'], ['Reuniões', 'A sala de reuniões, com os emblemas antigo e atual.']],
        9: [['Por dentro', 'À frente do balcão da Escola do Benfica.']],
        12: [['Junto ao portão', 'À entrada do parque, com as carrinhas do clube.'], ['Ao meio', 'No meio do parque, com as portas da secretaria, da formação e da cozinha.']] };
    let sitiosBar = [];
    const montarDentro = n => { subBar.innerHTML = ''; const L = DENTRO[n]; subBar.hidden = !L; if (!L) return; [['De fora', '', -1], ...L.map((q, k) => [...q, k])].forEach(([nome, texto, k]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.bar = k; b.textContent = nome; if (texto) b.dataset.texto = texto + (/Arrasta/.test(texto) ? '' : ' Arrasta para rodares à tua volta.'); b.setAttribute('aria-pressed', k < 0); b.addEventListener('click', () => estadio?.bar(k >= 0, Math.max(0, k))); subBar.append(b); }); const p = document.createElement('button'); p.type = 'button'; p.className = 'est-parar'; p.dataset.parar = ''; p.hidden = true; p.textContent = 'Parar'; p.setAttribute('aria-pressed', false); p.addEventListener('click', e => estadio?.parar(e.target.getAttribute('aria-pressed') !== 'true')); subBar.append(p); sitiosBar = $$('#est-bar [data-bar]'); };
 subAcessos = $('#est-acessos'), doisAcessos = $$('#est-acessos [data-acesso]');
    const subAndar = $('#est-andar'), botAndar = $$('#est-andar [data-andar]'), marcaAndar = v => botAndar.forEach(o => o.setAttribute('aria-pressed', Math.abs(+o.dataset.andar - v) < .17));
    botAndar.forEach(b => b.addEventListener('click', () => { estadio?.andarTN(+b.dataset.andar); marcaAndar(+b.dataset.andar); })); // no Sector Norte, anda-se: ao fundo do passeio e pela bancada abaixo; no telemóvel, também com os dedos
    tela.addEventListener('andar', e => marcaAndar(e.detail));
    doisAcessos.forEach(b => b.addEventListener('click', () => { if (subAndar) { subAndar.hidden = true; marcaAndar(0); } /* sem botões: anda-se com os dedos, como no Topo Poente */ const ja = b.getAttribute('aria-pressed') === 'true'; doisAcessos.forEach(o => { o.setAttribute('aria-pressed', o === b && !ja); o.hidden = !ja && o !== b; }); /* só se mostra o acesso escolhido */ estadio?.acesso(ja ? -1 : +b.dataset.acesso); $('#est-ano').textContent = ja ? escolhas[9].dataset.texto : b.dataset.texto; porParar(subAcessos, !ja, true); })); // carregar outra vez volta à obra toda
    const porParar = (sub, ver, roda) => { const b = sub.querySelector('[data-parar]'); if (!b) return; b.hidden = !ver || reduzido; b.setAttribute('aria-pressed', !roda); b.textContent = roda ? 'Parar' : 'Rodar'; };
    [subAcessos].forEach(s => s.querySelector('[data-parar]').addEventListener('click', e => estadio?.parar(e.target.getAttribute('aria-pressed') !== 'true')));
    tela.addEventListener('volta', ({ detail: { bar, roda, rodaA } }) => { // também se entra a ampliar e se sai a afastar
        sitiosBar.forEach(b => { const sim = +b.dataset.bar === bar; if (sim && b.getAttribute('aria-pressed') !== 'true' && !subBar.hidden) frase.textContent = b.dataset.texto || botoes.find(o => o.getAttribute('aria-pressed') === 'true')?.dataset.texto || ''; b.setAttribute('aria-pressed', sim); });
        porParar(subBar, bar >= 0, roda); if (!subBancadas.hidden) { sentar.setAttribute('aria-pressed', bar >= 0); sentar.textContent = bar >= 0 ? 'Levantar' : 'Sentar'; porParar(subBancadas, bar >= 0, roda); } porParar(subAcessos, doisAcessos.some(b => b.getAttribute('aria-pressed') === 'true'), rodaA);
    });
    const q0 = () => botoes.find(o => o.getAttribute('aria-pressed') === 'true')?.dataset.sala;
    tela.addEventListener('dblclick', () => { if (atual === 11 && !subBar.hidden) estadio?.bar(true, +q0() === 3 ? 1 : 0); else if (atual === 11 && !subBancadas.hidden && !sentar.hidden) sentar.click(); });

    { // parceiros: ver todas as lonas do meio do relvado, a rodar
        const b = $('#est-campo [data-campo]'), p = $('#est-campo [data-parar]');
        b.addEventListener('click', () => estadio?.campo(b.getAttribute('aria-pressed') !== 'true'));
        p.addEventListener('click', () => estadio?.parar(p.getAttribute('aria-pressed') !== 'true'));
        tela.addEventListener('campo', ({ detail: { sim, roda } }) => { b.setAttribute('aria-pressed', sim); b.textContent = sim ? 'Tour' : 'Ver 360° no campo'; p.hidden = !sim || reduzido; p.setAttribute('aria-pressed', !roda); p.textContent = roda ? 'Parar' : 'Rodar'; });
    }
    function sala(i) {
        botoes.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
        frase.textContent = botoes[i].dataset.texto;
        $('#est-contactos').hidden = !('contactos' in botoes[i].dataset); // a Cozinha pode ser alugada
        const L = $('#est-liga'), q = botoes[i].dataset; L.hidden = !q.liga; if (q.liga) { L.href = q.liga; L.querySelector('span').textContent = q.rotulo; }
        montarDentro(+q.sala); estadio?.bar(false); escolhida(botoes[i].textContent);
        subBancadas.hidden = +q.sala !== 11; tresBancadas.forEach(b => b.setAttribute('aria-pressed', false)); sentar.hidden = true; sentar.textContent = 'Sentar'; sentar.setAttribute('aria-pressed', false); estadio?.bancada(3);
        estadio?.sala(+q.sala);
    }
    // no passeio vê-se o piso todo, por cima; só entra num espaço quem o escolhe
    function passear() {
        if (passear.escolheu) return;
        botoes.forEach(b => b.setAttribute('aria-pressed', false));
        frase.textContent = 'Escolhe um espaço para o ver por dentro.';
        $('#est-contactos').hidden = $('#est-liga').hidden = true;
        subBancadas.hidden = subBar.hidden = true;
        estadio?.sala(-1); escolhida(null);
    }
    // no computador: escolhido um espaço, as outras opções saem, o título passa a ser o espaço e há um botão para voltar à escolha
    function escolhida(nome) { const s9 = passos[11], h = s9.querySelector('h2'); s9.classList.remove('troca'); void s9.offsetWidth; s9.classList.add('troca'); s9.classList.toggle('escolhida', !!nome); h.textContent = nome && matchMedia('(min-width: 768px)').matches ? nome : 'Por dentro'; }
    $('#est-voltar-salas')?.addEventListener('click', () => { passear.escolheu = false; tresBancadas.forEach(b => b.setAttribute('aria-pressed', false)); estadio?.bancada(3); estadio?.bar(false); passear(); tema(); });
    botoes.forEach((b, i) => b.addEventListener('click', () => {
        passear.escolheu = true; sala(i); tema();
        const topo = parseFloat(getComputedStyle(palco).top) || 0, d = passos[11].getBoundingClientRect().top - topo, alto = passos[0].offsetHeight; // a ver um espaço, a página assenta nesta secção
        if (d > 0 || d < -.34 * alto) scrollTo({ top: scrollY + d + .06 * alto, behavior: reduzido ? 'instant' : 'smooth' });
    }));
    const tema = () => som?.tema(passear.escolheu || $('#est-campo [data-campo]').getAttribute('aria-pressed') === 'true' || !anos.hidden); // música própria para quem escolhe ver ao detalhe

    // as escolhas numa só fila que desliza para o lado; a escolhida fica sempre ao meio
    $$('.est-salas').forEach(fila => {
        const caixa = document.createElement('div'); caixa.className = 'est-fila'; fila.replaceWith(caixa); caixa.append(fila);
        [['antes', 'Ver as anteriores', 'M15 5l-7 7 7 7', -1], ['depois', 'Ver as seguintes', 'M9 5l7 7-7 7', 1]].forEach(([classe, nome, d, k]) => { const b = document.createElement('button'); b.type = 'button'; b.className = `est-seta ${classe}`; b.setAttribute('aria-label', nome); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; b.addEventListener('click', () => fila.scrollBy({ left: k * fila.clientWidth * .7, behavior: reduzido ? 'instant' : 'smooth' })); caixa.append(b); });
        const ver = () => { const resto = fila.scrollWidth - fila.clientWidth; caixa.classList.toggle('ha-antes', fila.scrollLeft > 4); caixa.classList.toggle('ha-depois', fila.scrollLeft < resto - 4); };
        const aoMeio = () => { const b = fila.querySelector('[aria-pressed=true]'); if (b) fila.scrollTo({ left: b.offsetLeft - (fila.clientWidth - b.offsetWidth) / 2, behavior: reduzido ? 'instant' : 'smooth' }); };
        { // no telemóvel as escolhas ficam numa barra em baixo: carrega-se, sobem todas, escolhe-se uma e voltam a descer
            const barra = document.createElement('button'); barra.type = 'button'; barra.className = 'est-escolha'; barra.setAttribute('aria-expanded', false); const nome = () => { const b = fila.querySelector('[aria-pressed=true]'); barra.innerHTML = `<span>${b ? b.textContent : fila.getAttribute('aria-label')}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>`; }; nome(); caixa.prepend(barra);
            const abrirF = sim => { caixa.classList.toggle('aberta', sim); barra.setAttribute('aria-expanded', sim); }; barra.addEventListener('click', () => abrirF(!caixa.classList.contains('aberta'))); fila.addEventListener('click', e => { if (e.target.closest('button')) abrirF(false); }); addEventListener('pointerdown', e => { if (!caixa.contains(e.target)) abrirF(false); }, { capture: true });
            new MutationObserver(nome).observe(fila, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
        }
        fila.addEventListener('scroll', ver, { passive: true }); new ResizeObserver(ver).observe(fila); new MutationObserver(aoMeio).observe(fila, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] }); ver();
    });

    // no telemóvel a descrição fica em poucas linhas, a deslizar; carregando, sobe e mostra-se toda
    ['#est-sala', '#est-ano'].forEach(q => { const t = $(q); t?.addEventListener('click', () => t.classList.toggle('aberto')); new MutationObserver(() => t.classList.remove('aberto')).observe(t, { childList: true, characterData: true, subtree: true }); });

    /* ---------- próximos anos: fora do scroll, só quando se carrega ---------- */
    $('#est-dentro')?.addEventListener('click', () => { // por dentro: a página passa logo para a secção, sem andar por ela; a câmara vai ao brasão junto à Central e depois roda a 360 graus à porta do átrio, virada para o campo; o menu dos espaços fica à mão
        if (!anos.hidden) futuro.click(); if (!estaciona.hidden) $('#est-parque')?.click();
        const b = $('#est-dentro'); if (b.getAttribute('aria-pressed') === 'true') { estadio?.entrada(false); return; }
        mostrarDentro(true); const topo = parseFloat(getComputedStyle(palco).top) || 0; estadio?.saltar(11); estadio?.entrada(true, 11);
        scrollTo({ top: tour.getBoundingClientRect().top + scrollY - topo + passos[0].offsetHeight * 11.06 + [LONAS, SOM, IDENTIDADE, CABINES].reduce((h, n) => h + (11 > n ? passos[n].offsetHeight - passos[0].offsetHeight : 0), 0), behavior: 'instant' });
    });
    document.addEventListener('click', e => { if (e.target.closest('.est-passo [data-sala]')) estadio?.entrada(false); });
    document.addEventListener('click', e => { const b = e.target.closest('.est-som'); if (b) setTimeout(() => { if (b.getAttribute('aria-expanded') !== 'true' && b.getAttribute('aria-pressed') !== 'true') b.blur(); }); }); // fechado, o botão recolhe // ao escolher um espaço, deixa a entrada e vai a esse espaço
    tela.addEventListener('entrada', ({ detail: { sim } }) => { const b = $('#est-dentro'); b.setAttribute('aria-pressed', sim); });
    const futuro = $('#est-futuro'), anos = $('#est-anos'), escolhas = $$('#est-anos .est-salas button');
    let yFuturo = null, horaGolo = 0;
    tela.addEventListener('golo', () => { if (!anos.hidden && escolhas[6]?.getAttribute('aria-pressed') === 'true') festejarGolo(1); }); // o placar avisa quando o golo aparece
    function festejarGolo(espera) { clearTimeout(horaGolo); som?.calar(); if (espera) horaGolo = setTimeout(() => som?.golo(), espera); } // no placar, quando há golo, ouve-se o relato

    function ano(i, tudo) {
        escolhas.forEach((b, n) => b.setAttribute('aria-pressed', n === i && (i > 0 || !!tudo)));
        $('#est-ano').textContent = escolhas[i].dataset.texto; $('#est-loja').hidden = i !== 2; // na loja e bilheteira, o caminho para a loja do clube
        subAcessos.hidden = i !== 9; if (subAndar) subAndar.hidden = true; doisAcessos.forEach(b => { b.setAttribute('aria-pressed', false); b.hidden = false; });
        festejarGolo(0); if (i !== 6) ouvir();
        estadio?.futuro(i === 0 && !tudo ? 11 : i > 8 ? i + 1 : i); // o 9 é o estacionamento; o 11, a vista do emblema antes de se escolher
        { const t9 = anos.querySelector('.est-texto'), h9 = $('#est-anos-titulo'), larga = matchMedia('(min-width: 768px)').matches; t9.classList.remove('troca'); void t9.offsetWidth; t9.classList.add('troca'); t9.classList.toggle('escolhida', i > 0); h9.textContent = i > 0 && larga ? escolhas[i].textContent : 'Próximos anos'; } // no computador, como no telefone: só o que se está a ver e o botão para voltar
    }
    $('#est-voltar-anos')?.addEventListener('click', () => ano(0));
    function abrirFuturo(sim) {
        if (sim === !anos.hidden) return;
        if (sim) abrirParque(false);
        anos.hidden = !sim;
        futuro.setAttribute('aria-expanded', sim);
        tour.classList.toggle('no-futuro', sim);
        yFuturo = sim ? scrollY : null;
        tema();
        if (sim) { mostrarOpcoes(false); ano(0); } else { festejarGolo(0); ouvir(); estadio?.futuro(-1); }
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
    [parque, futuro].forEach(b => b.addEventListener('click', () => { if ($('#est-dentro')?.getAttribute('aria-pressed') === 'true') estadio?.entrada(false); estadio?.bar(false); estadio?.bancada(3); estadio?.campo?.(false); }, true)); // ao abrir o parque ou os próximos anos, sai da entrada principal
    parque.addEventListener('click', () => abrirParque(estaciona.hidden));
    $('#est-sair').addEventListener('click', () => { abrirParque(false); parque.focus({ preventScroll: true }); });
    futuro.addEventListener('click', () => abrirFuturo(anos.hidden));
    $('#est-voltar').addEventListener('click', () => { const aceso = doisAcessos.find(o => o.getAttribute('aria-pressed') === 'true'); if (aceso && !subAcessos.hidden) { aceso.click(); return; } /* dentro de um acesso, volta aos dois */ if (matchMedia('(min-width: 768px)').matches && $('#est-anos .est-texto.escolhida')) { ano(0); return; } /* no computador, primeiro volta à lista das obras */ abrirFuturo(false); futuro.focus({ preventScroll: true }); });
    escolhas.forEach((b, i) => b.addEventListener('click', () => ano(i, true)));
    addEventListener('keydown', e => { if (e.key === 'Escape') { abrirFuturo(false); abrirParque(false); } });
    addEventListener('scroll', () => { if (yFuturo !== null && Math.abs(scrollY - yFuturo) > 140) { abrirFuturo(false); abrirParque(false); } }, { passive: true }); // quem continua a descer volta ao passeio

    /* ---------- passeio automático: se ninguém mexer, a página desce sozinha, do princípio ao fim ----------
       Quem toca, roda ou carrega fica com o comando; parado uns segundos, o passeio continua de onde está.
       Não anda com um espaço ou uma obra escolhidos, nem para quem pede menos movimento. */
    const ESPERA = 6000, POR_PASSO = 4300; // quanto se espera parado, e quanto demora cada vista
    let mexeu = performance.now(), auto = false, yAuto = 0, embalo = 0, tAuto = 0, premido = false, yVisto = scrollY;
    let ratoEm = 0; addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; ratoEm = performance.now(); if (!e.buttons) premido = false; /* largado fora da janela */ }, { passive: true }); addEventListener('blur', () => { premido = false; });
    const temRato = matchMedia('(hover: hover)').matches, comando = () => { mexeu = performance.now(); auto = false; };
    const ocupado = () => premido || document.querySelector('#est-dentro')?.getAttribute('aria-pressed') === 'true' || document.hidden || !estadio || !anos.hidden || !estaciona.hidden || aberto() || passear.escolheu || document.body.style.overflow === 'hidden' || !!document.querySelector('.modal.show, .offcanvas.show, .navbar-collapse.show') || (temRato && performance.now() - ratoEm < 4000 && !!document.querySelector('#est-palco button:hover, #est-palco a:hover, .est-passo button:hover, .est-passo a:hover, header:hover'));
    ['wheel', 'touchstart', 'touchmove', 'keydown', 'pointerdown'].forEach(t => addEventListener(t, () => { if (t === 'pointerdown' || t === 'touchstart') premido = true; comando(); }, { passive: true, capture: true }));
    ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach(t => addEventListener(t, e => { premido = !!e.touches?.length; comando(); }, { passive: true, capture: true }));
    function passeio(agora) {
        requestAnimationFrame(passeio);
        const dt = Math.min(60, agora - tAuto); tAuto = agora;
        if (!auto && Math.abs(scrollY - yVisto) > 1) mexeu = agora; // ainda desliza do último gesto
        if (auto && Math.abs(scrollY - yAuto) > 60) comando(); // foi alguém, não o passeio
        yVisto = scrollY;
        if (ocupado()) { if (!premido && auto) auto = false; mexeu = Math.max(mexeu, agora - ESPERA * .5); return; }
        const fundo = document.documentElement.scrollHeight - innerHeight, noTour = tour.getBoundingClientRect().bottom > innerHeight * .9;
        if (!auto) {
            if (agora - mexeu < ESPERA || scrollY >= fundo - 2 || !noTour) return; // na parte de baixo, quem lá foi pela mão fica a ler
            auto = true; yAuto = scrollY; embalo = 0;
        }
        embalo = Math.min(1, embalo + dt / 1400);
        const alto = passos[0].offsetHeight, comprida = passos[atual] && passos[atual].offsetHeight > alto * 1.3; // a volta às lonas e afins são mais compridas: passa-se mais depressa
        yAuto = Math.min(fundo, yAuto + dt * embalo * (noTour ? alto / POR_PASSO * (comprida ? 1.5 : 1) : .13));
        scrollTo({ top: yAuto, behavior: 'instant' });
        if (yAuto >= fundo - 1) auto = false;
    }
    const comecarPasseio = () => { if (reduzido) return; mexeu = performance.now(); requestAnimationFrame(passeio); };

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
