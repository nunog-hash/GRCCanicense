/* =========================================================
   CARTÃO DE SÓCIO: desenha a frente e o verso numa tela
   ---------------------------------------------------------
   Os fundos vêm do cartão impresso (images/socios/). Nome, data,
   número, estado, fotografia, código de barras e senha são escritos
   aqui, com os dados de cada sócio. Usado por js/socios.js.
   ========================================================= */

const CartaoSocio = (() => {
    const FUNDOS = { verso: 'images/socios/cartao-verso.webp', senha: 'images/socios/senha.webp' };
    // um tema por tipo de sócio (folha Quotas, coluna tema). Só muda a frente
    const TEMAS = {
        classico: { fundo: 'images/socios/cartao-classico.webp', letra: '#1D2756' },
        jovem: { fundo: 'images/socios/cartao-jovem.webp', letra: '#1D2756' },
        atleta: { fundo: 'images/socios/cartao-atleta.webp', letra: '#ffffff' },
        premium: { fundo: 'images/socios/cartao-premium.webp', letra: '#f0cf85' }
    };
    const imagens = {};

    function carregarImagem(src) {
        imagens[src] = imagens[src] || new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => { delete imagens[src]; reject(new Error('Imagem por carregar: ' + src.slice(0, 60))); };
            img.src = src;
        });
        return imagens[src];
    }

    const letras = () => Promise.all(['61px Gilroy-Regular', 'bold 61px Gilroy-Bold', '100px "Libre Barcode 128 Text"']
        .map(f => document.fonts.load(f, f.includes('Barcode') ? '0123456789' : undefined)));

    const seisDigitos = n => String(n || 0).padStart(6, '0');

    // Code 128: sinal de início, dados, algarismo de controlo e sinal de fim. Sem isto o leitor não lê
    function codigo128(numero) {
        const letra = v => v === 0 ? 'Â' : String.fromCharCode(v < 95 ? v + 32 : v + 100);
        const aosPares = numero.length % 2 === 0; // pares de algarismos: barras mais largas, leitura mais fácil
        const valores = aosPares ? numero.match(/../g).map(Number) : [...numero].map(c => c.charCodeAt(0) - 32);
        const inicio = aosPares ? 105 : 104;
        const controlo = valores.reduce((s, v, i) => s + v * (i + 1), inicio) % 103;
        return [inicio, ...valores, controlo, 106].map(letra).join('');
    }

    // a letra encolhe até caber na largura
    function escreverAjustado(ctx, texto, x, y, tamanho, fonte, largura) {
        do { ctx.font = tamanho + 'px ' + fonte; } while (ctx.measureText(texto).width > largura && --tamanho > 24);
        ctx.fillText(texto, x, y);
    }

    function cobrir(ctx, img, x, y, l, a) {
        const escala = Math.max(l / img.width, a / img.height);
        const sl = l / escala, sa = a / escala;
        ctx.drawImage(img, (img.width - sl) / 2, (img.height - sa) / 2, sl, sa, x, y, l, a);
    }

    // só vale o último desenho pedido para cada tela (o nome muda enquanto se escreve)
    const pedidos = new WeakMap();
    async function preparar(tela, ...fontes) {
        const vez = (pedidos.get(tela) || 0) + 1;
        pedidos.set(tela, vez);
        const imgs = await Promise.all([...fontes.map(f => f && carregarImagem(f)), letras()]);
        return pedidos.get(tela) === vez && imgs;
    }

    // desenha-se sempre em tamanho grande. Num ecrã normal mostra-se metade, porque reduzir na página deixa as letras serrilhadas
    const grandes = new WeakMap();
    function folhaGrande(largura, altura) {
        const t = document.createElement('canvas');
        t.width = largura;
        t.height = altura;
        return t;
    }
    function mostrar(tela, grande) {
        grandes.set(tela, grande);
        const e = window.devicePixelRatio >= 1.5 ? 1 : .5;
        tela.width = Math.round(grande.width * e);
        tela.height = Math.round(grande.height * e);
        const ctx = tela.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(grande, 0, 0, tela.width, tela.height);
    }

    /* socio: { cartao, data 'dd/mm/aaaa', numero, estado, foto, tema, tipo } */
    async function frente(tela, socio) {
        const tema = TEMAS[socio.tema] || TEMAS.classico;
        const imgs = await preparar(tela, tema.fundo, socio.foto);
        if (!imgs) return;
        const [fundo, foto] = imgs;
        const grande = folhaGrande(1340, 868);
        const ctx = grande.getContext('2d');
        ctx.drawImage(fundo, 0, 0, 1340, 868);

        // "Orgulhosamente" faz parte do fundo; por baixo vai o tipo de sócio. O efetivo é só SÓCIO, como no cartão impresso
        ctx.fillStyle = tema.letra;
        ctx.textAlign = 'left';
        const tipo = (socio.tipo || '').trim();
        escreverAjustado(ctx, !tipo || /^s[óo]cio efetivo$/i.test(tipo) ? 'SÓCIO' : tipo.toLocaleUpperCase('pt-PT'), 77, 784, 66, 'Gilroy-Bold', 600);

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(961, 80, 294, 392, 30);
        ctx.clip();
        if (foto) cobrir(ctx, foto, 961, 80, 294, 392);
        else {
            ctx.fillStyle = '#e4ebf3';
            ctx.fillRect(961, 80, 294, 392);
            ctx.fillStyle = '#a9b6c9';
            ctx.beginPath();
            ctx.arc(1108, 232, 64, 0, 7);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(1108, 452, 118, 124, 0, Math.PI, 0);
            ctx.fill();
        }
        ctx.restore();

        ctx.fillStyle = '#fff';
        ctx.textAlign = 'right';
        const nome = (socio.cartao || '').trim().toLocaleUpperCase('pt-PT');
        const corte = nome.lastIndexOf(' ');
        const linhas = corte > 0 ? [nome.slice(0, corte), nome.slice(corte + 1)] : ['', nome];
        linhas.forEach((l, i) => l && escreverAjustado(ctx, l, 924, 359 + i * 56, 61, 'Gilroy-Bold', 420));
        ctx.font = '61px Gilroy-Bold';
        ctx.fillText((socio.data || '').replaceAll('/', '.'), 924, 473);

        ctx.textAlign = 'center';
        ctx.font = '61px Gilroy-Regular';
        ctx.fillText(socio.numero ? seisDigitos(socio.numero) : '', 1108, 574);
        const provisorio = socio.estado !== 'EFETIVO';
        if (provisorio) { // tem de se ver logo que ainda não é definitivo
            ctx.fillStyle = '#fff';
            ctx.fillRect(938, 588, 340, 62);
            ctx.fillStyle = '#c21d27';
            escreverAjustado(ctx, socio.estado || '', 1108, 636, 48, 'Gilroy-Bold', 310);
        } else ctx.fillText(socio.estado, 1108, 630);
        mostrar(tela, grande);
    }

    /* dados: { numero, prefixo, senha } senha = época paga ('26/27') ou vazio */
    async function verso(tela, dados) {
        const imgs = await preparar(tela, FUNDOS.verso, dados.senha && FUNDOS.senha);
        if (!imgs) return;
        const [fundo, senha] = imgs;
        const grande = folhaGrande(900, 1391);
        const ctx = grande.getContext('2d');
        ctx.drawImage(fundo, 0, 0, 900, 1391);

        if (senha) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(214, 631, 493, 327);
            ctx.clip();
            cobrir(ctx, senha, 214, 631, 493, 327);
            // a época escreve-se por cima, na posição do autocolante impresso (900 x 653)
            const e = 493 / 900;
            ctx.translate(214, 631 - (653 * e - 327) / 2);
            ctx.scale(e, e);
            ctx.textAlign = 'left';
            const [antes, depois = ''] = dados.senha.split('/');
            ctx.fillStyle = ctx.strokeStyle = '#ed1c24';
            ctx.font = '182px Gilroy-Regular';
            ctx.fillText(antes, 216, 463);
            const largura = ctx.measureText(antes).width;
            ctx.font = '182px Gilroy-Bold';
            ctx.lineWidth = 9; // o original é em Gilroy Black
            ctx.lineJoin = 'round';
            ctx.font = '182px Gilroy-Regular';
            ctx.fillText('/', 216 + largura, 463);
            const barra = ctx.measureText('/').width;
            ctx.font = '182px Gilroy-Bold';
            ctx.fillText(depois, 218 + largura + barra, 463);
            ctx.strokeText(depois, 218 + largura + barra, 463);
            ctx.restore();
        } else {
            ctx.fillStyle = '#1D2756';
            ctx.textAlign = 'center';
            ctx.font = '40px Gilroy-Regular';
            ctx.fillText('zona reservada', 460, 806);
        }

        if (dados.numero) {
            // sem prefixo (folha Configuração) o código de barras é o próprio número de sócio
            const numero = dados.prefixo ? dados.prefixo + String(dados.numero).padStart(4, '0') : seisDigitos(dados.numero);
            const barras = codigo128(numero);
            ctx.fillStyle = '#000';
            ctx.textAlign = 'center';
            ctx.font = '100px "Libre Barcode 128 Text"';
            const tamanho = Math.min(190, 100 * (numero.length > 8 ? 640 : 500) / ctx.measureText(barras).width);
            ctx.font = tamanho + 'px "Libre Barcode 128 Text"';
            ctx.textBaseline = 'top';
            ctx.fillText(barras, 460, 985);
        }
        mostrar(tela, grande);
    }

    // um cartão só, como os de crédito: toca-se e ele roda até ao verso, que é ao alto. Estilos em css/cartao.css
    function rodar(caixa) {
        caixa.classList.add('cartao-roda');
        caixa.innerHTML = `
            <button type="button" class="cartao-toque" aria-pressed="false" aria-label="Virar o cartão">
                <span class="cartao-corpo">
                    <span class="cartao-face"><canvas width="1340" height="868" role="img"></canvas></span>
                    <span class="cartao-face cartao-tras"><canvas width="900" height="1391" role="img"></canvas></span>
                </span>
            </button>
            <p class="cartao-dica"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.7L4 15.5M4 20v-4.5h4.5"/></svg><span></span></p>`;
        const botao = caixa.querySelector('button'), dica = caixa.querySelector('.cartao-dica span');
        const [telaFrente, telaVerso] = caixa.querySelectorAll('canvas');
        let x = null, arrastou = false;
        function virar(v) {
            caixa.classList.toggle('virado', v);
            botao.setAttribute('aria-pressed', v);
            telaFrente.setAttribute('aria-hidden', v);
            telaVerso.setAttribute('aria-hidden', !v);
            dica.textContent = v ? 'Toca no cartão para ver a frente' : 'Toca no cartão para ver o verso';
        }
        botao.addEventListener('click', () => { if (!arrastou) virar(!caixa.classList.contains('virado')); arrastou = false; });
        botao.addEventListener('pointerdown', e => { x = e.clientX; arrastou = false; });
        botao.addEventListener('pointerup', e => { // passar o dedo para o lado também vira
            if (x !== null && Math.abs(e.clientX - x) > 35) { virar(!caixa.classList.contains('virado')); arrastou = true; setTimeout(() => { arrastou = false; }, 60); }
            x = null;
        });
        virar(false);
        return { frente: telaFrente, verso: telaVerso, virar };
    }

    // frente e verso numa só imagem, com os cantos redondos dos cartões de crédito
    function juntar(telaFrente, telaVerso) {
        const t = folhaGrande(1460, 868 + 1391 + 180);
        const ctx = t.getContext('2d');
        ctx.fillStyle = '#1D2756';
        ctx.fillRect(0, 0, t.width, t.height);
        [[grandes.get(telaFrente), 60, 60], [grandes.get(telaVerso), 280, 988]].forEach(([img, x, y]) => {
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(x, y, img.width, img.height, 50);
            ctx.clip();
            ctx.drawImage(img, x, y);
            ctx.restore();
        });
        return new Promise(r => t.toBlob(r, 'image/png'));
    }

    return { frente, verso, rodar, juntar, seisDigitos, codigo128 };
})();
