/* =========================================================
   CARTÃO DE SÓCIO INSTALADO NO TELEMÓVEL (cartao.html)
   ---------------------------------------------------------
   Abre com cartao.html#cartao=CÓDIGO. Sempre que se abre, pergunta ao clube
   (Google Sheet) se o cartão está válido e se tem a senha da época.
   Só fica verde com essa resposta, e o relógio a andar mostra que não é
   uma imagem guardada. Requer js/socios-endereco.js e js/cartao-socio.js.
   ========================================================= */

(() => {
    const GAVETA = 'grcc-cartao-socio'; // a mesma da zona de sócio
    // com o cartão aberto, volta a perguntar ao clube: depressa enquanto espera pela confirmação, mais devagar depois de válido
    const ESPERA = 20 * 1000, VALE = 2 * 60 * 1000;
    const $id = id => document.getElementById(id);
    const semNavegador = ['standalone', 'fullscreen', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true;
    // aberto pelo ícone do cartão não há página anterior. Dentro da aplicação do site chega-se aqui por uma ligação
    const instalado = semNavegador && (/[?&]app=1/.test(location.search) || !document.referrer);
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const codigoEm = t => (/(?:cartao=|^)([a-f0-9]{32})\b/.exec(t) || [])[1];
    const peca = CartaoSocio.rodar($id('cartao'));
    let cartao = null, aConfirmar = false, confirmado = 0, pronto = null;

    const ler = () => { try { return JSON.parse(localStorage.getItem(GAVETA)); } catch { return null; } };
    function guardar(c) {
        cartao = c;
        try { c ? localStorage.setItem(GAVETA, JSON.stringify(c)) : localStorage.removeItem(GAVETA); } catch { /* navegação privada */ }
    }

    // o ícone da aplicação tem as cores do cartão da pessoa. Só se sabe qual é depois de o clube responder
    const MANIFESTOS = { classico: 'cartao.webmanifest', jovem: 'cartao-jovem.webmanifest', atleta: 'cartao-atleta.webmanifest', premium: 'cartao-premium.webmanifest' };
    function vestir(tema) {
        if (!tema) return;
        const icone = CartaoSocio.icone(tema);
        document.querySelector('link[rel=icon]').href = icone.replace('-192', '-64');
        document.querySelector('link[rel=apple-touch-icon]').href = icone.replace('-192', '-180');
        const m = document.querySelector('link[rel=manifest]') || document.createElement('link');
        // o do iPhone não diz por onde começar: o ícone fica com o endereço desta página, que leva o código
        const href = ios ? 'cartao-ios.webmanifest' : MANIFESTOS[tema] || MANIFESTOS.classico;
        if (m.getAttribute('href') === href) return;
        m.rel = 'manifest';
        m.href = href;
        document.head.append(m);
    }

    function selo(estado, titulo, texto) {
        $id('selo').dataset.estado = estado;
        $id('selo-titulo').textContent = titulo;
        $id('selo-texto').textContent = texto;
        hora();
    }
    function hora() {
        const valido = $id('selo').dataset.estado === 'valido';
        $id('selo-hora').textContent = valido ? new Date().toLocaleTimeString('pt-PT') : '';
        if (confirmado && !document.hidden && Date.now() - confirmado > (valido ? VALE : ESPERA)) confirmar(true);
    }

    function mostrar() {
        const tem = !!cartao, completo = tem && cartao.numero !== undefined;
        $id('com-cartao').hidden = !tem;
        $id('sem-cartao').hidden = tem;
        $id('retirar').hidden = !tem;
        $id('cartao').hidden = !completo;
        $id('instalar').hidden = instalado || !tem;
        if (tem) vestir(cartao.tema);
        $id('avisos').hidden = true;
        $id('wifi').hidden = true;
        if (!completo) return;
        const senha = cartao.quotaPaga && cartao.quotaPaga === cartao.epoca ? cartao.quotaPaga : '';
        peca.frente.setAttribute('aria-label', `Cartão de sócio de ${cartao.cartao}, número ${cartao.numero}`);
        peca.verso.setAttribute('aria-label', `Verso do cartão, ${senha ? 'com a senha da época ' + senha : 'sem a senha desta época'}`);
        Promise.all([
            CartaoSocio.frente(peca.frente, { ...cartao, tipo: cartao.quota }),
            CartaoSocio.verso(peca.verso, { numero: cartao.numero, prefixo: cartao.prefixo, senha })
        ]).catch(err => console.error('cartao-app.js:', err));
    }

    // calado: confirma por trás, sem tirar do ecrã o que lá está
    async function confirmar(calado = false) {
        if (!cartao || aConfirmar) return;
        aConfirmar = true;
        confirmado = 0;
        if (cartao.demo) { // nunca fica verde: não é um cartão de ninguém
            aConfirmar = false;
            $id('confirmar').hidden = true;
            return selo('aviso', 'Demonstração', 'Não é um cartão de sócio válido');
        }
        $id('confirmar').hidden = false;
        if (!calado) {
            $id('confirmar').disabled = true;
            $id('pagar').hidden = true;
            selo('espera', 'A confirmar…', 'A perguntar ao clube');
        }
        const codigo = cartao.codigo;
        try {
            const r = await Promise.race([pedirSocios({ acao: 'cartao', codigo }), new Promise((_, nao) => setTimeout(() => nao(new Error('sem resposta')), 20000))]);
            if (r.anulado) {
                selo('mau', 'Cartão sem validade', 'Pede um novo acesso ou fala com o clube');
                return;
            }
            if (!r.ok) throw new Error(r.erro);
            const igual = ['estado', 'quotaPaga', 'epoca', 'quota', 'cartao', 'numero', 'tema'].every(c => r[c] === cartao[c]);
            guardar({ ...r, ok: undefined, codigo, push: cartao.push, visto: Date.now(), foto: r.foto ? 'data:image/jpeg;base64,' + r.foto : '' });
            if (!calado || !igual) mostrar();
            confirmado = Date.now();
            mostrarAvisos();
            $id('wifi').hidden = !r.wifi;
            $id('pagar').hidden = true;
            document.querySelector('main').classList.toggle('a-espera', r.estado === 'PROVISÓRIO');
            if (r.valido) selo('valido', 'Cartão válido', `Quota da época ${r.epoca} em dia`);
            else if (r.estado === 'PROVISÓRIO') selo('aviso', 'Cartão provisório', 'Aguarda a confirmação do clube. O cartão atualiza-se sozinho.');
            else if (r.estado === 'EFETIVO') {
                selo('mau', 'Quota por pagar', `Falta a senha da época ${r.epoca}`);
                $id('pagar').hidden = false;
            } else selo('mau', 'Sem validade', `Estado: ${r.estado || 'por definir'}`);
        } catch (err) {
            console.error('cartao-app.js:', err);
            confirmado = Date.now(); // tenta outra vez daqui a pouco
            const visto = cartao.visto && new Date(cartao.visto).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
            selo('aviso', 'Por confirmar', visto ? `Sem ligação ao clube. Última confirmação: ${visto}` : 'Sem ligação ao clube. Verifica a internet');
        } finally {
            aConfirmar = false;
            $id('confirmar').disabled = false;
        }
    }

    // cartao.html#demo: para experimentar a instalação antes de haver sócios inscritos
    const DEMO = { demo: true, codigo: '', numero: 0, estado: 'DEMONSTRAÇÃO', cartao: 'O teu nome', quota: 'Sócio Efetivo', tema: 'classico', data: new Date().toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' }), foto: '', quotaPaga: '', prefixo: '' };

    function abrir(codigo) {
        if (codigo && cartao?.codigo !== codigo) guardar({ codigo });
        // no iPhone, o ícone guarda o endereço e não a memória do Safari: o código tem de lá estar ao instalar
        const hash = cartao && ios ? (cartao.demo ? '#demo' : '#cartao=' + cartao.codigo) : '';
        if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
        mostrar();
        confirmar();
    }

    $id('wifi-botao').addEventListener('click', () => { if (!$id('wifi-botao').onclick) pedirWifi({ codigo: cartao.codigo }, $id('wifi-dados'), $id('wifi-botao'), $id('wifi-erro')); });

    /* ---------- notificações ---------- */

    const podeAvisos = 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator;
    const subscricao = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
    const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

    async function registarAvisos(s) {
        const r = await pedirSocios({ acao: 'avisos', codigo: cartao.codigo, ligar: true, endereco: s.endpoint, chave: b64url(s.getKey('p256dh')), segredo: b64url(s.getKey('auth')) });
        if (!r.ok) throw Object.assign(new Error(r.erro), { paraCliente: true });
        guardar({ ...cartao, push: s.endpoint });
    }

    async function mostrarAvisos() {
        const temas = cartao.avisos || [], botao = $id('avisos-botao');
        $id('avisos').hidden = !cartao.chavePush;
        if ($id('avisos').hidden) return;
        const lista = ['confirmação do cartão e da quota', ...temas.map(t => t.toLowerCase())].join(', ').replace(/, ([^,]*)$/, ' e $1');
        botao.hidden = !podeAvisos;
        if (!podeAvisos) {
            $id('avisos-texto').textContent = ios && !instalado ? `O teu cartão inclui avisos de ${lista}. Para os receberes, instala primeiro o cartão e abre-o pelo ícone.`
                : `O teu cartão inclui avisos de ${lista}, mas este navegador não os permite.`;
            return;
        }
        const s = await subscricao();
        const ligado = !!s && Notification.permission === 'granted';
        const espera = cartao.estado === 'PROVISÓRIO';
        $id('avisos-titulo').textContent = espera ? (ligado ? 'Avisamos-te aqui' : 'Queres saber quando for confirmado?') : 'Notificações';
        botao.textContent = ligado ? 'Desativar notificações' : espera ? 'Avisar-me no telemóvel' : 'Ativar notificações';
        botao.classList.toggle('claro', ligado);
        botao.dataset.ligado = ligado ? 'sim' : '';
        if (espera) $id('avisos-texto').textContent = ligado ? 'Assim que o clube confirmar a tua inscrição, recebes uma notificação e o cartão passa a efetivo.'
            : 'Assim que o clube confirmar a tua inscrição, enviamos uma notificação para este telemóvel.';
        else $id('avisos-texto').textContent = ligado ? `Ativas neste telemóvel: ${lista}.` : `O teu cartão inclui avisos de ${lista}.`;
        if (ligado && cartao.push !== s.endpoint) registarAvisos(s).catch(err => console.error('cartao-app.js:', err)); // o navegador muda o endereço de vez em quando
    }

    async function ligarAvisos() {
        if (await Notification.requestPermission() !== 'granted') {
            throw Object.assign(new Error('As notificações não estão autorizadas. Autoriza-as nas definições do telemóvel, em Cartão GRCC.'), { paraCliente: true });
        }
        const { pushManager } = await navigator.serviceWorker.ready;
        let s = await pushManager.getSubscription();
        if (s && b64url(s.options.applicationServerKey) !== cartao.chavePush) { await s.unsubscribe(); s = null; }
        s = s || await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cartao.chavePush });
        try { await registarAvisos(s); } catch (err) { await s.unsubscribe(); throw err; }
    }

    async function desligarAvisos() {
        const s = podeAvisos && await subscricao();
        if (!s) return;
        await s.unsubscribe(); // a partir daqui já não chega nada, mesmo que o clube não responda
        await pedirSocios({ acao: 'avisos', codigo: cartao.codigo, ligar: false, endereco: s.endpoint });
    }

    $id('avisos-botao').addEventListener('click', async e => {
        const botao = e.currentTarget;
        botao.disabled = true;
        $id('avisos-erro').textContent = '';
        try { await (botao.dataset.ligado ? desligarAvisos() : ligarAvisos()); } catch (err) {
            console.error('cartao-app.js:', err);
            $id('avisos-erro').textContent = err.paraCliente ? err.message : 'Não conseguimos mudar as notificações. Tenta outra vez.';
        }
        botao.disabled = false;
        mostrarAvisos();
    });

    /* ---------- instalar ---------- */

    const caso = nome => document.querySelectorAll('[data-caso]').forEach(e => { e.hidden = e.dataset.caso !== nome; });
    caso(semNavegador ? (ios ? 'site-ios' : 'site-android') : ios ? 'ios' : matchMedia('(pointer: coarse)').matches ? 'menu' : 'computador');
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); pronto = e; caso('android'); });
    // intent: é a forma de uma aplicação Android passar uma página ao Chrome. A memória é a mesma, por isso o cartão vai com ela
    $id('abrir-chrome').href = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
    $id('copiar-ligacao').addEventListener('click', async e => {
        const ligacao = location.href.split('#')[0] + (cartao?.codigo ? '#cartao=' + cartao.codigo : '#demo');
        try { await navigator.clipboard.writeText(ligacao); e.target.textContent = 'Ligação copiada'; } catch { prompt('Copia a ligação:', ligacao); }
    });
    window.addEventListener('appinstalled', () => { $id('instalar').hidden = true; });
    $id('instalar-botao').addEventListener('click', async () => {
        if (!pronto) return;
        pronto.prompt();
        const { outcome } = await pronto.userChoice;
        pronto = null; // o navegador só deixa perguntar uma vez
        if (outcome === 'accepted') $id('instalar').hidden = true;
        else caso('menu');
    });
    navigator.serviceWorker?.register('sw-cartao.js', { scope: 'cartao.html' }).catch(err => console.error('cartao-app.js:', err));

    /* ---------- arranque ---------- */

    $id('confirmar').addEventListener('click', () => confirmar());
    // o clube confirmou na folha: a notificação chega e o cartão aberto muda logo
    navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'cartao') confirmar(true); });
    $id('retirar').addEventListener('click', async () => {
        if (!confirm('Retirar o cartão deste telemóvel? Podes voltar a abri-lo com a ligação do email.')) return;
        await desligarAvisos().catch(err => console.error('cartao-app.js:', err));
        guardar(null);
        confirmado = 0;
        abrir();
    });
    $id('form-ligacao').addEventListener('submit', e => {
        e.preventDefault();
        const codigo = codigoEm($id('ligacao').value.trim());
        e.target.querySelector('.erro').textContent = codigo ? '' : 'Essa ligação não é de um cartão. Copia-a inteira do email.';
        if (codigo) { e.target.reset(); abrir(codigo); }
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) confirmar(); });
    window.addEventListener('online', () => confirmar());
    window.addEventListener('hashchange', () => { const c = codigoEm(location.hash); if (c && c !== cartao?.codigo) abrir(c); });
    setInterval(hora, 1000);
    cartao = ler();
    if (cartao && !cartao.demo && !codigoEm(cartao.codigo || '')) cartao = null;
    if (location.hash === '#demo' && !cartao) guardar(DEMO); // experimentar-socios.html pode já ter deixado um com nome e fotografia
    if (cartao?.demo && URL_SOCIOS && location.hash !== '#demo') guardar(null); // já há cartões a sério
    $id('ver-demo').hidden = !!URL_SOCIOS;
    $id('demo-botao').addEventListener('click', () => { guardar(DEMO); abrir(); });
    abrir(codigoEm(location.hash));
})();
