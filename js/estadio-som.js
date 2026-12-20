/* =========================================================
   SOM DO ESTÁDIO
   ---------------------------------------------------------
   Música ambiente e público, só depois de a pessoa carregar em "Ligar o som"
   (os navegadores não deixam tocar nada antes disso).
   A música é original, feita para esta página. Para usar outra, troca o ficheiro
   e põe VOLTA a null: repete do princípio ao fim.
   Há dois temas, os dois originais: o do passeio e um mais calmo, 'detalhe',
   para quando se escolhe um espaço ou uma obra para ver de perto.
   ========================================================= */
const FICHEIRO = 'audio/estadio.mp3?v=2';
// Música do golo: com um ficheiro em audio/ e os segundos a repetir, por exemplo { ficheiro: 'audio/golo.mp3', volta: [0, 12] }.
// Sem ficheiro, sobe a música do estádio.
const GOLO = { ficheiro: 'audio/golo.mp3', volta: [2.6, 24.6] }; // o Hey Baby, em volta, depois do relato
const RELATO = 'audio/golo-estadio.mp3'; // "Gooooolo! É golo do Canicense!" com som de estádio
let relato = null, voz = null, depois = 0;
const DETALHE = 'audio/detalhe.mp3?v=1', VOLTA_D = [.5, 77.3]; // 32 compassos a 100 batidas por minuto
const VOLTA = [.5, 64.5]; // repete estes segundos: 32 compassos a 120 batidas por minuto

