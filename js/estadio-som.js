/* =========================================================
   SOM DO ESTÁDIO
   ---------------------------------------------------------
   Música ambiente e público, só depois de a pessoa carregar em "Ligar o som"
   (os navegadores não deixam tocar nada antes disso).
   A música é original, feita para esta página. Para usar outra, troca o ficheiro
   e põe VOLTA a null: repete do princípio ao fim.
   ========================================================= */
const FICHEIRO = 'audio/estadio.mp3';
const VOLTA = [.5, .5 + 16 * 4 * 60 / 104]; // repete estes segundos: 16 compassos a 104 batidas por minuto

function ruido(ctx, seg) {
    const b = ctx.createBuffer(1, ctx.sampleRate * seg, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
}

export function criarSom() {
    let ctx = null, geral, musica, gente, ligado = false, alvo = { musica: .8, gente: 1 };
    const chega = (p, v, seg) => { p.cancelScheduledValues(ctx.currentTime); p.setTargetAtTime(v, ctx.currentTime, seg); };

    async function preparar() {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        geral = ctx.createGain(); musica = ctx.createGain(); gente = ctx.createGain();
        geral.gain.value = musica.gain.value = gente.gain.value = 0;
        musica.connect(geral); gente.connect(geral); geral.connect(ctx.destination);
        // público: ruído filtrado que sobe e desce devagar
        [[480, .5, .07], [900, .8, .11], [1500, .7, .05]].forEach(([f, q, v], i) => {
            const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), onda = ctx.createOscillator(), forca = ctx.createGain();
            s.buffer = ruido(ctx, 3 + i * .7); s.loop = true;
            b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
            g.gain.value = v; onda.frequency.value = .06 + i * .045; forca.gain.value = v * .55;
            onda.connect(forca); forca.connect(g.gain); s.connect(b); b.connect(g); g.connect(gente);
            s.start(); onda.start();
        });
        const s = ctx.createBufferSource();
        const r = await fetch(FICHEIRO);
        if (!r.ok) throw new Error(FICHEIRO + ': ' + r.status);
        s.buffer = await ctx.decodeAudioData(await r.arrayBuffer());
        s.loop = true;
        if (VOLTA) [s.loopStart, s.loopEnd] = VOLTA;
        s.connect(musica);
        s.start(0, VOLTA ? VOLTA[0] : 0);
    }
    function acertar(seg = .6) {
        if (!ctx) return;
        chega(geral.gain, ligado ? .75 : 0, ligado ? .5 : .12);
        chega(musica.gain, alvo.musica, seg);
        chega(gente.gain, alvo.gente, seg);
    }
    return {
        ligar(sim) {
            ligado = sim;
            if (sim && !ctx) preparar().catch(err => console.error('estadio-som.js: sem música', err)); // o público ouve-se logo
            if (!ctx) return;
            if (sim) ctx.resume();
            else setTimeout(() => { if (!ligado) ctx.suspend(); }, 700);
            acertar();
        },
        // durante o jogo ouve-se o público; nas outras partes fica a música, mais baixa
        ambiente(m, g) { alvo = { musica: m, gente: g }; acertar(); },
        pausa(sim) { if (ctx && ligado) sim ? ctx.suspend() : ctx.resume(); }
    };
}
