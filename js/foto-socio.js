/* =========================================================
   FOTOGRAFIA DE SÓCIO: câmara de selfie com molde, ou ficheiro
   ---------------------------------------------------------
   FotoSocio.tirar(aoEscolher)     pede autorização e abre a câmara da frente, com o molde da cara
   FotoSocio.convidar(aoEscolher)  o mesmo, mas só nos telemóveis e uma vez por visita: para quando se começa a fazer o cartão
   FotoSocio.escolher(aoEscolher)  abre as fotografias do aparelho
   Nos dois casos dá para ajustar antes de usar. aoEscolher recebe um JPEG 3:4 (data URL).

   A posição da cara é vista no próprio aparelho (js/cara/, face-api, licença MIT):
   nenhuma imagem sai daqui para esta análise. Se não funcionar, fica só o molde.
   ========================================================= */

const FotoSocio = (() => {
    const L = 600, A = 800; // tamanho final, 3:4
    const CARA = { x: .5, y: .5, largura: .5 }; // onde a cara deve ficar, em partes da fotografia
    const CRITERIOS = { tamanho: 'Tamanho', centro: 'Posição', direita: 'Cabeça direita', frente: 'De frente', luz: 'Luz' };
    let d = null; // peças do diálogo, criadas na primeira vez
    let aoEscolher = null, corrente = null, modo = '', vez = 0, certoDesde = 0;
    let original = null, centro = { x: 0, y: 0 }, espera = 0;

    /* ---------- análise da cara ---------- */

    let detetor = null;
    function carregarDetetor() {
        detetor = detetor || (async () => {
            if (!window.faceapi) await new Promise((ok, erro) => {
                const s = document.createElement('script');
                s.src = 'js/cara/face-api.js';
                s.onload = ok;
                s.onerror = () => erro(new Error('face-api por carregar'));
                document.head.append(s);
            });
            await faceapi.tf.ready();
            await Promise.all([faceapi.nets.tinyFaceDetector.loadFromUri('js/cara'), faceapi.nets.faceLandmark68TinyNet.loadFromUri('js/cara')]);
            return true;
        })().catch(err => { console.error('foto-socio.js:', err); detetor = null; return false; });
        return detetor;
    }

    const analise = document.createElement('canvas');
    const ctxAnalise = analise.getContext('2d', { willReadFrequently: true });

    // desenhar(ctx, l, a) põe na tela o que se quer analisar. Devolve null se não houver cara
    async function verCara(l, a, desenhar) {
        analise.width = l;
        analise.height = a;
        desenhar(ctxAnalise, l, a);
        const r = await faceapi.detectSingleFace(analise, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: .4 })).withFaceLandmarks(true);
        if (!r) return null;
        const p = r.landmarks.positions, media = (i, j) => {
            const s = p.slice(i, j + 1);
            return { x: s.reduce((t, q) => t + q.x, 0) / s.length, y: s.reduce((t, q) => t + q.y, 0) / s.length };
        };
        const olhoE = media(36, 41), olhoD = media(42, 47), esq = p[0].x, dir = p[16].x;
        const caixa = { x: Math.max(0, esq), y: Math.max(0, olhoE.y - (dir - esq) * .25), l: Math.max(8, dir - esq), a: Math.max(8, p[8].y - olhoE.y) };
        const pontos = ctxAnalise.getImageData(caixa.x, caixa.y, Math.min(caixa.l, l - caixa.x), Math.min(caixa.a, a - caixa.y)).data;
        let luz = 0;
        for (let i = 0; i < pontos.length; i += 16) luz += pontos[i] * .3 + pontos[i + 1] * .59 + pontos[i + 2] * .11;
        return {
            largura: (dir - esq) / l,
            x: (esq + dir) / 2 / l,
            y: ((olhoE.y + olhoD.y) / 2 + p[8].y) / 2 / a, // a meio entre os olhos e o queixo
            inclinacao: Math.atan2(olhoD.y - olhoE.y, olhoD.x - olhoE.x) * 180 / Math.PI,
            nariz: (p[30].x - esq) / (dir - esq), // .5 = a olhar de frente
            luz: luz / (pontos.length / 16)
        };
    }

    // diz o que falta corrigir, uma coisa de cada vez
    function avaliar(c) {
        if (!c) return { certo: {}, texto: 'Põe a cara dentro do molde' };
        const certo = {
            tamanho: c.largura > CARA.largura - .1 && c.largura < CARA.largura + .12,
            centro: Math.abs(c.x - CARA.x) < .08 && Math.abs(c.y - CARA.y) < .09,
            direita: Math.abs(c.inclinacao) < 8,
            frente: Math.abs(c.nariz - .5) < .13,
            luz: c.luz > 62 && c.luz < 228
        };
        const texto = !certo.tamanho ? (c.largura < CARA.largura ? 'Aproxima-te' : 'Afasta-te')
            : !certo.centro ? (Math.abs(c.x - CARA.x) >= .08 ? 'Põe a cara ao centro' : c.y < CARA.y ? 'Desce um pouco a cara' : 'Sobe um pouco a cara')
                : !certo.direita ? 'Endireita a cabeça' : !certo.frente ? 'Olha de frente' : !certo.luz ? (c.luz <= 62 ? 'Procura mais luz' : 'Tens luz a mais') : '';
        return { certo, texto, tudo: !texto };
    }

    /* ---------- diálogo ---------- */

    function criar() {
        const caixa = document.createElement('dialog');
        caixa.className = 'foto-dialogo';
        caixa.setAttribute('aria-labelledby', 'foto-titulo');
        // molde: cabeça e ombros, nas proporções da fotografia do cartão
        const cabeca = 'M300 130c-105 0-164 78-164 190 0 132 70 262 164 262s164-130 164-262c0-112-59-190-164-190z';
        caixa.innerHTML = `
            <h2 id="foto-titulo"></h2>
            <div class="foto-palco"><div class="foto-quadro">
                <video playsinline muted autoplay></video>
                <canvas width="${L}" height="${A}" aria-label="Fotografia. Arrasta para a acertar"></canvas>
                <svg class="foto-molde" viewBox="0 0 ${L} ${A}" aria-hidden="true">
                    <path class="sombra" fill-rule="evenodd" d="M0 0h${L}v${A}H0z${cabeca}"/>
                    <path class="linha" d="${cabeca}"/>
                    <path class="linha ombros" d="M40 800c8-96 84-150 176-176M560 800c-8-96-84-150-176-176"/>
                    <path class="tempo" pathLength="1" d="${cabeca}"/>
                </svg>
                <p class="foto-instrucao" role="status"></p>
                <button type="button" class="foto-trocar" data-acao="trocar" hidden><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.7L4 15.5M4 20v-4.5h4.5"/></svg>Trocar câmara</button>
            </div>
            <div class="foto-pedir">
                <svg viewBox="0 0 120 120" aria-hidden="true"><path d="M14 38h22l9-13h30l9 13h22v58H14z"/><circle cx="60" cy="65" r="20"/><path class="cara" d="M52 62v.5M68 62v.5M52 71c4 5 12 5 16 0"/></svg>
                <p></p>
                <ol></ol>
            </div></div>
            <ul class="foto-matriz">${Object.entries(CRITERIOS).map(([c, t]) => `<li data-criterio="${c}">${t}</li>`).join('')}</ul>
            <label class="foto-zoom">Aproximar <input type="range" min="1" max="3.5" step="0.01" value="1"></label>
            <p class="foto-aviso"></p>
            <div class="foto-acoes">
                <button type="button" class="loja-btn" data-acao="ok"></button>
                <button type="button" class="loja-btn socios-btn-claro" data-acao="outra"></button>
                <button type="button" class="foto-fechar" data-acao="fechar" aria-label="Fechar">×</button>
            </div>
            <input type="file" accept="image/*" capture="user" hidden>
            <input type="file" accept="image/*" hidden>`;
        document.body.append(caixa);
        const q = s => caixa.querySelector(s);
        const [camara, ficheiro] = caixa.querySelectorAll('[type=file]');
        d = {
            caixa, camara, ficheiro, titulo: q('h2'), video: q('video'), tela: q('canvas'), molde: q('.foto-molde'), tempo: q('.tempo'), texto: q('.foto-instrucao'),
            matriz: q('.foto-matriz'), zoomCaixa: q('.foto-zoom'), zoom: q('[type=range]'), aviso: q('.foto-aviso'), ok: q('[data-acao=ok]'), trocar: q('[data-acao=trocar]'), pedirTexto: q('.foto-pedir p'), passos: q('.foto-pedir ol'), camaras: [], espelho: true, outra: q('[data-acao=outra]')
        };
        d.ctx = d.tela.getContext('2d');
        [camara, ficheiro].forEach(c => c.addEventListener('change', () => { const f = c.files[0]; if (f) f.daCamara = c === camara; abrirFicheiro(f); c.value = ''; }));
        q('[data-acao=fechar]').addEventListener('click', () => caixa.close());
        caixa.addEventListener('close', () => { vez++; desligar(); });
        d.ok.addEventListener('click', () => {
            if (modo === 'camara') fotografar();
            else if (modo === 'pedir') abrirCamara();
            else if (modo === 'semcamara' && d.noChrome) location.href = d.noChrome;
            else if (modo === 'semcamara' && d.repetir) abrirCamara();
            else if (modo === 'semcamara') camara.click();
            else { caixa.close(); aoEscolher(d.tela.toDataURL('image/jpeg', .86)); }
        });
        d.outra.addEventListener('click', () => {
            if (modo === 'ajuste' && d.daCamara && !d.nativa) abrirCamara();
            else if ((modo === 'ajuste' && d.daCamara) || (modo === 'semcamara' && (d.repetir || d.noChrome) && telemovel())) camara.click();
            else ficheiro.click();
        });
        d.trocar.addEventListener('click', trocarCamara);
        d.zoom.addEventListener('input', () => { desenhar(); conferirDepois(); });
        d.tela.addEventListener('pointerdown', e => {
            d.tela.setPointerCapture(e.pointerId);
            let antes = e;
            const mover = m => {
                const escala = L / d.tela.clientWidth;
                centro.x += (m.clientX - antes.clientX) * escala;
                centro.y += (m.clientY - antes.clientY) * escala;
                antes = m;
                desenhar();
            };
            d.tela.addEventListener('pointermove', mover);
            d.tela.addEventListener('lostpointercapture', () => { d.tela.removeEventListener('pointermove', mover); conferirDepois(); }, { once: true });
        });
    }

    function mudarModo(m, titulo, ok, outra) {
        modo = m;
        d.caixa.dataset.modo = m;
        d.titulo.textContent = titulo;
        d.ok.textContent = ok;
        d.outra.textContent = outra;
        d.aviso.textContent = '';
        d.texto.textContent = '';
        d.pedirTexto.textContent = '';
        d.passos.replaceChildren();
        d.noChrome = '';
        mostrarCriterios(null);
        if (!d.caixa.open) d.caixa.showModal();
    }

    function mostrarCriterios(r) {
        d.matriz.hidden = !r;
        d.molde.classList.toggle('certo', !!r?.tudo);
        if (r) [...d.matriz.children].forEach(li => {
            const bem = !!r.certo[li.dataset.criterio];
            li.classList.toggle('bem', bem);
            li.setAttribute('aria-label', `${li.textContent}: ${bem ? 'certo' : 'por acertar'}`);
        });
    }

    /* ---------- câmara ---------- */

    const telemovel = () => window.matchMedia('(pointer: coarse)').matches;
    // falso dentro de uma aplicação ou de uma página que não deixa usar a câmara, e em páginas sem https
    const podePedir = () => !!navigator.mediaDevices?.getUserMedia && (document.permissionsPolicy || document.featurePolicy)?.allowsFeature?.('camera') !== false;

    const semNavegador = () => ['standalone', 'fullscreen', 'minimal-ui'].some(m => window.matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true;

    // dentro do Instagram, do Facebook e de outras aplicações, as páginas não costumam poder usar a câmara
    const dentroDeApp = () => /; wv\)|FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly/i.test(navigator.userAgent);
    const ios = () => /iPhone|iPad/.test(navigator.userAgent);

    // já autorizada: abre logo. Por autorizar: explica e pede. Bloqueada: o navegador já não pergunta, diz-se onde se desbloqueia
    async function pedirCamara() {
        d.recusada = false;
        if (!podePedir() || (dentroDeApp() && /Android/.test(navigator.userAgent))) {
            d.nativa = true;
            return semCamara();
        }
        let estado = 'prompt';
        try { estado = (await navigator.permissions.query({ name: 'camera' })).state; } catch { /* há navegadores que não dizem */ }
        if (estado === 'granted') return abrirCamara();
        if (estado === 'denied') {
            d.recusada = true;
            semCamara();
            return vigiarAutorizacao();
        }
        mudarModo('pedir', 'Fotografia para o cartão', 'Permitir câmara', 'Escolher fotografia');
        d.pedirTexto.textContent = 'Para tirares a selfie, precisamos da câmara da frente. Toca em Permitir câmara e, quando o telemóvel perguntar, escolhe Permitir.';
    }

    // autorizada entretanto nas definições: a câmara abre sozinha
    function vigiarAutorizacao() {
        navigator.permissions?.query({ name: 'camera' }).then(p => { p.onchange = () => { if (p.state === 'granted' && modo === 'semcamara' && d.caixa.open) abrirCamara(); }; }).catch(() => { });
    }

    // como autorizar depende de onde a página está aberta: numa aplicação instalada não há barra de endereço
    function comoAutorizar(erro) {
        const app = semNavegador();
        if (/system/i.test(erro?.message)) return ['Abre as Definições do telemóvel', 'Aplicações, e escolhe o teu navegador (Chrome)', 'Permissões, Câmara, Permitir'];
        if (ios()) return app ? ['Abre as Definições do iPhone', 'Apps, Safari, Câmara', 'Escolhe Permitir e volta aqui']
            : ['Toca no símbolo ao lado do endereço', 'Abre as Definições do site', 'Em Câmara, escolhe Permitir'];
        return app ? ['Carrega sem largar no ícone desta aplicação', 'Toca em Informações (i), Permissões', 'Em Câmara, escolhe Permitir e volta aqui']
            : ['Toca no símbolo à esquerda do endereço, lá em cima', 'Toca em Permissões', 'Liga a Câmara e volta aqui'];
    }

    // não dá para usar a câmara na página: diz porquê, o que fazer, e deixa usar a câmara do telemóvel
    function semCamara(erro) {
        const pode = podePedir(), chrome = /Android/.test(navigator.userAgent) && (dentroDeApp() || !pode);
        mudarModo('semcamara', d.recusada ? 'A câmara está bloqueada' : 'Fotografia para o cartão',
            chrome ? 'Abrir no Chrome' : pode ? 'Já permiti, abrir câmara' : telemovel() ? 'Câmara do telemóvel' : 'Escolher fotografia',
            (chrome || pode) && telemovel() ? 'Câmara do telemóvel' : 'Escolher fotografia');
        d.repetir = pode && !chrome;
        // intent: é a forma de uma aplicação Android passar uma página ao Chrome
        if (chrome) d.noChrome = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
        d.pedirTexto.textContent = chrome ? 'Estás a ver o site dentro de outra aplicação, que não deixa abrir a câmara. Abre-o no Chrome para tirares a selfie.'
            : !pode ? 'Esta página não pode abrir a câmara diretamente.'
                : d.recusada ? 'O navegador não deixa esta página usar a câmara. Para a desbloquear:'
                    : erro?.name === 'NotReadableError' ? 'Outra aplicação está a usar a câmara. Fecha-a e tenta outra vez.'
                        : erro?.name === 'NotFoundError' ? 'Não encontrámos nenhuma câmara neste aparelho.' : 'Não conseguimos abrir a câmara. Tenta outra vez.';
        if (d.recusada && pode) comoAutorizar(erro).forEach(t => { const li = document.createElement('li'); li.textContent = t; d.passos.append(li); });
        if (pode && !d.recusada && !chrome) d.ok.textContent = 'Tentar outra vez';
        d.aviso.textContent = (telemovel() ? 'Se usares a câmara do telemóvel, roda para a da frente.' : '') + (erro ? ` (${erro.name})` : '');
    }

    const pedir = video => navigator.mediaDevices.getUserMedia({ audio: false, video });
    const MEDIDAS = { width: { ideal: 1280 }, height: { ideal: 960 } };
    const recusada = err => err.name === 'NotAllowedError' || err.name === 'SecurityError';

    // 'frente', 'tras' ou '' se o telemóvel não disser. O nome da câmara só vem depois de autorizada
    function ladoDe(faixa) {
        const lado = faixa.getSettings?.().facingMode || '', nome = faixa.label || '';
        if (lado === 'user' || /front|frente|frontal|selfie|user/i.test(nome)) return 'frente';
        return lado === 'environment' || /back|rear|tr[aá]s|traseira|environment/i.test(nome) ? 'tras' : '';
    }

    // há Androids que, ao pedido da câmara da frente, entregam a de trás. Por isso confirma-se qual veio e, se não for, procura-se a outra
    async function abrirDaFrente() {
        let c, erro;
        for (const video of [{ facingMode: { exact: 'user' }, ...MEDIDAS }, { facingMode: 'user' }, true]) {
            try { c = await pedir(video); break; } catch (err) {
                erro = err;
                if (recusada(err)) break; // insistir não adianta
            }
        }
        if (!c) throw erro;
        const todas = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(x => x.kind === 'videoinput' && x.deviceId);
        const usada = () => c.getVideoTracks()[0]?.getSettings?.().deviceId;
        d.camaras = todas.map(x => x.deviceId);
        d.trocar.hidden = todas.length < 2;
        if (ladoDe(c.getVideoTracks()[0]) !== 'tras') return c;
        const primeira = usada(), porVer = todas.filter(x => x.deviceId !== primeira).sort((a, b) => /front|frente|user/i.test(b.label) - /front|frente|user/i.test(a.label));
        for (const x of porVer) {
            c.getTracks().forEach(t => t.stop()); // muitos telemóveis só abrem uma de cada vez
            try {
                c = await pedir({ deviceId: { exact: x.deviceId }, ...MEDIDAS });
                if (ladoDe(c.getVideoTracks()[0]) !== 'tras') return c;
            } catch (err) { console.error('foto-socio.js:', err); }
        }
        c.getTracks().forEach(t => t.stop());
        return pedir({ facingMode: 'user' }); // não há outra: fica a que houver, com o botão de trocar
    }

    async function trocarCamara() {
        const agora = corrente?.getVideoTracks()[0]?.getSettings?.().deviceId;
        const seguinte = d.camaras[(d.camaras.indexOf(agora) + 1) % d.camaras.length];
        if (seguinte) abrirCamara(seguinte);
    }

    function desligar() {
        corrente?.getTracks().forEach(t => t.stop());
        corrente = null;
        if (d) d.video.srcObject = null;
    }

    async function abrirCamara(qual = '') {
        const esta = ++vez;
        desligar();
        d.recusada = d.nativa = false;
        mudarModo('camara', 'Olha para a câmara', 'Fotografar', 'Escolher fotografia');
        d.texto.textContent = 'Se o telemóvel perguntar, escolhe Permitir';
        d.ok.disabled = true;
        try {
            if (!navigator.mediaDevices?.getUserMedia) throw new Error('sem câmara');
            const c = qual ? await pedir({ deviceId: { exact: qual }, ...MEDIDAS }) : await abrirDaFrente();
            if (esta !== vez) return c.getTracks().forEach(t => t.stop()); // fecharam entretanto
            corrente = c;
            d.espelho = ladoDe(c.getVideoTracks()[0]) !== 'tras'; // só a da frente se vê ao espelho
            d.video.classList.toggle('direita', !d.espelho);
            d.video.srcObject = c;
            await Promise.race([d.video.play(), new Promise((_, nao) => setTimeout(() => nao(new DOMException('a câmara não respondeu', 'TimeoutError')), 8000))]);
        } catch (err) {
            d.ok.disabled = false;
            if (esta !== vez) return;
            console.error('foto-socio.js:', err);
            desligar();
            d.recusada = err.name === 'NotAllowedError';
            d.nativa = true;
            semCamara(err);
            vigiarAutorizacao();
            return;
        }
        d.ok.disabled = false;
        d.texto.textContent = 'Põe a cara dentro do molde';
        if (await carregarDetetor() && esta === vez) vigiar(esta);
    }

    // a parte 3:4 do vídeo que se vê no ecrã, ao espelho
    function doVideo(ctx, l, a) {
        const v = d.video, e = Math.max(l / v.videoWidth, a / v.videoHeight);
        if (d.espelho) ctx.setTransform(-1, 0, 0, 1, l, 0);
        ctx.drawImage(v, (l - v.videoWidth * e) / 2, (a - v.videoHeight * e) / 2, v.videoWidth * e, v.videoHeight * e);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    async function vigiar(esta) {
        certoDesde = 0;
        while (esta === vez && modo === 'camara' && corrente) {
            let r;
            try { r = avaliar(await verCara(300, 400, doVideo)); } catch (err) { console.error('foto-socio.js:', err); return; }
            if (esta !== vez || modo !== 'camara') return;
            mostrarCriterios(r);
            if (!r.tudo) certoDesde = 0;
            else if (!certoDesde) certoDesde = performance.now();
            const tempo = certoDesde ? Math.min(1, (performance.now() - certoDesde) / 1600) : 0;
            d.tempo.style.strokeDashoffset = 1 - tempo;
            const texto = r.tudo ? 'Está perfeito. Não te mexas' : r.texto;
            if (d.texto.textContent !== texto) d.texto.textContent = texto;
            if (tempo === 1) return fotografar(); // dispara sozinha
            await new Promise(ok => setTimeout(ok, 110));
        }
    }

    function fotografar() {
        if (!d.video.videoWidth) return;
        const c = document.createElement('canvas');
        c.width = d.video.videoWidth;
        c.height = d.video.videoHeight;
        const x = c.getContext('2d');
        if (d.espelho) x.setTransform(-1, 0, 0, 1, c.width, 0); // ao espelho, como a pessoa se viu
        x.drawImage(d.video, 0, 0);
        d.daCamara = true;
        d.nativa = false;
        ajustar(c);
    }

    /* ---------- ajuste ---------- */

    async function abrirFicheiro(f) {
        if (!f) return;
        const url = URL.createObjectURL(f), img = new Image();
        img.src = url;
        try {
            await img.decode();
            // reduz logo: as fotografias dos telemóveis têm 12 milhões de pontos ou mais
            const e = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
            c.width = Math.round(img.naturalWidth * e);
            c.height = Math.round(img.naturalHeight * e);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            d.daCamara = !!f.daCamara;
            d.recusada = false;
            ajustar(c);
        } catch {
            if (d.caixa.open) d.aviso.textContent = 'Não conseguimos abrir essa imagem. Experimenta uma fotografia JPG ou PNG.';
            else alert('Não conseguimos abrir essa imagem. Experimenta uma fotografia JPG ou PNG.');
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    function desenhar() {
        const e = Math.max(L / original.width, A / original.height) * d.zoom.value;
        const limite = (tam, img) => Math.max(0, (img * e - tam) / 2);
        centro.x = Math.max(-limite(L, original.width), Math.min(limite(L, original.width), centro.x));
        centro.y = Math.max(-limite(A, original.height), Math.min(limite(A, original.height), centro.y));
        d.ctx.fillStyle = '#fff';
        d.ctx.fillRect(0, 0, L, A);
        d.ctx.drawImage(original, (L - original.width * e) / 2 + centro.x, (A - original.height * e) / 2 + centro.y, original.width * e, original.height * e);
    }

    async function ajustar(fonte) {
        const esta = ++vez;
        desligar();
        original = fonte;
        centro = { x: 0, y: 0 };
        d.zoom.value = 1;
        mudarModo('ajuste', 'Confirma a fotografia', 'Usar esta', d.daCamara ? 'Tirar outra' : 'Escolher outra');
        desenhar();
        if (!await carregarDetetor() || esta !== vez) return;
        try { // põe a cara no sítio e no tamanho certos; depois ainda se pode mexer
            const e = Math.min(1, 640 / Math.max(original.width, original.height));
            const c = await verCara(Math.round(original.width * e), Math.round(original.height * e), (x, l, a) => x.drawImage(original, 0, 0, l, a));
            if (c && esta === vez && d.zoom.value === '1' && !centro.x && !centro.y) {
                const base = Math.max(L / original.width, A / original.height);
                d.zoom.value = Math.max(1, Math.min(3.5, CARA.largura * L / (c.largura * original.width * base)));
                const escala = base * d.zoom.value;
                centro = { x: CARA.x * L - L / 2 - (c.x - .5) * original.width * escala, y: CARA.y * A - A / 2 - (c.y - .5) * original.height * escala };
                desenhar();
            }
        } catch (err) { console.error('foto-socio.js:', err); }
        conferir();
    }

    function conferirDepois() {
        clearTimeout(espera);
        espera = setTimeout(conferir, 250);
    }

    async function conferir() {
        const esta = vez;
        if (modo !== 'ajuste' || !window.faceapi || !await carregarDetetor()) return;
        try {
            const r = avaliar(await verCara(300, 400, (x, l, a) => x.drawImage(d.tela, 0, 0, l, a)));
            if (esta !== vez || modo !== 'ajuste') return;
            mostrarCriterios(r);
            const quieto = { 'Aproxima-te': 'A cara está pequena. Aproxima', 'Afasta-te': 'A cara está grande. Afasta', 'Põe a cara dentro do molde': 'Não encontrámos a cara' };
            if (r.texto === 'Afasta-te' && Number(d.zoom.value) <= 1) quieto['Afasta-te'] = 'A cara está muito perto. Se puderes, tira outra de mais longe';
            d.texto.textContent = r.tudo ? 'Fotografia certa' : quieto[r.texto] || (r.certo.centro === false ? 'Arrasta a cara para o molde' : 'Se puderes, tira outra: ' + r.texto.toLowerCase());
        } catch (err) { console.error('foto-socio.js:', err); }
    }

    /* ---------- entradas ---------- */

    function tirar(fn) {
        aoEscolher = fn;
        if (!d) criar();
        pedirCamara();
    }
    let convidado = false;
    function convidar(fn) {
        if (convidado || !telemovel()) return;
        convidado = true;
        tirar(fn);
    }
    function escolher(fn) {
        aoEscolher = fn;
        if (!d) criar();
        modo = '';
        d.ficheiro.click();
    }
    return { tirar, convidar, escolher, _avaliar: avaliar };
})();