function ruido(ctx, seg) {
    const b = ctx.createBuffer(1, ctx.sampleRate * seg, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
}

export function criarSom() {
    let festa = null, fala = 0, t1 = null, t2 = null, detalhe = false, aCaminho = false;
    let ctx = null, geral, musica, gente, ligado = false, alvo = { musica: .8, gente: 1 };
    const chega = (p, v, seg) => { p.cancelScheduledValues(ctx.currentTime); p.setTargetAtTime(v, ctx.currentTime, seg); };

    async function preparar() {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        geral = ctx.createGain(); musica = ctx.createGain(); gente = ctx.createGain();
        geral.gain.value = musica.gain.value = gente.gain.value = 0;
        t1 = ctx.createGain(); t2 = ctx.createGain(); t1.gain.value = 1; t2.gain.value = 0; t1.connect(musica); t2.connect(musica);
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
        s.connect(t1);
        s.start(0, VOLTA ? VOLTA[0] : 0);
    }
    async function trocar() { // passa de um tema para o outro sem corte; o segundo só se vai buscar quando faz falta
        if (!ctx) return;
        if (detalhe && !aCaminho) {
            aCaminho = true;
            try {
                const r = await fetch(DETALHE); if (!r.ok) throw new Error(DETALHE + ': ' + r.status);
                const s = ctx.createBufferSource(); s.buffer = await ctx.decodeAudioData(await r.arrayBuffer()); s.loop = true; [s.loopStart, s.loopEnd] = VOLTA_D; s.connect(t2); s.start(0, VOLTA_D[0]); trocar.pronto = true;
            } catch (err) { aCaminho = false; console.error('estadio-som.js: sem o segundo tema', err); }
        }
        const dois = detalhe && trocar.pronto; chega(t1.gain, dois ? 0 : 1, .7); chega(t2.gain, dois ? .95 : 0, .7);
    }
    function acertar(seg = .6) {
        if (!ctx) return;
        chega(geral.gain, ligado ? .75 : 0, ligado ? .5 : .12);
        chega(musica.gain, alvo.musica, seg);
        chega(gente.gain, alvo.gente, seg);
    }
    async function tocarFesta() {
        const r = await fetch(GOLO.ficheiro); if (!r.ok) throw new Error(GOLO.ficheiro + ': ' + r.status);
        const s = ctx.createBufferSource(); s.buffer = await ctx.decodeAudioData(await r.arrayBuffer()); s.loop = true; if (GOLO.volta) [s.loopStart, s.loopEnd] = GOLO.volta;
        festa?.stop(); festa = s; s.connect(geral); s.start(ctx.currentTime + .2, GOLO.volta ? GOLO.volta[0] : 0);
    }
    return {
        ligar(sim) {
            if (!sim) this.calar();
            ligado = sim;
            if (sim && !ctx) preparar().catch(err => console.error('estadio-som.js: sem música', err)); // o público ouve-se logo
            if (!ctx) return;
            if (detalhe) trocar();
            if (sim) ctx.resume();
            else setTimeout(() => { if (!ligado) ctx.suspend(); }, 700);
            acertar();
        },
        // 'detalhe' quando se escolhe um espaço ou uma obra; no passeio, o tema de sempre
        tema(sim) { if (sim === detalhe) return; detalhe = sim; if (ligado || !sim) trocar(); },
        // durante o jogo ouve-se o público; nas outras partes fica a música, mais baixa
        ambiente(m, g) { alvo = { musica: m, gente: g }; acertar(); },
        // golo no placar: o relato, a bancada a gritar, a corneta e a música
        golo() {
            if (!ctx || !ligado) return;
            if (relato !== false) { // o relato de estádio, gravado: voz no altifalante com eco, a bancada, a corneta e o cântico
                (relato ||= fetch(RELATO).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => ctx.decodeAudioData(b))).then(buf => {
                    if (!ligado) return; const s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = 1.1; s.buffer = buf; s.connect(g); g.connect(geral); s.start(); voz?.stop(); voz = s;
                    chega(musica.gain, .1, .2); clearTimeout(depois); depois = setTimeout(() => { if (!ligado) return; if (GOLO.ficheiro) { chega(musica.gain, 0, .6); tocarFesta().catch(err => { console.error('estadio-som.js: sem música do golo', err); chega(musica.gain, 1, .8); }); } else chega(musica.gain, 1, .8); }, buf.duration * 1000 - 1800); // no fim do relato entra a música do golo
                }, err => { relato = false; console.error('estadio-som.js: sem o relato', err); });
                return;
            }
            const t = ctx.currentTime, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
            s.buffer = ruido(ctx, 4); s.loop = true; b.type = 'bandpass'; b.frequency.setValueAtTime(600, t); b.frequency.linearRampToValueAtTime(1150, t + .8); b.Q.value = .6;
            g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.34, t + .5); g.gain.setValueAtTime(.34, t + 4); g.gain.linearRampToValueAtTime(0, t + 9);
            s.connect(b); b.connect(g); g.connect(geral); s.start(t); s.stop(t + 9.1);
            [4.6, 5.05, 5.5].forEach((d, n) => [466, 554, 698].forEach(f => { const o = ctx.createOscillator(), v = ctx.createGain(), F = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; F.type = 'lowpass'; F.frequency.value = 2200; v.gain.setValueAtTime(0, t + d); v.gain.linearRampToValueAtTime(.05, t + d + .03); v.gain.setValueAtTime(.05, t + d + (n === 2 ? 1.1 : .28)); v.gain.linearRampToValueAtTime(0, t + d + (n === 2 ? 1.3 : .36)); o.connect(F); F.connect(v); v.connect(geral); o.start(t + d); o.stop(t + d + 1.4); }));
            if (GOLO.ficheiro) tocarFesta().catch(err => console.error('estadio-som.js: sem música do golo', err));
            chega(musica.gain, .12, .15); fala = setTimeout(() => chega(musica.gain, festa ? 0 : 1, .5), 4600); // a música baixa para se ouvir o relato e depois sobe
            if (!('speechSynthesis' in window)) return;
            const vozes = speechSynthesis.getVoices(), voz = vozes.find(v => /^pt[-_]PT/i.test(v.lang)) || vozes.find(v => /^pt/i.test(v.lang));
            [['Gooooooolo!', .55, 1.15], ['É golo do Canicense!', .95, 1.2]].forEach(([texto, rate, pitch]) => { const u = new SpeechSynthesisUtterance(texto); u.lang = 'pt-PT'; if (voz) u.voice = voz; Object.assign(u, { rate, pitch, volume: 1 }); speechSynthesis.speak(u); });
        },
        calar() { clearTimeout(fala); clearTimeout(depois); if (voz) { voz.stop(); voz = null; } if (ctx && musica) chega(musica.gain, alvo.musica, .6); if ('speechSynthesis' in window) speechSynthesis.cancel(); if (festa) { festa.stop(); festa = null; } },
        pausa(sim) { if (sim) { clearTimeout(fala); if ('speechSynthesis' in window) speechSynthesis.cancel(); } if (ctx && ligado) sim ? ctx.suspend() : ctx.resume(); }
    };
}
