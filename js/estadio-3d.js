/* =========================================================
   MAQUETE 3D DO ESTÁDIO (usada por js/estadio.js)
   ---------------------------------------------------------
   Planta medida na fotografia aérea e pormenores tirados de fotografias e vídeo
   do estádio: três corpos de cobertura em arco, bancos e painéis a nascente,
   edifício dos balneários atrás da baliza sul, estrada ER205 por trás da bancada.
   A ordem das salas dentro do edifício é ilustrativa.

   const estadio = criarEstadio(canvas, { etiquetas, reduzido });
   estadio.ir(passo)      0 a 12, com casas decimais: é o scroll que manda
   estadio.sala(i)        acende uma sala (-1 = nenhuma)
   estadio.led(true)      true = LED novo, false = iluminação antiga
   Medidas em metros. x = comprimento do campo (norte positivo), z = largura, bancada (poente) em z negativo.
   ========================================================= */
import * as THREE from './three-0.170.0/three.module.min.js';

const AZUL = 0x4a80cc, AZUL_PORTO = 0x0a55b0 /* o dos bancos */, BRANCO = 0xe9edf3, COBERTURA = 0x1f78c4, BETAO = 0xb3b0a8, BARRO = 0x7c574d;
const mistura = (a, b, t) => a + (b - a) * t;
const suave = t => t * t * (3 - 2 * t);
const limita = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const degrau = (a, b, v) => suave(limita((v - a) / (b - a)));
const acaso = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); // sempre igual

/* O edifício dos balneários fica 3 m mais para o lado do estacionamento do que nas medidas escritas em baixo: tudo o que está a sul da
   vedação (x < -50,7) é empurrado já na placa gráfica, e o passeio dos quadrados e o passeio liso alargam para preencher o espaço.
   As peças com RIGIDO (mastros, bandeiras, portão, caixotes, pessoas e carros) já estão nas coordenadas finais. */
const PX = [-50.7, 3.05, 2.1, 1.35, .9]; // vedação; largura escrita e aumento dos quadrados; largura escrita e aumento do passeio liso
const empurra = x => x - PX[2] * limita((PX[0] - x) / PX[1]) - PX[4] * limita((PX[0] - PX[1] - x) / PX[3]);
const LZ = [1.2, 29.7, -29.7, -41.2]; // o edifício é 1,2 m mais largo do que nas medidas escritas: estica para o lado da estrada, e o jardim encolhe esse bocadinho
const empurraZ = (X, z) => z - LZ[0] * limita((-54.1 - X) / 1.6) * (z > LZ[2] ? limita((LZ[1] - z) / (LZ[1] - LZ[2])) : limita((z - LZ[3]) / (LZ[2] - LZ[3])));
const puxa0 = X => { let a = X, b = X + PX[2] + PX[4]; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (empurra(m) > X) b = m; else a = m; } return (a + b) / 2; }; // o contrário
{
    const f = n => n.toFixed(3), gl = v => `${v}.x -= ${f(PX[2])} * clamp((${f(PX[0])} - ${v}.x) / ${f(PX[1])}, 0., 1.) + ${f(PX[4])} * clamp((${f(PX[0] - PX[1])} - ${v}.x) / ${f(PX[3])}, 0., 1.);`;
    const glz = v => `${v}.z -= ${f(LZ[0])} * clamp((-54.1 - ${v}.x) / 1.6, 0., 1.) * (${v}.z > ${f(LZ[2])} ? clamp((${f(LZ[1])} - ${v}.z) / ${f(LZ[1] - LZ[2])}, 0., 1.) : clamp((${v}.z - (${f(LZ[3])})) / ${f(LZ[2] - LZ[3])}, 0., 1.));`;
    const troca = (o, k, a, b) => { if (!o[k].includes(a)) throw new Error('three: ' + k); o[k] = o[k].replace(a, b); };
    if (!THREE.ShaderChunk.project_vertex.includes('RIGIDO')) {
        troca(THREE.ShaderChunk, 'project_vertex', 'mvPosition = modelViewMatrix * mvPosition;', `mvPosition = modelMatrix * mvPosition;\n#ifndef RIGIDO\n${gl('mvPosition')}\n#endif\n#ifndef DIREITO\n${glz('mvPosition')}\n#endif\nmvPosition = viewMatrix * mvPosition;`);
        troca(THREE.ShaderChunk, 'worldpos_vertex', 'worldPosition = modelMatrix * worldPosition;', `worldPosition = modelMatrix * worldPosition;\n#ifndef RIGIDO\n${gl('worldPosition')}\n#endif\n#ifndef DIREITO\n${glz('worldPosition')}\n#endif`);
        troca(THREE.ShaderLib.sprite, 'vertexShader', 'vec4 mvPosition = modelViewMatrix[ 3 ];', `vec4 mvPosition = modelMatrix[ 3 ];\n${gl('mvPosition')}\n${glz('mvPosition')}\nmvPosition = viewMatrix * mvPosition;`);
    }
}

// o terraço, a seguir ao passeio: de nível até ao portão e, daí para a porta da rampa do bar, com caimento, sempre mais baixo do que o murete da estrada
const CAI = .14, pisoT = (x, z) => .2 - CAI * Math.pow(limita((-48.5 - x) / 5.25), 1.15) * suave(limita((-37.2 - z) / 4.3));
/* cada passo do scroll: câmara e estado do estádio.
   dia 0 = noite, 1 = dia | piso = metros que sobe o piso de cima do edifício sul | camadas = relvado aberto */
const PASSOS = [
    { de: [47, 12.5, 29], para: [-8, 5.5, -16], dia: 0, led: 1, jogo: 1 },                              // entrada
    { de: [-9, 168, -6], para: [0, 0, -7], dia: 1, led: 0, jogo: 1 },                                  // visto do céu, norte para cima
    { de: [76, 56, 92], para: [-20, -2, -12], dia: 1, led: 0, jogo: 1 },                               // entre a serra e o mar
    { de: [31, 7, -14], para: [-9, 5, -42], dia: 1, led: 0 },                                          // bancada
    { de: [20, 2.9, 19], para: [20, 1.8, 35], dia: 1, led: 0, muro: 1 },                               // à volta do campo: a câmara corre o muro
    { de: [-18, 11.2, -37.4], para: [12, 6.4, -47.9], dia: .62, led: .25, socios: 1 },                     // sócios
    { de: [4, 9.8, -37], para: [.5, 8.7, -49.9], dia: .4, led: .6, cabine: 1 },                       // som e média
    { de: [-31.5, 15.5, -9], para: [-53.2, 5, -41.5], dia: 1, led: 0, vento: 1 },                      // a nossa identidade: as bandeiras e, com o scroll, o brasão da bancada
    { de: [-63.6, 5.4, -51.2], para: [-58.3, .5, -36.5], dia: 1, led: 0, vento: 1, arco: 6 },          // a entrada do Bar do Campo, do lado da estrada
    { de: [-74, 17, 55], para: [-66, -8.6, 8], dia: 1, led: 0, muro: 0, sul: 1, arco: 9 },           // o arraial no estacionamento, de longe, para caber tudo: palco, mesas, balcões e churrascos
    { de: [-38, 8, 32.5], para: [-56, 1.5, 12.5], dia: .2, led: .5, cabines: 1, arco: 17 },           // cabines e átrio, vistos do relvado
    { de: [-40, 18.5, 4], para: [-58.5, 0, 0], dia: .75, led: .2, piso: 15, salas: 1 },                // por dentro, no edifício sul
    { de: [92, 38, 66], para: [4, 8, -4], dia: .72, led: .1, camadas: 1 },                             // debaixo do relvado
    { de: [-38, 7, 29], para: [8, 9.5, -22], dia: 0, led: 1, jogo: 1 }                                 // luzes
];
const PASSO11 = PASSOS[11]; // «Por dentro»: só entra no tour quando se carrega no botão
// segunda vista da identidade: o brasão na parede da bancada
const BRASAO = movel => movel ? { de: [-54.2, 8.3, -39.7], para: [-41, .9, -43.9] } : { de: [-54, 8, -39.8], para: [-41.3, 2.1, -45.6] };
// segunda vista das cabines: o átrio, de frente para o DAE, ao nível dos olhos
const SOM = movel => movel ? { de: [7.5, 15, 0], para: [.8, 5.5, -47] } : { de: [8.5, 13, -10], para: [1, 7.6, -47] }; // a bancada dos sócios inteira, com a cabine ao centro
const ATRIO = movel => movel ? { de: [-52.2, 1.95, 4.2], para: [-57.7, 1.2, 4.2] } : { de: [-53.1, 1.95, 4.15], para: [-57.7, 1.82, 4.22] };
const LINHA = movel => movel ? { de: [-39.5, 3.4, 9.5], para: [-57.2, 1.5, 4.4] } : { de: [-41.5, 2.9, 9], para: [-57.2, 1.7, 4.4] }; // da linha do campo, de frente para o átrio: vê-se onde está o DAE antes de a câmara se aproximar
const CAMPOS = ['dia', 'led', 'socios', 'cabine', 'piso', 'salas', 'camadas', 'jogo', 'muro', 'sul', 'cabines', 'vento'];

export function criarEstadio(tela, { etiquetas = [], reduzido = false } = {}) {
    let sujo = true;
    const movel = matchMedia('(max-width: 767.98px)').matches;
    if (movel) Object.assign(PASSOS[9], { de: [-75, 21, 60], para: [-65, -8.5, 6] }); // o arraial de longe e alto: o parque todo, de um lado ao outro
    if (movel) Object.assign(PASSOS[6], { de: [5.6, 11.2, -31], para: [.75, 6.7, -49.9] }); // a cabine e as duas colunas ao centro
    const desenhador = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' });
    desenhador.localClippingEnabled = true;
    desenhador.toneMapping = THREE.ACESFilmicToneMapping;
    desenhador.shadowMap.enabled = true;
    desenhador.shadowMap.type = THREE.PCFSoftShadowMap;
    desenhador.shadowMap.autoUpdate = false; // só se refaz quando alguma coisa muda de sítio

    const cena = new THREE.Scene();
    cena.fog = new THREE.Fog(0x0b1230, 160, 900);
    const camara = new THREE.PerspectiveCamera(38, 1, .5, 2600); const perto0 = camara.near;
    // onde duas peças de cores diferentes ficam no mesmo plano, ganha sempre a mesma: sem isto, a parede piscava
    const ordem = cor => (Math.imul(cor, 2654435761) >>> 0) % 19 * 1.1 + .6;
    const mat = (cor, mais = {}) => new THREE.MeshStandardMaterial({ color: cor, roughness: .85, metalness: 0, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: ordem(cor), ...mais });
    const PARA_BUS = {}, PARAGENS = []; // o meio de cada placa e o pé do poste, para se saber quando se carrega numa: 0 a de quem sobe, 1 a de quem desce
    const firmes = new Map(), sombraFirme = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); sombraFirme.defines = { RIGIDO: '' };
    const sombraDireita = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); sombraDireita.defines = { RIGIDO: '', DIREITO: '' };
    const direito = g => { g.traverse(o => { if (!o.isMesh) return; const c = o.material.clone(); c.defines = { ...(o.material.defines || {}), RIGIDO: '', DIREITO: '' }; o.material = c; o.customDepthMaterial = sombraDireita; }); return g; }; // nem o alargamento do edifício lhe toca: senão, junto à parede, ficava em losango
    const rigido = g => { // não estica com o passeio: fica onde foi posto
        g.traverse(o => { if (!o.isMesh) return; const m = o.material; if (!m.defines || !('RIGIDO' in m.defines)) { if (!firmes.has(m)) { const c = m.clone(); c.defines = { ...(m.defines || {}), RIGIDO: '' }; firmes.set(m, c); } o.material = firmes.get(m); } o.customDepthMaterial = sombraFirme; });
        return g;
    };
    const caixa = (w, h, d, m, x = 0, y = 0, z = 0) => {
        const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        o.position.set(x, y, z);
        o.castShadow = o.receiveShadow = true;
        return o;
    };
    const tubo = (r, h, m, x, y, z) => {
        const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), m);
        o.position.set(x, y, z);
        o.castShadow = true;
        return o;
    };
    const tuboDe = (A, B, r, m) => { // tubo redondo de um ponto a outro
        const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 16), m); o.position.copy(a).lerp(b, .5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); o.castShadow = o.receiveShadow = true; return o; };
    /* o que faz uma porta parecer porta: a folga à volta, três gonzos soldados e ferragem de oficina: manete de varão em U ou puxador de tubo, em chapa aparafusada, e o canhão com escudo; as de ferro têm a chapa pintada e, por dentro, o aro de cantoneira.
       A folha nasce no eixo dos gonzos: W para o lado s, H para cima a partir de y0, e de espessura. eixo: por onde corre a largura. dobra: de que lado se veem os gonzos */
    const inoxF = mat(0xc9ced3, { metalness: .5, roughness: .3, emissive: 0xc9ced3, emissiveIntensity: .07 }), borrachaF = mat(0x17191d, { roughness: .95 }), acoF = mat(0x9ba2a8, { metalness: .2, roughness: .5, emissive: 0x9ba2a8, emissiveIntensity: .1 }) /* chapa de aço zincado, baça */, tuboF = mat(0xd3d8dc, { metalness: .25, roughness: .34, emissive: 0xd3d8dc, emissiveIntensity: .12 }) /* varão de aço escovado */;
    /* sombras de contacto: onde duas peças se encostam a luz não entra, e é isso que as assenta. Faixas e manchas esbatidas, por cima da sombra do sol */
    const SOMBRAS = {}, sombraM = (tipo, forca) => { const c9 = tipo + forca; if (SOMBRAS[c9]) return SOMBRAS[c9]; const m = new THREE.MeshBasicMaterial({ color: 0x05080f, transparent: true, opacity: forca, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
        const W = tipo === 'faixa' ? 4 : 128, H = 128, im = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a; if (tipo === 'faixa') a = Math.pow(y / (H - 1), 2.2); else { const u = Math.abs(x / (W - 1) * 2 - 1), w = Math.abs(y / (H - 1) * 2 - 1), b = tipo === 'carro' ? .3 : .8, f = t => { const k = Math.min(1, Math.max(0, (1 - t) / b)); return k * k * (3 - 2 * k); }; a = f(u) * f(w); } const i = (y * W + x) * 4; im[i] = im[i + 1] = im[i + 2] = 255; im[i + 3] = Math.round(a * 255); }
        m.map = new THREE.DataTexture(im, W, H); m.map.magFilter = m.map.minFilter = THREE.LinearFilter; m.map.needsUpdate = true; return SOMBRAS[c9] = m; };
    const sombraF = (tipo, forca, A, B, C, D) => { // de A a B a parte de baixo da imagem, de D a C a de cima (na faixa, a mais escura)
        const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, ...C, ...A, ...C, ...D], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)).setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(18).fill(.577), 3)), sombraM(tipo, forca)); o.renderOrder = 1; o.userData.vivo = o.userData.sombraC = true; return o; };
    const sombraCarro = (L, W) => { const g = new THREE.Group(), q = (tipo, f, a, b, y) => g.add(sombraF(tipo, f, [-a, y, b], [a, y, b], [a, y, -b], [-a, y, -b])); q('carro', .62, L / 2 + .16, W / 2 + .16, .014); q('mancha', .45, L / 2 + .75, W / 2 + .7, .01); return g; };
    const TINTAS_F = new Map(), tintaFerro = m0 => { // tinta de esmalte sobre chapa: brilho baixo, pequenas ondas, pó em baixo e a ferrugem a picar nos cantos e ao pé da fechadura
        if (TINTAS_F.has(m0)) return TINTAS_F.get(m0); const cor = '#' + m0.color.getHexString(), W = movel ? 256 : 512, H = W * 2; let n = 11; const s9 = () => (n = n * 16807 % 2147483647) / 2147483647;
        const picos = Array.from({ length: 46 }, () => { const u = s9(); return u < .55 ? [s9() * W, H - Math.pow(s9(), 2) * H * .09, .6 + s9() * 2.2] : u < .8 ? [(s9() < .5 ? s9() * .02 : 1 - s9() * .02) * W, s9() * H, .5 + s9() * 1.6] : [W * (.86 + s9() * .1), H * (.5 + s9() * .08), .4 + s9() * 1.1]; });
        const map = pintar(W, H, (c, a, b) => { c.fillStyle = cor; c.fillRect(0, 0, a, b);
            for (let i = 0; i < 34; i++) { const x = s9() * a, y = s9() * b, q = a * (.15 + s9() * .35), t = s9() < .5 ? '255,255,255' : '0,0,0', g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, `rgba(${t},.03)`); g.addColorStop(1, `rgba(${t},0)`); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); } // o sol e as demãos, sem riscas
            { const m = a * .042; c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = a / 340; c.strokeRect(m, m, a - 2 * m, b - 2 * m); c.strokeStyle = 'rgba(255,255,255,.07)'; c.strokeRect(m + a / 300, m + a / 300, a - 2 * m, b - 2 * m); } // o vinco da chapa dobrada, a toda a volta
           
            const g = c.createLinearGradient(0, b * .8, 0, b); g.addColorStop(0, 'rgba(120,112,98,0)'); g.addColorStop(1, 'rgba(120,112,98,.26)'); c.fillStyle = g; c.fillRect(0, b * .8, a, b * .2); // pó e salpicos da chuva
            picos.forEach(([x, y, q]) => { q *= a / 512; c.fillStyle = 'rgba(104,58,32,.85)'; c.beginPath(); c.ellipse(x, y, q, q * 1.3, 0, 0, 7); c.fill(); if (q > a / 420) { const e = c.createLinearGradient(0, y, 0, y + q * 14); e.addColorStop(0, 'rgba(112,66,38,.3)'); e.addColorStop(1, 'rgba(112,66,38,0)'); c.fillStyle = e; c.fillRect(x - q * .4, y, q * .8, q * 14); } }); });
        const bump = pintar(W / 2, H / 2, (c, a, b) => { c.fillStyle = '#808080'; c.fillRect(0, 0, a, b); { const m = a * .022; c.fillStyle = '#6c6c6c'; for (let k = 0; k <= 14; k++) [m, a - m].forEach(x => { c.beginPath(); c.arc(x, mistura(m, b - m, k / 14), a / 130, 0, 7); c.fill(); }); for (let k = 1; k < 7; k++) [m, b - m].forEach(y => { c.beginPath(); c.arc(mistura(m, a - m, k / 7), y, a / 130, 0, 7); c.fill(); }); } /* os pontos de soldadura */ for (let i = 0; i < 26; i++) { const x = s9() * a, y = s9() * b, q = a * (.12 + s9() * .3), g = c.createRadialGradient(x, y, 0, x, y, q), t = s9() < .5 ? 255 : 0; g.addColorStop(0, `rgba(${t},${t},${t},.1)`); g.addColorStop(1, `rgba(${t},${t},${t},0)`); c.fillStyle = g; c.fillRect(0, 0, a, b); } }); // a chapa nunca é um espelho: tem barrigas
        const m = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: .42, metalness: .12 }); TINTAS_F.set(m0, m); return m; };
    const ferragens = (g, { W, H, e = .05, s = 1, eixo = 'z', y0 = 0, dx0 = 0, yM = 1.03, faces = [-1, 1], manete = true, dobra = 1, vedante = true, puxador = 0, relevo = .0026, ferro: corF = null, metal = tuboF }) => {
        const P = (x, y, d) => eixo === 'z' ? [dx0 + x, y0 + y, s * d] : [s * d, y0 + y, dx0 + x], q = (a, h, l, m, x, y, d) => { const o = eixo === 'z' ? caixa(a, h, l, m, ...P(x, y, d)) : caixa(l, h, a, m, ...P(x, y, d)); g.add(o); return o; };
        const cano = (A, B, c, m = metal, n = movel ? 8 : 14) => { const a = new THREE.Vector3(...P(...A)), b = new THREE.Vector3(...P(...B)), o = new THREE.Mesh(new THREE.CylinderGeometry(c, c, a.distanceTo(b), n), m); o.position.copy(a).lerp(b, .5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); o.castShadow = o.receiveShadow = true; g.add(o); };
        if (vedante) q(e * .45, H + .012, W + .016, borrachaF, 0, H / 2, W / 2);
        const xD = dobra * (e / 2 + .007); if (dobra) (H > 1.6 ? [.22, H * .5, H - .22] : [.2, H - .2]).forEach(y => { cano([xD, y - .055, 0], [xD, y + .055, 0], .011); [-.058, .058].forEach(d => cano([xD, y + d - .004, 0], [xD, y + d + .004, 0], .014)); q(.004, .1, .045, metal, dobra * (e / 2 + .001), y, .026); });
        const sombraQ = (k, tipo, f, y1, y2, d1, d2, dx = .0024, deitada) => { const x = k * (e / 2 + dx), a = P(x, y1, d1), b = P(x, y1, d2), c = P(x, y2, d2), d = P(x, y2, d1); g.add(deitada ? sombraF(tipo, f, b, c, d, a) : sombraF(tipo, f, a, b, c, d)); };
        if (vedante && dobra) { const k = -dobra; sombraQ(k, 'faixa', .62, H - .26, H, 0, W, relevo); sombraQ(k, 'faixa', .45, 0, H, 0, .1, relevo, true); sombraQ(k, 'faixa', .3, .2, 0, 0, W, relevo); }
        const paraf = (x, y, d, k, c = .0085) => { cano([x, y, d], [x + k * .0015, y, d], c * 1.5, acoF, 12); cano([x, y, d], [x + k * .008, y, d], c, acoF, 6); }; // parafuso sextavado, com anilha
        faces.forEach(k => { const X = d => k * (e / 2 + d), dM = W - .085; if (!manete) return;
            const cilindro = y => { cano([X(0), y, dM], [X(.007), y, dM], .027, acoF, 20); cano([X(.007), y, dM], [X(.013), y, dM], .021, acoF, 20); cano([X(.012), y, dM], [X(.0165), y, dM], .0115, inoxF, 16); q(.002, .013, .003, borrachaF, X(.017), y, dM); }; // escudo de proteção em aço maciço, canhão e ranhura
            if (k === puxador) { // por fora: puxador de tubo ao alto, soldado a duas sapatas aparafusadas, e o canhão por baixo
                const a = yM + .07, b = yM + .43; sombraQ(k, 'mancha', .55, a - .1, b + .02, dM - .085, dM + .035); cano([X(.062), a, dM], [X(.062), b, dM], .0145); [a + .035, b - .035].forEach(y => { cano([X(0), y, dM], [X(.062), y, dM], .0115); q(.006, .075, .05, acoF, X(.003), y, dM); [-.026, .026].forEach(u => paraf(X(.006), y + u, dM, k, .0062)); }); cilindro(yM - .04);
            } else { // manete de varão grosso, dobrada em U, numa chapa quadrada com quatro parafusos
                sombraQ(k, 'mancha', .5, yM - .1, yM + .035, dM - .2, dM + .07); sombraQ(k, 'mancha', .4, yM - .155, yM - .07, dM - .05, dM + .045); q(.006, .1, .078, acoF, X(.003), yM, dM); [-1, 1].forEach(u => [-1, 1].forEach(v => paraf(X(.006), yM + u * .036, dM + v * .027, k, .0055)));
                cano([X(.004), yM, dM], [X(.02), yM, dM], .0185, acoF, 20); cano([X(.01), yM, dM], [X(.066), yM, dM], .0115); cano([X(.066), yM, dM + .0115], [X(.066), yM, dM - .15], .0115); cano([X(.066), yM, dM - .145], [X(.016), yM, dM - .145], .0115); cilindro(yM - .105);
            }
        });
        if (corF) { // porta de ferro: chapa lisa pintada, soldada a um aro de cantoneira que se vê do lado de dentro
            const X = -dobra * (e / 2), tinta9 = tintaFerro(corF), o = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateY((eixo === 'z' ? 1 : 0) * Math.PI / 2), tinta9), o2 = o.clone(); [[o, 1], [o2, -1]].forEach(([m, k]) => { m.position.set(...P(k * (e / 2 + .0012), H / 2, W / 2)); m.rotation.y = k < 0 ? Math.PI : 0; m.receiveShadow = true; g.add(m); });
            const x9 = dobra * (e / 2 + .012); [[.02, H - .04, .04, H / 2, .02], [.02, H - .04, .04, H / 2, W - .02]].forEach(([a, h, l, y, d]) => q(a, h, l, corF, x9, y, d)); [.04, H * .5, H - .04].forEach(y => q(.02, .04, W - .08, corF, x9, y, W / 2)); }
        return g; };
    const dobrado = (pts, r, m) => { // corrimão numa peça só, com as curvas dobradas, sem juntas
        const P = pts.map(q => new THREE.Vector3(...q)), c = new THREE.CurvePath(), g = new THREE.Group(), N = P.length - 1; let u = P[0];
        for (let n = 1; n < N; n++) { const e = P[n].clone().lerp(P[n - 1], .07 / P[n].distanceTo(P[n - 1])), f = P[n].clone().lerp(P[n + 1], .07 / P[n].distanceTo(P[n + 1])); c.add(new THREE.LineCurve3(u, e)); c.add(new THREE.QuadraticBezierCurve3(e, P[n], f)); u = f; } c.add(new THREE.LineCurve3(u, P[N]));
        const o = new THREE.Mesh(new THREE.TubeGeometry(c, Math.min(320, Math.round(c.getLength() * 32)), r, 12), m); o.castShadow = o.receiveShadow = true; g.add(o); return g; };
    const canos = (pts, r, m) => { // corrimão corrido em tubo redondo, com as dobras boleadas
        const g = new THREE.Group(); pts.forEach((p, n) => { const e = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); e.position.set(...p); g.add(e); if (n) g.add(tuboDe(pts[n - 1], p, r, m)); }); return g; };
    /* bonecos articulados, sempre a fazer alguma coisa. de: [x, chão, z]; ry: para onde estão virados (0 = +z); assento: altura do banco;
       ate: [x, z, ry] para andarem de um sítio ao outro, com uma pausa em cada ponta; tem: 'copo' ou 'taco' */
    // o mesmo formato para toda a gente: cabeça redonda, corpo em cápsula, pernas num bloco só e braços com manga; as senhoras têm saia
    const VIVOS = [], G9 = { tronco: new THREE.CapsuleGeometry(.26, .34, 4, 14), cab: new THREE.SphereGeometry(.19, 16, 12), manga: new THREE.CapsuleGeometry(.068, .22, 4, 10).translate(0, -.12, 0), braco: new THREE.CapsuleGeometry(.054, .22, 4, 10).translate(0, -.12, 0), pernas: new THREE.BoxGeometry(.38, .74, .25), coxa: new THREE.BoxGeometry(.38, .44, .22), canela: new THREE.BoxGeometry(.36, .42, .2), saia: new THREE.CylinderGeometry(.2, .36, .7, 18) }, M9 = new Map();
    const tinta = c => M9.get(c) || M9.set(c, mat(c, { emissive: c, emissiveIntensity: .2 })).get(c);
    const boneco = (onde, [x, y, z], cor, acao, { ry = 0, assento = 0, ate, tem, pausa = 5, calca = 0x23314f, mulher } = {}) => {
        const n = VIVOS.length, g = new THREE.Group(), corpo = new THREE.Group(), tronco = new THREE.Group(), cab = new THREE.Group(), pele = tinta([0xc99a78, 0xd9ad8c, 0xa9785a][n % 3]), p = (geo, m, pai, px = 0, py = 0, pz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = true; pai.add(o); return o; };
        const anca = assento ? assento + .1 : .74; corpo.position.y = anca; g.add(corpo); corpo.add(tronco);
        p(G9.tronco, tinta(cor), tronco, 0, .29); cab.position.y = .84; tronco.add(cab); p(G9.cab, pele, cab);
        const bracos = [-1, 1].map(k => { const b = new THREE.Group(), a = new THREE.Group(); b.position.set(k * .3, .5, 0); a.position.y = -.26; p(G9.manga, tinta(cor), b); p(G9.braco, pele, a); b.add(a); tronco.add(b); return { b, a }; });
        const c9 = new THREE.Group(), a9 = new THREE.Group(), pernas = [{ c: c9, a: a9 }, { c: new THREE.Group(), a: new THREE.Group() }]; corpo.add(c9);
        if (mulher) { // saia e rabo-de-cavalo ruivo
            p(G9.saia, tinta(calca), c9, 0, -.36); const ruivo = tinta(0xb8481a), topo = p(new THREE.SphereGeometry(.205, 18, 12, 0, 6.3, 0, 1.6), ruivo, cab, 0, .012, -.02), laco = p(new THREE.TorusGeometry(.055, .02, 6, 12), tinta(0xf4f6f8), cab, 0, .09, -.22), rabo = p(new THREE.CapsuleGeometry(.07, .34, 4, 10), ruivo, cab, 0, -.13, -.29); topo.rotation.x = -.5; laco.rotation.x = .5; rabo.rotation.x = .16;
        } else if (assento) { p(G9.coxa, tinta(calca), c9, 0, -.2); a9.position.y = -.4; p(G9.canela, tinta(calca), a9, 0, -.19); c9.add(a9); c9.rotation.x = -1.5; a9.rotation.x = Math.min(1.5, 1.5 * assento / .5); }
        else p(G9.pernas, tinta(calca), c9, 0, -.37);
        let taco = null; if (tem === 'copo') p(new THREE.CylinderGeometry(.035, .03, .12, 8), tinta(0xf2c75a), bracos[1].a, 0, -.31, .05).rotation.x = 1.4;
        if (tem === 'taco') { taco = new THREE.Group(); p(new THREE.CylinderGeometry(.009, .018, 1.45, 6), tinta(0xd8b27a), taco); g.add(taco); }
        g.position.set(x, y, z); g.rotation.y = ry; g.userData.vivo = true; onde.add(g);
        VIVOS.push({ g, corpo, tronco, cab, bracos, pernas, taco, acao, anca, sentado: !!assento, f: n * 1.73, v: .85 + (n * 7 % 5) * .07, A: [x, z, ry], B: ate, pausa });
        return g;
    };
    const ANDAR = .75; // metros por segundo, a passear
    function animarVivos(agora) {
        const S = reduzido ? 2.3 : agora / 1000, lado = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
        VIVOS.forEach(o => {
            for (let q = o.g; q; q = q.parent) if (!q.visible) return;
            const T = S * o.v + o.f, { g, corpo, tronco, cab, bracos, pernas, taco } = o, pose = (k, ombro, abre, cotovelo) => { bracos[k].b.rotation.set(ombro, 0, (k ? 1 : -1) * abre); bracos[k].a.rotation.x = cotovelo; };
            let acao = o.acao; corpo.position.y = o.anca + Math.sin(T * 1.7) * .006; tronco.rotation.set(.02, 0, 0); tronco.position.z = 0; cab.rotation.set(0, 0, 0);
            if (!o.sentado) pernas.forEach(({ c, a }) => { c.rotation.x = a.rotation.x = 0; });
            if (o.andar) { const w = o.passo * 4.6; pernas.forEach(({ c: q }, n) => { q.rotation.x = -Math.sin(w + n * Math.PI) * .32; }); pose(0, Math.sin(w) * .45, .06, -.3); pose(1, -Math.sin(w) * .45, .06, -.3); corpo.position.y += Math.abs(Math.sin(w)) * .025 - .015; cab.rotation.y = Math.sin(T * .7) * .2; return; }
            if (o.B) { // vai e vem
                const [ax, az, ar] = o.A, [bx, bz, br = ar] = o.B, L = Math.hypot(bx - ax, bz - az), d = L / ANDAR, ciclo = 2 * (d + o.pausa), c = (S + o.f * 3) % ciclo, volta = c > ciclo / 2, e = c % (ciclo / 2), u = limita((e - o.pausa) / d), k = volta ? 1 - u : u, rumo = volta ? Math.atan2(ax - bx, az - bz) : Math.atan2(bx - ax, bz - az), parado = volta ? br : ar, chega = volta ? ar : br;
                g.position.x = mistura(ax, bx, k); g.position.z = mistura(az, bz, k);
                const vira = suave(limita((e - o.pausa + .25) / .5)), fim = suave(limita((e - o.pausa - d + .4) / .4)); g.rotation.y = lado(lado(parado, rumo, vira), chega, fim);
                if (e > o.pausa && u < 1) { // a andar
                    const w = (e - o.pausa) * ANDAR * 4.6; pernas.forEach(({ c: q, a }, n) => { const h = Math.sin(w + n * Math.PI); q.rotation.x = -h * .32; });
                    pose(0, Math.sin(w) * .45, .06, -.3); pose(1, -Math.sin(w) * .45, .06, -.3); corpo.position.y += Math.abs(Math.sin(w)) * .025 - .015; cab.rotation.y = Math.sin(T * .7) * .2; return;
                }
            }
            if (acao === 'conversa') { const fala = suave(limita(Math.sin(T * .9) * 1.6 + .5)); tronco.rotation.y = Math.sin(T * .7) * .1; cab.rotation.set(mistura(Math.max(0, Math.sin(T * 4)) * .2, Math.sin(T * 5.5) * .06, fala), Math.sin(T * 1.1) * .16, 0); pose(0, mistura(-.1, -.5 + Math.sin(T * 3.1) * .22, fala), .08, mistura(-.3, -1.2 + Math.sin(T * 4.3) * .4, fala)); pose(1, mistura(-.1, -.55 + Math.sin(T * 2.7 + 1) * .25, fala), .1, mistura(-.35, -1.15 + Math.sin(T * 3.7 + 2) * .45, fala)); }
            else if (acao === 'escreve') { const pensa = suave(limita(Math.sin(T * .45) * 3 - 1.8)); tronco.rotation.x = .1 - pensa * .12; cab.rotation.set(.14 - pensa * .25, Math.sin(T * .5) * .12 + pensa * .5, 0); [0, 1].forEach(k => pose(k, -.75 + Math.sin(T * 9 + k * 2) * .025, -.06, -.85 + Math.sin(T * 13 + k * 1.9) * .07 * (1 - pensa))); if (pensa) pose(1, mistura(-.75, -1.1, pensa), -.1, mistura(-.85, -1.9, pensa)); }
            else if (acao === 'cozinha') { tronco.rotation.x = .12; tronco.rotation.y = Math.sin(T * .6) * .12; cab.rotation.set(.35, Math.sin(T * .6) * .15, 0); pose(1, -.85 + Math.sin(T * 4) * .13, .02 + Math.cos(T * 4) * .13, -.65 + Math.cos(T * 4) * .1); pose(0, -.6, .02, -.8 + Math.sin(T * 1.3) * .08); }
            else if (acao === 'grelha') { const vira2 = suave(limita(Math.sin(T * 1.5) * 2 - .7)); tronco.rotation.x = .14; tronco.rotation.y = Math.sin(T * .5) * .28; cab.rotation.x = .3; pose(1, -1 - vira2 * .25, .05, -.35 - vira2 * .7); pose(0, -.35, .12, -1.1 + Math.sin(T) * .1); }
            else if (acao === 'empurra') { const { passo = 0, leva = 0 } = g.userData, w = passo * 3.4; tronco.rotation.x = .05 + leva * .14; pernas[0].c.rotation.x = Math.sin(w) * .34 * leva; corpo.position.y += Math.abs(Math.sin(w)) * .025 * leva; [0, 1].forEach(k => pose(k, mistura(-.08, -1.1, leva), mistura(.06, -.02, leva), mistura(-.2, -.3, leva))); }
            else if (acao === 'lava') { tronco.rotation.x = .2; cab.rotation.set(.4, Math.sin(T * .7) * .1, 0); [0, 1].forEach(k => pose(k, -.8 + Math.sin(T * 5 + k * Math.PI) * .16, -.08, -.6 + Math.cos(T * 5 + k * Math.PI) * .14)); }
            else if (acao === 'bebe') { const q = suave(limita(Math.sin(T * .8) * 2.6 - 1.3)), ri = Math.max(0, Math.sin(T * .8 + 2.5)); pose(1, mistura(-.55, -1.15, q), mistura(.05, -.05, q), mistura(-1.1, -1.95, q)); pose(0, -.45 * ri - .15, .06, -.5 - ri * .5); cab.rotation.set(-q * .22, Math.sin(T * .6) * .35 * (1 - q), 0); tronco.rotation.y = Math.sin(T * .5) * .12; }
            else if (acao === 'observa') { const ap = suave(limita(Math.sin(T * .55) * 3 - 1.7)); cab.rotation.set(Math.sin(T * .4) * .14, Math.sin(T * .7) * .45 * (1 - ap), 0); tronco.rotation.y = Math.sin(T * .35) * .14; pose(1, mistura(-.08, -1.45, ap), .06, mistura(-.2, -.1, ap)); pose(0, -.35, -.1, -1.35 + Math.sin(T * .9) * .05); }
            else if (acao === 'matraquilhos') { tronco.rotation.x = .22 + Math.sin(T * 3) * .04; tronco.rotation.y = Math.sin(T * 5) * .12; cab.rotation.set(.35, Math.sin(T * 2.3) * .25, 0); [0, 1].forEach(k => pose(k, -.85 + Math.sin(T * (6 + k) + k * 2) * .16, .12, -.75 + Math.sin(T * (11 + k * 2)) * .22)); corpo.position.y += Math.abs(Math.sin(T * 3)) * .02; }
            else if (acao === 'bilhar') { // passa giz, debruça-se, aponta e dá a tacada
                const c = (T * .9) % 9, baixo = suave(limita((c - 2.6) / .9)) * (1 - suave(limita((c - 7.9) / .9))), tac = c > 6.9 && c < 7.5 ? Math.sin((c - 6.9) / .6 * Math.PI) * .34 : c > 3.5 && c < 6.9 ? Math.sin((c - 3.5) * 3.4) * .07 : 0;
                tronco.rotation.x = baixo * .95; tronco.position.z = -baixo * .12; cab.rotation.set(-baixo * .75 + (1 - baixo) * .12, (1 - baixo) * Math.sin(T * .9) * .4, 0); pernas[0].c.rotation.x = -baixo * .25; pernas[1].c.rotation.x = baixo * .3;
                pose(0, mistura(-.95, -1.9, baixo), mistura(-.12, 0, baixo), mistura(-1.1 + Math.sin(T * 7) * .06, -.15, baixo)); pose(1, mistura(-.45, -.35 - tac * .8, baixo), .06, mistura(-.95, -1.2 + tac * 1.2, baixo));
                taco.rotation.x = baixo * 1.5; taco.position.set(mistura(.26, .16, baixo), mistura(.74, 1.02, baixo), mistura(.3, .52, baixo) + tac);
            }
        });
    }
    // muitas cópias da mesma peça num só desenho. itens: [x, y, z, escala|[sx,sy,sz], cor, rotaçãoY, rotaçãoX, rotaçãoZ]
    let naBaia = () => false; // a entrada de terra do lado esquerdo da estrada: aí não nascem plantas
    const repetir = (geo, material, itens, todos = false) => {
        if (!todos) itens = itens.filter(q => !naBaia(q[0], q[2]));
        const m = new THREE.InstancedMesh(geo, material, itens.length), o = new THREE.Object3D(), c = new THREE.Color();
        itens.forEach(([x, y, z, s = 1, cor, ry = 0, rx = 0, rz = 0], i) => {
            o.position.set(x, y, z);
            o.rotation.set(rx, ry, rz);
            Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s);
            o.updateMatrix();
            m.setMatrixAt(i, o.matrix);
            if (cor !== undefined) m.setColorAt(i, c.set(cor));
        });
        m.castShadow = m.receiveShadow = true;
        return m;
    };
    const pintar = (w, h, fazer) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        fazer(c.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        return t;
    };

    /* ---------- céu, estrelas e luz natural ---------- */
    const ceu = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 20), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { cima: { value: new THREE.Color() }, baixo: { value: new THREE.Color() } },
        vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec3 p; uniform vec3 cima, baixo; void main(){ gl_FragColor = vec4(mix(baixo, cima, pow(clamp(p.y * 1.9 + .06, 0., 1.), .62)), 1.);\n#include <colorspace_fragment>\n }'
    }));
    cena.add(ceu);
    const pontos = [];
    for (let i = 0; i < 700; i++) {
        const a = acaso() * Math.PI * 2, y = .06 + acaso() * .94, r = Math.sqrt(1 - y * y);
        pontos.push(Math.cos(a) * r * 1800, y * 1800, Math.sin(a) * r * 1800);
    }
    const estrelas = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pontos, 3)),
        new THREE.PointsMaterial({ color: 0xffffff, size: 1.7, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    cena.add(estrelas);

    const ambiente = new THREE.HemisphereLight(0xbfd8ff, 0x54483c, 1);
    const sol = new THREE.DirectionalLight(0xfff0d8, 2);
    sol.position.set(70, 90, 78);
    sol.castShadow = true;
    sol.shadow.mapSize.setScalar(Math.min(desenhador.capabilities.maxTextureSize, movel ? 2048 : 4096)); // sombras finas: com menos, as beiras ficavam em serrilha
    Object.assign(sol.shadow.camera, { left: -78, right: 78, top: 72, bottom: -72, near: 10, far: 300 });
    sol.shadow.bias = -.0006;
    sol.shadow.normalBias = .045;
    cena.add(ambiente, sol);

    /* ---------- estrada, encosta e mar ---------- */
    // eixo da ER205, medido na fotografia aérea: [x, z], já nas posições finais, para a curva sair seguida, sem bicos
    const ESTRADA = [[178, -97], [178.3, -78], [177.8, -57], [175.2, -45.2], [167.8, -35.6], [157, -30], [145, -29.3], [125, -33.5], /* a norte sobe até ao topo e aí vira à esquerda */ [101, -41], [79, -50], [64, -56], [41, -63], [26, -65.6], [0, -64.6], [-18, -60.4], [-37, -55.4], [-57, -49.6], [-79, -41], [-98, -39], [-120, -41], [-145, -43.4], [-170, -45.8], [-192, -48], [-207, -50.4], [-221, -56], [-232.5, -65.5], [-241, -79], [-246.5, -96], [-249, -118], [-248.5, -148], [-245, -190], [-238, -258]]; // a sul da rampa desce sempre a direito, como na rua, e só lá ao fundo vira à direita, numa curva larga, para o Caniço e deixa de se ver, atrás da encosta
    const desceMar = x => 34.3 * limita((-80 - x) / 165); // daqui para baixo, sempre inclinada até ao mar
    // a estrada sobe sempre, de sul para norte, sem patamares: [x, altura], ligados por uma curva que nunca desce
    // medida nas posições finais: do fundo da rampa do parque até ao cimo da bancada a inclinação é sempre a mesma, sem patamares
    const SUBIDA = [[-250, -28], [-200, -17.8], [-165, -13.08], [-124, -8.23], [-83, -3.38], [-42, 1.47], [-1, 6.32], [40, 11.17], [70, 14.71], [130, 21.8] /* sempre a mesma inclinação, sem patamar no portão, até ao topo */, [160, 25.2], [182, 26.6], [200, 26.8]];
    const inclina8 = SUBIDA.slice(1).map((b, i) => (b[1] - SUBIDA[i][1]) / (b[0] - SUBIDA[i][0])), tang8 = SUBIDA.map((_, i) => !i || i === SUBIDA.length - 1 ? 0 : 2 * inclina8[i - 1] * inclina8[i] / (inclina8[i - 1] + inclina8[i]));
    const sobe8 = x => {
        if (x <= SUBIDA[0][0]) return SUBIDA[0][1];
        const i = SUBIDA.findIndex(q => q[0] >= x); if (i < 0) return SUBIDA.at(-1)[1];
        const [a, ya] = SUBIDA[i - 1], [b, yb] = SUBIDA[i], h = b - a, t = (x - a) / h, t2 = t * t, t3 = t2 * t;
        return ya * (2 * t3 - 3 * t2 + 1) + h * tang8[i - 1] * (t3 - 2 * t2 + t) + yb * (3 * t2 - 2 * t3) + h * tang8[i] * (t3 - t2);
    };
    const alturaEstrada = x => sobe8(empurra(x)); // já com a descida até ao mar, sem mudar de inclinação de repente
    const curva = (() => { /* por trás da Central e até ao portão, a estrada vai a direito nas posições finais: o passeio alargado não lhe faz curva */
        const P = new THREE.CatmullRomCurve3(ESTRADA.map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(420).map(q => { const x = puxa0(q.x); return new THREE.Vector3(x, alturaEstrada(x), q.z); });
        const F = q => empurra(q.x);
        { // o eixo nas posições finais, medido na vista aérea com o campo por escala: [x, z]. Da entrada do parque até ao acesso novo é uma reta só, sem esses; por trás da Central a estrada afasta-se da bancada e só depois vira
            const M = [[-205, -50.1], [-100, -37], [-21, -61], [-12, -63.55], [-3, -65.45], [6, -66.4], [13, -66.5], [20, -66], [27, -64.7], [33, -63], [170, -19.8]] /* 18,4 m da beira do relvado à vedação da estrada, a pedido */;
            const cru = X => { const i = limita(M.findIndex(q => q[0] >= X), 1, M.length - 1), [a, za] = M[i - 1], [b, zb] = M[i]; return mistura(za, zb, (X - a) / (b - a)); }, liso = X => { let s9 = 0, p9 = 0; const L = mistura(14, 4, degrau(-62, -36, X)); for (let d = -12; d <= 12; d++) { const g = Math.exp(-d * d / 32); s9 += g * cru(X + d * L / 4); p9 += g; } return s9 / p9; }; // a esquina junto à entrada do parque é uma curva larga
            P.forEach(q => { const X = F(q); if (q.z < 0 && X > -205 && X < 150) q.z = mistura(q.z, liso(X), degrau(-205, -175, X) * (1 - degrau(110, 150, X))); }); }
        return new THREE.CatmullRomCurve3(P); })();
    curva.arcLengthDivisions = 2400;
    const LARGA0 = X => .3 * degrau(-264, -240, X) /* largura igual em toda a estrada, sem esses no muro: oito metros e pouco, duas faixas de quatro, medidos na vista aérea */, ALARGA = [], LARGA = X => { const i = limita((X + 260) * 2, 0, 860), n = Math.floor(i), a = ALARGA[n], b = ALARGA[n + 1]; return a === undefined || b === undefined ? LARGA0(X) : mistura(a, b, i - n); }; // junto ao estádio a estrada é mais larga, sempre por igual, para o lado de lá
    const noEixo = k => { // ponto e rumo da estrada, nas posições finais
        const q = curva.getPointAt(limita(k)), a = curva.getPointAt(limita(k - .002)), b = curva.getPointAt(limita(k + .002)), dx = empurra(b.x) - empurra(a.x), dz = b.z - a.z, L = Math.hypot(dx, dz), x = empurra(q.x); return { x, y: q.y, z: q.z, dx: dx / L, dz: dz / L, w: LARGA(x) };
    };
    { // em frente ao estádio o muro do lado de lá vai a direito; a estrada, que faz curva, fica mais larga junto ao portão
        const F = []; for (let k = 0; k <= 1; k += .0008) { const e = noEixo(k); if (e.z < 0 && e.x > -262 && e.x < 14) { const o = 4 + LARGA0(e.x); F.push([e, e.x - e.dz * o, e.z + e.dx * o]); } }
        F.sort((a, b) => a[0].x - b[0].x); const A = F.find(q => q[0].x > -88), B = F.findLast(q => q[0].x < 0), m = (B[2] - A[2]) / (B[1] - A[1]), c = Math.min(...F.filter(q => q[0].x > -88 && q[0].x < 0).map(q => q[2] - m * q[1])) - .9;
        const cru9 = []; for (let n = 0; n <= 860; n++) { const X = -260 + n / 2; let mais = 0; if (X > -135 && X < 12) { const [e] = F.reduce((u, q) => Math.abs(q[0].x - X) < Math.abs(u[0].x - X) ? q : u), L = (m * e.x + c - e.z) / (e.dx + m * e.dz); mais = 0 * L; /* a estrada já é direita: o muro do lado de lá acompanha-a, sem barrigas */ } cru9.push(LARGA0(X) + mais); }
        cru9.forEach((_, n) => { let t9 = 0, p9 = 0; for (let k = -48; k <= 48; k++) { const w = Math.exp(-k * k / 512), v = cru9[limita(n + k, 0, 860)]; t9 += v * w; p9 += w; } ALARGA.push(t9 / p9); }); // alisado: o muro acompanha a estrada sem desvios
    }
    const ALTO_E = 3.2, MURO_E = X => degrau(-246, -226, X) * (1 - degrau(224, 230, X)) /* a norte o muro segue sempre a direito, até onde se vê */, ALTO_EX = X => mistura(.18, 1, degrau(-112, -96, X)) /* como no vídeo: a subir, antes do estádio, só um murete baixo; o muro alto começa à entrada do parque */, FORA_E = X => 4.95 + LARGA(X); // muro alto do lado oposto ao estádio: altura, onde existe e distância ao eixo, depois da levada
    const eixoEstrada = curva.getSpacedPoints(280);
    const kDeX = X => { let a = 0, b = 1; for (let n = 0; n < 40; n++) { const m = (a + b) / 2; noEixo(m).x > X ? a = m : b = m; } return a; };
    // entrada em terra do lado esquerdo de quem sobe, a sul da rampa, como nas fotografias: a levada segue sempre a direito; para lá dela começa a terra, com um muro de pedra em curva a segurar o monte, um portão ao fundo e um murete de pedra do lado de baixo
    const BAIA = (() => { let x1 = -1e9, x2 = 1e9; for (let i = 0; i <= 460; i++) { const x = noEixo(i / 460).x; if (x >= -137 && x < x2) x2 = x; if (x <= -150 && x > x1) x1 = x; } return { x1, x2 }; })();
    BAIA.linha = [[0, .95], [2.3, 2.6], [4.5, 4.4], [6.7, 5.9], [9.2, 6.9], [12, 7.6], [18, 9.2], [25, 10.6], [31, 11.6]]; // o muro de pedra: [metros a descer, metros para dentro]
    BAIA.fundo = X => { const L = BAIA.linha, v = limita(BAIA.x2 - X, 0, 31), i = Math.max(1, L.findIndex(q => q[0] >= v)); return mistura(L[i - 1][1], L[i][1], (v - L[i - 1][0]) / (L[i][0] - L[i - 1][0])); };
    naBaia = (x, z) => { if (!(x > -160 && x < -132 && z < -45 && z > -68)) return false; const e = noEixo(kDeX(x)), u = e.z - z - 4 - e.w; return u > -1 && u < BAIA.fundo(x) + .8; };
    // altura da terra encostada à levada: por trás do murete até à entrada; daí para baixo, a barreira de terra vermelha, quase a prumo
    const bordaT = X => { const m = MURO_E(X); if (X >= BAIA.x1) return .35 + ALTO_E * m * ALTO_EX(X); const a = BAIA.x1 - 4.6 - X; return .35 + m * mistura(1, 2.5 + .4 * Math.sin(X * .35) + .22 * Math.sin(X * .9), degrau(0, 3.5, a)); };
    const ate = (x, z) => { // distância à estrada, e de que lado
        let d = 1e9, q = null;
        for (const e of eixoEstrada) { const k = (e.x - x) ** 2 + (e.z - z) ** 2; if (k < d) { d = k; q = e; } }
        const i = eixoEstrada.indexOf(q), a = eixoEstrada[Math.max(0, i - 1)], b = eixoEstrada[Math.min(eixoEstrada.length - 1, i + 1)];
        return [Math.sqrt(d), q, (b.x - a.x) * (z - q.z) - (b.z - a.z) * (x - q.x) > 0]; // lado da encosta
    };
    // a norte da bancada a estrada vai a subir até ao segundo patamar da rocha, segura por uma parede
    const suporte = x => 2.3 * degrau(50.5, 54.5, x) * (1 - degrau(63, 76, x)); // por trás da bancada a terra e as plantas sobem até à estrada; só na terra a norte é que o chão fica mais baixo e se vê o muro
    const ruido = (x, z) => Math.sin(x * .071 + z * .037) * .5 + Math.sin(x * .023 - z * .081 + 2) * .5;
    const PLANO = { x1: -84, x2: 53, z1: -54, z2: 37.5 }; // recinto: campo, bancada, edifício e estacionamento
    let dentroCoz = null, dentroSec = null, dentroMus = null, zRua9 = -44.4, grelhaA = null;
    let parBen = null; // a parede de madeira da sala do Benfica: só se vê lá dentro
    let camTec = null; // a parede de microcimento da área técnica: só se vê lá dentro
    let passoF = 1; // quanto tempo passou desde o último quadro, em quadros de 60 por segundo: as transições ficam iguais em qualquer telemóvel
    const ENT = { t: 0, quer: 0, k: 0, a: Math.PI / 2, aQ: Math.PI / 2, roda: true, desde: 0, em: 0 }; // a entrada principal: o brasão junto à Central e, depois, a volta de 360 graus à porta do átrio
    let tvBar = null; // a televisão do bar, desenhada a mexer
    let ruaPorta = null; // a rede da estrada em frente à porta dos acessos
    const PISO = 2.85, BAIXO = -3 * PISO; // quatro pisos: estacionamento (0), 1, 2 e o das cabines (3), ao nível do campo
    /* nas costas da bancada o terreno encosta à parede, à altura da base da cabine, e segue até à estrada.
       COSTAS: [x, z da parede, altura junto à parede] */
    const COSTAS = [[-39.8, -48.5, 2.1], [-32, -48.5, 2.9], [-23.8, -48.5, 3.7], [-20.41, -48.5, 4.6], [-20.4, -53.05, 5.2], [22, -53.05, 5.4], [22.01, -51.1, 5.9], [44, -51.1, 6.4], [53, -51.1, 6.6]];
    const encosto = x => { const i = limita(COSTAS.findIndex(c => c[0] >= x), 1, COSTAS.length - 1), a = COSTAS[i - 1], b = COSTAS[i], t = limita((x - a[0]) / (b[0] - a[0])); return [mistura(a[1], b[1], t), mistura(a[2], b[2], t)]; };
    const aterro = (x, z) => { // altura do terreno entre a parede e a berma
        const [zp, h] = encosto(x), [d, q] = ate(x, z), t = limita((zp - z) / Math.max(.5, zp - z + d - 4.4));
        return mistura(.04, mistura(h, q.y + .12 - suporte(q.x), suave(t)), degrau(-39.8, -31, x)) + ruido(x * 5, z * 5) * .16 * Math.sin(t * Math.PI);
    };
    /* atrás da baliza norte, o talude de baixo é quase a prumo, direito, do canto nascente até à parede da bancada; n = metros para lá do muro azul */
    const boleia = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; }; // o menor dos dois, com a esquina arredondada
    const perfilN = n => boleia(.9 + n / 1.17 * 5, 5.9, .8), sobeS = t => limita(boleia(t, 1, .11)); // os topos dos dois socalcos têm a esquina só ligeiramente quebrada
    const ondaS = (x, z, n) => { const s = z - x; return (.08 * Math.sin(s * .53) + .05 * Math.sin(s * 1.31 + 2) + .02 * Math.sin(s * 2.9 + 1)) * degrau(.15, .9, n); }; // e a beira não é um risco direito
    /* a norte da bancada a terra encosta ao muro dela e ao muro de trás da baliza, que a seguram: não há fosso */
    /* atrás da baliza norte: o socalco segue sempre à mesma altura e a direito, do canto nascente até ao pé da parede da estrada; por trás dele sobe o talude de cima */
    const socalco = (x, z) => {
        const [d, q] = ate(x, z), n0 = x - 52.7, n = n0 + ondaS(x, z, n0), crista = mistura(12.3 + Math.max(0, n0 - 12.4) * .2, q.y, degrau(-30, -44, z));
        let y = mistura(perfilN(Math.max(0, n)), crista, sobeS((n - 8) / 4.4)); // o talude de cima é mais deitado do que o de baixo
        if (z < -49.5) y = mistura(y, mistura(aterro(Math.min(x, 52.2), z), Math.max(y, 5.9), degrau(52.3, 57.5, x)), degrau(-49.5, -51.2, z)); // para lá da parede da bancada, a terra das costas desce para o socalco
        return mistura(q.y + .1 - suporte(q.x), y, degrau(4.4, 6.2, d));
    };
    /* o parque de estacionamento, desenhado por cima da vista aérea: [x, z]. Do portão sai a vedação, em curva; no fim, um murete pequeno até ao edifício */
    const PORTAO_P = { x: -79.75, z1: -18, z2: -12.9 }, PT_P = { z1: -26.05, z2: -19.1 }, MURO_J = -21.4; // MURO_J: o muro das estrelícias, a direito até ao edifício, por baixo da escada de ferro; o PT fica quase todo para dentro do muro do jardim: só a ponta passa para o lado do portão, como na vista aérea
    const VEDA_P = [...new THREE.CatmullRomCurve3([[-79.75, -13], [-78.5, -12.3], [-77.5, -10.9], [-76.5, -5.8], [-75.6, .9], [-75.2, 4.9], [-75, 12.2]].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getSpacedPoints(14).map(q => [q.x, q.z]), [-75.1, 14.1], [-71, 14.9]];
    const MURETE_P = [[-71, 14.9], [-66.8, 15.6], [-66.9, 29.6], [-62.95, 29.6]];
    const CHAO_P = [[-61, -21.5], [-79.75, MURO_J], ...VEDA_P, ...MURETE_P.slice(1), [-61, 29.6]];
    const noParque = (x, z) => { let d = false; for (let i = 0, j = CHAO_P.length - 1; i < CHAO_P.length; j = i++) { const [a, b] = CHAO_P[i], [c, e] = CHAO_P[j]; if ((b > z) !== (e > z) && x < (c - a) * (z - b) / (e - b) + a) d = !d; } return d; };
    const limiteP = z => { for (let i = 1; i < VEDA_P.length - 1; i++) { const [a, b] = VEDA_P[i - 1], [c, e] = VEDA_P[i]; if (z >= b && z <= e) return mistura(a, c, (z - b) / (e - b)); } return z < 0 ? -79.75 : z > 14.9 ? -67 : -75.1; }; // onde está a vedação a esta altura do parque
    /* a rampa, com as duas beiras tiradas da vista aérea: à esquerda o muro cinzento, a direito da esquina da estrada até ao canto do PT, e depois o próprio PT; à direita o lancil */
    const CANTO_R = (() => { /* no alinhamento do murete da estrada, para a esquina sair em V */ let m = null; for (let k = 0; k <= 1; k += .0002) { const e = noEixo(k), X = e.x + e.dz * 4.5; if (e.z > -80 && (!m || Math.abs(X - empurra(-95.2)) < Math.abs(m[0] - empurra(-95.2)))) m = [X, e.z - e.dx * 4.5]; } return [puxa0(m[0]), m[1]]; })(), FIM_R = [-86.95, PT_P.z1 - .08];
    const curvaXZ = (P, n) => new THREE.CatmullRomCurve3(P.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getSpacedPoints(n);
    const BEIRA_D = (() => { // o lancil da direita: a direito desde a estrada, sem ondular, e uma só curva larga, já à frente do PT, até ao pilar do portão
        const A = [-90.4, -18], M = [-87.1, -12.85], B = [-79.7, -12.75], borda = x => { let z = -26; while (z > -60 && ate(x, z)[0] > 4.42) z -= .02; return z; }, E = [A[0] - .537 * 11.5, A[1] - .843 * 11.5], P = [];
        let xc = E[0]; while (borda(xc) < E[1] + (xc - E[0]) * .843 / .537) xc -= .05; const S = xc - 6.5; // onde a linha do lancil encontra a estrada: daí para baixo abre em curva e morre rente a ela
        for (let x = S - 16; x < S - .5; x += 1.5) P.push([x, borda(x)]); for (let n = 0; n < 20; n++) { const t = n / 20, u = 1 - t; P.push([u * u * S + 2 * u * t * xc + t * t * E[0], u * u * borda(S) + 2 * u * t * borda(xc) + t * t * E[1]]); } P.push(E, A); for (let n = 1; n <= 24; n++) { const t = n / 24, u = 1 - t; P.push([u * u * A[0] + 2 * u * t * M[0] + t * t * B[0], u * u * A[1] + 2 * u * t * M[1] + t * t * B[1]]); } P.push([-72, -12.7]); const R = P.map(([x, z]) => ({ x, z })); R.inicio = S - 1; /* o lancil acaba 1 m depois da curva, paralelo à estrada */ return R; })();
    const BEIRA_E = [[CANTO_R[0] * 2 - FIM_R[0], CANTO_R[1] * 2 - FIM_R[1]], CANTO_R, FIM_R, [-86.95, PT_P.z2 + .05], [-72, PT_P.z2 + .05]].map(([x, z]) => ({ x, z }));
    const PONTOS_A = curvaXZ([[-101.2, -40.2], [-99.3, -36.8], [-97.4, -33.4], [-94.6, -28.4], [-91.9, -23.8], [-90, -20.6], [-87.9, -18], [-85.2, -16.4], [-82.3, -15.65], [-79.7, -15.45], [-74, -15.4]], 64);
    { // de cada ponto do eixo, a que distância está a beira de cada lado
        const ateBeira = (q, P, k) => { let m = 11; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], ex = b.x - a.x, ez = b.z - a.z, nx = q.nx * k, nz = q.nz * k, D = nx * ez - nz * ex; if (Math.abs(D) < 1e-9) continue; const t = ((a.x - q.x) * ez - (a.z - q.z) * ex) / D, w = ((a.x - q.x) * nz - (a.z - q.z) * nx) / D; if (t > 0 && w >= 0 && w <= 1 && t < m) m = t; } return m; };
        PONTOS_A.forEach((q, n) => { const a = PONTOS_A[Math.max(0, n - 1)], b = PONTOS_A[Math.min(64, n + 1)], L = Math.hypot(b.x - a.x, b.z - a.z); q.nx = -(b.z - a.z) / L; q.nz = (b.x - a.x) / L; /* a normal aponta para a direita de quem entra */ q.d = ate(q.x, q.z)[0]; });
        PONTOS_A.forEach((q, n) => { const a = PONTOS_A[Math.max(0, n - 1)], b = PONTOS_A[Math.min(64, n + 1)]; q.afasta = (b.d - a.d) / Math.hypot(b.x - a.x, b.z - a.z); const cabe9 = q.x > -80 ? 2.4 : 11; q.esq = Math.min(cabe9, ateBeira(q, BEIRA_E, -1)); q.dir = Math.min(cabe9, ateBeira(q, BEIRA_D, 1)); });
    }
    /* o piso da rampa: sai rente à berma da estrada e desce por igual, sem lomba, até ao poste, onde alinha com a frente do PT;
       a frente do PT e a esquina ficam todas à mesma altura, até ao portão. Tudo o que encosta à rampa (muro, lancil, terra, câmara) usa esta altura */
    const BERMA_A = 4.34 /* no bico da esquina */, BICO_A = .034, RUMO_A = [.5, .866], RUMO_B = [.75, .66], QUINA_A = [-86.97, PT_P.z1 + 3.6], TOPO_A = alturaEstrada(CANTO_R[0] - .75);
    const longeDe = (P, x, z) => { let m = 1e9; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], ex = b.x - a.x, ez = b.z - a.z, t = limita(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)); m = Math.min(m, Math.hypot(x - a.x - ex * t, z - a.z - ez * t)); } return m; };
    const foraD = (x, z) => { let m = 1e9, f = 0; for (let i = 1; i < BEIRA_D.length; i++) { const a = BEIRA_D[i - 1], b = BEIRA_D[i], ex = b.x - a.x, ez = b.z - a.z, t = limita(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)), h = Math.hypot(x - a.x - ex * t, z - a.z - ez * t); if (h < m) { m = h; f = ex * (z - a.z) - ez * (x - a.x) > 0 ? h : -h; } } return f; }; // a que distância fica do lancil da direita: positivo para fora da rampa
    const peD = (x, z) => { let m = 1e9, f = [x, z]; for (let i = 1; i < BEIRA_D.length; i++) { const a = BEIRA_D[i - 1], b = BEIRA_D[i], ex = b.x - a.x, ez = b.z - a.z, t = limita(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)), X = a.x + ex * t, Z = a.z + ez * t, h = Math.hypot(x - X, z - Z); if (h < m) { m = h; f = [X, Z]; } } return f; }; // o ponto do lancil mais perto
    const ladeA = (x, z, d) => { // 0 na berma, 1 na linha do poste, que atravessa a rampa
        const a = Math.max(0, d - BERMA_A), b = Math.max(0, (FIM_R[0] - x) * RUMO_A[0] + (FIM_R[1] - z) * RUMO_A[1]), p9 = limita(BICO_A + (1 - BICO_A) * ((x - CANTO_R[0]) * (FIM_R[0] - CANTO_R[0]) + (z - CANTO_R[1]) * (FIM_R[1] - CANTO_R[1])) / ((FIM_R[0] - CANTO_R[0]) ** 2 + (FIM_R[1] - CANTO_R[1]) ** 2)), le = longeDe(BEIRA_E.slice(1, 3), x, z), t = mistura(p9, a + b ? a / (a + b) : 0, suave(limita(le / 3))) /* rente ao muro, desce a par dele */, c0 = .012, c1 = .16, s1 = .5, k = (1 - s1 * c1 / 2) / (1 - c0 / 2 - c1 / 2);
        return t < c0 ? k * t * t / (2 * c0) : t < 1 - c1 ? k * (t - c0 / 2) : 1 - s1 * (1 - t) - (k - s1) * (1 - t) ** 2 / (2 * c1);
    };
    const direitaA = (x, z, d) => { // o lado do lancil desce de seguida, da estrada até meio da frente do PT, sem quebra: 0 na berma, 1 já de nível
        const a = Math.max(0, d - BERMA_A), b = Math.max(0, (QUINA_A[0] - x) * RUMO_B[0] + (QUINA_A[1] - z) * RUMO_B[1]), t = a + b ? a / (a + b) : 0, c = .4, k = 1 / (1 - c / 2);
        return t < 1 - c ? k * t : 1 - k * (1 - t) ** 2 / (2 * c);
    };
    const pisoA = (x, z) => {
        const [d, q] = ate(x, z), i = eixoEstrada.indexOf(q), a = eixoEstrada[Math.max(0, i - 1)], b = eixoEstrada[Math.min(280, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z), u = ((x - q.x) * (b.x - a.x) + (z - q.z) * (b.z - a.z)) / L, naEstrada9 = alturaEstrada(q.x + u * (b.x - a.x) / L);
        if (d <= BERMA_A) return naEstrada9;
        const topo9 = Math.min(naEstrada9, TOPO_A) /* a estrada continua a subir, a rampa não */, esq9 = mistura(topo9, BAIXO, ladeA(x, z, d)), dir9 = mistura(topo9, BAIXO, direitaA(x, z, d)), le = longeDe(BEIRA_E, x, z), ld = longeDe(BEIRA_D, x, z);
        return mistura(esq9, dir9, suave(le / (le + ld + 1e-6)));
    };
    const folgaA = (x, z, d) => mistura(mistura(mistura(.28, .355, degrau(3.9, 4.3, d)) /* por cima da estrada fica escondido, para não fazer manchas */, .3, degrau(4.6, 10, d)), .01, ladeA(x, z, d)); // a espessura do alcatrão por cima do piso: encosta à da estrada em cima e à do parque em baixo
    PONTOS_A.forEach(q => { q.y = pisoA(q.x, q.z); });
    const ALTO_R = 1.15, MURO_R = Array.from({ length: 17 }, (_, n) => { const k = n / 16, dx = FIM_R[0] - CANTO_R[0], dz = FIM_R[1] - CANTO_R[1], l = Math.hypot(dx, dz); return { x: mistura(CANTO_R[0], FIM_R[0], k), z: mistura(CANTO_R[1], FIM_R[1], k), q: { nx: -dz / l, nz: dx / l } }; }); // o muro cinzento que acompanha a rampa, a direito, da esquina com a estrada até ao canto do PT
    { let L = 0; MURO_R.forEach((p, n) => { p.y = pisoA(p.x, p.z) + ALTO_R; p.L = n ? L += Math.hypot(p.x - MURO_R[n - 1].x, p.z - MURO_R[n - 1].z) : 0; }); const a = MURO_R[0].y, b = BAIXO + 1.15; /* mais alto junto ao PT */ MURO_R.forEach(p => { p.y = mistura(a, b, p.L / L); }); const desceC = a - (alturaEstrada(MURO_R[0].x) + 1.05); const a9 = alturaEstrada(MURO_R[0].x) + .82 + 0 * desceC; /* começa à altura do murete da estrada */ MURO_R.forEach(p => { p.y = mistura(a9, b, p.L / L); }); } // o cimo desce com a rampa e, na esquina, baixa até ao murete da estrada, que só sobe um palmo
    const naRampa = (x, z, v) => { // junto à rampa, o chão fica à altura dela
        if (x > -80 || x < -112 || z > -6 || z < -38) return v;
        v = mistura(BAIXO - .05, v, degrau(.5, 3.5, Math.hypot(Math.max(-86.8 - x, 0, x + 79.4), Math.max(PT_P.z1 - .35 - z, 0, z - PT_P.z2 + .3)))); // plataforma do posto de transformação
        let d = 1e9, p = null; for (const q of PONTOS_A) { const k = (q.x - x) ** 2 + (q.z - z) ** 2; if (k < d) { d = k; p = q; } }
        const dir9 = (x - p.x) * p.nx + (z - p.z) * p.nz > 0, lado = dir9 ? p.dir : p.esq, dd9 = dir9 ? lado + foraD(x, z) : Math.sqrt(d), dentro9 = dd9 < lado + (dir9 ? -.95 : .15), sobe9 = dir9 && !dentro9 ? dd9 < lado + .15 ? -.05 : .12 * suave(limita((ate(x, z)[0] - 4.3) / 1.3)) : 0; if (dir9 && dd9 > lado + .15) { // para lá do lancil o terreno fica à altura dele, uns metros, e só depois desce para a encosta; ao chegar à entrada do parque volta ao que era
            const [X, Z] = peD(x, z), g = degrau(-94, -85, X), f = dd9 - lado, y9 = pisoA(X, Z) + mistura(.24, .12, ladeA(X, Z, ate(X, Z)[0])) * suave(limita((ate(x, z)[0] - 4.3) / 1.3)) + ruido(x * 5, z * 5) * .07 * degrau(1, 3, f);
            const longe9 = mistura(y9, v, degrau(mistura(3.5, .5, g), mistura(13, 4.5, g), f)); return mistura(longe9, v, Math.max(degrau(-103, -109, x) * degrau(9, 14, ate(x, z)[0]), degrau(-12, -8, z)));
        }
        if (!dir9 && (x < -87 || z < PT_P.z1) && dd9 < lado + 3.4) return pisoA(x, z) - .8; /* do lado do muro cinzento também não: o jardim tem malha própria, e esta furava o alcatrão */ return mistura(pisoA(x, z) - (dentro9 ? .6 : .05) + sobe9, /* debaixo do alcatrão a terra nunca aparece */ v, degrau(lado + .5, lado + 4.5, dd9)); /* do lado direito, a terra fica à altura do lancil, desde a estrada */
    };
    /* o terreno do lado direito da rampa e da estrada, numa peça só: alisado, sem vincos, e todo do mesmo tom */
    const MANTO = { x1: -142, x2: -80, z1: -37, z2: 14, nx: 78, nz: 64 }; let manto = null;
    function altura(x, z) {
        if (manto && x >= MANTO.x1 && x <= MANTO.x2 && z >= MANTO.z1 && z <= MANTO.z2) { const u = (x - MANTO.x1) / (MANTO.x2 - MANTO.x1) * MANTO.nx, w = (z - MANTO.z1) / (MANTO.z2 - MANTO.z1) * MANTO.nz, i = Math.min(MANTO.nx - 1, Math.floor(u)), k = Math.min(MANTO.nz - 1, Math.floor(w)), q = (a, b) => manto[a * (MANTO.nz + 1) + b]; return mistura(mistura(q(i, k), q(i + 1, k), u - i), mistura(q(i, k + 1), q(i + 1, k + 1), u - i), w - k); }
        return alturaBruta(x, z);
    }
    function alturaBruta(x, z) {
        if (x > 52.7 && x < 68.5 && z < -36.9 && z > -78) { const [d, , oeste] = ate(x, z); if (!oeste && d > 4.4) return mistura(socalco(x, z), x > 66.3 ? alturaCrua(x, z) : 0, degrau(66.3, 68.5, x)); }
        const v = naRampa(x, z, alturaCrua(x, z));
        if (x < -103.2) { const [d, q, oeste] = ate(x, z); if (!oeste && d < 21) return mistura(v, mistura(q.y + .12, v, degrau(6.4, 21, d)) + ruido(x * 4, z * 4) * .22 * degrau(7.5, 11, d), degrau(-103.2, -110, x)); } // a sul, o talude da estrada desce devagar até ao terreno
        return v;
    }
    /* o socalco dá a volta ao canto e segue por trás do muro dos patrocinadores, com o mesmo perfil, até se perder na encosta a sul; n = distância ao recinto */
    const CANTO_S = [52.7, 37.6], nCanto = (x, z) => Math.hypot(Math.max(0, x - CANTO_S[0]), Math.max(0, z - CANTO_S[1])), quantoS = x => degrau(0, 40, x), quantoE = (x, n) => degrau(-1, 11, x) * (1 - degrau(13, 27, n));
    function alturaCrua(x, z) {
        const v = alturaSolta(x, z); if (z <= CANTO_S[1] || x < -1) return v;
        const n = nCanto(x, z), w = quantoE(x, n); if (!w) return v; const cheio = quantoS(x), largo = mistura(15, 4.4, cheio); /* para sul o segundo talude vai baixando e deitando, até se fundir com a encosta a meio do campo */ return mistura(v, mistura(perfilN(n + ondaS(x, z, n)), mistura(v, 12.3 + Math.max(0, n - 12.4) * .3, cheio), sobeS((n + ondaS(x, z, n) - mistura(5, 8, cheio)) / largo)), w);
    }
    const CIMOS = [[-290, 8], [-170, 15], [-110, 18], [-50, 19], [10, 16], [70, 11], [200, 8]], cimoDe = X => { if (X <= -290 || X >= 200) return 8; const i = Math.max(1, CIMOS.findIndex(c => c[0] >= X)), a = CIMOS[i - 1], b = CIMOS[i]; return mistura(a[1], b[1], suave(limita((X - a[0]) / (b[0] - a[0])))); }; // a altura do monte acima da estrada
    function alturaSolta(x, z) {
        if (x > -39.8 && x < 52.7 && z < encosto(x)[0] - 1.2 && z > -75) { const [d, , oeste] = ate(x, z); if (!oeste && d > 4.4) return aterro(x, z); }
        const fx = Math.max(PLANO.x1 - x, 0, x - PLANO.x2), fz = Math.max(PLANO.z1 - z, 0, z - PLANO.z2), fora = Math.hypot(fx, fz);
        const [d, q, poente] = ate(x, z);
        let v;
        if (poente) { // campo de terra vermelha, em socalcos, acima da estrada
            // como nas fotografias, o monte sobe logo desde a estrada, em talude, e continua até ao cimo, a uns 60-100 m; depois cai para o vale, como nas altitudes reais
            // longe da estrada, a altura é a média dos troços à volta, e não só a do mais próximo: no cimo, onde se passa de um lado da curva para o outro, não há degrau
            const Xq = empurra(q.x); let yQ = q.y, cimo = cimoDe(Xq);
            if (d > 16) { let p9 = 0, y9 = 0, c9 = 0; const L9 = 1 + (d - 16) * .16; for (const e of eixoEstrada) { const w9 = Math.exp((d - Math.hypot(e.x - x, e.z - z)) / L9); if (w9 < .004) continue; p9 += w9; y9 += w9 * e.y; c9 += w9 * cimoDe(e.x); } const m9 = degrau(16, 34, d); yQ = mistura(q.y, y9 / p9, m9); cimo = mistura(cimo, c9 / p9, m9); }
            const chaoP = x < -8 ? mistura(yQ, alturaEstrada(x, z), degrau(7, 45, d) * degrau(-8, -78, x)) : x > 90 ? mistura(yQ, alturaEstrada(x), degrau(7, 27, d) * degrau(90, 115, x)) /* por dentro da curva do topo, entre os dois lados da estrada, sem degraus */ : yQ; // longe da estrada, a encosta desce com ela
            const me = MURO_E(empurra(q.x)); if (me > .02 && d < FORA_E(empurra(q.x)) + .5) return -60; // estrada, levada e muro: aqui não há terreno
            const h0 = ALTO_E * me * ALTO_EX(Xq); v = h0 + Math.max(0, cimo - h0) * (.36 * degrau(6.5, 19, d) + .64 * degrau(12, 66, d)) - Math.pow(Math.max(0, d - 95) / 105, 1.3) * 33 + chaoP + ruido(x, z) * .9 * limita((d - 10) / 25);
        } else {
            const nasce = Math.max(0, z - PLANO.z2), norte = Math.max(0, x - PLANO.x2), sul = Math.max(0, PLANO.x1 - x);
            v = Math.min(34, nasce * .34) * (.3 + .7 * degrau(-110, 20, x)) + Math.min(24, norte * .24) - desceMar(x) * 1.02 - 6 * degrau(-90, -120, x) + ruido(x, z) * 2 * limita(fora / 16);
            // a norte, duas barreiras de rocha com um socalco; a nascente, talude logo atrás do muro
            const rocha = mistura(degrau(0, 1.6, norte) * 5.5 + limita((norte - 7.7) / 4.4) * 4.5, 10 * degrau(-10, 95, x - PLANO.x2), degrau(1, 14, nasce)) /* pela encosta acima não há degrau: o terreno segue a direito */, talude = degrau(0, 6, nasce) * mistura(2.8, 7.5, degrau(-32, 34, x));
            v += Math.max(rocha, talude * degrau(-62, -44, x));
            // atrás da baliza norte, o socalco é direito e de nível, paralelo ao muro do campo: a altura só depende da distância a ele
            if (norte > 0) v = mistura(v, degrau(0, 1.6, norte) * 5.9 + limita((norte - 7.7) / 4.4) * 6.4 + Math.max(0, norte - 12.1) * .2, (1 - degrau(14, 26, norte)) * (1 - degrau(0, 7, nasce)) * degrau(-54, -44, z));
            v = mistura(v, q.y, degrau(11, 12.1, norte) * degrau(-30, -44, z)); // o de cima fica à altura da estrada, só já ao pé dela
            v = mistura(v, mistura(Math.min(v, q.y + .8 + Math.max(0, d - 12) * .1), v, degrau(35, 95, d)), degrau(72, 95, x)); // a norte do estádio o terreno do lado direito está à altura da estrada: não há barreira
            if (x > 100 && z < -50) v = mistura(v, q.y + 8 * degrau(12, 66, d) - Math.pow(Math.max(0, d - 95) / 105, 1.3) * 33 + ruido(x, z) * .9 * limita((d - 10) / 25), degrau(100, 165, x) * degrau(-50, -100, z)); // no fim da estrada, os dois lados do monte encontram-se à mesma altura
            const s = suporte(q.x);
            v = s > .1 ? (d < 2.4 ? q.y - .2 : mistura(q.y - s, v, degrau(4.5, 13, d))) : mistura(q.y, v, degrau(4.5, 13, d)); // talude, ou parede, até à estrada
        }
        if (x > -270) v = Math.max(v, -40.4 + ruido(x, z) * .5); // sem poças de mar a meio da terra
        v -= 90 * degrau(-273, -296, x); // a encosta mergulha no mar
        const base = poente ? v : BAIXO * degrau(-52.3, -54.6, x); // a sul do edifício, o terreno fica três pisos abaixo
        // talude de ervas entre a estrada e o estacionamento
        const chaoBase = !poente && x < -60 ? mistura(q.y, base, degrau(4.5, 11.5, d)) : base;
        if (x > -76 && x < -58.5 && z > -44 && z < -28 && (z > -39.5 || ate(x, z)[0] > 4.3)) return BAIXO; // por baixo da esplanada do bar
        return mistura(chaoBase, x < -57 && !poente ? v + BAIXO * (1 - degrau(0, 30, fora)) : v, limita(fora / 2.5));
    }
    { // alisar: cada ponto aproxima-se da média dos vizinhos, menos junto à estrada, ao lancil e nas bordas
        const { x1, x2, z1, z2, nx, nz } = MANTO, id = (i, k) => i * (nz + 1) + k, h = [], solto = [];
        for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) { const x = mistura(x1, x2, i / nx), z = mistura(z1, z2, k / nz), [d, , oeste] = ate(x, z), dentro = x > -108 && z < -12 ? foraD(x, z) : 99; h.push(alturaBruta(x, z)); solto.push(oeste ? 0 : degrau(7.6, 10.5, d) * degrau(.8, 3.2, dentro) * degrau(0, 5, Math.min(i, k, nx - i, nz - k)) * degrau(-81, -86, x)); }
        for (let n = 0; n < 90; n++) { const a = h.slice(); for (let i = 1; i < nx; i++) for (let k = 1; k < nz; k++) { const j = id(i, k); if (solto[j]) h[j] = mistura(a[j], (a[id(i - 1, k)] + a[id(i + 1, k)] + a[j - 1] + a[j + 1]) / 4, solto[j] * .9); } }
        manto = h;
    }
    const corManto = (x, z, o) => { const k = degrau(75, 45, Math.hypot(x + 108, (z + 12) * 1.1)); return k > 0 ? o.lerp(outraM.set(0x62803d).lerp(outraN.set(0x74803f), limita(.5 + ruido(x * 1.6, z * 1.6) * .5)), k) : o; }, outraM = new THREE.Color(), outraN = new THREE.Color(); // o mesmo verde em toda a zona, a esbater para o da encosta
    const SEG = movel ? 130 : 190;
    const chao = new THREE.PlaneGeometry(620, 520, SEG, SEG).rotateX(-Math.PI / 2);
    const pos = chao.attributes.position, cores = [], cor = new THREE.Color(), outra = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), y = x > -60 && x < -49.5 && z > -29.3 && z < 37.6 ? BAIXO : altura(x, z); // por baixo do edifício, senão a malha, mais larga no telemóvel, entrava pelas salas do piso 0; e a seguir, até ao muro do campo
        const [dE, qE, oE] = ate(x, z), mE = oE ? MURO_E(empurra(qE.x)) : 0; if (mE > .02 && dE < FORA_E(empurra(qE.x)) + (x > -159.5 && x < -125 ? 13.6 : 7)) { pos.setY(i, qE.y - 3 * limita(mE * 5)); } else
        pos.setY(i, z > 32 && z < PLANO.z2 + 520 / SEG + .2 && x > -54 && x < 57 ? Math.min(y, 0) - 2.5 /* por trás do muro dos patrocinadores a encosta tem malha própria: esta, mais larga, entrava pelos bancos de suplentes */ : y - (x > -136 && x < (z < -9.5 ? -82 : -84.5) && z > -34.5 && z < 9 && !oE && dE > 5 ? 2 : x > -44 && x <= 43 && z < -46 && z > -70 && !(oE && dE > 4) ? 1.4 /* por trás das bancadas há terra em malha fina: esta, larga, furava-a no meio das flores */ : x > 43 && x < 58 && z < -33.5 && z > -66 && !ate(x, z)[2] ? (z > -41 ? 2 : .9) : .12)); // o socalco a norte da bancada tem malha própria
        if (x > 52.6 && x < 66.9 && z < 41 && z > -80 && !oE) pos.setY(i, Math.min(pos.getY(i) - 3.2, 3)); // o socalco atrás da baliza norte tem malha própria
        if (z > 30 && x > 2 && nCanto(x, z) < 14.3 && (z > 37.6 || x > 52.6)) pos.setY(i, Math.min(pos.getY(i) - 3.2, 2)); // e a volta do canto também
        if (!oE && x < -106 && dE < 18.5) pos.setY(i, pos.getY(i) - 1.6 * degrau(-106, -111, x) * (1 - degrau(15, 18.5, dE))); // a berma e o talude têm malha própria, mais fina
        if (!oE && x > -58 && x < -39.8 && z < -35 && z > -54) pos.setY(i, Math.min(pos.getY(i), qE.y - .9, -1.6)); // nunca acima do alcatrão
        const [d, , poente] = ate(x, z);
        const recinto = x > PLANO.x1 && x < PLANO.x2 && z > PLANO.z1 && z < PLANO.z2;
        const verde = poente || (x > 100 && z < -80) ? limita(.92 + ruido(x * 1.7, z * 1.3) * .22) : limita(.72 + ruido(x * 1.7, z * 1.3) * .5 - (x > 52 && z < 20 ? .3 : 0));
        if (recinto && ((x < -62 && (z > -23 || x < -74) && !noParque(x, z)) || (z > 29.8 && x < -54))) cor.set(0x5b6f3a).lerp(outra.set(0x7a6a48), limita(.35 + ruido(x * 5, z * 5) * .4)); // fora do parque é mato
        else if (recinto) cor.set(x < -64 ? 0x55565a : 0x8b847c); // alcatrão do estacionamento, betão à volta do campo
        else cor.set(0x7b5748).lerp(outra.set(0x56703a), d < 8 && !poente ? .8 : verde).offsetHSL(0, 0, (acaso() - .5) * .035);
        if (!recinto && !poente) {
            const nt = x - PLANO.x2, ns = z - PLANO.z2;
            if (nt > 0 && nt < 15 && z < 44) cor.set(nt > 5 && nt < 9 ? 0x6b7a45 : 0x9b7d6b).offsetHSL(0, 0, (acaso() - .5) * .06); // rocha
            else if (ns > 0 && ns < 13 && x > -92) cor.set(x > 2 ? 0x3c5a2c : 0x85765a).offsetHSL(0, 0, (acaso() - .5) * .05);   // hera, ou mato seco a sul
        } else if (poente && d < 60) cor.lerp(outra.set(0x7d9a48), .45);
        if (!recinto && !poente && x < -78) corManto(x, z, cor);
        cores.push(cor.r, cor.g, cor.b);
    }
    chao.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
    chao.computeVertexNormals();
    const terreno = new THREE.Mesh(chao, mat(0xffffff, { vertexColors: true, flatShading: true, roughness: 1 }));
    terreno.receiveShadow = true;
    cena.add(terreno);
    { // a encosta por trás do muro dos patrocinadores, em malha fina, a começar só depois dos bancos
        const X1 = -50.3, X2 = 52.6, Z1 = 37.62, Z2 = PLANO.z2 + 520 / SEG * 2 + .5, g = new THREE.PlaneGeometry(X2 - X1, Z2 - Z1, 60, 8).rotateX(-Math.PI / 2).translate((X1 + X2) / 2, 0, (Z1 + Z2) / 2), v = g.attributes.position, cs = [];
        for (let i = 0; i < v.count; i++) { const x = v.getX(i), z = v.getZ(i); v.setY(i, altura(x, z) - (z > Z2 - .1 ? .7 : .1) - (x > .5 ? 4 : 0)); cor.set(x > 2 ? 0x3c5a2c : 0x85765a).offsetHSL(0, 0, Math.sin(i * 12.9) * .02); cs.push(cor.r, cor.g, cor.b); }
        g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat(0xffffff, { vertexColors: true, flatShading: true, roughness: 1 })); o.receiveShadow = true; cena.add(o); terreno.userData.fina = o;
    }
    { // a faixa encostada à parede, com malha fina
        const xs = [], NZ = 9, v = [], cs = [], ind = [], tufos = [], molhos = [];
        for (let x = -39.8; x < 52.7; x += 1.1) xs.push(x);
        COSTAS.forEach(c => { if (c[0] < 52.7) xs.push(c[0]); });
        xs.sort((a, b) => a - b);
        xs.forEach((x, i) => {
            const zp = encosto(x)[0];
            let fim = zp;
            while (fim > -80 && ate(x, fim)[0] > 4.3) fim -= .25;
            for (let k = 0; k <= NZ; k++) {
                const z = mistura(zp + .12 /* dentro da parede: a relva não a atravessa */, fim, k / NZ);
                v.push(x, aterro(x, z), z);
                cor.set(0x5f7d3a).lerp(outra.set(0x7d9a48), limita(.5 + ruido(x * 4, z * 4) * .6)).offsetHSL(0, 0, (acaso() - .5) * .03);
                cs.push(cor.r, cor.g, cor.b);
                if (i && k) { const a = i * (NZ + 1) + k, b = a - NZ - 1; ind.push(b - 1, a - 1, a, b - 1, a, b); }
            }
            for (let n = 0; n < (movel ? 2 : 4); n++) { // ervas, flores e capim até à parede
                const z = mistura(zp - .3, fim + .8, Math.pow(acaso(), 1.2)), X = x + acaso(), y = aterro(X, z), q = .28 + acaso() * .45, t = acaso();
                if (z > encosto(X)[0] - .2 || ate(X, z)[0] < 4.7 + q * 1.35) continue; // nem dentro da parede nem a atravessar o murete da estrada
                if (t < .62) tufos.push([X, y + q * .1, z, [q * 1.2, q * .7, q], [0x7c9a45, 0x5c7a35, 0x8ba64f, 0x4e7236][n], acaso() * 6]);
                else if (t < .7) tufos.push([X, y + q * .35, z, [q * .8, q * .7, q * .8], n % 2 ? 0xa56a9c : 0xd9b92e, acaso() * 6]);
                else { const h = .6 + acaso() * .7; for (let k = 0; k < 5; k++) molhos.push([X + Math.cos(k * 1.25) * .18, y + h * .45, z + Math.sin(k * 1.25) * .18, [1, h, 1], [0xc9b16a, 0xa8a65a, 0x8ba64f][n % 3], 0, Math.sin(k * 1.25) * .35, -Math.cos(k * 1.25) * .35]); }
            }
        });
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
        g.setIndex(ind);
        g.computeVertexNormals();
        const faixa = new THREE.Mesh(g, mat(0xffffff, { vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
        faixa.receiveShadow = true;
        { // não há plantas dentro das caixas dos pilares
            const caixas9 = [[-17.8, 22.02, 8, -52.9], [-40.15, -23.6, 4, -48.35], [25.2, 42.9, 4, -48.35]].flatMap(([a, b, n, z]) => Array.from({ length: n }, (_, i) => [mistura(a, b, i / (n - 1)), z]));
            [tufos, molhos].forEach(L => { const fica = L.filter(q => !caixas9.some(([x, z]) => Math.abs(q[0] - x) < 1 && q[2] > z - 1.15)); L.length = 0; L.push(...fica); });
        }
        const a = repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { roughness: 1 }), tufos), b = repetir(new THREE.ConeGeometry(.06, 1, 4), mat(0xffffff, { roughness: 1 }), molhos);
        a.castShadow = b.castShadow = false;
        cena.add(faixa, a, b); terreno.userData.faixa = faixa;
    }
    { // vegetação ligeira e média na encosta e à volta da curva
        const moitas = [], ramos = [], capim = [], pinhosE = []; let q8 = 11; const sorte = () => (q8 = (q8 * 16807) % 2147483647) / 2147483647; // à parte, para não mudar o resto da paisagem
        for (let n = 0, N = movel ? 620 : 1150; n < N; n++) {
            const x = -108 - sorte() * 156, z = 25 - sorte() * 275, d = ate(x, z)[0], r = sorte(), manchas = ruido(x * 1.7, z * 1.7);
            if (d < 7 || r > .62 + manchas * .5) continue;
            const y = altura(x, z); if (y < -39.5) continue;
            const t = sorte();
            if (t < .74) { /* sem bolas: tufos de capim e pinheirinhos, como no resto da subida */ if (t < .5) for (let k = 0; k < 3; k++) capim.push([x + (sorte() - .5), y + .3, z + (sorte() - .5), [1, .7 + sorte() * .8, 1], [0xb9a860, 0x93a04c, 0xcab56c][(n + k) % 3], sorte() * 6]); else { const h = 1.6 + sorte() * 1.6; if (true) { /* árvores de folha: não é zona de pinheiros */ const R = h * .5, V = [[0x5f8f3c, 0x6f9f45, 0x4f7d34], [0x7a9c3a, 0x8fae4a, 0x678a32], [0x4a7a3c, 0x5c8c4a, 0x3f6a34]][n % 3]; ramos.push([x, y + h * .5, z, [1, h, 1], 0x8a6f52]); for (let k = 0; k < 6; k++) { const A = k * 2.1 + n, f = k < 4 ? .55 : .15; moitas.push([x + Math.cos(A) * R * f, y + h + (k < 4 ? .1 : .5) * R, z + Math.sin(A) * R * f, [R * .58, R * .48, R * .58], V[k % 3], A]); } sorte(); } else ramos.push([x, y + .3, z, [1, .6, 1], 0x5d4a3c]), pinhosE.push([x, y + .6 + h / 2, z, [h * .45, h, h * .45], [0x2f5a2c, 0x3c6a34, 0x27502a][n % 3], sorte() * 6]); } }
            else if (t < .83) { const h = 1.8 + sorte() * 1.5, e = 1.3 + sorte() * .9; ramos.push([x, y + h / 2, z, [1, h, 1], 0x5d4a3c]); for (let k = 0; k < 2; k++) moitas.push([x + (sorte() - .5) * e, y + h + e * .5 * k, z + (sorte() - .5) * e, [e, e * .8, e], [0x3c6430, 0x4d7638][k], sorte() * 6]); }
            else capim.push([x, y + .3, z, [1, .6 + sorte() * .7, 1], [0xb9a860, 0x93a04c, 0xcab56c][n % 3], sorte() * 6]);
        }
        const mancha8 = repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { flatShading: true, roughness: 1 }), moitas); cena.add(repetir(new THREE.ConeGeometry(.75, 1.9, 7), mat(0xffffff, { flatShading: true }), pinhosE)); cena.add(mancha8, repetir(new THREE.CylinderGeometry(.1, .16, 1, 5), mat(0xffffff), ramos), repetir(new THREE.ConeGeometry(.45, 1, 5), mat(0xffffff, { flatShading: true, roughness: 1 }), capim));
    }
    const terraSoc = mat(0xffffff, { vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    { // o socalco atrás da baliza norte, numa malha fina só: talude de baixo quase a prumo, patamar a direito até ao pé da parede da estrada e talude de cima
        const xs = [52.2, 52.7, 53.05, 53.4, 53.7, 53.84, 53.98, 54.2, 54.8, 55.6, 56.8, 58, 59.2, 60.2, 60.7, 61.6, 62.5, 63.4, 64.1, 64.8, 65.08, 65.35, 65.9, 67, 67.8, 69, 72], NA = 107, NB9 = 16, v = [], cs = [], ind = [], K = NA + NB9, verde9 = new THREE.Color(), terra9 = new THREE.Color(), monte9 = new THREE.Color(0x56703a), monte9b = new THREE.Color(0x7d9a48);
        xs.forEach((x, i) => { let fim = -40; while (fim > -80 && ate(x, fim)[0] > 4.3) fim -= .1; { let a = fim, b = fim + .1; for (let m = 0; m < 12; m++) { const c = (a + b) / 2; ate(x, c)[0] > 4.3 ? b = c : a = c; } fim = b; }
            for (let k = 0; k <= K; k++) { const z = k <= NA ? mistura(CANTO_S[1], -49, k / NA) : mistura(-49, fim, (k - NA) / NB9), n = x - 52.7, w = 1, w2 = 1 - degrau(66.3, 68.5, x), g9 = Math.sin(x * 91.7 + z * 47.3) * 43758.5453, d = ate(x, z)[0];
                const cheio = w * w2 > 0 ? socalco(x, z) : 0, y = i === 0 && z > -49.5 ? .9 : w * w2 >= 1 ? cheio : mistura(altura(x, z) + .04, cheio, w * w2); v.push(x, y - (i === xs.length - 1 ? .16 : 0), z);
                const talude = Math.max(1 - degrau(1.08, 1.55, n), degrau(7.9, 8.4, n) * (1 - degrau(12.2, 12.95, n))) * degrau(-51, -49, z), relva9 = n < 12.4 ? Math.max(1 - degrau(6, 8, d), (1 - degrau(3.5, 6.5, n)) * degrau(-49, -51, z)) : 0; /* o verde das costas da bancada continua até ao cimo do socalco */ cor.copy(verde9.set(0x7a7a50)).lerp(terra9.set(0x9b7d6b), talude).lerp(outra.set(0x7b5748).lerp(monte9, limita(.72 + ruido(x * 1.7, z * 1.3) * .5 - (z < 20 ? .3 : 0))), degrau(12.4, 14.6, n)) /* lá em cima, a cor da encosta */.lerp(outra.set(0x5f7d3a).lerp(monte9b, limita(.5 + ruido(x * 4, z * 4) * .6)), relva9).offsetHSL(0, 0, (g9 - Math.floor(g9) - .5) * .03); cs.push(cor.r, cor.g, cor.b);
                if (i && k) { const a = i * (K + 1) + k, b = a - K - 1; ind.push(b - 1, a - 1, b, b, a - 1, a); } } });
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setIndex(ind); const h = g.toNonIndexed(); h.computeVertexNormals(); const o = new THREE.Mesh(h, terraSoc); o.userData.vivo = true; o.castShadow = o.receiveShadow = true; cena.add(o); terreno.userData.socalco = o;
        { // a volta do canto e o lado nascente, por trás dos arbustos
            const v = [], cs = [], ind = [], NC = 14, NE = 64, K = NC + NE, ns = xs.map(x => x - CANTO_S[0]); ns[0] = 0;
            for (let k = 0; k <= K; k++) for (let i = 0; i < ns.length; i++) { const n = ns[i], T = k / NC * Math.PI / 2, x = k <= NC ? CANTO_S[0] + Math.cos(T) * n : mistura(CANTO_S[0], -4.5, (k - NC) / NE), z = k <= NC ? CANTO_S[1] + Math.sin(T) * n : CANTO_S[1] + n, g9 = Math.sin(x * 91.7 + z * 47.3) * 43758.5453, u = degrau(-1, 11, x);
                const w9 = k ? 0 : 1, y = i === 0 ? -.6 : w9 ? (n > 13.7 ? altura(x, CANTO_S[1]) + .04 : socalco(x, CANTO_S[1])) : i === 1 ? .9 * u : altura(x, z + .001) + .04; v.push(x, y - (i === ns.length - 1 || k === K ? .16 : 0), z);
                const cS = k <= NC ? 1 : quantoS(x), talude = Math.max(1 - degrau(1.08, 1.55, n), degrau(7.9, 8.4, n) * (1 - degrau(12.2, 12.95, n)) * degrau(.05, .75, cS)); cor.set(0x7a7a50).lerp(outra.set(0x9b7d6b), talude).lerp(outra.set(0x7b5748).lerp(monte9, limita(.72 + ruido(x * 1.7, z * 1.3) * .5)), Math.max(degrau(12.4, 14.6, n), 1 - u, degrau(7, 9.5, n) * (1 - degrau(.05, .8, cS)))).offsetHSL(0, 0, (g9 - Math.floor(g9) - .5) * .03); cs.push(cor.r, cor.g, cor.b);
                if (i && k) { const L9 = ns.length, a = k * L9 + i, b = a - L9; ind.push(b - 1, b, a - 1, b, a, a - 1); } }
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setIndex(ind); const h = g.toNonIndexed(); h.computeVertexNormals(); const o = new THREE.Mesh(h, terraSoc); o.userData.vivo = true; o.receiveShadow = true; cena.add(o);
        }
        { // árvores e plantas espalhadas pelo primeiro socalco e, no de cima, plantas pelas bermas
            let q5 = 77; const a5 = () => (q5 = (q5 * 16807) % 2147483647) / 2147483647, folhas = [], troncos = [], capim = [], flores = [], V5 = [0x5f8f3c, 0x7a9c3a, 0x4a7a3c, 0x8fae4a, 0x5c7a35], y5 = (x, z) => (z > CANTO_S[1] ? altura(x, z) + .04 : socalco(x, z)) + .02;
            const moita = (x, z, q) => { const c = V5[Math.floor(a5() * 5)]; for (let k = 0; k < 3; k++) { const e = q * (.6 + a5() * .5), X = x + (a5() - .5) * q * 1.3, Z = z + (a5() - .5) * q * 1.3; folhas.push([X, y5(x, z) + e * .45, Z, [e, e * .8, e], c, a5() * 6]); } };
            const erva = (x, z) => { for (let k = 0; k < 4; k++) capim.push([x + (a5() - .5) * .3, y5(x, z) + .25, z + (a5() - .5) * .3, [1, .5 + a5() * .5, 1], [0xb9a860, 0x93a04c, 0x8ba64f][k % 3], a5() * 6, (a5() - .5) * .5, (a5() - .5) * .5]); };
            const flor = (x, z) => { const c = [0xa56a9c, 0xd9b92e, 0xd65aa8][Math.floor(a5() * 3)]; folhas.push([x, y5(x, z) + .16, z, [.3, .24, .3], 0x5c7a35, a5() * 6]); for (let k = 0; k < 4; k++) flores.push([x + (a5() - .5) * .45, y5(x, z) + .36 + a5() * .1, z + (a5() - .5) * .45, .07, c]); };
            const arvore = (x, z, h) => { const y = y5(x, z), R = h * .33, c = Math.floor(a5() * 5); troncos.push([x, y + h * .32, z, [1, h * .66, 1], 0x6f5840]); for (let k = 0; k < 7; k++) { const A = k * 2.4 + a5(), f = k < 5 ? .62 : .12, e = R * (.55 + a5() * .3); folhas.push([x + Math.cos(A) * R * f, y + h * (k < 5 ? .68 : .88) + (a5() - .5) * R * .4, z + Math.sin(A) * R * f, [e, e * .85, e], V5[(c + (k % 2) * 2) % 5], a5() * 6]); } };
            [[60.4, -45.6, 3.6], [56.4, -45.8, 2.8], [59.6, -40.6, 3.9], [55.7, -27.6, 2.6], [59.7, -24.6, 4.1], [56.6, -19.4, 2.7], [59.2, -11.6, 3.7], [57, -3.2, 3.1], [59.8, 5.4, 4], [56.8, 13.6, 2.9], [59.4, 21.8, 3.8], [57.4, 30.2, 3.2], [58.4, 41.4, 3.6], [54.6, 43.6, 2.8], [47.8, 42.6, 3.7], [41.2, 41, 2.7], [35.6, 43.4, 3.9], [28.4, 41.6, 3], [22, 43.2, 3.6], [15.8, 41.4, 2.8]].forEach(([x, z, h]) => arvore(x, z, h));
            for (let n = 0; n < (movel ? 70 : 120); n++) { const x = 54.5 + a5() * 6.1, z = mistura(-53, 37, a5()), t = a5(); if (ate(x, z)[0] < 5) continue; t < .45 ? moita(x, z, .3 + a5() * .4) : t < .8 ? erva(x, z) : flor(x, z); }
            for (let n = 0; n < (movel ? 60 : 110); n++) { const z = mistura(-47, 37, (n + a5()) / (movel ? 60 : 110)), x = 65.15 + a5() * 1.5, t = a5(); t < .6 ? moita(x, z, .35 + a5() * .45) : t < .82 ? erva(x, z) : flor(x, z); }
            for (let n = 0; n < (movel ? 60 : 110); n++) { const x = 8 + a5() * 50, e = 2.4 + a5() * 5.2, z = x > CANTO_S[0] ? CANTO_S[1] + Math.sqrt(Math.max(0, e * e - (x - CANTO_S[0]) ** 2)) : CANTO_S[1] + e, t = a5(); if (z < CANTO_S[1] + .3) continue; t < .45 ? moita(x, z, .3 + a5() * .4) : t < .8 ? erva(x, z) : flor(x, z); } // o socalco do lado nascente
            for (let n = 0, N = movel ? 50 : 90; n < N; n++) { const q = (n + a5()) / N, e = 12.45 + a5() * 1.5, T = q / .3 * Math.PI / 2, x = q < .3 ? CANTO_S[0] + Math.cos(T) * e : mistura(CANTO_S[0], 9, (q - .3) / .7), z = q < .3 ? CANTO_S[1] + Math.sin(T) * e : CANTO_S[1] + e, t = a5(); t < .6 ? moita(x, z, .35 + a5() * .45) : t < .82 ? erva(x, z) : flor(x, z); } // bermas do socalco de cima, a dar a volta
            { // um ou outro arbusto agarrado às paredes dos dois socalcos
                const em = (q, e) => { const L1 = 84, L2 = 18, L3 = 92, d = q * (L1 + L2 + L3); if (d < L1) return [CANTO_S[0] + e, -46.4 + d]; if (d < L1 + L2) { const T = (d - L1) / L2 * Math.PI / 2; return [CANTO_S[0] + Math.cos(T) * e, CANTO_S[1] + Math.sin(T) * e]; } return [CANTO_S[0] - (d - L1 - L2) * .46, CANTO_S[1] + e]; }; /* só até onde há socalcos */
                const agarra = (q, e, t) => { const c = V5[Math.floor(a5() * 5)], N = 2 + Math.floor(a5() * 4), sobe = e < 2 ? .16 : .9; for (let k = 0; k < N; k++) { const r9 = t * (.5 + a5() * .6), [X, Z] = em(q + (a5() - .5) * t * 2.6 / 194, Math.max(.12, e + (a5() - .5) * t * sobe)); folhas.push([X, y5(X, Z) + r9 * .15, Z, [r9 * (.85 + a5() * .4), r9 * .8, r9 * (.85 + a5() * .4)], c, a5() * 6]); } }; // espalha-se ao longo da parede, não em fila de cima a baixo
                // [onde começa, quantos, abertura do grupo, distância à parede, tamanho]: grupos irregulares, uns isolados e outros juntos, com bocados de parede sem nada
                [[.035, 1, 0, .8, .3], [.062, 3, .02, .7, .5], [.171, 1, 0, .45, .55], [.262, 4, .034, .75, .42], [.288, 1, 0, .3, .28], [.397, 2, .012, .85, .6]].forEach(([q, N, ab, e, t]) => { for (let n = 0; n < N; n++) agarra(q + (a5() + a5() - 1) * ab, limita(e + (a5() - .5) * .7, .2, 1.05), t * (.45 + a5() * .95)); });
                [[.018, 2, .012, 9.2, .5], [.094, 5, .036, 10.6, .75], [.121, 1, 0, 8.8, .35], [.236, 1, 0, 11.4, .9], [.3, 3, .02, 9.6, .45], [.447, 1, 0, 10.2, .4], [.522, 6, .04, 10.9, .8], [.561, 2, .02, 8.9, .5], [.69, 2, .012, 10.4, .95], [.79, 4, .034, 9.8, .6]].forEach(([q, N, ab, e, t]) => { for (let n = 0; n < N; n++) { const d = q + (a5() + a5() - 1) * ab, e2 = limita(e + (a5() - .5) * 3, 8.3, 12); agarra(d, e2, t * (.4 + a5())); if (a5() < .3) { const [x, z] = em(d + (a5() - .5) * .03, limita(e2 + (a5() - .5) * 2, 8.3, 12)); erva(x, z); } } });
            }
            const F5 = repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { roughness: 1, flatShading: true }), folhas), T5 = repetir(new THREE.CylinderGeometry(.06, .1, 1, 6), mat(0xffffff, { roughness: 1 }), troncos); F5.castShadow = T5.castShadow = true;
            cena.add(F5, T5, repetir(new THREE.ConeGeometry(.05, 1, 4), mat(0xffffff, { roughness: 1 }), capim), repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { roughness: .8 }), flores));
        }
    }
    { // moitas ao pé da parede da estrada, a norte da bancada
        const v = [], cs = [], ind = [], NX = 9, NZ = 26, moitas = [];
        for (let i = 0; i <= NX; i++) {
            const x = i ? mistura(52.72, 58, i / NX) : 52.2;
            let fim = -38;
            while (fim > -80 && ate(x, fim)[0] > 4.3) fim -= .25;
            for (let k = 0; k <= NZ; k++) {
                const z = mistura(-36.95, fim, k / NZ), y = socalco(x, z), t = limita(.5 + ruido(x * 5, z * 5) * .7);
                v.push(x, y, z);
                cor.set(0x8f6350).lerp(outra.set(0x6f8e3e), degrau(.45, .75, t) * .85 * degrau(1, 4, -36.9 - z)).lerp(outra.set(x < 54 ? 0x9b7d6b : 0x7a7a50), degrau(-51.5, -47, z)).offsetHSL(0, 0, (acaso() - .5) * mistura(.05, .035, degrau(-51.5, -47, z)));
                cs.push(cor.r, cor.g, cor.b);
                if (i && k) { const a = i * (NZ + 1) + k, b = a - NZ - 1; ind.push(b - 1, a - 1, a, b - 1, a, b); }
                if (k > 2 && acaso() < .3 && (z < -48.5 || (acaso(), acaso(), false))) { const q = .25 + acaso() * .5; moitas.push([x, y + q * .15, z, [q * 1.2, q * .75, q], [0x6f8e3e, 0x5c7a35, 0x8ba64f, 0x4e7236][(i + k) % 4], acaso() * 6]); }
            }
        }
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
        g.setIndex(ind); g.computeVertexNormals();
        const b = repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { roughness: 1 }), moitas.filter(q => ate(q[0], q[2])[0] < 6.4)); b.castShadow = false;
        cena.add(b);
    }
    const mar = new THREE.Mesh(new THREE.CircleGeometry(1900, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2c6f9e, roughness: .42, metalness: .1 }));
    mar.position.y = -42;
    cena.add(mar);

    // alcatrão, traços brancos e carros
    const fita = (pts, largo, m, y) => {
        const v3 = [], ind = [];
        pts.forEach((q, i) => {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L * largo / 2, nz = (b.x - a.x) / L * largo / 2;
            v3.push(q.x + nx, q.y + y, q.z + nz, q.x - nx, q.y + y, q.z - nz);
            if (i) { const k = i * 2; ind.push(k - 2, k - 1, k, k - 1, k + 1, k); }
        });
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v3, 3));
        g.setIndex(ind);
        g.computeVertexNormals();
        const o = new THREE.Mesh(g, m);
        o.receiveShadow = true;
        return o;
    };
    /* asfalto: brita miúda e manchas largas, sem fendas nem remendos. Repete sem se notar a emenda; na estrada leva também o polido das rodas e a sujidade das bermas */
    const pintaAsfalto = (W9, H9, estrada) => { const t = pintar(W9, H9, (c, w, h) => { let q = 7919; const a = () => (q = (q * 16807) % 2147483647) / 2147483647, volta = f => { for (const x of [0, -w, w]) for (const y of estrada ? [0] : [0, -h, h]) { c.save(); c.translate(x, y); f(); c.restore(); } };
        c.fillStyle = '#46484f'; c.fillRect(0, 0, w, h); const e9 = w / (estrada ? 2048 : 1024);
        for (let i = 0; i < 46; i++) { const x = a() * w, y = a() * h, R = (70 + a() * 170) * e9, l = a() < .5; volta(() => { const g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, l ? 'rgba(118,120,126,.17)' : 'rgba(18,19,24,.2)'); g.addColorStop(1, 'rgba(60,62,68,0)'); c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2); }); }
        if (estrada) { [.135, .325, .675, .865].forEach(v => { const g = c.createLinearGradient(0, (v - .06) * h, 0, (v + .06) * h); g.addColorStop(0, 'rgba(24,25,30,0)'); g.addColorStop(.5, 'rgba(24,25,30,.3)'); g.addColorStop(1, 'rgba(24,25,30,0)'); c.fillStyle = g; c.fillRect(0, (v - .06) * h, w, .12 * h); }); [[0, .05], [1, .95]].forEach(([p0, p1]) => { const g = c.createLinearGradient(0, p0 * h, 0, p1 * h); g.addColorStop(0, 'rgba(122,112,94,.5)'); g.addColorStop(1, 'rgba(122,112,94,0)'); c.fillStyle = g; c.fillRect(0, Math.min(p0, p1) * h, w, .05 * h); }); } // rodados e bermas com terra
        const N = Math.round(w * h / (movel ? 26 : 34)), cs = ['rgba(146,148,154,.34)', 'rgba(108,111,118,.42)', 'rgba(24,25,30,.42)', 'rgba(14,15,19,.34)', 'rgba(166,158,146,.24)']; for (let i = 0; i < N; i++) { const l = a(), z = l < .9 ? 1 : 2; c.fillStyle = cs[Math.floor(a() * 5)]; c.fillRect(a() * w, a() * h, z, z); } // a brita
        });
        t.wrapS = THREE.RepeatWrapping; t.wrapT = estrada ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; return t; };
    const asfaltoT = pintaAsfalto(movel ? 512 : 1024, movel ? 512 : 1024, false); asfaltoT.repeat.set(1 / 5.3, 1 / 5.3);
    const asfalta = (o, comUv) => { const m = o.material; m.color.set(0xffffff); m.map = asfaltoT; m.roughness = .95; if (!comUv) { const P = o.geometry.attributes.position, u = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { u[i * 2] = P.getX(i); u[i * 2 + 1] = P.getZ(i); } o.geometry.setAttribute('uv', new THREE.BufferAttribute(u, 2)); } return o; };
    const alcatrao = mat(0x46484f, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    { // a estrada, desenhada já nas posições finais, encostada ao murete
        const v3 = [], ind = [], uvE = [], LE9 = curva.getLength(), N = 460; for (let i = 0; i <= N; i++) { uvE.push(i / N * LE9 / 18.4, 0, i / N * LE9 / 18.4, 1); const e = noEixo(i / N), bd = e.x < -97.6 && e.x > -118 ? 4.36 : 4.44 /* na boca da rampa a estrada acaba no bico do muro */; v3.push(e.x + e.dz * bd, e.y + .35, e.z - e.dx * bd, e.x - e.dz * (4 + e.w), e.y + .35, e.z + e.dx * (4 + e.w)); if (i) { const k = i * 2; ind.push(k - 2, k, k - 1, k - 1, k, k + 1); } }
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v3, 3)); g.setIndex(ind); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvE, 2)); g.computeVertexNormals(); const alcatraoE = alcatrao.clone(); alcatraoE.color.set(0xffffff); alcatraoE.roughness = .95; alcatraoE.map = pintaAsfalto(movel ? 1024 : 2048, movel ? 512 : 1024, true); const o = new THREE.Mesh(g, alcatraoE), r = new THREE.Group(); o.receiveShadow = true; r.add(o); cena.add(rigido(r));
    }
    const alcatraoR = alcatrao.clone(); alcatraoR.side = THREE.FrontSide; // só a face de cima: a de baixo aparecia em risco preto na quebra da rampa
    { // rampa de acesso ao parque: abre-se na boca e funde-se com a estrada
        const v3 = [], ind = [], NL = 14; PONTOS_A.forEach((q, n) => { for (let k = 0; k <= NL; k++) { const u = mistura(-q.esq - (n < 30 ? .25 + 1 * (1 - degrau(9, 13, n)) : 0) /* encosta ao muro e, na esquina, à estrada: sem frestas */, q.dir, k / NL), x = q.x + q.nx * u, z = q.z + q.nz * u; v3.push(x, pisoA(x, z) + folgaA(x, z, ate(x, z)[0]) - .16 * k / NL * degrau(3.5, 6, ate(x, z)[0]) * (1 - ladeA(x, z, ate(x, z)[0])), z); /* sempre a cair para a direita, por igual, até à curva */ /* sem lomba: à entrada cai para a direita, para a berma da rampa */ if (n && k) { const a = n * (NL + 1) + k, b = a - NL - 1; ind.push(b - 1, b, a - 1, b, a, a - 1); } } });
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v3, 3)); g.setIndex(ind); g.computeVertexNormals(); const o = asfalta(new THREE.Mesh(g, alcatraoR)); o.receiveShadow = true; cena.add(o);
        const sv = []; [0, NL].forEach(k => { for (let n = 1; n < PONTOS_A.length; n++) { const i = ((n - 1) * (NL + 1) + k) * 3, j = (n * (NL + 1) + k) * 3, A = v3.slice(i, i + 3), B = v3.slice(j, j + 3), C = [A[0], A[1] - 1.6, A[2]], D = [B[0], B[1] - 1.6, B[2]]; sv.push(...A, ...B, ...C, ...C, ...B, ...D); } }); // beiras fechadas até ao chão: nunca se vê por baixo do alcatrão
        const gs = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sv, 3)); gs.computeVertexNormals(); const os = new THREE.Mesh(gs, mat(0x7a6248, { roughness: 1, side: THREE.DoubleSide })); os.receiveShadow = true; cena.add(os);
    }
    { // chão à volta da rampa, em malha fina, para não haver quebras
        const { x1: X1, x2: X2, z1: Z1, z2: Z2, nx, nz } = MANTO, g = new THREE.PlaneGeometry(X2 - X1, Z2 - Z1, nx, nz).rotateX(-Math.PI / 2).translate((X1 + X2) / 2, 0, (Z1 + Z2) / 2), v = g.attributes.position, cs = [];
        for (let i = 0; i < v.count; i++) { const x = v.getX(i), z = v.getZ(i), borda = x < X1 + .1 || x > X2 - .1 || z < Z1 + .1 || z > Z2 - .1, [d, , oeste] = ate(x, z); v.setY(i, oeste ? -60 : altura(x, z) - (borda ? .16 : .1)); cor.set(0x7b5748).lerp(outra.set(0x56703a), limita(.72 + ruido(x * 1.7, z * 1.3) * .5)); corManto(x, z, cor); if (Math.hypot(x + 81.3, z + 11) < 1.6) cor.set(0x55565a); /* debaixo da árvore, ao fundo da rampa: alcatrão, sem verde */ cs.push(cor.r, cor.g, cor.b); }
        g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat(0xffffff, { vertexColors: true, roughness: 1 })); o.receiveShadow = true; cena.add(o);
        for (let i = 0; i < v.count; i++) { const x = v.getX(i), z = v.getZ(i); if (x < X1 + .1 || x > X2 - .1 || z < Z1 + .1 || z > Z2 - .1) v.setY(i, v.getY(i) - .9); } // a borda mete-se debaixo da encosta só depois de calculada a luz: não faz risca
    }
    const terraE = (e, d) => { const h = bordaT(e.x), Z = e.z + e.dx * d; return mistura(e.y + h + .06, Math.max(altura(puxa0(e.x - e.dz * d), Z), e.y + h * .8), degrau(0, 2.5, d - 5 - e.w)); }; // o terreno por trás do murete
    { // do lado de lá da estrada: a levada, o muro alto de cimento e, pelo cimo dele, o terreno
        const N = 460, levada = [], muro = [], uvM = [], capa = [], terra = [], corT = [], indT = [], NT = 13, q = (o, A, B, C, D) => o.push(...A, ...B, ...C, ...C, ...B, ...D); let antes = null, corrido = 0, filas = 0;
        for (let i = 0; i <= N; i++) {
            const e = noEixo(i / N), m = MURO_E(e.x); if (m < .02) { antes = null; filas = 0; continue; }
            const t1 = 4 + e.w, P = (d, y) => [e.x - e.dz * d, e.y + y, e.z + e.dx * d], h = .35 + ALTO_E * m * ALTO_EX(e.x), a = { b0: P(t1, .36), b1: P(t1 + .13, .36), f0: P(t1 + .13, .02), f1: P(t1 + .62, .02), m0: P(t1 + .62, 0), m1: P(t1 + .7, h), c0: P(t1 + .62, h), c1: P(t1 + .62, h + .12), c2: P(t1 + 1.12, h + .12), c3: P(t1 + 1.12, h - .4), h, x: e.x, e, t1 }, P9 = (o, u, y) => [o.e.x - o.e.dz * (o.t1 + u), o.e.y + y, o.e.z + o.e.dx * (o.t1 + u)];
            if (antes) {
                const b = antes, L = Math.hypot(a.m0[0] - b.m0[0], a.m0[2] - b.m0[2]); q(levada, b.b0, b.b1, a.b0, a.b1); q(levada, b.b1, b.f0, a.b1, a.f0); q(levada, b.f0, b.f1, a.f0, a.f1);
                if (e.x < BAIA.x2 - .01) { q(levada, P9(b, .62, .02), P9(b, .62, .36), P9(a, .62, .02), P9(a, .62, .36)); q(levada, P9(b, .62, .36), P9(b, .8, .36), P9(a, .62, .36), P9(a, .8, .36)); } else { // a levada segue sempre a direito; o murete só vem até à entrada
                q(muro, b.m0, b.m1, a.m0, a.m1); const u0 = corrido / 3.2, u1 = (corrido + L) / 3.2; uvM.push(u0, 0, u0, b.h / 3.2, u1, 0, u1, 0, u0, b.h / 3.2, u1, a.h / 3.2); corrido += L;
                q(capa, b.c0, b.c1, a.c0, a.c1); q(capa, b.c1, b.c2, a.c1, a.c2); q(capa, b.c2, b.c3, a.c2, a.c3); }
            }
            antes = a;
            for (let k = 0; k <= NT; k++) { // o terreno encosta ao cimo do muro
                const d = t1 + 1.05 + Math.pow(k / NT, 1.25) * 14, [X, , Z] = P(d, 0), x0 = puxa0(X), v = altura(x0, Z), y = e.x > -160.5 && e.x < -128.5 ? e.y - 4 /* a entrada tem malha própria */ : k === NT ? v - .5 : terraE(e, d); terra.push(X, y, Z);
                cor.set(0x7b5748).lerp(outra.set(0x56703a), limita(.92 + ruido(x0 * 1.7, Z * 1.3) * .22)).lerp(outra.set(0x7d9a48), .45).offsetHSL(0, 0, Math.sin(i * 12.9 + k * 7.3) * .014); corT.push(cor.r, cor.g, cor.b);
                if (filas && k) { const c = terra.length / 3 - 1, g = c - NT - 1; indT.push(g - 1, c - 1, g, g, c - 1, c); }
            }
            filas++;
        }
        const r = new THREE.Group(), peca = (v, m) => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.receiveShadow = true; r.add(o); return o; };
        peca(levada, mat(0xa9a69d, { roughness: 1, side: THREE.DoubleSide })); peca(capa, mat(0xaaa69c, { roughness: 1, side: THREE.DoubleSide }));
        const cimentoE = pintar(movel ? 1024 : 2048, 1024, (k, w, h) => { // cimento à vista em tons de cinza: manchas, escorridos e marcas da cofragem, sem padrão certo
            let sem = 91; const a = () => (sem = (sem * 16807) % 2147483647) / 2147483647, roda = (x, f) => [-w, 0, w].forEach(d => f(x + d));
            k.fillStyle = '#8d9194'; k.fillRect(0, 0, w, h);
            for (let n = 0; n < 130; n++) { const x = a() * w, y = a() * h, q = 40 + a() * 190, claro = a() < .5, f = .05 + a() * .1; roda(x, u => { const g = k.createRadialGradient(u, y, 0, u, y, q); g.addColorStop(0, claro ? `rgba(188,193,197,${f})` : `rgba(62,67,72,${f})`); g.addColorStop(1, 'rgba(128,132,136,0)'); k.fillStyle = g; k.fillRect(u - q, y - q, q * 2, q * 2); }); }
            let y = 0; while (y < h) { y += 70 + a() * 90; k.fillStyle = `rgba(48,52,57,${.1 + a() * .12})`; k.fillRect(0, y, w, 2); k.fillStyle = 'rgba(215,219,222,.1)'; k.fillRect(0, y + 2, w, 2); } // tábuas da cofragem
            [.08, .41, .69].forEach(f => { const x = f * w; k.fillStyle = 'rgba(40,44,48,.3)'; k.fillRect(x, 0, 3, h); k.fillStyle = 'rgba(220,224,227,.12)'; k.fillRect(x + 3, 0, 2, h); }); // juntas
            for (let n = 0; n < 46; n++) { const x = a() * w, l = 4 + a() * 22, c = h * (.12 + a() * .6), g = k.createLinearGradient(0, 0, 0, c); g.addColorStop(0, `rgba(44,48,50,${.1 + a() * .2})`); g.addColorStop(1, 'rgba(44,48,50,0)'); k.fillStyle = g; roda(x, u => k.fillRect(u, 0, l, c)); } // escorridos da água, de cima
            const pe = k.createLinearGradient(0, h, 0, h * .8); pe.addColorStop(0, 'rgba(52,58,54,.42)'); pe.addColorStop(1, 'rgba(52,58,54,0)'); k.fillStyle = pe; k.fillRect(0, h * .8, w, h * .2);
            for (let n = 0; n < 5200; n++) { const t = 1 + a() * 2.4; k.fillStyle = a() < .5 ? 'rgba(30,33,36,.14)' : 'rgba(230,233,236,.12)'; k.fillRect(a() * w, a() * h, t, t); }
        });
        cimentoE.wrapS = THREE.RepeatWrapping; cimentoE.repeat.set(.36, .9);
        const oM = peca(muro, mat(0xffffff, { roughness: 1, side: THREE.DoubleSide, map: cimentoE })); oM.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvM, 2)); oM.castShadow = true;
        const gT = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(terra, 3)).setAttribute('color', new THREE.Float32BufferAttribute(corT, 3)); gT.setIndex(indT); gT.computeVertexNormals(); const oT = new THREE.Mesh(gT, mat(0xffffff, { vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide })); oT.receiveShadow = true; r.add(oT); cena.add(rigido(r));
    }
    { // traços ao meio, pintados no alcatrão: acompanham a curva e a subida
        const v = [], LE = curva.getLength(), meio = (k, d) => { const e = noEixo(k), o = e.w / 2 + d; return [e.x - e.dz * o, e.y + .358, e.z + e.dx * o]; };
        for (let i = 4; i < 376; i += 4) for (let n = 0; n < 3; n++) { const k1 = i / 380 + (n * .8 - 1.2) / LE, k2 = k1 + .8 / LE, A = meio(k1, -.07), B = meio(k1, .07), C = meio(k2, -.07), D = meio(k2, .07); v.push(...A, ...B, ...C, ...C, ...B, ...D); }
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat(0xe9e9e6, { side: THREE.DoubleSide, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6 })), q = new THREE.Group(); o.receiveShadow = true; q.add(o); cena.add(rigido(q));
    }
    { // a subir, do lado direito: passeio em terra batida, da largura de um carro, e plantas rasteiras na borda
        const v = [], cs = [], ind = [], COL = [[4.34, .335], [5.2, .33], [6.1, .3], [6.95, .22], [7.6, .1], [8.8], [10.2], [11.8], [13.6], [15.6], [18], [20.5]], NC = COL.length, moitas = [], ervas = [], flores = []; let n = 0, sem = 7; const a = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
        for (let k = .0; k < 1; k += .0016) {
            const e = noEixo(k); if (e.z < -238 || e.x > -107) continue; const P = (d, y) => [e.x + e.dz * d, e.y + y, e.z - e.dx * d], fecha = limita((-107 - e.x) / 5);
            COL.forEach(([d, y], c) => { const w = 4.4 + (d - 4.4) * mistura(.15, 1, fecha), p = P(w, 0), chao9 = altura(puxa0(p[0]), p[2]), fundo9 = c === NC - 1 ? .55 : -.06, h = y === undefined ? chao9 - (e.x > -134 ? .6 * degrau(-134, -131, e.x) : 0) - fundo9 : y + e.y; v.push(p[0], h - (c && c < 4 ? a() * .025 : 0), p[2]);
                cor.set(c < 4 ? 0x8c6d4d : c === 4 ? 0x6f7a45 : 0x5c7a3a).lerp(outra.set(c < 4 ? 0xa88a66 : c < 7 ? 0x7c8a48 : 0x76603f), a() * (c < 7 ? .75 : .55)); if (c > 3) corManto(p[0] + 3, p[2], cor); cs.push(cor.r, cor.g, cor.b); if (n && c) { const u = n * NC + c, w2 = u - NC; ind.push(w2 - 1, w2, u - 1, w2, u, u - 1); } }); n++;
            if (fecha > .6) for (let q = 0; q < (movel ? 1 : 2); q++) { const d = 7.05 + a() * .9, [x, y, z] = P(d, .12 - (d - 7.05) * .4), t = a(); if (t < .5) { const h = .16 + a() * .2; moitas.push([x, y + h * .35, z, [h * 1.9, h, h * 1.7], [0x5f8f3c, 0x6f9a45, 0x4f7d34, 0x86a04a][Math.floor(a() * 4)], a() * 6]); if (t < .24) for (let m = 0; m < 5; m++) flores.push([x + (a() - .5) * h * 3, y + h * (.9 + a() * .5), z + (a() - .5) * h * 3, .045, [0xf2c21b, 0xfaf7f2, 0xd65aa8, 0xe8552f][Math.floor(t * 16)]]); } else for (let m = 0; m < 5; m++) { const h = .2 + a() * .28; ervas.push([x + (a() - .5) * .5, y + h * .42, z + (a() - .5) * .5, [1, h, 1], [0x79ad48, 0x5f9a38, 0xb7a35f][m % 3], 0, (a() - .5) * .7, (a() - .5) * .7]); } }
        }
        const copaF = [], folhaL = [], troncosE = [], hastes = [], verdesE = [0x4f7d34, 0x3f6a2c, 0x5f8f3c, 0x6f8f3e, 0x2f5a2c], solo = (X, z) => altura(puxa0(X), z);
        const rasteira = (x, y, z, e = 1) => { const t = a(); if (t < 0) { /* sem bolas verdes: só ervas e flores */ const h = (.07 + a() * .1) * e; for (let m = 0; m < 3; m++) moitas.push([x + (a() - .5) * .35, y + h * .3, z + (a() - .5) * .35, [h * 2, h, h * 1.9], [0x7a9c4a, 0x6f8f3e, 0x8fa85a][m], a() * 6]); if (t < .16) for (let m = 0; m < 4; m++) flores.push([x + (a() - .5) * .4, y + h * 1.1, z + (a() - .5) * .4, .032, [0xf2c21b, 0xfaf7f2, 0xd65aa8][m % 3]]); } else for (let m = 0; m < 6; m++) { const h = (.1 + a() * .16) * e; ervas.push([x + (a() - .5) * .35, y + h * .42, z + (a() - .5) * .35, [.8, h, .8], [0x8fa85a, 0x79ad48, 0xb7a35f][m % 3], 0, (a() - .5) * .9, (a() - .5) * .9]); } };
        const alta = (x, y, z, e = 1) => { const t = a(); // arbustos, canas, piteiras e arvoredo novo
            if (t < .5) { /* em vez de arbustos redondos: tufos de capim alto, com flores */ const h0 = (.7 + a() * .6) * e; for (let m = 0; m < 16; m++) { const h = h0 * (.6 + a() * .5), A = a() * 6.3, i9 = a() * .5; hastes.push([x + Math.cos(A) * .25 + Math.cos(A) * Math.sin(i9) * h / 2, y + Math.cos(i9) * h / 2, z + Math.sin(A) * .25 + Math.sin(A) * Math.sin(i9) * h / 2, [1, h, 1], [0x9aa85a, 0xb3a96a, 0x7f9a46, 0xc2b37a][m % 4], 0, Math.sin(A) * i9, -Math.cos(A) * i9]); } if (t < .2) for (let m = 0; m < 6; m++) flores.push([x + (a() - .5) * .6, y + h0 * (.7 + a() * .4), z + (a() - .5) * .6, .05, t < .1 ? 0xd65aa8 : 0xf2c21b]); } else if (false) { const q = (.5 + a() * .55) * e, c9 = verdesE[Math.floor(a() * 5)]; for (let m = 0; m < 4; m++) copaF.push([x + (a() - .5) * q * 1.4, y + q * (.5 + m * .28), z + (a() - .5) * q * 1.4, [q * (1 - m * .13), q * .85, q * (1 - m * .13)], c9, a() * 6]); if (t < .2) for (let m = 0; m < 12; m++) { const A = a() * 6.3; flores.push([x + Math.cos(A) * q * 1.25, y + q * (.6 + a() * 1), z + Math.sin(A) * q * 1.25, .06, t < .1 ? 0xd65aa8 : 0xf2c21b]); } }
            else if (t < .72) for (let m = 0; m < 12; m++) { const h = (1.4 + a() * 1.2) * e; hastes.push([x + (a() - .5) * .7, y + h * .46, z + (a() - .5) * .7, [1, h, 1], [0x7f9a46, 0x93a858, 0x6b8a3c][m % 3], 0, (a() - .5) * .34, (a() - .5) * .34]); }
            else if (t < .86) for (let m = 0; m < 12; m++) { const A = m * 2.4, i9 = .35 + a() * .7, h = (.9 + a() * .4) * e; hastes.push([x + Math.cos(A) * Math.sin(i9) * h / 2, y + Math.cos(i9) * h / 2, z + Math.sin(A) * Math.sin(i9) * h / 2, [2, h, 1.2], 0x7f9f86, 0, Math.sin(A) * i9, -Math.cos(A) * i9]); }
            else if (t < .955) { // árvore de folha: dois ou três troncos e a copa em tufos, cada uma do seu verde; algumas em flor
                const h = (1.7 + a() * 1) * e, verdes = [[0x5f8f3c, 0x6f9f45, 0x4f7d34], [0x7a9c3a, 0x8fae4a, 0x678a32], [0x4a7a3c, 0x5c8c4a, 0x3f6a34]][Math.floor(a() * 3)], N = 2 + Math.floor(a() * 2), R = (.85 + a() * .35) * e, florida = a() < .45 ? [0xd65aa8, 0x8f6fd0, 0xf28a2e, 0xfaf7f2][Math.floor(a() * 4)] : 0;
                for (let m = 0; m < N; m++) { const A = m * 6.28 / N + a(), i9 = .12 + a() * .16; troncosE.push([x + Math.cos(A) * Math.sin(i9) * h / 2, y + h * .5, z + Math.sin(A) * Math.sin(i9) * h / 2, [.8, h, .8], 0x8a6f52, 0, Math.sin(A) * i9, -Math.cos(A) * i9]); }
                for (let m = 0; m < 9; m++) { const A = m * 2.4, k = m < 6 ? .62 : .22, q = R * (m < 6 ? .5 : .56) * (.85 + a() * .3); copaF.push([x + Math.cos(A) * R * k, y + h + (m < 6 ? .05 + a() * .3 : .5 + a() * .25) * R, z + Math.sin(A) * R * k, [q, q * .82, q], verdes[m % 3], a() * 6]); }
                if (florida) for (let m = 0; m < 26; m++) { const A = a() * 6.28, f = a() * 1.35; flores.push([x + Math.cos(A) * R * Math.cos(f) * 1.05, y + h + .12 * R + Math.sin(f) * R * .95, z + Math.sin(A) * R * Math.cos(f) * 1.05, .07, florida]); }
            } else { const N = 9; for (let m = 0; m < N; m++) { // planta de folha larga, como a bananeira
                const A = m * 2.4 + a() * .3, i9 = .25 + (m / N) * .75, h = (1.5 + a() * .5) * e; folhaL.push([x + Math.cos(A) * Math.sin(i9) * h * .5, y + .35 * e + Math.cos(i9) * h * .5, z + Math.sin(A) * Math.sin(i9) * h * .5, [1.5, h, .35], [0x6fa544, 0x5a9038, 0x83b552][m % 3], 0, Math.sin(A) * i9, -Math.cos(A) * i9]); } troncosE.push([x, y + .3 * e, z, [1.3, .7 * e, 1.3], 0x7f8f4a]); }
        };
        for (let k = 0; k < 1; k += movel ? .0021 : .0012) { const e = noEixo(k); if (e.z < -230 || e.x > -108.7) continue; const P = (d, y) => [e.x + e.dz * d, e.y + y, e.z - e.dx * d], perto9 = limita((-108.7 - e.x) / 5);
            for (let m = 0; m < 2; m++) if (a() < .62 * perto9 + .1) { const d = a() < .6 ? 5.9 + a() * 1 : 4.75 + a() * 1.1; rasteira(...P(d, .31 - Math.max(0, d - 6) * .06)); } // na terra batida
            if (a() < .62) { const d = 8.6 + a() * a() * 7, [x, , z] = P(d, 0); alta(x, Math.min(solo(x, z), e.y + .1), z, mistura(.7, 1.15, limita((d - 8.6) / 3))); } } // e logo a seguir, no terreno
        for (let n = 5; n < 50; n++) for (let m = 0; m < (movel ? 2 : 4); m++) { const q = PONTOS_A[Math.min(63, n)], d = q.dir + .45 + a() * 1.2, x0 = q.x + q.nx * d + (a() - .5) * .6, z0 = q.z + q.nz * d + (a() - .5) * .6; if (x0 > -81.5 && z0 > -14) continue; rasteira(empurra(x0), altura(x0, z0) - .06, z0, 1.7); if (m < 2 && n < 44) { const d2 = q.dir + 2.3 + a() * 4.2, x2 = q.x + q.nx * d2, z2 = q.z + q.nz * d2; if (ate(x2, z2)[0] > 9 && !PONTOS_A.some(o => Math.hypot(o.x - x2, o.z - z2) < o.dir + 1.5)) alta(empurra(x2), altura(x2, z2) - .1, z2, .9); } } // a descer a rampa, igual
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setIndex(ind); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat(0xffffff, { vertexColors: true, roughness: 1, side: THREE.DoubleSide })), q = new THREE.Group(); o.receiveShadow = true;
        q.add(repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true }), copaF), repetir(new THREE.SphereGeometry(.17, 6, 6).scale(1, 2.94, 1), mat(0xffffff, { flatShading: true }), folhaL), repetir(new THREE.CylinderGeometry(.06, .1, 1, 6), mat(0xffffff), troncosE), repetir(new THREE.ConeGeometry(.045, 1, 4), mat(0xffffff), hastes));
        q.add(o, repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true }), moitas), repetir(new THREE.ConeGeometry(.04, 1, 4), mat(0xffffff), ervas), repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff), flores)); cena.add(rigido(q));
    }
    const ambienteV = () => ambienteV.t ||= (() => { // o que se vê refletido na chapa e nos vidros: céu, linha da serra, o edifício e o alcatrão
        const t = pintar(512, 256, (c, a, b) => { const g = c.createLinearGradient(0, 0, 0, b); [[0, '#5b8fd0'], [.3, '#9cc0e6'], [.47, '#e6eef5'], [.5, '#8d9aa0'], [.52, '#4d5650'], [.6, '#3a3d40'], [1, '#1d1f22']].forEach(q => g.addColorStop(...q)); c.fillStyle = g; c.fillRect(0, 0, a, b);
            c.fillStyle = 'rgba(255,255,255,.75)'; [[.1, .22, .1], [.3, .3, .07], [.62, .18, .12], [.83, .28, .08]].forEach(([x, y, r]) => { c.save(); c.translate(x * a, y * b); c.scale(1, .22); c.beginPath(); c.arc(0, 0, r * a, 0, 7); c.filter = 'blur(6px)'; c.fill(); c.restore(); });
            c.fillStyle = '#5a6153'; c.beginPath(); c.moveTo(0, b * .52); for (let x = 0; x <= a; x += 8) c.lineTo(x, b * (.475 - .03 * Math.sin(x * .021) - .012 * Math.sin(x * .07))); c.lineTo(a, b * .52); c.fill(); c.fillStyle = '#b9c0c6'; c.fillRect(a * .42, b * .40, a * .17, b * .115); });
        t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const brilhoV = []; // materiais com reflexo: de noite refletem menos
    const refl = (cor, mais) => { const m = new THREE.MeshStandardMaterial({ color: cor, envMap: ambienteV(), ...mais }); m.userData.solto = true; m.userData.env = m.envMapIntensity; brilhoV.push(m); return m; };
    const CORES_CARRO = [0xf2f4f7, 0x2b3550, 0xb9c0cb, 0xc21d27, 0xe9ebef, 0x8fb4d6];
    /* carros com rodas, assentes no chão: a origem é o chão, a frente é +x */
    const vidroV9 = mat(0x1d2533, { roughness: .15, metalness: .3 }), pneuV9 = mat(0x15171b, { roughness: .9 }), jante9 = mat(0xc9ced4, { metalness: .6, roughness: .35 }), cromoV9 = mat(0xb4bac1, { metalness: .75, roughness: .22 }), plasticoV9 = mat(0x23262b, { roughness: .8 }), farolV9 = mat(0xc3cbd2, { roughness: .12, metalness: .35, emissive: 0xfff3cf, emissiveIntensity: 0 }), trasV9 = mat(0x7c1013, { roughness: .22, emissive: 0xd0201a, emissiveIntensity: 0 }), vidroCarro = mat(0x18202c, { roughness: .12, metalness: .35, side: THREE.DoubleSide });
    const perfilV9 = (pts, largo, m) => { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(...q))), { depth: largo, bevelEnabled: false }).translate(0, 0, -largo / 2), m); o.castShadow = o.receiveShadow = true; return o; };
    const pneuG = (() => { const cache = new Map(); return (r, l) => { const c = r + '_' + l; if (!cache.has(c)) { const q = l / 2, ri = r * .66; cache.set(c, new THREE.LatheGeometry([[ri, -q * .8], [r * .8, -q], [r * .93, -q * .97], [r * .985, -q * .8], [r, -q * .55], [r, q * .55], [r * .985, q * .8], [r * .93, q * .97], [r * .8, q], [ri, q * .8]].map(p => new THREE.Vector2(...p)), movel ? 18 : 30).rotateX(Math.PI / 2)); } return cache.get(c).clone(); }; })();
    const roda9 = (g, x, z, r = .31, l = .2) => { // pneu de ombros redondos, disco do travão, jante com cinco raios duplos, aro e o centro
        const k = Math.sign(z), por = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); g.add(o); return o; }, zf = z + k * (l / 2 - .012);
        por(pneuG(r, l), pneuV9, x, r, z); por(new THREE.CylinderGeometry(r * .67, r * .67, l * .5, 18).rotateX(Math.PI / 2), plasticoV9, x, r, z - k * l * .12); por(new THREE.CylinderGeometry(r * .46, r * .46, .02, 18).rotateX(Math.PI / 2), cromoV9, x, r, z + k * l * .16);
        por(new THREE.TorusGeometry(r * .655, r * .045, 6, movel ? 16 : 28), jante9, x, r, zf); por(new THREE.CylinderGeometry(r * .15, r * .17, .035, 12).rotateX(Math.PI / 2), jante9, x, r, zf);
        for (let n = 0; n < 5; n++) [-.13, .13].forEach(d => { const a = n * Math.PI * .4 + .3 + d, o = caixa(r * .56, r * .075, .024, jante9, x + Math.cos(a) * r * .38, r + Math.sin(a) * r * .38, zf); o.rotation.z = a - d * .55; g.add(o); }); };
    const vidroK = new THREE.MeshStandardMaterial({ color: 0x1b2632, roughness: .06, metalness: .35, transparent: true, opacity: .62, side: THREE.DoubleSide, depthWrite: false }), farolK = mat(0xc3cbd2, { roughness: .12, metalness: .35 }), trasK = mat(0x7c1013, { roughness: .22 }), piscaK = mat(0xc8741c, { roughness: .28 }), /* parados: tudo apagado */ farolN = mat(0xc3cbd2, { roughness: .12, metalness: .35, emissive: 0xfff3d2, emissiveIntensity: 0 }), trasN = mat(0x7c1013, { roughness: .22, emissive: 0xd01a10, emissiveIntensity: 0 }), /* na estrada: acendem só de noite */ estofoK = mat(0x3a3f47, { roughness: .95 }), peleK = mat(0xc99a78);
    const MATR = ['GR 19 CC', 'CN 38 GR', 'CC 26 CN', 'GC 38 MA', 'MA 19 CN', 'CR 63 GR', 'NC 24 CC'].map(t => () => { const m = new THREE.MeshStandardMaterial({ roughness: .5, map: pintar(256, 56, (c, a, b) => { c.fillStyle = '#f6f7f8'; c.fillRect(0, 0, a, b); c.fillStyle = '#1c49a8'; c.fillRect(0, 0, 26, b); c.fillStyle = '#fff'; c.font = 'bold 17px Arial'; c.textAlign = 'center'; c.fillText('P', 13, b - 10); c.fillStyle = '#14161a'; c.font = 'bold 42px Arial'; c.textBaseline = 'middle'; c.fillText(t, a / 2 + 12, b / 2 + 3, a - 44); c.strokeStyle = '#14161a'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, a - 3, b - 3); }) }); return m; }), MATRm = []; let nCarro = 0;
    const fazCarro = (cor, tipo = 0, gente = false) => { // tipo 0: cinco portas curto; 1: com mala; 2: mais alto. Carroçaria arredondada nas pontas, vidros com o interior à vista, faróis, grelha, espelhos e jantes
        const farolC = gente ? farolN : farolK, trasC = gente ? trasN : trasK, fora9 = new THREE.Group(), g = new THREE.Group(), rodas = new THREE.Group(), n9 = nCarro++, S = tipo === 2, chapa = mat(cor, { roughness: .3, metalness: .25 }), junta = mat(0x11141a, { roughness: .9 }), NZ = movel ? 4 : 8;
        const L = [4.08, 4.5, 4.3][tipo], W = S ? 1.82 : 1.77, h = L / 2, RR = S ? .345 : .315, RF = h - .84, RT = -h + (tipo === 1 ? .95 : .78), R9 = RR + .055, YB = S ? .3 : .22, YC = S ? 1.02 : .9, YT = S ? 1.62 : 1.43, sobe = S ? .1 : 0; // RF e RT: eixos das rodas; YB: fundo; YC: linha de cintura; YT: tejadilho
        const m9 = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; }, cx = (a, b, c, m, x, y, z, nz = 1) => m9(new THREE.BoxGeometry(a, b, c, 1, 1, nz), m, x, y, z);
        const f = new THREE.Shape(); f.moveTo(-h + .05, YB + .08); f.lineTo(-h, .46 + sobe); f.lineTo(-h + .015, .72 + sobe); f.quadraticCurveTo(-h + .03, YC - .03, -h + .14, YC); f.lineTo(h - 1.18, YC + .02); f.quadraticCurveTo(h - .55, YC, h - .2, .74 + sobe); f.quadraticCurveTo(h - .02, .67 + sobe, h, .52 + sobe); f.lineTo(h - .02, YB + .07); f.lineTo(h - .1, YB); f.lineTo(RF + R9, YB); f.absarc(RF, RR, R9, -.2, Math.PI + .2, false); f.lineTo(RT + R9, YB); f.absarc(RT, RR, R9, -.2, Math.PI + .2, false); f.lineTo(-h + .12, YB); f.closePath(); // a carroçaria de lado, com as cavas das rodas abertas
        m9(new THREE.ExtrudeGeometry(f, { depth: W - .14, steps: NZ, bevelEnabled: true, bevelThickness: .07, bevelSize: .05, bevelOffset: -.05, bevelSegments: movel ? 2 : 4, curveSegments: movel ? 6 : 12 }).translate(0, 0, -(W - .14) / 2), chapa).receiveShadow = true;
        const A = h - (S ? 1.08 : 1.12), AT = h - (S ? 1.72 : 1.88), D = [-h + .13, -h + .74, -h + .12][tipo], DT = [-h + .46, -h + 1.24, -h + .4][tipo], w1 = W / 2 - .07, w2 = W / 2 - (S ? .2 : .235), B = tipo === 1 ? -.1 : -.14, YV = YC - .01; // o habitáculo afunila para cima: A e D em baixo, AT e DT no tejadilho
        // vidros: o da frente e o de trás abaulados, e os dos lados
        const v = [], quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d), pano = (x0, x1, s) => { for (let n = 0; n < NZ; n++) for (let m = 0; m < 3; m++) { const P = (i, j) => { const u = i / NZ * 2 - 1, t = j / 3; return [mistura(x0, x1, t) + s * ((1 - u * u) * .1 + Math.sin(t * Math.PI) * .025), mistura(YV, YT, t), u * mistura(w1, w2, t)]; }; quad(P(n, m), P(n + 1, m), P(n + 1, m + 1), P(n, m + 1)); } };
        pano(A, AT, 1); pano(D, DT, -1); [1, -1].forEach(k => { const Z = t => k * (mistura(w1, w2, t) + .004); quad([A - .03, YV, Z(0)], [AT - .02, YT, Z(1)], [DT + .02, YT, Z(1)], [D + .03, YV, Z(0)]); }); const gv = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); gv.computeVertexNormals(); const vidros = m9(gv, vidroK); vidros.castShadow = false;
        const barraC = (a, b, l, m = chapa, fundo = .045) => { const o = caixa(1, l, fundo, m), d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), c = d.length(), eixo = d.normalize(), z = new THREE.Vector3(0, 0, 1), y = z.clone().cross(eixo).normalize(); o.scale.x = c; o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(eixo, y, eixo.clone().cross(y))); o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); g.add(o); };
        m9(new THREE.ExtrudeGeometry(new THREE.Shape([[DT - .06, YT - .035], [DT + .02, YT + .015], [DT + .3, YT + .04], [(DT + AT) / 2, YT + .055], [AT - .28, YT + .035], [AT, YT], [AT + .06, YT - .035]].map(q => new THREE.Vector2(...q))), { depth: w2 * 2 - .06, steps: NZ, bevelEnabled: true, bevelThickness: .06, bevelSize: .02, bevelSegments: movel ? 2 : 4 }).translate(0, 0, -w2 + .03), chapa);
        if (tipo !== 1) cx(.2, .035, w2 * 2 - .1, chapa, DT - .06, YT + .012, 0, NZ); // defletor
        m9(new THREE.ConeGeometry(.035, .11, 8).scale(1.7, 1, .5), junta, DT + .34, YT + .1, 0); if (S) [1, -1].forEach(k => cx(1.5, .03, .035, cromoV9, (AT + DT) / 2, YT + .085, k * (w2 - .1))); // antena e barras do tejadilho
        cx(RF - RT - R9 * 2, .1, W - .3, plasticoV9, (RF + RT) / 2, YB + .02, 0); [RF, RT].forEach(x => cx(R9 * 2 - .02, .42, W - .52, plasticoV9, x, RR + .16, 0)); // fundo e interior das cavas
        [1, -1].forEach(k => { const lado = k * (W / 2 + .002), risco = (x1, y1, x2, y2) => cx(Math.max(.012, Math.abs(x2 - x1)), Math.max(.012, Math.abs(y2 - y1)), .008, junta, (x1 + x2) / 2, (y1 + y2) / 2, lado), PF = RF - R9 - .1, PT9 = RT + R9 + .05;
            barraC([A, YV, w1 * k], [AT, YT, w2 * k], .07); barraC([D, YV, w1 * k], [DT, YT, w2 * k], tipo === 1 ? .1 : .19); barraC([B, YV, w1 * k], [B - .02, YT, w2 * k], .085, junta); barraC([PT9 + .1, YV, w1 * k], [PT9 + .16, YT, w2 * k], .06, junta); barraC([AT, YT, w2 * k], [DT, YT, w2 * k], .05); // pilares
            cx(A - D - .22, .02, .016, cromoV9, (A + D) / 2, YC + .01, k * (w1 + .012)); // friso junto aos vidros
            risco(PF, YB + .1, PF, YC - .02); risco(B, YB + .1, B, YC - .02); risco(PT9, RR + .3, PT9, YC - .02); risco(PT9, YB + .1, PF, YB + .1); // as duas portas
            cx(PF - PT9 - .06, .055, .022, plasticoV9, (PF + PT9) / 2, YB + .27, lado); cx(RF - RT - R9 * 2, .085, .03, plasticoV9, (RF + RT) / 2, YB + .025, k * (W / 2 - .015)); // friso das portas e embaladeira
            [B + .13, PT9 + .13].forEach(x => { m9(new THREE.SphereGeometry(.05, 8, 6).scale(1.7, .5, .12), junta, x, YC - .13, lado); m9(new THREE.CapsuleGeometry(.014, .14, 3, 8).rotateZ(Math.PI / 2), n9 % 2 ? cromoV9 : chapa, x, YC - .125, k * (W / 2 + .018)); }); // puxadores
            cx(.05, .025, .16, junta, A - .17, YC + .045, k * (W / 2 - .01)); m9(new THREE.SphereGeometry(.1, 14, 10).scale(.75, .72, 1.05), chapa, A - .18, YC + .1, k * (W / 2 + .1)); m9(new THREE.CylinderGeometry(.065, .065, .012, 14).rotateZ(Math.PI / 2).scale(1, .85, 1.15), cromoV9, A - .252, YC + .1, k * (W / 2 + .1)); cx(.03, .014, .07, piscaK, A - .11, YC + .1, k * (W / 2 + .15)); // espelhos, com pisca
            [RF, RT].forEach(x => { m9(new THREE.TorusGeometry(R9 + .012, .02, 6, movel ? 12 : 22, Math.PI * .98), S ? plasticoV9 : chapa, x, RR + .005, k * (W / 2 - .012)); roda9(rodas, x, k * (W / 2 - .115), RR, .21); }); // cavas e rodas
            // frente: ótica escura com dois faróis redondos e a luz de dia em tira; farol de nevoeiro em baixo
            const zF = k * (W / 2 - .3), yF = .655 + sobe; cx(.13, .125, .42, junta, h - .062, yF - .012, zF, 4); [-.09, .08].forEach((d, i) => m9(new THREE.CylinderGeometry(i ? .055 : .048, .05, .03, 16).rotateZ(Math.PI / 2), farolC, h + .006 - .012 * i, yF + .012, zF + k * d)); cx(.02, .018, .38, farolC, h + .004, yF - .062, zF, 4); cx(.07, .04, .02, piscaK, h - .24, yF - .02, k * (W / 2 - .004)); m9(new THREE.CylinderGeometry(.045, .045, .03, 14).rotateZ(Math.PI / 2), farolC, h + .012, YB + .17, k * (W / 2 - .28));
            // trás: farolins que dão a volta à esquina, com marcha-atrás e pisca
            const yT = .74 + sobe; cx(.16, .24, .3, trasC, -h + .06, yT, k * (W / 2 - .17), 4); cx(.03, .05, .22, piscaK, -h - .012, yT - .03, k * (W / 2 - .2), 3); cx(.032, .035, .12, farolC, -h - .013, yT - .085, k * (W / 2 - .2)); cx(.02, .035, .14, trasC, -h - .035, YB + .2, k * (W / 2 - .3)); }); // e refletor
        // grelha com barras, emblema, entrada de ar e para-choques
        cx(.05, .12, W - 1.02, plasticoV9, h, .635 + sobe, 0, NZ); [-.035, 0, .035].forEach(d => cx(.02, .01, W - 1.06, cromoV9, h + .026, .635 + sobe + d, 0, NZ)); m9(new THREE.CylinderGeometry(.055, .055, .02, 18).rotateZ(Math.PI / 2), cromoV9, h + .04, .64 + sobe, 0);
        cx(.06, .13, W - .72, plasticoV9, h + .008, YB + .17, 0, NZ); cx(.1, .035, W - .16, plasticoV9, h - .03, YB + .045, 0, NZ); [-.03, .03].forEach(d => cx(.02, .008, W - .76, junta, h + .042, YB + .17 + d, 0, NZ)); cx(.09, .14, W - .1, plasticoV9, -h + .03, YB + .13, 0, NZ); [-.45, .45].forEach(z => tipo && m9(new THREE.CylinderGeometry(.035, .035, .16, 12).rotateZ(Math.PI / 2), cromoV9, -h - .03, YB + .05, z)); if (!tipo) m9(new THREE.CylinderGeometry(.035, .035, .16, 12).rotateZ(Math.PI / 2), cromoV9, -h - .03, YB + .05, .45);
        // capot com dois vincos, juntas, escovas, mala, óculo de trás com escova e terceiro stop
        cx(.012, .008, W - .3, junta, h - .98 + .84 * .06, YC + .018, 0, NZ); [1, -1].forEach(k => { barraC([A + .06, YC + .02, k * .5], [h - .36, .83 + sobe, k * .42], .016, chapa, .03); barraC([A + .1, YC + .05, k > 0 ? .55 : -.12], [A - .1, YC + .16, k > 0 ? .02 : -.62], .014, junta, .014); });
        if (tipo === 1) { cx(.012, .008, W - .34, junta, D - .1, YC + .008, 0, NZ); cx(.05, .02, W - .5, chapa, -h + .13, YC + .012, 0, NZ); } else barraC([D - .04, YC + .06, 0], [D + .1, YC + .16, .36], .014, junta, .014); cx(.02, .016, .3, trasC, DT - .1, YT - (tipo === 1 ? .04 : .005), 0); cx(.012, .3, .008, junta, -h - .012, .68 + sobe, W / 2 - .36); cx(.012, .3, .008, junta, -h - .012, .68 + sobe, -W / 2 + .36); m9(new THREE.CylinderGeometry(.05, .05, .02, 16).rotateZ(Math.PI / 2), cromoV9, -h - .008, .86 + sobe, 0);
        // por dentro: bancos, encostos, tablier e volante; nos que andam na estrada, o condutor
        const FC = YC - .34; [[.12, .38], [.12, -.38], [-.78, .38], [-.78, -.38]].forEach(([x, z]) => { cx(.46, .14, .46, estofoK, x, FC, z); const o = cx(.13, .56, .44, estofoK, x - .26, FC + .32, z); o.rotation.z = .16; cx(.09, .15, .24, estofoK, x - .33, FC + .66, z); }); cx(.34, .2, W - .3, junta, A - .16, YC - .06, 0); { const o = m9(new THREE.TorusGeometry(.16, .017, 6, 18).rotateY(Math.PI / 2), junta, A - .42, YC + .02, -.38); o.rotation.z = -.35; }
        if (gente) { const roupa = mat([0x3b5f8a, 0x7a3b3b, 0x4a4a52, 0x3f6b4c, 0xd9d4c6][n9 % 5]); m9(new THREE.CapsuleGeometry(.16, .28, 4, 10), roupa, .03, FC + .36, -.38); m9(new THREE.SphereGeometry(.105, 12, 10), peleK, .05, FC + .72, -.38); m9(new THREE.SphereGeometry(.113, 12, 8, 0, 6.3, 0, 1.6), mat([0x2a1c14, 0x5a4632, 0x1b1917, 0x8d8a84][n9 % 4]), .035, FC + .735, -.38); [-.1, .1].forEach(d => barraC([.06, FC + .5, -.38 + d * 1.6], [A - .44, YC + .04, -.38 + d], .06, roupa, .06)); }
        // arredonda as pontas: a frente e a traseira fecham para os lados e recuam nas esquinas, e o fundo recolhe um pouco
        const q = new THREE.Vector3(); g.updateMatrixWorld(true); g.children.forEach(o => { const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i).applyMatrix4(o.matrix); const ax = Math.abs(q.x), t = limita((ax - h + .95) / .95), u = q.z / (W / 2), b = limita((.5 - q.y) / .35); if (q.y < YC + .06) q.z *= 1 - .1 * t * t - .035 * b; q.x -= Math.sign(q.x) * (.2 * t * t * u * u + (q.y < .5 ? .02 * b * t : 0)); P.setXYZ(i, q.x, q.y, q.z); } o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); o.geometry.computeVertexNormals(); });
        { const mt = MATRm[n9 % MATR.length] ||= MATR[n9 % MATR.length](), a = new THREE.PlaneGeometry(.5, .11).rotateY(Math.PI / 2).translate(h + .052, YB + .235, 0), b = new THREE.PlaneGeometry(.5, .11).rotateY(-Math.PI / 2).translate(-h - .03, .6 + sobe, 0); [a, b].forEach(geo => fora9.add(new THREE.Mesh(geo, mt))); fora9.add(caixa(.014, .13, .52, plasticoV9, h + .043, YB + .235, 0), caixa(.014, .13, .52, plasticoV9, -h - .021, .6 + sobe, 0)); } // matrículas
        [...g.children, ...rodas.children].forEach(o => fora9.add(o)); fora9.scale.setScalar(1.1); const carro = new THREE.Group(); carro.add(fora9, sombraCarro(L * 1.1, W * 1.1)); return carro; };
    /* autocarro de carreira: branco, com faixas azuis e amarelas atrás (sem marcas), como os da região */
    const fazAutocarro = destino => { // a frente é +x e a direita, onde ficam as portas, é +z
        const g = new THREE.Group(), L = 11.8, W = 2.5, h = L / 2, RF = h - 2.65, RT = -h + 3.05, R9 = .6, CH = .92, CI = 1.32, JT = 2.5, AL = 2.98, branco = mat(0xf4f5f7, { roughness: .32, metalness: .12 }), azulB = mat(0x2f8fd8, { roughness: .4 }), azulE = mat(0x15418f, { roughness: .4 }), amareloB = mat(0xf3c623, { roughness: .4 }), preto = mat(0x14171c, { roughness: .45 }), junta = mat(0x9aa0a8, { roughness: .8 }), banco = mat(0x2459a8, { roughness: .9 }), chaoA = mat(0x565b62, { roughness: 1 }), teto = mat(0xe4e6e8, { roughness: .8, side: THREE.DoubleSide }), pega = mat(0xf0bd1e, { roughness: .4 }), pele = mat(0xc99a78, { roughness: .8 }), cromo = mat(0xb9bfc6, { metalness: .5, roughness: .35 }), pisca = new THREE.MeshBasicMaterial({ color: 0xf08a1c }), luzA = new THREE.MeshBasicMaterial({ color: 0xfff4d6 });
        const vidro = new THREE.MeshStandardMaterial({ color: 0x33414e, roughness: .08, metalness: .3, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false }), b = (x1, x2, y1, y2, z1, z2, m) => { const o = caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); g.add(o); return o; }, dos2 = f => [-1, 1].forEach(f), fora = (x1, x2, y1, y2, k, m, e = .012) => b(x1, x2, y1, y2, k > 0 ? W / 2 - .01 : -W / 2 - e, k > 0 ? W / 2 + e : -W / 2 + .01, m);
        const f = new THREE.Shape(); f.moveTo(-h + .04, .36); f.lineTo(-h, .55); f.lineTo(-h, CH); f.lineTo(h, CH); f.lineTo(h + .03, .62); f.lineTo(h - .03, .3); f.lineTo(RF + R9, .3); f.absarc(RF, .48, R9, -.3, Math.PI + .3, false); f.lineTo(RT + R9, .3); f.absarc(RT, .48, R9, -.3, Math.PI + .3, false); f.closePath(); // de lado, com as cavas das rodas abertas
        g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: W, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -W / 2), branco)); [RF, RT].forEach(x => b(x - R9, x + R9, .3, CH + .2, -W / 2 + .36, W / 2 - .36, plasticoV9));
        b(-h + .1, h - .1, CH, CH + .02, -W / 2 + .05, W / 2 - .05, chaoA); dos2(k => b(-h, h, CH, CI, k > 0 ? W / 2 - .06 : -W / 2, k > 0 ? W / 2 : -W / 2 + .06, branco)); b(-h, -h + .07, CH, CI + .2, -W / 2, W / 2, branco); b(h - .08, h, CH, 1.16, -W / 2, W / 2, branco);
        const cx = new THREE.Shape(); cx.moveTo(-W / 2, JT); cx.lineTo(-W / 2, AL - .22); cx.quadraticCurveTo(-W / 2, AL, -W / 2 + .3, AL); cx.lineTo(W / 2 - .3, AL); cx.quadraticCurveTo(W / 2, AL, W / 2, AL - .22); cx.lineTo(W / 2, JT); cx.closePath(); const tejadilho = new THREE.Mesh(new THREE.ExtrudeGeometry(cx, { depth: L - .2, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-h, 0, 0), branco); g.add(tejadilho); b(-h + .1, h - .3, JT - .012, JT - .002, -W / 2 + .06, W / 2 - .06, teto);
        b(-h + .7, h - .8, JT - .035, JT - .012, -.55, -.47, luzA); b(-h + .7, h - .8, JT - .035, JT - .012, .47, .55, luzA);
        b(-h + 1.2, -h + 3.6, AL, AL + .2, -.85, .85, branco); b(-h + 1.4, -h + 3.4, AL + .2, AL + .215, -.6, .6, plasticoV9); // ar condicionado
        // janelas: vidro corrido fumado, com pilares pretos e a parte de abrir em cima
        const J0 = -h + 1.15, JF = h - .22; dos2(k => { b(J0, JF, CI, JT, k > 0 ? W / 2 - .035 : -W / 2 + .015, k > 0 ? W / 2 - .015 : -W / 2 + .035, vidro); fora(-h, J0, CI - .01, JT + .01, k, azulB, .004); fora(J0, JF, JT - .07, JT + .02, k, preto, .003); fora(J0, JF, CI - .02, CI + .05, k, preto, .003); [0, 1, 2, 3, 4, 5, 6].forEach(n => { const x = mistura(J0, h - 1.55, n / 6); fora(x - .04, x + .04, CI, JT, k, preto, .003); if (n < 6) { const x2 = mistura(J0, h - 1.55, (n + 1) / 6); if (k < 0 || (n !== 3)) fora(x + .04, x2 - .04, 2.13, 2.16, k, preto, .002); } }); });
        // frente: para-brisas grande, inclinado, com o destino por cima
        const pb = perfilV9([[h - .02, 1.16], [h - .2, JT + .02], [h - .23, JT + .02], [h - .05, 1.16]], W - .16, vidro); pb.castShadow = false; g.add(pb); dos2(k => { const o = perfilV9([[h, 1.14], [h - .18, JT + .04], [h - .34, JT + .04], [h - .16, 1.14]], .09, preto); o.position.z = k * (W / 2 - .045); g.add(o); });
        g.add(perfilV9([[h - .22, JT], [h - .16, JT], [h - .2, AL - .1], [h - .32, AL]], W - .1, preto)); { const m = new THREE.MeshBasicMaterial({ map: pintar(512, 96, (c, a, d) => { c.fillStyle = '#0b0c0e'; c.fillRect(0, 0, a, d); c.fillStyle = '#ffab2e'; c.font = 'bold 66px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(destino, a / 2, d / 2 + 4, a * .92); }) }), o = new THREE.Mesh(new THREE.PlaneGeometry(1.75, .32), m); o.rotation.set(0, Math.PI / 2, 0); o.position.set(h - .145, JT + .2, 0); g.add(o); }
        b(h - .01, h + .012, 1.13, 1.18, -W / 2 + .06, W / 2 - .06, preto); [-.62, .5].forEach(z => { const o = b(h - .03, h - .012, 1.2, 1.24, z - .5, z + .5, plasticoV9); o.position.x = h - .012; }); // escovas
        dos2(k => { b(h - .02, h + .035, .6, .84, k * .87 - .3, k * .87 + .3, preto); [-.13, .1].forEach(d => { const o = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .05, 18).rotateZ(Math.PI / 2), farolV9); o.position.set(h + .025, .72, k * .87 + d * k); g.add(o); }); b(h, h + .045, .64, .8, k * 1.145 - .025, k * 1.145 + .025, pisca); }); // faróis e piscas
        b(h + .005, h + .05, .3, .5, -W / 2 + .03, W / 2 - .03, plasticoV9); b(h + .04, h + .06, .36, .47, -.26, .26, branco); b(h, h + .03, .9, 1.02, -.5, .5, azulE);
        dos2(k => { const o = b(h - .02, h + .3, 2.36, 2.41, k * (W / 2 + .02) - .025, k * (W / 2 + .02) + .025, plasticoV9); b(h + .22, h + .31, 1.9, 2.38, k * (W / 2 + .06) - .12, k * (W / 2 + .06) + .12, plasticoV9); b(h + .205, h + .222, 1.95, 2.33, k * (W / 2 + .06) - .095, k * (W / 2 + .06) + .095, jante9); }); // espelhos
        // portas: à frente e a meio, de duas folhas com vidro até abaixo
        [[h - 1.5, h - .3], [-.72, .62]].forEach(([a, c]) => { fora(a, c, .36, JT - .04, 1, preto, .014); const m = (a + c) / 2; [[a + .05, m - .025], [m + .025, c - .05]].forEach(([p, q], n) => { fora(p, q, .4, JT - .08, 1, cromo, .02); fora(p + .05, q - .05, .5, JT - .16, 1, vidroV9, .024); const o = tubo(.014, .9, pega, n ? p + .11 : q - .11, 1.35, W / 2 + .045); g.add(o); }); });
        // pintura: azul e amarelo atrás, risca azul em baixo
        const faixa = (pts, m, e) => g.add(perfilV9(pts, W + e, m)); faixa([[-h + .003, .42], [-h + .003, CI], [RT - .72, CI], [RT - R9 - .1, CH - .1], [RT - R9 - .04, .42]], azulB, .012); faixa([[RT + R9 + .05, .32], [RT + R9 + .05, .8], [RT + .25, CI - .02], [RT + .75, CI - .02], [RT + R9 + .5, .8], [RT + R9 + .5, .32]], amareloB, .01); faixa([[RT + R9 + .56, .32], [RT + R9 + .56, .8], [RT + .82, CI - .02], [RT + 1.05, CI - .02], [RT + R9 + .8, .8], [RT + R9 + .8, .32]], azulE, .01);
        dos2(k => { fora(RT + R9 + .95, k > 0 ? -.8 : RF - R9 - .1, .3, .42, k, azulE, .008); fora(k > 0 ? .7 : RF - R9 - .1, RF - R9 - .1 + .001, .3, .42, k, azulE, .008); [RT + 1.9, .9, 1.9].forEach(x => fora(x - .005, x + .005, .44, CI - .1, k, junta, .004)); });
        // traseira: óculo, motor, farolins e matrícula
        b(-h - .012, -h + .06, 1.6, 2.42, -W / 2 + .2, W / 2 - .2, vidroV9); b(-h, -h + .06, CI, JT + .1, -W / 2, -W / 2 + .2, azulB); b(-h, -h + .06, CI, JT + .1, W / 2 - .2, W / 2, azulB); b(-h - .01, -h + .05, 1.5, 1.62, -W / 2, W / 2, azulB); b(-h - .01, -h + .05, 2.4, 2.56, -W / 2, W / 2, azulB); b(-h - .012, -h + .02, .75, 1.44, -.8, .8, azulE); for (let n = 0; n < 6; n++) b(-h - .022, -h, .82 + n * .095, .86 + n * .095, -.7, .7, plasticoV9);
        dos2(k => { b(-h - .03, -h, .8, 1.42, k * 1.05 - .11, k * 1.05 + .11, preto); [[1.3, trasV9], [1.11, pisca], [.92, trasV9]].forEach(([y, m]) => b(-h - .04, -h, y - .075, y + .075, k * 1.05 - .08, k * 1.05 + .08, m)); }); b(-h - .05, -h + .02, .36, .56, -W / 2 + .03, W / 2 - .03, plasticoV9); b(-h - .058, -h, .6, .71, -.26, .26, branco);
        // por dentro: bancos de dois em dois, varões, motorista e alguns passageiros
        const lugar = (x, z, m = banco) => { b(x - .2, x + .22, CH + .36, CH + .46, z - .2, z + .2, m); const o = b(x - .26, x - .18, CH + .42, CH + 1.08, z - .2, z + .2, m); o.rotation.z = .1; b(x - .3, x - .23, CH + .98, CH + 1.12, z - .13, z + .13, amareloB); b(x - .06, x + .06, CH, CH + .37, z - .05, z + .05, plasticoV9); }, gente = (x, z, cor8, cab) => { const c = new THREE.Mesh(new THREE.CapsuleGeometry(.17, .3, 4, 10), mat(cor8)), t = new THREE.Mesh(new THREE.SphereGeometry(.115, 14, 10), pele), p = new THREE.Mesh(new THREE.SphereGeometry(.125, 14, 8, 0, 6.3, 0, 1.5), mat(cab)); c.position.set(x, CH + .74, z); t.position.set(x + .02, CH + 1.17, z); p.position.set(x, CH + 1.195, z); g.add(c, t, p); };
        for (let n = 0; n < 9; n++) { const x = -h + 1 + n * .86; [-1, -.55, .55, 1].forEach(z => { if (z > 0 && x > -1.25 && x < 1.1) return; lugar(x, z); }); } [[-h + 1.86, -1, 0xb23a3a, 0x2a1c14], [-h + 3.58, 1, 0xe3dcc8, 0x6b6b6b], [-h + 5.3, -.55, 0x3f7a55, 0x1d1714], [-h + 7.02, -1, 0x5a4a8a, 0x4a2f1c]].forEach(q => gente(...q));
        lugar(h - 1.2, -.72, plasticoV9); gente(h - 1.16, -.72, 0x24406e, 0x2a1c14); { const v = new THREE.Mesh(new THREE.TorusGeometry(.23, .02, 8, 24), plasticoV9); v.position.set(h - .72, CH + .72, -.72); v.rotation.set(0, Math.PI / 2, 0); v.rotateX(-.9); g.add(v); } b(h - .5, h - .1, CH, CH + .5, -W / 2 + .08, W / 2 - .9, plasticoV9); b(h - 1.6, h - 1.56, CH, CH + 1.3, -W / 2 + .08, -.35, plasticoV9);
        [-2.6, -.9, .8, 2.5].forEach(x => dos2(k => g.add(tubo(.016, JT - CH, pega, x, (JT + CH) / 2, k * .34)))); dos2(k => b(-h + 1, h - 1.8, JT - .17, JT - .145, k * .34 - .012, k * .34 + .012, pega));
        dos2(k => [RF, RT].forEach(x => roda9(g, x, k * (W / 2 - .19), .48, .3)));
        return g; };
    const carrosP = new THREE.Group(); cena.add(carrosP);
    const LUGARES = [-1.075, 3.825, 6.275, 8.725, 11.175]; // direitos, cada um ao meio do seu lugar marcado; junto às portas não fica nenhum
    // o trânsito é ao acaso: em cada sentido saem carros com intervalos diferentes, com o modelo e a cor sorteados de cada vez; de longe a longe passa um autocarro, e nunca há dois na estrada ao mesmo tempo
    const CARROS = Array.from({ length: movel ? 11 : 14 }, (_, i, bus = i < 2) => {
        const g = new THREE.Group(); g.visible = false; cena.add(g);
        return { g, bus, s: bus ? (i ? -1 : 1) : 0, t0: null }; // s: sentido (1 a descer, -1 a subir); o do autocarro é fixo, por causa do destino
    }), TINTAS = [0xf2f4f7, 0xf2f4f7, 0xb9c0cb, 0x8d949e, 0x2b3038, 0x16181c, 0x2b3550, 0xc21d27, 0x8a1f2a, 0x8fb4d6, 0x2f62a8, 0x2f6b4f, 0xd8c9a8, 0xe0772b, 0xf0c22e], VOLTA9 = 87000, FILA = [1, -1].map(s => ({ s, prox: null, cor: null })), sorteia = L => L[Math.floor(Math.random() * L.length)], TRANSITO = { bus: -1e9, ultimo: 0 };
    const pinta9 = (o, L) => { const c = sorteia((o.cores || TINTAS).filter(q => !TRANSITO.cores?.includes(q))) ?? sorteia(o.cores || TINTAS); TRANSITO.cores = [c, ...(TRANSITO.cores || [])].slice(0, 5); o.cor = c; o.tinta?.forEach(m => m.color.setHex(c)); };
    const sai9 = (L, t) => { // sai o próximo deste sentido
        L.prox = t + 26000 + Math.random() * 42000; /* pouco trânsito: um carro de vez em quando em cada sentido */ const livre = CARROS.filter(o => o.t0 === null || (o.u ?? (t - o.t0) / VOLTA9) >= 1), nos = CARROS.filter(o => o.bus && !livre.includes(o)), b = CARROS.find(o => o.bus && o.s === L.s);
        if (!nos.length && t - TRANSITO.bus > VOLTA9 * 1.4 && TRANSITO.ultimo !== L.s && Math.random() < .35) { b.t0 = t; b.u = null; b.para = Math.random() < .55 ? 1 : 0; TRANSITO.bus = t; TRANSITO.ultimo = L.s; L.prox += 5000; return; }
        const c = sorteia(livre.filter(o => !o.bus).map(o => [o, o.saiu ??= -Math.random()]).sort((a, b) => a[1] - b[1]).slice(0, 5).map(q => q[0])); if (!c) return; c.saiu = t; /* há um carro de cada modelo e sai sempre um dos que não passam há mais tempo */ c.t0 = t; c.u = null; c.s = L.s; pinta9(c, L); };

    const copas = [], troncos = [], pinheiros = [];
    const QUANTAS = movel ? 900 : 1700;
    for (let i = 0; i < QUANTAS; i++) {
        // mata fechada a nascente e a norte, como na fotografia; poucas árvores na terra vermelha
        const perto = i < QUANTAS * .62, x = perto ? -70 + acaso() * 190 : -260 + acaso() * 520, z = perto ? -56 + acaso() * 150 : -200 + acaso() * 400;
        if (x > PLANO.x1 - 3 && x < PLANO.x2 + 5 && z > PLANO.z1 - 1 && z < PLANO.z2 + 9) continue;
        if (x > 50 && x < 70 && z < 46) continue; // barreira de rocha
        if (x > -43 && x < 54 && z < -44 && !ate(x, z)[2]) continue; // atrás da bancada só há ervas e arbustos baixos
        const [d, , poente] = ate(x, z);
        if (d < 7 || (poente && acaso() < .93) || (x > 54 && z > 36 && z < 70 && Math.abs(z - 50 - (x - 70) * -.5) < 5)) continue;
        const y = altura(x, z);
        if (y < -38) continue;
        const s = 1.5 + acaso() * 2.4, tom = [0x35552c, 0x41642f, 0x2c4a2b, 0x55713a][i % 4];
        if (i % 7) copas.push([x, y + s * .7, z, [s * 1.2, s, s * 1.2], tom, acaso() * 6]);
        else { pinheiros.push([x, y + s * 2.3, z, [s * .8, s * 1.7, s * .8], 0x2f4e30, acaso() * 6]); troncos.push([x, y + s * .5, z, [1, s * 1.2, 1]]); }
    }
    // hera no talude nascente, canas a sul e arbustos em cima da rocha
    for (let i = 0; i < (movel ? 260 : 520); i++) { const x = 3 + acaso() * 50.6, s = .8 + acaso() * 1.1, z8 = acaso(), z = CANTO_S[1] + mistura(.15 + z8 * 1.5, .6 + s * 1.35 + z8 * 7.5, 1 - degrau(4, 13, x)); const zB = x > 12.5 && x < 25.5 ? Math.max(z, 37.5 + s * .9) : Math.max(z, 37 + s * .6); /* nunca por cima do banco dos suplentes nem do muro */ const falha = Math.sin(x * .83 + 1.1) + Math.sin(x * .37 + 4.2) + Math.sin(x * 1.9) * .45, s9 = .62 + .75 * Math.abs(Math.sin(i * 7.31)); if (x > 8 && falha < -1.05 + z8 * .3) { acaso(); continue; } // uma ou outra falha, para não parecer uma sebe
        copas.push([x, altura(x, zB) + .05, zB, [s * mistura(1.3, .85 * s9, degrau(4, 13, x)), s * mistura(.7, .6 * s9, degrau(4, 13, x)), s * mistura(1, .5, degrau(4, 13, x))], [0x2f4d24, 0x3b5c2b, 0x46682f][i % 3], acaso() * 6]); }
    { // por trás do banco do Canicense, até ao poste da direita, a parede fica quase toda tapada
        let q4 = 911; const a4 = () => (q4 = (q4 * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < (movel ? 120 : 220); i++) { const x = 2.6 + a4() * 21.4, noBanco = x > 13 && x < 23, s = .5 + a4() * a4() * 1.4, k = degrau(3, 12, x), y0 = noBanco ? 2.75 + s * .75 + a4() * 3 : 1.35 + a4() * 4.7, n = mistura(.5 + a4() * 5.8, limita((y0 - .9) / 5 * 1.17, .06, 1.9), k), z = CANTO_S[1] + n; // junto ao banco começam só acima do telhado dele
            copas.push([x, k > .6 ? Math.min(y0, altura(x, z) + .15) : altura(x, z) + .1, z, [s * (.8 + a4() * .45), s * (.6 + a4() * .25), s * mistura(.85, .5, k)], [0x2f4d24, 0x3b5c2b, 0x46682f, 0x55783a][Math.floor(a4() * 4)], a4() * .8 - .4]); }
    }
    for (let i = 0; i < (movel ? 130 : 240); i++) { const x = -50 + acaso() * 53, q = .4 + acaso() * .7, z = 37.5 + q * 1.5 + acaso() * 8; copas.push([x, altura(x, z) + .1, z, [q * 1.5, q * .7, q], [0x8a7a55, 0x75693f, 0x5f6b3a, 0x93815f][i % 4], acaso() * 6]); } // mato seco
    const ervas = [];
    for (let i = 0; i < (movel ? 1500 : 3200); i++) { // ervas rasteiras na encosta por trás da bancada
        const x = -95 + acaso() * 190, z = -54.5 - Math.pow(acaso(), 1.6) * 85, [d, , p5] = ate(x, z);
        if (d < (p5 ? 7.6 : 5)) continue;
        const q = .35 + acaso() * .55;
        if (i % 5 < 2) continue;
        ervas.push([x, altura(x, z) - q * .12, z, [q * 1.1, q * .62, q], [0x7c9a45, 0x6f8e3e, 0x8ba64f, 0x68873b, 0x94a955][i % 5], acaso() * 6]);
        if (i % 23 === 0 && d < 16) ervas.push([x + .4, altura(x, z) + .45, z, [.16, .16, .16], 0xd9649a]); // flores cor-de-rosa
    }
    const tapete = repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { roughness: 1 }), ervas);
    tapete.traverse(o => { o.castShadow = o.receiveShadow = false; }); // sem sombra, para se fundirem na encosta
    cena.add(tapete);
    { // mistura de plantas na encosta: capim seco, agaves, urze, giesta, fetos, arbustos e pedras
        const capim = [], agave = [], urze = [], folhagem = [], pedras = [], fetos = [], hastes = [];
        const N = movel ? 620 : 1300;
        for (let i = 0; i < N; i++) {
            const x = -128 + acaso() * 235, z = -50 - Math.pow(acaso(), 1.35) * 105, [d, , poente] = ate(x, z);
            if (!poente || d < 8) continue;
            const y = altura(x, z) - .1, tipo = acaso(), r = acaso() * 6;
            if (tipo < .4) { // capim, em molhos
                const h = .7 + acaso() * .9, cor = [0xc9b16a, 0xb89f5c, 0xa8a65a, 0xd3c07c][i % 4];
                for (let k = 0; k < 6; k++) capim.push([x + Math.cos(k * 1.05 + r) * .22, y + h * .46, z + Math.sin(k * 1.05 + r) * .22, [1, h, 1], cor, 0, Math.sin(k * 1.05 + r) * .38, -Math.cos(k * 1.05 + r) * .38]);
            } else if (tipo < .5) { // agaves
                const q = .7 + acaso() * .7;
                for (let k = 0; k < 11; k++) agave.push([x, y + .12, z, q, [0x7fa08c, 0x6c917f, 0x8fae93][i % 3], k * 2.4, 0, .35 + (k % 3) * .32]);
                if (i % 3 === 0) hastes.push([x, y + 1.7 * q, z, [1, 3.4 * q, 1], 0x8a8f55], [x, y + 3.2 * q, z, [5, .9 * q, 5], 0xd8c15a]);
            } else if (tipo < .66) { // urze lilás e giesta amarela
                const cor = i % 2 ? [0xa56a9c, 0x935a8e, 0xb780ad] : [0xd9b92e, 0xc9a92a, 0xe3c84a];
                for (let k = 0; k < 4; k++) { const q = .3 + acaso() * .35; urze.push([x + (acaso() - .5) * 1.1, y + q * .7, z + (acaso() - .5) * 1.1, [q, q * .85, q], k ? cor[k - 1] : 0x5d7a3c, r]); }
            } else if (tipo < .8) { // fetos
                const q = .6 + acaso() * .5;
                for (let k = 0; k < 7; k++) fetos.push([x, y + .1, z, q, [0x4f7d34, 0x65913f, 0x7ba04a][i % 3], k * .9 + r, 0, .75 + (k % 2) * .3]);
            } else if (tipo < .93) { // arbustos escuros
                const q = .7 + acaso() * 1.2;
                folhagem.push([x, y + q * .55, z, [q, q * .8, q], [0x3f6230, 0x4e7236, 0x38552c][i % 3], r], [x + q * .7, y + q * .4, z + q * .3, [q * .65, q * .6, q * .65], [0x567a3a, 0x648541, 0x48693a][i % 3], r]);
            } else { const q = .5 + acaso() * .9; pedras.push([x, y + q * .15, z, [q * 1.4, q * .7, q], [0x8d7a6e, 0x7d6a60, 0x9a8a7d][i % 3], r, acaso() * .4]); }
        }
        const branco = mat(0xffffff, { roughness: 1 }), facetas = mat(0xffffff, { flatShading: true, roughness: 1 }), lamina = new THREE.ConeGeometry(.16, 1.5, 4).translate(0, .75, 0).scale(1, 1, .35).rotateZ(-Math.PI / 2);
        // a lâmina nasce deitada para fora; rz levanta-a e ry espalha-a à volta do pé
        const plantas = [repetir(new THREE.ConeGeometry(.07, 1, 4), branco, capim), repetir(lamina, facetas, agave), repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), facetas, urze), repetir(lamina, branco, fetos),
            repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), facetas, folhagem), repetir(new THREE.DodecahedronGeometry(1, 0), facetas, pedras), repetir(new THREE.CylinderGeometry(.05, .07, 1, 5), branco, hastes)];
        plantas.forEach((o, i) => { o.castShadow = i === 4 || i === 5; cena.add(o); });
    }
    const canas = [];
    for (let i = 0; i < 260; i++) { const x = -26 + acaso() * 20, z = 43 + acaso() * 4, h = 1.6 + acaso() * 2.2; canas.push([x, altura(x, z) + h / 2, z, [1, h, 1], [0xb7a578, 0x9c8f5c, 0x7f8850][i % 3], 0, (acaso() - .5) * .3, (acaso() - .5) * .3]); }
    for (let i = 0; i < 90; i++) { const x = 59 + acaso() * 3, z = -30 + acaso() * 70, s = .5 + acaso() * .9; copas.push([x, altura(x, z) + .2, z, s, 0x58733a, acaso() * 6]); }
    cena.add(repetir(new THREE.CylinderGeometry(.05, .07, 1, 4), mat(0xffffff), canas));
    const PORTAS_E = [], MASTROS = [], PORTAO = [], jardim = new THREE.Group(), frenteC = new THREE.Group(), termos = [], bombas = [], lixo = [], helices = [], portasC = [];
    cena.add(jardim, frenteC);
    const prisma = (pts, w, m) => { // peça corrida, com as esquinas cortadas em meia-esquadria: pts = [x, z, base, topo]
        const v = [], lados = pts.map(([x, z], i) => {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], u = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; };
            const d1 = i ? u(a, pts[i]) : u(pts[i], b), d2 = i < pts.length - 1 ? u(pts[i], b) : d1, nx = -(d1[1] + d2[1]), nz = d1[0] + d2[0], L = Math.hypot(nx, nz), e = w / 2 / Math.max(.4, (nx * -d1[1] + nz * d1[0]) / L) / L;
            return [[x + nx * e, z + nz * e], [x - nx * e, z - nz * e]];
        });
        const q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d), P = (i, k, t) => [lados[i][k][0], pts[i][2 + t], lados[i][k][1]];
        for (let i = 1; i < pts.length; i++) { const j = i - 1; q(P(j, 0, 1), P(i, 0, 1), P(i, 1, 1), P(j, 1, 1)); q(P(j, 1, 0), P(i, 1, 0), P(i, 0, 0), P(j, 0, 0)); q(P(j, 0, 0), P(i, 0, 0), P(i, 0, 1), P(j, 0, 1)); q(P(j, 1, 1), P(i, 1, 1), P(i, 1, 0), P(j, 1, 0)); }
        const f = pts.length - 1; q(P(0, 1, 0), P(0, 0, 0), P(0, 0, 1), P(0, 1, 1)); q(P(f, 0, 0), P(f, 1, 0), P(f, 1, 1), P(f, 0, 1));
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
        const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o;
    };
    const vasoP = (x, y, z, h, corV = 0xf4f5f7) => { // planta de interior num vaso
        const g = new THREE.Group(), A9 = (c, i) => mat(c, { emissive: c, emissiveIntensity: i, roughness: .8 }), hv = h * .36, folhas = [], vaso = new THREE.Mesh(new THREE.CylinderGeometry(h * .19, h * .14, hv, 20).translate(0, hv / 2, 0), A9(corV, .22)), terraV = new THREE.Mesh(new THREE.CylinderGeometry(h * .17, h * .17, .02, 20).translate(0, hv - .002, 0), A9(0x3d2c1e, .15));
        for (let n = 0; n < 22; n++) { const f = n / 22, ang = n * 2.4, inc = .75 - f * .68, L = h * (.5 + f * .2), a = Math.cos(ang) * inc, b = Math.sin(ang) * inc; folhas.push([-Math.sin(b) * L / 2, hv + Math.cos(a) * Math.cos(b) * L / 2, Math.sin(a) * Math.cos(b) * L / 2, [h * .075, L / 2, h * .03], [0x3f8a3a, 0x57a348, 0x2f6f33][n % 3], 0, a, b]); }
        g.add(vaso, terraV, repetir(new THREE.SphereGeometry(1, 8, 6), mat(0xffffff, { roughness: .7, emissive: 0x2f6f33, emissiveIntensity: .3 }), folhas)); g.position.set(x, y, z); return g;
    };
    /* o murete e a varanda da rampa do bar: uma reta só, em planta e a descer, do pilar da porta da rua até à curva do fundo */
    const MB = { x0: -62.07, z0: -43.43, y0: -.75, x1: -63.1, z1: -33.7, y1: -2.1 }, kMB = z => limita((z - MB.z0) / (MB.z1 - MB.z0)), xMB = z => mistura(MB.x0, MB.x1, kMB(z)), yMB = z => mistura(MB.y0, MB.y1, kMB(z)); // o topo do murete; o piso da rampa desce mais do que ele
    // o jardim entre a esplanada e a rua tem metade do fundo que tinha: o que sobra é esplanada
    const ruaEm = X => { let m = null; for (let k = 0; k <= 1; k += .0005) { const e = noEixo(k), x = e.x + e.dz * 4.5; if (e.z > -80 && (!m || Math.abs(x - X) < Math.abs(m[0] - X))) m = [x, e.z - e.dx * 4.5]; } return m[1]; };
    const ESP = { x: -76.2 /* mais 3 m para o fundo, para o lado do PT */, z: -35.4, d: -62.5 }, ZJ1 = (-32.3 + ruaEm(empurra(ESP.x))) / 2, ZJ2 = (-37 + ruaEm(empurra(ESP.d))) / 2; // d: onde o muro do jardim encontra o murete da rampa
    const noMuro = x => limita((x - ESP.x) / (ESP.d - ESP.x)), zMuro = x => mistura(ZJ1, ZJ2, noMuro(x)), topoMuro = x => mistura(-2.45, -1.12, noMuro(x)); // o muro do jardim vai paralelo à estrada e sobe com ela // esplanada do bar: até onde vai para o lado das palmeiras, e onde começa o jardim
    let BERMA;
    const arame = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: .6, metalness: .2, emissive: 0x9db8ae, emissiveIntensity: .12, map: pintar(192, 192, (c, a, b) => { // três losangos por lado, em 36 cm
        c.clearRect(0, 0, a, b); c.lineCap = 'round'; const q = a / 3;
        [['#5f7770', 13, 2], ['#b4ccc3', 9, 0]].forEach(([cor, w, d]) => { c.strokeStyle = cor; c.lineWidth = w; c.beginPath(); for (let i = -4; i <= 7; i++) { c.moveTo(i * q + d, -q); c.lineTo(i * q + 5 * q + d, 4 * q); c.moveTo(i * q + d, -q); c.lineTo(i * q - 5 * q + d, 4 * q); } c.stroke(); });
    }) });
    arame.map.wrapS = arame.map.wrapT = THREE.RepeatWrapping; arame.map.anisotropy = 8;
    /* chapa diamante, para os patamares das escadas de ferro: losangos em relevo, cruzados, num quadrado de 20 cm que se repete */
    const DIAM = 512, losangos = (c, tinta) => { const p = DIAM / 4; for (let i = -1; i <= 4; i++) for (let k = -1; k <= 4; k++) { c.save(); c.translate((i + .5) * p, (k + .5) * p); c.rotate((((i + k) % 2 + 2) % 2 ? 1 : -1) * Math.PI / 4); tinta(c, p); c.restore(); } }, losango = (c, a, b) => { c.beginPath(); c.moveTo(-a, 0); c.quadraticCurveTo(0, -b * 1.9, a, 0); c.quadraticCurveTo(0, b * 1.9, -a, 0); c.fill(); };
    const diamante = mat(0xffffff, { metalness: .45, roughness: .42, bumpScale: 1.6,
        map: pintar(DIAM, DIAM, (c, a, b) => { c.fillStyle = '#858c92'; c.fillRect(0, 0, a, b); losangos(c, (q, p) => { q.fillStyle = '#565c62'; q.save(); q.translate(4, 4); losango(q, p * .5, p * .15); q.restore(); q.fillStyle = '#c3c9ce'; losango(q, p * .48, p * .135); q.fillStyle = '#e6eaed'; losango(q, p * .36, p * .055); }); }),
        bumpMap: pintar(DIAM, DIAM, (c, a, b) => { c.fillStyle = '#000'; c.fillRect(0, 0, a, b); losangos(c, (q, p) => { q.fillStyle = '#888'; losango(q, p * .5, p * .15); q.fillStyle = '#fff'; losango(q, p * .42, p * .09); }); }) });
    [diamante.map, diamante.bumpMap].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; });
    const chapaDiamante = (w, h, d, x, y, z) => { // a chapa e, por cima, o relevo à escala certa
        const g = new THREE.Group(), o = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), u = o.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / .2, u.getY(i) * d / .2);
        const t = new THREE.Mesh(o, diamante); t.position.set(x, y + h / 2 + .004, z); t.receiveShadow = true; g.add(caixa(w, h, d, mat(0x7f878d, { metalness: .4, roughness: .5 }), x, y, z), t); return g; };
    const malha = panos => { // panos: [x1, y1, z1, x2, y2, z2, altura]
        const v = [], uv = []; let u = 0;
        panos.forEach(([x1, y1, z1, x2, y2, z2, h]) => { const u2 = u + Math.hypot(x2 - x1, z2 - z1) / .36, k = h / .36; v.push(x1, y1, z1, x2, y2, z2, x2, y2 + h, z2, x1, y1, z1, x2, y2 + h, z2, x1, y1 + h, z1); uv.push(u, 0, u2, 0, u2, k, u, 0, u2, k, u, k); u = u2; });
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
        return new THREE.Mesh(g, arame);
    };
    { // ao longo da estrada: murete, rede, portão azul junto à bancada e entrada do Bar do Campo
        const SOBEV = .6; // a vedação da rua é alta: 2,3 m de rede por cima do murete, de uma ponta à outra
        const MUR = () => .32; // sempre à mesma altura, de uma ponta à outra da estrada
        const fino = curva.getSpacedPoints(1200), muretes = [], esteios = [], arameE = [], muretesG = [], arameG = [], naPorta = x => x > -43.6 && x < 14.1 /* do portão principal até ao fim dos lugares do acesso novo: aí a vedação recua, para o passeio e os lugares */, postes = [], betaoVelho = mat(0xffffff, { roughness: 1 });
        const beira = x => { // ponto na berma do lado do campo, e direção da estrada
            const i = fino.findIndex((e, k) => k && e.x <= x), n = fino[i], c5 = fino[i - 1], e = c5.clone().lerp(n, limita((c5.x - x) / (c5.x - n.x || 1), 0, .999));
            const ax = empurra(fino[Math.max(0, i - 3)].x), bx = empurra(fino[Math.min(fino.length - 1, i + 2)].x), az5 = fino[Math.max(0, i - 3)].z, bz = fino[Math.min(fino.length - 1, i + 2)].z, L = Math.hypot(bx - ax, bz - az5), dx = (bx - ax) / L, dz = (bz - az5) / L, X = empurra(e.x) + dz * 4.5, x0 = puxa0(X); // a distância à estrada mede-se nas posições finais
            return { x: x0, y: e.y, z: e.z - dx * 4.5, r: Math.atan2(-dz * .1, puxa0(X + dx * .1) - x0), X, dx, dz };
        };
        BERMA = beira;
        const naFinal = X => { const x0 = puxa0(X); let m = null; for (let x = x0 - 3.2; x < x0 + .5; x += .02) { const e = beira(x); if (!m || Math.abs(e.x - x0) < Math.abs(m.x - x0)) { m = e; m.p = x; } } const k = X < PX[0] && X > PX[0] - PX[1] - PX[2] ? 1 + PX[2] / PX[1] : 1; return { ...m, x: X, r: Math.atan2(Math.sin(m.r), Math.cos(m.r) * k) }; }; // ponto da vedação já com o passeio alargado
        const G1 = naFinal(-48.1).p, G2 = naFinal(-43.95).p, livre = x => (x > G1 && x < G2) || (x > -63.2 && x < -61.5);
        const CANTO = MURO_R[0], salto = CANTO.y - beira(CANTO.x).y - .82, sobeM = e => 0 * salto * (1 - limita((e.x - CANTO.x) / 7)), /* do pilar do portão azul ao pilar da entrada do bar: sempre à mesma altura acima da estrada */ noCanto = { ...beira(CANTO.x), x: CANTO.x, X: empurra(CANTO.x), z: CANTO.z }; // na esquina da rampa o murete chega à altura do muro que lá começa
        const yRp = (() => { let m = null; for (let x = -64.1; x < -59.6; x += .04) { const e = beira(x); if (!m || Math.abs(e.x + 60.1) < Math.abs(m.x + 60.1)) m = e; } const y9 = m.y + .34; return x => mistura(.205 - CAI - .17, y9, Math.pow(limita((-53.75 - x) / 6.35), .8)); })(); // a rampa do bar, como em baixo
        const naRampaM = e => 0 * limita((e.x + 60.6) / .5) * limita((-53.1 - e.x) / .5), /* o murete da rua fica uniforme, sem degrau junto à rampa */ altoM = e => { const y0 = e.y + .5 + MUR(e.X) + sobeM(e), k = naRampaM(e); return k ? mistura(y0, yRp(Math.min(-53.75, e.x)) + .42, k) : y0; }; // ao lado da rampa, o murete fica à altura do da porta
        for (let x = 168, a = beira(x), i = 0, dx5 = .8; x > MURO_R[0].x; x -= dx5, i += dx5 / .8) { // vedação desde as primeiras árvores, com o portão principal junto à bancada
            dx5 = x < G2 + 3 && x > G1 - 2 || x < 14.3 && x > -12.6 ? .1 : .8; const n = x - dx5 <= CANTO.x + .15 ? noCanto : beira(x - dx5), topo = (a.y + n.y) / 2 + .5, baixo = x < -44 || x > -22 ? Math.min(a.y, n.y) - 1.1 - (x > 49 && x < 78 ? suporte(x) * .8 : 0) /* até à terra do socalco */ : -.2- suporte(x) * 1.15;
            if (!livre(x - dx5 / 2)) {
                (naPorta((a.X + n.X) / 2) ? muretesG : muretes).push([a, n, topo, baixo]); /* pela posição real na rua, para não sobrar um bocado de murete junto ao pilar */
            }
            a = n; if (n === noCanto) break;
        }
        const fazMurete = (muretes, destino) => { // o murete numa peça só, à curva, já nas posições finais
            const v7 = [], q7 = (A, B, C, D) => v7.push(...A, ...B, ...C, ...C, ...B, ...D), lado7 = (e, d, y) => [e.X + e.dz * d, y, e.z - e.dx * d];
            muretes.forEach(([a, n, , bx], k) => {
                const ant = muretes[k - 1], dep = muretes[k + 1], solto1 = !ant || ant[1] !== a, solto2 = !dep || dep[0] !== n, ya = altoM(a), yn = altoM(n);
                q7(lado7(a, -.14, ya), lado7(a, .14, ya), lado7(n, -.14, yn), lado7(n, .14, yn)); q7(lado7(a, -.14, bx), lado7(a, -.14, ya), lado7(n, -.14, bx), lado7(n, -.14, yn)); q7(lado7(a, .14, ya), lado7(a, .14, bx), lado7(n, .14, yn), lado7(n, .14, bx));
                if (solto1) q7(lado7(a, .14, bx), lado7(a, .14, ya), lado7(a, -.14, bx), lado7(a, -.14, ya)); if (solto2) q7(lado7(n, -.14, bx), lado7(n, -.14, yn), lado7(n, .14, bx), lado7(n, .14, yn));
            });
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v7, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat(0xaaa294, { roughness: 1, side: THREE.DoubleSide })), r = new THREE.Group(); o.castShadow = o.receiveShadow = true; r.add(o); destino.add(rigido(r));
        };
        { const pts = []; for (let x = 23.6; x <= 74; x += .6) { const e = beira(x); pts.push([e.x + e.dz * .2, e.z - e.dx * .2, e.y - 6, e.y - .04]); } 
          const tM = pintar(movel ? 1024 : 2048, movel ? 512 : 1024, (c, w, h) => { // betão de cofragem à vista: tábuas deitadas de 20 cm, juntas de 4,8 em 4,8 m, furos dos esticadores, escorridos e musgo
              let q = 4243; const a = () => (q = (q * 16807) % 2147483647) / 2147483647, k = w / 2048; c.fillStyle = '#8c8a84'; c.fillRect(0, 0, w, h); const T = h / 24;
              for (let n = 0; n < 24; n++) { let x = -a() * 400 * k; while (x < w) { const l = (380 + a() * 420) * k, v = a(); c.fillStyle = v < .5 ? `rgba(70,68,64,${.03 + a() * .09})` : `rgba(214,210,200,${.02 + a() * .08})`; c.fillRect(x, n * T, l, T); c.fillStyle = 'rgba(44,42,39,.16)'; c.fillRect(x + l - 1.5 * k, n * T, 2 * k, T); x += l; } c.fillStyle = 'rgba(44,42,39,.26)'; c.fillRect(0, n * T, w, 2 * k); c.fillStyle = 'rgba(226,219,204,.2)'; c.fillRect(0, n * T + 2.4 * k, w, 1.8 * k); for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(48,44,39,${.05 + a() * .08})`; c.fillRect(a() * w, (n + a()) * T, (120 + a() * 300) * k, 1.4 * k); } }
              for (let i = 0; i < 70; i++) { const x = a() * w, y = Math.floor(a() * 2) * h / 2, l = h * (.12 + a() * .36), e = (6 + a() * 40) * k, g = c.createLinearGradient(0, y, 0, y + l), m = a() < .3; g.addColorStop(0, m ? 'rgba(66,74,44,.34)' : 'rgba(40,38,35,.27)'); g.addColorStop(1, 'rgba(40,38,35,0)'); c.fillStyle = g; c.fillRect(x, y, e, l); }
              for (let i = 0; i < 9000; i++) { c.fillStyle = a() < .5 ? 'rgba(30,28,25,.2)' : 'rgba(225,218,204,.17)'; const z = (1 + a() * 2.4) * k; c.fillRect(a() * w, a() * h, z, z); } [.001, .5].forEach(x => { c.fillStyle = 'rgba(28,26,23,.6)'; c.fillRect(x * w, 0, 5 * k, h); }); for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { c.fillStyle = 'rgba(26,24,21,.55)'; c.beginPath(); c.arc((i + .5) / 8 * w, (j + .5) / 4 * h, 6 * k, 0, 7); c.fill(); } });
          tM.wrapS = tM.wrapT = THREE.RepeatWrapping; const mM = mat(0xaaa294, { roughness: 1 }); mM.color.set(0xffffff); mM.map = tM; const mE = cena.userData.muroEstrada = prisma(pts, .4, mM); mE.traverse(o => { o.receiveShadow = false; if (!o.isMesh) return; const P = o.geometry.attributes.position, N = o.geometry.attributes.normal || (o.geometry.computeVertexNormals(), o.geometry.attributes.normal), u = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { u[i * 2] = P.getX(i) * 1.055 / 9.6; u[i * 2 + 1] = (Math.abs(N.getY(i)) > .7 ? P.getZ(i) : P.getY(i)) / 4.8; } o.geometry.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }); } /* só nos acessos dos próximos anos */ // por trás do Sector Norte, a estrada assenta num muro de suporte: não se vê por baixo dela
        fazMurete(muretes, cena); ruaPorta = new THREE.Group(); ruaPorta.userData.vivo = true; cena.add(ruaPorta); fazMurete(muretesG, ruaPorta); // o bocado do murete e da rede onde, nos próximos anos, abre a porta dos acessos
        { // os postes: um encostado a cada pilar, por fora dele, e entre pilares todos com o mesmo espaço (cerca de 2,4 m)
            const B9 = []; let L9 = 0; for (let x = 168; x > CANTO.x; x -= .1) { const e = beira(x), u = B9.at(-1); if (u) L9 += Math.hypot(e.X - u.X, e.z - u.z); B9.push({ ...e, s: L9 }); } { const u = B9.at(-1); L9 += Math.hypot(noCanto.X - u.X, noCanto.z - u.z); B9.push({ ...noCanto, s: L9 }); }
            const emX = X => B9.reduce((u, e) => Math.abs(e.X - X) < Math.abs(u.X - X) ? e : u).s, PIL = .25 + .055 + .03, noFio = q => { let n = B9.findIndex(e => e.s >= q - 1e-6); n = n < 0 ? B9.length - 1 : Math.max(1, n); const a = B9[n - 1], b = B9[n], k = limita((q - a.s) / (b.s - a.s || 1)), X = mistura(a.X, b.X, k); return [X, mistura(a.y, b.y, k) + .5 + MUR(X), mistura(a.z, b.z, k)]; }, ATRAS = .068 /* os tubos ficam por trás da rede, do lado de dentro */, porTras = (q, d = ATRAS) => { const [X, y, z] = noFio(q), e = B9[Math.max(0, B9.findIndex(e => e.s >= q - 1e-6))]; return [X + e.dz * d, y, z - e.dx * d]; }, porEm = q => { const [X, y, z] = porTras(q); esteios.push([X, y + .79 + SOBEV / 2, z]); /* a meio do murete */ }, redeEm = (a, b, onde) => { const n = Math.max(1, Math.ceil((b - a) / .8)); for (let k = 0; k < n; k++) { const u = noFio(mistura(a, b, k / n)), v = noFio(mistura(a, b, (k + 1) / n)); onde.push([u[0], u[1] - .02, u[2], v[0], v[1] - .02, v[2], 1.74 + SOBEV]); } }; // a rede vai de tubo a tubo: nunca passa deles para os pilares
            const canto9 = emX(empurra(-53.85)), port = [emX(empurra(14.12)), emX(-43.95) - .25 - .055 - .03] /* a rede acaba no tubo encostado a cada pilar da porta nova, nunca dentro dele */, pilG = [emX(-43.95), emX(-48.1)], pilB = [emX(beira(-61.5).X), emX(beira(-63.2).X)]; // o portão principal e a porta do bar, dois pilares cada um
            [[0, port[0], 1, 1], [port[0], pilG[0] - PIL, 0, 1], [pilG[1] + PIL, canto9, 1, 1 /* e um na esquina com a vedação do pátio */], [canto9, pilB[0] - PIL, 0, 1], [pilB[1] + PIL, L9, 1, 0]].forEach(([a, b, ini, fim], m9) => { redeEm(a, b, m9 === 1 ? arameG : arameE); const n = Math.max(1, Math.round((b - a) / 2.4)); for (let k = ini ? 0 : 1; k <= (fim ? n : n - 1); k++) porEm(mistura(a, b, k / n)); });
            const q9 = new THREE.Group(); q9.add(repetir(new THREE.CylinderGeometry(.055, .055, 1.86 + SOBEV, 20), mat(0x6f7b7e, { roughness: .6 }), esteios));
            { /* o reforço da esquina da rampa: do murete, junto ao tubo anterior, até ao topo do tubo da esquina; também por trás da rede */ const i9 = pilB[1] + PIL, v9 = (L9 - i9) / Math.max(1, Math.round((L9 - i9) / 2.4)), P = porTras(L9 - v9 + .14), T = porTras(L9 - .1); q9.add(tuboDe([P[0], P[1] - .06, P[2]], [T[0], T[1] + 1.6 + SOBEV, T[2]], .045, mat(0x6f7b7e, { roughness: .6 }))); }
            // o mesmo reforço ao pé do portão principal e da porta do bar, dos dois lados: o tubo sobe do poste vizinho até ao topo do que encosta ao pilar
            [[pilG[0] - PIL, port[0], -1], [pilG[1] + PIL, canto9, 1], [pilB[0] - PIL, canto9, -1], [pilB[1] + PIL, L9, 1]].forEach(([pil, fim, k]) => { const onde9 = fim === port[0] ? (r9 => (ruaPorta.add(r9), r9))(new THREE.Group()) : q9, l = Math.abs(fim - pil), v9 = l / Math.max(1, Math.round(l / 2.4)), P = porTras(pil + k * (v9 - .14)), T = porTras(pil + k * .1); onde9.add(tuboDe([P[0], P[1] - .06, P[2]], [T[0], T[1] + 1.6 + SOBEV, T[2]], .045, mat(0x6f7b7e, { roughness: .6 }))); });
            cena.add(rigido(q9)); }
        { const q9 = new THREE.Group(), g9 = new THREE.Group(); q9.add(malha(arameE)); cena.add(rigido(q9)); g9.add(malha(arameG)); ruaPorta.add(rigido(g9)); }
        const az = mat(0x4f86cc), pilar = mat(0xaaa294, { roughness: 1 }); // pilares e degrau da cor do murete da estrada
        const entrada = (x1, x2, alto, m, folhas) => {
            const a = m === az ? naFinal(x1) : beira(x1), b0 = m === az ? naFinal(x2) : beira(x2), b = m === az ? (() => { const L9 = Math.hypot(b0.x - a.x, b0.z - a.z); return { ...b0, x: a.x - a.dx * L9, z: a.z - a.dz * L9 }; })() : b0 /* o segundo pilar na linha do primeiro, ao longo da estrada: a subir, fica tudo direito */, g = new THREE.Group(), LT = Math.hypot(b.x - a.x, b.z - a.z), L = m === az ? LT : LT - .62;
            [a, b].forEach(q => { const o = caixa(.5, alto + .9, .5, pilar, q.x, Math.max(a.y, b.y) + alto / 2 - .2, q.z); o.rotation.y = q.r; g.add(o); }); // alinhados com a estrada
            const folha = new THREE.Group();
            for (let k = 0; k < folhas; k++) {
                const c = (k + .5) / folhas * L - L / 2, w = L / folhas - .12;
                if (m === az) folha.add(caixa(w, .85, .06, m, c, .55, 0));
                [.12, alto].forEach(h => folha.add(caixa(w, .07, .07, m, c, h, 0)));
                [-1, 1].forEach(s => folha.add(caixa(.07, alto, .07, m, c + s * w / 2, alto / 2, 0)));
                if (m !== az) { // folha de rede, como a vedação
                    folha.add(caixa(w, .05, .05, m, c, alto * .52, 0));
                    folha.add(malha([[c - w / 2, .12, 0, c + w / 2, .12, 0, alto - .12]]));
                } else for (let i = 1; i < 8; i++) folha.add(caixa(.025, alto, .025, m, c - w / 2 + w * i / 8, alto / 2, 0));
            }
            folha.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + (m === az ? .05 : .58), (a.z + b.z) / 2);
            folha.rotation.y = Math.atan2(a.z - b.z, b.x - a.x);
            if (m !== az) { const f0 = folha.rotation.y, ux = Math.cos(f0), uz = -Math.sin(f0), f1 = f0 - 1.5, nx = Math.cos(f1), nz = -Math.sin(f1); folha.rotation.y = f1; folha.position.x = a.x + ux * .33 + nx * (.2 + L / 2); folha.position.z = a.z + uz * .33 + nz * (.2 + L / 2); [.45, 1.8].forEach(h => { const o = caixa(.1, .06, .06, pilar, a.x + ux * .28 + nx * .22, folha.position.y + h, a.z + uz * .28 + nz * .22); o.material = m; o.rotation.y = f0; g.add(o); }); } // a do bar está aberta para dentro, presa por dobradiças à face de dentro do pilar
            g.add(folha);
            cena.add(m === az ? rigido(g) : g);
            return [a, b];
        };
        const [pa, pb] = entrada(-48.1, -43.95, 2.85, az, 0);
        const SOL = pb.y + .04; // o portão é direito: do lado da bancada fica ao nível da estrada; para as bandeiras a estrada desce e a rampa compensa
        { // portão azul: duas folhas iguais, de rede, com chapa em baixo e uma diagonal
            const L = Math.hypot(pb.x - pa.x, pb.z - pa.z), w = L / 2 - .28, H = 2.6, HP = .66, ang = Math.atan2(pa.z - pb.z, pb.x - pa.x);
            [[pa, 1, -.62], [pb, -1, .42]].forEach(([p, k, abre]) => {
                const g = new THREE.Group(), q = (l, h, e, x, y) => g.add(caixa(l, h, e, az, k * x, y, 0));
                q(w, HP, .04, w / 2, HP / 2 + .05); q(.05, HP, .07, w / 2, HP / 2 + .05); [.07, HP + .05, H].forEach(y => q(w, .07, .07, w / 2, y)); [.04, w - .04].forEach(x => q(.08, H, .08, x, H / 2 + .03));
                const a = [.08, H - .06], b = [w - .08, HP + .12], d = caixa(Math.hypot(b[0] - a[0], b[1] - a[1]), .055, .05, az, k * w / 2, (a[1] + b[1]) / 2, 0); d.rotation.z = k * Math.atan2(b[1] - a[1], b[0] - a[0]); g.add(d);
                g.add(malha([[0, HP + .05, 0, k * w, HP + .05, 0, H - HP - .05]]), caixa(.06, .16, .1, az, k * (w - .04), 1.05, 0)); // o fecho da cor do portão, sem preto a meio
                g.position.set(p.x + Math.cos(ang) * k * .27 + Math.sin(ang) * .2, SOL, p.z - Math.sin(ang) * k * .27 + Math.cos(ang) * .2); g.rotation.y = ang; /* por dentro dos pilares, do lado do campo */
                cena.add(rigido(g)); PORTAO.push({ g, r0: g.rotation.y, abre });
            });
            // rampa de cimento do lado da estrada: nada à esquerda, mais alta à direita
            const n = [-Math.sin(ang), -Math.cos(ang)], P5 = (p, d, y) => [p.x + n[0] * d, y, p.z + n[1] * d], v = [], tri = (...t) => t.forEach(e => v.push(...e)), A1 = P5(pa, -.2, SOL), B1 = P5(pb, -.2, SOL), A2 = P5(pa, .2, SOL), B2 = P5(pb, .2, SOL), A3 = P5(pa, 1.3, pa.y + .015), B3 = P5(pb, 1.3, pb.y + .015), A4 = P5(pa, .2, pa.y - .3), A0 = P5(pa, -.2, -.1), B0 = P5(pb, -.2, -.1);
            tri(A1, B1, A2); tri(A2, B1, B2); tri(A2, B2, A3); tri(A3, B2, B3); tri(A2, A3, A4); tri(A1, A0, B1); tri(B1, A0, B0);
            const gr = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gr.computeVertexNormals(); const o = asfalta(new THREE.Mesh(gr, mat(0x46484f, { roughness: 1, side: THREE.DoubleSide }))); o.receiveShadow = true; const g = new THREE.Group(); g.add(o); cena.add(rigido(g)); /* em alcatrão, a subir da estrada aos dois pilares, para os carros entrarem */
        }
        { // rampa de cimento, suave: desce da estrada para o terraço, do primeiro pilar do portão até encostar à parede do emblema
            const Y = .219, L9 = Math.hypot(pb.x - pa.x, pb.z - pa.z), ux = (pb.x - pa.x) / L9, uz = (pb.z - pa.z) / L9, emP = (p2, a, f) => [p2.x + ux * a - uz * f, Y, p2.z + uz * a + ux * f]; // a: ao longo do portão; f: para dentro
            const cima = [emP(pa, .1, 0), emP(pb, -.1, 0)].map(q2 => [q2[0], SOL - .01, q2[2]]), baixo = [emP(pa, -.05, 2.2), emP(pb, .05, 2.2)], fins = [emP(pa, -.95, .1), emP(pb, .95, .1)]; // as duas pontas iguais: a seguir a cada pilar, a rampa dobra para dentro e morre no chão do terraço
            const v = [], tri = (...k) => k.forEach(q2 => v.push(...q2)); tri(cima[0], baixo[0], cima[1]); tri(cima[1], baixo[0], baixo[1]); tri(cima[0], fins[0], baixo[0]); tri(cima[1], baixo[1], fins[1]);
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
            const o = new THREE.Mesh(g, mat(0xb4ac9d, { roughness: 1, side: THREE.DoubleSide })); o.receiveShadow = true; cena.add(o);
            const r = [], pr = (a, b, k) => a.map((u, d) => mistura(u, b[d], k / 12) + (d === 1 ? .012 : 0)); for (let k = 1; k < 12; k++) r.push(...pr(cima[0], baixo[0], k), ...pr(cima[1], baixo[1], k), ...pr(cima[0], baixo[0], k), ...pr(fins[0], baixo[0], k), ...pr(cima[1], baixo[1], k), ...pr(fins[1], baixo[1], k)); // as riscas acompanham a dobra dos dois lados
            cena.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(r, 3)), new THREE.LineBasicMaterial({ color: 0x8f8979 })));
        }
        const [q1, q] = entrada(-63.2, -61.5, 2.2, mat(0x7fa195), 1), topoP = Math.max(q1.y, q.y) + 4.6;
        [[q1, topoP - 1.6, 2.1], [q, topoP, 3]].forEach(([e, y, h]) => { const o = caixa(.5, h, .5, pilar, e.x, y - h / 2, e.z); o.rotation.y = e.r; cena.add(o); }); // o da esquerda, de quem vem da estrada, é o mais alto
    { // paragens SIGA "Campo do Canicense", como na fotografia da rua: logo a seguir ao portão principal, uma de cada lado, quase em frente uma da outra; em frente ao portão principal, o retângulo com um X de proibido estacionar
        const v = [], g = new THREE.Group(), AMAR = 0xf7c600, emK = X => { let a = 0, b = 1; for (let n = 0; n < 40; n++) { const m = (a + b) / 2; noEixo(m).x > X ? a = m : b = m; } return a; };
        const ponto = (X, d) => { const e = noEixo(emK(X)); return [e.x + e.dz * d, e.y + .36, e.z - e.dx * d]; }; // d positivo: lado do estádio
        const ziguezague = (x1, x2, d1, d2, n) => { const L = (x2 - x1) / n, W = .13; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const [da, db] = i % 2 ? [d2, d1] : [d1, d2], em = (u, k) => ponto(x1 + (i + u) * L + k * W, mistura(da, db, u)), A = em(j / 4, -1), B = em(j / 4, 1), C = em((j + 1) / 4, -1), D = em((j + 1) / 4, 1); v.push(...A, ...B, ...C, ...C, ...B, ...D); } };
        const fora = X => -(4 + noEixo(emK(X)).w); // a berma do lado de lá
        const noCentro = X => X - noEixo(emK(X)).dz * 4.5; // do ponto da berma para o do eixo
        const LP = Math.hypot(pb.x - pa.x, pb.z - pa.z), ux = (pb.x - pa.x) / LP, uz = (pb.z - pa.z) / LP, SOLP = pb.y + .04, ya3 = pa.y + .015, yb3 = pb.y + .015;
        const noChao = ([x, y, z]) => { // por cima da rampa de alcatrão do portão, quando ela é mais alta do que a estrada
            const t = ((x - pa.x) * ux + (z - pa.z) * uz) / LP, f = Math.abs((x - pa.x) * uz - (z - pa.z) * ux), u = limita((f - .2) / 1.1), h = u <= 1 - t ? SOLP + u * (ya3 - SOLP) : SOLP - (yb3 - ya3) * (1 - t) + u * (yb3 - SOLP);
            return [x, t > -.02 && t < 1.02 && f < 1.3 ? Math.max(y, h + .012) : y, z]; };
        const risco = (xa, da, xb, db) => { const L = Math.hypot(xb - xa, db - da), nx = -(db - da) / L * .07, nd = (xb - xa) / L * .07, em = (u, k) => noChao(ponto(mistura(xa, xb, u) + nx * k, mistura(da, db, u) + nd * k)); for (let j = 0; j < 20; j++) { const A = em(j / 20, -1), B = em(j / 20, 1), C = em((j + 1) / 20, -1), D = em((j + 1) / 20, 1); v.push(...A, ...B, ...C, ...C, ...B, ...D); } };
        { const xs = [noCentro(pa.X ?? pa.x), noCentro(pb.X ?? pb.x)], a = Math.min(...xs) + .1, b = Math.max(...xs) - .1, c = 4.1, d = 1.7; risco(a - .07, c, b + .07, c); risco(a - .07, d, b + .07, d); risco(a, c, a, d); risco(b, c, b, d); risco(a, c, b, d); risco(a, d, b, c); } // encostado ao portão e da largura dele: retângulo com um X
        ziguezague(-43.3, -30.3, 3.86, 2.15, 9); { const w = noEixo(emK(-34)).w; ziguezague(-40.2, -27.2, -(3.86 + w), -(2.15 + w), 9); } // as paragens: ziguezague amarelo de uma ponta à outra do autocarro, a que sobe logo a seguir ao portão
        [[-33.8, 1], [-37, -1]].forEach(([X, s]) => { const k = emK(X); PARA_BUS[s] = s > 0 ? k : 1 - k; }); // onde fica o meio do autocarro quando para
        const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)), mat(AMAR, { side: THREE.DoubleSide, roughness: .9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6 })); o.geometry.computeVertexNormals(); o.receiveShadow = true; g.add(o);
        const placa = pintar(1024, 800, (c, w, h) => { // 57 x 45 cm: fundo cor de laranja, o autocarro num círculo branco e o nome em cima, à direita
            c.fillStyle = '#eba23c'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,70,10,.35)'; c.lineWidth = 10; c.strokeRect(18, 18, w - 36, h - 36);
            c.fillStyle = '#f6f3ea'; c.beginPath(); c.arc(330, 430, 170, 0, 7); c.fill(); c.fillStyle = '#23262d'; c.beginPath(); c.roundRect(222, 340, 216, 150, 22); c.fill(); c.fillRect(246, 484, 40, 34); c.fillRect(374, 484, 40, 34); c.fillStyle = '#f6f3ea'; c.fillRect(244, 364, 172, 62); [262, 398].forEach(x => { c.beginPath(); c.arc(x, 460, 14, 0, 7); c.fill(); });
            c.fillStyle = '#23262d'; c.textAlign = 'left'; c.font = '700 74px Gilroy-Bold, Arial, sans-serif'; c.fillText('PARAGEM', 540, 250, 420); c.font = '700 60px Gilroy-Bold, Arial, sans-serif'; c.fillText('Campo do', 540, 400, 420); c.fillText('Canicense', 540, 476, 420);
        }), galvP = mat(0x9ea3a5, { metalness: .2, roughness: .5 }), laranjaP = mat(0xd99a45, { roughness: .6 }), faceP = new THREE.MeshStandardMaterial({ map: placa, roughness: .6 });
        [[-40.3, 4.29, 3.08, galvP, 1, 0], [-38.6, null, .92, laranjaP, -1, 1.15]].forEach(([X, d9, alt9, m9, lado, roda]) => { // a que sobe: poste galvanizado, no pé do murete, com a placa virada para dentro; a que desce: um poste curto, cor de laranja, em cima do muro
            const e = noEixo(emK(X)), d = d9 ?? -(4 + e.w + .87), [x, y, z] = ponto(X, d), g9 = new THREE.Group(); g9.position.set(x, d9 ? y - .06 : e.y + .35 + ALTO_E + .1, z); g9.rotation.y = -Math.atan2(e.dz, e.dx);
            g9.add(tubo(.03, alt9, m9, 0, alt9 / 2, 0)); const c = new THREE.Mesh(new THREE.SphereGeometry(.031, 10, 8), m9); c.position.y = alt9; g9.add(c); const pl = new THREE.Group(); pl.position.y = alt9 - .27; pl.rotation.y = roda; g9.add(pl);
            pl.add(tubo(.014, .6, m9, 0, 0, 0)); { const t = pl.children[0]; t.rotation.x = Math.PI / 2; t.position.set(0, .245, lado * .3); } pl.add(caixa(.014, .45, .57, mat(0xd8933a, { roughness: .6 }), 0, 0, lado * .325)); [-.14, .14].forEach(h => pl.add(caixa(.05, .03, .07, galvP, 0, h, lado * .03)));
            [-1, 1].forEach(k => { const f = new THREE.Mesh(new THREE.PlaneGeometry(.57, .45), faceP); f.position.set(k * .0085, 0, lado * .325); f.rotation.y = k * Math.PI / 2; pl.add(f); }); g.add(g9); g9.updateMatrixWorld(true); PARAGENS.push({ placa: pl.localToWorld(new THREE.Vector3(0, 0, lado * .325)), pe: g9.localToWorld(new THREE.Vector3(0, .2, 0)), vista: null }); });
        cena.add(rigido(g));
    }
        { const L = Math.hypot(q.x - q1.x, q.z - q1.z), o = caixa(Math.hypot(L, q.y - q1.y), .5, .46, pilar, (q.x + q1.x) / 2, (q.y + q1.y) / 2 + .42 /* cobre a borda do piso da rampa: sem risco */, (q.z + q1.z) / 2); o.rotation.set(0, Math.atan2(q1.z - q.z, q.x - q1.x), Math.atan2(q.y - q1.y, L), 'YXZ'); cena.add(o); } // soleira: um degrau para subir da estrada, com a mesma inclinação
        // placa do bar, presa ao topo do poste mais alto, para fora
        const placa = new THREE.MeshStandardMaterial({ roughness: .6, map: pintar(256, 96, (c, a, b) => { c.fillStyle = '#f7f7f5'; c.fillRect(0, 0, a, b); c.fillStyle = '#16181d'; c.font = '36px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BAR DO CAMPO', a / 2, b / 2 + 2, a * .92); }) });
        const tab = new THREE.Mesh(new THREE.PlaneGeometry(1.25, .5), placa);
{ const u = [-Math.cos(q.r), Math.sin(q.r)], c = caixa(1.25, .5, .03, mat(0xe9eaea)); tab.position.set(q.x + u[0] * .87, topoP - .4, q.z + u[1] * .87); c.position.copy(tab.position); c.rotation.y = q.r; tab.rotation.y = q.r; tab.position.x += Math.sin(q.r) * .025; tab.position.z += Math.cos(q.r) * .025; cena.add(tab, c); const tr = tab.clone(); tr.rotation.y += Math.PI; tr.position.x -= Math.sin(q.r) * .05; tr.position.z -= Math.cos(q.r) * .05; cena.add(tr); } // na linha da estrada, lê-se dos dois lados
        // quatro mastros das bandeiras, junto à rede
        [-49.5, -50.6, -51.7, -52.8].forEach(x => { const e = naFinal(x); postes.push([x, 5, e.z + .6]); MASTROS.push([x, 9.9, e.z + .6]); });
        [-35.1, -36.65].forEach((z5, i) => { // contentores do lixo grandes, no terraço, encostados à vedação por trás das caldeiras
            const g = new THREE.Group(), verdeL = mat(0x1f6b43, { roughness: .7 }), tampaL = mat(i ? 0x2a7a4e : 0xc23a32, { roughness: .6 }), rodaL = mat(0x1b1e24), q = (w, h, d, m, X, Y, Z, rx = 0) => { const o = caixa(w, h, d, m, X, Y, Z); o.rotation.x = rx; g.add(o); };
            q(1.34, 1.05, 1.04, verdeL, 0, .74, 0); // direitos, de lados a prumo e tampa de nível
            q(1.44, .08, 1.14, verdeL, 0, 1.28, 0); q(1.4, .1, 1.12, tampaL, 0, 1.37, 0); q(1.2, .05, .5, tampaL, 0, 1.44, 0);
            [-1, 1].forEach(k => { q(.08, .06, .7, rodaL, k * .76, 1.16, 0); q(.05, .7, .03, verdeL, k * .3, .8, -.53); [-1, 1].forEach(z => { const r = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .07, 12).rotateZ(Math.PI / 2), rodaL); r.position.set(k * .48, .11, z * .34); g.add(r); }); });
            const xL = empurra(-53.85) + .68; /* encostados à vedação, por cima da grelha */ g.position.set(xL, pisoT(-53.3, z5) + .01, empurraZ(xL, z5)); g.rotation.y = -Math.PI / 2; g.scale.setScalar(.92); cena.add(direito(g)); lixo.push({ g, x: xL });
        });
        cena.add(rigido(repetir(new THREE.CylinderGeometry(.06, .1, 10.4, 8), mat(0xc3cacf, { metalness: .4, roughness: .4 }), postes)));
        // árvores só a seguir à entrada do bar, por cima da esplanada
        const copasBar = [], pes = [];
        for (let i = 0; i < 8; i++) { const e = beira(-66.6 - i * 2.3), h = 2.1 + acaso() * .7; for (let k = 0; k < 3; k++) copasBar.push([e.x + (acaso() - .5) * 1.4, e.y + 2.4 + h * .6 + k * .7, e.z + 1.5 + (acaso() - .5), [1.5 - k * .3, h * .85, 1.4 - k * .3], [0x2c4a2d, 0x35552f, 0x27422a][(i + k) % 3], acaso() * 6]); pes.push([e.x, e.y + .7, e.z + 1.5]); }
        for (let i = 0; i < 6; i++) { const X = -84.6 - i * 2.2; if (X < MURO_R[0].x + 1.6) break; const e = beira(X), v = n => Math.sin((i + 1) * n) * .5, h = 2.3 + v(7) * .7; for (let k = 0; k < 3; k++) copasBar.push([e.x + v(3 + k) * 1.2, e.y + 2.4 + h * .6 + k * .7, e.z + 1.6 + v(5 + k), [1.5 - k * .3, h * .85, 1.4 - k * .3], [0x2c4a2d, 0x35552f, 0x27422a][(i + k) % 3], i]); pes.push([e.x, e.y + .7, e.z + 1.6]); } // seguem por trás da vedação até à esquina da rampa
        cena.add(repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { flatShading: true }), copasBar), repetir(new THREE.CylinderGeometry(.14, .22, 3.6, 6), mat(0x5d4a3c), pes));
    }
    // casa amarela ao cimo da mata e postes da estrada
    cena.add(caixa(22, 6, 12, mat(0xe8d27a), 118, altura(118, 30) + 3, 30));
    { // poste de alta tensão no alto da encosta
        const y = altura(-38, -135), riscas = [], L = k => 2.4 * (1 - k / 1.15);
        for (let n = 0; n < 9; n++) { const a = n / 9, b = (n + 1) / 9, ya = y + a * 24, yb = y + b * 24; [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([u, w], q, t) => { const [u2, w2] = t[(q + 1) % 4]; riscas.push(-38 + u * L(a), ya, -135 + w * L(a), -38 + u * L(b), yb, -135 + w * L(b), -38 + u * L(a), ya, -135 + w * L(a), -38 + u2 * L(b), yb, -135 + w2 * L(b)); }); }
        [17, 20, 23].forEach(h => riscas.push(-44, y + h, -135, -32, y + h, -135));
        cena.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(riscas, 3)), new THREE.LineBasicMaterial({ color: 0x8d939b })));
    }
    { // eucaliptal à volta das antenas, como na fotografia: copas altas a tapar-lhes o pé
        let q6 = 4021; const a6 = () => (q6 = (q6 * 16807) % 2147483647) / 2147483647, copas = [], troncos = [], pes = [], TORRES6 = [[58, 146], [40, 140], [21, 132], [-36, 114]], V6 = [0x3f5f38, 0x4d7040, 0x5c7d45, 0x6c8a4a, 0x47663f], N6 = movel ? 62 : 104;
        for (let n = 0, t = 0; n < N6 && t < 4000; t++) {
            const so = a6() < .26, x = so ? -36 + (a6() - .5) * 38 : mistura(4, 78, a6()), z = so ? 111 + (a6() - .6) * 30 : mistura(100, 156, a6()) + (x - 40) * .22;
            if (TORRES6.some(([X, Z]) => Math.hypot(x - X, z - Z) < 3.4) || pes.some(([X, Z]) => Math.hypot(x - X, z - Z) < 3.6)) continue;
            pes.push([x, z]); n++; const h = 7.5 + a6() * 5, y = altura(x, z) - .3, R = h * .24, c = Math.floor(a6() * 5), tomba = (a6() - .5) * .8;
            troncos.push([x, y + h * .4, z, [1, h * .8, 1], a6() < .5 ? 0x9a8c78 : 0x7d6d5a]);
            for (let k = 0; k < 8; k++) { const f = k / 7, A = k * 2.4 + n, d = R * (k === 7 ? .1 : .75 - f * .35), e = R * (.62 + a6() * .3); copas.push([x + Math.cos(A) * d + tomba * f, y + h * (.5 + f * .46), z + Math.sin(A) * d, [e, e * .8, e], V6[(c + k % 3) % 5], a6() * 6]); }
        }
        const F6 = repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { roughness: 1, flatShading: true }), copas), T6 = repetir(new THREE.CylinderGeometry(.13, .24, 1, 6), mat(0xffffff, { roughness: 1 }), troncos); F6.castShadow = T6.castShadow = true; cena.add(F6, T6);
    }
    { // as quatro antenas de telecomunicações no cimo da encosta a nascente, como na fotografia: em treliça galvanizada, com restos de tinta vermelha
        const v = [], cs = [], cA = new THREE.Color(), CINZA = 0xa3acb3, FERR = 0xb0523c, CLARO = 0xe3e8eb, ESC = 0x6c747a;
        const quad = (a, b, c, d) => { v.push(...a, ...b, ...c, ...c, ...b, ...d); for (let k = 0; k < 6; k++) cs.push(cA.r, cA.g, cA.b); };
        const barra = (A, B, e, cor9) => { cA.set(cor9); const d = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), w = d.clone().cross(u); const q = (P, a, b) => [P[0] + (u.x * a + w.x * b) * e / 2, P[1] + (u.y * a + w.y * b) * e / 2, P[2] + (u.z * a + w.z * b) * e / 2], K = [[1, 1], [1, -1], [-1, -1], [-1, 1]]; K.forEach((a, n) => { const b = K[(n + 1) % 4]; quad(q(A, ...a), q(A, ...b), q(B, ...a), q(B, ...b)); }); };
        const torre = (x, z, h, l0, l1, passo, tinta) => { // l0 e l1: meia largura em baixo e em cima
            const y0 = altura(x, z) - .6, N = Math.round(h / passo), L = a => mistura(l0, l1, a), K = [[1, 1], [1, -1], [-1, -1], [-1, 1]], P = ([u, w], a) => [x + u * L(a), y0 + a * h, z + w * L(a)];
            for (let n = 0; n < N; n++) { const a = n / N, b = (n + 1) / N, c = tinta(b) ? FERR : CINZA; K.forEach((k, m) => { const k2 = K[(m + 1) % 4]; barra(P(k, a), P(k, b), .2, c); barra(P(k, a), P(k2, b), .09, c); barra(P(k2, a), P(k, b), .09, c); barra(P(k, b), P(k2, b), .1, c); }); }
            return y0 + h; };
        const painel = (x, y, z, a, r, alt, c = CLARO) => { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; barra([X, y, Z], [X, y + alt, Z], .36, c); barra([x, y + alt * .3, z], [X, y + alt * .3, Z], .08, ESC); barra([x, y + alt * .75, z], [X, y + alt * .75, Z], .08, ESC); };
        const coroa = (x, y, z, r, c) => { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, b = a + Math.PI / 4; barra([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x + Math.cos(b) * r, y, z + Math.sin(b) * r], .16, c); barra([x, y, z], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], .1, c); } };
        const prato = (x, y, z, r, rumo) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 9, 0, Math.PI * 2, 0, 1.15).scale(1, .55, 1).rotateX(Math.PI / 2), mat(0xc9ced2, { roughness: .6, side: THREE.DoubleSide })); o.position.set(x, y, z); o.rotation.y = rumo; cena.add(o); };
        { const [x, z] = [58, 146], y = torre(x, z, 19, 1.15, 1.1, 1.9, a => a > .72); coroa(x, y, z, 1.6, FERR); prato(x + 2, y - 2.6, z - .6, 1.75, Math.PI * .8); } // a baixa, com o prato grande
        { const [x, z] = [40, 140], y = torre(x, z, 37, 1.1, .85, 1.75, a => Math.abs(a - .55) < .025 || Math.abs(a - .68) < .02); coroa(x, y, z, 1.5, FERR); for (let k = 0; k < 7; k++) painel(x, y + .4, z, k * .9, 1.5, 3.4, k % 3 ? CLARO : ESC); // a mais alta, com o ramalhete de painéis
          barra([x, y - 4.6, z], [x + 2.9, y - 4.1, z - .4], .1, ESC); barra([x + 2.9, y - 4.1, z - .4], [x + 2.9, y - .9, z - .4], .1, ESC); barra([x, y - 5.6, z], [x - 1.8, y - 5.6, z], .1, ESC); barra([x - 1.8, y - 5.6, z], [x - 1.8, y - 2.8, z], .1, ESC); barra([x - 1.5, y - 8.8, z - .4], [x - 1.5, y - 7.4, z - .4], .9, FERR); }
        { const [x, z] = [21, 132], y = torre(x, z, 31, 2, 1.05, 2.1, a => a > .9); coroa(x, y - 3, z, 1.5, FERR); for (let k = 0; k < 6; k++) painel(x, y - 2, z, k * Math.PI / 3 + .1, 3, 3.6, k % 2 ? CLARO : 0xb9c1c6); barra([x + .4, y, z], [x + .4, y + 2.6, z], .5, CLARO); barra([x - 1, y, z], [x - 1, y + 5, z], .07, ESC); prato(x + 1.3, y - 3.4, z - 1.3, .55, Math.PI * .9); } // a de coroa larga
        { const [x, z] = [-36, 114], y = torre(x, z, 36, 1.9, .95, 2.1, a => a > .97); coroa(x, y, z, 2, FERR); [.3, 2.4, 4.5].forEach((a, k) => painel(x, y + .2, z, a, 2.2, 2.9, k ? 0x8d979d : CLARO)); barra([x, y, z], [x, y + 4.6, z], .09, ESC); [[.45, .9], [.5, 1.5]].forEach(([a]) => { const h9 = y - 36 * a; barra([x, h9, z], [x - 2.4, h9, z], .08, ESC); barra([x - 2.4, h9 - .5, z], [x - 2.4, h9 + .7, z], .08, ESC); }); } // a isolada, à direita
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat(0xffffff, { vertexColors: true, roughness: .7, side: THREE.DoubleSide })); o.castShadow = false; cena.add(o);
    }
    for (let i = 0; i < 6; i++) { const e = noEixo((.28 + i * .07) * .8), l = 5.9 + e.w, r = new THREE.Group(); r.add(tubo(.13, 9, mat(0x8b8f96), e.x - e.dz * l, e.y + 3.6 + ALTO_E * MURO_E(e.x) * ALTO_EX(e.x), e.z + e.dx * l)); cena.add(rigido(r)); } // postes por cima do muro

    function ondular(agora) {
        BANDEIRAS.forEach(({ o, base, f }) => {
            const p = o.geometry.attributes.position, t = agora / 1000;
            for (let i = 0; i < p.count; i++) {
                const x = base[i * 3], y = base[i * 3 + 1], k = x / 2.4, w = Math.sin(x * 2.5 - t * 5.2 + f + y * .35);
                p.setXYZ(i, x - k * .12 * (1 + w * .4), y - k * k * .24 + Math.sin(x * 2 - t * 4 + f) * .04 * k, w * .2 * k + Math.sin(t * 1.3 + f) * .16 * k * k);
            }
            p.needsUpdate = true;
            o.geometry.computeVertexNormals();
        });
    }

    const arvores = new THREE.Group();
    cena.add(arvores);
    { // as copas grandes são moitas de várias bolas, mais claras, em vez de uma pedra escura
        const tomC = new THREE.Color(), grandes = copas.filter(c => Array.isArray(c[3]) && c[3][0] > 1.75 && c[3][1] > 1.45), G9 = new Set(grandes), cheias = [];
        grandes.forEach(([x, y, z, [a, b], cor8, ry], n) => { for (let k = 0; k < (movel ? 3 : 5); k++) { const A = ry + k * 2.4, R = k ? a * .52 : 0, q = a * (k ? .5 + ((n + k * 3) % 4) * .05 : .66); tomC.set(cor8).offsetHSL(((n + k) % 5 - 2) * .008, .02, .055 + ((n * 3 + k) % 4) * .018); cheias.push([x + Math.cos(A) * R, y + b * (k ? -.12 + (k % 3) * .22 : .32), z + Math.sin(A) * R, [q, q * .8, q], tomC.getHex(), A]); } });
        arvores.add(repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { flatShading: true }), cheias)); copas.splice(0, copas.length, ...copas.filter(c => !G9.has(c))); }
    arvores.add(repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { flatShading: true }), copas),
        // não é zona de pinheiros: árvores de folha, de copa larga e irregular, em vários verdes
        ...(() => { const copa = [], pes = []; pinheiros.forEach(([x, y, z, [a]], n) => { const s = a / .8, pe = y - s * 2.3, V = [[0x4f7d34, 0x5f8f3c, 0x416b2e], [0x6b8f3a, 0x7a9c44, 0x587a30], [0x3f6a34, 0x4e7a40, 0x355a2c], [0x77883c, 0x8a9a48, 0x657833]][n % 4], f = 1 + (n % 5) * .09; pes.push([x, pe + s * .85, z, [1, s * 1.9, 1]]);
            for (let k = 0; k < 6; k++) { const A = k * 2.4 + n, R = k < 5 ? s * .55 : 0, q = s * (k < 5 ? .62 : .74) * (.88 + ((n * 7 + k * 3) % 5) * .06); copa.push([x + Math.cos(A) * R, pe + s * (k < 5 ? 1.75 + (k % 3) * .22 : 2.5) * f, z + Math.sin(A) * R, [q * 1.1, q * .85, q * 1.05], V[k % 3], A]); } });
            return [repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true }), copa), repetir(new THREE.CylinderGeometry(.1, .17, 1, 6), mat(0x6f5a48), pes)]; })(),
        repetir(new THREE.CylinderGeometry(.16, .22, 1, 5), mat(0x57402e), troncos));

    /* ---------- relvado e camadas por baixo ---------- */
    const MEIOC = 48.5, MEIOL = 32; // metade do comprimento e da largura: 64 m de largura; o comprimento real deve ser 100 m, mas entre a rede do edifício e o muro norte da maquete, com as balizas, só cabem 97
    const relva = pintar(2048, 1339, (c, w, h) => {
        c.fillStyle = '#5f7338';
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 150; i++) { // tom irregular do sintético
            const x = Math.random() * w, y = Math.random() * h, r = 60 + Math.random() * 190, g = c.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, i % 2 ? 'rgba(122,140,72,.16)' : 'rgba(46,60,30,.15)'); g.addColorStop(1, 'rgba(0,0,0,0)');
            c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
        }
        for (let i = 0; i < 34000; i++) { c.fillStyle = `rgba(${i % 2 ? '235,240,190' : '15,25,5'},.07)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 4); }
        const e = w / 104, X = m => w / 2 + m * e, Y = m => h / 2 + m * e;
        c.strokeStyle = c.fillStyle = 'rgba(255,255,255,.92)';
        c.lineWidth = .16 * e;
        const r = (x, y, a, b) => c.strokeRect(X(x), Y(y), a * e, b * e);
        const arco = (x, y, raio, a, b) => { c.beginPath(); c.arc(X(x), Y(y), raio * e, a, b); c.stroke(); };
        r(-MEIOC, -MEIOL, MEIOC * 2, MEIOL * 2);
        c.beginPath(); c.moveTo(X(0), Y(-MEIOL)); c.lineTo(X(0), Y(MEIOL)); c.stroke();
        arco(0, 0, 9.15, 0, 7);
        [-1, 1].forEach(s => {
            r(s < 0 ? -MEIOC : MEIOC - 16.5, -20.15, 16.5, 40.3);
            r(s < 0 ? -MEIOC : MEIOC - 5.5, -9.16, 5.5, 18.32);
            const a = Math.acos(5.5 / 9.15);
            arco(s * (MEIOC - 11), 0, 9.15, (s < 0 ? 0 : Math.PI) - a, (s < 0 ? 0 : Math.PI) + a);
            c.beginPath(); c.arc(X(s * (MEIOC - 11)), Y(0), .25 * e, 0, 7); c.fill();
            [-1, 1].forEach(t => arco(s * MEIOC, t * MEIOL, 1, Math.atan2(-t, -s) - Math.PI / 4, Math.atan2(-t, -s) + Math.PI / 4));
        });
        c.beginPath(); c.arc(X(0), Y(0), .25 * e, 0, 7); c.fill();
    });
    const camadas = new THREE.Group();
    const VARANDIM = -34.98, RELVA_P = -34, VALETA = .2; // o varandim passa por trás dos postes de luz; do varandim ao relvado é metade do que vai da bancada ao varandim
    const REDE = -50.7, DEGRAU = -53.75, QUAD = (REDE - DEGRAU) / 2, LADO = QUAD * (PX[1] + PX[2]) / PX[1], QUEDA = .1, SULCO = REDE + .27; // LADO: lado dos quadrados já no tamanho final; QUEDA: o que o passeio desce até à valeta; SULCO: onde começa o relvado, depois da valeta. passeio dos balneários: da parede ao DEGRAU é liso; daí à REDE é mais alto e tem quadrados
    const placa = (m, alto) => {
        const g = new THREE.BoxGeometry(52 - SULCO, alto, 34 - RELVA_P).translate((52 + SULCO) / 2, 0, (34 + RELVA_P) / 2), u = g.attributes.uv, v = g.attributes.position;
        for (let i = 8; i < 12; i++) u.setXY(i, (v.getX(i) + 52) / 104, (34 - v.getZ(i)) / 68); // o desenho do campo fica no mesmo sítio
        const o = new THREE.Mesh(g, m); o.receiveShadow = o.castShadow = true; return o;
    };
    const beira = mat(0x3f5127);
    const sintetico = placa([beira, beira, mat(0xffffff, { map: relva, roughness: .95 }), beira, beira, beira], .5);
    const areia = placa(mat(0x8d7a5f), .7), brita = placa(mat(0x6d6a68, { flatShading: true }), 1), fundo = placa(mat(0x4a3a30), .8);
    const rega = new THREE.Group(), drenagem = new THREE.Group();
    const pvc = mat(0x3fb2ea, { roughness: .4, emissive: 0x0a5e8c, emissiveIntensity: .5 }), dreno = mat(0xe08a3c, { roughness: .5, emissive: 0x6e3208, emissiveIntensity: .45 });
    const cano = (m, grupo, x1, z1, x2, z2, r = .28) => {
        const d = Math.hypot(x2 - x1, z2 - z1), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 8), m);
        o.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
        o.rotation.set(Math.PI / 2, 0, -Math.atan2(x2 - x1, z2 - z1), 'YXZ');
        o.rotation.set(0, Math.atan2(x2 - x1, z2 - z1), 0);
        o.geometry.rotateX(Math.PI / 2);
        o.castShadow = true;
        grupo.add(o);
    };
    const ASPERSORES = [];
    [-33, 33].forEach(z => cano(pvc, rega, -50.5, z, 50.5, z));
    [-50.5, -17, 17, 50.5].forEach(x => { cano(pvc, rega, x, -33, x, 33); [-33, 0, 33].forEach(z => { if (z || Math.abs(x) > 20) ASPERSORES.push([x, z]); }); });
    ASPERSORES.forEach(([x, z]) => rega.add(tubo(.5, 1.2, pvc, x, .5, z)));
    const RAMAIS = [];
    cano(dreno, drenagem, 0, -33, 0, 33.5, .55);
    for (let z = -32; z <= 26; z += 7.2) [-1, 1].forEach(s => { cano(dreno, drenagem, s * 50.5, z - 1, 0, z + 6.5); RAMAIS.push([s * 50.5, z - 1, 0, z + 6.5]); });
    camadas.add(fundo, drenagem, brita, areia, rega, sintetico);
    cena.add(camadas);
    const gotas = new THREE.InstancedMesh(new THREE.SphereGeometry(.42, 6, 5), new THREE.MeshBasicMaterial({ color: 0xbfe9ff }), RAMAIS.length * 5 + 10);
    gotas.frustumCulled = false;
    drenagem.add(gotas);
    const NJ = 18, jato = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(ASPERSORES.length * NJ * 3), 3));
    const aguas = new THREE.Points(jato, new THREE.PointsMaterial({ color: 0xd6f2ff, size: movel ? .55 : .42, transparent: true, opacity: 0, depthWrite: false }));
    aguas.frustumCulled = false;
    rega.add(aguas);

    // balizas com rede
    const ferro = mat(0xf4f6fa, { roughness: .5 });
    const redes = [], balizas = new THREE.Group();
    [-1, 1].forEach(s => {
        const x = s * MEIOC;
        // postes e trave cortados a 45 graus, para a esquina fechar certinha
        const perfil = (h, corta) => { const g = new THREE.CylinderGeometry(.07, .07, h, 20, 1, true), p = g.attributes.position; for (let n = 0; n < p.count; n++) p.setY(n, corta(p.getX(n), p.getY(n), p.getZ(n))); g.computeBoundingSphere(); const o = new THREE.Mesh(g, ferro); o.castShadow = true; return o; };
        [-1, 1].forEach(k => { const o = perfil(2.44, (a, y, c) => y > 0 ? 1.22 + k * c : -1.22); o.position.set(x, 1.22, k * 3.66); balizas.add(o); });
        const t = perfil(7.32, (a, y, c) => Math.sign(y) * (3.66 - c)); t.rotation.x = Math.PI / 2; t.position.set(x, 2.44, 0); balizas.add(t); // deitada: o c de cada ponto passa a ser a altura, ao contrário
        for (let i = 0; i <= 18; i++) { const z = -3.66 + i * 7.32 / 18; redes.push(x, 2.44, z, x + s * .9, 2.44, z, x + s * .9, 2.44, z, x + s * 2, 0, z); }
        [-3.66, 3.66].forEach(z => { // laterais da rede, com o ferro que a segura atrás
            for (let d = 0; d <= 2.001; d += .25) redes.push(x + s * d, 0, z, x + s * d, d <= .9 ? 2.44 : 2.44 * (2 - d) / 1.1, z);
            for (let y = 0; y < 2.44; y += .305) redes.push(x, y, z, x + s * (2 - 1.1 * y / 2.44), y, z);
            const atras = tubo(.03, Math.hypot(1.1, 2.44), ferro, x + s * 1.45, 1.22, z), cima = tubo(.03, .9, ferro, x + s * .45, 2.44, z), chaoF = tubo(.03, 2, ferro, x + s, .03, z);
            atras.rotation.z = s * Math.atan2(1.1, 2.44); cima.rotation.z = chaoF.rotation.z = Math.PI / 2;
            balizas.add(atras, cima, chaoF); [[.9, 2.44], [2, .03]].forEach(([d, y]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(.031, 10, 8), ferro); b.position.set(x + s * d, y, z); balizas.add(b); });
        });
        const fundoF = tubo(.03, 7.32, ferro, x + s * 2, .03, 0); fundoF.rotation.x = Math.PI / 2; balizas.add(fundoF);
        for (let i = 0; i <= 6; i++) { const k = i / 6; redes.push(x + s * mistura(.9, 2, k), 2.44 * (1 - k), -3.66, x + s * mistura(.9, 2, k), 2.44 * (1 - k), 3.66); }
    });
    balizas.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(redes, 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .35 })));
    balizas.position.y = .25;
    sintetico.add(balizas);

    /* bandeiras nos mastros: Madeira, Santa Cruz, Caniço e Canicense, pela ordem de MASTROS, a ondular */
    const BANDEIRAS = [];
    {
        const gomos = (c, a, b, u, v) => [[0, 0, .5, 0, u], [.5, 0, 1, 0, v], [1, 0, 1, .5, u], [1, .5, 1, 1, v], [1, 1, .5, 1, u], [.5, 1, 0, 1, v], [0, 1, 0, .5, u], [0, .5, 0, 0, v]].forEach(([x1, y1, x2, y2, cor3]) => { c.fillStyle = cor3; c.beginPath(); c.moveTo(a / 2, b / 2); c.lineTo(x1 * a, y1 * b); c.lineTo(x2 * a, y2 * b); c.fill(); });
        // escudo português com coroa mural de cinco torres e listel
        const armas = (c, a, b, campo, nome, dentro) => {
            const x = a / 2, w = a * .125, t = b * .33, f = b * .75;
            c.strokeStyle = '#14171c'; c.lineWidth = a * .004;
            c.fillStyle = '#d9dcdf';
            for (let i = -2; i <= 2; i++) { const X = x + i * w * .5, Y = t - b * .115 + Math.abs(i) * b * .012; c.fillRect(X - w * .17, Y, w * .34, b * .1); c.strokeRect(X - w * .17, Y, w * .34, b * .1); c.fillStyle = '#14171c'; c.fillRect(X - w * .05, Y + b * .05, w * .1, b * .05); c.fillStyle = '#d9dcdf'; }
            c.fillRect(x - w * 1.05, t - b * .045, w * 2.1, b * .04); c.strokeRect(x - w * 1.05, t - b * .045, w * 2.1, b * .04);
            c.lineWidth = b * .085; c.strokeStyle = '#14171c'; c.beginPath(); c.arc(x, f - b * .17, a * .17, Math.PI * .08, Math.PI * .92); c.stroke();
            c.lineWidth = b * .074; c.strokeStyle = '#ffffff'; c.stroke();
            c.fillStyle = '#14171c'; c.font = `${Math.round(b * .05)}px Gilroy-Bold, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
            [...nome].forEach((l, i) => { const A = Math.PI * .5 - (i - (nome.length - 1) / 2) * (nome.length > 12 ? .118 : .17); c.save(); c.translate(x + Math.cos(A) * a * .17, f - b * .17 + Math.sin(A) * a * .17); c.rotate(A - Math.PI / 2); c.fillText(l, 0, 0); c.restore(); });
            c.beginPath(); c.moveTo(x - w, t); c.lineTo(x + w, t); c.lineTo(x + w, f - w); c.quadraticCurveTo(x + w, f, x, f); c.quadraticCurveTo(x - w, f, x - w, f - w); c.closePath();
            c.fillStyle = campo; c.fill(); c.lineWidth = a * .006; c.strokeStyle = '#f4f5f6'; c.stroke(); c.lineWidth = a * .003; c.strokeStyle = '#14171c'; c.stroke();
            dentro(c, x, t, w, f - t);
        };
        const roda = (c, x, y, r, cor3) => { c.fillStyle = cor3; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
        const PANOS = [
            (c, a, b, t) => { // clube: a bandeira oficial, em images/estadio/bandeira.webp
                c.fillStyle = '#62b2ec'; c.fillRect(0, 0, a, b);
                const i = new Image(); i.onload = () => { t().image.getContext('2d').drawImage(i, 0, 0, a, b); t().needsUpdate = true; sujo = true; }; i.src = 'images/estadio/bandeira.webp';
            },
            (c, a, b) => { // Caniço: gomos amarelos e azuis; cinco bonecos de massa e dois ramos de caniço, em ouro
                gomos(c, a, b, '#f7d417', '#1a45b8');
                armas(c, a, b, '#1a45b8', 'CANIÇO-SANTA CRUZ', (k, x, t, w, h) => {
                    [[0, .16], [-.5, .33], [0, .33], [.5, .33], [0, .5]].forEach(([u, v]) => { const X = x + u * w, Y = t + v * h; roda(k, X, Y - h * .035, w * .085, '#f4c531'); k.fillRect(X - w * .13, Y - h * .01, w * .26, h * .07); k.fillStyle = '#c3202b'; k.fillRect(X - w * .13, Y + h * .012, w * .26, h * .012); });
                    k.strokeStyle = '#f4c531'; k.lineWidth = w * .06;
                    [-1, 1].forEach(d => { k.beginPath(); k.moveTo(x - d * w * .25, t + h * .86); k.quadraticCurveTo(x + d * w * .3, t + h * .84, x + d * w * .58, t + h * .6); k.stroke(); for (let n = 0; n < 4; n++) roda(k, x + d * w * (.34 + n * .08), t + h * (.76 - n * .05), w * .075, '#f4c531'); });
                });
            },
            (c, a, b) => { // Santa Cruz: gomos brancos e verdes; cruzeiro de prata entre dois cachos de uvas
                gomos(c, a, b, '#ffffff', '#12913a');
                armas(c, a, b, '#12913a', 'SANTA CRUZ', (k, x, t, w, h) => {
                    k.fillStyle = '#e9ecef'; k.fillRect(x - w * .06, t + h * .3, w * .12, h * .42); k.fillRect(x - w * .035, t + h * .08, w * .07, h * .2); k.fillRect(x - w * .14, t + h * .13, w * .28, h * .035); k.fillRect(x - w * .11, t + h * .28, w * .22, h * .03);
                    [.3, .42, .54].forEach((q, i) => k.fillRect(x - w * q, t + h * (.72 + i * .035), w * q * 2, h * .036));
                    [-1, 1].forEach(d => { const X = x + d * w * .56, Y = t + h * .2; [[0, -.06], [-.17, 0], [.17, 0], [-.1, .09], [.1, .09]].forEach(([u, v]) => roda(k, X + u * w, Y + v * h, w * .15, '#f2c62e')); [[-.09, 0], [.09, 0], [0, .035], [-.05, .07], [.05, .07], [0, .11]].forEach(([u, v]) => roda(k, X + u * w, Y + v * h, w * .075, '#5a2c82')); });
                });
            },
            (c, a, b) => { // Madeira: azul, ouro e azul, com a Cruz da Ordem de Cristo
                c.fillStyle = '#0f3fa6'; c.fillRect(0, 0, a, b); c.fillStyle = '#fbd116'; c.fillRect(a / 3, 0, a / 3, b);
                const x = a / 2, y = b / 2, L = b * .25, g = b * .06, G = b * .115;
                const braco = (m, n, l, cor3) => { c.fillStyle = cor3; for (let i = 0; i < 4; i++) { c.save(); c.translate(x, y); c.rotate(i * Math.PI / 2); c.beginPath(); c.moveTo(-m, 0); c.lineTo(-m, -l * .62); c.lineTo(-n, -l); c.lineTo(n, -l); c.lineTo(m, -l * .62); c.lineTo(m, 0); c.fill(); c.restore(); } };
                braco(g, G, L, '#d3202c'); c.fillStyle = '#ffffff'; c.fillRect(x - b * .02, y - L * .74, b * .04, L * 1.48); c.fillRect(x - L * .74, y - b * .02, L * 1.48, b * .04);
            },
            (c, a, b, t) => { // bandeirola de canto: só o brasão, grande
                c.fillStyle = '#62b2ec'; c.fillRect(0, 0, a, b);
                const i = new Image(); i.onload = () => { const h = b * .94, w = h * i.naturalWidth / i.naturalHeight; t().image.getContext('2d').drawImage(i, (a - w) / 2, (b - h) / 2, w, h); t().needsUpdate = true; sujo = true; }; i.src = 'images/loja/brasao.webp';
            }
        ];
        // pano que ondula, legível dos dois lados
        const pano = (i, larg, alt) => {
            let t = null;
            t = pintar(larg, alt, (c, a, b) => PANOS[i](c, a, b, () => t));
            const m = { map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .2, roughness: .85 };
            return [new THREE.MeshStandardMaterial(m), new THREE.MeshStandardMaterial({ ...m, side: THREE.BackSide })];
        };
        const icar = (onde, [frente, tras], x, y, z, tam, f) => {
            const g = new THREE.PlaneGeometry(2.4, 1.6, 14, 6).translate(1.2, 0, 0), o = new THREE.Mesh(g, frente);
            const g2 = new THREE.BufferGeometry(), uv = g.attributes.uv.clone();
            for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
            g2.setAttribute('position', g.attributes.position).setAttribute('normal', g.attributes.normal).setAttribute('uv', uv).setIndex(g.index);
            o.add(new THREE.Mesh(g2, tras));
            o.position.set(x, y, z); o.rotation.y = -Math.PI / 2 - .06; // o vento puxa-as para o lado do relvado
            o.scale.setScalar(tam);
            o.castShadow = true;
            onde.add(onde === cena ? rigido(o) : o);
            BANDEIRAS.push({ o, base: Float32Array.from(g.attributes.position.array), f });
        };
        MASTROS.forEach(([x, y, z], i) => {
            const n = MASTROS.length - 1 - i; icar(cena, pano(n, n ? 384 : 768, n ? 256 : 512), x, y - .35, z, .66, i * 1.3); // mais pequenas, para não se taparem com os mastros juntos
            cena.add(rigido(caixa(.16, .16, .16, mat(0xd9b84a, { metalness: .5, roughness: .4 }), x, 10.28, z))); // a tampa assenta no cimo do mastro (que acaba a 10,2 m)
        });
        // bandeirolas de canto, com a bandeira do clube
        const canto = pano(4, 384, 256);
        [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b], i) => {
            const x = a * MEIOC, z = b * MEIOL;
            sintetico.add(tubo(.055, 1.8, mat(0xf4f6fa, { roughness: .5 }), x, 1.15, z));
            icar(sintetico, canto, x, 1.78, z, .3, 2 + i * 1.7);
        });
    }

    /* ---------- jogo a decorrer ---------- */
    const jogo = new THREE.Group(), EQUIPA = 11, camisolas = [];
    const TATICA = [[-45.6, 0], [-34, -20], [-37, -7], [-37, 7], [-34, 20], [-20, -13], [-23, 0], [-20, 13], [-4, -19], [-2, 1], [-4, 18]];
    for (let i = 0; i < EQUIPA * 2; i++) camisolas.push([0, 0, 0, 1, i === 0 ? 0x35b04a : i === EQUIPA ? 0xf3d02f : i < EQUIPA ? 0x1f3f9e : 0xf28a1d]);
    const corpos = repetir(new THREE.CapsuleGeometry(.33, .42, 3, 10), mat(0xffffff, { roughness: .6 }), camisolas);
    const pernas = repetir(new THREE.BoxGeometry(.46, .85, .3), mat(0xffffff, { roughness: .7 }), camisolas.map((_, i) => [0, 0, 0, 1, i < EQUIPA ? 0x16306e : 0x23262f]));
    const cabecas = repetir(new THREE.SphereGeometry(.24, 8, 6), mat(0x9a6a4c), camisolas.map(() => [0, 0, 0]));
    const manchas = repetir(new THREE.CircleGeometry(.75, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), camisolas.map(() => [0, 0, 0]));
    const bola = new THREE.Mesh(new THREE.SphereGeometry(.32, 12, 10), mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: .25 }));
    [corpos, pernas, cabecas, manchas, bola].forEach(o => { o.castShadow = false; o.frustumCulled = false; jogo.add(o); });
    jogo.position.y = .25;
    sintetico.add(jogo);
    const LANCES = [[-12, 4], [4, -16], [21, -21], [33, -4], [22, 12], [6, 19], [-9, 8], [-26, 17], [-33, -3], [-18, -19], [-2, -6], [13, 5]];
    const bolaEm = t => { const i = Math.floor(t), f = t - i, a = LANCES[i % LANCES.length], b = LANCES[(i + 1) % LANCES.length], k = limita(f * 1.9); return [mistura(a[0], b[0], suave(k)), Math.sin(k * Math.PI) * (i % 3 ? .5 : 5), mistura(a[1], b[1], suave(k))]; };

    /* ---------- bancada: três corpos, o do meio com segundo patamar ----------
       Em baixo começa ao nível do relvado. Atrás da última fila só passa uma pessoa.
       Em cima há uma passagem larga de ponta a ponta, quatro filas e as escadas encostadas à cabine. */
    let cimentoP = null; // o cimento da rampa e da esplanada do bar, para os passeios das bancadas: sem o desenho se repetir ao longo dos noventa metros
    const lisoB = [BETAO, 0xc4c1b9].map(c => { const m = mat(c, { roughness: 1 }).clone(); m.userData = { cimentoP: true }; return m; }), esperaP = [], passeioP = (o, tom = 0) => { // em metros, para não esticar; tom: 0 normal, 1 mais escuro (junto às portas), 2 mais claro; 3 e 4 = liso, sem padrão, normal e claro (as bancadas)
        const g = o.geometry, P = g.attributes.position; if (!g.attributes.normal) g.computeVertexNormals(); const N = g.attributes.normal, u = new Float32Array(P.count * 2), v = new THREE.Vector3(), n = new THREE.Vector3(); o.updateMatrix(); const M3 = new THREE.Matrix3().getNormalMatrix(o.matrix);
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrix); n.fromBufferAttribute(N, i).applyMatrix3(M3); const lado = Math.abs(n.x) > .8; u[i * 2] = (lado ? v.z : empurra(v.x)) / 1.6; u[i * 2 + 1] = (lado ? v.y : v.z + v.y) / 1.6; }
        g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); if (tom > 2) o.material = lisoB[tom - 3]; else if (cimentoP) o.material = [cimentoP, cimentoP.userData.escuro, cimentoP.userData.claro][tom]; else esperaP.push([o, tom]); return o; };
    const fundeP = raiz => { // as peças de cimento numa malha só, para ser leve no telemóvel
        const por = new Map(); raiz.updateMatrixWorld(true); raiz.children.forEach(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.vivo && !o.children.length && o.visible && o.material.userData?.cimentoP) (por.get(o.material) || por.set(o.material, []).get(o.material)).push(o); });
        por.forEach((lista, m) => { if (lista.length < 2) return; const p = [], n = [], u = [], v = new THREE.Vector3(), M3 = new THREE.Matrix3(); lista.forEach(o => { o.updateMatrix(); M3.getNormalMatrix(o.matrix); const g = o.geometry, { position: P, normal: N, uv: U } = g.attributes, I = g.index, c = I ? I.count : P.count; for (let k = 0; k < c; k++) { const i = I ? I.getX(k) : k; v.fromBufferAttribute(P, i).applyMatrix4(o.matrix); p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(M3).normalize(); n.push(v.x, v.y, v.z); u.push(U.getX(i), U.getY(i)); } o.removeFromParent(); g.dispose(); });
            const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)), m); o.castShadow = o.receiveShadow = true; raiz.add(o); }); };
    const FRENTE = -38.8, betao = mat(BETAO), bancada = new THREE.Group(), cobertura = new THREE.Group();
    // a norte a bancada vai até ao muro azul; a pala acaba antes (PALA2)
    const X1 = -40.6, X2 = 52.01 /* a parede do topo norte fica à face do muro azul */, PALA2 = 44, COMP = X2 - X1, PASSO_C = .51 /* de banco a banco: 47 cm de banco e 4 cm de intervalo, igual em todas as bancadas */, ESC_C = .74 /* cada uma das quatro escadas de cima */, MEIO1 = -20.4, MEIO2 = MEIO1 + 2 * (41 * PASSO_C + 2 * ESC_C + .12); // contagem confirmada no local: Central com 41 + 41 por fila em baixo e 34 + 14 + 34 em cima; Sector Norte com 50; azuis do lado sul com 35
    const PASSAGEM = 1.4, CX = (MEIO1 + MEIO2) / 2, MEIA_C = (CX - MEIO1 - 41 * PASSO_C) / 2 /* na Central, em baixo, são 41 + 41 por fila: o que sobra é para as escadas */, CL = 14 * PASSO_C /* a cabine tem a largura dos 14 bancos da frente */; // passagem de cima, da largura das escadas das pontas; centro e comprimento da cabine: fica à frente dos dois pilares do meio e passa 40 cm para lá de cada um
    const FILAS = [], medidas = {}, perfil = alto => {
        const f = new THREE.Shape();
        let u = 0, v = .12;
        f.moveTo(0, 0);
        f.lineTo(0, v);
        for (let i = 0; i < 9; i++) { if (alto) FILAS.push([u + .42, v, 0, i]); u += .8; f.lineTo(u, v); if (i < 8) { v += .43; f.lineTo(u, v); } }
        u += .7; f.lineTo(u, v); // só o suficiente para uma pessoa
        if (alto) {
            medidas.muro = u; medidas.baixo = v;
            v += 1.7; f.lineTo(u, v);
            medidas.nivel = v;
            u += PASSAGEM; f.lineTo(u, v);
            for (let i = 0; i < 4; i++) { FILAS.push([u + .42, v, 1, i]); u += .8; f.lineTo(u, v); v += .44; f.lineTo(u, v); }
            u += 1.71; // passeio de cima, até à parede, que corre pelo meio dos pilares
        } else u += 1.76; // passeio a seguir à escada que desce do patamar dos sócios
        f.lineTo(u, v);
        f.lineTo(u, 0);
        return [f, u, v];
    };
    const [perfilMeio, FUNDO, TOPO] = perfil(true), [perfilPonta, FUNDO2, TOPO2] = perfil(false), NIVEL = medidas.nivel;
    [[perfilMeio, MEIO1, MEIO2], [perfilPonta, X1, MEIO1], [perfilPonta, MEIO2, X2]].forEach(([f, a, b]) => {
        const corpo = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: b - a, bevelEnabled: false }), betao);
        corpo.rotation.y = Math.PI / 2; // perfil para trás, comprimento em x
        corpo.position.set(a, 0, FRENTE);
        corpo.castShadow = corpo.receiveShadow = true;
        bancada.add(passeioP(corpo, 3));
    });
    const FUNDO_P = 38.5;
    { // terraço de cimento ao nível do relvado, entre a bancada e o edifício
        const cimento = mat(0xc9bda9, { roughness: 1 }), laje = (pts, topo, m) => {
            const o = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(...q))), { depth: topo - BAIXO + .3, bevelEnabled: false }).rotateX(-Math.PI / 2), m);
            o.position.y = BAIXO - .3;
            o.receiveShadow = o.castShadow = true;
            bancada.add(passeioP(o));
        };
        // o terraço vai mesmo até ao murete da estrada, sem buracos junto aos mastros
        const bordaT = []; for (let X = DEGRAU; X < X1 + .9; X += .9) { let m = null; for (let x = X - 4; x < X + .5; x += .04) { const e = BERMA(x); if (!m || Math.abs(e.x - X) < Math.abs(m.x - X)) m = e; } bordaT.push([X, -m.z - .02]); }
        const bordaEm = x => { const i = Math.min(bordaT.length - 2, Math.max(0, Math.floor((x - DEGRAU) / .9))), [a, c] = bordaT[i], [b, d] = bordaT[i + 1]; return mistura(c, d, (x - a) / (b - a)); };
        laje([[X1, -VARANDIM], [X1, bordaEm(X1)], ...bordaT.filter(q => q[0] < X1 - .05 && q[0] > -48.4).reverse(), [-48.5, bordaEm(-48.5)], [-48.5, 37.2], [DEGRAU, 37.2], [DEGRAU, 29.6], [REDE, 29.6], [REDE, -VARANDIM]], .2, cimento);
        { // a parte com caimento, até ao murete e à entrada da rampa
            const v = [], ind = [], NX = 16, NZ = 14; for (let i = 0; i <= NX; i++) for (let k = 0; k <= NZ; k++) { const x = mistura(DEGRAU - .02, -48.49, i / NX), z = mistura(-37, -bordaEm(Math.max(DEGRAU, x)) - .03, k / NZ); v.push(x, pisoT(x, z) + .004, z); if (i && k) { const a = i * (NZ + 1) + k, b = a - NZ - 1; ind.push(b - 1, a - 1, b, b, a - 1, a); } }
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ind); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat(0xc9bda9, { roughness: 1, side: THREE.DoubleSide })); o.receiveShadow = true; bancada.add(passeioP(o));
            bancada.add(prisma(Array.from({ length: NX + 1 }, (_, i) => { const x = mistura(DEGRAU - .02, -48.3, i / NX), z = -bordaEm(Math.max(DEGRAU, x)) + .02; return [x, z, -2.6, pisoT(x, z) - .01]; }), .12, mat(0xaaa294, { roughness: 1 }))); // por baixo do murete, até à estrada
        }
        bancada.add(passeioP(caixa(3.2, 8.6, 65, mat(0x968d7f, { roughness: 1 }), -53.6, -4.2, -1.8), 1)); // faixa lisa, junto à parede das cabines, mais escura do que o passeio dos quadrados
        const rampaQ = caixa(REDE - DEGRAU, 1.4, FUNDO_P + 29.7, cimento, (REDE + DEGRAU) / 2, -.5, (FUNDO_P - 29.7) / 2); { const v = rampaQ.geometry.attributes.position; for (let i = 0; i < v.count; i++) if (v.getY(i) > 0 && v.getX(i) > 0) v.setY(i, v.getY(i) - QUEDA); rampaQ.geometry.computeVertexNormals(); } // ligeira inclinação para a valeta
        bancada.add(passeioP(rampaQ), passeioP(caixa(.05, .1, FUNDO_P + 29.6, mat(0x8f8676, { roughness: 1 }), DEGRAU - .02, .15, (FUNDO_P - 29.6) / 2), 1)); // zona dos quadrados, um degrau acima
        const juntas = [], cal0 = mat(0xf3f4f6), azul0 = mat(0x3a62b0, { roughness: .6 });
        jardim.add(caixa(DEGRAU + 55.3, 1.6, .2, cal0, (DEGRAU - 55.3) / 2, .85, -29.75), caixa(DEGRAU + 55.33, 1.05, .23, azul0, (DEGRAU - 55.3) / 2, .57, -29.75), caixa(DEGRAU + 55.3, .06, .28, cimento, (DEGRAU - 55.3) / 2, 1.67, -29.75)); // muro que fecha o passeio liso dos balneários
        const orla = x => -bordaEm(x) + .15, YJ = .212;
        // tudo em quadrados: o passeio estica entre o DEGRAU e a REDE, por isso aí bastam duas filas
        { const x = DEGRAU + QUAD; juntas.push(x, YJ - QUEDA / 2, FUNDO_P, x, YJ - QUEDA / 2, -29.7, x, YJ, -29.7, x, YJ, orla(x)); } for (let x = REDE; x < X1; x += LADO) juntas.push(x, YJ, VARANDIM, x, YJ, orla(x));
        for (let z = -29.7 - LADO * 7; z < FUNDO_P; z += LADO) { if (z < VARANDIM) { let x = DEGRAU + .3; /* as juntas param antes da grelha */ while (orla(x) > z && x < X1) x += .1; if (x < X1) juntas.push(x, YJ, z, X1 - .05, YJ, z); } else juntas.push(DEGRAU, YJ, z, REDE, z < -29.75 ? YJ : YJ - QUEDA, z); }
        { const J = []; for (let i = 0; i < juntas.length; i += 6) { const A = juntas.slice(i, i + 3), B = juntas.slice(i + 3, i + 6), N = Math.min(A[2], B[2]) < -37.2 && Math.min(A[0], B[0]) < -48.5 ? Math.max(1, Math.ceil(Math.hypot(A[0] - B[0], A[2] - B[2]) / .7)) : 1; for (let k = 0; k < N; k++) [k / N, (k + 1) / N].forEach(t => { const x = mistura(A[0], B[0], t), z = mistura(A[2], B[2], t); J.push(x, mistura(A[1], B[1], t) + pisoT(x, z) - .2, z); }); } juntas.length = 0; J.forEach(q => juntas.push(q)); } // as juntas acompanham o caimento
        { for (let i = 0; i < juntas.length; i += 3) juntas[i] = empurra(juntas[i]); const mJ = new THREE.LineBasicMaterial({ color: 0x6e675b }); mJ.defines = { RIGIDO: '', DIREITO: '' }; /* já nas posições finais: o alargamento do edifício não as entorta */ bancada.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(juntas, 3)), mJ)); }
        [1.1, .6].forEach(h => bancada.add(tuboDe([REDE, h, VARANDIM], [REDE, h, -32], h > 1 ? .04 : .032, ferro)));

        /* Bar do Campo: entra-se pela porta da estrada e desce-se em rampa, ao lado do edifício, até ao piso 2 */
        const chaoBar = mat(0xb3aea5, { roughness: 1 }), NB = -PISO, BZ = -37.6;
        // do terraço até à porta do bar é rampa seguida, com a inclinação da estrada; a soleira, entre os postes, acompanha-a
        const naBeira = X => { let m = null; for (let x = X - 4; x < X + .5; x += .04) { const e = BERMA(x); if (!m || Math.abs(e.x - X) < Math.abs(m.x - X)) m = e; } return m; };
        // a passagem do terraço para o bar é estreita: a vedação a seguir à porta tem um terço do que tinha, a porta também é mais estreita, e o jardim cresce o que sobra
        const RUA9 = (() => { const X = empurra(DEGRAU - .1); let m = null; for (let x = DEGRAU - 4.1; x < DEGRAU + 2.9; x += .03) { const e = BERMA(x); if (!m || Math.abs(e.X - X) < Math.abs(m.X - X)) m = e; } return m.z; })(), PORTA9 = 1.25, ZVED = RUA9 + (-43.88 - RUA9) / 3 + PORTA9 + .08, DV = -41.9 - ZVED, DJ = DV - .5 /* a passagem tem mais 50 cm do que a porta e o bocado de vedação juntos: só o jardim recua */; // DJ: quanto o jardim avança para a rua
        /* o piso da rampa do bar, numa descida só: de cada lado uma reta, da porta até nivelar à entrada do bar; nada de bicos nem de quebras pelo caminho */
        const Z_ESQ = -40.6 - DJ, INCL = .18, nivela = y => { const f = NB + .03, d = y - f, c = .12; return d > c ? y : d < -c ? f : f + (d + c) ** 2 / (4 * c); }, hE = z => nivela(-.74 - INCL * (z - Z_ESQ)) /* junto ao muro azul */, hD = z => nivela(MB.y0 - INCL * (z - MB.z0)) /* junto ao murete */;
        const pisoBar = (x, z) => mistura(hE(z), hD(z), limita((-58.6 - x) / (-58.6 - xMB(z))));
        const chaoRampa = (() => { // cimento rugoso, com grão e manchas leves de uso, sem riscas
            const m = mat(0xffffff, { roughness: 1, side: THREE.DoubleSide }); m.map = pintar(512, 512, (c, a, b) => { let n9 = 11; const R = () => (n9 = (n9 * 16807) % 2147483647) / 2147483647; c.fillStyle = '#b3aea5'; c.fillRect(0, 0, a, b);
                for (let n = 0; n < 26; n++) { const x = R() * a, y = R() * b, r = 40 + R() * 90, esc = R() < .5; [-a, 0, a].forEach(dx => [-b, 0, b].forEach(dy => { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); g.addColorStop(0, esc ? 'rgba(92,86,78,.12)' : 'rgba(222,217,206,.14)'); g.addColorStop(1, 'rgba(128,128,128,0)'); c.fillStyle = g; c.fillRect(0, 0, a, b); })); }
                for (let n = 0; n < 9000; n++) { const v = R(); c.fillStyle = v < .5 ? 'rgba(74,69,62,.4)' : v < .8 ? 'rgba(232,227,216,.42)' : 'rgba(128,112,92,.4)'; const t = 1 + R() * 1.8; c.fillRect(R() * a, R() * b, t, t); } });
            m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.anisotropy = 8; return m; })();
        const comUV = (g, v) => { const u = []; for (let i = 0; i < v.length; i += 3) u.push(v[i] / 1.6, -v[i + 2] / 1.6); return g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); };
        const XT = DEGRAU, XG = naBeira(-60.1), yRampa = x => x > -60.1 ? mistura(.205 - CAI - .17, XG.y + .64, limita((XT - x) / (XT + 60.1))) : naBeira(x).y + .64; // a rampa que vem do pátio e a da porta da rua encontram-se à mesma altura: sem degrau, sempre a descer
        {
            const XF = -62.05, NZ9 = 8, dentro = x => x > -58.6 ? mistura(-42, -40.6, (XT - x) / (XT + 58.6)) - DJ : -40.64, xs9 = [...Array.from({ length: 24 }, (_, i) => mistura(XT, -58.599, i / 23)), ...Array.from({ length: 18 }, (_, i) => mistura(-58.601, XF, i / 17))];
            const cai9 = yRampa(-58.6) + .74; // na esquina do jardim já desceu isto, aos poucos, desde a porta do pátio
            const v = [], ind = [], vS = []; xs9.forEach((x, k) => { const e = naBeira(x), y = yRampa(x), zb = dentro(x), xb = x > -58.6 ? x : mistura(-58.6, xMB(-40.65), (x + 58.6) / (XF + 58.6)), yb = y - cai9 * limita((XT - x) / (XT + 58.6)), tc = (Z_ESQ - e.z) / (zb - e.z);
                for (let m = 0; m <= NZ9; m++) { const fora = x > -58.6, t = fora ? m / NZ9 : m <= NZ9 / 2 ? tc * m * 2 / NZ9 : mistura(tc, 1, m * 2 / NZ9 - 1), X = mistura(x, xb, t), Z = mistura(e.z + .02, zb, t); v.push(X, fora ? mistura(y, yb, t) : t < tc ? mistura(y, pisoBar(mistura(x, xb, tc), Z_ESQ), t / tc) : pisoBar(X, Z), Z); if (k && m) { const a = k * (NZ9 + 1) + m, b = a - NZ9 - 1; ind.push(b - 1, a - 1, b, b, a - 1, a); } } vS.push([x, y, e.z + .02]); });
            { const q = []; vS.slice(1).forEach((b, k) => { const a = vS[k], c = [a[0], a[1] - 1.4, a[2]], d = [b[0], b[1] - 1.4, b[2]]; q.push(...a, ...c, ...b, ...b, ...c, ...d); }); const gq = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); gq.computeVertexNormals(); bancada.add(new THREE.Mesh(gq, mat(0xb3aea5, { roughness: 1, side: THREE.DoubleSide }))); }
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ind); comUV(g, v); g.computeVertexNormals();
            const o = new THREE.Mesh(g, chaoRampa); o.receiveShadow = true; bancada.add(o);
        }
        bancada.add(caixa(.2, 1.2, 12 + DV, chaoBar, DEGRAU - .1, -.41, -35.9 - DV / 2)); // rego de terra, rente ao terraço entre o terraço e o patamar
        { // rampa: [x e z do lado do edifício, x e z do lado do murete]: a direito, a alargar para baixo, e só no fim faz a curva
const CORTES = [[-58.75, -40.65, xMB(-40.65), -40.65], [-58.75, -38.6, xMB(-38.7), -38.7], [-58.75, -36.4, xMB(-36.7), -36.7], [-58.75, -34.2, xMB(-34.7), -34.7], [-58.9, -33.4, MB.x1, MB.z1], [-58.9, -31.4, -63.5, -32.8], [-58.9, -29.85, -64.2, -32.2], [-61.6, -29.85, -65.1, -31.95]];
            const faixa2 = (pts, m) => { // pts: pares de pontos, um de cada lado
                const v = [], ind = [];
                pts.forEach(([a, b], i) => { v.push(...a, ...b); if (i) { const k = i * 2; ind.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
                const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ind); g.computeVertexNormals();
                const o = new THREE.Mesh(g, m); o.receiveShadow = true; bancada.add(o);
            };
            const fundoL = [0, 0, 0, 0, 0, .98, 1.9, 2.83], yMuro = i => i < 5 ? yMB(CORTES[i][3]) : mistura(MB.y1, NB + .03, fundoL[i] / 2.83); // o lado do murete
            { const v = [], ind = [], N = 8, FINO = CORTES.map((c, i) => i ? c : c.map((u, m) => m % 2 ? u - .25 : u)) /* entra por baixo do primeiro lanço: não se vê a junta */.flatMap((c, i, C9) => i ? [1, 2, 3, 4].map(n => c.map((u, m) => mistura(C9[i - 1][m], u, n / 4))) : [c]), P = FINO.map(([x1, z1, x2, z2]) => Array.from({ length: N + 1 }, (_, k) => [mistura(x1, x2, k / N), mistura(hE(z1), hD(z2), k / N), mistura(z1, z2, k / N)]));
                P.forEach((L9, i) => L9.forEach((q, k) => { v.push(...q); if (i && k) { const a = i * (N + 1) + k, b = a - N - 1; ind.push(b - 1, b, a - 1, a - 1, b, a); } }));
                const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ind); comUV(g, v); g.computeVertexNormals(); const o = new THREE.Mesh(g, chaoRampa); o.receiveShadow = true; bancada.add(o); }
            { // murete da rampa e corrimão, cada um numa só peça; no fim, um poste até ao chão
                const fio = [[MB.x0, MB.z0, MB.y0], ...CORTES.map(([, , x, z], i) => [x, z, yMuro(i)])] /* o murete e o corrimão nascem no pilar da porta da rua */, [p8, q8] = [fio.at(-2), fio.at(-1)], L8 = Math.hypot(q8[0] - p8[0], q8[1] - p8[1]), fim8 = [q8[0] + (q8[0] - p8[0]) / L8 * .16, q8[1] + (q8[1] - p8[1]) / L8 * .16, q8[2]];
                bancada.add(prisma(fio.map(([x, z, y]) => [x, z, NB - .1, y + .42]), .24, chaoBar), canos([...fio, fim8].map(([x, z, y]) => [x, y + 1.04, z]), .04, ferro));
                for (let i = 1; i < fio.length; i++) { const [x, z, y] = fio[i - 1], [x2, z2, y2] = fio[i], L = Math.hypot(x2 - x, z2 - z); if (i > 2 && L < 1.2 && i % 2 === 0) continue; const N = Math.ceil(L / 1.3); for (let k = i === 1 ? 1 : 0; k < N; k++) bancada.add(tubo(.032, .64, ferro, mistura(x, x2, k / N), mistura(y, y2, k / N) + .71, mistura(z, z2, k / N))); }
                bancada.add(tubo(.032, fim8[2] + 1.04 - NB, ferro, fim8[0] - (q8[0] - p8[0]) / L8 * .04, (fim8[2] + 1.04 + NB) / 2, fim8[1] - (q8[1] - p8[1]) / L8 * .04));
            }
            { // casa das caldeiras: encostada ao jardim, um pouco mais alta e mais larga, com porta verde de duas folhas para a rampa
                const XJ = -56.2, CX = -59.02, A1 = -34.3, A2 = -29.85, TP = .95, azulC = mat(0xf3f4f6, { roughness: 1 }), verdeC = mat(0x1d4f9c, { roughness: .55 }), cobre = mat(0xb8733a, { metalness: .5, roughness: .4 }), chapa7 = mat(0xdfe4e8, { roughness: .35 }), escuro7 = mat(0x2b2f36);
                const b7 = (x1, x2, z1, z2, y1, y2, m) => bancada.add(caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2));
                const yz = hE;
                const P1 = -33.05, P2 = -31.05, YP = Math.min(yz(P1) + .03, -1.68), YV = YP + 2.02; // vão da porta
                const b8 = (x1, x2, z1, z2, y1, y2, m) => frenteC.add(caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2));
                b8(CX, CX + .18, A1, P1, YP, .4, azulC); b8(CX, CX + .18, P2, A2, YP, .4, azulC); b8(CX, CX + .18, P1, P2, YV, .4, azulC); jardim.add(caixa(.18, TP - .4, A2 - A1, azulC, CX + .09, (TP + .4) / 2, (A1 + A2) / 2)); b7(CX, CX + .18, A1, P1, NB, YP, azulC); b7(CX, CX + .18, P2, A2, NB, YP, azulC); b7(CX, CX + .18, P1, P2, NB, YP - .01, azulC);
                const bj = (...q) => { const [x1, x2, z1, z2, y1, y2, m] = q; jardim.add(caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2)); }; // cobertura e topo das paredes
                b7(CX, XJ, A1, A1 + .18, NB, .4, azulC); bj(CX, XJ, A1, A1 + .18, .4, TP, azulC); bj(CX - .1, XJ + .04, A1 - .08, A2, TP, TP + .12, chaoBar); b7(XJ - .18, XJ, A1, A2, -.5, .4, azulC); bj(XJ - .18, XJ, A1, A2, .4, TP, azulC);
                b7(CX + .1, -56.2, A1, A2, NB, YP, chaoBar);
                const luzC = new THREE.MeshBasicMaterial({ color: 0xfff1cf }); b7(-58.2, -57.2, -32.1, -32, TP - .1, TP - .05, luzC);
                const etq = (txt, w2, h2, fundo7, cor7) => new THREE.MeshBasicMaterial({ map: pintar(256, Math.round(256 * h2 / w2), (k, a, b) => { k.fillStyle = fundo7; k.fillRect(0, 0, a, b); k.fillStyle = cor7; k.font = `${Math.round(b * .6)}px Gilroy-Bold, Arial`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(txt, a / 2, b / 2 + 2, a * .9); }) });
                const placaL = etq('300 L', .4, .16, '#1d2756', '#ffffff'), placaB = etq('45°', .24, .14, '#0c2f22', '#7dffb0');
                [-32.87, -32.05, -31.23].forEach(z => { // os três à vista pelo vão da porta
                    // termoacumulador de 300 litros, com tubos e termóstato
                    const quente = mat(0xe9edf1, { roughness: .35, emissive: 0xffe2b0, emissiveIntensity: .2 }), T = new THREE.Group(), ch = new THREE.Mesh(new THREE.PlaneGeometry(.4, .16), placaL);
                    ch.rotation.y = -Math.PI / 2; ch.position.set(-.362, 1.22, 0);
                    T.add(tubo(.355, 1.62, quente, 0, .95, 0), tubo(.3, .1, chapa7, 0, 1.8, 0), tubo(.37, .05, mat(0x9aa3ab), 0, .16, 0), caixa(.08, .3, .26, escuro7, -.37, .62, 0), caixa(.03, .07, .07, new THREE.MeshBasicMaterial({ color: 0xff8a2a }), -.42, .68, 0), ch);
                    T.position.set(-57.3, YP, z); T.userData.y0 = YP; T.userData.z0 = z; cena.add(rigido(T)); termos.push(T);
                    // bomba de calor: depósito, módulo com ventilador e mostrador
                    const B = new THREE.Group(), corpoB = mat(0xf4f7f9, { roughness: .3, emissive: 0xffffff, emissiveIntensity: .3 }), hel = new THREE.Group(), mo = new THREE.Mesh(new THREE.PlaneGeometry(.24, .14), placaB);
                    mo.rotation.y = -Math.PI / 2; mo.position.set(-.386, 1.14, 0);
                    B.add(tubo(.36, 1.2, corpoB, 0, .7, 0), tubo(.38, .62, mat(0x2d3a4d, { roughness: .5 }), 0, 1.62, 0), tubo(.385, .04, mat(0x35d07f, { emissive: 0x35d07f, emissiveIntensity: .8 }), 0, 1.3, 0), tubo(.37, .06, mat(0x9aa3ab), 0, .12, 0), mo);
                    const boca = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, .05, 22).rotateZ(Math.PI / 2), mat(0x0f1620)), aroB = new THREE.Mesh(new THREE.TorusGeometry(.255, .022, 6, 24).rotateY(Math.PI / 2), mat(0xc9d2da, { metalness: .4, roughness: .4 }));
                    boca.position.set(-.375, 1.62, 0); aroB.position.set(-.41, 1.62, 0);
                    for (let n = 0; n < 5; n++) { const p9 = caixa(.015, .2, .085, mat(0x8fb4d6, { emissive: 0x3f7fb0, emissiveIntensity: .4 }), 0, .12, 0), e9 = new THREE.Group(); p9.rotation.y = .5; e9.add(p9); e9.rotation.x = n * Math.PI * .4; hel.add(e9); }
                    hel.position.set(-.415, 1.62, 0); B.add(boca, aroB, hel); helices.push(hel);
                    B.position.set(-57.3, YP, z); B.userData.y0 = YP; B.visible = false; cena.add(rigido(B)); bombas.push(B);
                    bancada.add(tubo(.035, 2.3, cobre, -56.75, YP + 1.15, z + .3), tubo(.035, 2.3, mat(0x3f86d2, { metalness: .3, roughness: .5 }), -56.75, YP + 1.15, z - .3));
                });
                b7(-56.79, -56.71, -33.7, -30.2, YP + 2.22, YP + 2.29, cobre);
                b7(-56.5, XJ - .18, A1 + .18, A2, YP, .4, mat(0xe6eaec, { emissive: 0xfff4e0, emissiveIntensity: .28 })); // fundo claro
                // porta de duas folhas: uma fechada, a outra aberta para fora
                const folhaC = (abre, zh, k) => { const g = new THREE.Group(); g.add(caixa(.05, 2.06, 1, verdeC, 0, 1.03, k * .5), caixa(.07, .1, .1, escuro7, -.02, 1, k * .9)); for (let n = 0; n < 5; n++) g.add(caixa(.07, .03, .7, mat(0x3a3e44), -.01, 1.5 + n * .08, k * .5)); [.08, 1.9].forEach(y => g.add(caixa(.07, .07, .96, mat(0x3a3e44), -.01, y, k * .5))); g.position.set(CX - .03, YP, zh); frenteC.add(g); portasC.push({ g, abre }); }; // fechadas; só abrem para a troca das caldeiras
                folhaC(-1.5, P1, 1); folhaC(1.85, P2, -1);
                // patamar largo à porta e dois degraus virados para a rampa; do lado de cima entram na própria rampa
                b7(CX - 1.3, CX + .1, P1 - .12, A2 + .1, NB, YP, chaoBar); [1, 2].forEach(n => b7(CX - 1.3 - n * .32, CX - .98 - n * .32, P1 - .12, A2 + .1, NB, YP - n * (YP - NB - .03) / 3, chaoBar)); // até à parede do edifício
            }
            // canteiro da árvore entre o terraço e a rampa: muro azul com remate de cimento
            const azulM = mat(0x3f7fb8, { roughness: 1 }), AC = .62, terra = mat(0x5a4d3a, { roughness: 1 });
            const XJ = DEGRAU, XJf = DEGRAU - .24, jl = XJf + 58.79, jx = (XJf - 58.79) / 2, zf = -41.85 - DJ, zo = -40.5 - DJ, fr = Math.hypot(jl, zf - zo), af = Math.atan2(zf - zo, jl) * -1; cena.userData.DJ = DJ; // a rouparia e a loja dos próximos anos assentam neste mesmo contorno
            bancada.add(caixa(.22, .4 - NB, 6.5 + DJ, azulM, -58.68, (.4 + NB) / 2, -37.35 - DJ / 2)); jardim.add(caixa(.22, AC - .4, 6.5 + DJ, azulM, -58.68, (AC + .4) / 2, -37.35 - DJ / 2));
            jardim.add(caixa(.3, .09, 6.6 + DJ, chaoBar, -58.68, AC + .04, -37.35 - DJ / 2));
            [[fr, AC - NB, .22, azulM, (AC + NB) / 2], [fr + .1, .09, .3, chaoBar, AC + .04]].forEach(([a, b, d, m, y]) => { const o = caixa(a, b, d, m, jx, y, (zf + zo) / 2); o.rotation.y = af; jardim.add(o); }); // frente, ao correr da estrada
            { const f = new THREE.Shape([[-58.6, 34.3], [-56.2, 34.3], [-56.2, 29.86], [XJ - .15, 29.86], [XJ - .15, -zf - .05], [-58.6, 40.45 + DJ]].map(q => new THREE.Vector2(...q))), o = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: .36, bevelEnabled: false }).rotateX(-Math.PI / 2), terra); o.receiveShadow = true; jardim.add(o); }
            { // plantas do jardim, mais cerradas na faixa entre as caldeiras e a vedação
                const verdeJ = [], florJ = [], ervaJ = [];
                const poe = (x, z, q) => { verdeJ.push([x, .34 + q * .3, z, [q, q * .8, q], [0x4f7d34, 0x5f8f3c, 0x3f6a2c, 0x6f9a45][verdeJ.length % 4], acaso() * 6]); if (verdeJ.length % 2) for (let k = 0; k < 4; k++) florJ.push([x + (acaso() - .5) * q * 1.3, .4 + q * .85, z + (acaso() - .5) * q * 1.3, .06, [0xd65aa8, 0xf2c21b, 0xfaf7f2, 0xe8552f][(verdeJ.length >> 1) % 4]]); };
                for (let i = 0; i < 17; i++) poe(-55.95 + acaso() * 1.75, -30.2 - i * .25, .22 + acaso() * .24);
                for (let i = 0; i < 12; i++) poe(-58.2 + acaso() * 4, -34.8 - acaso() * (5.4 + DJ), .18 + acaso() * .2);
                for (let i = 0; i < 240; i++) { const faixa = i < 120, x = faixa ? -56.05 + acaso() * 2 : -58.4 + acaso() * 4.4, z = faixa ? -30 - acaso() * 4.3 : -34.5 - acaso() * (5.9 + DJ), h = .12 + acaso() * .16; ervaJ.push([x, .36 + h * .4, z, [1, h, 1], [0x5f9a38, 0x79ad48, 0x4c8530][i % 3], 0, (acaso() - .5) * .5, (acaso() - .5) * .5]); }
                jardim.add(repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { flatShading: true }), verdeJ), repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff), florJ), repetir(new THREE.ConeGeometry(.05, 1, 4), mat(0xffffff), ervaJ));
            }
            // arbusto de flor branca, na relva a seguir à guarda da esplanada
            const folha = [], flor = [];
            for (let i = 0; i < 16; i++) { const A = acaso() * 6.3, r = acaso() * .7; folha.push([-66 + Math.cos(A) * r, NB - 1.5 + acaso() * 1.1, -26.3 + Math.sin(A) * r * .7, [.45, .38, .42], [0x4f7d34, 0x5f8f3c, 0x3f6a2c][i % 3], A]); }
            for (let i = 0; i < 46; i++) { const A = acaso() * 6.3, h = acaso(); flor.push([-66 + Math.cos(A) * (1.05 - h * .4), NB - 1.5 + h * 1.4, -26.3 + Math.sin(A) * (.85 - h * .3), [.08, .08, .08], 0xfaf7f2]); }
            bancada.add(repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { flatShading: true }), folha), repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff), flor));
        }
        cimentoP = chaoRampa.clone(); cimentoP.map = chaoRampa.map.clone(); cimentoP.map.wrapS = cimentoP.map.wrapT = THREE.RepeatWrapping; cimentoP.map.repeat.set(1, 1);
        cimentoP.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
float cpH(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cpN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(cpH(i), cpH(i + vec2(1., 0.)), f.x), mix(cpH(i + vec2(0., 1.)), cpH(i + 1.), f.x), f.y); }
float cpF(vec2 p) { return cpN(p) * .55 + cpN(p * 2.13 + 7.7) * .3 + cpN(p * 4.4 + 19.1) * .15; }`).replace('#include <map_fragment>', `{
vec2 cm = vMapUv * 1.6 + 120.; vec3 c1 = texture2D(map, vMapUv).rgb, c2 = texture2D(map, mat2(.8, -.6, .6, .8) * vMapUv * 1.13 + .37).rgb, c3 = texture2D(map, mat2(.28, .96, -.96, .28) * vMapUv * .87 + .71).rgb;
vec3 cc = mix(c1, c2, smoothstep(.42, .58, cpF(cm * .55))); cc = mix(cc, c3, smoothstep(.44, .6, cpF(cm * .7 + 41.))); cc *= .86 + .28 * cpF(cm * .22 + 13.);
diffuseColor.rgb *= cc; }`); }; cimentoP.customProgramCacheKey = () => 'cimentoP'; cimentoP.userData.cimentoP = true;
        { const tomP = (a, b, c) => { const m = cimentoP.clone(); m.userData = { cimentoP: true }; m.color.setRGB(a, b, c); m.onBeforeCompile = cimentoP.onBeforeCompile; m.customProgramCacheKey = cimentoP.customProgramCacheKey; return m; }; const escuro = tomP(.62, .6, .57), claro = tomP(1.2, 1.2, 1.2); Object.defineProperties(cimentoP.userData, { escuro: { value: escuro }, claro: { value: claro } }); }
        esperaP.splice(0).forEach(([o, t]) => passeioP(o, t));
        const chaoEsp = chaoRampa.clone(); chaoEsp.map = chaoRampa.map.clone(); chaoEsp.map.repeat.set(1 / 1.6, 1 / 1.6); // o terraço da esplanada tem o mesmo chão da rampa, com o padrão seguido
        laje([[-56.2, 39.6], [-56.2, 29.7], [-62.95, 29.7], [-62.95, 27.6], [ESP.x, 27.6], [ESP.x, -zMuro(ESP.x)], [ESP.d + .1, -zMuro(ESP.d)], [-58.9, 39.6]], NB, chaoEsp);
        { const X = [ESP.x, ESP.d], m = mat(0xc3beb3, { roughness: 1 }); bancada.add(prisma(X.map(x => [x, zMuro(x), NB - .3, topoMuro(x) - .07]), .24, m), prisma(X.map(x => [x, zMuro(x), topoMuro(x) - .07, topoMuro(x)]), .3, mat(0xb5b0a6, { roughness: 1 }))); } // muro do jardim: da ponta da esplanada até à rampa // a esplanada acompanha toda a saída do bar, até ao murete
        { // patamar de ferro, um quadrado direito, de onde parte a escada do estacionamento
            const ferroE = mat(0x70777d, { metalness: .1, roughness: .9 }), galvaE = mat(0x8f969c, { metalness: .1, roughness: .55 }), L = 1.47, LZ = 1.35, xm = -62.92 - L / 2 /* a 2 cm da parede */, zm = -26.29 - LZ / 2 /* e encostado ao pátio */; // só a seguir à saída, já à frente do murete
            bancada.add(chapaDiamante(L, .05, LZ, xm, NB - .02, zm));
            [-1, 1].forEach(k => bancada.add(caixa(.06, .16, LZ, ferroE, xm + k * (L / 2 - .03), NB - .12, zm), caixa(L, .16, .07, ferroE, xm, NB - .12, zm + k * (LZ / 2 - .035))));
            bancada.add(tubo(.03, 1.05, galvaE, -64.36, NB + .525, zm)); // o corrimão vem corrido da escada
            [-1, 1].forEach(k => { const z = zm + k * (LZ / 2 - .1), o = caixa(Math.hypot(1.2, .75), .07, .07, ferroE, xm + .08, NB - .55, z); o.rotation.z = -Math.atan2(.75, 1.2); bancada.add(o, caixa(.05, .9, .09, ferroE, -62.95, NB - .6, z)); }); // sem postes: dois esquadros presos à parede
        }
        { // rede entre o terraço e o bar, como a da estrada
            const XV = DEGRAU - .1, ZV = ZVED, XF = empurra(XV), posteV = [], ferroV = mat(0x6f7b7e, { roughness: .6 }); let e9 = null; for (let x = XV - 4; x < XV + 3; x += .03) { const e = BERMA(x); if (!e9 || Math.abs(e.X - XF) < Math.abs(e9.X - XF)) e9 = e; }
            const TOPV = e9.y + 3.14, deAte = (z, y0) => posteV.push([XF - .068, (y0 + TOPV) / 2, z, [1, TOPV - y0, 1]]); // a vedação do jardim tem a altura da da rua, e os postes são todos iguais aos dela
            { const za = ZV - .08, zb = -30.05, n = Math.round((zb - za) / 2.4); for (let k = 1; k <= n; k++) { const z = mistura(za, zb, k / n); deAte(z, pisoT(XV + .3, z) + .35); } const q9 = new THREE.Group(); q9.add(repetir(new THREE.CylinderGeometry(.055, .055, 1, 20), ferroV, posteV.splice(0)));
                const v9 = (zb - za) / n; [[za + v9 - .14, za + .1], [zb - v9 + .14, zb - .1]].forEach(([pe, cimo9]) => q9.add(tuboDe([XF - .068, pisoT(XV + .3, pe) + .34, pe], [XF - .068, TOPV - .12, cimo9], .045, ferroV))); /* reforços nas duas pontas, iguais aos da estrada */ jardim.add(rigido(q9)); }
            const MV = .4, pV = [], panV = []; [...Array.from({ length: Math.floor((-30.1 - ZV) / .5) + 1 }, (_, n) => ZV + n * .5), -30].forEach(z => pV.push([XV, z, -.4, pisoT(XV + .3, z) + MV]));
            jardim.add(prisma(pV, .2, mat(0xc3beb3, { roughness: 1 }))); pV.slice(1).forEach((b, n) => { const a = pV[n]; panV.push([XV, a[3], a[1], XV, b[3], b[1], TOPV - (a[3] + b[3]) / 2]); }); // murete sempre da mesma altura, com a rede por cima
            panV[0][2] = ZV - .08; panV.at(-1)[5] = -30.05; // acaba a direito nos tubos das pontas
            jardim.add(malha(panV)); // só rede e postes: não há tubo por cima
            // porta de passagem do terraço para o bar, entre a vedação e a estrada
            // tudo nas medidas finais, para a folha não esticar: fecha certinha entre os dois postes, e daí até à rede da estrada há vedação
            const Z1 = ZV - .08, Z2 = ZV - .08 - PORTA9, V = Z1 - Z2 - .16, H = 2.2, verde = mat(0x7fa195), folha = new THREE.Group(), ent = new THREE.Group();
            const [X9, Z9] = [XF, e9.z]; const Z8 = Z9 + .23; deAte(Z1, -.1); deAte(Z8, -.1); /* a vedação do pátio acaba num tubo seu, antes do murete: não se mete na da rua */ deAte(Z2, -.1); ent.add(repetir(new THREE.CylinderGeometry(.055, .055, 1, 20), ferroV, posteV)); // vai a direito até ao murete da estrada, a um poste na mesma linha: uma só vedação
            [.03, H / 2, H - .03].forEach(h => folha.add(caixa(V, .06, .06, verde, V / 2, h, 0))); [.03, V - .03].forEach(x => folha.add(caixa(.06, H, .06, verde, x, H / 2, 0)));
            folha.add(malha([[0, .03, 0, V, .03, 0, H - .06]])); folha.position.set(XF, .26 - CAI, Z1 - .08); folha.rotation.y = Math.PI / 2 + 1.1;
            const MT = pisoT(XV + .3, Z1) + .4, betaoV = mat(0xc3beb3, { roughness: 1 });
            ent.add(folha, malha([[XF, MT - .37, Z2, X9, MT - .37, Z8, TOPV - MT + .37]]) /* aqui não há murete: a rede vai até ao chão */);
            ent.add(caixa(.36, .5, Z1 - Z9 + .06, betaoV, XF, -.17, (Z1 + Z9) / 2)); // soleira de betão na porta: o degrau para a rampa
            { zRua9 = Z9 - .05; /* uma só grelha, igual de ponta a ponta: alinhada com o edifício, encostada a ele, até ao murete da rua */
                const gr9 = mat(0x8b9196, { metalness: .4, roughness: .5 }), ra9 = mat(0x1d2024), LA = .36, zAte = x0 => { const xA = empurra(x0); let eA = null; for (let x = xA - 4; x < xA + 4; x += .03) { const e = BERMA(x); if (!eA || Math.abs(e.X - xA) < Math.abs(eA.X - xA)) eA = e; } return eA.z - .05; };
                grelhaA = (onde, xA, za, zb) => { /* já nas posições finais e rígida: as pontas ficam em esquadria, sem bico */ const X = empurra(xA), Z = z => empurraZ(X, z), q9 = new THREE.Group(), n = Math.max(2, Math.ceil((zb - za) / .25)), zz = Array.from({ length: n + 1 }, (_, k) => mistura(za, zb, k / n)); q9.add(prisma(zz.map(z => [X, Z(z), pisoT(xA, z) - .15, pisoT(xA, z) + .012]), LA, ra9)); const barras = []; for (let z = za + .06; z < zb - .04; z += .06) barras.push([X, pisoT(xA, z) + .02, Z(z), [LA - .03, .014, .024], 0x8b9196]); q9.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { metalness: .4, roughness: .5 }), barras));
                    [-1, 1].forEach(k => q9.add(prisma(zz.map(z => [X + k * (LA / 2 - .012), Z(z), pisoT(xA, z) - .05, pisoT(xA, z) + .03]), .03, gr9))); [za, zb].forEach((z, k) => q9.add(caixa(LA + .006, .08, .03, gr9, X, pisoT(xA, z) - .01, Z(z) + (k ? -.015 : .015)))); /* aro de ferro a toda a volta */ onde.add(direito(q9)); };
                const xV = puxa0(empurra(XV + .1) + LA / 2 + .012); /* encostada ao murete */ grelhaA(jardim, xV, zAte(xV), -30); grelhaA.zAte = zAte; } /* hoje: ao longo da vedação, desde o início dela por trás das caldeiras até ao murete da rua */
            /* a valeta junto ao murete é a mesma grelha, feita acima */
            cena.add(rigido(ent));
        }
        const lona = mat(0xc9302c, { side: THREE.DoubleSide }), amarelo = [], mesasB = [], pesB = [];
        [[-72, -30], [-69.2, -30.4], [-70.6, -33.2], [-66, -33.9], [-66.6, -29.9], [-64.6, -37.3], [-68.1, -36.5], [-74.6, -32.6]].forEach(([x, z], i) => {
            mesasB.push([x, NB + .74, z]); pesB.push([x, NB + .37, z]);
            for (let k = 0; k < 4; k++) { const r = k * Math.PI / 2 + i, X = x + Math.cos(r) * .95, Z = z + Math.sin(r) * .95; amarelo.push([X, NB + .44, Z, [.46, .07, .46], 0xf2c21b, -r], [X + Math.cos(r) * .22, NB + .68, Z + Math.sin(r) * .22, [.06, .5, .46], 0xf2c21b, -r], [X, NB + .2, Z, [.36, .4, .36], 0xd9a912, -r]); }
            if (i % 2) { const t = new THREE.Mesh(new THREE.ConeGeometry(1.7, .6, 8, 1, true), lona); t.position.set(x, NB + 2.6, z); t.castShadow = true; bancada.add(t, tubo(.035, 2.5, ferro, x, NB + 1.25, z)); }
        });
        bancada.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .5 }), amarelo), repetir(new THREE.CylinderGeometry(.55, .55, .05, 14), mat(0xf7f7f5), mesasB), repetir(new THREE.CylinderGeometry(.05, .05, .74, 6), mat(0xd8d8d6), pesB));
        // árvore entre as duas entradas
        jardim.add(repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { flatShading: true }), [[-56.2, 2.9, -38.8, [1.7, 1.5, 1.7], 0x5d7448], [-56.6, 3.2, -36.8, [1.6, 1.5, 1.6], 0x536a40], [-56, 4.3, -37.8, [1.5, 1.3, 1.5], 0x6b8450], [-56.8, 2.6, -35.6, [1.2, 1.1, 1.1], 0x64794a]]), tubo(.17, 2.6, mat(0x5d4a3c), -56.2, 1.5, -37.8), tubo(.11, 2.2, mat(0x5d4a3c), -56.5, 1.3, -36.5));
    }

    // cadeiras: azuis nas pontas e brancas ao meio. No patamar dos sócios, duas filas azuis e duas brancas
    const MURO_B = .34, MODELO_B = 9, concha = (() => { // banco de estádio numa peça só; a origem é o cimo do muro onde assenta. Cada ponto: [frente-trás, altura, meia largura, quanto sobem as abas]
        const { P, furo, p, NU: NU9, NV: NV9, macico, onda = 0, bico = 0, pbico = 2.6, aperta, dobra } = [
            { p: 2.6, furo: (u, y) => Math.abs(u) < .4 && y > .315 && y < .36, P: [[.236, -.012, .165, 0], [.228, .022, .193, .008], [.15, .034, .211, .026], [0, .012, .216, .036], [-.12, .014, .216, .042], [-.19, .06, .214, .046], [-.22, .16, .21, .042], [-.24, .28, .203, .03], [-.254, .365, .188, .012], [-.262, .41, .155, 0], [-.265, .43, .09, 0]] }, // costas altas, com pega
            { p: 2.2, P: [[.23, -.012, .145, 0], [.222, .022, .182, .012], [.12, .03, .21, .045], [0, .01, .216, .066], [-.11, .012, .216, .078], [-.185, .06, .212, .08], [-.214, .13, .202, .06], [-.226, .178, .172, .02], [-.23, .2, .1, 0]] }, // baixo, em concha funda
            { p: 5, furo: (u, y, z) => Math.abs(u) < .62 && y > .065 && y < .135 && z < -.1, P: [[.236, -.012, .185, 0], [.23, .02, .204, .004], [.15, .03, .213, .012], [0, .014, .216, .016], [-.13, .014, .216, .018], [-.2, .06, .216, .018], [-.222, .14, .215, .016], [-.24, .25, .213, .014], [-.254, .34, .206, .01], [-.259, .375, .188, 0], [-.261, .392, .15, 0]] }, // direito, de cantos curtos, aberto a meio das costas
            { p: 2, P: [[.232, -.014, .085, 0], [.226, .012, .14, .006], [.18, .03, .19, .026], [.07, .02, .215, .05], [-.05, .008, .21, .062], [-.14, .02, .198, .066], [-.195, .08, .196, .062], [-.218, .16, .204, .05], [-.234, .24, .2, .034], [-.246, .3, .174, .016], [-.253, .338, .126, .004], [-.256, .352, .06, 0]] }, // oval: assento e costas redondos, com cintura
            { p: 3, NU: 11, furo: (u, y, z) => z < -.18 && y > .11 && y < .255 && Math.abs(u) < .5 && Math.cos(u * Math.PI / .364) > .9, P: [[.236, -.012, .175, 0], [.228, .022, .2, .006], [.15, .034, .213, .02], [0, .014, .216, .03], [-.125, .015, .216, .034], [-.193, .06, .215, .036], [-.218, .14, .212, .032], [-.234, .23, .206, .022], [-.244, .285, .188, .008], [-.249, .312, .155, 0], [-.251, .325, .1, 0]] }, // costas médias, com um rasgo ao alto
            { p: 2.4, P: [[.235, -.014, .13, 0], [.228, .014, .18, .006], [.16, .03, .211, .02], [.03, .016, .216, .034], [-.1, .014, .215, .036], [-.18, .03, .205, .026], [-.222, .046, .175, .01], [-.236, .044, .13, 0], [-.243, .02, .1, 0]] }, // sem costas: só o assento arredondado
            { p: 2.3, macico: true, NV: 20, P: [[.212, .004, .184, 0], [.233, .026, .196, 0], [.239, .056, .203, 0], [.225, .082, .208, .001], [.17, .092, .212, .003], [.09, .083, .216, .009], [.01, .072, .216, .022], [-.06, .067, .216, .042], [-.12, .074, .215, .064], [-.168, .1, .213, .083], [-.2, .145, .21, .09], [-.22, .205, .205, .084], [-.236, .275, .194, .068], [-.249, .345, .176, .046], [-.26, .405, .148, .024], [-.268, .44, .11, .008], [-.273, .453, .06, 0]] }, // balde maciço: costas altas a estreitar para cima, lados cheios que descem em curva até à frente e assentam no muro
            { p: 3.4, macico: true, NV: 22, onda: .007, bico: .075, P: [[.218, .003, .15, 0], [.235, .018, .166, 0], [.24, .042, .176, 0], [.226, .066, .188, .001], [.165, .073, .208, .004], [.08, .064, .216, .008], [-.01, .056, .216, .013], [-.09, .053, .214, .022], [-.15, .062, .21, .038], [-.19, .094, .205, .05], [-.212, .15, .202, .05], [-.226, .215, .2, .042], [-.238, .28, .197, .033], [-.249, .34, .192, .022], [-.256, .376, .18, .012], [-.261, .398, .158, .004], [-.265, .408, .125, 0]] }, // o da fotografia: costas direitas de cantos redondos, beira enrolada, assento largo com a frente ondulada
            { p: 2.4, macico: true, NU: movel ? 6 : 10, NV: 18, onda: .008, bico: .06, pbico: 5, aperta: true, dobra: true, P: [[.2, .002, .2, 0], [.226, .01, .206, 0], [.239, .036, .209, 0], [.23, .068, .211, .001], [.19, .084, .213, .003], [.11, .08, .2155, .008], [.02, .07, .216, .02], [-.055, .064, .216, .04], [-.118, .07, .215, .064], [-.168, .096, .213, .086], [-.2, .142, .209, .094], [-.22, .205, .203, .087], [-.236, .275, .192, .07], [-.249, .345, .174, .047], [-.26, .405, .146, .025], [-.268, .44, .108, .008], [-.273, .454, .058, 0]] }, // costas altas e redondas, lados em curva até à frente, frente larga de cantos abaulados e a dobra a descer por cima da beira do muro
            { p: 3, macico: true, NU: movel ? 6 : 10, NV: 20, onda: .008, bico: .06, pbico: 5, aperta: true, dobra: true, P: [[.2, .002, .2, 0], [.226, .01, .206, 0], [.239, .036, .209, 0], [.23, .066, .211, .001], [.19, .079, .213, .003], [.11, .071, .216, .007], [.02, .06, .216, .013], [-.07, .055, .215, .022], [-.14, .061, .211, .038], [-.188, .093, .206, .05], [-.212, .15, .203, .05], [-.226, .215, .2, .042], [-.238, .28, .197, .033], [-.249, .34, .192, .022], [-.256, .376, .18, .012], [-.261, .398, .158, .004], [-.265, .408, .125, 0]] } // o escolhido: costas direitas de cantos redondos, frente larga e abaulada com a dobra por cima da beira do muro
        ][MODELO_B];
        const NU = NU9 || (movel ? 6 : 10), NV = movel ? 10 : NV9 || 15, KD = movel ? 2 : 3, W9 = .26 / Math.max(...P.map(q => q[2])), v = [], ind = [], nor = [], id = (n, i) => n * (NU + 1) + i, cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), em = t => { const n = Math.min(P.length - 2, Math.floor(t)), q = k => P[limita(k, 0, P.length - 1)]; return [0, 1, 2, 3].map(e => cr(q(n - 1)[e], q(n)[e], q(n + 1)[e], q(n + 2)[e], t - n)); };
        for (let n = 0; n <= NV; n++) { const t = n / NV * (P.length - 1), [z, y, w, c] = em(t), A = em(Math.max(0, t - .3)), B = em(Math.min(P.length - 1, t + .3)), dz = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dz, dy), nz = dy / l, ny = -dz / l; for (let i = 0; i <= NU; i++) { const u0 = i / NU * 2 - 1, u = aperta ? Math.sign(u0) * (1 - (1 - Math.abs(u0)) ** 1.55) : u0, a = Math.abs(u) ** p; v.push(u * w * W9, y + ny * c * a + onda * Math.cos(u * 6.283) * limita(z / .16) * limita(y / .06), z + nz * c * a - bico * Math.abs(u) ** pbico * limita((z - .02) / .2)); nor.push([ny, nz, u, y, z]); } }
        const aberto = (n, i) => { if (!furo) return false; const a = nor[id(n, i)], b = nor[id(n + 1, i + 1)]; return furo((a[2] + b[2]) / 2, (a[3] + b[3]) / 2, (a[4] + b[4]) / 2); }, cheio = (n, i) => n >= 0 && i >= 0 && n < NV && i < NU && !aberto(n, i), aba = new Map(), vira = c => { if (macico && !aba.has(c)) { // lados cheios: a beira arredonda e depois o lado desce a direito até ao muro (no assento) ou recua até ao plano de trás (nas costas)
            const [ny, nz, u] = nor[c], x = v[c * 3], y = v[c * 3 + 1], z = v[c * 3 + 2], g9 = z > -.03 ? 0 : Math.atan2(nz, ny) * 57.3, k = v.length / 3, fr = c <= NU, e9 = movel ? 0 : .016, y1 = fr ? y - (movel ? 0 : .002) : y - ny * e9, z1 = fr ? z - (movel ? 0 : .006) : z - nz * e9, xe = movel ? x : x * 1.012, a9 = limita((g9 - 8) / 45), b9 = Math.max(limita((g9 - 48) / 34), limita((y - .13) / .06)), xc = Math.abs(v[NU * 3]) * .985, zc = v[NU * 3 + 2] - .014, canto = bico && !fr && z1 > zc; // à frente, os lados fecham no canto redondo da dobra, sem esquinas
             aba.set(c, k); v.push(xe, y1, z1, xe, y1, z1, canto ? Math.sign(x) * xc : x * .985, fr ? 0 : mistura(0, y1, b9), fr ? z - .014 : canto ? zc : Math.min(z1, mistura(z1, -.288, a9))); }
            if (!aba.has(c)) { aba.set(c, v.length / 3); const [ny, nz] = nor[c]; v.push(v[c * 3] * 1, v[c * 3 + 1] - ny * .034, v[c * 3 + 2] - nz * .03); } return aba.get(c); }, beira = (a, b) => { const A = vira(a), B = vira(b); if (!(macico && movel)) ind.push(a, A, b, b, A, B); if (macico) ind.push(A + 1, A + 2, B + 1, B + 1, A + 2, B + 2); };
        for (let n = 0; n < NV; n++) for (let i = 0; i < NU; i++) { if (!cheio(n, i)) continue; const a = id(n, i), b = a + 1, c = id(n + 1, i), d = c + 1; ind.push(a, b, c, c, b, d); if (!cheio(n - 1, i)) beira(a, b); if (!cheio(n + 1, i)) beira(d, c); if (!cheio(n, i - 1)) beira(c, a); if (!cheio(n, i + 1)) beira(b, d); }
        if (macico) { // as costas do banco, por trás: fechadas e ligeiramente abauladas, de um lado ao outro
            const NC = movel ? 2 : 6, filas9 = []; for (let n = 0; n <= NV; n++) { const e = aba.get(id(n, 0)), d = aba.get(id(n, NU)); if (e === undefined || d === undefined || v[(e + 2) * 3 + 2] > -.284) continue; if (!filas9.length) { filas9.push(v.length / 3); for (let c = 0; c <= NC; c++) { const t = c / NC, u = t * 2 - 1; v.push(mistura(v[(e + 2) * 3], v[(d + 2) * 3], t), 0, -.288 - .014 * (1 - u * u)); } /* a esquina de baixo, entre o lado e as costas, também fechada */
                [0, NU].forEach(i9 => { const em9 = m => { const q = aba.get(id(m, i9)) + 2; return [v[q * 3], v[q * 3 + 1], v[q * 3 + 2]]; }, [xc9] = em9(n), C9 = [xc9, 0, -.288]; for (let m = n; m > 0 && em9(m)[1] > 0; m--) { const k9 = v.length / 3; v.push(...C9, ...(i9 ? em9(m) : em9(m - 1)), ...(i9 ? em9(m - 1) : em9(m))); ind.push(k9, k9 + 1, k9 + 2); } }); } const k0 = v.length / 3; for (let c = 0; c <= NC; c++) { const t = c / NC, u = t * 2 - 1; v.push(mistura(v[(e + 2) * 3], v[(d + 2) * 3], t), v[(e + 2) * 3 + 1], v[(e + 2) * 3 + 2] - .014 * (1 - u * u) * (n === NV ? 0 : 1)); } filas9.push(k0); }
            for (let n = 1; n < filas9.length; n++) for (let c = 0; c < NC; c++) { const a = filas9[n - 1] + c, b = filas9[n] + c; ind.push(a, b, a + 1, a + 1, b, b + 1); }
        }
        if (dobra) { // a dobra: uma aba de cantos redondos, por baixo da frente, que desce à face do muro
            const A = .185, z0 = .168, z1 = .217, R = .045, y0 = -.05, y1 = .02, pl = [[-A, z0]]; for (let k = 0; k <= KD; k++) { const t = k / KD * Math.PI / 2; pl.push([-A + R - R * Math.cos(t), z1 - R + R * Math.sin(t)]); } for (let k = KD; k >= 0; k--) { const t = k / KD * Math.PI / 2; pl.push([A - R + R * Math.cos(t), z1 - R + R * Math.sin(t)]); } pl.push([A, z0]);
            const q0 = v.length / 3, N9 = pl.length; [[y1, 1, 0], [y0 + .014, 1, 0], [y0 + .003, .98, .005], [y0, .95, .014]].forEach(([y, e, d]) => pl.forEach(([x, z]) => v.push(x * e, y, Math.max(z0, z - d)))); for (let k = 0; k < 3; k++) for (let i = 0; i < N9 - 1; i++) { const a = q0 + k * N9 + i, b = a + 1, c = a + N9, d = c + 1; ind.push(a, c, b, b, c, d); } const f0 = v.length / 3; pl.forEach(([x, z]) => v.push(x * .95, y0, Math.max(z0, z - .014))); for (let i = 1; i < N9 - 1; i++) ind.push(f0, f0 + i + 1, f0 + i); }
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ind); g.computeVertexNormals(); return g; })();
    const lugares = { 0: [], 1: [] }, ESCADAS = [X1 + .8, MEIO1, CX /* na Central, uma só escada, ao meio: dois blocos brancos de 41 bancos por fila */, MEIO2, X2 - .8 /* o bloco azul do lado sul e o Sector Norte são inteiros, sem escadas a meio */];
    const ESCADAS_CIMA = [CX - CL / 2 - .5, CX + CL / 2 + .5, MEIO1 + .51, MEIO2 - .51 /* e uma encostada a cada parede, a sul e a norte */]; // junto à cabine, de um lado e do outro
    // no patamar de cima os bancos contam-se a partir do meio da cabine: 14 à frente dela, em duas filas, e 34 de cada lado, em quatro
    const LUGARES_CIMA = Array.from({ length: 14 }, (_, i) => CX + (i - 6.5) * PASSO_C); [-1, 1].forEach(k => { for (let i = 0; i < 34; i++) LUGARES_CIMA.push(CX + k * (CL / 2 + ESC_C + (i + .5) * PASSO_C)); }); LUGARES_CIMA.sort((a, b) => a - b);
    FILAS.forEach(([d, y, patamar, fila]) => {
        const lista9 = patamar ? LUGARES_CIMA : []; if (!patamar) { for (let i = 0; i < 35; i++) lista9.push(MEIO1 - .56 - (i + .5) * PASSO_C); for (let i = 0; i < 50; i++) lista9.push(MEIO2 + .56 + (i + .5) * PASSO_C); } // no bloco azul do lado sul e no Sector Norte os bancos vão seguidos, sem escadas a meio
        if (!patamar) [MEIO1, CX].forEach(a => { for (let i = 0; i < 41; i++) lista9.push(a + MEIA_C + (i + .5) * PASSO_C); }); lista9.sort((a, b) => a - b);
        for (const x of lista9) { // bancos de 52 cm, com 4 cm entre eles
            if (!patamar && fila === 8) continue; // são 8 filas nas três bancadas, a contar do relvado: a de cima não existe e a passagem de trás fica 80 cm mais larga
            const frenteCabine = Math.abs(x - CX) < CL / 2;
            if (patamar && frenteCabine && fila > 1) continue;
            const c = patamar ? (fila < 2 && !frenteCabine ? AZUL_PORTO : BRANCO) : x > MEIO1 && x < MEIO2 ? BRANCO : AZUL_PORTO;
            lugares[patamar].push([x, y + MURO_B, FRENTE - d + .093, [(PASSO_C - .04) / .52, 1, .85], c]);
        }
    });
    const plastico = mat(0xffffff, { roughness: .42, side: THREE.DoubleSide }), plasticoSocios = mat(0xffffff, { roughness: .42, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0 });
    /* nos próximos anos, com o acesso novo, o Sector Norte perde duas colunas de cadeiras a sul, para alargar a escada da divisória, e três a meio, para uma escada de cima a baixo */
    const colN = i => MEIO2 + .56 + (i + .5) * PASSO_C, SAEM = [0, 1, 24, 25, 26].map(colN), sai9n = x => x > MEIO2 && SAEM.some(c => Math.abs(c - x) < .01), M9n = PASSO_C / 2 + .01;
    const SN = { g: new THREE.Group(), meio: [colN(23) + M9n, colN(27) - M9n], sul: colN(2) - M9n, filas: FILAS.filter(q => !q[2] && q[3] !== 8).map(([d, y]) => [d, y]), total: lugares[0].filter(q => q[0] > MEIO2 && !sai9n(q[0])).length }; SN.g.userData.vivo = true; bancada.add(SN.g);
    // os sete blocos: 0 a 2, o Topo Poente (sul, central, norte); 3, o Sector Sul; 4 e 5, a Central (sul, norte); 6, o Sector Norte. Cada bloco acende na sua cor
    const blocoDe = (x, p) => p ? x < CX - CL / 2 ? 0 : x > CX + CL / 2 ? 2 : 1 : x < MEIO1 ? 3 : x < CX ? 4 : x < MEIO2 ? 5 : 6, ACESOS = { value: new Float32Array(7) }, plasticoB = mat(0xffffff, { roughness: .42, side: THREE.DoubleSide });
    [plasticoB, plasticoSocios].forEach((m, n) => { m.onBeforeCompile = sh => { sh.uniforms.acesos = ACESOS; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBloco; uniform float acesos[7]; varying vec4 vAceso;').replace('#include <begin_vertex>', '#include <begin_vertex>\nint nB = int(aBloco + .5); vAceso = vec4(nB < 3 ? vec3(1., .5, .02) : nB < 6 ? vec3(.02, .42, 1.) : vec3(1., .06, .1), acesos[nB]);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vAceso;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vAceso.rgb, min(1., vAceso.a * 1.6) * .92);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vAceso.rgb * vAceso.a * .85;'); }; m.customProgramCacheKey = () => 'bloco' + n; });
    const cadeirasB = (L9, p) => { const G = new THREE.BufferGeometry(); Object.entries(concha.attributes).forEach(([k, a]) => G.setAttribute(k, a)); G.setIndex(concha.index); G.setAttribute('aBloco', new THREE.InstancedBufferAttribute(Float32Array.from(L9, q => blocoDe(q[0], p)), 1)); return repetir(G, p ? plasticoSocios : plasticoB, L9); };
    [0, 1].forEach(p => bancada.add(cadeirasB(lugares[p].filter(q => p || !sai9n(q[0])), p))); SN.g.add(cadeirasB(lugares[0].filter(q => sai9n(q[0])), 0));
    [0, 1].forEach(p => { const filas = new Map(); lugares[p].forEach(([x, y, z]) => { const c = z.toFixed(3); (filas.get(c) || filas.set(c, []).get(c)).push([x, y, z]); }); // os bancos assentam em muros corridos de cimento, de escada a escada, com 10 cm de muro atrás das costas do banco, e o passeio da fila de cima vem até tocar no muro, sem vala; a dobra da frente do banco passa por cima da beira do muro
        filas.forEach(fila => { let a = 0; fila.forEach(([x, y, z], n) => { const b = fila[n + 1]; if (b && b[0] - x < .7 && (p || sai9n(x) === sai9n(b[0]))) return; const m = PASSO_C / 2 - .005, x1 = fila[a][0] - m, x2 = x + m; (!p && sai9n(x) ? SN.g : bancada).add(passeioP(caixa(x2 - x1, MURO_B, .5, mat(0xc9c6bf), (x1 + x2) / 2, y - MURO_B / 2, z - .107), 4)); a = n + 1; }); }); });
    /* autocolantes: o número em todas as cadeiras, as letras das filas em todas as escadas, Uma folha de desenhos para cada tipo e uma só malha por tipo, para ser leve no telemóvel */
    const autocol = { im: new Image(), folhas: [] };
    { const refaz = () => { autocol.folhas.forEach(f => f()); sujo = true; }; autocol.im.onload = () => document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(refaz, refaz) : refaz(); }
    const folha9 = (geo, cols, linhas, cw, ch, desenha) => { // desenha(c, i, largura, altura) pinta a figura i na sua casa da folha
        const tx = pintar(cols * cw, linhas * ch, () => { }), faz = () => { const c = tx.image.getContext('2d'); c.clearRect(0, 0, cols * cw, linhas * ch); for (let i = 0; i < cols * linhas; i++) { c.save(); c.beginPath(); c.rect((i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); c.clip(); c.translate((i % cols) * cw, Math.floor(i / cols) * ch); desenha(c, i, cw, ch); c.restore(); } tx.needsUpdate = true; };
        faz(); autocol.folhas.push(faz); const m = new THREE.MeshStandardMaterial({ map: tx, roughness: .3, alphaTest: .4, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: .28, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCasa;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vEmissiveMapUv = vec2((uv.x + aCasa.x) / ${cols}., (uv.y + ${linhas - 1}. - aCasa.y) / ${linhas}.);`); }; m.customProgramCacheKey = () => `folha${cols}x${linhas}`;
        return itens => { const g = geo.clone(), o = repetir(g, m, itens.map(q => q.slice(0, 4))); g.setAttribute('aCasa', new THREE.InstancedBufferAttribute(new Float32Array(itens.flatMap(q => [q[4] % cols, Math.floor(q[4] / cols)])), 2)); o.castShadow = false; o.frustumCulled = false; return o; }; };
    const naCosta = (w, h, yc, nx) => { // cola um retângulo às costas do banco, a seguir a curva: o perfil é o do banco escolhido, em altura e em largura
        const P = [[.093, .206, -.188, .05], [.15, .203, -.212, .05], [.215, .2, -.226, .042], [.28, .197, -.238, .033], [.34, .192, -.249, .022], [.376, .18, -.256, .012], [.4, .16, -.263, .005]], g = new THREE.PlaneGeometry(w, h, nx, 4), Q = g.attributes.position;
        for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = yc + Q.getY(i), k = Math.max(0, P.findIndex(q => q[0] >= y) - 1), A = P[k], B = P[k + 1], f = (y - A[0]) / (B[0] - A[0]), W = mistura(A[1], B[1], f) * 1.2; Q.setXYZ(i, x, y, mistura(A[2], B[2], f) + mistura(A[3], B[3], f) * Math.min(1, Math.abs(x) / W) ** 3 + .005); } g.computeVertexNormals(); return g; };
    const AZUL_A = '#17479e', LETRAS = 'ABCDEFGH', placa9 = (c, a, b, claro) => { const M = b * .06; c.fillStyle = claro ? '#ffffff' : AZUL_A; c.beginPath(); c.roundRect(M, M, a - 2 * M, b - 2 * M, b * .22); c.fill(); c.fillStyle = claro ? '#0a2a72' : '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; }; // cor lisa, cantos redondos, mais nada
    const numeros9 = folha9(naCosta(.062, .042, .36, 2), 12, 14, movel ? 84 : 120, movel ? 56 : 80, (c, i, a, b) => { placa9(c, a, b, i >= 84); c.font = `${Math.round(b * .66)}px Gilroy-Bold, Arial`; c.fillText(i % 84 + 1, a / 2, b * .54); }); // de 1 a 84: azul para os bancos brancos e branco para os azuis
    const letras9 = folha9(new THREE.PlaneGeometry(.14, .14), 8, 1, 160, 160, (c, i, a, b) => { placa9(c, a, b, false); c.font = '104px Gilroy-Bold, Arial'; c.fillText(LETRAS[i], a / 2, b * .54); });
    { // cada bancada conta por si, fila a fila, de sul para norte: bloco sul, Central, Sector Norte e Topo Poente
        const linhas = new Map(); [0, 1].forEach(p => lugares[p].forEach(q => { const ch = [p, p ? 0 : q[0] < MEIO1 ? 0 : q[0] < MEIO2 ? 1 : 2, q[2].toFixed(3)].join(); (linhas.get(ch) || linhas.set(ch, []).get(ch)).push(q); }));
        const num = new Map(); linhas.forEach(l => l.sort((a, b) => a[0] - b[0]).forEach((q, n) => num.set(q, n))); const cola = (q, i) => [q[0], q[1], q[2], q[3], i], azul9 = q => q[4] === AZUL_PORTO, n9 = q => cola(q, num.get(q) + (azul9(q) ? 84 : 0));
        bancada.add(numeros9([...lugares[0].filter(q => !sai9n(q[0])), ...lugares[1]].map(n9))); SN.num = numeros9(lugares[0].filter(q => sai9n(q[0])).map(n9)); SN.g.add(SN.num);
    }
    autocol.im.src = 'images/loja/brasao.webp';
    { // à frente da cabine, por trás dos bancos: muro corrido para sentar, sem cadeiras, alinhado com a terceira fila
        const [, y] = FILAS.find(f => f[2] && f[3] === 2), z = FRENTE - medidas.muro - PASSAGEM - 2.42 + .25; // encostado à cabine
        bancada.add(caixa(CL, .46, .5, mat(0xc9c6bf, { roughness: 1 }), CX, y + .23, z), caixa(CL + .04, .05, .52, mat(0xdcd9d1, { roughness: 1 }), CX, y + .48, z + .01));
    }
    FILAS.forEach(([d, y, p, fila]) => { if (!p && fila === 8) return; const alto = p ? .44 : .43; // cada passeio vem a direito, de ponta a ponta, até tocar no muro da fila de baixo: também nas escadas, sem entalhes
        (!p ? [[X1, X2]] : fila < 2 ? [[MEIO1 + .12, MEIO2 - .12]] : [[MEIO1 + .12, CX - CL / 2], [CX + CL / 2, MEIO2 - .12]]).forEach(([a, b]) => bancada.add(passeioP(caixa(b - a, alto, .13, betao, (a + b) / 2, y + alto / 2, FRENTE - d - .329), 3))); });
    const degraus = [];
    const cadBaixo = [...new Set(lugares[0].map(q => Math.round(q[0] * 1000) / 1000))], entreCadeiras = x => { const a = cadBaixo.filter(c => c < x), b = cadBaixo.filter(c => c > x); const M9 = () => PASSO_C / 2 + .01, A9 = Math.max(...a), B9 = Math.min(...b); return [a.length ? A9 + M9(A9) : X1 + .02, b.length ? B9 - M9(B9) : X2 - .02]; }; // os degraus vão de uma cadeira à outra, quase encostados a elas; nas pontas, até à parede
    const cadCima = lugares[1].map(q => q[0]), LATERAIS = [[MEIO1 + .12, Math.min(...cadCima) - PASSO_C / 2 - .005], [Math.max(...cadCima) + PASSO_C / 2 + .005, MEIO2 - .12]]; // no Topo Poente, junto às paredes: os blocos vão da parede até quase às cadeiras
    FILAS.forEach(([d, y, p, fila]) => { if (p || fila !== 8) (p ? ESCADAS_CIMA.slice(0, 2) : ESCADAS).forEach(x => { const k9 = Math.sign(x - CX), [a, b] = p ? [CX + k9 * CL / 2, CX + k9 * (CL / 2 + ESC_C)].sort((q, w) => q - w) /* cheios, de banco a banco (ou até à parede da cabine), iguais dos dois lados */ : entreCadeiras(x); degraus.push([(a + b) / 2, y + .11, FRENTE - d - .1, [b - a, .22, .4], 0xc9c6bf]); }); if (p) LATERAIS.forEach(([a, b]) => degraus.push([(a + b) / 2, y + .11, FRENTE - d - .1, [b - a, .22, .4], 0xc9c6bf])); /* em cima há sempre o último degrau, o que chega ao passeio */ });
    { // as letras das filas: nas escadas do meio, uma de cada lado, junto aos bancos; nas das pontas, só do lado dos bancos
        const poeL = (onde, L) => onde.add(letras9(L)), baixo9 = FILAS.filter(q => !q[2] && q[3] !== 8), cima9 = FILAS.filter(q => q[2]), alt9 = ([d, y, p, fila]) => [p || fila ? y + .115 : .285, FRENTE - d + .104, 1, fila];
        const [xS, xA, xC, xB, xN] = ESCADAS.map(entreCadeiras); poeL(bancada, baixo9.flatMap(q => [xS[1] - .15, xA[0] + .15, xA[1] - .15, xC[0] + .15, xC[1] - .15, xB[0] + .15, xN[0] + .15].map(x => [x, ...alt9(q)])));
        poeL(SN.g, baixo9.map(q => [xB[1] - .15, ...alt9(q)])); // a do Sector Norte sai com as cadeiras quando se alarga a escada
        const e1 = CX - CL / 2, e2 = CX + CL / 2; poeL(bancada, cima9.flatMap(q => [e1 - ESC_C + .15, e2 + ESC_C - .15, LATERAIS[0][1] - .15, LATERAIS[1][0] + .15, ...(q[3] < 2 ? [e1 - .15, e2 + .15] : [])].map(x => [x, ...alt9(q)]))); // à frente da cabine só há bancos nas duas primeiras filas
    }
    degraus.forEach(([x, y, z, [a, b, c]]) => bancada.add(passeioP(caixa(a, b, c, betao, x, y, z), 4)));
    // varandim de três tubos, na beira da passagem de cima
    const varas = [], beira2 = FRENTE - medidas.muro - .022; // recuada 10 cm da beira
    { // os prumos alinham com as passadas de baixo: um em cada beira das escadas e os outros repartidos por igual entre elas
        const X9 = [MEIO1 + .1 /* os dos cantos ficam bem assentes no patamar, afastados do primeiro degrau */, ...ESCADAS.filter(x => x >= MEIO1 && x <= MEIO2).flatMap(entreCadeiras).filter(x => x > MEIO1 + 1.1 && x < MEIO2 - 1.1), MEIO2 - .1];
        X9.forEach((a, n) => { const b = X9[n + 1]; if (b === undefined) return varas.push([a, NIVEL + .55, beira2]); const N = Math.max(1, Math.round((b - a) / 2)); for (let i = 0; i < N; i++) varas.push([mistura(a, b, i / N), NIVEL + .55, beira2]); });
    }
    bancada.add(repetir(new THREE.CylinderGeometry(.03, .03, 1.1, 16), ferro, varas));
    [1.1, .7, .3].forEach(h => bancada.add(tuboDe([MEIO1 + .1, NIVEL + h, beira2], [MEIO2 - .1, NIVEL + h, beira2], .032, ferro)));
    // muros cor de barro: entre patamares, e baixos por trás das últimas filas
    const barro = mat(BARRO, { roughness: 1 }), lateral = mat(0x8c8088);
    /* por trás, a parede é de reboco grosso, cinzento arroxeado, com as marcas das fiadas; a textura vai sempre em metros, para não esticar */
    const reboco = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, map: pintar(512, 512, (c, w, h) => {
        c.fillStyle = '#857b80'; c.fillRect(0, 0, w, h);
        for (let i = 0; i < 26; i++) { const x = acaso() * w, y = acaso() * h, q = 40 + acaso() * 70, g = c.createRadialGradient(x, y, 0, x, y, q), l = i % 2; g.addColorStop(0, l ? 'rgba(178,170,172,.3)' : 'rgba(70,60,68,.3)'); g.addColorStop(1, 'rgba(120,110,115,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
        for (let i = 0; i < 9000; i++) { const l = acaso(); c.fillStyle = l > .5 ? `rgba(205,196,198,${.1 + acaso() * .3})` : `rgba(48,40,46,${.12 + acaso() * .35})`; const q = 1 + acaso() * 3; c.fillRect(acaso() * w, acaso() * h, q, q); }
    }) }); reboco.map.wrapS = reboco.map.wrapT = THREE.RepeatWrapping;
    reboco.onBeforeCompile = sh => { // sem padrão: a mesma textura, em três rotações e escalas, misturada ao acaso ao longo da parede, com manchas grandes, escorridos e fiadas que só se adivinham aqui e ali
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
float rbH(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float rbN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rbH(i), rbH(i + vec2(1., 0.)), f.x), mix(rbH(i + vec2(0., 1.)), rbH(i + 1.), f.x), f.y); }
float rbF(vec2 p) { return rbN(p) * .55 + rbN(p * 2.13 + 7.7) * .3 + rbN(p * 4.4 + 19.1) * .15; }`).replace('#include <map_fragment>', `{
vec2 rm = vMapUv * 2.4 + 80.;
vec3 r1 = texture2D(map, vMapUv).rgb, r2 = texture2D(map, mat2(.8, -.6, .6, .8) * vMapUv * 1.21 + .37).rgb, r3 = texture2D(map, mat2(.28, .96, -.96, .28) * vMapUv * .79 + .71).rgb;
vec3 rc = mix(r1, r2, smoothstep(.42, .58, rbF(rm * .7))); rc = mix(rc, r3, smoothstep(.44, .6, rbF(rm * .9 + 41.)));
rc *= .72 + .56 * rbF(rm * .31 + 13.);
rc *= 1. - .3 * smoothstep(.52, .78, rbF(vec2(rm.x * 1.7, rm.y * .22) + 5.));
rc = mix(rc, rc * vec3(1.1, 1.03, .94), smoothstep(.45, .7, rbF(rm * .23 + 67.)));
float rj = abs(fract(rm.y / .43 + (rbN(rm * .6) - .5) * .16) - .5) * .43;
rc *= 1. - .26 * (1. - smoothstep(.004, .02, rj)) * smoothstep(.5, .75, rbF(rm * .8 + 90.));
diffuseColor.rgb *= rc;
}`); }; reboco.customProgramCacheKey = () => 'reboco9';
    const emMetros = o => { o.updateMatrix(); const g = o.geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; g.applyMatrix4(o.matrix); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.updateMatrix(); const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i)); U.setXY(i, (ax > az && ax > ay ? P.getZ(i) : P.getX(i)) / 2.4, (ay > ax && ay > az ? P.getZ(i) : P.getY(i)) / 2.4); } o.castShadow = o.receiveShadow = true; return o; };
    const bloco9 = (x1, x2, y1, y2, z1, z2) => emMetros(caixa(x2 - x1, y2 - y1, z2 - z1, reboco, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2));
    [[MEIO1, MEIO2, FUNDO, TOPO], [X1, MEIO1 - 2.3, FUNDO2, TOPO2], [MEIO2 + 2.3, X2, FUNDO2, TOPO2]].forEach(([a, b, f, y]) => bancada.add(bloco9(a, b, 0, y, FRENTE - f - .006, FRENTE - f - .001)));
    /* os pilares ficam a meio da parede, com espaço livre à volta: a parede abre em cada um e, por trás, uma caixa liga as duas pontas */
    const PILARES = [[MEIO1 + 2.6, MEIO2 - 2.6, 8, FUNDO, TOPO], [-40.15 /* a caixa do primeiro fica à face da parede do emblema */, -23.6, 4, FUNDO2, TOPO2], [MEIO2 + 3.2, 42.9, 4, FUNDO2, TOPO2]].flatMap(([a, b, n, f, y]) => Array.from({ length: n }, (_, i) => [mistura(a, b, i / (n - 1)), FRENTE - f + .11, y])), VAO9 = .52, CX9 = .74, FD9 = .77;
    { // os passeios por trás das três bancadas: cinzento liso, igual ao resto, até dentro das caixas e debaixo dos pilares, sem juntas
        const chao9 = (x1, x2, z1, z2, y) => bancada.add(passeioP(caixa(x2 - x1, .012, z2 - z1, betao, (x1 + x2) / 2, y - .0045, (z1 + z2) / 2), 3));
        [[MEIO1, MEIO2, FUNDO, TOPO, 1.71], [X1, MEIO1, FUNDO2, TOPO2, 1.76], [MEIO2, X2, FUNDO2, TOPO2, 1.76]].forEach(([a, b, f, y, l]) => chao9(a, b, FRENTE - f + .11, FRENTE - f + l, y));
        PILARES.forEach(([x, z, y]) => chao9(x - VAO9 - .01, x + VAO9 + .01, z - FD9 + .2, z, y));
    }
    const atras = [[MEIO1, MEIO2, FRENTE - FUNDO + .11, TOPO], [X1, MEIO1 - 2.3, FRENTE - FUNDO2 + .11, TOPO2], [MEIO2 + 2.3, X2, FRENTE - FUNDO2 + .11, TOPO2]];
    bancada.add(caixa(MEIO2 - MEIO1, NIVEL - medidas.baixo + .1, .12, barro, CX, (NIVEL + medidas.baixo) / 2 - .056, FRENTE - medidas.muro + .05), caixa(MEIO2 - MEIO1, .02, .13, betao, CX, NIVEL - .008, FRENTE - medidas.muro + .0465) /* por cima é cinzento, como o chão: não há barra castanha debaixo da varanda */);
    const VAOS_TN = [[-11.29, -9.54], [33.75, 34.95]], tampasTN = [], paredesTN = []; // por onde se entra, nos próximos anos: sócios, ao lado da cabine de som, e visitantes, no Sector Norte
    const MURO_A = 1.7; // o muro por trás dos pilares e à volta das três bancadas tem 1,70 m acima do passeio
    [[MEIO1 - .086, MEIO1 + .01], [MEIO2 - .01, MEIO2 + .086]].forEach(([a, b]) => { const z = FRENTE - FUNDO, y = TOPO + MURO_A - .005; bancada.add(bloco9(a, b, 0, y - .012, z - .006, z + .225), caixa(b - a - .002, .012, .23, barro, (a + b) / 2, y - .006, z + .11)); }); // as duas esquinas de trás da Central, fechadas
    PILARES.forEach(([x, z, y]) => { const g = new THREE.Group(), y1 = y + MURO_A - .005, t = z - FD9, m = (y + y1) / 2; const doEmblema = x < X1 + 1; if (doEmblema) bancada.add(caixa(.02, y1 - .005, z + .11 - t + .006, lateral, X1 - .29, (y1 - .005) / 2, (z + .11 + t - .006) / 2)); /* a cor da parede do emblema segue até ao fim da caixa do primeiro pilar */ bancada.add(bloco9(x - CX9 + (doEmblema ? .02 : 0), x + CX9, 0, y - .004, t, z + .108), caixa(1.05, .05, FD9 - .32, betao, x, y - .025, z - .11 - (FD9 - .32) / 2)); // o chão da caixa, atrás e debaixo do pilar, é igual ao passeio
        g.add(caixa(CX9 * 2, MURO_A - .005, .22, barro, x, m, t + .11), ...[-1, 1].map(k => caixa(.22, MURO_A - .005, FD9 + .11 - .22, barro, x + k * (CX9 - .11), m, (t + .22 + z + .11) / 2)), bloco9(x - CX9 - .005, x + CX9 + .005, y, y1 - .002, t - .005, t - .001), ...(doEmblema ? [1] : [-1, 1]).map(k => bloco9(x + k * (CX9 + .003) - .002, x + k * (CX9 + .003) + .002, y - .01, y1 - .002, t, z + .106)));
        if (x > MEIO2 + 1) { g.userData.vivo = true; g.userData.xT = x; paredesTN.push(g); } bancada.add(g); });
    atras.forEach(([a, b, z, y]) => { const muro9 = (p, q, solto) => { const px = PILARES.find(P => P[2] === y && P[0] + VAO9 > p + .001 && P[0] - VAO9 < q - .001); if (px) { if (px[0] - VAO9 > p) muro9(p, px[0] - VAO9, solto); if (px[0] + VAO9 < q) muro9(px[0] + VAO9, q, solto); return; } const o = caixa(q - p, MURO_A, .22, barro, (p + q) / 2, y + MURO_A / 2 - .005, z), costas9 = bloco9(p, q, y, y + MURO_A - .005, z - .116, z - .111); if (solto || (a > 0 && (p + q) / 2 > 33)) { costas9.position.set(-(p + q) / 2, -y - MURO_A / 2 + .005, -z); o.add(costas9); } else bancada.add(costas9); o.userData.xT = (p + q) / 2; if (solto === 'escada') { o.userData.vivo = true; paredesTN.push(o); } else if (solto) { o.userData.vivo = true; tampasTN.push(o); } else if (a > 0 && (p + q) / 2 > 33) { o.userData.vivo = true; paredesTN.push(o); } bancada.add(o); }, v = VAOS_TN.find(([p]) => p > a && p < b && (a < 0) === (p < 0) && (a === MEIO1 || a > 0)); if (!v) return muro9(a, b); if (a > 0) { muro9(a, 33, 'escada'); muro9(33, v[0]); muro9(v[0], v[1], true); muro9(v[1], b); return; } muro9(a, v[0]); muro9(v[0], v[1], true); muro9(v[1], b); });
    const placaS = {}, parafS = mat(0xb9c0c7, { metalness: .25, roughness: .35 });
    [[MEIO1, -1], [MEIO2, 1]].forEach(([x0, k]) => { // escadas nas pontas do segundo patamar, com guarda
        const u0 = medidas.muro, meio = FRENTE - u0 - .7, alto = NIVEL - TOPO2, ZC = FRENTE - FUNDO2 + .22 /* face da parede das escadas: a que desce de cima acaba aqui, e os degraus encostam nela */, cT = FUNDO - FUNDO2 + .01;
        for (let i = 0; i < 6; i++) { const y = NIVEL - (i + 1) * alto / 6; const xD = x0 + k * (.18 + i * .34), zF9 = meio + .81; bancada.add(passeioP(caixa(.36, y - .04, zF9 - .07 - ZC + .02, betao, xD, (y - .04) / 2, (zF9 - .07 + ZC - .02) / 2), 3), passeioP(caixa(.37, .04, zF9 + .012 - ZC + .02, betao, xD + k * .005, y - .02, (zF9 + .012 + ZC - .02) / 2), 3), caixa(.36, y - .04, .08, barro, xD, (y - .04) / 2, zF9 - .04)); } // degraus do mesmo cinzento do patamar; a face de fora é um muro com espessura, pintado por igual, a continuar a parede da frente
        bancada.add(caixa(.014, alto / 6 + .02, .125, betao, x0 + k * .005, NIVEL - alto / 12 - .008, FRENTE - u0 + .0465)); // o espelho do degrau de cima é todo cinzento: tapa a ponta castanha da parede
        bancada.add(caixa(1.3, TOPO2, 2.2, betao, x0 + k * 2.7, TOPO2 / 2, meio + .35));
        const perfilMuro = (pts, fundo, m) => new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(...q))), { depth: fundo, bevelEnabled: false }), m);
        const paredes9 = (onde, atras9, lado9) => { // a parede de trás da escada e a do lado do patamar, com a face de fora em reboco
            const tras = perfilMuro(atras9, .22, barro), topo = perfilMuro(lado9, .2, barro), t9 = perfilMuro(atras9, .005, reboco), l9 = perfilMuro([[0, 0], ...lado9.slice(1, -1), [cT, 0]], .005, reboco);
            tras.position.set(x0, 0, FRENTE - FUNDO2); topo.rotation.y = l9.rotation.y = Math.PI / 2; topo.position.set(x0 + (k > 0 ? -.12 : -.08), 0, ZC); t9.position.set(x0, 0, FRENTE - FUNDO2 - .006); l9.position.set(x0 + (k > 0 ? .081 : -.086), 0, ZC - .01); onde.add(emMetros(t9), emMetros(l9));
            [tras, topo].forEach(o => { o.castShadow = o.receiveShadow = true; o.material.side = THREE.DoubleSide; onde.add(o); }); };
        const alta9 = new THREE.Group(); bancada.add(alta9); paredes9(alta9, [[0, 0], [0, NIVEL + MURO_A], [k * .5, NIVEL + MURO_A], [k * 2.3, TOPO2 + MURO_A - .005], [k * 2.3, 0]], [[0, NIVEL], [0, NIVEL + MURO_A], [2.96, TOPO + MURO_A], [cT, TOPO + MURO_A], [cT, NIVEL]]);
        if (k > 0) { // do lado do Sector Norte, nos próximos anos, a parede sai: fica um rebordo baixo e a varanda, a acompanhar a escada e as filas, para se ver o campo
            const baixa = new THREE.Group(), vara9 = new THREE.Group(), xr = x0 - .02, zr9 = ZC - .034, zf9 = FRENTE - FUNDO + .23, ZO = ZC - .09 /* face de fora da escada */, XO = x0 + .03 /* e do lado das filas */, U9 = u0 + PASSAGEM, uC = FRENTE - ZC, uTopo = U9 + 3 * .8 + .684, em = u => FRENTE - u; alta9.userData.vivo = baixa.userData.vivo = vara9.userData.vivo = true; baixa.visible = vara9.visible = false; bancada.add(baixa, vara9);
            // sem parede nem rebordo: os degraus da escada e das filas chegam à face de fora, como do lado da frente
            const deg = [[0, 0]]; for (let i = 0; i < 6; i++) { const y = NIVEL - (i + 1) * alto / 6; deg.push([i * .34, y], [(i + 1) * .34, y]); } deg.push([6 * .34, 0]); const esc = perfilMuro(deg, ZC - ZO + .02, betao), pele = perfilMuro(deg, .005, reboco); esc.position.set(x0, 0, ZO); pele.position.set(x0, 0, ZO - .0055); baixa.add(passeioP(esc, 3), emMetros(pele));
            const niv = (meio9, base) => { const P = [[0, base], [0, NIVEL]]; for (let i = 0; i < 4; i++) { const v = NIVEL + .44 * i, s9 = U9 + .8 * i - uC; if (meio9) P.push([s9 + .32, v], [s9 + .32, v + .22], [s9 + .684, v + .22], [s9 + .684, v + .44]); else P.push([s9 + .684, v], [s9 + .684, v + .44]); } P.push([cT, TOPO], [cT, base]); return P; };
            const lad = perfilMuro(niv(false, NIVEL - .3), XO - x0 + .12, betao), pelL = perfilMuro(niv(true, 0), .005, reboco); lad.rotation.y = pelL.rotation.y = Math.PI / 2; lad.position.set(x0 - .12, 0, ZC); pelL.position.set(XO + .0005, 0, ZC); lad.updateMatrix(); baixa.add(passeioP(lad, 3), emMetros(pelL)); for (let i = 0; i < 4; i++) baixa.add(passeioP(caixa(XO - x0 + .12, .22, .4, mat(0xc9c6bf), (XO + x0 - .12) / 2, NIVEL + .44 * i + .11, em(U9 + .8 * i + .52)), 4)); [esc, lad].forEach(o => { o.castShadow = o.receiveShadow = true; });
            { const q = caixa(.12 + XO - x0, NIVEL, ZC - ZO + .02, betao, (XO + x0 - .12) / 2, NIVEL / 2, (ZC + ZO) / 2 + .01); baixa.add(passeioP(q, 3)); } // o canto do patamar
            // a varanda: os mesmos três tubos e os mesmos prumos da da frente, assentes nos degraus, sem remates no chão
            const yEsc = (x, h) => NIVEL + h - alto * (x - xr) / 1.9, yLad = (u, h) => NIVEL + h + limita((u - uC - .034) / (uTopo - uC - .034)) * (TOPO - NIVEL), pe9 = (x, y1, y2, z) => vara9.add(tubo(.03, y2 - y1, ferro, x, (y1 + y2) / 2, z));
            [1.1, .7, .3].forEach(h => vara9.add(canos([[x0 + 1.88, yEsc(x0 + 1.88, h), zr9], [xr, NIVEL + h, zr9], [xr, TOPO + h, em(uTopo)], [xr, TOPO + h, zf9]], .032, ferro)));
            pe9(xr, NIVEL, NIVEL + 1.1, zr9); [1, 3, 5].forEach(i => { const x = x0 + .18 + i * .34; pe9(x, NIVEL - (i + 1) * alto / 6, yEsc(x, 1.1), zr9); }); [1, 3].forEach(i => { const u = U9 + .8 * i + .16; pe9(xr, NIVEL + .44 * i, yLad(u, 1.1), em(u)); }); pe9(xr, TOPO, TOPO + 1.1, zf9 + .03);
            Object.assign(VAOS_TN, { alta: alta9, baixa, vara: vara9 }); }
        const TUBOS = [1.1, .7, .3]; TUBOS.forEach(h => bancada.add(canos([[x0 - k * .1, NIVEL + h, beira2], [x0 + k * 1.88, NIVEL - alto + h, beira2]], .032, ferro))); // a guarda da escada vem a direito da varanda da frente, com os mesmos tubos
        [1, 3, 5].forEach(i => { const d = .18 + i * .34, y1 = NIVEL - (i + 1) * alto / 6, y2 = NIVEL - alto * (d + .1) / 1.98 + 1.1; bancada.add(tubo(.03, y2 - y1, ferro, x0 + k * d, (y1 + y2) / 2, beira2)); }); // cada prumo assenta a meio do seu degrau, degrau sim, degrau não
        { /* porta de três tubos, entreaberta: a do lado sul na base da escada, a do lado norte no topo. Tubos todos iguais, sem pernas: acaba no terceiro tubo a contar de cima; não toca na parede nem na varanda */
            const f = new THREE.Group(), R = .028, sul = k < 0, ZP = ZC /* as duas prendem na face da parede */, FOLGA = .075, L = beira2 - .032 - .09 - (ZP + FOLGA), xg = sul ? x0 + k * 1.98 : x0 - .02, yg = sul ? TOPO2 : NIVEL, abre = sul ? k : -k, t = (a, b) => f.add(canos([a, b], R, ferro));
            TUBOS.forEach(y => t([0, y, 0], [0, y, L])); [0, L].forEach(z => t([0, TUBOS[2], z], [0, TUBOS[0], z]));
            [.94, .46].forEach(y => alta9.add(caixa(.11, .13, .014, ferro, xg, yg + y, ZP + .007), caixa(.034, .06, FOLGA - .014, ferro, xg, yg + y, ZP + .014 + (FOLGA - .014) / 2)));
            if (!sul) { const inoxE = mat(0xd5dade, { metalness: .1, roughness: .4 }), zp9 = ZC - .034, ze9 = ZP + FOLGA, zm9 = (zp9 + ze9) / 2; VAOS_TN.gonzos = new THREE.Group(); VAOS_TN.gonzos.userData.vivo = true; VAOS_TN.gonzos.visible = false; bancada.add(VAOS_TN.gonzos); [.92, .48].forEach(y => VAOS_TN.gonzos.add(tubo(.0125, .085, ferro, xg, yg + y, zm9), caixa(.012, .03, (ze9 - zp9) / 2, ferro, xg, yg + y - .022, mistura(zp9, zm9, .5)), caixa(.012, .03, (ze9 - zp9) / 2, ferro, xg, yg + y + .022, mistura(zm9, ze9, .5)))); /* sem a parede: dois gonzos simples, brancos, soldados ao prumo da varanda */ f.add(caixa(.045, .15, .075, inoxE, 0, .9, L - .066), caixa(.012, .02, .11, inoxE, .034, .93, L - .1), caixa(.012, .02, .11, inoxE, -.034, .93, L - .1)); /* fechadura e puxadores, a direito com o tubo */ } // só dois suportes aparafusados à parede: a porta prende e roda neles, sem prumo pelo meio
            f.position.set(xg, yg, ZP + FOLGA); f.rotation.y = abre * .55; f.userData.vivo = true; bancada.add(f);
            { // a placa do clube, a meio da porta e virada para quem chega de fora: acesso privilegiado a sócios e convidados
                const H = .8, W = H * 700 / 1029, frente = placaS.m ??= (() => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .45, emissive: 0xffffff, emissiveIntensity: .1 }), im = new Image(); m.userData.solto = true; im.onload = () => { m.map = m.emissiveMap = pintar(700, 1029, (c, a, b) => c.drawImage(im, 0, 0, a, b)); m.needsUpdate = true; sujo = true; }; im.src = 'images/estadio/placa-socios.webp'; return m; })();
                const o = new THREE.Mesh(new THREE.PlaneGeometry(W, H), frente); o.rotation.y = k * Math.PI / 2; o.position.set(k * .0375, .7, L / 2); f.add(caixa(.006, H, W, mat(0xf4f6f8, { roughness: .5 }), k * .033, .7, L / 2), o); [1.1 - .015, .7, .3 + .015].forEach(y => [-1, 1].forEach(b => { const z = L / 2 + b * (W / 2 - .022), c = new THREE.Mesh(new THREE.CylinderGeometry(.0105, .012, .007, 16).rotateZ(-k * Math.PI / 2), parafS), e = caixa(.0015, .013, .0028, mat(0x3a4048), k * .0445, y, z); c.position.set(k * .0405, y, z); e.rotation.x = y * 5 + b; f.add(c, e); })); } // de meio a meio dos tubos, com seis parafusos
            PORTAS_E.push({ g: f, lado: sul ? 0 : 1, k: abre }); // abre no acesso do seu lado
        }
    });
    { // barreira de terra vermelha por trás da bancada norte
        const g = new THREE.PlaneGeometry(28.6, 7, 28, 7), v = g.attributes.position, tufos = [];
        for (let i = 0; i < v.count; i++) { const x = v.getX(i), y = v.getY(i); v.setXYZ(i, x, y, -(y + 3.5) * .34 + Math.sin(x * 1.7 + y * 2.1) * .35 + Math.sin(x * .6 - y * 3) * .3); }
        g.computeVertexNormals();
        const b = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6b4034, flatShading: true, roughness: 1, side: THREE.DoubleSide })); b.userData.vivo = true; terreno.userData.barreira = b;
        b.position.set(37.9, 3.2, -49.1);
        b.receiveShadow = true;
        for (let i = 0; i < 60; i++) { const x = 24 + acaso() * 27.5, alto = i < 26, q = .4 + acaso() * .6; tufos.push([x, alto ? 6.3 + acaso() * .3 : 3 + acaso() * 3, alto ? -51.2 : -49.8 - acaso() * .8, [q * 1.2, q * .8, q], [0x5c7a3a, 0x6f8e3e, 0x4c6b34][i % 3], acaso() * 6]); }
        bancada.add(b, repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { flatShading: true }), tufos));
    }
    [X1 - .3, X2].forEach((x, n) => { // muros inclinados nos topos: 1,70 m acima do chão logo desde o passeio do relvado
        const yA = TOPO2 + MURO_A, f = new THREE.Shape([[0, 0], [0, .2 + MURO_A], [6.4, yA] /* sobe com os degraus, sempre 1,70 m acima deles; daí para trás é de nível */, ...(n ? [[9.66, yA], [9.66, 0]] : [[9.44, yA], [9.44, 0]]) /* a do emblema acaba onde começa a caixa do primeiro pilar */].map(q => new THREE.Vector2(...q)));
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: n ? .24 : .3, bevelEnabled: false }), lateral);
        m.rotation.y = Math.PI / 2;
        m.position.set(x, 0, FRENTE);
        m.castShadow = true;
        bancada.add(m);
    });
    { // emblema do clube em relevo na parede da bancada, virado para quem vem da estrada
        const g = new THREE.Group(), T = 1.95, MEIO_P = 3.2, forma = pts => { const f = new THREE.Shape(); pts.forEach(([c, ...n], i) => f[c](...n.map((u, k) => k % 2 ? 1 - u / 1000 : u / 1000))); return f; };
        const escudo = forma([['moveTo', 65, 107], ['quadraticCurveTo', 240, 0, 500, 0], ['quadraticCurveTo', 760, 0, 935, 107], ['quadraticCurveTo', 1000, 250, 1000, 400], ['bezierCurveTo', 1000, 700, 800, 920, 500, 1000], ['bezierCurveTo', 200, 920, 0, 700, 0, 400], ['quadraticCurveTo', 0, 250, 65, 107]]);
        const cruz = forma([[358, 96], [650, 96], [582, 200], [582, 347], [738, 347], [832, 281], [832, 573], [738, 516], [582, 516], [582, 655], [650, 752], [358, 752], [416, 655], [416, 516], [277, 516], [175, 573], [175, 281], [277, 347], [416, 347], [416, 200]].map((q, i) => [i ? 'lineTo' : 'moveTo', ...q]));
        const arteE = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .45, emissive: 0xffffff, emissiveIntensity: .25 }), ladoB = mat(0xdfe5ee, { roughness: .5 }), ladoA = mat(0x1d2756, { roughness: .5 });
        arteE.userData.solto = true;
        { const i = new Image(); i.onload = () => { const x = pintar(1024, 1024, (c, a, b) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, a, b); c.drawImage(i, 0, 0, a, b); }); arteE.map = arteE.emissiveMap = x; arteE.needsUpdate = true; sujo = true; }; i.src = 'images/loja/brasao.webp'; }
        const corpo = new THREE.Mesh(new THREE.ExtrudeGeometry(escudo, { depth: .075, bevelEnabled: false, curveSegments: 20 }), [arteE, ladoB]), relevo = new THREE.Mesh(new THREE.ExtrudeGeometry(cruz, { depth: .045, bevelEnabled: false }), [arteE, ladoA]);
        relevo.position.z = .075; const emb = new THREE.Group(); emb.add(corpo, relevo); emb.scale.setScalar(T); emb.position.set(MEIO_P - T / 2, 1.86, 0); emb.traverse(o => { o.castShadow = true; }); g.add(emb);
        // letras em relevo: a mesma letra em camadas, azul por trás e branca à frente
        const letras = (txt, fonte, alt, x, y, fundo3, G = g) => {
            const H = 160;
            const fazer = cor6 => pintar(1400, H, (c, a, b) => { c.clearRect(0, 0, a, b); c.fillStyle = cor6; c.textBaseline = 'middle'; const larga = txt.reduce((q, [s3, f3]) => { c.font = `${fonte}px ${f3}, Arial`; return q + c.measureText(s3).width; }, 0); let px = (a - larga) / 2; txt.forEach(([s3, f3]) => { c.font = `${fonte}px ${f3}, Arial`; c.fillText(s3, px, b / 2 + 4); px += c.measureText(s3).width; }); });
            const geo = new THREE.PlaneGeometry(alt * 1400 / H, alt), N = 9;
            for (let n = 0; n <= N; n++) { const frente = n === N, o = new THREE.Mesh(geo, frente ? letras.f[txt] ??= new THREE.MeshStandardMaterial({ map: fazer('#ffffff'), alphaTest: .5, roughness: .5, emissive: 0xffffff, emissiveIntensity: .35 }) : letras.t[txt] ??= new THREE.MeshStandardMaterial({ map: fazer('#0f6f9f'), alphaTest: .5, roughness: .6 })); o.position.set(x, y, .012 + fundo3 * n / N); G.add(o); }
        };
        letras.f = {}; letras.t = {};
        document.fonts?.load('40px Gilroy-Bold'); document.fonts?.load('40px Gilroy-Regular');
        const escrever = () => { letras([['grc ', 'Gilroy-Bold'], ['canicense', 'Gilroy-Regular']], 138, .8, MEIO_P, 1.44, .12); letras([['DESDE ', 'Gilroy-Regular'], ['1938', 'Gilroy-Bold']], 138, .38, MEIO_P, .95, .08); sujo = true; };
        document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(escrever, escrever) : escrever();
        cena.userData.marcaGRC = (T9, alt) => { // a marca ao comprido: o emblema, o nome do clube a seguir e, por baixo, desde quando
            const G = new THREE.Group(), e9 = emb.clone(), A = [['grc ', 'Gilroy-Bold'], ['canicense', 'Gilroy-Regular']], B = [['DESDE ', 'Gilroy-Regular'], ['1938', 'Gilroy-Bold']], larga = (t, h) => { const c = document.createElement('canvas').getContext('2d'); return t.reduce((q, [s3, f3]) => { c.font = `138px ${f3}, Arial`; return q + c.measureText(s3).width; }, 0) * h / 160; };
            const faz9 = () => { const w = larga(A, alt), h2 = alt * .5, x0 = -(T9 + .3 + w) / 2; e9.scale.setScalar(T9); e9.position.set(x0, -T9 / 2, 0); G.add(e9); letras(A, 138, alt, x0 + T9 + .3 + w / 2, alt * .28, .07, G); letras(B, 138, h2, x0 + T9 + .34 + larga(B, h2) / 2, -alt * .52, .05, G); sujo = true; };
            document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(faz9, faz9) : faz9(); return G; };
        g.rotation.y = -Math.PI / 2; g.position.set(X1 - .3, 0, FRENTE - 9.45); bancada.add(g);
    }
    // quatro cabines iguais, uma por vidro, entre as duas escadas: média, videoárbitro, delegado e DJ
    let chegouCab = 0;
    const dj = new THREE.Group(), colunas = [], postos = [];
    const cabine = new THREE.Group(), vidro = mat(0x9fd6f5, { roughness: .15, metalness: .2, emissive: 0xffe2ad, emissiveIntensity: .15 }), zc = FRENTE - FUNDO + .38, zt = FRENTE - FUNDO + .215; // zc: por dentro, à frente dos pilares; zt: por fora, a parede de trás cresce até encostar ao muro castanho, sem vão
    const cinza = mat(0xb9bab8), chapaPortaC = mat(0xf6f7f9, { roughness: .5 }), caixilhoC = mat(0xe4e6e8);
    // duas filas com bancos, uma só com o patamar, e a cabine; as portas ficam atrás, encostadas ao muro, ao nível do passeio de cima
    const frenteCab = FRENTE - medidas.muro - PASSAGEM - 2.42, topoCab = TOPO + 2.25, meiaAlt = TOPO + 1.02, ff = FRENTE - FUNDO, zv = ff + 1.66 /* onde acaba a parede e começa o vidro */, zn = ff + .42 /* fundo do entalhe dos pilares */, portaZ = [(zt + zv) / 2 - .46, (zt + zv) / 2 + .46]; // a porta fica ao centro da parede
    // por trás, a parede e o telhado abrem em cada pilar, com o mesmo vão do muro castanho
    const entreP = fora => { const c = [CX - CL / 2 - fora]; PILARES.forEach(([x, , y]) => { if (y === TOPO && Math.abs(x - CX) < CL / 2) c.push(x - VAO9, x + VAO9); }); c.push(CX + CL / 2 + fora); return c.flatMap((a, i) => i % 2 ? [] : [[a, c[i + 1]]]); };
    cabine.add(caixa(CL, TOPO - NIVEL, frenteCab - zn, cinza, CX, (TOPO + NIVEL) / 2, (zn + frenteCab) / 2), caixa(CL, meiaAlt - TOPO, .1, cinza, CX, (meiaAlt + TOPO) / 2, frenteCab - .05), ...(m => [caixa(CL + .3, .18, frenteCab - zn + .2, m, CX, topoCab + .09, (zn + frenteCab) / 2 + .1), ...entreP(.15).map(([a, b]) => caixa(b - a, .18, zn - zt, m, (a + b) / 2, topoCab + .09, (zt + zn) / 2))])(mat(0x8f9190)) /* atrás a aba acaba na parede */);
    cabine.add(caixa(CL, topoCab - TOPO, zc + .1 - zn, cinza, CX, (topoCab + TOPO) / 2, (zn + zc + .1) / 2), ...entreP(0).map(([a, b]) => caixa(b - a, topoCab - TOPO, zn - zt, cinza, (a + b) / 2, (topoCab + TOPO) / 2, (zt + zn) / 2))); // parede de trás, encostada ao muro castanho, com um entalhe em cada pilar
    [-1, 1].forEach(k => { const lado9 = (y1, y2, z1, z2) => cabine.add(caixa(.08, y2 - y1, z2 - z1, cinza, CX + k * (CL / 2 - .04), (y1 + y2) / 2, (z1 + z2) / 2)); // o vão da porta é aberto na parede
        lado9(TOPO, topoCab, zt, portaZ[0]); lado9(TOPO, topoCab, portaZ[1], zv); lado9(TOPO, meiaAlt, zv, frenteCab); });
    const chapaD = mat(0xd9dde3, { roughness: .5 }), puxaC = mat(0x3a3f49, { metalness: .6, roughness: .3 });
    const vidroP = new THREE.MeshStandardMaterial({ color: 0xbfe3f7, transparent: true, opacity: .13, roughness: .08, depthWrite: false }); // vidro das portas: vê-se bem para o outro lado
    const folhaCab = (x, a, b, alto, vid, lados) => { // a mesma folha na rua e por dentro: caixilho, vidro em cima e, em baixo, a chapa recolhida para dentro
        const q = (y1, y2, z1, z2, m, e = .05) => { const o = caixa(e, y2 - y1, z2 - z1, m, x, TOPO + (y1 + y2) / 2, (z1 + z2) / 2); if (m.transparent) o.castShadow = false; cabine.add(o); }, R = .07;
        q(.01, alto, a, a + R, chapaPortaC); q(.01, alto, b - R, b, chapaPortaC); [[.01, .12], [.96, 1.05], [alto - R, alto]].forEach(([c, d]) => q(c, d, a + R, b - R, chapaPortaC));
        q(.12, .96, a + R, b - R, chapaD, .012); q(1.05, alto - R, a + R, b - R, vid, .012);
        lados.forEach(k => cabine.add(caixa(.05, .04, .14, puxaC, x + k * .045, TOPO + 1.005, b - .12)));
    };
    { // do meio para cima é tudo vidro, de uma porta à outra
        const av = topoCab - meiaAlt, yv = (topoCab + meiaAlt) / 2, lado = frenteCab - zv;
        const transp = new THREE.MeshStandardMaterial({ color: 0xbfe3f7, transparent: true, opacity: .2, roughness: .08, depthWrite: false }), claroC = mat(0xe9edf1, { emissive: 0xfff1d6, emissiveIntensity: .35 }), pretoC = mat(0x15181e, { roughness: .5 });
        const junta = new THREE.MeshStandardMaterial({ color: 0xd8f0f4, transparent: true, opacity: .5, roughness: .1, depthWrite: false }), semSombra = o => { o.castShadow = false; cabine.add(o); }; // vidro contra vidro, sem moldura: nas uniões só se vê o canto polido
        semSombra(caixa(CL - .04, av, .02, transp, CX, yv, frenteCab - .03)); [-1, 1].forEach(k => { semSombra(caixa(.02, av, lado - .04, transp, CX + k * (CL / 2 - .03), yv, zv + (lado - .04) / 2)); semSombra(caixa(.012, av, .012, junta, CX + k * (CL / 2 - .026), yv, frenteCab - .026)); });
        const zf = zc + .1, fundoC = frenteCab - .1 - zf, zmF = zf + fundoC / 2, altoC = topoCab - TOPO;
        cabine.add(caixa(CL - .16, altoC, .04, claroC, CX, TOPO + altoC / 2, zf + .02), caixa(CL - .16, .05, fundoC, claroC, CX, topoCab - .03, zmF), caixa(CL - .16, .03, fundoC, mat(0x9aa0a6, { emissive: 0x9aa0a6, emissiveIntensity: .12 }), CX, TOPO + .015, zmF)); // fundo, teto e chão
        const vao4 = (CL - .06) / 4, XE4 = CX - CL / 2 + .03, meio4 = n => XE4 + vao4 * (n + .5), zm = frenteCab - .42, zg = frenteCab - 1.02;
        const vidroD = new THREE.MeshStandardMaterial({ color: 0xa9d8f0, transparent: true, opacity: .26, roughness: .08, metalness: .1, depthWrite: false }), zs1 = zf + .04, zs2 = zs1 + portaZ[1] - portaZ[0]; // zs1 a zs2: a porta; daí até à frente, o separador é de vidro
        const separador = (x, y1, y2, z1, z2, e, m) => { const o = caixa(e, y2 - y1, z2 - z1, m, x, TOPO + (y1 + y2) / 2, (z1 + z2) / 2); if (m === vidroD) o.castShadow = false; cabine.add(o); };
        const blocosC = mat(0xa9adb1, { roughness: .85, emissive: 0xa9adb1, emissiveIntensity: .16 }); // blocos de 10 pintados de cinza, lisos
        const parBloco = (e, x, y1, y2, z1, z2) => cabine.add(caixa(e, y2 - y1, z2 - z1, blocosC, x, TOPO + (y1 + y2) / 2, (z1 + z2) / 2));
        const BALCAO = .86, zb1 = frenteCab - .42 - .275, zb2 = frenteCab - .42 + .275; // tampo do balcão, em altura e em fundo
        const vidroS = x => { // ao lado da porta: blocos até à altura do balcão (e por baixo dele), vidro daí para cima
            parBloco(.1, x, 0, BALCAO, zs2, zb1); parBloco(.1, x, 0, BALCAO - .06, zb1, zb2); parBloco(.1, x, 0, BALCAO, zb2, frenteCab - .1); separador(x, BALCAO, altoC - .05, zs2, frenteCab - .1, .02, vidroD); const o = caixa(.012, av - .05, .012, junta, x, yv - .025, frenteCab - .046); o.castShadow = false; cabine.add(o); separador(x, meiaAlt - TOPO, altoC - .05, frenteCab - .1, frenteCab - .04, .02, vidroD); };
        const MESAO = -.22; cabine.add(caixa(CL - .16, .06, .55, mat(0x8a6a48), CX, meiaAlt + .03 + MESAO, zm)); // o tampo fica 16 cm abaixo do vidro
        { const x = XE4 + vao4 * 2; parBloco(.1, x, 0, altoC - .05, zf + .04, zs2); vidroS(x); } // o do meio não tem porta: parede de blocos de 10 atrás, vidro à frente
        cabine.add(caixa(CL - .16, meiaAlt - TOPO, .012, blocosC, CX, (TOPO + meiaAlt) / 2, frenteCab - .106)); // por baixo do balcão, a parede da frente vista por dentro
        [-1, 1].forEach(k => { const x = CX + k * (CL / 2 - .084), H = altoC - .05; parBloco(.01, x, 0, H, zf + .04, portaZ[0]); parBloco(.01, x, 0, H, portaZ[1], zv); parBloco(.01, x, 0, meiaAlt - TOPO, zv, frenteCab - .1); }); // e ao lado das portas da rua, por dentro
        [1, 3].forEach(n5 => { // portas por dentro, do tamanho das da rua: da média para o videoárbitro e do DJ para o delegado
            const x = XE4 + vao4 * n5, hp = altoC - .105 /* o aro vai direto até à laje */, bc = (e, y1, y2, z1, z2, m) => separador(x, y1, y2, z1, z2, e, m);
            vidroS(x);
            [[zs1, zs1 + .05], [zs2 - .05, zs2]].forEach(([c, d]) => bc(.11, 0, hp + .05, c, d, caixilhoC)); bc(.11, hp, hp + .05, zs1 + .05, zs2 - .05, caixilhoC);
            folhaCab(x, zs1 + .05, zs2 - .05, hp, vidroP, [-1, 1]);
        });
        /* as quatro cabines, sempre equipadas: média, videoárbitro, delegado e som. Tudo à escala, medido do chão (h) e do meio de cada cabine (x) */
        { const CH = TOPO + .03, TB = meiaAlt + .06 + MESAO, zP = zf + .04, LADO = movel ? 10 : 20;
            const metalC = mat(0xaeb5bd, { metalness: .6, roughness: .35 }), plast = mat(0x2a2e36, { roughness: .55 }), brancoP = mat(0xf0f2f4, { roughness: .5, emissive: 0xf0f2f4, emissiveIntensity: .12 }), tecido = mat(0x27458f, { roughness: .95, emissive: 0x27458f, emissiveIntensity: .22 }), espuma = mat(0x30353f, { roughness: 1 }), verdeL = new THREE.MeshBasicMaterial({ color: 0x46e08a }), rubroL = new THREE.MeshBasicMaterial({ color: 0xff4d55 }), madeiraC = mat(0x7a5a3c, { roughness: .6 });
            const por = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; return o; };
            const placaR = (w, h, d, r, m, b = .006) => { // peça de cantos redondos e arestas boleadas, com a frente para +z
                const a = w / 2 - b, c = h / 2 - b, q = Math.max(.001, Math.min(r, a, c)), f = new THREE.Shape(); f.moveTo(-a + q, -c); f.lineTo(a - q, -c); f.quadraticCurveTo(a, -c, a, -c + q); f.lineTo(a, c - q); f.quadraticCurveTo(a, c, a - q, c); f.lineTo(-a + q, c); f.quadraticCurveTo(-a, c, -a, c - q); f.lineTo(-a, -c + q); f.quadraticCurveTo(-a, -c, -a + q, -c);
                const e = Math.max(.001, d - 2 * b); return new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: e, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: movel ? 1 : 2, curveSegments: movel ? 3 : 5 }).translate(0, 0, -e / 2), m); };
            const cilC = (r1, r2, h, m, n = LADO) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n), m), fio = (pts, r, m) => { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q))), movel ? 10 : 22, r, 6), m); o.castShadow = true; return o; };
            /* uma só folha com tudo o que está impresso ou aceso: ecrãs, papéis, teclados, a mesa de som */
            const F = 2048, E9 = movel ? .5 : 1, FOLHA = { jogo: [0, 0, 640, 360], quatro: [644, 0, 640, 360], direto: [1288, 0, 640, 400], som: [0, 404, 640, 400], ondas: [644, 404, 640, 400], ficha: [1288, 404, 640, 400], papel1: [0, 808, 360, 508], papel2: [364, 808, 360, 508], placar: [728, 808, 600, 300], teclas: [1332, 808, 640, 230], mesa: [728, 1112, 900, 520], rack: [0, 1320, 480, 640], relogio: [484, 1640, 300, 300], quadro: [788, 1640, 640, 400], comando: [1632, 1112, 400, 300], tomada: [1632, 1416, 160, 80], horas: [1632, 1500, 320, 120] };
            const tela = pintar(F * E9, F * E9, () => { }), pintaTudo = () => { const c = tela.image.getContext('2d'); c.setTransform(E9, 0, 0, E9, 0, 0); c.clearRect(0, 0, F, F);
                const em = (k, f) => { const [x, y, w, h] = FOLHA[k]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); f(w, h); c.restore(); }, ret = (cor, x, y, w, h) => { c.fillStyle = cor; c.fillRect(x, y, w, h); }, txt = (t, x, y, q, cor, a = 'left', n = 1) => { c.fillStyle = cor; c.font = `${q}px Gilroy-${n ? 'Bold' : 'Regular'}, Arial`; c.textAlign = a; c.textBaseline = 'middle'; c.fillText(t, x, y); }, bola = (cor, x, y, r) => { c.fillStyle = cor; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
                const relva = (x, y, w, h, g, semente = 1) => { // o campo visto pela câmara: riscas do corte, linhas e jogadores
                    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); ret('#5d6f58', 0, 0, w, h * .2); for (let i = 0; i < 90; i++) ret(['#c9d2dd', '#2456a8', '#8c96a3', '#1b3f84'][(i * 7 + semente) % 4], (i * 37 % 97) / 97 * w, h * (.03 + (i * 13 % 11) / 80), w * .008, h * .018); ret('#17479e', 0, h * .17, w, h * .045);
                    for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#3f8f3e' : '#378338'; c.beginPath(); const a = i / 9, b = (i + 1) / 9; c.moveTo(w * a, h * .21); c.lineTo(w * b, h * .21); c.lineTo(w * (b * 1.5 - .25 + g), h); c.lineTo(w * (a * 1.5 - .25 + g), h); c.fill(); }
                    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = Math.max(1.4, w * .005); c.beginPath(); c.moveTo(w * .5, h * .21); c.lineTo(w * (.5 + g), h); c.stroke(); c.beginPath(); c.ellipse(w * (.5 + g * .4), h * .5, w * .17, h * .13, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(w * .02, h * .3); c.lineTo(w * .2, h * .3); c.lineTo(w * .13, h * .78); c.lineTo(0, h * .78); c.stroke();
                    for (let i = 0; i < 15; i++) { const px = w * (.1 + (i * 29 + semente * 17) % 83 / 100), py = h * (.3 + (i * 41 + semente * 7) % 59 / 100), t = h * (.045 + py / h * .05); c.fillStyle = 'rgba(0,30,0,.3)'; c.fillRect(px - t * .2, py + t * .95, t * .8, t * .14); ret(i % 2 ? '#1e4fb4' : '#e8ebef', px - t * .22, py, t * .44, t * .5); ret(i % 2 ? '#ffffff' : '#1c1f27', px - t * .2, py + t * .5, t * .4, t * .22); bola('#c99a78', px, py - t * .1, t * .15); }
                    c.restore(); };
                em('jogo', (w, h) => { relva(0, 0, w, h, .06, 3); c.strokeStyle = '#ff3b46'; c.lineWidth = 4; c.beginPath(); c.moveTo(w * .3, h * .21); c.lineTo(w * .2, h); c.stroke(); c.strokeStyle = '#35a8ff'; c.beginPath(); c.moveTo(w * .318, h * .21); c.lineTo(w * .224, h); c.stroke(); ret('rgba(10,16,36,.88)', 14, 12, 236, 40); txt('GRC  1 - 0  VIS', 26, 33, 23, '#fff'); txt('67:12', 178 + 58, 33, 19, '#ffd23f', 'right'); ret('#e2202d', w - 92, 12, 78, 34); txt('VAR', w - 53, 30, 22, '#fff', 'center'); });
                em('quatro', (w, h) => { [0, 1, 2, 3].forEach(i => { const x = i % 2 * w / 2, y = (i > 1) * h / 2; relva(x + 2, y + 2, w / 2 - 4, h / 2 - 4, [-.25, .2, 0, .35][i], i * 5 + 1); ret('rgba(0,0,0,.7)', x + 8, y + 8, 74, 22); txt(`CAM ${i + 1}`, x + 15, y + 20, 15, '#fff'); }); });
                em('direto', (w, h) => { ret('#eef2f8', 0, 0, w, h); ret('#17479e', 0, 0, w, 58); txt('EM DIRETO', 22, 31, 24, '#fff'); bola('#ff4d55', w - 26, 30, 9); ret('#fff', 20, 74, w - 40, 104); txt('CRUZADO CANICENSE', 40, 126, 23, '#0a2a72'); txt('1 - 0', w * .62, 126, 46, '#0a2a72', 'center'); txt('VISITANTE', w - 40, 126, 20, '#5b6578', 'right'); [["67'", 'Livre à entrada da área'], ["58'", 'GOLO do Cruzado Canicense!'], ["51'", 'Canto do lado da bancada'], ["46'", 'Começa a segunda parte']].forEach(([a, b], i) => { ret(i === 1 ? '#dfeaff' : '#fff', 20, 190 + i * 50, w - 40, 44); txt(a, 36, 213 + i * 50, 20, '#17479e'); txt(b, 92, 213 + i * 50, 19, '#28324a', 'left', 0); }); });
                em('som', (w, h) => { ret('#15181f', 0, 0, w, h); ret('#232834', 0, 0, w, 36); txt('RELATO · A GRAVAR', 40, 19, 17, '#dfe5ee'); bola('#ff3b46', 22, 18, 7); [0, 1].forEach(n => { ret('#1c212b', 12, 50 + n * 122, w - 24, 112); c.fillStyle = n ? '#46b3dc' : '#46e08a'; for (let i = 0; i < 150; i++) { const a = 6 + 44 * Math.abs(Math.sin(i * .37 + n) * Math.sin(i * .083 + n * 2)); c.fillRect(20 + i * 4, 106 + n * 122 - a, 2.6, a * 2); } }); for (let n = 0; n < 2; n++) for (let i = 0; i < 40; i++) ret(i > (n ? 27 : 31) ? '#2a303c' : i > 33 ? '#ff4d55' : i > 26 ? '#ffd23f' : '#46e08a', 20 + i * 15, 310 + n * 36, 11, 24); });
                em('ondas', (w, h) => { ret('#0d0f14', 0, 0, w, h); [0, 1].forEach(n => { for (let i = 0; i < 210; i++) { const a = (6 + 32 * Math.abs(Math.sin(i * .9 + n) * Math.cos(i * .13 + n * 3))) * (i % 13 === 0 ? 1.35 : 1); c.fillStyle = n ? ['#ff8a3d', '#ffd23f'][i % 2] : ['#3da5ff', '#7de0ff'][i % 2]; c.fillRect(i * 3.05, 60 + n * 84 - a, 2.2, a * 2); } ret('#1b1f28', n * w / 2 + 4, 200, w / 2 - 8, 66); txt(n ? 'HINO DO CLUBE' : 'ENTRADA DAS EQUIPAS', n * w / 2 + 16, 222, 17, '#fff'); txt(n ? '128.0 BPM' : '124.0 BPM', n * w / 2 + 16, 248, 15, '#8fa0b8'); }); ret('#ff3b46', w / 2 - 1, 8, 3, 184); for (let i = 0; i < 6; i++) { ret(i % 2 ? '#14171e' : '#191d26', 4, 276 + i * 20, w - 8, 19); txt(['Aquecimento', 'Golo!', 'Intervalo 1', 'Intervalo 2', 'Apito final', 'Marcha'][i], 14, 286 + i * 20, 13, i === 1 ? '#ffd23f' : '#b9c4d6', 'left', 0); txt('3:2' + i, w - 16, 286 + i * 20, 13, '#8fa0b8', 'right', 0); } });
                em('ficha', (w, h) => { ret('#f3f5f8', 0, 0, w, h); ret('#0a2a72', 0, 0, w, 50); txt('FICHA DE JOGO', 20, 27, 23, '#fff'); [0, 1].forEach(n => { const x = 18 + n * (w / 2 - 6); ret('#fff', x, 64, w / 2 - 28, 320); txt(n ? 'VISITANTE' : 'CRUZADO CANICENSE', x + 12, 84, 16, '#17479e'); for (let i = 0; i < 11; i++) { ret(i % 2 ? '#eef2f8' : '#fff', x + 6, 100 + i * 25, w / 2 - 40, 24); txt(i + 1, x + 24, 112 + i * 25, 14, '#0a2a72', 'center'); ret('#b8c1cf', x + 46, 108 + i * 25, 90 + (i * 37 + n * 23) % 90, 7); if ((i + n) % 5 === 3) ret('#ffd23f', x + w / 2 - 60, 104 + i * 25, 11, 16); } }); });
                ['papel1', 'papel2'].forEach((k, n) => em(k, (w, h) => { ret('#fdfdfb', 0, 0, w, h); if (autocol.im.naturalWidth) c.drawImage(autocol.im, 20, 18, 46, 54); txt(n ? 'EQUIPAS' : 'RELATÓRIO DO DELEGADO', 80, 46, n ? 26 : 18, '#1b2230'); c.strokeStyle = '#8b94a3'; c.lineWidth = 1.5; for (let i = 0; i < 15; i++) { const y = 96 + i * 26; c.strokeRect(20, y, w - 40, 26); ret('#59626f', 58, y + 11, 70 + (i * 53 + n * 31) % 120, 4); txt(i + 1, 38, y + 14, 13, '#39414f', 'center'); } c.beginPath(); c.moveTo(48, 105); c.lineTo(48, 480); c.stroke(); }));
                em('placar', (w, h) => { ret('#0b0d11', 0, 0, w, h); [['10', '#ff3a36'], ['17', '#3dff7c']].forEach(([t, cor], n) => { c.save(); c.shadowColor = cor; c.shadowBlur = 18; txt(t, w * (.27 + n * .46), h * .54, 220, cor, 'center'); c.restore(); }); c.fillStyle = 'rgba(11,13,17,.55)'; for (let x = 0; x < w; x += 12) c.fillRect(x, 0, 3, h); for (let y = 0; y < h; y += 12) c.fillRect(0, y, w, 3); });
                em('teclas', (w, h) => { ret('#22262e', 0, 0, w, h); for (let l = 0; l < 5; l++) for (let i = 0; i < 14; i++) { ret('#0f1116', 10 + i * 44.6, 8 + l * 44, 39, 38); ret('#3a404b', 27 + i * 44.6, 22 + l * 44, 6, 7); } ret('#0f1116', 188, 184, 218, 38); });
                em('mesa', (w, h) => { ret('#23272f', 0, 0, w, h); for (let i = 0; i < 16; i++) { const x = 14 + i * 47; ret(i % 2 ? '#2a2f39' : '#272c35', x, 8, 43, h - 16); [0, 1, 2, 3, 4].forEach(k => { bola('#0c0e12', x + 21, 34 + k * 42, 14); bola(['#c33', '#3a7bd5', '#3a7bd5', '#3a7bd5', '#e8ebef'][k], x + 21, 34 + k * 42, 10); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x + 21, 34 + k * 42); const g = i * 1.3 + k * 2.1; c.lineTo(x + 21 + 9 * Math.cos(g), 34 + k * 42 + 9 * Math.sin(g)); c.stroke(); }); ret('#46e08a', x + 6, 240, 14, 9); ret(i % 5 ? '#4a505c' : '#ff4d55', x + 24, 240, 14, 9); ret('#090a0d', x + 18, 266, 7, 196); ret('#f3f3ea', x + 5, 476, 33, 22); txt(i + 1, x + 21, 488, 15, '#1c2230', 'center'); } ret('#0c1626', 776, 16, 112, 96); for (let i = 0; i < 12; i++) ret('#46b3dc', 784 + i * 8.6, 104 - 12 - (i * 29 % 60), 6, 12 + i * 29 % 60); for (let k = 0; k < 2; k++) for (let i = 0; i < 14; i++) ret(i < 2 ? '#ff4d55' : i < 5 ? '#ffd23f' : '#46e08a', 796 + k * 40, 126 + i * 13, 24, 9); });
                em('rack', (w, h) => { ret('#0e1014', 0, 0, w, h); [[8, 88], [102, 88], [196, 130], [332, 130], [468, 74], [548, 84]].forEach(([y, a], n) => { ret(n % 2 ? '#262b34' : '#1c2028', 12, y, w - 24, a); [[24, y + 12], [w - 24, y + 12], [24, y + a - 12], [w - 24, y + a - 12]].forEach(([p, q]) => bola('#8c95a1', p, q, 5)); if (n === 2 || n === 3) { for (let i = 0; i < 22; i++) ret('#090a0d', 60 + i * 11, y + 22, 6, a - 44); [0, 1].forEach(i => { bola('#0a0b0e', 350 + i * 58, y + a / 2, 23); bola('#aeb5bd', 350 + i * 58, y + a / 2, 17); }); ret('#46e08a', 322, y + 16, 9, 9); } else if (n < 2) { ret('#08131f', 50, y + 22, 120, 44); txt(n ? '638.450' : '612.200', 110, y + 45, 24, '#7de0ff', 'center'); for (let i = 0; i < 8; i++) ret(i < 5 + n ? '#46e08a' : '#333a46', 190 + i * 15, y + 34, 10, 20); bola('#aeb5bd', 380, y + 44, 17); } else for (let i = 0; i < 12; i++) { ret('#07080b', 52 + i * 31, y + 22, 23, 28); ret(i % 3 ? '#46e08a' : '#ffb13d', 58 + i * 31, y + 12, 8, 5); } }); });
                em('relogio', (w, h) => { bola('#20242c', 150, 150, 149); bola('#fbfcfd', 150, 150, 134); for (let i = 0; i < 60; i++) { c.save(); c.translate(150, 150); c.rotate(i * Math.PI / 30); ret('#20242c', -(i % 5 ? 1.5 : 4), -126, i % 5 ? 3 : 8, i % 5 ? 9 : 22); c.restore(); } [[Math.PI * .22, 66, 11], [Math.PI * .9, 104, 8]].forEach(([a, l, e]) => { c.save(); c.translate(150, 150); c.rotate(a); ret('#20242c', -e / 2, -l, e, l + 14); c.restore(); }); c.save(); c.translate(150, 150); c.rotate(2.4); ret('#d8232f', -1.5, -112, 3, 138); c.restore(); bola('#d8232f', 150, 150, 7); });
                em('quadro', (w, h) => { ret('#fdfefe', 0, 0, w, h); txt('HOJE', 26, 40, 32, '#17479e'); ['14:00  abrir as cabines', '14:30  teste de som', '15:15  equipas', '16:00  início do jogo', '16:45  intervalo', '18:00  entrevistas'].forEach((t, i) => txt(t, 28, 92 + i * 46, 25, i === 3 ? '#d8232f' : '#28324a', 'left', 0)); c.strokeStyle = '#1f8a4c'; c.lineWidth = 4; c.strokeRect(402, 92, 210, 270); c.beginPath(); c.moveTo(402, 227); c.lineTo(612, 227); c.stroke(); c.beginPath(); c.arc(507, 227, 32, 0, 7); c.stroke(); c.strokeRect(457, 92, 100, 42); c.strokeRect(457, 320, 100, 42); [[507, 340], [430, 300], [480, 296], [534, 296], [586, 300], [450, 256], [507, 268], [564, 256], [440, 200], [507, 176], [574, 200]].forEach(([x, y]) => bola('#17479e', x, y, 9)); });
                em('comando', (w, h) => { ret('#1c2028', 0, 0, w, h); for (let l = 0; l < 3; l++) for (let i = 0; i < 6; i++) ret(['#3a404b', '#46b3dc', '#ffd23f', '#ff4d55', '#3a404b', '#46e08a'][(i + l * 2) % 6], 20 + i * 42, 20 + l * 44, 34, 34); bola('#08090c', 320, 90, 62); bola('#59616e', 320, 90, 50); bola('#23272f', 344, 72, 13); ret('#08131f', 20, 170, 240, 110); txt('REPETIÇÃO', 140, 200, 24, '#7de0ff', 'center'); txt('x 0,25', 140, 245, 40, '#fff', 'center'); });
                em('tomada', (w, h) => { ret('#f4f5f6', 0, 0, w, h); [40, 120].forEach(x => { bola('#d5d9de', x, 40, 29); bola('#fafbfc', x, 40, 25); bola('#22262e', x - 9, 40, 4.5); bola('#22262e', x + 9, 40, 4.5); }); });
                em('horas', (w, h) => { ret('#0b0d11', 0, 0, w, h); txt('67:12', w / 2, h / 2 + 5, 104, '#ff4d43', 'center'); }); tela.needsUpdate = true; sujo = true; };
            pintaTudo(); autocol.folhas.push(pintaTudo);
            const aceso = new THREE.MeshStandardMaterial({ map: tela, emissive: 0xffffff, emissiveMap: tela, emissiveIntensity: .75, roughness: .3, alphaTest: .4 }), papel = new THREE.MeshStandardMaterial({ map: tela, emissive: 0xffffff, emissiveMap: tela, emissiveIntensity: .18, roughness: .8, alphaTest: .4 }), folhasC = [[], []], O9 = new THREE.Object3D();
            const cola = (k, w, h, x, y, z, rx, ry, luz = 1, rz = 0) => { O9.rotation.order = 'YXZ'; O9.position.set(x, y, z); O9.rotation.set(rx, ry, rz); O9.updateMatrix(); const [a, b, c, d] = FOLHA[k], u1 = (a + 1) / F, u2 = (a + c - 1) / F, v1 = 1 - (b + d - 1) / F, v2 = 1 - (b + 1) / F; folhasC[luz ? 0 : 1].push({ M: O9.matrix.clone(), w, h, uv: [u1, v2, u2, v2, u1, v1, u2, v1] }); }; // um retângulo da folha: ry = PI fica virado para quem está sentado; rx = -PI/2 deitado
            const deita = -Math.PI / 2, PI = Math.PI;
            const cadeiraC = (x, z, ry = 0, sobe = 0) => { // cadeira de escritório: estrela de cinco pés com rodas, êmbolo, assento e costas estofados e braços
                const g = new THREE.Group(), y = .56 + sobe, a = (o, ...q) => g.add(por(o, ...q));
                for (let i = 0; i < 5; i++) { const t = i * PI * .4 + .3, X = Math.sin(t), Z = Math.cos(t); g.add(tuboDe([0, .115, 0], [X * .27, .075, Z * .27], .017, plast)); a(new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), pretoC), X * .275, .03, Z * .275); }
                a(cilC(.038, .042, .15, plast), 0, .17, 0); a(cilC(.018, .018, y - .28, metalC), 0, (y + .16) / 2, 0); a(caixa(.2, .035, .24, plast), 0, y - .055, -.01); a(cilC(.007, .007, .17, metalC, 8), .17, y - .055, .05, 0, 0, PI / 2);
                a(placaR(.49, .47, .03, .11, plast), 0, y - .025, 0, PI / 2); a(placaR(.48, .46, .075, .11, tecido, .022), 0, y + .02, .005, PI / 2);
                a(caixa(.07, .34, .02, plast), 0, y + .13, -.275, -.1); a(placaR(.45, .54, .025, .1, plast), 0, y + .37, -.285, -.13); a(placaR(.43, .52, .07, .1, tecido, .022), 0, y + .37, -.258, -.13); a(placaR(.36, .17, .035, .07, tecido, .014), 0, y + .25, -.216, -.13); // com apoio para o fundo das costas
                [-1, 1].forEach(k => { a(caixa(.035, .21, .05, plast), k * .262, y + .07, -.02); a(placaR(.065, .26, .03, .03, pretoC), k * .262, y + .19, .01, PI / 2); }); g.position.set(x, CH, z); g.rotation.y = ry; cabine.add(g); };
            const ecra = (k, x, z, w, ry = 0) => { // monitor em pé próprio; ry vira-o para quem trabalha
                const h = w * .5625, g = new THREE.Group(), y = h / 2 + .1; g.add(por(placaR(w + .022, h + .026, .02, .01, pretoC, .003), 0, y, 0), por(placaR(w * .55, h * .55, .03, .03, plast), 0, y - .01, .022), por(caixa(.045, h * .5 + .08, .014, metalC), 0, (h * .5 + .08) / 2, .045), por(placaR(.24, .17, .012, .03, metalC, .003), 0, .006, .03, PI / 2)); g.position.set(x, TB, z); g.rotation.y = ry; cabine.add(g); cola(k, w, h, x - Math.sin(ry) * .0118, TB + y, z - Math.cos(ry) * .0118, 0, PI + ry); };
            const portatil = (k, x, z, ry = 0, alto = 0) => { const g = new THREE.Group(), t = .3; g.add(por(placaR(.34, .235, .016, .014, metalC, .003), 0, .009, 0, PI / 2), por(placaR(.34, .225, .008, .014, metalC, .002), 0, .121, .118 + Math.sin(t) * .1125, t)); g.position.set(x, TB + alto, z); g.rotation.y = ry; cabine.add(g); const D = (dx, dz) => [x + dx * Math.cos(ry) + dz * Math.sin(ry), z - dx * Math.sin(ry) + dz * Math.cos(ry)], [a, b] = D(0, .118 + Math.sin(t) * .1125 - .0062), [c, d] = D(0, .025); cola(k, .32, .2, a, TB + alto + .123, b, -t, PI + ry); cola('teclas', .3, .108, c, TB + alto + .0182, d, deita, PI + ry, 0); }; // a tampa abre para o vidro e o ecrã fica para quem está sentado
            const teclado = (x, z, ry = 0) => { cabine.add(por(placaR(.4, .135, .016, .012, plast, .003), x, TB + .01, z, PI / 2, 0, -ry)); cola('teclas', .385, .122, x, TB + .0192, z, deita, PI + ry, 0); }, rato = (x, z) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, 7, 0, PI / 2), pretoC); o.scale.set(.03, .026, .052); o.position.set(x, TB + .003, z); cabine.add(por(placaR(.2, .17, .003, .01, espuma, .001), x, TB + .002, z, PI / 2), o); };
            const fones = (x, y, z, ry = 0, deitados = true, micro = true) => { const g = new THREE.Group(); g.add(por(new THREE.Mesh(new THREE.TorusGeometry(.082, .009, 8, 22, PI), pretoC), 0, .01, 0), por(new THREE.Mesh(new THREE.TorusGeometry(.079, .013, 8, 14, PI * .5), espuma), 0, .01, 0, 0, 0, PI * .25)); [-1, 1].forEach(k => { g.add(por(cilC(.037, .037, .024, plast), k * .083, -.02, 0, 0, 0, PI / 2), por(new THREE.Mesh(new THREE.TorusGeometry(.027, .011, 8, 16), espuma), k * .068, -.02, 0, 0, PI / 2)); }); if (micro) { g.add(fio([[-.09, -.03, .01], [-.095, -.07, .05], [-.06, -.095, .09], [-.02, -.095, .1]], .003, metalC), por(new THREE.Mesh(new THREE.SphereGeometry(.014, 10, 8), espuma), -.015, -.095, .1)); } g.position.set(x, y, z); g.rotation.set(deitados ? -PI / 2 + .12 : 0, 0, 0); const h = new THREE.Group(); h.add(g); g.position.set(0, 0, 0); h.position.set(x, y, z); h.rotation.y = ry; cabine.add(h); };
            const microC = (x, z, k = 1) => { cabine.add(por(cilC(.045, .052, .022, pretoC), x, TB + .011, z), fio([[x, TB + .02, z], [x, TB + .16, z + .01], [x - k * .02, TB + .26, z - .04], [x - k * .04, TB + .3, z - .12]], .005, metalC)); const o = new THREE.Mesh(new THREE.CapsuleGeometry(.019, .03, 6, 12), espuma); cabine.add(por(o, x - k * .044, TB + .305, z - .14, PI / 2 - .3)); };
            const garrafas = [], tampas = [], canecas = (x, z, cor) => { const m = mat(cor, { roughness: .35 }); cabine.add(por(cilC(.036, .033, .09, m), x, TB + .045, z), por(cilC(.031, .031, .004, mat(0x2b1a10, { roughness: .3 })), x, TB + .089, z), por(new THREE.Mesh(new THREE.TorusGeometry(.024, .006, 6, 12), m), x + .042, TB + .047, z)); }, agua = (x, z) => { garrafas.push([x, TB + .09, z]); tampas.push([x, TB + .207, z]); };
            const radio = (x, z, ry = .4) => { cabine.add(por(placaR(.056, .115, .032, .01, pretoC, .004), x, TB + .064, z, -.05, ry), por(cilC(.005, .006, .1, pretoC, 8), x - .016, TB + .168, z), por(cilC(.007, .007, .014, metalC, 8), x + .014, TB + .128, z)); };
            const teto = (x, l) => { cabine.add(por(placaR(l, .3, .02, .01, brancoP, .003), x, topoCab - .062, zmF - .1, PI / 2)); const o = new THREE.Mesh(new THREE.PlaneGeometry(l - .04, .26).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff6e2 })); o.position.set(x, topoCab - .0735, zmF - .1); cabine.add(o); };
            for (let n = 0; n < 4; n++) { const x = meio4(n), L = vao4 - .1; teto(x, 1.15); // luz no teto, calha com tomadas ao longo do balcão e na parede de trás, rodapé
                cabine.add(caixa(L, .055, .03, brancoP, x, TB + .05, frenteCab - .125), caixa(L, .06, .03, brancoP, x, CH + 1, zP + .015), caixa(L, .08, .014, plast, x, CH + .04, zP + .007), caixa(L, .05, .012, madeiraC, x, TB - .035, zm - .278)); [-.6, .1, .6].forEach(d => cola('tomada', .1, .05, x + d, CH + 1, zP + .031, 0, 0, 0)); [-.28, .5].forEach(d => cola('tomada', .1, .05, x + d, TB + .05, frenteCab - .1405, 0, PI, 0)); }
            const arCond = x => { cabine.add(por(placaR(.8, .27, .19, .05, brancoP, .012), x, topoCab - .3, zP + .1), caixa(.72, .012, .06, plast, x, topoCab - .425, zP + .16), caixa(.02, .006, .004, verdeL, x + .32, topoCab - .36, zP + .197)); };
            { // média: dois comentadores, com portátil, auscultadores com microfone, caixa de relato e câmara ao meio
                const x = meio4(0); [-.42, .42].forEach((d, n) => { cadeiraC(x + d, zg, n ? -.22 : .16); portatil(n ? 'som' : 'direto', x + d, zm - .1, n ? -.08 : .08); fones(x + d - .27 * (n ? -1 : 1), TB + .03, zm + .02, n ? .5 : -.4); microC(x + d + .22 * (n ? -1 : 1), zm + .15, n ? -1 : 1); agua(x + d + .3 * (n ? 1 : -1), zm + .19); });
                cabine.add(por(placaR(.2, .16, .05, .01, plast, .004), x, TB + .027, zm - .1, PI / 2)); [[-.06, verdeL], [0, rubroL], [.06, verdeL]].forEach(([d, m]) => cabine.add(por(cilC(.009, .009, .012, m, 10), x + d, TB + .056, zm - .06))); [-.05, .05].forEach(d => cabine.add(por(cilC(.017, .019, .02, metalC), x + d, TB + .062, zm - .13)));
                { const y = TB + .5, z = zm + .1, g = new THREE.Group(), a = (o, ...q) => g.add(por(o, ...q)); [0, 1, 2].forEach(i => { const t = i * PI * 2 / 3 + .5; cabine.add(tuboDe([x, TB + .3, z], [x + Math.sin(t) * .13, TB + .006, z + Math.cos(t) * .13], .007, metalC)); }); cabine.add(por(cilC(.011, .011, .2, metalC), x, TB + .36, z), por(cilC(.03, .026, .04, pretoC), x, TB + .425, z)); a(placaR(.1, .12, .24, .02, plast), 0, 0, 0); a(cilC(.042, .036, .11, pretoC).rotateX(PI / 2), 0, .01, .16); a(cilC(.048, .048, .03, espuma).rotateX(PI / 2), 0, .01, .22); { const v = new THREE.Mesh(new THREE.CircleGeometry(.036, 20), mat(0x22355e, { roughness: .08, metalness: .5 })); a(v, 0, .01, .236); } a(cilC(.012, .012, .15, espuma).rotateX(PI / 2), 0, .1, .05); a(caixa(.012, .03, .03, plast), 0, .075, .04); a(caixa(.008, .07, .1, plast), -.09, .01, -.03, 0, .5); a(caixa(.012, .012, .006, rubroL), .035, .045, .122); g.position.set(x, y, z); g.rotation.set(.12, -.18, 0); cabine.add(g); } // a câmara, no tripé, a apontar ao campo
                cabine.add(por(placaR(.86, .56, .022, .012, metalC, .004), x - .28, CH + 1.5, zP + .012)); cola('quadro', .82, .51, x - .28, CH + 1.5, zP + .0245, 0, 0, 0); cola('relogio', .27, .27, x + .5, CH + 1.68, zP + .021, 0, 0, 0); cabine.add(por(cilC(.14, .14, .018, plast).rotateX(PI / 2), x + .5, CH + 1.68, zP + .01)); canecas(x + .17, zm - .2, 0x1d4f9c); cola('papel2', .2, .28, x - .12, TB + .0025, zm - .13, deita, PI + .2, 0);
            }
            { // videoárbitro: dois postos, cada um com dois ecrãs, comando de repetições e auscultadores; na parede, os dois ecrãs grandes
                const x = meio4(1); [-.42, .42].forEach((d, n) => { cadeiraC(x + d, zg, n ? .14 : -.12); ecra(n ? 'jogo' : 'quatro', x + d, zm + .1, .56, n ? -.12 : .12); teclado(x + d - .06, zm - .14); rato(x + d + .24, zm - .14); });
                cabine.add(por(placaR(.25, .19, .035, .012, plast, .004), x, TB + .03, zm + .02, PI / 2 - .14)); cola('comando', .235, .176, x, TB + .0495, zm + .02, deita + .14, PI, 1); fones(x + .76, TB + .03, zm + .08, .9); fones(x - .76, TB + .03, zm + .08, -.9); agua(x + .72, zm + .2); agua(x - .7, zm + .2); radio(x + .02, zm + .19);
                [-.41, .41].forEach((d, n) => { cabine.add(por(placaR(.76, .44, .045, .012, pretoC, .004), x + d, CH + 1.52, zP + .035), caixa(.012, .006, .004, rubroL, x + d + .34, CH + 1.306, zP + .059)); cola(n ? 'quatro' : 'jogo', .735, .413, x + d, CH + 1.522, zP + .0585, 0, 0); }); cabine.add(fio([[x - .41, CH + 1.3, zP + .02], [x - .38, CH + 1.15, zP + .025], [x - .41, CH + 1.03, zP + .025]], .006, pretoC), fio([[x + .41, CH + 1.3, zP + .02], [x + .44, CH + 1.15, zP + .025], [x + .41, CH + 1.03, zP + .025]], .006, pretoC));
            }
            { // delegado e quem o ajuda: ficha de jogo, portátil, rádios, impressora e a placa das substituições
                const x = meio4(2); cadeiraC(x - .4, zg, .1); cadeiraC(x + .42, zg, -.2); portatil('ficha', x - .4, zm - .06, .05); cola('papel1', .21, .297, x + .02, TB + .0025, zm - .1, deita, PI - .06, 0); cola('papel2', .21, .297, x + .42, TB + .0055, zm - .12, deita, PI + .05, 0); cabine.add(por(placaR(.23, .32, .004, .01, madeiraC, .001), x + .42, TB + .0025, zm - .12, PI / 2, 0, -.05), por(caixa(.08, .008, .02, metalC), x + .42, TB + .008, zm + .03), por(cilC(.004, .004, .145, tecido, 8), x + .24, TB + .006, zm - .14, PI / 2, 0, .4), por(cilC(.004, .004, .145, rubroL, 8), x + .62, TB + .006, zm - .16, PI / 2, 0, -.2));
                radio(x + .14, zm + .16); radio(x + .22, zm + .17, .1); agua(x - .72, zm + .18); agua(x + .72, zm + .16); canecas(x - .12, zm + .12, 0xf0f2f4); { const o = new THREE.Mesh(new THREE.TorusGeometry(.022, .008, 8, 16), metalC); cabine.add(por(o, x - .13, TB + .008, zm - .17, PI / 2), por(cilC(.02, .02, .012, pretoC), x - .13, TB + .007, zm - .17)); } // o cronómetro
                cabine.add(por(placaR(.52, .3, .05, .03, plast, .008), x + .42, CH + 1.56, zP + .03)); cola('placar', .47, .235, x + .42, CH + 1.56, zP + .0565, 0, 0); [-.2, .2].forEach(d => cabine.add(fio([[x + .42 + d - .05, CH + 1.71, zP + .03], [x + .42 + d, CH + 1.75, zP + .03], [x + .42 + d + .05, CH + 1.71, zP + .03]], .009, pretoC))); // a placa das substituições, pendurada
                [1.34, 1.72].forEach(h => cabine.add(caixa(.78, .02, .2, madeiraC, x - .4, CH + h, zP + .1), ...[-.3, .3].map(d => caixa(.02, .09, .16, metalC, x - .4 + d, CH + h - .055, zP + .08)))); [0x1d4f9c, 0x1d4f9c, 0xf0f2f4, 0x1d4f9c, 0xc6252f, 0xf0f2f4, 0x2a2e36].forEach((cor, i) => { const m = mat(cor, { roughness: .6 }); cabine.add(por(caixa(.05, .25, .17, m), x - .74 + i * .056, CH + 1.475, zP + .1), caixa(.03, .05, .002, brancoP, x - .74 + i * .056, CH + 1.52, zP + .1862)); }); cabine.add(por(placaR(.3, .19, .16, .02, brancoP, .008), x - .19, CH + 1.445, zP + .11), caixa(.1, .03, .003, rubroL, x - .19, CH + 1.45, zP + .1915), caixa(.03, .1, .003, rubroL, x - .19, CH + 1.45, zP + .1915), por(cilC(.05, .05, .06, plast), x - .19, CH + 1.79, zP + .1)); { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(.11, movel ? 1 : 3), brancoP); cabine.add(por(o, x - .62, CH + 1.84, zP + .11)); for (let i = 0; i < 7; i++) { const a = [[0, 0, 1], [.85, .2, .5], [-.85, .2, .5], [0, .9, .45], [0, -.9, .45], [.6, .75, -.1], [-.6, .75, -.1]][i], v = new THREE.Vector3(...a).normalize(), q = new THREE.Mesh(new THREE.CircleGeometry(.034, 5), pretoC); q.position.set(x - .62, CH + 1.84, zP + .11).addScaledVector(v, .1115); q.lookAt(q.position.clone().add(v)); cabine.add(q); } } // dossiês, primeiros socorros e a bola do jogo
            }
            { // som: controlador de dois pratos, mesa de 16 canais, portátil num suporte, colunas de escuta, microfones sem fios e o armário dos amplificadores
                const x = meio4(3), zc9 = zm - .07, g = new THREE.Group(), a = (o, ...q) => g.add(por(o, ...q)); cadeiraC(x + .02, zg - .03, 0, .04);
                a(placaR(.7, .34, .05, .014, pretoC, .005), 0, .03, 0, PI / 2); [-.225, .225].forEach(d => { a(cilC(.098, .1, .016, plast, movel ? 20 : 36), d, .063, .02); a(cilC(.088, .088, .006, metalC, movel ? 20 : 36), d, .073, .02); a(cilC(.05, .05, .003, pretoC, 24), d, .0775, .02); a(caixa(.006, .003, .03, brancoP), d + .02, .079, .055, 0, .5); for (let i = 0; i < 8; i++) a(caixa(.026, .006, .02, [verdeL, rubroL][(i + (d > 0)) % 3 ? 0 : 1]), d - .054 + (i % 4) * .036, .058, -.105 - (i > 3) * .027); a(caixa(.008, .003, .1, plast), d * 1.47, .057, 0); a(caixa(.022, .014, .012, brancoP), d * 1.47, .063, d * .08); });
                for (let i = 0; i < 4; i++) [-.04, .04].forEach(d => a(cilC(.009, .011, .018, metalC, 12), d, .064, .13 - i * .036)); [-.04, .04].forEach((d, n) => { a(caixa(.006, .003, .08, plast), d, .057, -.06); a(caixa(.02, .014, .011, brancoP), d, .063, -.05 - n * .03); }); a(caixa(.07, .003, .006, plast), 0, .057, -.13); a(caixa(.011, .014, .02, brancoP), .01, .063, -.13); g.position.set(x + .06, TB, zc9); cabine.add(g);
                { const xM = x - .585, w = .46, f = .3; cabine.add(por(placaR(w, f, .06, .012, plast, .005), xM, TB + .055, zm - .02, PI / 2 - .16)); cola('mesa', w - .02, f - .02, xM, TB + .0865, zm - .025, deita + .16, PI); const P = [], K = [], c = Math.cos(.16), s9 = Math.sin(.16); for (let i = 0; i < 16; i++) { const px = xM + (w - .02) * (.5 - (14 + i * 47 + 21.5) / 900), v = .52 + ((i * 7) % 11) / 11 * .3, u = (f - .02) * (.5 - v); P.push([px, TB + .092 + u * s9, zm - .025 + u * c, 1, i === 15 ? 0xd8232f : 0xf0f2f4, 0, -.16]); [0, 1, 2, 3, 4].forEach(k => { const q = (f - .02) * (.5 - (34 + k * 42) / 520); K.push([px, TB + .091 + q * s9, zm - .025 + q * c, 1, [0xc33333, 0x3a7bd5, 0x3a7bd5, 0x3a7bd5, 0xe8ebef][k], 0, -.16]); }); } cabine.add(repetir(new THREE.BoxGeometry(.012, .012, .017), mat(0xffffff, { roughness: .5 }), P, true)); if (!movel) cabine.add(repetir(new THREE.CylinderGeometry(.0045, .0055, .011, 10), mat(0xffffff, { roughness: .5 }), K, true)); }
                [-.12, .12].forEach(d => cabine.add(tuboDe([x + .6 + d, TB, zm + .12], [x + .6 + d, TB + .13, zm + .1], .006, metalC), tuboDe([x + .6 + d, TB, zm - .06], [x + .6 + d, TB + .13, zm + .1], .006, metalC))); cabine.add(por(caixa(.3, .008, .22, metalC), x + .6, TB + .134, zm + .04)); portatil('ondas', x + .6, zm + .03, .2, .139);
                [-.36, .36].forEach(d => { const X = x + .06 + d * .8, z = zm + .2; cabine.add(por(placaR(.14, .22, .13, .01, pretoC, .004), X, TB + .115, z), por(cilC(.05, .042, .012, espuma).rotateX(PI / 2), X, TB + .08, z - .066), por(cilC(.018, .018, .01, metalC).rotateX(PI / 2), X, TB + .172, z - .066), caixa(.006, .006, .003, verdeL, X + .05, TB + .018, z - .0665)); });
                [0, 1].forEach(i => { const X = x + .74, z = zm - .2 + i * .06; cabine.add(por(cilC(.017, .012, .17, plast), X, TB + .025, z, 0, 0, PI / 2 - .05), por(new THREE.Mesh(new THREE.SphereGeometry(.026, 14, 10), metalC), X - .1, TB + .026, z)); }); agua(x + .4, zm + .21); fones(x - .38, TB + .03, zm + .17, .3, true, false);
                { const X = x + .5, z = zP + .24; cabine.add(por(caixa(.5, .74, .44, pretoC), X, CH + .43, z), ...[-.2, .2].flatMap(d => [-.16, .16].map(e => por(cilC(.022, .022, .03, plast).rotateZ(PI / 2), X + d, CH + .025, z + e)))); cola('rack', .47, .68, X, CH + .43, z + .2215, 0, 0); cabine.add(por(placaR(.42, .3, .1, .012, plast, .004), X, CH + .852, z, PI / 2), caixa(.3, .03, .003, verdeL, X, CH + .85, z + .1505)); [-.12, .12].forEach(d => cabine.add(por(cilC(.004, .005, .2, pretoC, 8), X + d, CH + 1, z - .1))); } // amplificadores e recetores dos microfones
                { const q = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) q.push([x - .72 + i * .2, CH + 1.24 + j * .2, zP + .028, 1, (i + j) % 2 ? 0x27458f : 0x30353f, PI / 4 * 0]); const m = repetir(new THREE.ConeGeometry(.137, .055, 4, 1).rotateY(PI / 4).rotateX(PI / 2), mat(0xffffff, { roughness: 1, flatShading: true }), q, true); m.castShadow = false; cabine.add(m); } // espuma acústica na parede
                for (let i = 0; i < 4; i++) cabine.add(por(new THREE.Mesh(new THREE.TorusGeometry(.1 - i * .006, .008, 6, movel ? 16 : 28), pretoC), x + .66, CH + 1.36, zP + .02 + i * .011)); cabine.add(por(cilC(.007, .007, .07, metalC, 8).rotateX(PI / 2), x + .66, CH + 1.455, zP + .035)); // cabo enrolado
                cabine.add(por(placaR(.36, .13, .03, .008, plast, .003), x + .56, CH + 1.72, zP + .015)); cola('horas', .33, .11, x + .56, CH + 1.72, zP + .0312, 0, 0); // o tempo de jogo
            }
            arCond(meio4(0) + .1); arCond(meio4(3) - .2);
            { const v = new THREE.MeshStandardMaterial({ color: 0xcfe9f6, transparent: true, opacity: .45, roughness: .1, depthWrite: false }), P = [[0, -.09], [.03, -.09], [.032, -.08], [.032, .02], [.029, .05], [.013, .085], [.012, .105]].map(q => new THREE.Vector2(...q)), o = repetir(new THREE.LatheGeometry(P, 14), v, garrafas, true); o.castShadow = false; cabine.add(o, repetir(new THREE.CylinderGeometry(.0145, .0145, .018, 12), mat(0x1d4f9c, { roughness: .5 }), tampas, true)); }
            cabine.traverse(o => { if (o.isInstancedMesh) o.frustumCulled = false; });
            folhasC.forEach((lista, n) => { const P = [], N = [], U = [], I = [], v = new THREE.Vector3(); lista.forEach(({ M, w, h, uv }, i) => { [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b]) => { v.set(a * w / 2, b * h / 2, 0).applyMatrix4(M); P.push(v.x, v.y, v.z); v.set(0, 0, 1).transformDirection(M); N.push(v.x, v.y, v.z); }); U.push(...uv); const k = i * 4; I.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); cabine.add(new THREE.Mesh(g, n ? papel : aceso)); });
        }
        { // o DJ, sentado à mesa do som; só aparece depois de se chegar às cabines
            const g = dj, c = new THREE.Group(); c.position.set(meio4(3) + .02, meiaAlt, 0); c.add(g); cena.add(c); c.visible = false; postos[3] = { c, g }; postos.z = zg;
            const pele = mat(0xc99a78), camisola = mat(0x1f4fb0), calcas = mat(0x23293a), tenis = mat(0xe9edf1), busto = new THREE.Mesh(new THREE.CapsuleGeometry(.2, .3, 6, 18).scale(1.12, 1, .82), camisola), cab = new THREE.Group(), p = (geo, m, pai, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; pai.add(o); return o; };
            busto.position.y = .03; cab.position.y = .54; p(new THREE.CylinderGeometry(.055, .065, .12, 12), pele, dj, 0, .385, 0);
            p(new THREE.SphereGeometry(.125, 20, 16).scale(.92, 1.14, 1), pele, cab, 0, 0, 0); // a cara lisa, como a do resto da gente
            const arcoF = new THREE.Mesh(new THREE.TorusGeometry(.148, .012, 8, 22, Math.PI), pretoC); arcoF.position.y = .01; cab.add(arcoF);
            [-1, 1].forEach(k => { const o = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .035, 16).rotateZ(Math.PI / 2), pretoC); o.position.set(k * .135, 0, 0); cab.add(o); const b = new THREE.Group(), mao = new THREE.Mesh(new THREE.CapsuleGeometry(.036, .3, 4, 10).rotateX(Math.PI / 2).translate(0, 0, .26), pele), manga = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .14, 4, 12).rotateX(Math.PI / 2).translate(0, 0, .07), camisola); b.add(mao, manga); b.position.set(k * .225, .2, 0); b.rotation.x = .8; dj.add(b); dj.userData[k] = b;
                p(new THREE.CapsuleGeometry(.075, .3, 4, 12).rotateX(Math.PI / 2), calcas, dj, k * .1, -.31, .2); p(new THREE.CapsuleGeometry(.056, .34, 4, 12), calcas, dj, k * .1, -.58, .38); p(new THREE.CapsuleGeometry(.045, .13, 4, 10).rotateX(Math.PI / 2), tenis, dj, k * .1, -.9 + .02, .43); });
            dj.add(busto, cab); dj.userData.cab = cab; dj.position.set(0, .02, zg + .02);
        }
    }
    [-1, 1].forEach(k => { // uma porta de cada lado: chapa em baixo, vidro em cima
        const x = CX + k * (CL / 2 - .038), [p1, p2] = portaZ, ARO = .04, d1 = p1 + ARO, d2 = p2 - ARO, z = (d1 + d2) / 2, L = d2 - d1, H = topoCab - TOPO; // o aro vai direto até à laje
        [[p1, d1], [d2, p2]].forEach(([a, b]) => cabine.add(caixa(.088, H, b - a, caixilhoC, x, TOPO + H / 2, (a + b) / 2))); cabine.add(caixa(.088, ARO, L, caixilhoC, x, TOPO + H - ARO / 2, z)); // só o aro, embebido na parede
        folhaCab(x, d1, d2, H - ARO, vidroP, [k]); // a folha fica recolhida dentro do aro
    });
    [-1, 1].forEach(k => { // sistema de som: uma coluna de cada lado
        const x = CX + k * (CL / 2 + 1.75), z = FRENTE - FUNDO + .5, preto = mat(0x15171c), cone = mat(0x59616e, { roughness: .5 }), g = new THREE.Group(), cones = [];
        g.add(caixa(.66, 1.15, .5, preto, 0, 1.55, 0), tubo(.04, 1.4, preto, 0, .5, 0));
        [[-.24, .23], [.2, .15], [.43, .07]].forEach(([y, r]) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .7, .06, 18).rotateX(Math.PI / 2), cone); o.position.set(0, 1.5 + y, .26); g.add(o); cones.push(o); });
        g.position.set(x, TOPO, z); g.visible = false; cena.add(g); colunas.push({ g, cones });
    });
    bancada.add(cabine);

    // coberturas em arco, azuis por cima e cinzentas por baixo, com vigas curvas: [início, fim, frente, trás, altura atrás, quanto sobe]
    const chapa = mat(COBERTURA, { roughness: .6, side: THREE.DoubleSide }), forro = mat(0x8b9197, { side: THREE.DoubleSide, emissive: 0x3a4148, emissiveIntensity: 1.2 }), clara = mat(0x52a3df, { roughness: .6 }), beiral = mat(0x2a6fd0), viga = mat(0xc9ccd0), aco = mat(0xf1f2ee, { roughness: .7 }), acoE = mat(0xd2d5d3, { roughness: .8 }), alma9 = mat(0xa4a9ad, { roughness: .8 });
    const massaP = mat(0x9c9890, { roughness: 1 }), pinoM = mat(0x5d6268, { metalness: .5, roughness: .45 }), ESCORAS_N = [], PALA_C = 43.32 /* comprimento da pala da Central, medido no Google Maps; as outras duas encostam a ela */, SOBE_P = 1.1; // como na fotografia da rua: pilares mais altos do que antes, para as escoras saírem de cima da parede, na base do pilar, e subirem quase a prumo até à ponta da viga
    [[CX - PALA_C / 2 - 1.5, CX + PALA_C / 2 + 1.5 /* cobre 1,5 m de cada uma das outras, por causa da chuva */, -39.5, -53.85, TOPO + 4 + SOBE_P, .75, 1, 0, 0], [X1 + .3, CX - PALA_C / 2 - .1, -38.4, -49.2, TOPO2 + 4.45 + SOBE_P, .75, 0, .65, 0], [CX + PALA_C / 2 + .1, PALA2 - .2, -38.4, -49.2, TOPO2 + 4.45 + SOBE_P, .75, 0, 0, 2]].forEach(([a0, b0, z1, z2, y, sobe, convexa, antes, depois]) => { // antes e depois: quanto a pala passa para fora do primeiro e do último pilar
        const a = a0 - antes, b = b0 + depois, w = b - a, f = z1 - z2, N = 16, n = convexa ? 7 : 3 /* nas pontas são quatro pilares, com espaços iguais e afastados das beiras */, T0 = -(convexa ? .85 : .9) / f /* a pala passa 1,8 m para trás dos pilares, como na vista aérea */, arco = t => convexa ? sobe * (1 - (1 - t) * (1 - t)) + t * .25 : sobe * 1.18 * Math.max(0, t - .85 / f) ** 2 + .1 * t /* curva da frente até aos pilares; daí para trás segue a direito */; // a do meio é convexa, as laterais são côncavas
        const tira = (de, ate, cima, baixo) => { // faixa curva entre duas alturas, extrudida ao comprimento
            const q = new THREE.Shape();
            for (let i = 0; i <= N; i++) { const t = mistura(de, ate, i / N); q[i ? 'lineTo' : 'moveTo'](-t * f, arco(t) + cima); }
            for (let i = N; i >= 0; i--) { const t = mistura(de, ate, i / N); q.lineTo(-t * f, arco(t) + baixo); }
            return q;
        };
        const peca3 = (forma, comp, x, m) => {
            const o = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: comp, bevelEnabled: false }), m);
            o.rotation.y = Math.PI / 2;
            o.position.set(x, y, z2);
            o.castShadow = o.receiveShadow = true;
            cobertura.add(o);
        };
        peca3(tira(T0, 1, .16, .06), w, a, chapa);
        peca3(tira(T0, 1, .06, -.04), w, a, forro);
        
        peca3(tira(.985, 1.01, .15, -.22), w, a, beiral); peca3(tira(T0 - .006, T0 + .008, .15, -.16), w, a, beiral);
        { /* a chapa ondulada: cristas em relevo, da frente para trás, que se veem recortadas nas beiras */
            const PASSO = movel ? .42 : .3, nO = Math.round(w / PASSO), pO = w / nO, perfilO = [[0, 0], [.6, 0], [.7, .06], [.9, .06]], linha = []; for (let k = 0; k < nO; k++) perfilO.forEach(([u, h]) => linha.push([a + (k + u) * pO, h])); linha.push([b, 0]);
            const onda = (t0, t1, base, m, testa) => { const v = [], nT = Math.max(1, Math.round((t1 - t0) * (movel ? 8 : 12))), P = (q, t) => [q[0], y + arco(t) + base + q[1], z2 + t * f], quad = (A, B, C, D) => v.push(...A, ...B, ...C, ...A, ...C, ...D);
                for (let k = 1; k < linha.length; k++) { const l = linha[k - 1], q = linha[k]; for (let i = 0; i < nT; i++) { const ta = mistura(t0, t1, i / nT), tb = mistura(t0, t1, (i + 1) / nT); quad(P(l, ta), P(l, tb), P(q, tb), P(q, ta)); } if (testa !== undefined && (l[1] || q[1])) { const A = P(l, testa), B = P(q, testa); quad([A[0], A[1] - l[1] - .03, A[2]], A, B, [B[0], B[1] - q[1] - .03, B[2]]); } }
                const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = false; cobertura.add(o); };
            onda(T0 - .004, .34, .165, chapa, T0 - .004); onda(.34, .62, .165, clara); onda(.62, 1.008, .165, chapa, 1.008);
            if (!movel) onda(T0 + .01, .98, -.105, forro); // por baixo também se vê a ondulação
        }
        [a - .06, b - .06].forEach(x => peca3(tira(T0, 1, .26, -.16), .12, x, beiral));
        for (let i = 0; i <= n; i++) {
            const x = convexa ? mistura(MEIO1 + 2.5, MEIO2 - 2.7, i / n) : a0 > 0 ? mistura(MEIO2 + 3.1, 42.8, i / n) : mistura(-40.25, -23.7, i / n), X = x + .1, atrasM = convexa ? .95 : .85, tP = atrasM / f, ZP = z2 + atrasM; // por trás do muro
            peca3(tira(T0 + .012, .97, -.205, -.255), .44, X - .22, aco); peca3(tira(T0 + .012, .97, -.255, -.605), .07, X - .035, alma9); peca3(tira(T0 + .012, .97, -.605, -.655), .44, X - .22, aco); // travessão em calha I, da mesma espessura dos pilares: duas abas deitadas e a alma ao alto
            /* como nas fotografias: o pilar, em perfil de ferro, atravessa a cobertura; do topo saem dois tirantes, um para a frente e outro para trás, e por baixo uma escora vai do pilar à ponta da viga */
            const topoP = (convexa ? TOPO : TOPO2) + 6.95 + SOBE_P /* todos os pilares têm a mesma altura */, naPala = (t, d) => [X, y + arco(t) + d, z2 + t * f], tT = T0 + .012 + .17 / f /* na ponta de trás do travessão, com a sapata toda assente nele */, tF = .93 /* o tirante da frente vai até à beira da pala */, B = convexa ? TOPO : TOPO2, yE = B + 1.82 /* logo acima do muro */, H = topoP - B;
            [-1, 1].forEach(k => cobertura.add(caixa(.44, H, .05, aco, X, B + H / 2, ZP + k * .2))); cobertura.add(caixa(.07, H, .36, acoE, X, B + H / 2, ZP), caixa(.74, .03, .7, aco, X, B + .035, ZP) /* chapa de assentamento */, caixa(.8, .02, .76, massaP, X, B + .01, ZP) /* argamassa por baixo da chapa */, caixa(.5, .04, .5, aco, X, topoP + .02, ZP));
            [-.3, 0, .3].forEach(dx => [-1, 1].forEach(k => { // seis chumbadouros por pilar: anilha, porca sextavada e a ponta do varão de fora
                const px = X + dx, pz = ZP + k * .29; [[.036, .006, 12, .053, aco], [.027, .024, 6, .068, pinoM], [.0135, .05, 8, .1, pinoM]].forEach(([r9, h9, n9, y9, m9]) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r9, r9, h9, n9), m9); o.position.set(px, B + y9, pz); o.rotation.y = dx * 2 + k; cobertura.add(o); }); }));
            cobertura.add(caixa(.56, .05, .56, aco, X, y + arco(tP) - .68, ZP)); // chapa onde assenta a viga
            /* ancoragens como nas fotografias: chapa soldada, garfo de duas chapas com um pino redondo a atravessar, e um anel onde começa o tubo */
            const roda9 = (P, D, r, h, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, movel ? 10 : 16), m); o.position.set(...P); if (D) o.rotation.x = Math.atan2(D[2], D[1]); else o.rotation.z = Math.PI / 2; o.castShadow = true; cobertura.add(o); };
            const tirante = (P, Q, r) => { const L = Math.hypot(Q[1] - P[1], Q[2] - P[2]), D = [0, (Q[1] - P[1]) / L, (Q[2] - P[2]) / L], em = (A, k, d) => [X, A[1] + D[1] * k * d, A[2] + D[2] * k * d];
                [[P, 1], [Q, -1]].forEach(([A, k]) => {
                    [-1, 1].forEach(l => { const c = caixa(.02, .27, .11, aco, X + l * .038, em(A, k, .085)[1], em(A, k, .085)[2]); c.rotation.x = Math.atan2(D[2], D[1]); cobertura.add(c); roda9([X + l * .066, A[1], A[2]], null, .046, .024, pinoM); }); // garfo e cabeças do pino
                    roda9([X, A[1], A[2]], null, .028, .17, pinoM); roda9(em(A, k, .235), D, r + .042, .04, aco); });
                cobertura.add(tuboDe(em(P, 1, .235), em(Q, -1, .235), r, aco)); };
            const T = k => [X, topoP - .16, ZP + k * .33], preso = P => { cobertura.add(caixa(.3, .17, .28, aco, P[0], P[1] - .0675, P[2]) /* sapata assente na folha, por entre as ondas */, caixa(.05, .22, .2, aco, P[0], P[1] + .09, P[2])); return [X, P[1] + .13, P[2]]; };
            tirante(preso(naPala(tF, .24)), T(1), .05); tirante(preso(naPala(tT, .24)), T(-1), .05);
            [-1, 1].forEach(k => cobertura.add(caixa(.05, .26, .22, aco, X, topoP - .16, ZP + k * .3))); // olhais no topo
            const E1 = [X, yE + .02, ZP - .35], E2 = naPala(tT, -.745); if (!convexa && a0 > 0) ESCORAS_N.push([E1, [X, E2[1] - .11, E2[2]]]); tirante(E1, [X, E2[1] - .11, E2[2]], .055);
            cobertura.add(caixa(.05, .24, .24, aco, X, yE, ZP - .32), caixa(.34, .03, .34, aco, X, E2[1] + .075, E2[2]), caixa(.05, .24, .3, aco, X, E2[1] - .05, E2[2]), caixa(.3, .09, .03, aco, X, E2[1] + .015, E2[2])); // em cima, as chapas fazem uma cruz por baixo da viga
        }
        for (let i = 1; i < 9; i++) { const t = i / 9; cobertura.add(caixa(w - .1, .1, .1, viga, (a + b) / 2, y + arco(t) - .155, z2 + t * f) /* as travessas assentam em cima dos travessões, e a chapa em cima delas */); }
        [0, T0 * .55].forEach(t => cobertura.add(caixa(w - .1, .1, .1, viga, (a + b) / 2, y + arco(t) - .155, z2 + t * f) /* as travessas assentam em cima dos travessões, e a chapa em cima delas */));
    });
    juntar(cobertura); /* menos peças: mais leve no telemóvel */ bancada.add(cobertura);
    cena.add(bancada);

    /* ---------- as salas, no piso de cima do edifício sul ---------- */
    const JAN_PARQUE = Array.from({ length: 15 }, (_, i) => -27 + i * 3.85); // janelas dos balneários do lado do parque; as divisórias das salas param antes delas
    const salas = new THREE.Group(), SALAS = [];
    // da esquerda para a direita, para quem está no campo: 7 portas e o átrio entre a 4.ª e a 5.ª a contar da direita
    const NOMES = ['cabine', 'cabine', 'cabine', 'atrio', 'rouparia', 'enfermaria', 'cabine', 'cabine'];
    const LARGO = 59 / NOMES.length, FUNDURA = 7.4;
    // piso 2, por baixo das cabines: o bar é na ponta da estrada
    const PISO1 = [], salasPiso1 = new THREE.Group(), barVisto = new THREE.Group(), barDentro = new THREE.Group();
    const madeira = mat(0xb98a57), parede = mat(0xeef1f6), tecidoAzul = mat(0x1d4f9c), branco = mat(0xffffff), escuro = mat(0x25305c), vermelho = mat(0xc21d27), ouro = mat(0xe2b23c, { metalness: .6, roughness: .3 }), vao1 = mat(0x3a4152), degrau1 = mat(0xd8d4c9);
    const vidro9 = new THREE.MeshStandardMaterial({ color: 0xa9d8f0, transparent: true, opacity: .32, roughness: .08, metalness: .2, depthWrite: false }), caixilho9 = mat(0xf7f9fb, { roughness: .4 });
    let novaCab = null; // nos próximos anos, a rouparia de hoje passa a ser mais um balneário, no mesmo sítio
    [...NOMES, ...PISO1, 'nova'].forEach((qual, i, todas) => {
        const nova = qual === 'nova', tipo = nova ? 'cabine' : qual; if (nova) i = NOMES.indexOf('rouparia');
        const emBaixo = i >= NOMES.length, g = new THREE.Group(), vao5 = !nova && { 1: [-19.1, -11.6], 2: [-11.6, -7.375], 5: [7.375, 12.7], 6: [12.7, 18.3], 7: [18.3, 29.5] }[i], x = emBaixo ? [25.8][i - NOMES.length] : vao5 ? (vao5[0] + vao5[1]) / 2 : -29.5 + (i + .5) * LARGO, w = (vao5 ? vao5[1] - vao5[0] : LARGO) - .25; 
        const piso = new THREE.MeshStandardMaterial({ color: { cabine: 0x5b8fc7, rouparia: 0xc9b18c, enfermaria: 0xe6eef0, snack: 0xd99a5b, museu: 0x8f2b33, secretaria: 0x8aa0b8, atrio: 0xb9b4a8 }[tipo], roughness: .7, emissive: 0xffe6b5, emissiveIntensity: 0 });
        const RJ = 1.6, p = (a, b, c, m, px, py, pz) => { if (a <= .18 && b === 2.7 && c > RJ + .3 && Math.abs(pz - c / 2 + FUNDURA / 2) < .05) { g.add(caixa(a, 2.05, RJ, m, px, 1.025, pz - c / 2 + RJ / 2), caixa(a, b, c - RJ, m, px, py, pz + RJ / 2)); return; } /* junto às janelas do parque a divisória fica abaixo do vidro */ g.add(caixa(a, b, c, m, px, py, pz)); };
        // a 6 e a 5 vão até à parede do parque; a 7 passa por trás dos seus chuveiros, que ficam à frente, no retângulo entre ela e a 6; a 2 é igual à 5, e a 1 fica com o resto, até à ponta da estrada
        const emL = nova, sete = !nova && i === 0, meia = false, um = !nova && i === 7, ARM = 3.025, F0 = FUNDURA / 2;
        tipo === 'atrio' ? (() => { const z0 = F0 - 2.75, za = z0 + .15, zb = F0 - .22, q = (x1, x2, z1, z2) => p(x2 - x1, .2, z2 - z1, piso, (x1 + x2) / 2, .1, (z1 + z2) / 2); q(-1.05, 1.05, z0, F0); [-1, 1].forEach(k => { const c = (a, b, z1, z2) => q(Math.min(k * a, k * b), Math.max(k * a, k * b), z1, z2); c(2.9, w / 2, z0, F0); c(1.05, 2.9, z0, za); c(1.05, 2.9, zb, F0); }); })() /* chão com os dois vãos abertos: vê-se a escada verdadeira a descer */ : meia ? p(w, .2, F0, piso, 0, .1, F0 / 2) : p(w, .2, FUNDURA, piso, 0, .1, 0);
        const ESC = FUNDURA / 2 - 2.75, curta = k => { const o = caixa(.18, 2.7, 2.75, parede, k * w / 2, 1.35, FUNDURA / 2 - 1.375); g.add(o); }; // só até às costas das escadas
        if (meia || (emL && !nova)) p(.18, 2.7, F0, parede, -w / 2, 1.35, F0 / 2); else tipo === 'rouparia' || nova ? curta(-1) : tipo === 'atrio' ? 0 : p(.18, 2.7, FUNDURA, parede, -w / 2, 1.35, 0);
        tipo === 'atrio' ? 0 : !nova && todas[i + 1] === 'atrio' ? (curta(1), p(.18, 2.7, FUNDURA - 2.75, parede, w / 2, 1.35, -1.375)) : meia || sete ? p(.18, 2.7, F0, parede, w / 2, 1.35, F0 / 2) : p(.18, 2.7, FUNDURA, parede, w / 2, 1.35, 0);
        if (meia) p(w, 2.7, .12, parede, 0, 1.35, .06); else if (tipo !== 'atrio') p(w, 2.15, .18, parede, 0, 1.075, -FUNDURA / 2);
        const porta = tipo === 'atrio' ? .12 : .4; // o átrio é quase todo aberto
        if (tipo === 'enfermaria') { p(.12, 2.15, .18, parede, -w / 2 + .06, 1.075, FUNDURA / 2); p(w - 1.2, 2.15, .18, parede, .6, 1.075, FUNDURA / 2); } // entra-se pela ponta esquerda
        else if (!nova && (i === 1 || i === 2 || i === 4 || i > 5)) { const d = { 1: -3.05, 2: 1.14, 4: 2.86, 6: 1.8, 7: 1.9 }[i], a = d - .55 + w / 2, b = w / 2 - d - .55; p(a, 2.15, .18, parede, -w / 2 + a / 2, 1.075, FUNDURA / 2); p(b, 2.15, .18, parede, w / 2 - b / 2, 1.075, FUNDURA / 2); } // portas no sítio das da fachada
        else if (tipo !== 'atrio') { const h5 = 2.15; [-1, 1].forEach(k => p(w * porta, h5, .18, parede, k * w * (.5 - porta / 2), h5 / 2, FUNDURA / 2)); }
        const L = w / 2, F = FUNDURA / 2;
        if (emL) { // planta em L, como a cabine nova no lugar da rouparia: bancos e cacifos à frente, e atrás das escadas mais bancos e os duches
            const E9 = nova ? ESC : 0, EX = LARGO, X0 = -EX - L, M = (X0 - L) / 2, vidroN = mat(0xbfe3f2), XD = X0 + 2.5, banco = (x1, x2, z1, z2) => p(x2 - x1, .12, z2 - z1, madeira, (x1 + x2) / 2, .75, (z1 + z2) / 2), cor7 = k => k % 2 ? tecidoAzul : branco;
            p(EX + .12, .2, E9 + F, piso, M, .1, (E9 - F) / 2); p(EX + .1, 2.15, .18, parede, M, 1.075, -F); p(.18, 2.7, E9 + F, parede, X0, 1.35, (E9 - F) / 2);
            const PA = -7.85, PB = -6.85; // nos próximos anos: a porta da segunda cabine, no átrio, onde está hoje o DAE
            if (nova) { p(PA + L + EX, 2.7, .12, parede, (PA - L - EX) / 2, 1.35, E9 - .07); p(-L - PB, 2.7, .12, parede, (PB - L) / 2, 1.35, E9 - .07); p(PB - PA, .5, .12, parede, (PA + PB) / 2, 2.45, E9 - .07); p(.14, 2.7, E9 + F, parede, -L, 1.35, (E9 - F) / 2);
                const f = new THREE.Group(); f.add(caixa(.94, 2, .05, tecidoAzul, .47, 1.2, 0), caixa(.12, .04, .12, branco, .82, 1.15, 0)); f.position.set(PA + .03, 0, E9 - .1); f.rotation.y = 1.25; g.add(f);
            } else p(EX, 2.7, .12, parede, M, 1.35, E9 - .07);
            const ZB = nova ? -F + 1.75 : -F + .9; banco(L - .9, L - .2, ZB, F - .9); for (let z = ZB + .4; z < F - 1; z += 1.02) p(.14, .95, .7, cor7(Math.round(z)), L - .24, 1.4, z); p(.1, .1, F - .9 - ZB, escuro, L - .16, 1.9, (F - .9 + ZB) / 2);
            const XB = nova ? -L - .25 : L - 1.1; banco(XD + .5, XB, -F + .2, -F + .9); p(XB - .5 - XD, .1, .1, escuro, (XD + XB + .5) / 2, 1.9, -F + .16); for (let x2 = XD + .95, k = 0; x2 < XB - .1; x2 += 1.02, k++) p(.7, .95, .14, cor7(k), x2, 1.4, -F + .24);
            const XC7 = nova ? PB + .15 : XD + .5; banco(XC7, -L - .3, E9 - .85, E9 - .15); for (let x2 = XC7 + .45, k = 1; x2 < -L - .5; x2 += 1.02, k++) p(.7, .95, .14, cor7(k), x2, 1.4, E9 - .22);
            const ZC7 = nova ? -F + 1.75 : E9 + .4; banco(-L + .2, -L + .9, ZC7, F - .9); for (let z = ZC7 + .4, k = 0; z < F - 1; z += 1.02, k++) p(.14, .95, .7, cor7(k), -L + .24, 1.4, z);
            // duches ao fundo, com divisórias de vidro
            p(.08, 1.9, E9 + F - 1.3, vidroN, XD, 1.15, -F + (E9 + F - 1.3) / 2); const passo7 = (E9 + F - .2) / 4; for (let k = 0; k < 4; k++) { const z = -F + .1 + passo7 * (k + .5); if (k) p(1.2, 1.7, .05, vidroN, X0 + .7, 1.05, z - passo7 / 2); p(.3, .05, .05, escuro, X0 + .25, 2.1, z); p(.2, .04, .2, branco, X0 + .42, 2.06, z); p(1.1, .03, passo7 - .2, mat(0xdfeaf0), X0 + .68, .215, z); }
            if (nova) { // duches da cabine da frente, ao fundo, e marquesa na de trás
                const n5 = 5, v5 = (w - .3) / n5; p(w - 1.4, 1.9, .06, vidroN, -.6, 1.15, -F + 1.4); for (let k = 0; k < n5; k++) { const x = -L + .15 + v5 * (k + .5); if (k) p(.05, 1.7, 1.2, vidroN, x - v5 / 2, 1.05, -F + .75); p(.05, .05, .3, escuro, x, 2.1, -F + .25); p(.2, .04, .2, branco, x, 2.06, -F + .42); p(v5 - .15, .03, 1.15, mat(0xdfeaf0), x, .215, -F + .72); }
                const xm7 = (XD - L) / 2; p(1.6, .06, .8, mat(0x1d4f9c), xm7, 1.02, -1.35); [-.6, .6].forEach(d => p(.1, .8, .6, escuro, xm7 + d, .6, -1.35));
            }
            p(1.6, .06, .9, mat(0x1d4f9c), .3, 1.02, .1); p(.1, .8, .7, escuro, -.3, .6, .1); p(.1, .8, .7, escuro, .9, .6, .1); // marquesa ao meio
        } else if (meia) { // bancos e cacifos de um lado e ao fundo, duches do outro
            const vidroN = mat(0xbfe3f2), duche = XD2 => { p(.06, 1.9, F - 1.1, vidroN, XD2, 1.15, .2 + (F - 1.1) / 2); [0, 1].forEach(k => { const z = .75 + k * 1.2; if (k) p(1.15, 1.7, .05, vidroN, L - .7, 1.05, z - .6); p(.3, .05, .05, escuro, L - .25, 2.1, z); p(.2, .04, .2, branco, L - .42, 2.06, z); p(1.05, .03, 1.05, mat(0xdfeaf0), L - .7, .215, z); }); };
            p(.7, .12, F - 1.1, madeira, -L + .55, .75, F / 2 + .05); p(.1, .1, F - 1.1, escuro, -L + .16, 1.9, F / 2 + .05); for (let k = 0; k < 2; k++) p(.14, .95, .7, k % 2 ? tecidoAzul : branco, -L + .24, 1.4, 1.35 + k * 1.1);
            p(w - 2.4, .12, .7, madeira, -.25, .75, .5); p(w - 2.4, .1, .1, escuro, -.25, 1.9, .2); for (let k = 0, x2 = -L + 1.35; x2 < L - 1.55; x2 += 1, k++) p(.7, .95, .14, k % 2 ? branco : tecidoAzul, x2, 1.4, .24);
            duche(L - 1.35);
        } else if (sete) { // a 7: sala à esquerda e por trás, e os chuveiros no retângulo da frente, à direita
            const vidroN = mat(0xbfe3f2), X2 = L + .125 + ARM - .13, MX = (L + X2) / 2, cac = k => k % 2 ? tecidoAzul : branco;
            p(X2 - L + .1, .2, FUNDURA, piso, MX, .1, 0); p(X2 - L + .1, 2.15, .18, parede, MX, 1.075, -F); p(X2 - L + .1, 2.15, .18, parede, MX, 1.075, F); // chão, fundo e frente do lado dos chuveiros
            p(1, 2.7, .12, parede, L + .5, 1.35, 0); p(X2 - L - 1.95, 2.7, .12, parede, (L + 1.95 + X2) / 2, 1.35, 0); p(X2 - L, .03, F - .1, mat(0xdfeaf0), MX, .215, F / 2); // entrada para os chuveiros
            [-1, 1].forEach(k => [0, 1, 2].forEach(n => { const xw = k < 0 ? L + .12 : X2 - .06, z = .75 + n * 1.12; p(.28, .05, .05, escuro, xw - k * .15, 2.1, z); p(.2, .04, .2, branco, xw - k * .3, 2.06, z); if (n) p(.95, 1.7, .05, vidroN, xw - k * .5, 1.05, z - .56); }));
            p(.7, .12, F * 2 - 1.8, madeira, -L + .55, .75, 0); p(.1, .1, F * 2 - 1.8, escuro, -L + .16, 1.9, 0); for (let z = -F + 1.3, k = 0; z < F - 1; z += 1.02, k++) p(.14, .95, .7, cac(k), -L + .24, 1.4, z);
            { const a = -L + 1.1, b = X2 - .3; p(b - a, .12, .7, madeira, (a + b) / 2, .75, -F + .55); p(b - a, .1, .1, escuro, (a + b) / 2, 1.9, -F + .16); for (let x2 = a + .45, k = 0; x2 < b - .3; x2 += 1.02, k++) p(.7, .95, .14, cac(k), x2, 1.4, -F + .24); }
            p(.7, .12, F - 1.3, madeira, L - .55, .75, F / 2 - .25); for (let z = .75, k = 0; z < F - 1; z += 1.02, k++) p(.14, .95, .7, cac(k + 1), L - .24, 1.4, z);
            p(1.6, .06, .9, mat(0x1d4f9c), 0, 1.02, -.3); [-.6, .6].forEach(d => p(.1, .8, .7, escuro, d, .6, -.3)); // marquesa ao meio
        } else if (um) { // a 1: duches ao lado da 2, com divisórias de vidro; bancos e cacifos ao fundo, na ponta e à frente
            const vidroN = mat(0xbfe3f2), XD = -L + 2.5, cac = k => k % 2 ? tecidoAzul : branco, passo1 = (FUNDURA - .2) / 6;
            p(.08, 1.9, FUNDURA - 1.4, vidroN, XD, 1.15, -.7); for (let k = 0; k < 6; k++) { const z = -F + .1 + passo1 * (k + .5); if (k) p(1.2, 1.7, .05, vidroN, -L + .7, 1.05, z - passo1 / 2); p(.3, .05, .05, escuro, -L + .25, 2.1, z); p(.2, .04, .2, branco, -L + .42, 2.06, z); p(1.1, .03, passo1 - .2, mat(0xdfeaf0), -L + .68, .215, z); }
            { const a = XD + .5, b = L - 1.1; p(b - a, .12, .7, madeira, (a + b) / 2, .75, -F + .55); p(b - a, .1, .1, escuro, (a + b) / 2, 1.9, -F + .16); for (let x2 = a + .45, k = 0; x2 < b - .3; x2 += 1.02, k++) p(.7, .95, .14, cac(k), x2, 1.4, -F + .24); }
            p(.7, .12, FUNDURA - 1.8, madeira, L - .55, .75, 0); p(.1, .1, FUNDURA - 1.8, escuro, L - .16, 1.9, 0); for (let z = -F + 1.35, k = 1; z < F - 1; z += 1.02, k++) p(.14, .95, .7, cac(k), L - .24, 1.4, z);
            p(3.2, .12, .7, madeira, XD + 2.1, .75, F - .55);
            p(1.6, .06, .9, mat(0x1d4f9c), 1.2, 1.02, -.3); [-.6, .6].forEach(d => p(.1, .8, .7, escuro, 1.2 + d, .6, -.3)); // marquesa ao meio
        } else if (i === 1 || i === 2 || i === 6) { // a 6, a 5 e a 2, da frente até ao fundo: bancos dos dois lados e chuveiros junto à parede do parque
            const vidroN = mat(0xbfe3f2), ZD = -F + 1.75, n5 = Math.floor((w - .3) / 1.22), porta5 = i === 1 ? -1 : 1;
            p(w - 1.3, 1.9, .06, vidroN, -.55, 1.15, ZD); for (let k = 0; k < n5; k++) { const x2 = -L + .75 + k * 1.22; if (k) p(.05, 1.7, 1.45, vidroN, x2 - .61, 1.05, -F + .85); p(.05, .05, .3, escuro, x2, 2.1, -F + .25); p(.2, .04, .2, branco, x2, 2.06, -F + .42); p(1, .03, 1.4, mat(0xdfeaf0), x2, .215, -F + .85); }
            [-1, 1].forEach(k => { const a = ZD + .35, b = k === porta5 ? F - 1.6 : F - .5; p(.6, .12, b - a, madeira, k * (L - .48), .75, (a + b) / 2); p(.1, .1, b - a, escuro, k * (L - .16), 1.9, (a + b) / 2); for (let z = a + .45, n = 0; z < b - .3; z += 1, n++) p(.14, .95, .7, (n + (k > 0)) % 2 ? tecidoAzul : branco, k * (L - .24), 1.4, z); });
            if (i === 1) { p(1.6, .06, .9, mat(0x1d4f9c), .3, 1.02, .5); [-.3, .9].forEach(d => p(.1, .8, .7, escuro, d, .6, .5)); }
        } else if (tipo === 'cabine') {
            [-1, 1].forEach(s => { p(.7, .12, 5, madeira, s * (L - .55), .75, .6); p(.1, .1, 5, escuro, s * (L - .16), 1.9, .6); });
            for (let k = 0; k < 5; k++) [-1, 1].forEach(s => p(.14, .95, .7, k % 2 ? tecidoAzul : branco, s * (L - .24), 1.4, -1.5 + k * 1.05));
            p(w - .6, 1.9, .1, mat(0xbfe3f2), 0, 1.15, -F + 1.3); // duches
        } else if (tipo === 'atrio') {
            // uma escada de cada lado do patamar do meio, a descer para o piso de baixo
            p(w, .95, .12, parede, 0, .475, ESC + .07); // costas das escadas, cortadas para se ver a lavandaria
        } else if (tipo === 'rouparia') {
            const X0 = -LARGO - L, fz = ESC + F, inox2 = mat(0xc3cad0, { metalness: .4, roughness: .35 }), maquina = mat(0xf7f8fa, { roughness: .35 }), tambor = mat(0x2a3446, { roughness: .2 });
            g.userData.foco = -LARGO * .5;
            p(LARGO + .12, .2, fz, piso, (X0 - L) / 2, .1, (ESC - F) / 2); // o retângulo por trás das escadas
            p(LARGO + .1, 2.15, .18, parede, (X0 - L) / 2, 1.075, -F); p(.18, 2.7, fz, parede, X0, 1.35, (ESC - F) / 2); p(LARGO, .95, .12, parede, (X0 - L) / 2, .475, ESC - .07);
            // três máquinas de lavar e três de secar, de costas para as escadas
            for (let n = 0; n < 6; n++) {
                const seca = n > 2, mx = X0 + .85 + n * .98 + (seca ? .35 : 0), mz = ESC - .52;
                p(.86, .92, .74, maquina, mx, .66, mz); p(.86, .05, .76, seca ? mat(0xe9b23a) : mat(0x3f9fd8), mx, 1.145, mz); p(.8, .12, .02, escuro, mx, 1.03, mz - .38);
                const boca = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, .04, 20).rotateX(Math.PI / 2), tambor), aro = new THREE.Mesh(new THREE.TorusGeometry(.27, .035, 6, 20), inox2); boca.position.set(mx, .62, mz - .38); aro.position.set(mx, .62, mz - .39); g.add(boca, aro);
                if (n % 3 === 1) { const vidro = new THREE.Mesh(new THREE.TorusGeometry(.25, .04, 6, 20), inox2); vidro.rotation.y = Math.PI / 2; vidro.position.set(mx - .3, .62, mz - .66); g.add(vidro); } // porta aberta
            }
            // à frente das máquinas, prateleiras com os equipamentos, seguidas até ao fim da sala
            const roupa = [], EST = .62, z0 = -F + .12 + EST / 2;
            for (let x2 = X0 + .2; x2 < L - .3; x2 += 1.74) p(.06, 2.25, EST, inox2, x2, 1.32, z0);
            for (let k = 0; k < 4; k++) {
                const y = .42 + k * .58; p(LARGO + w - .5, .05, EST, inox2, (X0 + L) / 2, y, z0);
                for (let n = 0, x2 = X0 + .5; x2 < L - .45; x2 += .435, n++) { const a = .2 + ((n * 7 + k * 3) % 4) * .06; if ((n * 5 + k * 11) % 13) roupa.push([x2, y + .03 + a / 2, z0 + .04, [.36, a, .44], [0x1d4f9c, 0xffffff, 0x6fb4e6, 0x1d4f9c, 0xc21d27, 0xffffff][(Math.floor(n / 4) + k) % 6]]); }
            }
            g.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .9 }), roupa));
            // cestos da roupa, mesa de dobrar e balcão de entrega
            [[X0 + 3.3, -.75, 0x3f9fd8], [-L - .35, -.4, 0xf4f4f2], [-L + .6, -1.35, 0x3f9fd8]].forEach(([x2, z2, cor6]) => { p(.6, .42, .45, mat(cor6), x2, .42, z2); p(.48, .1, .34, mat(0x1d4f9c), x2, .66, z2); });
            p(2.6, .08, 1, madeira, .9, 1.02, .1); [-.2, 2].forEach(x2 => p(.08, .8, .9, escuro, x2, .6, .1)); [[.3, 0x1d4f9c], [.9, 0xffffff], [1.5, 0x6fb4e6]].forEach(([x2, cor6]) => p(.4, .2, .5, mat(cor6), x2, 1.16, .1));
            p(2, .9, .6, madeira, 1.6, .65, 2.6);
        } else if (tipo === 'enfermaria') {
            // corredor da porta até ao WC, ao fundo à esquerda; à direita, a sala estreita com três marquesas e passagem para uma pessoa
            const XC = -L + 2.05, ZW = -1.15, HI = 2.15, loica7 = mat(0xffffff, { roughness: .25 }), inox7 = mat(0xc3cad0, { metalness: .4, roughness: .3 }), azulejo7 = mat(0xcfe5ee), porta9 = mat(0x3a62b0, { roughness: .6 }), folha = (x2, z2, ry) => { const f = new THREE.Group(); f.add(caixa(.82, 2, .05, porta9, .41, 1, 0)); ferragens(f, { W: .82, H: 2, e: .05, eixo: 'x' }); f.position.set(x2, .2, z2); f.rotation.y = ry; g.add(f); };
            p(.1, HI, F - ZW - 1, parede, XC, HI / 2 + .2, (F + ZW + 1) / 2); folha(XC + .09, ZW + 1, -1.5); // parede do corredor; a porta para as marquesas é logo à direita da casa de banho, do lado de fora
            p(.1, HI, F + ZW, parede, XC, HI / 2 + .2, (ZW - F) / 2); // lado do WC
            p(1.02, HI, .1, parede, -L + .51, HI / 2 + .2, ZW); p(XC + L - 1.9, HI, .1, parede, (XC - L + 1.9) / 2, HI / 2 + .2, ZW); folha(-L + 1.06, ZW - .04, 1.25); // ao lado da pia, a porta do WC
            p(.98, 1.2, .03, azulejo7, -L + .5, .8, ZW + .07); p(.8, .5, .5, loica7, -L + .52, .75, ZW + .34); p(.62, .06, .34, mat(0x9fc7d8, { roughness: .1 }), -L + .52, .985, ZW + .35); p(.05, .3, .05, inox7, -L + .52, 1.2, ZW + .12); p(.05, .05, .2, inox7, -L + .52, 1.34, ZW + .2); // pia de serviço, de frente para quem entra
            p(XC + L, .02, ZW + F, azulejo7, (XC - L) / 2, .212, (ZW - F) / 2); p(.38, .42, .5, loica7, -L + .5, .42, -F + .5); p(.42, .5, .2, loica7, -L + .5, .85, -F + .22); p(.5, .14, .36, loica7, XC - .34, 1, -F + .45); p(.4, .5, .03, mat(0xbfe3f2, { roughness: .15 }), XC - .34, 1.7, -F + .11); // WC
            [-2.55, -.35, 1.85].forEach((z2, n) => { // marquesas ao comprido, com a cabeceira na parede da direita
                const X7 = L - 1.12; p(2, .1, .74, tecidoAzul, X7, .96, z2); p(2, .07, .7, escuro, X7, .88, z2); p(1.5, .012, .5, branco, X7 - .2, 1.018, z2); p(.42, .09, .5, mat(0x6fb4e6), X7 + .72, 1.05, z2); [-.82, .82].forEach(a => [-.28, .28].forEach(d => p(.06, .66, .06, inox7, X7 + a, .53, z2 + d)));
                p(.05, .55, .9, mat(0xe3eef4), L - .13, 1.6, z2); p(.3, .06, .3, inox7, L - .3, 2.1, z2); // painel e candeeiro
                if (n) { p(1.9, .04, .04, inox7, L - 1.05, 2.15, z2 - 1.1); p(.5, 1.55, .05, mat(0xa9d3ea), L - .4, 1.35, z2 - 1.1); p(.3, 1.55, .09, mat(0x8fc3e0), L - .25, 1.35, z2 - 1.1); } // cortina corrida
            });
            const XM = (XC + L) / 2;
            p(1.1, .3, .1, vermelho, XM, 1.56, -F + .16); p(.3, 1.1, .1, vermelho, XM, 1.56, -F + .16);
            p(2.6, .9, .5, branco, XM, .65, -F + .38); p(2.66, .05, .54, inox7, XM, 1.12, -F + .38); [[-.7, 0x1d4f9c], [-.35, 0xc21d27], [0, 0xffffff], [.5, 0x6fb4e6], [.85, 0xffffff]].forEach(([x2, cor6], n) => p(.24, .16 + (n % 3) * .06, .24, mat(cor6), XM + x2, 1.24, -F + .36)); // bancada com o material de primeiros socorros
            p(1.3, .06, .62, madeira, XC + .85, .95, F - .6); [XC + .25, XC + 1.45].forEach(x2 => p(.05, .72, .55, escuro, x2, .56, F - .6)); p(.4, .28, .04, escuro, XC + .85, 1.16, F - .5);
            boneco(g, [L - 1.45, .2, -.95], 0xffffff, 'lava', { ry: 0 }); boneco(g, [L - 1.45, .62, -.35], 0x1d4f9c, 'observa', { ry: Math.PI, assento: .42 }); // um tratamento a decorrer
            boneco(g, [XC + .48, .2, 1.9], 0x6fb4e6, 'observa', { ry: 2.6, ate: [XC + .48, -2.3, Math.PI], pausa: 5 }); // há espaço para passar entre as marquesas e a parede
        } else {
            p(3, .1, 1.5, madeira, -.6, 1, -1); p(.12, .9, 1.4, escuro, -2, .55, -1); p(.12, .9, 1.4, escuro, .8, .55, -1);
            p(1.2, .8, .08, escuro, -.6, 1.5, -1.3); p(.9, 1, .9, tecidoAzul, -.6, .7, .7); p(.8, 2, 3.5, parede, L - .6, 1.2, -1.8);
        }
        if (tipo !== 'atrio' && !emBaixo) { // janelas de 50 cm encostadas ao teto, nos sítios das que se veem por fora
            const faixa9 = (a, b, z, vaos, livre) => { // livre: só o vão aberto, porque o caixilho é o da parede de fora
                // a, b: por onde a parede corre, contado do meio da sala
                let u = a; const cheio9 = (x1, x2) => x2 - x1 > .02 && p(x2 - x1, .5, .18, parede, (x1 + x2) / 2, 2.4, z);
                vaos.map(([c, l]) => livre ? [Math.max(a - .2, c - l / 2 - x), Math.min(b + .2, c + l / 2 - x)] : [Math.max(a + .12, c - l / 2 - x), Math.min(b - .12, c + l / 2 - x)]).filter(([x1, x2]) => x2 - x1 > (livre ? .02 : .35)).sort((m, n) => m[0] - n[0]).forEach(([x1, x2]) => {
                    cheio9(u, x1); if (livre) { if (x1 - u > .02) p(x1 - u, .05, .18, parede, (u + x1) / 2, 2.675, z); u = x2; return; } u = x2; p(x2 - x1, .5, .03, vidro9, (x1 + x2) / 2, 2.4, z); [2.17, 2.63].forEach(y => p(x2 - x1, .04, .1, caixilho9, (x1 + x2) / 2, y, z)); const q = Math.max(1, Math.round((x2 - x1) / .95)); for (let n = 0; n <= q; n++) p(.04, .5, .1, caixilho9, mistura(x1 + .02, x2 - .02, n / q), 2.4, z);
                });
                cheio9(u, b); const a9 = livre ? u : a; if (b - a9 > .02) p(b - a9, .05, .18, parede, (a9 + b) / 2, 2.675, z);
            }, tras9 = JAN_PARQUE.map(z => [-z, 3]), frente9 = [[28.2, 1.9], [23.5, 2.2], [20.8, 2.3], [16.1, 2.2], [11, 2.6], [13.3, 1.2], [-11.6, 2.8], [-14.7, 2.6], [-21, 2.4], [-23.6, 1.6], [-28.1, 2]].map(([z, l]) => [-z, l]);
            const fim9 = sete ? L + .125 + ARM - .1 : L; faixa9(-L, fim9, F, frente9); if (!meia) faixa9(emL || tipo === 'rouparia' ? -(i === 7 ? 4.525 : LARGO) - L : -L, fim9, -F, tras9, true);
        }
        g.position.set(x, 0, 0);
        (emBaixo ? salasPiso1 : salas).add(g);
        if (nova) {
            novaCab = g; g.visible = false; g.userData.y0 = g.position.y; cena.add(g);
            { // linhas de projeto à volta das duas e a moldura de luz que as vai desenhando de baixo para cima
                const luzL = Object.assign(new THREE.LineBasicMaterial({ color: 0x7fe0ff, transparent: true }), { defines: { RIGIDO: '' } }), luzM = new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, toneMapped: false }), X0 = -LARGO - L, arestas = new THREE.Group(), moldura = new THREE.Group();
                [[-L, L, -F, F], [X0, -L, -F, ESC]].forEach(([a, b, c, d]) => { const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(b - a + .2, 2.75, d - c + .2)), luzL); e.position.set((a + b) / 2, 1.375, (c + d) / 2); arestas.add(e); });
                [[X0, L, -F, -F], [L, L, -F, F], [-L, L, F, F], [-L, -L, ESC, F], [X0, -L, ESC, ESC], [X0, X0, -F, ESC]].forEach(([a, b, c, d]) => moldura.add(caixa(b - a + .3, .07, d - c + .3, luzM, (a + b) / 2, 0, (c + d) / 2))); moldura.children.forEach(o => { o.castShadow = false; });
                g.userData = { y0: g.position.y, meio: -LARGO / 2, arestas, moldura, luzL, luzM, corte: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0) };
            }
            return;
        }
        SALAS.push({ piso, tipo, g });
    });
    const FIM_BAR = 2.12; // parede do fundo do bar, no fim de uma janela
    { // piso 2, da ponta da estrada para dentro: casas de banho e, logo a seguir, o bar
        const g = new THREE.Group(), MEIO = -14.8, claro = mat(0xdfe9ee), louca = mat(0xffffff, { roughness: .3 }), inox = mat(0xb9c2c9, { metalness: .4, roughness: .4 }), porta = mat(0x3a62b0), azulejo = mat(0xa9d3ea);
        const chaoBar = new THREE.MeshStandardMaterial({ color: 0xd99a5b, roughness: .7, emissive: 0xffe6b5, emissiveIntensity: 0 });
        const c = (x1, x2, z1, z2, y, h, m) => g.add(caixa(z2 - z1, h, x2 - x1, m, MEIO - (z1 + z2) / 2, y + h / 2, (x1 + x2) / 2 + 59)); // metros do campo, para as contas baterem com o edifício
        const cil = (r, h, m, x, y, z) => g.add(tubo(r, h, m, MEIO - z, y + h / 2, x + 59));
        const FIMB = FIM_BAR, K0 = -19; c(-62.7, -55.3, K0, FIMB, 0, .2, chaoBar); // acaba onde antes começava a mesa de bilhar
        const KE = -23.4, XW = -58.9; // entrada larga até KE; casas de banho recuadas até XW
        c(-62.7, XW, -29.6, KE, 0, .2, chaoBar); c(-62.7, -60.3, KE, K0, 0, .2, chaoBar); c(XW, -55.3, -29.6, KE, 0, .2, claro); c(-60.3, -55.3, KE, K0, 0, .2, claro);
        c(-62.7, -62.5, -23.9, FIMB, .2, .8, parede); c(-62.7, -62.5, -29.6, FIMB, 2.3, .4, parede); // janelas para o estacionamento
        for (let z = -23.78; z < FIMB + .2; z += 3.7) c(-62.7, -62.5, z - .12, z + .12, 1, 1.3, parede);
        { // janelas de correr, com caixilho branco e dois vidros cada uma
            const vidroJ = new THREE.MeshStandardMaterial({ color: 0xa9d8f0, transparent: true, opacity: .3, roughness: .08, metalness: .2, depthWrite: false }), caixJ = mat(0xf4f6f8, { roughness: .4 });
            for (let z = -23.78; z < FIMB - 1; z += 3.7) {
                const a = z + .12, b = Math.min(z + 3.58, FIMB - .1), m = (a + b) / 2;
                [[a, m + .03, -62.57], [m - .03, b, -62.61]].forEach(([u, v, x]) => { c(x - .01, x + .01, u + .05, v - .05, 1.05, 1.2, vidroJ); [1, 2.24].forEach(y => c(x - .025, x + .025, u, v, y, .06, caixJ)); [[u, u + .06], [v - .06, v]].forEach(([p, q]) => c(x - .025, x + .025, p, q, 1, 1.3, caixJ)); });
                c(-62.74, -62.4, a, b, .97, .04, caixJ); // peitoril
            }
        }
        c(-62.7, -62.45, -27.6, -23.9, .2, 1, mat(0x2f7fbe)); // murete da entrada, com a passagem junto à esquina
        c(-62.7, -55.3, FIMB - .1, FIMB + .1, .2, 2.5, parede); c(-62.7, -55.3, -29.7, -29.5, .2, 2.5, parede);
        c(-55.4, -55.2, -29.6, FIMB, .2, .75, parede); // cortada, para se ver lá dentro
        // casas de banho
        const K1 = -23.4, M1 = -26, F1 = -29.6; // a contar do bar: cozinha, masculina e feminina
        // ao fundo da entrada, duas portas lado a lado: a do bar e a da cozinha
        c(-62.7, -62.35, K1 - .08, K1 + .08, .2, 2.5, parede); c(-61.3, -60.15, K1 - .08, K1 + .08, .2, 2.5, parede); c(-59.2, -55.3, K1 - .08, K1 + .08, .2, 2.5, parede);
        c(-62.35, -61.3, K1 - .08, K1 + .08, 2.3, .4, parede); c(-60.15, -59.2, K1 - .08, K1 + .08, 2.3, .4, parede);
        const ferB = (x, z, mais) => { const f = new THREE.Group(); ferragens(f, { H: 2.05, e: .06, vedante: false, ...mais }); f.position.set(MEIO - z, .2, x + 59); g.add(f); }; // aqui a largura corre em x quando a folha segue o comprimento do edifício
        c(-62.38, -62.32, K1, K1 + .95, .2, 2.05, porta); ferB(-62.35, K1, { W: .95, eixo: 'x', s: -1 }); c(-59.24, -59.18, K1, K1 + .85, .2, 2.05, porta); ferB(-59.21, K1, { W: .85, eixo: 'x', s: -1 }); // abertas para dentro
        c(XW, -55.3, M1 - .07, M1 + .07, .2, 1.5, azulejo);
        // cozinha do bar
        c(-60.45, -60.3, K1, K0, .2, 2.5, parede);
        c(-60.4, -57.35, K0 - .08, K0 + .08, .2, 2.5, parede); c(-56.35, -55.3, K0 - .08, K0 + .08, .2, 2.5, parede); c(-57.35, -56.35, K0 - .08, K0 + .08, 2.3, .4, parede); // porta da cozinha para trás do balcão
        c(-57.4, -57.34, K0 - .95, K0 - .02, .2, 2.05, porta); ferB(-57.37, K0 - .02, { W: .93, eixo: 'x', s: 1 }); [-57.39, -56.36].forEach(x => c(x, x + .05, K0 - .1, K0 + .1, .2, 2.12, louca));
        {
            const pedra8 = mat(0x3c4148, { roughness: .4 }), fogo = mat(0x1a1c20), tacho = mat(0xd5dade, { metalness: .5, roughness: .3 });
            c(-60.25, -59.6, K1 + 1.25, K0 - .1, .2, .88, inox); c(-60.27, -59.56, K1 + 1.25, K0 - .1, 1.08, .05, pedra8); // bancada do fundo
            c(-60.2, -59.65, -22, -20.9, 1.13, .03, fogo); [[-60.05, -21.75], [-60.05, -21.15], [-59.8, -21.45]].forEach(([x, z], n) => { cil(.13, [.16, .22, .1][n], tacho, x, 1.16, z); });
            c(-59.6, -59.57, -21.9, -21, .35, .55, fogo); c(-60.3, -59.6, -22.1, -20.8, 2.15, .3, inox); // forno e exaustor
            c(-59, -57.5, K1 + .1, K1 + .7, .2, .88, inox); c(-59, -57.5, K1 + .08, K1 + .73, 1.08, .05, pedra8); c(-58.9, -58.2, K1 + .2, K1 + .6, 1.1, .04, louca); cil(.02, .3, inox, -58.55, 1.13, K1 + .18); // lava-loiça
            c(-57.4, -56.6, K1 + .1, K1 + .8, .2, 1.85, louca); c(-56.5, -55.5, K1 + .1, K1 + .7, .2, 1.85, inox); // frigorífico e arca
            c(-58.9, -57.9, -21.2, -20.5, 1, .06, madeira); [[-58.85, -21.15], [-58, -21.15], [-58.85, -20.6], [-58, -20.6]].forEach(([x, z]) => cil(.035, .8, inox, x, .2, z)); c(-58.7, -58.3, -21, -20.75, 1.06, .05, mat(0xe8c07a)); c(-58.2, -58, -21, -20.8, 1.06, .07, vermelho);
        }
        c(XW - .15, XW, F1, K1, 2.3, .4, parede);
        { // as duas portas lado a lado, só com a parede ao meio: à esquerda a das mulheres, que é a maior; à direita a dos homens
            const espelho = mat(0xbfe3f2, { roughness: .15 }), E0 = -55.4, pia = (z, x) => { c(x - .22, x + .22, z - .2, z + .2, .2, .42, louca); };
            c(XW - .15, XW, F1, M1 - .95, .2, 2.5, parede); c(XW - .15, XW, M1 - .11, M1 + .11, .2, 2.1, parede); c(XW - .15, XW, M1 + .95, K1, .2, 2.5, parede);
            [-.11, .07].forEach(d => { c(XW, XW + .82, M1 + d, M1 + d + .04, .2, 2.05, porta); ferB(XW, M1 + d + .02, { W: .82, e: .04, faces: [d < 0 ? 1 : -1], dobra: d < 0 ? 1 : -1 }); }); [M1 - .95, M1 + .91].forEach(z => c(XW - .17, XW + .02, z, z + .04, .2, 2.12, louca));
            // mulheres: logo à esquerda, encostado ao campo, o lavatório corrido; do outro lado, três sanitas com portas
            c(E0 - .55, E0, F1 + .15, M1 - .35, .85, .14, louca); c(E0 - .04, E0, F1 + .15, M1 - .35, 1.2, .55, espelho); for (let n = 0; n < 3; n++) { const z = F1 + .7 + n * .98; cil(.16, .03, inox, E0 - .3, .985, z); cil(.02, .16, inox, E0 - .1, .99, z); }
            for (let n = 0; n < 3; n++) { const a = F1 + .12 + n * .83, m = a + .4; pia(m, XW + .5); c(XW + .04, XW + .24, m - .2, m + .2, .55, .45, louca); c(XW, XW + 1.3, a + .8, a + .83, .3, 1.35, azulejo); c(XW + 1.27, XW + 1.31, a, a + .12, .3, 1.35, azulejo); n === 1 ? c(XW + 1.29, XW + 1.9, a + .74, a + .78, .3, 1.35, porta) : c(XW + 1.27, XW + 1.31, a + .14, a + .78, .3, 1.35, porta); }
            // homens: em frente o urinol; à direita o lavatório e, à esquerda dele, a porta para a sanita
            const ZP = M1 + 1.32; c(E0 - .32, E0, M1 + .45, M1 + .87, .6, .7, louca); c(E0 - .3, E0, M1 + .41, M1 + .91, 1.3, .06, louca);
            c(XW, -57.25, ZP, ZP + .07, .2, 1.5, azulejo); c(-56.45, E0, ZP, ZP + .07, .2, 1.5, azulejo); c(-56.5, -56.45, ZP + .05, ZP + .82, .2, 1.45, porta);
            c(-58.45, -57.65, ZP - .42, ZP, .85, .14, louca); cil(.15, .03, inox, -58.05, .985, ZP - .22); c(-58.4, -57.7, ZP - .03, ZP, 1.2, .5, espelho);
            pia((ZP + K1) / 2 + .05, -58.2); c(-58.75, -58.55, (ZP + K1) / 2 - .17, (ZP + K1) / 2 + .27, .55, .45, louca);
        }
        // bar: balcão corrido, prateleiras, máquina de café, torneiras e mesas junto às janelas
        const B1 = K0 + 1.05, B2 = -10; // direito, alinhado com o edifício, com passagem dos dois lados e espaço por trás; a ponta abre para o fundo da sala
        const planta = (pts, y, h, m) => { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(MEIO - z, -(x + 59)))), { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), m); o.position.y = y; g.add(o); };
        const AF9 = .55; // mais espaço atrás do balcão
        planta([[-58.35 - AF9, B1], [-58.35 - AF9, B2], [-56.45 - AF9, B2 + 1.42], [-56.45 - AF9, B2 + .61], [-57.7 - AF9, B2 - .28], [-57.7 - AF9, B1]], .2, 1.05, madeira);
        planta([[-58.5 - AF9, B1 - .05], [-58.5 - AF9, B2 + .07], [-56.4 - AF9, B2 + 1.63], [-56.4 - AF9, B2 + .49], [-57.55 - AF9, B2 - .33], [-57.55 - AF9, B1 - .05]], 1.25, .09, escuro);
        { const ripaB = []; for (let z = B1 + .05; z < B2; z += .09) ripaB.push([MEIO - z, .74, -58.37 - AF9 + 59, [.05, .98, .04], [0x8a5a34, 0x9a673d, 0x7d5130][Math.round(z * 37) & 3] ?? 0x8a5a34]); g.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .65 }), ripaB)); } // a frente do balcão também em ripas
        c(-55.95, -55.4, -16.75, B2 - .3, .2, .9, madeira); c(-55.97, -55.4, -16.77, B2 - .28, 1.1, .06, escuro);
        c(-58.75, -58.35, -11.75, -10.6, 1.34, .03, inox); c(-58.75, -58.35, -11.75, -10.6, 1.66, .02, inox); c(-58.74, -58.36, -11.73, -10.62, 1.37, .29, new THREE.MeshStandardMaterial({ color: 0xcfeaf5, transparent: true, opacity: .22, roughness: .08, depthWrite: false })); for (let n = 0; n < 5; n++) { cil(.085, .012, branco, -58.55, 1.375, -11.58 + n * .2); cil([.06, .045, .065][n % 3], [.07, .1, .05][n % 3], mat([0xc98a4a, 0x6b3a22, 0xe8c07a, 0xb5482f, 0xd9a05a][n]), -58.55, 1.387, -11.58 + n * .2); } // vitrina de vidro, com bolos
        [-14.7, -14.4, -14.1].forEach(z => { cil(.04, .42, ouro, -58.5, 1.34, z); }); c(-58.58, -58.42, -14.8, -14, 1.72, .08, ouro);
        const carvalhoB = mat(0xb88a55, { roughness: .6 }), ferroB = mat(0x1b1e24, { roughness: .5, metalness: .3 }), peles = [mat(0x1d3f8c, { roughness: .6 }), mat(0x8a4a24, { roughness: .6 })];
        const cadeiraB = (x, z, dx, dz, alto = .82, cor9 = 0) => { // cadeira solta, alta ou normal, com encosto; (dx, dz) é para onde se senta virado
            const q = .18, e = alto > .6 ? .2 : .21; [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => c(x + a * q - .014, x + a * q + .014, z + b * q - .014, z + b * q + .014, .2, alto - .04, ferroB)); if (alto > .6) { [-1, 1].forEach(k => { c(x - q, x + q, z + k * q - .01, z + k * q + .01, .48, .02, ferroB); c(x + k * q - .01, x + k * q + .01, z - q, z + q, .48, .02, ferroB); }); }
            c(x - e, x + e, z - e, z + e, .2 + alto - .04, .06, peles[cor9]); const bx = x - dx * (e - .02), bz = z - dz * (e - .02), lx = dx ? .02 : e - .02, lz = dz ? .02 : e - .02; [-1, 1].forEach(k => c(bx + (dz ? k * (e - .05) : 0) - .013, bx + (dz ? k * (e - .05) : 0) + .013, bz + (dx ? k * (e - .05) : 0) - .013, bz + (dx ? k * (e - .05) : 0) + .013, .2 + alto, .4, ferroB)); c(bx - lx, bx + lx, bz - lz, bz + lz, .2 + alto + .16, .24, peles[cor9]);
        };
        { const zs = []; for (let z = B1 + .7; z < B2 - .2; z += 1.35) zs.push(z); [-11.85, -14.55].forEach(q => { const i = zs.findIndex(z => Math.abs(z - q) < .9); if (i >= 0) zs[i] = q; else zs.push(q); }); zs.forEach(z => cadeiraB(-59.65, z, 1, 0, .82, 1)); } // ao balcão; quem está sentado tem banco com costas
        const copo9 = (x, z, y) => { cil(.034, .12, mat(0xe9b23a, { roughness: .2 }), x, y, z); cil(.036, .03, mat(0xfffaf0), x, y + .12, z); };
        const mesaAlta = (x, z, n) => { cil(.36, .045, carvalhoB, x, 1.27, z); cil(.035, 1.05, ferroB, x, .22, z); cil(.25, .025, ferroB, x, .2, z); [[0, -1], [0, 1]].forEach(([a, b]) => cadeiraB(x - a * .62, z - b * .62, a, b, .82, n % 2)); copo9(x + .1, z + .12, 1.315); if (n % 2) copo9(x - .12, z - .08, 1.315); };
        [-19.9, -17.3, -14.7, -12.1].forEach((z, n) => mesaAlta(-61.85, z, n)); // mesas altas junto às janelas, depois da máquina de tabaco e até ao fim do balcão
        const mesaBar = (x, z, n) => { cil(.5, .045, carvalhoB, x, .93, z); cil(.045, .7, ferroB, x, .22, z); cil(.3, .025, ferroB, x, .2, z); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => cadeiraB(x - a * .78, z - b * .78, a, b, .46, n % 2)); };
        [[-57.1, -5.6], [-57.1, -3], [-61.2, -4.3]].forEach((q, n) => mesaBar(...q, n));
        { // matraquilhos, atravessados, logo a seguir ao balcão e encostados à janela
            const x = -61.35, z = -7.1, L = 1.6, W = .9, aro = mat(0x7a4a26), rel = mat(0x2c8a4a);
            const e = (u1, u2, w1, w2, y, h, m) => c(x + u1, x + u2, z + w1, z + w2, y, h, m); // u ao comprimento da mesa, w à largura
            e(-L / 2, L / 2, -W / 2, W / 2, .75, .14, aro); e(-L / 2 + .06, L / 2 - .06, -W / 2 + .06, W / 2 - .06, .89, .015, rel);
            [-1, 1].forEach(k => { const a = k * (W / 2 - .03), b = k * (L / 2 - .03); e(-L / 2, L / 2, a - .03, a + .03, .89, .16, aro); e(b - .03, b + .03, -W / 2, W / 2, .89, .16, aro); [-1, 1].forEach(q => e(q * .62 - .05, q * .62 + .05, k * .3 - .05, k * .3 + .05, .2, .55, escuro)); });
            for (let n = 0; n < 8; n++) { const u = -.6 + n * .171, equipa = [0, 0, 1, 0, 1, 0, 1, 1][n], lado = equipa ? 1 : -1, p2 = lado * .63; e(u - .012, u + .012, -.62, .62, 1.02, .025, inox); e(u - .03, u + .03, p2 - .07, p2 + .07, 1, .06, escuro); for (let q = -1; q <= 1; q++) { e(u - .022, u + .022, q * .2 - .028, q * .2 + .028, .95, .1, equipa ? vermelho : tecidoAzul); e(u - .012, u + .03, q * .2 - .02, q * .2 + .02, .915, .035, escuro); const cb = new THREE.Mesh(new THREE.SphereGeometry(.024, 8, 6), mat(0xe8b98f)); cb.position.set(MEIO - (z + q * .2), 1.073, x + u + 59); g.add(cb); } }
            e(-.008, .008, -W / 2 + .06, W / 2 - .06, .905, .003, branco); [-1, 1].forEach(k => { const a = k * (L / 2 - .06); e(Math.min(a, a - k * .16), Math.max(a, a - k * .16), -.2, .2, .905, .002, mat(0x3aa35c)); e(k * (L / 2) - .012, k * (L / 2) + .012, -.1, .1, .91, .1, escuro); }); { const b7 = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 6), branco); b7.position.set(MEIO - (z + .07), .925, x + .07 + 59); g.add(b7); }
        }
        { // bilhar ao fundo, de frente para a entrada
            const x = -59.9, z = -1.78, L = 2.9, W = 1.63, aro = mat(0x6d3f1f), pano2 = mat(0x1f8a50, { roughness: .95 });
            c(x - W / 2, x + W / 2, z - L / 2, z + L / 2, .72, .24, aro); c(x - W / 2 + .12, x + W / 2 - .12, z - L / 2 + .12, z + L / 2 - .12, .96, .015, pano2);
            [-1, 1].forEach(k => { c(x + k * (W / 2 - .06) - .06, x + k * (W / 2 - .06) + .06, z - L / 2, z + L / 2, .96, .07, aro); c(x - W / 2, x + W / 2, z + k * (L / 2 - .06) - .06, z + k * (L / 2 - .06) + .06, .96, .07, aro); [-1, 1].forEach(q => c(x + k * .6 - .08, x + k * .6 + .08, z + q * 1.15 - .08, z + q * 1.15 + .08, .2, .52, aro)); [-1, 0, 1].forEach(q => cil(.065, .012, mat(0x0d0f12), x + k * (W / 2 - .12), 1.025, z + q * (L / 2 - .12))); });
            const bola2 = (x2, z2, cor6) => { const o = new THREE.Mesh(new THREE.SphereGeometry(.045, 10, 8), mat(cor6, { roughness: .25 })); o.position.set(MEIO - z2, 1.02, x2 + 59); g.add(o); };
            for (let a = 0, n = 0; a < 5; a++) for (let b = 0; b <= a; b++, n++) bola2(x + (b - a / 2) * .094, z + .45 + a * .082, [0xf2c21b, 0x1d4f9c, 0xc21d27, 0x6a3a9a, 0xe8792b, 0x1f7a45, 0x7c1f2a, 0x15171c][n % 8]);
            bola2(x, z - .75, 0xffffff);
            [-1, 1].forEach(k => { c(x + k * (W / 2 - .14) - .025, x + k * (W / 2 - .14) + .025, z - L / 2 + .17, z + L / 2 - .17, .97, .05, pano2); c(x - W / 2 + .17, x + W / 2 - .17, z + k * (L / 2 - .14) - .025, z + k * (L / 2 - .14) + .025, .97, .05, pano2); [-1, 1].forEach(q => c(x + k * (W / 2 - .05) - .07, x + k * (W / 2 - .05) + .07, z + q * (L / 2 - .05) - .07, z + q * (L / 2 - .05) + .07, .95, .09, ouro)); }); // tabelas e cantos em latão
            cil(.007, .72, escuro, x, 2.1, z - .6); cil(.007, .72, escuro, x, 2.1, z + .6); c(x - .17, x + .17, z - 1, z + 1, 1.98, .13, mat(0x1c5a38)); c(x - .13, x + .13, z - .95, z + .95, 1.965, .016, new THREE.MeshBasicMaterial({ color: 0xfff0cf })); // candeeiro comprido por cima da mesa
            const taco = caixa(1.45, .025, .025, mat(0xd8b27a), MEIO - (z - .2), 1.05, x + .45 + 59); taco.rotation.y = .12; g.add(taco);
        }
        // parede do fundo: a porta e, ao lado, um painel com o emblema do bar e o do clube
        c(-62.2, -61.2, FIMB - .17, FIMB - .1, .2, 2.05, porta); [[-62.27, -62.2], [-61.2, -61.13]].forEach(([a, b]) => c(a, b, FIMB - .19, FIMB - .1, .2, 2.12, louca)); c(-62.27, -61.13, FIMB - .19, FIMB - .1, 2.25, .07, louca); ferB(-62.2, FIMB - .135, { W: 1, e: .07, faces: [1], vedante: true });
        {
            const LP = 5.2, AP = 2.36, m = new THREE.MeshBasicMaterial({ color: 0x1d2756 }), o = new THREE.Mesh(new THREE.PlaneGeometry(LP, AP), m), logo = new Image(), clube = new Image();
            const gravar = () => {
                m.map = pintar(1300, 590, (k, a, b) => {
                    k.fillStyle = '#16204a'; k.fillRect(0, 0, a, b);
                    k.save(); k.beginPath(); k.moveTo(a * .5, 0); k.lineTo(a, 0); k.lineTo(a, b); k.lineTo(a * .36, b); k.closePath(); k.fillStyle = '#0f6fa3'; k.fill(); k.clip(); // metade azul, com as marcações do campo
                    k.strokeStyle = 'rgba(255,255,255,.2)'; k.lineWidth = 7; k.beginPath(); k.arc(a * .74, b / 2, 205, 0, 7); k.moveTo(a * .74, 0); k.lineTo(a * .74, b); k.stroke(); k.restore();
                    [[.485, '#c21d27', 16], [.515, '#ffffff', 8]].forEach(([x, cor, w]) => { k.strokeStyle = cor; k.lineWidth = w; k.beginPath(); k.moveTo(a * x, -10); k.lineTo(a * (x - .143), b + 10); k.stroke(); });
                    const poe = (i, x, y, w, h) => { if (!i.naturalWidth) return; const r = Math.min(w / i.naturalWidth, h / i.naturalHeight), l = i.naturalWidth * r, n = i.naturalHeight * r; k.drawImage(i, x - l / 2, y - n / 2, l, n); };
                    poe(clube, a * .2, b * .4, 360, 340); poe(logo, a * .74, b * .5, 560, 520);
                    k.fillStyle = '#ffffff'; k.textBaseline = 'middle'; k.textAlign = 'left'; k.font = '66px Gilroy-Bold, Arial'; const w9 = k.measureText('grc ').width; k.font = '66px Gilroy-Regular, Arial'; const x9 = a * .2 - (w9 + k.measureText('canicense').width) / 2; k.fillText('canicense', x9 + w9, b * .82); k.font = '66px Gilroy-Bold, Arial'; k.fillText('grc ', x9, b * .82);
                }); m.color.set(0xffffff); m.needsUpdate = true; sujo = true;
            };
            logo.onload = clube.onload = () => (document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(gravar, gravar) : gravar());
            logo.src = 'images/sponsors/outros/SPORTSBAR_CORES.png'; clube.src = 'images/loja/brasao.webp';
            m.userData.solto = true; o.rotation.y = Math.PI / 2; o.position.set(MEIO - FIMB + .12, 1.5, -58.15 + 59); g.add(o);
        }
        { // clientes, empregado, cozinheira e quem joga; as contas são em metros do campo, e o grupo está rodado
            const bar9 = (x, z, cor5, acao, ry, mais = {}) => [g, barDentro].forEach(onde => boneco(onde, [MEIO - z, mais.chao ?? .2, x + 59], cor5, acao, { ...mais, ry: ry - Math.PI / 2, ate: mais.ate && [MEIO - mais.ate[1], mais.ate[0] + 59, (mais.ate[2] ?? ry) - Math.PI / 2] })), H = Math.PI / 2;
            bar9(-59.52, -11.85, 0x1f4fb0, 'bebe', H, { assento: .82, tem: 'copo' }); bar9(-59.52, -14.55, 0xd8452f, 'conversa', H, { assento: .82 });
            bar9(-56.95, -16.6, 0x1d2430, 'cozinha', -H, { ate: [-56.95, -11.8], pausa: 4 }); bar9(-59.15, -21.45, 0xffffff, 'cozinha', -H);
            bar9(-61.35, -6.05, 0x2f7fbe, 'matraquilhos', Math.PI); bar9(-61.35, -8.15, 0xd8dde3, 'matraquilhos', 0); bar9(-61.08, -2.2, 0xd8452f, 'bilhar', H, { tem: 'taco' }); bar9(-58.4, -1.9, 0xf2c21b, 'bebe', -H, { tem: 'copo' }); bar9(-61.85, -16.68, 0x1d4f9c, 'bebe', Math.PI, { assento: .82, tem: 'copo' }); bar9(-61.85, -17.92, 0xf4f4f2, 'conversa', 0, { assento: .82 });
        }
        g.position.x = -MEIO;
        g.updateMatrixWorld(true); const cx9 = new THREE.Box3(); g.children.forEach(o => { // o recheio do bar, sem paredes nem chão, para se ver de fora pelas janelas
            cx9.setFromObject(o); const x1 = cx9.min.z - 59, z1 = -cx9.max.x, z2 = -cx9.min.x; // já com o grupo no sítio
            if (!o.isGroup && (x1 > -62.4 && z1 > -23.3 && z2 < 0 || x1 > -58.95 && z2 < -23.45 && z1 > -29.65) && !(cx9.min.y < .1 && cx9.max.y < .25)) barDentro.add(o.clone());
        });
        g.userData.foco = movel ? -5 : -9; // a meio do bar, ou ao lado do texto
        barDentro.position.x = -MEIO; barVisto.add(barDentro);
        salasPiso1.add(g);
        SALAS.push({ piso: chaoBar, tipo: 'snack', g });
    }
    [salas, salasPiso1, barVisto].forEach(o => { o.traverse(q => { if (q.isMesh) q.castShadow = false; }); o.rotation.y = Math.PI / 2; o.position.x = -59; cena.add(o); }); // portas viradas ao campo
    salasPiso1.position.y = barVisto.position.y = -2.85;
    const cheio = caixa(7.95, 2.95, 29.92 - FIM_BAR - .1, mat(0xd9dbde, { roughness: 1 }), -59.02, -1.44, (30.02 + FIM_BAR) / 2); cena.add(cheio); // com o bar à vista, o resto do piso fica tapado
    const SB = movel ? { de: [-47, 19, -37], para: [-59.6, -3.2, -10.5] } : { de: [-30.5, 19.5, -16], para: [-59.6, -2.6, -9.6] }; // a vista do bar

    /* ---------- à volta ---------- */
    // edifício dos balneários, atrás da baliza sul: um piso do lado do campo, quatro do lado do estacionamento
    const casa = new THREE.Group(), piso = new THREE.Group(), cal = mat(0xf3f4f6), faixaAzul = mat(0x3f86d2), janela = mat(0x2b3850, { roughness: .3, emissive: 0xffd98f, emissiveIntensity: 0 });
    const real = mat(0x3a62b0, { roughness: .6 }), HALL = [29.5 - 4 * LARGO, 29.5 - 3 * LARGO]; // átrio aberto atrás da baliza, entre a 4.ª e a 5.ª porta
    const pisoAtrio = mat(0xa39b8c, { roughness: 1 }), quente = mat(0xffe9bd, { emissive: 0xffd98f, emissiveIntensity: 0 }), lampada = mat(0xffffff, { emissive: 0xfff6dc, emissiveIntensity: 0 });
    const cH = (HALL[0] + HALL[1]) / 2;
    const ENF = { a: -8.72, b: -7.58, fundo: -60.2, alto: 2.28 }; // vão aberto da enfermaria, com as paredes a direito para dentro
    piso.add(caixa(ENF.fundo * -1 - 55.2 + .1, 3.33 - ENF.alto, ENF.b - ENF.a, cal, (ENF.fundo - 55.3) / 2, (3.33 + ENF.alto) / 2, (ENF.a + ENF.b) / 2), caixa(.1, 3.33, ENF.b - ENF.a, cal, ENF.fundo - .05, 3.33 / 2, (ENF.a + ENF.b) / 2)); // só o vão e a parede do fundo: não chega à janela do parque
    {
        const A = (c, i = .3) => mat(c, { emissive: c, emissiveIntensity: i }), m = (ENF.a + ENF.b) / 2, w = ENF.b - ENF.a, f = -55.2 - ENF.fundo, x = (ENF.fundo - 55.2) / 2, p = (a, b, c, cor7, px, py, pz) => piso.add(caixa(a, b, c, cor7, px, py, pz));
        [[ENF.a + .012, 1], [ENF.b - .012, -1]].forEach(([z, k]) => { p(f, ENF.alto, .024, A(0xf1efe8, .34), x, ENF.alto / 2, z); p(f, 1.05, .03, A(0x8ecbe8, .3), x, .55, z + k * .004); }); // paredes
        p(f, .03, w, A(0xc9c6bd, .2), x, .075, m); p(f, .03, w, A(0xf6f4ee, .4), x, ENF.alto - .015, m); p(.03, ENF.alto, w, A(0xf1efe8, .42), ENF.fundo + .015, ENF.alto / 2, m);
        [-56.6, -58.6].forEach(q => p(.9, .03, .16, new THREE.MeshBasicMaterial({ color: 0xfff6e0 }), q, ENF.alto - .04, m));
        p(.03, .42, .13, A(0xc21d27, .5), ENF.fundo + .045, 1.72, m); p(.03, .13, .42, A(0xc21d27, .5), ENF.fundo + .045, 1.72, m); // cruz ao fundo
        p(1.8, .1, .56, A(0xffffff, .3), ENF.fundo + 1.05, .72, ENF.a + .34); p(.4, .1, .5, A(0x6fb4e6, .3), ENF.fundo + .42, .81, ENF.a + .34); [.25, 1.8].forEach(d => [.1, .56].forEach(q => p(.04, .6, .04, mat(0xb9c2c9), ENF.fundo + d, .38, ENF.a + q))); // maca
    }
    const JAN_CAB = [[28.2, 1.9], [23.5, 2.2], [20.8, 2.3], [16.1, 2.2], [11, 2.6], [13.3, 1.2], [-11.6, 2.8], [-14.7, 2.6], [-21, 2.4], [-23.6, 1.6], [-28.1, 2]], vidroCab = new THREE.MeshStandardMaterial({ color: 0x7fa2b8, roughness: .1, transparent: true, opacity: .26, depthWrite: false, emissive: 0xffd98f, emissiveIntensity: 0 }); // as janelas das cabines viradas para o campo: [z, largura]
    const VAOS_CAB = [-25.8, -17.3, -6.55, 8.35, 18.4, 25.8]; // onde há porta a parede abre mesmo, e por cima fica a verga
    [[-29.7, ENF.a], [ENF.b, HALL[0]], [HALL[1], 29.7]].forEach(([a, b]) => { let de = a; const troco9 = (m, n) => { piso.add(caixa(.06, 1.05, n - m, real, -55.18, .55, (m + n) / 2)); const cheia = (a, b, y1, y2) => b - a > .005 && piso.add(caixa(.24, y2 - y1, b - a, cal, -55.32, (y1 + y2) / 2, (a + b) / 2)); let q = m; JAN_CAB.filter(([z]) => z > m && z < n).sort((u, v) => u[0] - v[0]).forEach(([z, w]) => { cheia(q, z - w / 2, .03, 3.33); cheia(z - w / 2, z + w / 2, .03, 2); cheia(z - w / 2, z + w / 2, 2.72, 3.33); q = z + w / 2; }); cheia(q, n, .03, 3.33); }; /* a parede abre mesmo em cada janela: vê-se lá para dentro */ VAOS_CAB.filter(z => z > a && z < b).forEach(z => { troco9(de, z - .565); piso.add(caixa(.24, 3.33 - 2.29, 1.13, cal, -55.32, (3.33 + 2.29) / 2, z)); de = z + .565; }); troco9(de, b); }); // oco: pelas janelas da estrada vêem-se os balneários
    [[-29.7, -29.5], [29.5, 29.7]].forEach(([a, b]) => piso.add(caixa(7.6, 3.3, b - a, cal, -59, 1.68, (a + b) / 2)));
    piso.add(caixa(2.6, .6, 59.2, cal, -56.7, 3.03, 0), caixa(4.7, .4, 59.2, cal, -60.35, 3.13, 0)); /* junto às janelas do parque o teto fica acima do vidro */ // teto falso por cima das paredes das salas: pelas portas e janelas não se vê o outro lado
    [19.1, 11.6, 7.375, -7.375, -12.7, -18.3].forEach(z => piso.add(caixa(z === 7.375 ? 3 : 5.7, .72, .16, cal, z === 7.375 ? -59.5 : -58.15, 2.97, z))); // as divisórias sobem até ao teto
    piso.add(caixa(.2, 3.3, LARGO, cal, -58, 1.68, cH), caixa(.06, 1.05, LARGO, real, -57.88, .55, cH), caixa(.3, 3.2, .45, cal, -57.8, 1.65, cH), caixa(.34, 1.05, .49, real, -57.8, .56, cH));
    [[HALL[0] + .03, 1], [HALL[1] - .03, -1]].forEach(([z]) => piso.add(caixa(2.7, 1.05, .05, real, -56.55, .56, z)));
    const beiralS = new THREE.Group(); piso.add(beiralS); // a ponta do telhado do lado da estrada: sai quando se encosta aí a rouparia nova
    [[-29.84, 30.4, piso], [-30.4, -29.84, beiralS]].forEach(([a, b, onde]) => { const L = b - a, m = (a + b) / 2; onde.add(caixa(9.6, .25, L, mat(0xd9d8d3), -58.6, 3.45, m), caixa(9.5, .1, L - .02, mat(0x8a8c90), -58.6, 3.61, m), caixa(.14, .46, L, mat(0x5f83b8, { roughness: .9 }), -53.78, 3.42, m), caixa(.12, .34, L, faixaAzul, -63.4, 3.45, m)); });
    piso.add( caixa(.02, .02, .02, real, -59, 1, -28));
    [-30.4, 30.4].forEach(z => (z < 0 ? beiralS : piso).add(caixa(9.6, .42, .14, real, -58.6, 3.42, z)));
    const misula = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [1.35, 0], [1.35, -.12], [0, -.62]].map(q => new THREE.Vector2(...q))), { depth: .24, bevelEnabled: false }); // vigas azuis que afinam para a ponta
    for (let i = 0; i <= 8; i++) { const o = new THREE.Mesh(misula, real); o.position.set(-55.22, 3.33, 29.28 - i * LARGO - (i === 8 ? -.1 : .1)); o.castShadow = true; piso.add(o); }
    [-1, 1].forEach(k => piso.add(caixa(.36, 3.2, .36, cal, -55.35, 1.65, cH + k * 1.75), caixa(.39, 1.05, .39, real, -55.35, .56, cH + k * 1.75))); // dois pilares, na linha da varanda
    piso.add(caixa(.3, .35, LARGO, cal, -55.35, 3.12, cH));
    { // a entrada em terra, o muro de pedra, o portão, a barreira de terra vermelha e a vegetação do talude
        const g = new THREE.Group(), cor9 = new THREE.Color(), tom = new THREE.Color(), H0 = 2.15; let sem = 31; const a9 = () => (sem = sem * 16807 % 2147483647) / 2147483647;
        const altM = v => v < 12 ? mistura(H0, 1.8, v / 12) : mistura(1.8, .25, limita((v - 12) / 9)), ponto9 = (e, u, y) => { const d = 4 + e.w + u; return [e.x - e.dz * d, y, e.z + e.dx * d]; };
        const chao9 = (X, u) => { // altura do terreno: dentro da entrada, ao nível da estrada; por trás do muro de pedra, o monte
            const e = noEixo(kDeX(X)), R = e.y + .36, base = terraE(e, 4 + e.w + Math.max(u, 1.05)) + .03, D = X > BAIA.x2 ? .95 : BAIA.fundo(X), piso = R + .02 * u, v = BAIA.x2 - X;
            if (X > BAIA.x2) { const k = (1 - degrau(0, 8, -v)) * mistura(degrau(.98, 1.1, u), degrau(1, 2.6, u), limita(-v / 2.8)); return mistura(base, Math.max(base, R + H0 - .15), k); }
            if (X >= BAIA.x1) { if (u <= D) return piso; const m = piso + altM(v) - .15; return mistura(m, Math.max(base, m), degrau(D + .3, Math.min(D + 5, 10.9), u)); }
            const t = 1 - degrau(0, 9, BAIA.x1 - X); if (u <= D) return mistura(base, piso, t * degrau(3.1, 3.7, u)); return mistura(mistura(base, piso + altM(v) - .15, t), base, degrau(D + .3, Math.min(D + 5, 10.9), u)); };
        { // o chão: terra e palha seca na entrada, erva e mato no talude
            const XS = [BAIA.x1 - .02, BAIA.x1 + .02, BAIA.x2 - .02, BAIA.x2 + .02], v = [], cs = [], ind = [], NI = 14, NF = 30, NL = NI + NF + 2; for (let x = -162; x < -126.9; x += .4) XS.push(x); XS.sort((p, q) => p - q);
            XS.forEach((X, i) => { const dentro = X > BAIA.x1 && X < BAIA.x2, D = X > BAIA.x2 ? 1.1 : BAIA.fundo(X), e = noEixo(kDeX(X)); for (let k = 0; k < NL; k++) { const u = k <= NI ? mistura(dentro ? .79 : 1.0, D, k / NI) : D + .12 + (17 - D) * Math.pow((k - NI - 1) / NF, 1.3), borda = !i || i === XS.length - 1 || k === NL - 1; v.push(...ponto9(e, u, chao9(X, u) - (borda ? .45 : 0)));
                const palha = limita(.5 + .5 * Math.sin(X * .8 + u * .6) + (a9() - .5) * .5), noPiso = u <= D ? (X >= BAIA.x1 ? 1 : (1 - degrau(0, 8, BAIA.x1 - X)) * degrau(3, 3.8, u)) * (X > BAIA.x2 ? 0 : 1) : 0;
                cor9.set(0x7b5748).lerp(tom.set(0x56703a), .8).lerp(tom.set(0x8b8a4c), .5); tom.set(0x96634c).lerp(new THREE.Color(0xb89b63), limita(palha * degrau(1.2, 4.5, u) + .1)); cor9.lerp(tom, noPiso).offsetHSL(0, 0, (a9() - .5) * .04); cs.push(cor9.r, cor9.g, cor9.b);
                if (i && k) { const c = i * NL + k, b = c - NL; ind.push(b - 1, c - 1, b, b, c - 1, c); } } });
            const q = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); q.setIndex(ind); q.computeVertexNormals(); const o = new THREE.Mesh(q, mat(0xffffff, { vertexColors: true, roughness: 1, side: THREE.DoubleSide })); o.receiveShadow = true; g.add(o); }
        const pedraM = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, map: pintar(512, 512, (c, w, h) => { // pedra de basalto aparelhada à mão, com juntas de cimento
            c.fillStyle = '#8c867b'; c.fillRect(0, 0, w, h); for (let y = 0, f = 0; f < 7; f++) { const al = h / 7; let x = -(f % 2) * 34; while (x < w) { const l = 48 + a9() * 62, t = 74 + a9() * 46; [0, w].forEach(m => { c.fillStyle = `rgb(${t + 4},${t},${t - 5})`; c.beginPath(); c.moveTo(x - m + 6 + a9() * 5, y + 5); c.lineTo(x - m + l - 7, y + 4 + a9() * 6); c.lineTo(x - m + l - 4, y + al - 8 + a9() * 4); c.lineTo(x - m + 5, y + al - 5); c.fill(); }); x += l; } y += al; }
            for (let n = 0; n < 5000; n++) { c.fillStyle = a9() > .5 ? 'rgba(190,184,170,.2)' : 'rgba(40,38,34,.25)'; const q = 1 + a9() * 3; c.fillRect(a9() * w, a9() * h, q, q); } }) }); pedraM.map.wrapS = pedraM.map.wrapT = THREE.RepeatWrapping;
        const muroPedra = (pts, esp) => { // pts: [x, z, base, topo]; a textura vai em metros
            const v = [], uv = []; let L = 0; const quad = (A, B, C, D, a, b, c, d) => { v.push(...A, ...B, ...C, ...C, ...B, ...D); uv.push(...a, ...b, ...c, ...c, ...b, ...d); };
            const S = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * esp / 2, nz = (b[0] - a[0]) / l * esp / 2; if (i) L += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return { p, L, e: k => [p[0] + nx * k, p[1] + nz * k] }; });
            const V = (s, k, y) => { const [x, z] = s.e(k); return [x, y, z]; }, W = 1.7; S.slice(1).forEach((b, i) => { const a = S[i]; [-1, 1].forEach(k => quad(V(a, k, a.p[2]), V(a, k, a.p[3]), V(b, k, b.p[2]), V(b, k, b.p[3]), [a.L / W, a.p[2] / W], [a.L / W, a.p[3] / W], [b.L / W, b.p[2] / W], [b.L / W, b.p[3] / W])); quad(V(a, -1, a.p[3]), V(a, 1, a.p[3]), V(b, -1, b.p[3]), V(b, 1, b.p[3]), [a.L / W, 0], [a.L / W, .2], [b.L / W, 0], [b.L / W, .2]); });
            [S[0], S.at(-1)].forEach(a => quad(V(a, -1, a.p[2]), V(a, -1, a.p[3]), V(a, 1, a.p[2]), V(a, 1, a.p[3]), [0, a.p[2] / W], [0, a.p[3] / W], [.3, a.p[2] / W], [.3, a.p[3] / W]));
            const q = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.computeVertexNormals(); const o = new THREE.Mesh(q, pedraM); o.castShadow = o.receiveShadow = true; g.add(o); };
        const em = (X, u, b, t) => { const e = noEixo(kDeX(X)), p = ponto9(e, u, 0); return [p[0], p[2], e.y + .36 + b, e.y + .36 + t]; };
        { // o muro que segura o monte: nasce junto à levada, um pouco antes da entrada, e curva para dentro até para lá do portão
            const pts = [2.8, 1.9, 1, .3].map(k => em(BAIA.x2 + k, 1.0, -.4, mistura(H0, .8, degrau(0, 2.9, k)))); const c = new THREE.CatmullRomCurve3(BAIA.linha.filter(q => q[0] < 13).map(([v, u]) => new THREE.Vector3(v, 0, u))).getSpacedPoints(26); c.forEach((q, n) => { const X = BAIA.x2 - q.x; pts.push(em(X, q.z + .1, X < BAIA.x1 ? chao9(X, q.z - .3) - noEixo(kDeX(X)).y - .9 : -.4, (X < BAIA.x1 ? chao9(X, q.z - .3) - noEixo(kDeX(X)).y - .36 : 0) + altM(q.x) + Math.sin(n * 1.7) * .05)); }); muroPedra(pts, .42); }
        muroPedra([em(BAIA.x1 + .1, 3.3, -.4, 1.12), em(BAIA.x1 + .1, 2.1, -.4, 1.1), em(BAIA.x1, 1.02, -.4, 1.08), em(BAIA.x1 - 1.6, 1.0, -.4, 1.1), em(BAIA.x1 - 3.2, 1.0, -.4, 1.16), em(BAIA.x1 - 4.9, 1.02, -.4, 1.3)], .4); // o murete de pedra do lado de baixo, em esquadria
        { // portão de tubo, enferrujado, de duas folhas, já descaído
            const fer = mat(0x5a3b2c, { roughness: 1 }), P = t => { const p = em(mistura(BAIA.x2 - 12, BAIA.x1 + .1, t), mistura(7.35, 3.5, t), 0, 0); return [p[0], p[2], p[1]]; }, A = P(0), M = P(.52), B = P(1), T = (p, q, h1, h2, r = .028) => g.add(tuboDe([p[0], p[1] + h1, p[2]], [q[0], q[1] + h2, q[2]], r, fer));
            [[A, 1.75], [M, 2.05], [B, 1.6]].forEach(([p, h]) => T(p, p.map((v, i) => v + (i ? 0 : .001)), -.2, h, .045)); [[A, M, -.12], [B, M, -.08]].forEach(([p, q, cai]) => { [.3, 1.2].forEach(h => T(p, q, h, h + cai)); T(p, q, .75, .75 + cai, .018); T(p, q, 1.2, .3 + cai, .018); }); }
        { // a barreira de terra vermelha, quase a prumo, rente à levada
            const v = [], cs = [], X0 = BAIA.x1 - 4.5, N = 130, col = []; for (let n = 0; n <= N; n++) { const X = mistura(X0, -243, n / N), e = noEixo(kDeX(X)), H = bordaT(X), w = n > 0 && n < N ? 1 : 0; col.push([[.63, 0], [.7 + a9() * .16 * w, H * .3], [.78 + a9() * .2 * w, H * .62], [.92 + a9() * .14 * w, H * .88], [1.12, H + .03], [1.9, H + .1]].map(([u, y]) => ponto9(e, u, e.y + y))); }
            const T = [0x7d4a39, 0x8f5a45, 0x6b3f31, 0x9a6a55, 0x74503f]; for (let n = 1; n <= N; n++) for (let k = 1; k < 6; k++) { const a = col[n - 1], b = col[n]; [[a[k - 1], a[k], b[k - 1]], [b[k - 1], a[k], b[k]]].forEach(t => { cor9.set(k === 5 ? 0x9a8a55 : T[Math.floor(a9() * 5)]).offsetHSL(0, 0, (a9() - .5) * .05); t.forEach(p => { v.push(...p); cs.push(cor9.r, cor9.g, cor9.b); }); }); }
            const q = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); q.computeVertexNormals(); const o = new THREE.Mesh(q, mat(0xffffff, { vertexColors: true, roughness: 1, side: THREE.DoubleSide })); o.receiveShadow = true; g.add(o); }
        const solo = (X, u) => X > -161.5 && X < -127.5 && u < 16.5 ? chao9(X, u) : terraE(noEixo(kDeX(X)), 4 + noEixo(kDeX(X)).w + u);
        { // mato cerrado no talude, palha na entrada
            const mato = [], palha = [], V = [0x55692f, 0x66763a, 0x495a2a, 0x6d7040, 0x6c683c, 0x5d7436], N = movel ? 700 : 1700;
            for (let n = 0; n < N; n++) { const X = mistura(-238, -101, a9()), u = 1.5 + Math.pow(a9(), 1.25) * 15, q = .38 + a9() * .6, D = X > BAIA.x2 ? 0 : X > BAIA.x1 - 7 ? BAIA.fundo(X) + .75 : 0; if (u < D) continue; const e = noEixo(kDeX(X)), [x, , z] = ponto9(e, u, 0); mato.push([x, solo(X, u) + q * .22, z, [q * 1.35, q * .8, q * 1.2], V[Math.floor(a9() * 6)], a9() * 6]); }
            for (let n = 0; n < 7; n++) { const X = BAIA.x1 - .9 - a9() * 3.2, u = 1.5 + a9() * 1.4, q = .6 + a9() * .35, [x, , z] = ponto9(noEixo(kDeX(X)), u, 0); mato.push([x, noEixo(kDeX(X)).y + 1.45 + a9() * .5, z, [q * 1.2, q, q * 1.1], V[Math.floor(a9() * 4)], a9() * 6]); } // a moita grande em cima do murete
            for (let n = 0; n < (movel ? 260 : 620); n++) { const X = mistura(BAIA.x1 - 5, BAIA.x2 - .5, a9()), D = BAIA.fundo(X), u = D - Math.pow(a9(), 1.5) * (D - 1.3), h = .22 + a9() * .45; if (X < BAIA.x1 + .3 && u < 3.9) continue; const [x, , z] = ponto9(noEixo(kDeX(X)), u, 0); palha.push([x, solo(X, u - .15) + h * .42, z, [1, h, 1], [0xc2a566, 0xb3965a, 0xa58a50, 0x8f8a4c][Math.floor(a9() * 4)], a9() * 6, (a9() - .5) * .6, (a9() - .5) * .6]); }
            { // hera a cair por cima do muro da estrada, do estádio para norte; junto ao estádio só uma sebe por trás dele
                const hera = [], VH = [0x7f9f3c, 0x6c8f36, 0x5a7c30, 0x93ad4c, 0x4e6c2c, 0x6f8a3a], NH = movel ? 1100 : 3000;
                for (let n = 0; n < NH; n++) { const kH = mistura(.004, kDeX(22), a9()), e = noEixo(kH), X = kH * 680, topo = .35 + ALTO_E * MURO_E(e.x), t = a9(), cai = t < .55, onda = .6 + .5 * Math.sin(X * .9) * Math.sin(X * .37), u = cai ? .34 + a9() * .3 : .7 + a9() * 2, y = cai ? topo + .35 - Math.pow(a9(), 1.4) * 1.7 * onda : topo + .15 + a9() * 1.1, q = .26 + a9() * .34, [x, , z] = ponto9(e, u, 0); hera.push([x, e.y + y, z, [q * 1.15, q * .75, q], VH[Math.floor(a9() * 6)], a9() * 6, a9() - .5]); }
                for (let n = 0; n < (movel ? 260 : 620); n++) { const X = -94 + a9() * 118; if (Math.abs(X + 37) < 1.6) continue; const e = noEixo(kDeX(X)), q = .28 + a9() * .36, [x, , z] = ponto9(e, 1.25 + a9() * 1.7, 0); hera.push([x, e.y + .35 + ALTO_E * MURO_E(X) * ALTO_EX(X) + .1 + a9() * .55, z, [q * 1.2, q * .8, q], VH[1 + Math.floor(a9() * 5)], a9() * 6]); }
                for (let n = 0; n < (movel ? 120 : 300); n++) { const X = 58 + a9() * 105, e = noEixo(kDeX(X)), d = 4.95 + a9() * 1.5, q = .35 + a9() * .5, x = e.x + e.dz * d, z = e.z - e.dx * d; hera.push([x, e.y + .35 + a9() * 1.3, z, [q * 1.2, q * .85, q], VH[2 + Math.floor(a9() * 4)], a9() * 6]); } // e o mato encostado à vedação do outro lado
                g.add(repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { flatShading: true, roughness: 1 }), hera, true)); }
            const m9 = repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { flatShading: true, roughness: 1 }), mato, true); g.add(m9, repetir(new THREE.ConeGeometry(.05, 1, 4), mat(0xffffff, { roughness: 1 }), palha, true)); }
        { // acácias grandes, de copa aberta, por cima da barreira e do lado do mar
            const copa = [], pes = [], V = [0x566b30, 0x64783a, 0x485c2a, 0x72843f], arv = (x, y, z, h) => { const N = 2 + Math.floor(a9() * 2); for (let k = 0; k < N; k++) { const A = k * 6.28 / N + a9(), i9 = .16 + a9() * .16, l = h * .72; pes.push([x + Math.cos(A) * Math.sin(i9) * l / 2, y + l / 2 - .2, z + Math.sin(A) * Math.sin(i9) * l / 2, [h * .2, l, h * .2], 0x6a5a48, 0, Math.sin(A) * i9, -Math.cos(A) * i9]); }
                for (let k = 0; k < 11; k++) { const A = k * 2.4 + a9(), R = h * (k < 7 ? .36 : .16), q = h * (.17 + a9() * .08); copa.push([x + Math.cos(A) * R, y + h * (k < 7 ? .58 + (k % 3) * .1 : .84), z + Math.sin(A) * R, [q * 1.25, q * .8, q * 1.15], V[Math.floor(a9() * 4)], A]); } };
            [[-160, 7.5, 5.6], [-164.5, 5.2, 6.6], [-169, 8, 6], [-181, 4.6, 5.8], [-187, 6.4, 6.6], [-196, 4.4, 5.6], [-205, 6.2, 6.2]].forEach(([X, u, h]) => { const [x, , z] = ponto9(noEixo(kDeX(X)), u, 0); arv(x, solo(X, u), z, h); });
            [[-176, 10.5, 4.6], [-184, 9.6, 5.2], [-190, 11, 5.6], [-197, 9.8, 5], [-209, 11, 4.6]].forEach(([X, d, h]) => { const e = noEixo(kDeX(X)), x = e.x + e.dz * d, z = e.z - e.dx * d; arv(x, Math.min(altura(puxa0(x), z), e.y + .2), z, h); });
            const direita = (X, d) => { const e = noEixo(kDeX(X)), x = e.x + e.dz * d, z = e.z - e.dx * d; return [x, Math.min(altura(puxa0(x), z), e.y + .5), z]; };
            [[69, 9.5, 5], [76, 8.6, 5.6], [88, 10, 5.4], [97, 8.4, 6], [108, 9.6, 5.2], [119, 8.6, 5.8], [131, 10, 5.4], [146, 9, 5.8]].forEach(([X, d, h]) => arv(...direita(X, d), h));
            [[71, 12, 12], [82, 13.5, 13.5], [92, 12.5, 11.5], [103, 13, 13], [114, 12.4, 12], [126, 13.5, 13], [139, 12.6, 12]].forEach(([X, d, h]) => { const [x, y, z] = direita(X, d); pes.push([x, y + h * .42, z, [h * .13, h * .86, h * .13], 0xa89a86]); // eucaliptos: tronco claro e alto, copa em tufos soltos
                for (let k = 0; k < 15; k++) { const t = k / 14, A = k * 2.4 + X, R = h * .2 * Math.sin(Math.PI * (.2 + t * .75)), q = h * (.075 + a9() * .035); copa.push([x + Math.cos(A) * R, y + h * (.46 + t * .54), z + Math.sin(A) * R, [q * 1.2, q, q * 1.1], [0x6b8058, 0x5c7349, 0x7b9067][k % 3], A]); } });
            g.add(repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true }), copa, true), repetir(new THREE.CylinderGeometry(.09, .16, 1, 6), mat(0xffffff), pes, true)); }
        cena.add(rigido(g));
    }
    // luzes nos postes da estrada: braço curvo por cima da faixa e, à noite, uma mancha de luz no alcatrão. Só do lado direito de quem sobe; os do lado do muro levam apenas o fio
    const fixo = m => { m.defines = { ...(m.defines || {}), RIGIDO: '' }; return m; }; // já rígidos à partida: assim o brilho pode mudar com a hora
    const brilhoRua = fixo(new THREE.MeshBasicMaterial({ map: pintar(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,238,200,1)'); g.addColorStop(.35, 'rgba(255,232,190,.5)'); g.addColorStop(1, 'rgba(255,228,180,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -8 })), luzRua = fixo(mat(0xffffff, { emissive: 0xffe2a8, emissiveIntensity: 0 }));
    { const LE = curva.getLength(), cinzaR = mat(0x8b8f96), pretoR = mat(0x4a4f57, { roughness: .6 }), betaoR = mat(0xa39c8f, { roughness: 1 }), madeiraR = mat(0x8b7558, { roughness: 1 }), madeira = (x, topo, z, l) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(.1, .15, l, 10), madeiraR); o.position.set(x, topo - l / 2, z); o.castShadow = true; r.add(o); }, r = new THREE.Group(), pontas = [], pontasD = [];
        const zincoR = mat(0x9ba2a8, { metalness: .25, roughness: .45 }), corpoL = mat(0x8e949a, { roughness: .45, metalness: .15 }), LAD = movel ? 8 : 16, V3 = (...q) => new THREE.Vector3(...q);
        const peca = (geo, m, onde, pos, ry = 0, rx = 0) => { const o = new THREE.Mesh(geo, m); o.rotation.order = 'YXZ'; o.position.set(...pos); o.rotation.set(rx, ry, 0); o.castShadow = true; onde.add(o); return o; };
        const cinta = (tipo, C, y, ang) => { // a cinta de aço que abraça o poste: redonda na madeira, quadrada no betão
            if (tipo === 'madeira' || tipo === 'aco') peca(new THREE.CylinderGeometry(tipo === 'aco' ? .138 : .121, tipo === 'aco' ? .138 : .123, .045, movel ? 12 : 22), zincoR, r, [C[0], y, C[2]]); else { const [a, b] = tipo === 'alta' ? [.385, .645] : [.264, .224]; peca(new THREE.BoxGeometry(a, .045, b), zincoR, r, [C[0], y, C[2]], ang); } };
        const lanterna = () => { // luminária LED: corpo de alumínio achatado, pescoço que recebe o braço, alhetas em cima, célula e, por baixo, o vidro com os módulos
            const g = new THREE.Group(), f = new THREE.Shape(), a = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); }; f.moveTo(-.045, 0); f.lineTo(-.05, .13); f.bezierCurveTo(-.06, .2, -.145, .2, -.15, .3); f.lineTo(-.15, .58); f.bezierCurveTo(-.15, .72, -.09, .75, 0, .75); f.bezierCurveTo(.09, .75, .15, .72, .15, .58); f.lineTo(.15, .3); f.bezierCurveTo(.145, .2, .06, .2, .05, .13); f.lineTo(.045, 0); f.closePath();
            a(new THREE.ExtrudeGeometry(f, { depth: .04, bevelEnabled: true, bevelSize: .012, bevelThickness: .016, bevelSegments: movel ? 1 : 3, curveSegments: movel ? 4 : 10 }).rotateX(Math.PI / 2).scale(1, 1, 1).translate(0, .036, 0), corpoL, 0, 0, 0);
            for (let n = -3; n <= 3; n++) a(new THREE.BoxGeometry(.007, .024, .2), corpoL, n * .032, .062, .5); a(new THREE.BoxGeometry(.13, .024, .13), corpoL, 0, .06, .27); a(new THREE.CylinderGeometry(.032, .036, .045, LAD), pretoR, 0, .085, .25); // alhetas, caixa da corrente e célula
            a(new THREE.CylinderGeometry(.04, .043, .15, LAD).rotateX(Math.PI / 2), corpoL, 0, .012, -.01); [-.04, .03].forEach(z => a(new THREE.CylinderGeometry(.008, .008, .096, 6).rotateZ(Math.PI / 2), pretoR, 0, .012, z)); // encaixe do braço e os parafusos
            a(new THREE.BoxGeometry(.25, .008, .39), pretoR, 0, -.024, .46); [[-.055, .37], [.055, .37], [-.055, .54], [.055, .54]].forEach(([x, z]) => a(new THREE.BoxGeometry(.09, .008, .145), luzRua, x, -.029, z)); return g; };
        const pinca = (tipo, C, n, meia, y, ang, rumo) => { // suporte do fio: cinta e chapa no poste, gancho e a pinça preta por onde passa o cabo; devolve o sítio do cabo
            const E = (d, h) => [C[0] + n[0] * d, y + h, C[2] + n[1] * d], a9 = Math.atan2(n[0], n[1]); cinta(tipo, C, y, ang); peca(new THREE.BoxGeometry(.075, .17, .014), zincoR, r, E(meia + .012, 0), a9); [-.055, .055].forEach(h => peca(new THREE.CylinderGeometry(.012, .012, .03, 6).rotateX(Math.PI / 2), zincoR, r, E(meia + .026, h), a9));
            const gancho = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([E(meia, .02), E(meia + .09, .02), E(meia + .135, .0), E(meia + .15, -.035), E(meia + .125, -.06), E(meia + .1, -.04)].map(q => V3(...q))), 14, .0095, 6), zincoR); gancho.castShadow = true; r.add(gancho);
            peca(new THREE.BoxGeometry(.016, .085, .03), pretoR, r, E(meia + .128, -.095), rumo); peca(new THREE.BoxGeometry(.05, .062, .15), pretoR, r, E(meia + .128, -.15), rumo); peca(new THREE.CylinderGeometry(.03, .03, .16, LAD).rotateX(Math.PI / 2), pretoR, r, E(meia + .128, -.158), rumo); return E(meia + .128, -.16); };
        const candeeiro = (k0, s, recuo = 7.2, modo = '') => { // modo: 'preso' a um poste que já lá está; 'duplo', com outra luz virada para dentro
            // s: 1 do lado do muro, -1 do lado direito de quem sobe
            const e = noEixo(k0), l = s > 0 ? (recuo < 3 ? 4 + e.w + recuo : 5.9 + e.w) : recuo, topo = e.y + 8.1 + (s > 0 ? ALTO_E * MURO_E(e.x) * ALTO_EX(e.x) : 0), P = (d, y) => [e.x - e.dz * d * s, y, e.z + e.dx * d * s]; // P: d a contar do eixo, para o lado do poste
            const ang = -Math.atan2(e.dz, e.dx), rumo = Math.atan2(e.dx, e.dz), CP = P(l, 0), fora = [-e.dz * s, e.dx * s], tipo = modo === 'preso' ? 'alta' : s > 0 || recuo > 7 ? 'madeira' : 'betao', meiaP = tipo === 'alta' ? .315 : tipo === 'madeira' ? .118 : .11; if (modo === 'preso') { CP[0] += fora[0] * .1; CP[2] += fora[1] * .1; } // CP: o meio do poste
            if (s > 0) { if (k0 > .51 || k0 < .2) { madeira(CP[0], topo, CP[2], 9.4); peca(new THREE.CylinderGeometry(.09, .107, .03, LAD), zincoR, r, [CP[0], topo + .012, CP[2]]); pontas.push(pinca(tipo, CP, [-fora[0], -fora[1]], meiaP, topo - .2, ang, rumo)); } else { peca(new THREE.SphereGeometry(.132, movel ? 12 : 22, 6, 0, 7, 0, Math.PI / 2).scale(1, .35, 1), zincoR, r, [CP[0], topo, CP[2]]); pontas.push(pinca('aco', CP, [-fora[0], -fora[1]], .13, topo - .2, ang, rumo)); } return; } // do lado do muro só há poste e fio, sem luz
            pontasD.push([k0, pinca(tipo, CP, fora, meiaP, topo - .17, ang, rumo)]); if (tipo === 'betao') peca(new THREE.BoxGeometry(.262, .035, .222), zincoR, r, [CP[0], topo + .016, CP[2]], ang); else if (tipo === 'madeira') peca(new THREE.CylinderGeometry(.09, .107, .03, LAD), zincoR, r, [CP[0], topo + .012, CP[2]]);
            if (modo !== 'preso') { const [x, , z] = P(l, 0); if (recuo > 7) madeira(x, topo, z, 9.4); else { const naM = x > 23.6 && x < 73.5 /* por trás do Sector Norte, assenta no patamar do muro da estrada, atrás da vedação */, hP = naM ? 8.16 : 14.4, o = caixa(.24, hP, .2, betaoR, x, topo - hP / 2, z); if (naM) r.add((b => { b.rotation.y = -Math.atan2(e.dz, e.dx); return b; })(caixa(.32, .05, .24, zincoR, x, topo - hP + .03, z))); o.rotation.y = -Math.atan2(e.dz, e.dx); r.add(o); } } // à direita, com candeeiro e sem fio: de madeira pela estrada abaixo, de betão junto ao estádio
            (modo === 'duplo' ? [1, -1] : [1]).forEach(v9 => { const cosR = v9 > 0 ? 1 : -.74, senR = v9 > 0 ? 0 : .67, B = (d, y) => { const q = P(l - d * cosR, y); return [q[0] - e.dx * d * senR, y, q[2] - e.dz * d * senR]; }; /* a de dentro roda para a rampa do bar */ const d0 = (tipo === 'alta' ? .215 : meiaP) + .034 /* o tubo corre por fora, encostado à face do poste */, arco = [[d0, -1.12], [d0, -.7], [d0, -.3], [d0, -.1]]; for (let n = 1; n <= 10; n++) { const a = n / 10 * 1.466; arco.push([d0 + .95 * (1 - Math.cos(a)), -.1 + .72 * Math.sin(a)]); } [1.4, 1.9, 2.42].forEach(d => arco.push([d0 + d, .616 + .08 * (d - .851)])); /* sobe a prumo, encostado ao poste, dobra numa curva só e segue a direito até à luz */
                const braco = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arco.map(([d, y]) => new THREE.Vector3(...B(d, topo + y))), false, 'centripetal'), movel ? 30 : 56, .03, movel ? 8 : 14), zincoR); braco.castShadow = true; r.add(braco);
                const pA = B(0, 0), pB = B(1, 0), aB = Math.atan2(pB[0] - pA[0], pB[2] - pA[2]); [-1, -.42].forEach(y => { cinta(tipo, CP, topo + y, ang); peca(new THREE.BoxGeometry(.13, .06, .075), zincoR, r, B(d0 - .012, topo + y), aB); [-1, 1].forEach(k => { const q = B(d0 + .024, topo + y); peca(new THREE.CylinderGeometry(.0095, .0095, .03, 6).rotateX(Math.PI / 2), pretoR, r, [q[0] + Math.cos(aB) * k * .048, q[1], q[2] - Math.sin(aB) * k * .048], aB); }); }); peca(new THREE.SphereGeometry(.03, 8, 6), zincoR, r, B(d0, topo - 1.12)); // duas abraçadeiras com parafusos prendem o braço ao poste
                const cab = lanterna(), p1 = B(d0 + 2.42, topo + .741); cab.rotation.order = 'YXZ'; cab.position.set(...p1); cab.rotation.set(-.08, aB, 0); r.add(cab); if (v9 < 0) cena.userData.luzBar = [p1[0], p1[2], e.y]; });
            const v = [], uv = [], ind = [], N = 10; for (let n = 0; n <= N; n++) { const q = noEixo(k0 + (n / N - .5) * 17 / LE), [a, b] = s > 0 ? [-3.6, 4 + q.w] : [-5, 4.4]; [0, 1].forEach(m => { const d = mistura(a, b, m) * s; v.push(q.x - q.dz * d, q.y + .37, q.z + q.dx * d); uv.push(n / N, mistura(0, .86, m)); }); if (n) { const c = n * 2; ind.push(c - 2, c, c - 1, c - 1, c, c + 1); } }
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals(); r.add(new THREE.Mesh(g, brilhoRua)); };
        [.06, .115, .17].forEach(k => candeeiro(k, 1, 2)); for (let i = 0; i < 6; i++) candeeiro((.28 + i * .07) * .8, 1); candeeiro(kDeX(BAIA.x2 - .9), 1, 1.35); /* à esquina da entrada */ [.609, .665, .721, .777, .833].forEach(k => candeeiro(k, 1)); // o lado esquerdo continua pela estrada abaixo
        for (let i = 0; i < 7; i++) candeeiro(.536 + i * .048, -1);
        [[-95.4, 5.35], [-67.2, 5.15, 'duplo'] /* duas luzes: uma para a estrada e outra para a rampa do bar; */ /* atrás do pilar mais baixo da porta do bar, dentro do jardim */, [-34.4, 4.95] /* rente à vedação, por trás do murete, sem tocar na pala */].forEach(([X, d, m]) => { const n0 = r.children.length; candeeiro(kDeX(X), -1, d, m); if (X !== -34.4) return; const n1 = r.children.length, A9 = pontasD.at(-1); candeeiro(kDeX(-35.7), -1, 6.02, m); cena.userData.fio9 = [A9[1], pontasD.pop()[1]]; cena.userData.poste9A = r.children.slice(n0, n1); cena.userData.poste9B = r.children.slice(n1); r.children.slice(n0).forEach(o => { o.userData.vivo = true; }); }); // nos acessos dos próximos anos a vedação recua e este poste fica por trás dela
        { const kS = kDeX(-4); candeeiro(kS, -1, 5.3, 'preso'); for (let n = 1; n < 7; n++) candeeiro(kS - n * 31 / LE, -1, n < 3 ? 4.775 : 4.95); } // o segundo poste de alta tensão também tem luz para a estrada; daí para cima, postes com candeeiro por trás da vedação, de 31 em 31 metros
        // como nas fotografias: na esquina da rampa, ao pé da porta do bar e a seguir ao portão, por trás da rede
        // o fio da luz vai de poste em poste, dos dois lados: do esquerdo, só fio; do direito, de candeeiro em candeeiro até ao da pala
        const [fA, fB] = cena.userData.fio9, fios9 = troca => { const f = []; [pontas, pontasD.sort((a, b) => a[0] - b[0]).map(q => q[1])].forEach(linha9 => linha9.slice(1).forEach((B, n) => { let A = linha9[n]; const meu9 = A === fA || B === fA; if (meu9 !== (troca > 0)) return; if (troca === 2) { if (A === fA) A = fB; if (B === fA) B = fB; } const K = 14, L = Math.hypot(B[0] - A[0], B[2] - A[2]), nx = -(B[2] - A[2]) / L * .018, nz = (B[0] - A[0]) / L * .018, pt = k => { const t = k / K; return [mistura(A[0], B[0], t), mistura(A[1], B[1], t) - .55 * 4 * t * (1 - t), mistura(A[2], B[2], t)]; }; for (let k = 1; k <= K; k++) { const a = pt(k - 1), b = pt(k); [[nx, 0, nz], [0, .018, 0]].forEach(([dx, dy, dz]) => { const q = [[a, -1], [a, 1], [b, -1], [b, 1]].map(([m, e]) => [m[0] + dx * e, m[1] + dy * e, m[2] + dz * e]); f.push(...q[0], ...q[1], ...q[2], ...q[2], ...q[1], ...q[3]); }); } }));
        const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(f, 3)), new THREE.MeshBasicMaterial({ color: 0x17181a, side: THREE.DoubleSide })); r.add(o); return o; }; fios9(0); cena.userData.poste9A.push(fios9(1)); cena.userData.poste9B.push(fios9(2)); cena.userData.poste9B.forEach(o => { o.visible = false; });
        cena.add(rigido(r));
    }
    // candeeiros e tubagem por baixo da pala; à noite, um clarão na parede
    const clarao = pintar(64, 64, c => { const g = c.createRadialGradient(32, 10, 0, 32, 20, 34); g.addColorStop(0, 'rgba(255,244,214,.95)'); g.addColorStop(.5, 'rgba(255,238,200,.35)'); g.addColorStop(1, 'rgba(255,238,200,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
    const brilhoPala = new THREE.MeshBasicMaterial({ map: clarao, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < 8; i++) {
        const z = 29.5 - (i + .5) * LARGO, o = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.2), brilhoPala);
        piso.add(caixa(.2, .12, .5, lampada, -54.75, 3.27, z));
        o.rotation.y = Math.PI / 2; o.position.set(i === 3 ? -57.8 : -55.02, 1.7, z);
        const c = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 7.2).rotateX(-Math.PI / 2), brilhoPala); c.position.set(-54.4, .14, z);
        piso.add(o, c);
    }
    piso.add(caixa(.04, .04, 59, mat(0xc9c4b8), -55.1, 3.05, 0), caixa(.03, .03, 59, mat(0xb9b4a8), -55.1, 2.97, 0));
    // parede do fundo do átrio: DAE de um lado do pilar, quadros elétricos do outro
    const ferrugemQ = mat(0xa8713f, { roughness: 1 }), quadroC = mat(0xb9b5aa), puxador = mat(0x2a2d33);
    piso.add(caixa(.16, .62, .6, mat(0x1c6b3e), -57.77, 1.62, cH + .56), caixa(.1, .42, .34, quadroC, -57.8, 2.02, cH - .42), caixa(.16, .3, .42, mat(0xd9d2b8), -57.78, 2.2, cH - .84), caixa(.03, .16, .34, puxador, -57.69, 2.2, cH - .84));
    piso.add(caixa(.12, .56, .46, ferrugemQ, -57.79, 1.56, cH - .47), caixa(.11, .8, .62, quadroC, -57.79, 1.66, cH - 1.02), caixa(.12, .46, .42, mat(0xeae7de), -57.79, .98, cH - .48), caixa(.04, .05, .05, puxador, -57.72, 1.56, cH - .3), caixa(.04, .05, .05, puxador, -57.72, .98, cH - .62));
    for (let i = 0; i <= 6; i++) piso.add(caixa(.03, .64, .02, mat(0x9aa0a6), -57.64, 1.62, cH + .26 + i * .1)); // grade do DAE
    [-.31, .31].forEach(y => piso.add(caixa(.03, .03, .62, mat(0x9aa0a6), -57.64, 1.62 + y, cH + .56)));
    const grade = [], caixil = [];
    const janelaAlta = (z, w) => {
        { const o = caixa(.02, .72, w, vidroCab, -55.2, 2.36, z); o.castShadow = o.receiveShadow = false; piso.add(o); }
        for (let n = 1; n * .42 < w; n++) grade.push([-55.11, 2.36, z - w / 2 + n * .42, [.04, .74, .04]]);
        caixil.push([-55.11, 2.74, z, [.05, .06, w + .1]], [-55.11, 1.98, z, [.05, .06, w + .1]], [-55.11, 2.36, z - w / 2, [.05, .78, .06]], [-55.11, 2.36, z + w / 2, [.05, .78, .06]]);
    };
    const letreiro3 = (w, h, y, z, px, fazer) => { // placa na parede
        const t = pintar(px, Math.round(px * h / w), fazer), o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .7, transparent: true }));
        o.rotation.y = Math.PI / 2; o.position.set(-55.08, y, z); piso.add(o);
        return t;
    };
    const dizeres = (...linhas) => (c, a, b) => { c.fillStyle = '#f6f7f8'; c.fillRect(0, 0, a, b); c.fillStyle = '#22336e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${Math.round(b / linhas.length * .62)}px Gilroy-Bold, Arial`; linhas.forEach((l, i) => c.fillText(l, a / 2, b * (i + .55) / linhas.length, a * .9)); };
    // [z da porta, janelas [z, largura], aberta] da esquerda para a direita; o número conta da direita
    const PORTAS = [[25.8, [[28.2, 1.9], [23.5, 2.2]]], [18.4, [[20.8, 2.3], [16.1, 2.2]]], [8.35, [[11, 2.6], [13.3, 1.2]]], null, [-6.55, []], [-8.15, [[-11.6, 2.8]], 1], [-17.3, [[-14.7, 2.6], [-21, 2.4]]], [-25.8, [[-23.6, 1.6], [-28.1, 2]]]];
    let numero = 8;
    const portasG = new THREE.Group(), PORTAS_V = [], X_PAREDE = empurra(-55.11), zReal = z => z /* o acerto ao comprimento do edifício faz-se depois, como em tudo o resto */; piso.add(portasG); // as portas das cabines abrem mesmo: z é o meio de cada uma, 
    const abrePorta = (z, n) => { // todas abrem para dentro; a 2, a 4 e a 7 têm as dobradiças do outro lado
        const g = new THREE.Group(), f = new THREE.Group(), k = n === 2 || n === 4 || n === 7 ? -1 : 1, X = X_PAREDE;
        f.position.set(X - .17, 0, z + k * .56); f.add(caixa(.05, 2.165, 1.12, real, 0, 1.1975, -k * .56) /* sem soleira: a folha vai até ao passeio */); ferragens(f, { W: 1.12, H: 2.165, e: .05, s: -k, y0: .115, yM: .95, dobra: -1, ferro: real });
        if (n) { const o = piso.children.at(-1); piso.remove(o); o.position.set(.03, 1.78, -k * .56); f.add(o); }
        g.add(f); portasG.add(rigido(g)); PORTAS_V.push({ z, f, abre: k * 1.62, k: 0, quer: 0, n }); };
    PORTAS.forEach(d => {
        if (!d) return;
        const [z, vidros3, aberta] = d, n = aberta ? (numero--, 0) : --numero; // a enfermaria não tem número
        if (!aberta) {
            const o = letreiro3(.5, .5, 1.78, z, 96, (c, a, b) => { c.clearRect(0, 0, a, b); c.fillStyle = '#ff7a3c'; c.font = '74px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, a / 2, b * .55); }); abrePorta(z, n);
        } else { PORTAS_V.push({ z, f: null, k: 1, quer: 1, n: 0 });  const f = new THREE.Group(); f.add(caixa(1, 2.14, .05, real, -.5, 1.185, 0)); ferragens(f, { W: 1, H: 2.14, e: .05, eixo: 'x', s: -1, y0: .115, yM: .95, dobra: 1, ferro: real }); f.position.set(-55.24, 0, ENF.a + .115); f.rotation.y = -.05; piso.add(f); } // a da enfermaria também abre para dentro e está encostada à parede
        vidros3.forEach(j => janelaAlta(...j));
    });
    piso.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0x2b4379), grade), repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xe9edf2), caixil));
    letreiro3(.95, .26, 1.75, -5.35, 256, dizeres('ROUPARIA')); const placaRoup = piso.children.at(-1);
    letreiro3(.5, .6, 1.2, -9.4, 200, dizeres('Departamento', 'Clínico'));
    letreiro3(.6, .32, 1.8, 9.35, 240, dizeres('Equipa de', 'Arbitragem'));
    {
        const t = pintar(192, 200, (c, a, b) => {
            c.fillStyle = '#146b3a'; c.fillRect(0, 0, a, b);
            c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(a * .4, b * .52); c.bezierCurveTo(-a * .06, b * .24, a * .2, b * .02, a * .4, b * .2); c.bezierCurveTo(a * .6, b * .02, a * .86, b * .24, a * .4, b * .52); c.fill();
            c.fillStyle = '#146b3a'; c.beginPath(); [[.43, .14], [.31, .31], [.39, .31], [.35, .45], [.5, .26], [.41, .26]].forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](u * a, v * b)); c.fill();
            c.fillStyle = '#ffffff'; c.fillRect(a * .8, b * .07, a * .05, b * .15); c.fillRect(a * .75, b * .12, a * .15, b * .05);
            c.fillRect(a * .08, b * .6, a * .84, b * .34); c.fillStyle = '#146b3a'; c.font = '54px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DAE', a / 2, b * .78);
        });
        const o = new THREE.Mesh(new THREE.PlaneGeometry(.54, .56), new THREE.MeshStandardMaterial({ map: t, roughness: .6 }));
        o.rotation.y = Math.PI / 2; o.position.set(-57.68, 1.62, cH + .56); piso.add(o);
    }
    // avisos a flutuar: o DAE no átrio e o Wi-Fi na zona dos sócios
    const avisoDae = new THREE.Group(), wifi = { g: new THREE.Group(), partes: [] }, solto = (onde, w, h, px, fazer) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: 0, map: pintar(px, Math.round(px * h / w), fazer) })); o.scale.set(w, h, 1); o.renderOrder = 9; onde.add(o); return o; };
    { // à parte das outras salas, num prato que roda
        const u = novaCab.userData, o = new THREE.Group(), prato = new THREE.Group(), copias = new Map(); o.rotation.y = Math.PI / 2; o.position.x = -62; prato.position.set(novaCab.position.x + u.meio, 0, 0); novaCab.position.x = -u.meio; rigido(novaCab);
        novaCab.traverse(q => { if (!q.isMesh) return; if (!copias.has(q.material)) { const m = q.material.clone(); m.defines = { ...q.material.defines }; m.clippingPlanes = [u.corte]; copias.set(q.material, m); } q.material = copias.get(q.material); q.castShadow = false; });
        rigido(u.moldura); u.arestas.position.x = u.moldura.position.x = -u.meio; u.prato = prato; prato.visible = false; prato.add(novaCab, u.arestas, u.moldura); o.add(prato); cena.add(o);
    }
    avisoDae.visible = wifi.g.visible = false; avisoDae.position.set(-57.5, 2.52, cH + .56); piso.add(avisoDae); cena.add(wifi.g);
    solto(avisoDae, .6, .6, 256, (c, a, b) => { c.fillStyle = '#12863f'; c.fillRect(0, 0, a, b); c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(12, 12, a - 24, b - 24); const x = a / 2, y = 78; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y + 72); c.bezierCurveTo(x - 110, y + 2, x - 56, y - 62, x, y - 12); c.bezierCurveTo(x + 56, y - 62, x + 110, y + 2, x, y + 72); c.fill(); c.fillStyle = '#12863f'; c.beginPath(); [[8, -14], [-22, 22], [-2, 22], [-12, 54], [22, 12], [2, 12]].forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](x + u, y + v)); c.fill(); c.fillStyle = '#fff'; c.font = '70px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DAE', x, 202); });
    [0, 1, 2, 3].forEach(n => wifi.partes.push(solto(wifi.g, 1.5, 1.2, 320, (c, a, b) => { c.clearRect(0, 0, a, b); c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = 'round'; c.lineWidth = 25; c.shadowColor = 'rgba(15,143,198,.95)'; c.shadowBlur = 16; c.beginPath(); if (n) { c.arc(a / 2, b - 38, 20 + n * 48, -Math.PI * .75, -Math.PI * .25); c.stroke(); } else { c.arc(a / 2, b - 42, 20, 0, 7); c.fill(); } })));
    { const o = solto(wifi.g, 1.9, .36, 760, (c, a, b) => { c.clearRect(0, 0, a, b); c.fillStyle = '#fff'; c.shadowColor = 'rgba(5,9,25,.85)'; c.shadowBlur = 14; c.font = '62px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('WI-FI SÓCIOS EM BREVE', a / 2, b / 2 - 1, a * .92); }); o.position.y = -.82; wifi.partes.push(o); }
    wifi.g2 = wifi.g.clone(); wifi.partes2 = wifi.g2.children.map(o => (o.material = o.material.clone())); cena.add(wifi.g2); wifi.g.position.set((CX + CL / 2 + MEIO2) / 2, 10.2, -46.9); wifi.g2.position.set((CX - CL / 2 + MEIO1) / 2, 10.2, -46.9);
    // à porta da enfermaria e da rouparia, duas pessoas à conversa
    const conversa = new THREE.Group(), FALAM = []; piso.add(conversa);
    const ANDANTES = [[-54.5, -7.55, 0x2f7fd6, 0], [-54.45, -6.25, 0xf2f4f7, 1]].map(([x, z, cor9, mulher]) => { const X = empurra(x) + .35, ry = mulher ? Math.PI + .2 : -.15; rigido(boneco(conversa, [X, .1, z], cor9, 'conversa', { mulher, ry, calca: mulher ? 0x1d4f9c : 0x1d2756 })); const o = VIVOS.at(-1);
        o.g.traverse(q => { q.castShadow = false; }); const s9 = new THREE.Mesh(new THREE.CircleGeometry(.42, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a0d14, transparent: true, opacity: .28, depthWrite: false })); s9.position.y = .012; rigido(s9); o.g.add(s9); // a sombra anda com eles
        return { o, mulher, x: X, z, ry, conversaEm: [X, z, ry], faixa: mulher ? -57.05 : -56.4 /* os dois sempre no passeio das portas, sem pisar o degrau */, rota: [], espera: 5 + mulher * 2, estado: 'conversa', porta: null, passo: 0, cede: 0 }; });
    { // andam pelo passeio, de porta em porta: ela mais na rouparia, ele mais na enfermaria, e os dois pelas cabines; de vez em quando param à conversa
        let q9 = 5381, antes = 0; const sorte = () => (q9 = (q9 * 16807) % 2147483647) / 2147483647, VEL = 1.15, ENTRA = X_PAREDE - 1.72, FUNDO9 = X_PAREDE - 2.9;
        const ROUP = PORTAS_V.reduce((a, b) => Math.abs(b.z + 6.55) < Math.abs(a.z + 6.55) ? b : a), CLIN = PORTAS_V.find(q => !q.f), CABS = PORTAS_V.filter(q => q !== ROUP && q !== CLIN);
        const decide = (p, semConversa) => { const outro = ANDANTES.find(q => q !== p); p.porta = null;
            if (!semConversa && (outro.estado === 'conversa' || (outro.estado !== 'dentro' && sorte() < .2))) { const [cx, cz] = p.conversaEm; p.rota = [[p.faixa, p.z], [p.faixa, cz], [cx, cz]]; p.estado = 'vai conversar'; return; }
            const sua = p.mulher ? ROUP : CLIN; let d = p.ultima !== sua && sorte() < .5 ? sua : CABS[Math.floor(sorte() * CABS.length)]; if (d === outro.porta || d === p.ultima) d = CABS.find(q => q !== outro.porta && q !== p.ultima);
            p.porta = p.ultima = d; p.estado = 'vai entrar'; p.rota = [[p.faixa, p.z], [p.faixa, d.z], [X_PAREDE + 1.1, d.z], [d.f ? ENTRA : FUNDO9, d.z, 1]]; };
        const chega = p => { if (p.estado === 'vai conversar') { p.estado = 'conversa'; p.espera = 24; const outro = ANDANTES.find(q => q !== p); if (outro.estado === 'conversa') p.espera = outro.espera = 7 + sorte() * 7; }
            else if (p.estado === 'vai entrar') { p.estado = 'dentro'; p.espera = 3 + sorte() * 6; }
            else decide(p); };
        const anda = (p, dt) => { const outro = ANDANTES.find(q => q !== p), g = p.o.g; let mexe = false;
            if (p.rota.length) { const [tx, tz, pelaPorta] = p.rota[0], dx = tx - p.x, dz = tz - p.z, L = Math.hypot(dx, dz);
                if (pelaPorta && p.porta.f) p.porta.quer = 1;
                const parado = pelaPorta && p.porta.f && p.porta.k < .8, ex = outro.x - p.x, ez = outro.z - p.z, perto = !p.mulher && outro.o.g.visible && L > .05 && Math.hypot(ex, ez) < .72 && (ex * dx + ez * dz) > 0 && p.cede < 2.5; // ele deixa-a passar
                if (L < .02) { p.rota.shift(); if (!p.rota.length) chega(p); } else { const rumo = Math.atan2(dx, dz), falta = Math.atan2(Math.sin(rumo - p.ry), Math.cos(rumo - p.ry)); p.ry += falta * Math.min(1, dt * 7);
                    if (perto) p.cede += dt; else if (!parado && Math.abs(falta) < 1) { const d = Math.min(L, VEL * dt); p.x += dx / L * d; p.z += dz / L * d; p.passo += d; p.cede = Math.max(0, p.cede - dt * .5); mexe = true; if (d >= L - 1e-6) { p.rota.shift(); if (!p.rota.length) chega(p); } } }
            } else { p.espera -= dt; if (p.estado === 'conversa') { const [, , r9] = p.conversaEm; p.ry += Math.atan2(Math.sin(r9 - p.ry), Math.cos(r9 - p.ry)) * Math.min(1, dt * 5); if (p.espera <= 0) decide(p, true); }
                else if (p.estado === 'dentro') { if (p.porta.f && p.espera < .9) p.porta.quer = 1; if (p.espera <= 0 && p.porta.k > .8) { p.estado = 'sai'; p.rota = [[X_PAREDE + 1.1, p.porta.z, 1], [p.faixa, p.porta.z]]; } } }
            g.visible = !(p.estado === 'dentro' && p.porta.f && p.porta.k < .01); g.position.set(p.x, .1 + (p.porta && p.porta.f ? .1 * degrau(X_PAREDE + .12, X_PAREDE - .16, p.x) : 0), p.z); g.rotation.y = p.ry; p.o.andar = mexe; p.o.passo = p.passo; p.o.acao = p.estado === 'conversa' && outro.estado === 'conversa' ? 'conversa' : 'observa'; };
        ANDANTES.mover = (agora, perto) => { const dt = limita((agora - antes) / 1000, 0, .1); antes = agora; if (reduzido || !conversa.visible) return;
            if (perto && !ANDANTES.viu) { ANDANTES.forEach(p => { [p.x, p.z, p.ry] = p.conversaEm; p.rota = []; p.porta = null; p.estado = 'conversa'; p.espera = 11 + p.mulher * 2.5; }); PORTAS_V.forEach(q => { if (q.f) q.k = 0; }); } ANDANTES.viu = perto; // quem chega às cabines encontra-os à conversa; só depois é que seguem à vida deles
            PORTAS_V.forEach(q => { q.quer = q.f ? 0 : 1; }); ANDANTES.forEach(p => anda(p, dt)); PORTAS_V.forEach(q => { if (!q.f) return; q.k += limita(q.quer - q.k, -dt * 1.5, dt * 1.9); q.f.rotation.y = q.abre * suave(q.k); }); };
    }
    const quadro = letreiro3(.95, 1.15, 2.15, -9.4, 256, (c, a, b) => { c.fillStyle = '#f7f8f9'; c.fillRect(0, 0, a, b); c.fillStyle = '#1d2756'; c.textAlign = 'center'; c.font = '17px Gilroy-Bold, Arial'; c.fillText('Grupo Recreativo Cruzado', a / 2, 26, a * .94); c.font = '22px Gilroy-Bold, Arial'; c.fillText('Canicense', a / 2, 50); c.font = '17px Gilroy-Bold, Arial'; c.fillText('Fundado 1938', a / 2, b - 14); });
    const brasao = new Image();
    brasao.onload = () => { const c = quadro.image.getContext('2d'), h = 210; c.drawImage(brasao, 128 - h * 419 / 420 / 2, 60, h * 419 / 420, h); quadro.needsUpdate = true; sujo = true; };
    brasao.src = 'images/loja/brasao.webp';
    // janelas do lado do parque que não deixam ver para dentro: vidro escuro, com um reflexo leve do céu e do monte, conforme o sítio de onde se olha
    const vidroR = new THREE.ShaderMaterial({ uniforms: { dia: { value: 1 } }, vertexShader: `varying vec3 vP; varying vec3 vD;
        #include <common>
        void main() { vec3 transformed = position;
        #include <project_vertex>
        vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vD = w.xyz - cameraPosition; }`, fragmentShader: `uniform float dia; varying vec3 vP; varying vec3 vD;
        void main() {
            vec3 d = normalize(vD), e = reflect(d, vec3(-1., 0., 0.)); float f = .13 + .6 * pow(1. - abs(d.x), 3.);
            float monte = .10 + .035 * sin(e.z * 5. + vP.z * .13) + .02 * sin(e.z * 13. + 1.); // a linha do monte em frente
            vec3 ceu = mix(vec3(.13, .19, .13), mix(vec3(.60, .70, .78), vec3(.28, .46, .68), smoothstep(.1, .8, e.y)), smoothstep(monte - .05, monte + .05, e.y)) * mix(.04, .9, dia);
            gl_FragColor = vec4(mix(vec3(.012, .015, .021), ceu, f), 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }` });
    const vidraca = (onde, x, y, z, w, h) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2), vidroR); o.position.set(x, y, z); onde.add(o); };
    const faixaForte = mat(0x2f7fbe), vao = mat(0x171b22), claraAzul = mat(0x8ecbe8);
    const andar1 = new THREE.Group();
    casa.add(andar1);
    const VAO = { x1: -57.9, x2: -55.52, perto: 1.05, longe: 2.9 }, MEIOH = (HALL[0] + HALL[1]) / 2;
    const tijolo = (x1, x2, z1, z2, chao) => { andar1.add(caixa(x2 - x1, 2.85, z2 - z1, cal, (x1 + x2) / 2, -1.42, (z1 + z2) / 2)); if (chao) andar1.add(caixa(x2 - x1, .06, z2 - z1, pisoAtrio, (x1 + x2) / 2, .035, (z1 + z2) / 2)); };
    const furosBar = [[-20, 3.2], [-15.6, 3.2], [-11.4, 3.2], [-8, 1.5], [-3.75, 3.7]].map(([z, w]) => [z, -1.285, w, 1.33]); // da barra azul até à linha de baixo das janelas à direita; o bar é oco: vê-se lá dentro pelas janelas
    tijolo(-55.3, -55.1, -23.4, HALL[0]); tijolo(-60.55, -55.1, -23.4, -23.3); tijolo(-62.65, -62.35, -23.4, -23.3); andar1.add(caixa(1.8, .62, .1, cal, -61.45, -.31, -23.35)); tijolo(-55.3, -55.1, -29.8, -23.4); tijolo(-58.9, -55.3, -29.8, -29.6); // a porta do bar e as casas de banho são abertas: passa-se e vê-se lá dentro
    tijolo(-62.9, -62.65, -23.95, -23.4); tijolo(-62.9, -58.9, -29.8, -29.6);
    { // corredor do bar, aberto para a esplanada e, por cima do parapeito, para o estacionamento
        const luz = mat(0xf6f1e4, { emissive: 0xfff0cf, emissiveIntensity: .35 }), azulBar = mat(0x2f7fbe), sombraB = mat(0x2a2522), x = -61.6;
        andar1.add(caixa(3.9, .1, 6.3, mat(0xa79f90, { roughness: 1 }), -60.85, -2.8, -26.55), caixa(3.9, .14, 6.3, luz, -60.85, -.07, -26.55), ...[[-29.7, -26.95], [-26.11, -25.89], [-25.05, -23.4]].flatMap(([a, b]) => [caixa(.1, 2.7, b - a, luz, -58.93, -1.4, (a + b) / 2), caixa(.12, 1.05, b - a, azulBar, -58.94, -2.3, (a + b) / 2)]), caixa(.1, .55, 1.9, luz, -58.93, -.32, -26), caixa(3.6, .1, 6.2, mat(0xdfe6ea, { roughness: .5 }), -57.1, -2.69, -26.55), caixa(3.6, .1, 6.2, luz, -57.1, -.07, -26.55), ...[-26.97, -26.09, -25.91, -25.03].map(z => caixa(.16, 2.12, .05, mat(0xf2f3f4), -58.94, -1.7, z))); // um pouco para dentro da parede do topo: no mesmo plano, piscava
        andar1.add(caixa(1.65, 2.7, .06, luz, -59.725, -1.4, -23.44), caixa(1.9, .6, .06, luz, -61.5, -.35, -23.44), ...[-62.36, -60.54].map(x => caixa(.07, 2.08, .22, real, x, -1.69, -23.37)), caixa(1.88, .07, .22, real, -61.45, -.64, -23.37), /* a porta do bar: larga, até à parede da cozinha, em duas meias abertas para dentro */ ...[[-62.3, 1], [-60.6, -1]].flatMap(([x, k]) => [caixa(.05, 2, .88, real, x, -1.68, -22.83), caixa(.06, .7, .56, mat(0xbfe0f2, { roughness: .15, emissive: 0x8fc4e0, emissiveIntensity: .2 }), x, -1.2, -22.83), caixa(.14, .3, .03, mat(0xd7dade, { metalness: .5, roughness: .3 }), x + k * .03, -1.7, -22.46)]), caixa(.95, 2.1, .1, real, -59.67, -1.72, -23.5), caixa(.06, .05, .14, mat(0xd7dade), -59.98, -1.75, -23.58), caixa(1.1, .1, .2, mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1 }), -60.9, -.2, -26.6)); // porta do bar e, ao lado, a da cozinha
        // entra-se entre a esquina e o murete, que segue até quase à porta do bar
        andar1.add(caixa(.28, 1.02, 3.6, cal, -62.76, -2.33, -25.75), caixa(.06, 1.02, 3.6, azulBar, -62.6, -2.33, -25.75), caixa(.32, .1, 3.65, azulBar, -62.76, -1.8, -25.75), caixa(.32, 1.06, .1, azulBar, -62.76, -2.32, -27.58), caixa(.28, .47, 5.7, cal, -62.76, -.165, -26.75), caixa(4, .08, .19, cal, -60.9, .02, -29.695), caixa(.3, 2.85, .24, azulBar, -62.76, -1.42, -29.5), caixa(.26, 2.4, .2, cal, -62.77, -1.6, -24.05));
        boneco(andar1, [-60.3, -2.75, -28.9], 0x1d2430, 'conversa', { ry: Math.PI / 2 }); boneco(andar1, [-59.45, -2.75, -28.9], 0x2f7fbe, 'bebe', { ry: -Math.PI / 2, tem: 'copo' });
        [['SENHORAS', -26.53], ['HOMENS', -25.47]].forEach(([t, z], n) => { const m = new THREE.MeshBasicMaterial({ map: pintar(300, 130, (k, a, b) => { k.fillStyle = '#1d2756'; k.fillRect(0, 0, a, b); k.fillStyle = '#fff'; const x = 50, y = 30; k.beginPath(); k.arc(x, y, 14, 0, 7); k.fill(); k.beginPath(); n ? k.roundRect(x - 17, y + 18, 34, 38, 8) : (k.moveTo(x, y + 16), k.lineTo(x + 26, y + 60), k.lineTo(x - 26, y + 60)); k.fill(); [-8, 8].forEach(d => k.fillRect(x + d - 5, y + 54, 10, 34)); k.textBaseline = 'middle'; k.font = `${n ? 40 : 33}px Gilroy-Bold, Arial`; k.fillText(t, 88, b / 2 + 2, 200); }) }), o = new THREE.Mesh(new THREE.PlaneGeometry(.72, .31).rotateY(-Math.PI / 2), m); o.position.set(-58.99, -.36, z); andar1.add(o); });
        // parede do topo: azul até meio, e a placa do bar e da secretaria junto à esquina
        andar1.add(caixa(7.8, 1.75, .06, azulBar, -59, -1.95, -29.83));
        const t = pintar(220, 200, (c, a, b) => { c.fillStyle = '#f7f8f9'; c.fillRect(0, 0, a, b * .48); c.fillRect(0, b * .52, a, b * .48); c.fillStyle = '#1d2756'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '30px Gilroy-Bold, Arial'; c.fillText('SECRETARIA', a / 2, b * .13, a * .92); c.beginPath(); c.moveTo(a * .42, b * .25); c.lineTo(a * .58, b * .25); c.lineTo(a * .5, b * .42); c.fill(); c.font = '78px Gilroy-Bold, Arial'; c.fillText('BAR', a / 2, b * .77); });
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(.72, .65), new THREE.MeshStandardMaterial({ map: t, roughness: .7 }));
        pl.rotation.y = Math.PI; pl.position.set(-62.38, -1.05, -29.88); andar1.add(pl);
    }
    tijolo(-62.7, -55.1, HALL[1], 29.8);
    tijolo(-62.7, VAO.x1, HALL[0], HALL[1]); tijolo(VAO.x2, -55.1, HALL[0], HALL[1], 1);
    const tapaP = caixa(VAO.x2 - VAO.x1, .06, VAO.longe * 2, mat(0x15181f), (VAO.x1 + VAO.x2) / 2, -2.8, MEIOH), poco = new THREE.Group(); casa.add(poco); // a escadaria segue até ao piso 0; o poço só se esconde quando se abre o edifício
    andar1.add(caixa(VAO.x2 - VAO.x1, .28, VAO.perto * 2, pisoAtrio, (VAO.x1 + VAO.x2) / 2, -.08, MEIOH), tapaP); // patamar do meio: as escadas passam-lhe por baixo
    tijolo(VAO.x1, VAO.x2, HALL[0], MEIOH - VAO.longe, 1); tijolo(VAO.x1, VAO.x2, MEIOH + VAO.longe, HALL[1], 1);
    const tampaBar = new THREE.Group(); casa.add(tampaBar); // a frente do bar, que desce para se ver lá dentro
    [[-29.85, -23.4, andar1], [-23.4, HALL[0], tampaBar], [HALL[0], 29.85, andar1]].forEach(([a, b, onde]) => { const o = caixa(.16, .62, b - a, faixaForte, -62.98, -.3, (a + b) / 2); o.castShadow = false; onde.add(o); }); // sem sombra: rente à parede fazia serrilha
    { // dois lanços de cada lado, e guardas azuis
        const deg = [], tuboAzul = mat(0x6f93c9, { roughness: .6 }), guardaA = (x1, z1, x2, z2) => {
            const L = Math.hypot(x2 - x1, z2 - z1), g = new THREE.Group();
            [1.05, .78, .51, .24].forEach((h, i) => g.add(caixa(L, i ? .035 : .06, i ? .035 : .06, tuboAzul, 0, h, 0)));
            for (let k = 0; k <= Math.ceil(L / 1.3); k++) g.add(caixa(.05, 1.05, .05, tuboAzul, -L / 2 + L * k / Math.ceil(L / 1.3), .52, 0));
            g.position.set((x1 + x2) / 2, .06, (z1 + z2) / 2); g.rotation.y = Math.atan2(z1 - z2, x2 - x1);
            andar1.add(g);
        };
        const largo = VAO.x2 - VAO.x1, xm = (VAO.x1 + VAO.x2) / 2; // a toda a largura, só com o corrimão na parede
        [-1, 1].forEach(k => {
            // desce-se logo atrás da varanda: entra-se pela ponta e vai-se para o meio
            for (let n = 0; n < 11; n++) deg.push([xm, -.2 - n * .21, MEIOH + k * (VAO.longe - .13 - n * .26), [largo - .04, .06, .27], n % 2 ? 0xb9b4aa : 0xc9c4b8], [xm, -.3 - n * .21, MEIOH + k * (VAO.longe - .25 - n * .26), [largo - .04, .2, .03], 0x9a958a]);
            const corre = 11 * .26, cai = 11 * .21, ang = Math.atan2(cai, corre);
            [[VAO.x1 + .09, .78]].forEach(([x, dy]) => { const o = caixa(.06, dy < 0 ? .24 : .06, Math.hypot(corre, cai), dy < 0 ? real : tuboAzul, x, dy - cai / 2, MEIOH + k * (VAO.longe - corre / 2)); o.rotation.x = -k * ang; andar1.add(o); });
            guardaA(-55.35, MEIOH + k * VAO.perto, -55.35, MEIOH + k * VAO.longe); // varanda alinhada pelos pilares
            guardaA(VAO.x1, MEIOH + k * VAO.perto, -55.35, MEIOH + k * VAO.perto);
            guardaA(-55.75, MEIOH + k * VAO.longe, -55.35, MEIOH + k * VAO.longe);
            andar1.add(caixa(.05, 2.7, VAO.longe - VAO.perto, real, VAO.x1 + .03, -1.4, MEIOH + k * (VAO.longe + VAO.perto) / 2));
        });
        andar1.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff), deg));
        // do piso 2 para baixo, o poço segue até ao estacionamento
        const brancoP = mat(0xe4e2da, { emissive: 0xfff0d4, emissiveIntensity: .2 }), azulP = mat(0x3a62b0, { emissive: 0x3a62b0, emissiveIntensity: .22 }), chaoPo = mat(0xa39b8c, { emissive: 0xfff0d4, emissiveIntensity: .12 }), luzP = new THREE.MeshBasicMaterial({ color: 0xfff3d8 }), zA = MEIOH - VAO.longe - .12, zB = MEIOH + VAO.longe + .12, p = (x1, x2, y1, y2, z1, z2, m) => { const o = caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); o.castShadow = false; poco.add(o); };
        [[VAO.x1 - .06, VAO.x1, zA, zB], [VAO.x2, VAO.x2 + .06, zA, zB], [VAO.x1, VAO.x2, zA, zA + .08], [VAO.x1, VAO.x2, zB - .08, zB]].forEach(([x1, x2, z1, z2]) => { [0, 1].forEach(q => { const y = BAIXO + PISO * q; p(x1, x2, y + 1.05, y + PISO, z1, z2, brancoP); p(x1, x2, y, y + 1.05, z1, z2, azulP); }); });
        p(VAO.x1, VAO.x2, BAIXO - .02, BAIXO + .06, zA, zB, chaoPo);
        p(VAO.x1, VAO.x2, -2.72, -2.52, MEIOH - .42, MEIOH + .42, chaoPo); // patamar do piso 2, ao meio
        [-1, 1].forEach(k => {
            p(VAO.x1 + .02, VAO.x1 + .06, -3.35, -3.25, MEIOH + k * 1.2 - .35, MEIOH + k * 1.2 + .35, luzP); p(VAO.x1 + .02, VAO.x1 + .06, -6.2, -6.1, MEIOH + k * 1.2 - .35, MEIOH + k * 1.2 + .35, luzP);
        });
    }
    const FORMA = { z1: 3.95, z2: 14.7, porta: 12.3 }, formacao = new THREE.Group(), tampaF = new THREE.Group(); // piso 0, por baixo do museu: formação do Benfica
    const SEC = { z1: -17.1, z2: -1.55 }, secretaria = new THREE.Group(), tampaS = new THREE.Group(); // piso 0, por baixo do bilhar
    const COZ = { z1: 14.7, z2: 29.5, porta: 25.05 }; // piso 0, por baixo das cabines 6 e 7
    const TACA = { x: -58.7, z: 14.3, r: 1.75 }; // a Taça da Madeira, no meio da sala do museu: anda-se à volta dela
    const MUSEU = { z1: 5.3, z2: 17.45, recanto: 15.9, xr: -59.8, y: BAIXO + PISO }, museu = new THREE.Group(), tampa = new THREE.Group(); // piso 1, da cabine 6 até debaixo da rouparia
    const BIL = { z1: -29.65, z2: -1.55, y: BAIXO + PISO, porta: -23.15 }; // piso 1: salão de bilhar, de debaixo das casas de banho até debaixo da lavandaria
    casa.add(caixa(4.7, PISO, 1.85 - BIL.z2, cal, -60.35, MUSEU.y + PISO / 2, (1.85 + BIL.z2) / 2), caixa(2.6, PISO, MUSEU.z1 - 1.85, cal, -59.3, MUSEU.y + PISO / 2, (MUSEU.z1 + 1.85) / 2), caixa(2.1, PISO, .1, cal, -61.65, MUSEU.y + PISO / 2, 3.65), caixa(2.1, PISO, MUSEU.z1 - 5.2, cal, -61.65, MUSEU.y + PISO / 2, (MUSEU.z1 + 5.2) / 2), caixa(7.8, PISO, .15, cal, -59, BIL.y + PISO / 2, -29.725), caixa(.15, PISO, 37, cal, -55.17, BIL.y + PISO / 2, -11.2), caixa(.15, PISO, 29.8 - MUSEU.z2, cal, -55.17, MUSEU.y + PISO / 2, (MUSEU.z2 + 29.8) / 2), caixa(7.8, PISO, .15, cal, -59, MUSEU.y + PISO / 2, 29.725));
    casa.add(piso, caixa(6.75, PISO, SEC.z1 + 29.8, cal, -58.475, BAIXO + PISO / 2, (SEC.z1 - 29.8) / 2), caixa(1.1, PISO, .15, cal, -62.35, BAIXO + PISO / 2, -29.725), caixa(.02, 2.5, 3, vao, -61.83, BAIXO + 1.25, -18.6), caixa(4.9, PISO, 1.75 - SEC.z2, cal, -60.45, BAIXO + PISO / 2, (1.75 + SEC.z2) / 2), caixa(.1, 1.25, 1.1 - SEC.z2, claraAzul, -62.853, BAIXO + .62, (1.1 + SEC.z2) / 2), caixa(4.9, PISO, .12, cal, -60.45, BAIXO + PISO / 2, 4.01), caixa(.12, PISO, 2.8, cal, -58.06, BAIXO + PISO / 2, 5.35), caixa(7.6, PISO, .1, cal, -59.1, BAIXO + PISO / 2, 14.65), caixa(.2, PISO, .35, cal, -62.8, BAIXO + PISO / 2, 1.925), caixa(.2, PISO, .85, cal, -62.8, BAIXO + PISO / 2, 3.525), caixa(.2, PISO - 2.12, 1.02, cal, -62.8, BAIXO + PISO / 2 + 1.06, 2.6), caixa(.32, PISO, COZ.z1 - SEC.z2, cal, -55.26, BAIXO + PISO / 2, (COZ.z1 + SEC.z2) / 2), caixa(2.7, PISO, .12, cal, -56.7, BAIXO + PISO / 2, 6.81), caixa(.15, PISO, SEC.z2 - SEC.z1, cal, -55.17, BAIXO + PISO / 2, (SEC.z1 + SEC.z2) / 2), caixa(7.8, PISO, .3, cal, -59, BAIXO + PISO / 2, 29.65), caixa(.1, 1.25, 1.1, claraAzul, -62.853, BAIXO + .62, 1.55), caixa(.1, 1.25, .85, claraAzul, -62.853, BAIXO + .62, 3.525), caixa(.2, .08, 59.5, cal, -62.8, BAIXO + PISO, 0) /* à face da parede: sem friso */, caixa(.2, .08, 59.5, cal, -62.8, BAIXO + PISO * 2, 0));
    casa.children.at(-1).castShadow = false;
    // galeria aberta: seis vãos medidos nas fotografias, o primeiro mais curto e o último até à esquina
    const envidracado = (onde, a, b, y, h, n, meio) => { // vidro escuro com caixilho de alumínio, encostado à parede: aro, montantes e, por baixo, o peitoril
        const m = mat(0xe9ecee, { roughness: .4 }), z = (a + b) / 2, w = b - a, p = (e, u, v, mm, dy, dz) => { const o = caixa(e, u, v, mm, -62.7 - e / 2 + .004, y + dy, z + dz); o.castShadow = false; onde.add(o); };
        vidraca(onde, -62.712, y, z, w - .04, h - .04); [-1, 1].forEach(k => { p(.05, .05, w, m, k * (h - .05) / 2, 0); p(.05, h - .1, .05, m, 0, k * (w - .05) / 2); }); for (let i = 1; i < n; i++) p(.044, h - .1, .055, m, 0, -w / 2 + w * i / n); if (meio) p(.044, .05, w - .1, m, h * (meio - .5), 0); p(.25, .03, w + .09, mat(0xc4c0b6, { roughness: .95 }), -h / 2 - .013, 0); // peitoril, da janela até fora da parede
    }, PRETAS = [[HALL[0] + .3, 5.75], [6.3, 11.1], [11.65, 17.65], [18.2, 24.6], [25.15, 29.62]]; // faceadas com a parede por dentro
    PRETAS.forEach(([a, b]) => { envidracado(andar1, a, b, -1.4, 1.1, Math.max(2, Math.round((b - a) / 1.3))); });
    const bilhar = new THREE.Group(), tampaB = new THREE.Group();
    casa.add(bilhar, tampaB);
    const azulPorta = mat(0x2f54a0, { roughness: .6 }), chapaPorta = mat(0x9a9c9e, { roughness: .6 }), caixilho = mat(0xf2f3f4), noite2 = mat(0x2b3850, { roughness: .3, emissive: 0x31507a, emissiveIntensity: .12 });
    { // escadaria central, que sobe ao campo: uma só porta, entreaberta para dentro, com os degraus à vista
        const lz = (c5, i = .3) => mat(c5, { emissive: c5, emissiveIntensity: i }), r = (x1, x2, y1, y2, z1, z2, m) => { const o = caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, BAIXO + (y1 + y2) / 2, (z1 + z2) / 2); casa.add(o); return o; }, par5 = lz(0xeceae3, .34), az5 = lz(0x3a62b0, .3);
        [[1.75, 1.78], [3.92, 3.95]].forEach(([a, b]) => { r(-62.7, -58, 0, PISO, a, b, par5); r(-62.7, -58, 0, 1.1, a - .008, b + .008, az5); }); r(-58.06, -58, 0, PISO, 1.75, 3.95, par5); r(-62.9, -58, .01, .05, 1.75, 3.95, lz(0xa39b8c, .2)); r(-62.7, -58, PISO - .06, PISO - .01, 1.75, 3.95, par5); r(-61.9, -61, PISO - .1, PISO - .06, 2.5, 2.7, new THREE.MeshBasicMaterial({ color: 0xfff3d8 }));
        for (let n = 0; n < 11; n++) r(-61.5 + n * .28, -58.05, n * .2 + .04, n * .2 + .24, 1.8, 3.9, lz(n % 2 ? 0xc9c4b8 : 0xb5afa2, .22));
        const f = new THREE.Group(); f.add(caixa(.055, 2.04, .98, real, 0, 1.09, -.49)); ferragens(f, { W: .98, H: 2.04, e: .055, s: -1, y0: .07, puxador: -1, ferro: real }); casa.add(caixa(.36, .06, 1, mat(0xaaa59a, { roughness: .95 }), -62.805, BAIXO + .03, 2.6)); f.position.set(-62.8, BAIXO, 3.09); f.rotation.y = -.75; casa.add(f);
    }
    const vidroV = new THREE.MeshStandardMaterial({ color: 0x9fc6de, transparent: true, opacity: .24, roughness: .06, metalness: .3, depthWrite: false });
    const comFuros = (onde, x, esp, y1, y2, z1, z2, m, furos) => { // parede com os vãos abertos; cada furo é [z, y, largura, altura]
        const c = (a, b, za, zb) => { if (b - a > .005 && zb - za > .005) onde.add(caixa(esp, b - a, zb - za, m, x, (a + b) / 2, (za + zb) / 2)); };
        let z = z1; [...furos].sort((a, b) => a[0] - b[0]).forEach(([fz, fy, w, h]) => { c(y1, y2, z, fz - w / 2); c(y1, Math.min(y2, fy - h / 2), fz - w / 2, fz + w / 2); c(Math.max(y1, fy + h / 2), y2, fz - w / 2, fz + w / 2); z = fz + w / 2; }); c(y1, y2, z, z2);
        const X = x - esp / 2 - .004, fx = (f, za, zb, ya, yb) => { if (zb - za > .02) onde.add(sombraF('faixa', f, [X, ya, za], [X, ya, zb], [X, yb, zb], [X, yb, za])); };
        if (m === cal) { if (y2 > -1) fx(.42, z1, z2, y2 - .42, y2); [...furos].forEach(([fz, fy, w, h, , , sem]) => { const b = fy - h / 2; if (!sem && b > y1 + .35) fx(.4, fz - w / 2 - .045, fz + w / 2 + .045, b - .24, b - .026); /* encostada ao peitoril, com a largura dele */ }); } // por baixo do friso do andar de cima e dos peitoris
        else { let a = z1; [...furos].filter(q => q[1] - q[3] / 2 < y1 + .3).sort((p, q) => p[0] - q[0]).forEach(([fz, , w]) => { fx(.5, a, fz - w / 2, y1 + .4, y1); a = fz + w / 2; }); fx(.5, a, z2, y1 + .4, y1); } // e junto ao chão
    };
    /* janelas de alumínio branco, metidas no vão da parede: aro à volta, folhas de correr em duas calhas, cada uma com o seu caixilho, borracha e vidro que reflete o céu; peitoril de pedra com pingadeira e, onde há, grade de barras ao alto. X é a face de fora da parede */
    const aluJ = mat(0xf1f3f4, { roughness: .38 }), aluF = mat(0xe3e6e8, { roughness: .42 }), borrJ = mat(0x1a1c1f, { roughness: .9 }), pedraJ = mat(0xc4c0b6, { roughness: .95 }), vidroJ = refl(0x8fa9b8, { roughness: .03, metalness: .1, envMapIntensity: .85, transparent: true, opacity: .3, depthWrite: false });
    const janelaR = (onde, X, z, y, w, h, { grades = 0, folhas = Math.max(1, Math.round(w / (grades ? 1.05 : .8))), fechada = false, sem = false } = {}) => {
        const p = (x, e, a, b, m, dy, dz) => { const o = caixa(e, a, b, m, x, y + dy, z + dz); o.castShadow = false; onde.add(o); return o; }, aro = (x, e, a, b, l, m, dz = 0) => { [-1, 1].forEach(k => { p(x, e, l, b, m, k * (a - l) / 2, dz); p(x, e, a - l * 2, l, m, 0, dz + k * (b - l) / 2); }); };
        const x0 = fechada ? X - .02 : X + .075, H = h + .008, W = w + .008 /* justo: entra 4 mm na parede a toda a volta */; aro(x0, fechada ? .05 : .085, H, W, .036, aluF); // o aro
        const hf = H - .06, larg = (W - .06 + (folhas - 1) * .044) / folhas; for (let n = 0; n < folhas; n++) { const dz = -(W - .06) / 2 + larg / 2 + n * (larg - .044), xf = x0 + (fechada ? -.012 : n % 2 ? .018 : -.018); aro(xf, .028, hf, larg, .044, aluJ, dz); if (!movel) aro(xf, .018, hf - .086, larg - .086, .006, borrJ, dz); if (folhas > 1 && !grades) p(xf - .019, .01, .1, .014, borrJ, 0, dz + (n % 2 ? -1 : 1) * (larg / 2 - .022)); } // as folhas e os puxadores embutidos
        if (fechada) vidraca(onde, x0 - .008, y, z, W - .07, H - .07); else { const v = new THREE.Mesh(new THREE.PlaneGeometry(W - .06, H - .06).rotateY(-Math.PI / 2), vidroJ); v.position.set(x0, y, z); v.renderOrder = 2; v.userData.vivo = true; onde.add(v); const a = z - w / 2, b = z + w / 2, t = y + h / 2, f = sombraF('faixa', .5, [x0 - .046, t - .16, a], [x0 - .046, t - .16, b], [x0 - .046, t, b], [x0 - .046, t, a]); f.renderOrder = 3; onde.add(f); } // a sombra da verga em cima do vidro
        if (!sem) p(X + (fechada ? -.012 : .02), fechada ? .07 : .14, .03, w + .09, pedraJ, -h / 2 - .013, 0).receiveShadow = true; // peitoril
        if (grades) for (let i = 1; i < grades; i++) p(X + .014, .03, h, .035, caixilho, 0, -w / 2 + w * i / grades); // só barras ao alto, da verga ao peitoril
    };
    const ESTREITAS = [2.7, 4.6].map(z => [z, MUSEU.y + 1.65, .42, 1.2]); // as das casas de banho do bilhar
    { // a janela alta do meio é de tijolo de vidro: três por onze, com junta clara
        const Z = -.2, Y = -4.3, L = .55, A = 2, NC = 3, NL = 11, face = pintar(128, 128, (c, w, h) => { // cada tijolo: vidro grosso, com a borda mais escura e o reflexo ondulado por dentro
            c.fillStyle = '#9dbcc0'; c.fillRect(0, 0, w, h); const g = c.createRadialGradient(w * .42, h * .36, 4, w / 2, h / 2, w * .68); g.addColorStop(0, '#e4f2f2'); g.addColorStop(.55, '#b3cfd2'); g.addColorStop(1, '#6f959b'); c.fillStyle = g; c.fillRect(10, 10, w - 20, h - 20);
            c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 4; c.strokeRect(10, 10, w - 20, h - 20); c.strokeStyle = 'rgba(70,104,110,.55)'; c.lineWidth = 5; c.strokeRect(3, 3, w - 6, h - 6);
            [.3, .5, .7].forEach((k, n) => { c.strokeStyle = n % 2 ? 'rgba(88,126,132,.4)' : 'rgba(255,255,255,.55)'; c.lineWidth = 7; c.beginPath(); c.moveTo(w * .16, h * k); c.bezierCurveTo(w * .36, h * (k - .12), w * .62, h * (k + .12), w * .84, h * k); c.stroke(); }); });
        const vidroT = new THREE.MeshStandardMaterial({ map: face, roughness: .16, metalness: .05, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: .12 }), pz = L / NC, py = A / NL, T = [];
        for (let i = 0; i < NC; i++) for (let k = 0; k < NL; k++) T.push([-62.74, Y - A / 2 + (k + .5) * py, Z - L / 2 + (i + .5) * pz, [.03, py - .014, pz - .014]]);
        comFuros(casa, -62.8, .2, MUSEU.y, MUSEU.y + PISO, BIL.z2, MUSEU.z1, cal, [[Z, Y, L, A], ...ESTREITAS]); comFuros(andar1, -62.8, .2, -2.845, .005, HALL[0], 29.8, cal, PRETAS.map(([a, b]) => [(a + b) / 2, -1.4, b - a, 1.1])); // os cubos ficam faceados com a parede por dentro: por fora vê-se a espessura da parede
        casa.add(caixa(.03, A, L, mat(0xdcdad3, { roughness: 1 }), -62.72, Y, Z), repetir(new THREE.BoxGeometry(1, 1, 1), vidroT, T), caixa(.24, .03, L + .09, mat(0xc4c0b6, { roughness: .95 }), -62.84, Y - A / 2 - .013, Z));
    }
    const janelaI = (onde, X, z, y, w, h, n) => { // caixilho simples: cada folha tem as dobradiças em baixo e inclina para dentro
        const p = (e, a, b, m, x, yy, zz, gira = 0) => { const o = caixa(e, a, b, m, x, yy, zz); o.castShadow = false; o.rotation.z = gira; onde.add(o); return o; }, x0 = X + .165 /* faceada com a parede por dentro */, H = h + .008, W = w + .008 /* justo à parede */, l = .036, vao = (W - l) / n, yb = y - H / 2 + l + .004, A = .16, S = Math.sin(A), C = Math.cos(A), hf = H - l * 2 - .008;
        [-1, 1].forEach(k => p(.06, l, W, aluF, x0, y + k * (H - l) / 2, z)); for (let i = 0; i <= n; i++) p(.06, H - l * 2, l, aluF, x0, y, z - W / 2 + l / 2 + i * vao);
        for (let i = 0; i < n; i++) { const zf = z - W / 2 + l / 2 + (i + .5) * vao, L = vao - l - .008, em = t => [x0 + t * S, yb + t * C], q = (t, a, b, dz, m, e = .03) => { const [x, yy] = em(t); return p(e, a, b, m, x, yy, zf + dz, -A); };
            q(.02, .04, L, 0, aluJ); q(hf - .02, .04, L, 0, aluJ); [-1, 1].forEach(k => q(hf / 2, hf - .08, .04, k * (L - .04) / 2, aluJ)); q(hf - .02, .02, .09, 0, borrJ, .05); // caixilho e fecho em cima
            const v = new THREE.Mesh(new THREE.PlaneGeometry(L - .07, hf - .07).rotateY(-Math.PI / 2), vidroJ), [vx, vy] = em(hf / 2); v.position.set(vx, vy, zf); v.rotation.z = -A; v.renderOrder = 2; v.userData.vivo = true; onde.add(v); }
        p(.23, .03, w + .09, pedraJ, X + .065, y - h / 2 - .013, z).receiveShadow = true; // peitoril
    };
    { // as janelas dos balneários, com caixilho branco e vidro: vê-se para dentro
        const furos = JAN_PARQUE.map(z => [z, 2.56, 2.9, .68]);
        comFuros(piso, -62.72, .16, .03, 3.33, -29.7, 29.7, cal, furos);
        furos.forEach(([z, y, w, h]) => janelaI(piso, -62.8, z, y, w, h, 3));
    }
    const AROSP = [], marcaAro = (sala, g, n0) => g.children.slice(n0).forEach(o => { o.userData.vivo = true; AROSP.push({ o, sala }); }); // o aro que mostra onde é a porta quando a frente desce
    const PORTASP = []; // portas do lado do parque: ficam entreabertas e mexem conforme a sala que se vê
    const folhaP = (onde, x, y, zE, k, sala, pecas) => { // uma folha, presa em zE; k = 1 se vai para o lado da estrada, -1 para o outro
        const g = new THREE.Group(); pecas((e, h, l, m, dx, dy, dz) => g.add(caixa(e, h, l, m, dx, dy, -k * dz))); g.position.set(x, y, zE); g.userData.vivo = true; onde.add(g); PORTASP.push({ g, k: -k, sala, fixa: sala === -1 || (sala === 5 && k > 0) /* o armazém está fechado; na secretaria só abre a folha da esquerda */ }); return g;
    };
    const portaAzul = (onde, z, sala) => { // azul, de ferro, em chapa lisa
        const H = 2.12; // sem aro: a folha fecha contra a parede
        ferragens(folhaP(onde, -62.83, BAIXO, z + .495, 1, sala, q => q(.055, H - .11, .985, real, 0, H / 2 + .045, .4925)), { W: .985, H: H - .11, e: .055, s: -1, y0: .1, puxador: -1, ferro: real });
        onde.add(caixa(.36, .092, 1, pedraS, -62.805, BAIXO + .046, z)); // soleira
    };
    const janelaB = (onde, z, y, w, h, n, grades, aberta, sem) => janelaR(onde, onde === tampaBar ? -62.9 : -62.89, z, y, w, h, { sem, grades: grades ? n : 0, ...(grades ? {} : aberta ? { folhas: Math.min(4, Math.max(2, Math.round(w / .8 / 2) * 2)) } : { folhas: 1, fechada: true }) });
    // piso 0: janela com grades e porta da secretaria
    casa.add(secretaria, tampaS, formacao, tampaF);
    const pedraS = mat(0xaaa59a, { roughness: .95 }), folhaG = mat(0xd9dcde, { roughness: .5, metalness: .03 }), xisG = [0xcfd3d5, 0xd9dcde, 0xe3e6e7, 0xd5d8da].map(c => mat(c, { roughness: .46, metalness: .03 })), vincoG = mat(0xe2e5e6, { roughness: .45 }), aroG = mat(0xcdd1d3, { roughness: .5, metalness: .04 });
    [-18.6, -7.4].forEach(z => { // armazém (junto à escada do bar) e secretaria: iguais, de ferro, em cinzento-claro, duas folhas com almofadas prensadas em X; por dentro, chapa lisa
        const p = (w, h, d, m, dx, y, dz) => (z < SEC.z1 ? casa : tampaS).add(caixa(w, h, d, m, -62.95 - dx, BAIXO + y, z + dz)); // a do armazém fica fora da secretaria: vê-se sempre
        [-1, 1].map(k => folhaP(z < SEC.z1 ? casa : tampaS, -62.83, BAIXO, z + k * 1.17, k, z < SEC.z1 ? -1 : 5, q => {
            q(.044, 2.095, 1.165, folhaG, 0, 1.1475, .585); // a folha
            [[.15, .965], [1.18, .965]].forEach(([y0, h]) => { const a = .06, b = .985; [y0, y0 + h].forEach(y => q(.014, .022, b - a, aroG, -.026, y, (a + b) / 2)); [a, b].forEach(d => q(.014, h, .022, aroG, -.026, y0 + h / 2, d)); }); // o vinco à volta de cada almofada
            if (k > 0) q(.014, 2.085, .06, aroG, -.03, 1.1475, 1.168); // mata-juntas: tapa a junta das duas folhas
        })).forEach((g, n) => { const k = n ? 1 : -1; ferragens(g, { W: 1.165, H: 2.095, e: .044, s: -k, y0: .1, manete: false, relevo: .03 }); { const Z = -k * 1.07, d = k * .05; g.add(sombraF('mancha', .5, [-.0385, .68, Z - .06 + d], [-.0385, .68, Z + .06 + d], [-.0385, 1.42, Z + .06 + d], [-.0385, 1.42, Z - .06 + d])); }
            [[.15, .965], [1.18, .965]].forEach(([y0, h]) => { // chapa prensada em X: quatro faces a subir para o meio e o vinco nas duas diagonais
                const a = -k * .072, b = -k * .973, X0 = -.0225, C = [X0 - .02, y0 + h / 2, (a + b) / 2], Q = [[X0, y0 + .012, a], [X0, y0 + .012, b], [X0, y0 + h - .012, b], [X0, y0 + h - .012, a]], v = []; Q.forEach((A, i) => { const B = Q[(i + 1) % 4]; v.push(...(k > 0 ? [...B, ...A, ...C] : [...A, ...B, ...C])); });
                for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v.slice(i * 9, i * 9 + 9), 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2)), xisG[i]); o.geometry.computeVertexNormals(); o.receiveShadow = true; g.add(o); } Q.forEach(A => g.add(tuboDe(A, C, .0045, vincoG))); });
            { const X = -.115, Z = -k * 1.07; g.add(tuboDe([X, .8, Z], [X, 1.42, Z], .0185, tuboF)); [.88, 1.34].forEach(y => { g.add(tuboDe([-.022, y, Z], [X, y, Z], .014, tuboF), caixa(.007, .12, .07, acoF, -.0255, y, Z)); [-.042, .042].forEach(u => [-.022, .022].forEach(d => { const o = new THREE.Mesh(new THREE.CylinderGeometry(.0075, .0075, .009, 6).rotateZ(Math.PI / 2), acoF); o.position.set(-.032, y + u, Z + d); g.add(o); })); }); } // puxador de tubo, por fora
            if (k > 0) { g.add(tuboDe([-.022, .7, -1.07], [-.042, .7, -1.07], .026, acoF), tuboDe([-.04, .7, -1.07], [-.047, .7, -1.07], .012, inoxF), caixa(.004, .014, .0035, borrachaF, -.0475, .7, -1.07)); [[.13, .4], [1.88, 2.17]].forEach(([a, b]) => g.add(tuboDe([.04, a, -1.1], [.04, b, -1.1], .009, tuboF), caixa(.03, .05, .05, acoF, .032, (a + b) / 2, -1.1))); } // o canhão e, por dentro, só os dois trincos
        });
        p(.36, .092, 2.36, pedraS, -.145, .046, 0); // a soleira, com a espessura da parede: a folha fecha e abre por cima dela, ao nível do chão de dentro
    });
    { const fx = (X, f, za, zb, ya, yb) => casa.add(sombraF('faixa', f, [X, ya, za], [X, ya, zb], [X, yb, zb], [X, yb, za])), A = SEC.z2, B = FORMA.z1; fx(-62.907, .5, A, 2.1, BAIXO + .395, BAIXO); fx(-62.907, .5, 3.1, B, BAIXO + .395, BAIXO); } // o troço do meio, à volta da escadaria
    casa.add(sombraF('faixa', .6, [-64.3, BAIXO + .035, -29.8], [-64.3, BAIXO + .035, 29.7], [-62.96, BAIXO + .035, 29.7], [-62.96, BAIXO + .035, -29.8])); // o chão ao pé da parede
    comFuros(casa, -62.8, .2, BAIXO + .01, BAIXO + PISO - .01, -29.65, SEC.z1, cal, [[-18.6, BAIXO + 1.1, 2.36, 2.22]]); comFuros(casa, -62.853, .1, BAIXO - .005, BAIXO + 1.245, -29.85, SEC.z1, claraAzul, [[-18.6, BAIXO + 1.1, 2.36, 2.22]]);
    { const F = [[-12.4, BAIXO + 1.5, 2.5, 1.35], [-7.4, BAIXO + 1.1, 2.36, 2.22]]; comFuros(tampaS, -62.8, .2, BAIXO + .01, BAIXO + PISO - .01, SEC.z1, SEC.z2, cal, F); comFuros(tampaS, -62.853, .1, BAIXO - .005, BAIXO + 1.245, SEC.z1, SEC.z2, claraAzul, F); }
    janelaB(tampaS, -12.4, BAIXO + 1.5, 2.5, 1.35, 11, true, true);
    portaAzul(tampaF, FORMA.porta, 9);
    { const F = [[9.2, BAIXO + 1.75, 2.1, .8], [FORMA.porta, BAIXO + 1.06, 1, 2.12]]; comFuros(tampaF, -62.8, .2, BAIXO + .01, BAIXO + PISO - .01, FORMA.z1, FORMA.z2, cal, F); comFuros(tampaF, -62.853, .1, BAIXO - .005, BAIXO + 1.245, FORMA.z1, FORMA.z2, claraAzul, [F[1]]); }
    janelaB(tampaF, 9.2, BAIXO + 1.75, 2.1, .8, 9, true, true); // Escola de Futebol do Benfica: janela como a da secretaria e placa ao lado da porta
    { const o = new THREE.Mesh(new THREE.PlaneGeometry(.8, 1.16).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: .6, color: 0xc8141c, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })), im = new Image(); o.position.set(-62.909, BAIXO + 1.55, 11.05); tampaF.add(o, caixa(.005, 1.16, .8, mat(0xc8141c, { roughness: .6 }), -62.9055, BAIXO + 1.55, 11.05)); // chapa de 5 mm, encostada à parede // ao alto: emblema do Benfica em cima, escola de futebol por baixo
        const gravar = () => { o.material.map = pintar(480, 696, (c, a, b) => { c.fillStyle = '#c8141c'; c.fillRect(0, 0, a, b); if (im.naturalWidth) c.drawImage(im, 0, 0, 160, 190, (a - 337) / 2, 34, 337, 400); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '70px Gilroy-Bold, Arial'; c.fillText('BENFICA', a / 2, 496, a * .9); c.font = '46px Gilroy-Regular, Arial'; c.fillText('ESCOLA DE FUTEBOL', a / 2, 566, a * .9); c.fillText('MADEIRA', a / 2, 628, a * .9); }); o.material.color.set(0xffffff); o.material.needsUpdate = true; sujo = true; };
        im.onload = () => document.fonts ? document.fonts.load('40px Gilroy-Bold').then(gravar, gravar) : gravar(); im.src = 'images/sponsors/scroll/BENFICAESCOLAS.png'; }
    { // ao lado da porta do bilhar, a placa da Associação Madeirense de Bilhar
        const o = new THREE.Mesh(new THREE.PlaneGeometry(.82, .82).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: .55, color: 0x14161c, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })), im = new Image(); o.position.set(-62.906, BIL.y + 1.6, -22.12); tampaB.add(o, caixa(.005, .82, .82, mat(0x14161c, { roughness: .55 }), -62.9025, BIL.y + 1.6, -22.12)); // chapa de 5 mm, encostada à parede
        im.onload = () => { o.material.map = pintar(512, 512, (c, a, b) => { c.fillStyle = '#14161c'; c.fillRect(0, 0, a, b); c.drawImage(im, 24, 24, a - 48, b - 48); }); o.material.color.set(0xffffff); o.material.needsUpdate = true; sujo = true; }; im.src = 'images/sponsors/outros/AMB_BILHAR.webp';
    }
    { // formação do Benfica, por dentro: à entrada o balcão, atrás dois gabinetes em vidro e, à esquerda, a sala grande de reuniões e formação
        const { z1, z2 } = FORMA, A = (cor4, i = .24, mais = {}) => mat(cor4, { emissive: cor4, emissiveIntensity: i, ...mais }), c = (xa, xb, za, zb, y, h, m) => { const o = caixa(xb - xa, h, zb - za, m, (xa + xb) / 2, BAIXO + y + h / 2, (za + zb) / 2); formacao.add(o); return o; }, cil = (r, h, m, x, y, z) => formacao.add(tubo(r, h, m, x, BAIXO + y + h / 2, z));
        const br = A(0xf4f4f4, .28), verm = A(0xd3141c, .34), vermE = A(0x9c0d14, .3), pr = A(0x17181c, .25), cinz = A(0x2b2d33, .3), al = A(0xc9cdd2, .2, { metalness: .5, roughness: .3 }), luz = new THREE.MeshBasicMaterial({ color: 0xffffff }), led = new THREE.MeshBasicMaterial({ color: 0xffe2b4 }), mad = A(0xb98a57, .26), madE = A(0x8a5f38, .24), madC = A(0xcfa674, .26), TV9 = PISO - .09, vid = new THREE.MeshStandardMaterial({ color: 0xd6ebf2, transparent: true, opacity: .17, roughness: .05, depthWrite: false });
        const LP = 10.35, XG = -59.15, W = -62.65, E = -55.43; // LP: vidro entre a sala e a entrada; XG: frente dos gabinetes
        const tela9 = (w, h, px, fazer, pos, ry) => { // painel gravado, com o emblema a entrar quando a imagem chega
            const m = new THREE.MeshBasicMaterial({ color: 0xffffff }), o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(pos[0], BAIXO + pos[1], pos[2]); o.rotation.y = ry; formacao.add(o);
            const gravar = () => { m.map?.dispose(); m.map = pintar(px, Math.round(px * h / w), fazer); m.needsUpdate = true; sujo = true; }; telas9.push(gravar); m.userData.solto = true; return o;
        }, telas9 = [], emb9 = new Image();
        const emblema9 = (k, x, y, h) => { if (emb9.naturalWidth) { const w = h * 160 / 190; k.drawImage(emb9, 0, 0, 160, 190, x - w / 2, y - h / 2, w, h); } };
        // chão, teto e paredes
        c(W, E, z1 + .12, z2 - .1, .02, .07, mad); for (let z = z1 + .4, n = 0; z < z2 - .2; z += .28, n++) { const o = c(W, E, z, z + .012, .0885, .003, madE); o.castShadow = false; } // soalho
        c(W, E, z1 + .12, z2 - .1, PISO - .09, .06, br);
        c(W, -58.12, z1 + .12, z1 + .16, .09, PISO - .18, br); c(-58.17, -58.13, z1 + .12, 6.87, .09, PISO - .18, vermE); c(-58.12, E, 6.87, 6.91, .09, PISO - .18, br); c(E - .03, E, 6.9, z2 - .1, .09, PISO - .18, br); c(W, E, z2 - .14, z2 - .1, .09, PISO - .18, br);
        { // ripado de madeira na parede do fundo, do chão ao teto, e atrás do balcão
            const ripas9 = []; c(E - .05, E - .03, 6.92, z2 - .14, .09, PISO - .18, madE); for (let z = 6.98; z < z2 - .18; z += .13) ripas9.push([E - .065, BAIXO + .09 + (PISO - .18) / 2, z, [.035, PISO - .18, .07], 0xb98a57]);
            formacao.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .8, emissive: 0xb98a57, emissiveIntensity: .24 }), ripas9));
        }
        { // porta na lateral, por trás da parede do emblema
            const X = -56.95, z = 6.91, L = .92, H9 = 2.08; [[X - L / 2 - .07, X - L / 2], [X + L / 2, X + L / 2 + .07]].forEach(([a, b]) => c(a, b, z, z + .05, .09, H9 + .07, al)); c(X - L / 2 - .07, X + L / 2 + .07, z, z + .05, .09 + H9, .07, al); c(X - L / 2, X + L / 2, z, z + .012, .09, H9, pr);
            const f9 = new THREE.Group(); f9.add(caixa(L - .02, H9 - .02, .05, mad, (L - .02) / 2, H9 / 2, 0), ferragens(new THREE.Group(), { W: L - .02, H: H9 - .02, e: .05, eixo: 'x' })); [.5, 1.02, 1.54].forEach(y => f9.add(caixa(L - .2, .02, .056, madE, L / 2, y, 0))); f9.position.set(X - L / 2, BAIXO + .1, z + .045); f9.rotation.y = -.32; formacao.add(f9);
        }
        { const n0 = formacao.children.length, aro9 = A(0xc8141c, .3), P = FORMA.porta; [-.55, .55].forEach(d => c(-62.85, -62.7, P + d - .05, P + d + .05, .05, 2.15, aro9)); c(-62.85, -62.7, P - .6, P + .6, 2.15, .1, aro9); marcaAro(9, formacao, n0); } // aro da porta: fica à vista quando a frente desce
        // sala grande
        const cx = -59.72, cz = 8.35, mesa = (a, b, y, h, m) => { const s9 = new THREE.Shape(), R = b; s9.moveTo(-a + R, -b); s9.lineTo(a - R, -b); s9.absarc(a - R, 0, b, -Math.PI / 2, Math.PI / 2); s9.lineTo(-a + R, b); s9.absarc(-a + R, 0, b, Math.PI / 2, Math.PI * 1.5); const o = new THREE.Mesh(new THREE.ExtrudeGeometry(s9, { depth: h, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2), m); o.position.set(cx, BAIXO + y, cz); formacao.add(o); };
        mesa(2.35, .84, .1, .012, madE); mesa(2.05, .62, .12, .62, pr); mesa(2.3, .8, .79, .035, pr); mesa(2.28, .78, .825, .05, madC); mesa(1.5, .2, .876, .008, pr);
        const cadeira = (x, z, vx, vz, m = cinz) => { c(x - .23, x + .23, z - .23, z + .23, .5, .08, m); const bx = x - vx * .24, bz = z - vz * .24; c(bx - (vx ? .04 : .23), bx + (vx ? .04 : .23), bz - (vz ? .04 : .23), bz + (vz ? .04 : .23), .56, .58, m); cil(.03, .38, al, x, .12, z); cil(.22, .03, pr, x, .09, z); };
        for (let n = 0; n < 5; n++) { const x = cx - 1.72 + n * .86; cadeira(x, cz - 1.15, 0, 1); cadeira(x, cz + 1.15, 0, -1); [-1, 1].forEach(k => { if ((n * 2 + k) % 3) { c(x - .13, x + .13, cz + k * .5 - .09, cz + k * .5 + .09, .878, .012, n % 2 ? verm : pr); cil(.028, .1, br, x + .22, .876, cz + k * .52); } }); } cadeira(cx - 2.64, cz, 1, 0, pr);
        // anel de luz por cima da mesa e linhas de LED no teto
        [[2.1, .62, .05, luz], [1.75, .4, .05, led]].forEach(([a, b, e, m]) => { const s9 = (a2, b2, R) => { const p = new (R ? THREE.Path : THREE.Shape)(); p.moveTo(-a2 + b2, -b2); p.lineTo(a2 - b2, -b2); p.absarc(a2 - b2, 0, b2, -Math.PI / 2, Math.PI / 2); p.lineTo(-a2 + b2, b2); p.absarc(-a2 + b2, 0, b2, Math.PI / 2, Math.PI * 1.5); return p; }, f = s9(a, b); f.holes.push(s9(a - e, b - e, 1)); const o = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: .05, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2), m); o.position.set(cx, BAIXO + 2.42, cz); formacao.add(o); });
        [LP - .35, z1 + .5].forEach(z => c(W + .2, z < 6 ? -58.4 : E - .2, z, z + .05, PISO - .11, .03, luz)); c(W + .2, E - .2, LP + .3, LP + .35, PISO - .11, .03, led); c(W + .2, XG - .2, 12.27, 12.32, PISO - .11, .03, luz); [[10.6, 12.4], [12.6, 14.4]].forEach(([a, b]) => c(-57.3, -57.2, a + .3, b - .3, PISO - .11, .03, luz));
        // ecrã gigante com o quadro tático, ao fundo
        c(E - .12, E - .03, 7.1, 10.2, .95, 1.72, pr);
        tela9(3, 1.6, 1200, (k, a, b) => {
            k.fillStyle = '#12351f'; k.fillRect(0, 0, a, b); for (let n = 0; n < 10; n += 2) { k.fillStyle = '#164326'; k.fillRect(a * .3 + n * a * .07, 0, a * .07, b); } k.fillStyle = '#16171b'; k.fillRect(0, 0, a * .3, b); k.fillStyle = '#d3141c'; k.fillRect(a * .3 - 8, 0, 8, b);
            emblema9(k, a * .15, b * .3, b * .4); k.fillStyle = '#fff'; k.textAlign = 'center'; k.font = '46px Gilroy-Bold, Arial'; k.fillText('FORMAÇÃO', a * .15, b * .66); k.font = '36px Gilroy-Regular, Arial'; k.fillText('até Sub-13', a * .15, b * .76);
            const X = u => a * (.34 + u * .62), Y = v => b * (.07 + v * .86); k.strokeStyle = 'rgba(255,255,255,.75)'; k.lineWidth = 4; k.strokeRect(X(0), Y(0), X(1) - X(0), Y(1) - Y(0)); k.beginPath(); k.moveTo(X(.5), Y(0)); k.lineTo(X(.5), Y(1)); k.stroke(); k.beginPath(); k.arc(X(.5), Y(.5), b * .13, 0, 7); k.stroke(); k.strokeRect(X(0), Y(.25), a * .09, (Y(1) - Y(0)) * .5); k.strokeRect(X(1) - a * .09, Y(.25), a * .09, (Y(1) - Y(0)) * .5);
            k.setLineDash([14, 12]); k.strokeStyle = '#ffd84a'; k.lineWidth = 5; [[.28, .5, .5, .25, .7, .22], [.46, .72, .6, .85, .78, .62]].forEach(q => { k.beginPath(); k.moveTo(X(q[0]), Y(q[1])); k.quadraticCurveTo(X(q[2]), Y(q[3]), X(q[4]), Y(q[5])); k.stroke(); }); k.setLineDash([]);
            [[.05, .5], [.22, .2], [.22, .5], [.22, .8], [.45, .3], [.46, .72], [.7, .5]].forEach(([u, v], n) => { k.fillStyle = '#e0202a'; k.beginPath(); k.arc(X(u), Y(v), 24, 0, 7); k.fill(); k.fillStyle = '#fff'; k.font = '28px Gilroy-Bold, Arial'; k.textBaseline = 'middle'; k.fillText([1, 2, 4, 3, 6, 8, 9][n], X(u), Y(v) + 2); k.textBaseline = 'alphabetic'; });
            [[.95, .5], [.8, .24], [.8, .76], [.6, .18], [.6, .5], [.6, .84], [.36, .5]].forEach(([u, v]) => { k.strokeStyle = '#fff'; k.lineWidth = 6; k.beginPath(); k.arc(X(u), Y(v), 19, 0, 7); k.stroke(); });
        }, [E - .13, 1.81, 8.65], -Math.PI / 2);
        // parede vermelha do canto, com o emblema grande
        tela9(2.45, 2.5, 900, (k, a, b) => { k.fillStyle = '#c8141c'; k.fillRect(0, 0, a, b); k.fillStyle = '#a90e16'; [[0, .22], [.4, .5], [.72, 1.05]].forEach(([p, q]) => { k.beginPath(); k.moveTo(a * p, 0); k.lineTo(a * q, 0); k.lineTo(a * (q - .35), b); k.lineTo(a * (p - .35), b); k.fill(); }); emblema9(k, a / 2, b * .42, b * .56); k.fillStyle = '#fff'; k.textAlign = 'center'; k.font = '64px Gilroy-Bold, Arial'; k.fillText('ESCOLA DE FUTEBOL', a / 2, b * .84, a * .86); k.font = '54px Gilroy-Regular, Arial'; k.fillText('MADEIRA', a / 2, b * .92); }, [-58.18, 1.42, 5.55], -Math.PI / 2);
        // parede da esquerda: o Estádio da Luz em noite de jogo
        tela9(4.3, 2.5, 1600, (k, a, b) => {
            let sem = 11; const R = () => (sem = (sem * 16807) % 2147483647) / 2147483647, U = x => (x / a - .5) * 2, faixa = (f1, f2, cor9) => { k.fillStyle = cor9; k.beginPath(); for (let x = 0; x <= a; x += 8) k.lineTo(x, f1(x)); for (let x = a; x >= 0; x -= 8) k.lineTo(x, f2(x)); k.closePath(); k.fill(); };
            const ceu9 = k.createLinearGradient(0, 0, 0, b * .5); ceu9.addColorStop(0, '#12070c'); ceu9.addColorStop(.6, '#4a0d16'); ceu9.addColorStop(1, '#a3222a'); k.fillStyle = ceu9; k.fillRect(0, 0, a, b);
            // cobertura: sobe ao centro e nos lados, presa a arcos brancos
            const fundo = x => b * (.335 - .12 * Math.pow(Math.cos(U(x) * Math.PI * .92), 2)), beira = x => fundo(x) + b * (.085 + .03 * U(x) ** 2), arco = x => b * (.335 - .255 * (1 - (U(x) / .56) ** 2));
            faixa(fundo, beira, '#d9dde2'); k.strokeStyle = 'rgba(70,78,90,.55)'; k.lineWidth = 2; for (let n = 0; n <= 46; n++) { const x = n / 46 * a; k.beginPath(); k.moveTo(x, fundo(x)); k.lineTo(a / 2 + (x - a / 2) * .94, beira(a / 2 + (x - a / 2) * .94)); k.stroke(); }
            const traco = (f, x1, x2, w, cor9) => { k.strokeStyle = cor9; k.lineWidth = w; k.beginPath(); for (let x = x1; x <= x2; x += 6) k.lineTo(x, f(x)); k.stroke(); };
            const x1 = a * .22, x2 = a * .78; traco(arco, x1, x2, 13, '#ffffff'); traco(x => arco(x) + b * .028, x1, x2, 5, '#ffffff'); k.strokeStyle = '#ffffff'; for (let x = x1 + 12; x < x2; x += 22) { k.lineWidth = 2.5; k.beginPath(); k.moveTo(x, arco(x)); k.lineTo(x + 11, arco(x + 11) + b * .028); k.lineTo(x + 22, arco(x + 22)); k.stroke(); } k.lineWidth = 2; for (let x = x1 + 60; x < x2 - 40; x += 62) { k.beginPath(); k.moveTo(x, arco(x)); k.lineTo(x, fundo(x) + 4); k.stroke(); }
            [-1, 1].forEach(q => { k.lineWidth = 13; k.beginPath(); k.ellipse(a / 2 + q * a * .56, b * .36, a * .23, b * .31, 0, Math.PI, 0); k.stroke(); });
            // bancadas vermelhas em três anéis, com o público
            const n1 = x => b * (.5 + .05 * U(x) ** 2), n2 = x => b * (.535 + .058 * U(x) ** 2), n3 = x => b * (.625 + .1 * U(x) ** 2), n4 = x => b * (.65 + .11 * U(x) ** 2), n5 = x => b * (.735 + .2 * U(x) ** 2);
            [[beira, n1], [n2, n3], [n4, n5]].forEach(([f1, f2], i) => { faixa(f1, f2, ['#9c1219', '#c3161e', '#dc1f27'][i]); for (let n = 1; n < 6; n++) traco(x => mistura(f1(x), f2(x), n / 6), 0, a, 1.6, 'rgba(60,0,4,.5)'); for (let n = 0; n < 1500; n++) { const x = R() * a, y = mistura(f1(x), f2(x), R()); k.fillStyle = ['#ffffff', '#ff6a5e', '#ffd9c9', '#7c0c12', '#e8343b'][n % 5]; k.fillRect(x, y, 3.4, 3.4); } for (let n = 1; n < 22; n++) { const x = n / 22 * a, u = a / 2 + (x - a / 2) * .97; k.strokeStyle = 'rgba(255,235,230,.35)'; k.lineWidth = 2; k.beginPath(); k.moveTo(x, f1(x)); k.lineTo(u, f2(u)); k.stroke(); } });
            faixa(n1, n2, '#1a1014'); faixa(n3, n4, '#f3f3f3'); for (let x = 8; x < a; x += 30) { k.fillStyle = '#ffe9b0'; k.fillRect(x, (n1(x) + n2(x)) / 2 - 4, 18, 7); }
            // relvado, com as marcações em perspetiva
            faixa(n5, () => b, '#1f7a35'); const P = (u, v) => [a / 2 + u * a * mistura(.36, .74, v), mistura(b * .77, b * 1.03, v)], quad = (u1, u2, v1, v2, cor9) => { k.fillStyle = cor9; k.beginPath(); [[u1, v1], [u2, v1], [u2, v2], [u1, v2]].forEach(q => k.lineTo(...P(...q))); k.closePath(); k.fill(); }; for (let n = 0; n < 12; n += 2) quad(-1 + n / 6, -1 + (n + 1) / 6, 0, 1, '#2b9245');
            k.strokeStyle = '#ffffff'; k.lineWidth = 4; const linha = p => { k.beginPath(); p.forEach(q => k.lineTo(...P(...q))); k.stroke(); }; linha([[-1, 1], [-1, 0], [1, 0], [1, 1]]); linha([[0, 0], [0, 1]]); [-1, 1].forEach(q => linha([[q, .2], [q * .72, .2], [q * .72, .8], [q, .8]])); k.beginPath(); k.ellipse(...P(0, .46), a * .085, b * .07, 0, 0, 7); k.stroke();
            [-.8, -.55, -.3, .3, .55, .8].forEach(u => { const x = a / 2 + u * a / 2, y = beira(x) - 3, g = k.createRadialGradient(x, y, 0, x, y, 80); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.15, 'rgba(255,250,230,.5)'); g.addColorStop(1, 'rgba(255,250,230,0)'); k.fillStyle = g; k.fillRect(x - 80, y - 80, 160, 160); });
            k.fillStyle = 'rgba(16,8,12,.82)'; k.fillRect(0, b * .9, a, b * .1); k.fillStyle = '#d3141c'; k.fillRect(0, b * .9, a, 6); k.fillStyle = '#ffffff'; k.textAlign = 'right'; k.textBaseline = 'middle'; k.font = '52px Gilroy-Bold, Arial'; k.fillText('ESTÁDIO DA LUZ', a * .965, b * .955); k.textBaseline = 'alphabetic';
        }, [-60.45, 1.42, z1 + .17], 0);
        // parede do lado do estacionamento: lâminas de madeira sobre fundo vermelho, a contornar a janela
        { const g0 = new THREE.Group(); g0.userData.vivo = true; g0.visible = false; formacao.add(g0); parBen = g0; const c = (xa, xb, za, zb, y, h, m) => { const o = caixa(xb - xa, h, zb - za, m, (xa + xb) / 2, BAIXO + y + h / 2, (za + zb) / 2); o.userData.vivo = true; g0.add(o); return o; }; const verm = mat(0xb3121b, { roughness: .7 }), mad = mat(0x9a6a40, { roughness: .6 }), Z1 = FORMA.z1 + .25, Z2 = LP - .12, JZ1 = 8.12, JZ2 = 10.28, JY1 = 1.3, JY2 = 2.2, Y1 = .12, Y2 = 2.62;
            c(W + .01, W + .03, Z1, JZ1, Y1, Y2 - Y1, verm); c(W + .01, W + .03, JZ1, Z2, Y1, JY1 - Y1, verm); c(W + .01, W + .03, JZ1, Z2, JY2, Y2 - JY2, verm);
            { const P = FORMA.porta, A1 = LP + .04, A2 = z2 - .14, T9 = PISO - .1, vE = A(0xc8141c, .42); c(W + .01, W + .03, A1, P - .5, Y1, T9 - Y1, vE); c(W + .01, W + .03, P + .5, A2, Y1, T9 - Y1, vE); c(W + .01, W + .03, P - .5, P + .5, 2.13, T9 - 2.13, vE); formacao.add(caixa(XG - W - .07, T9 - Y1, .02, vE, (W + XG - .01) / 2, BAIXO + (Y1 + T9) / 2, A2 - .01)); } // a seguir às lâminas, o canto da entrada todo vermelho, com a porta livre
            for (let z = Z1 + .06; z < Z2 - .03; z += .13) { if (z > JZ1 - .03 && z < JZ2 + .03) { c(W + .03, W + .065, z - .025, z + .025, Y1, JY1 - Y1 - .03, mad); c(W + .03, W + .065, z - .025, z + .025, JY2 + .03, Y2 - JY2 - .03, mad); } else c(W + .03, W + .065, z - .025, z + .025, Y1, Y2 - Y1, mad); }
            c(W + .02, W + .09, JZ1 - .05, JZ2 + .05, JY1 - .05, .05, mad); c(W + .02, W + .09, JZ1 - .05, JZ2 + .05, JY2, .05, mad); [JZ1 - .05, JZ2].forEach(z => c(W + .02, W + .09, z, z + .05, JY1 - .05, JY2 - JY1 + .1, mad)); // a janela fica livre, com aro de madeira
        }
        // coletes, bolas e cones ao canto
        c(-62.5, -61, z1 + .2, z1 + .55, .09, .42, mad); for (let n = 0; n < 5; n++) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(.13, 2), n % 2 ? br : verm); o.position.set(-62.3 + n * .29, BAIXO + .62, z1 + .38); formacao.add(o); }
        // vidro do chão ao teto entre a sala e a entrada, com a porta; só um perfil fino de madeira em cima, em baixo e nas pontas
        const alto9v = TV9 - .15, vidro9z = (xa, xb, z) => { const v = c(xa, xb, z - .012, z + .012, .12, alto9v, vid); v.castShadow = false; }; vidro9z(W, -60.9, LP); vidro9z(-59.9, E - .08, LP); c(W, E - .08, LP - .03, LP + .03, TV9 - .045, .045, mad); c(W, -60.9, LP - .03, LP + .03, .09, .035, mad); c(-59.9, E - .08, LP - .03, LP + .03, .09, .035, mad); [-60.93, -59.93].forEach(x => c(x, x + .045, LP - .03, LP + .03, .09, TV9 - .09, mad)); [-57.7].forEach(x => c(x, x + .012, LP - .014, LP + .014, .12, alto9v, al)); { const o = c(-59.8, E - .1, LP - .016, LP - .013, 1.05, .5, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .34, depthWrite: false, side: THREE.DoubleSide })); o.castShadow = false; }
        { // no vidro maior, o emblema do Benfica em fosco
            const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), im = new Image(), w = .95, h = .95; m.userData.solto = true;
            im.onload = () => { m.map = pintar(512, 512, (k, a, b) => { const L9 = im.naturalHeight; k.clearRect(0, 0, a, b); k.drawImage(im, 0, 0, L9, L9, a * .04, b * .04, a * .92, b * .92); k.globalCompositeOperation = 'source-in'; k.fillStyle = '#aebcc6'; k.fillRect(0, 0, a, b); }); m.needsUpdate = true; sujo = true; }; im.src = 'images/sponsors/outros/BENFICAESCOLAS_CORES.png';
            const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set((W - 60.9) / 2, BAIXO + 1.275, LP + .018); formacao.add(o); // a meio do primeiro vidro de quem entra, à altura da faixa fosca dos gabinetes
        }
        // gabinetes: frente em vidro, do chão ao teto, com perfis de madeira
        [[LP + .04, 12.5], [12.5, z2 - .14]].forEach(([a, b], n) => {
            const m = (a + b) / 2; if (n) { c(-56.6, E - .08, a - .04, a + .04, .09, PISO - .18, mad); const w = c(XG, -56.6, a - .012, a + .012, .12, alto9v, vid); w.castShadow = false; }
            const v = c(XG - .012, XG + .012, a + .95, b, .12, alto9v, vid); v.castShadow = false; c(XG - .03, XG + .03, a, b, TV9 - .045, .045, mad); c(XG - .03, XG + .03, a + .95, b, .09, .035, mad); [a + .02, a + .92, ...(n ? [b - .06] : [])].forEach(z => c(XG - .03, XG + .03, z, z + .045, .09, TV9 - .09, mad)); { const o = c(XG - .016, XG - .013, a + 1, b - .1, 1, .55, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide })); o.castShadow = false; }
            c(-57.5, -56.8, m - .5, b - .25, .78, .06, madC); c(-57.5, -57.46, m - .5, b - .25, .2, .58, madE); c(-57.2, -57.17, m + .1, m + .62, 1, .34, pr); c(-57.168, -57.162, m + .12, m + .6, 1.02, .3, led); c(-57.22, -57.15, m + .33, m + .39, .84, .18, pr); c(-57, -56.87, m + .16, m + .56, .84, .02, pr);
            cadeira(-56.35, m + .3, -1, 0, pr); if (!n) { cadeira(-58.15, m + .3, 1, 0); boneco(formacao, [-56.35, BAIXO + .09, m + .3], 0xf4f4f4, 'escreve', { ry: -Math.PI / 2, assento: .48, mulher: true }); } // o segundo gabinete está livre: só secretária e computador
            if (!n) c(E - .35, E - .04, a + .15, b - .15, 1.75, .05, madE); if (!n) for (let k = 0; k < 4; k++) c(E - .3, E - .1, a + .3 + k * .42, a + .3 + k * .42 + .14, 1.8, .26, [verm, br, al, pr][(k + n) % 4]);
        });
        // balcão em curva, com o emblema e a linha de luz
        const B = [11.35, 13.6], XB = -60.35; c(XB - .5, XB, B[0], B[1], .16, .96, mad); c(XB - .56, XB + .06, B[0] - .06, B[1] + .06, 1.12, .07, madC); c(XB - .52, XB + .02, B[0] - .02, B[1] + .02, .09, .07, luz); c(XB - .515, XB - .5, B[0], B[1], 1.02, .03, luz); [B[0] + .28, B[1] - .28].forEach(z => c(XB - .25, XB + .55, z - .27, z + .27, .09, 1.02, madE));
        tela9(2.1, .78, 1000, (k, a, b) => { k.fillStyle = '#d3141c'; k.fillRect(0, 0, a, b); k.fillStyle = '#b50f17'; k.beginPath(); k.moveTo(a * .34, 0); k.lineTo(a * .52, 0); k.lineTo(a * .4, b); k.lineTo(a * .22, b); k.fill(); emblema9(k, a * .14, b / 2, b * .86); k.fillStyle = '#fff'; k.textAlign = 'left'; k.font = '112px Gilroy-Bold, Arial'; k.fillText('FORMAÇÃO', a * .3, b * .52, a * .66); k.font = '62px Gilroy-Regular, Arial'; k.fillText('Benfica Madeira', a * .3, b * .78, a * .66); }, [XB - .525, .6, (B[0] + B[1]) / 2], -Math.PI / 2);
        c(XB - .2, XB - .17, 12.85, 13.35, 1.24, .32, pr); c(XB - .165, XB - .16, 12.88, 13.32, 1.26, .28, led); boneco(formacao, [-59.75, BAIXO + .09, 12.55], 0xd3141c, 'conversa', { ry: -Math.PI / 2, mulher: true });
        boneco(formacao, [-61.6, BAIXO + .09, 13.85], 0x2f7fbe, 'conversa', { ry: Math.PI / 2 - .6 }); boneco(formacao, [cx - .86, BAIXO + .12, cz + 1.15], 0xf4f4f4, 'escreve', { ry: Math.PI, assento: .46 }); boneco(formacao, [cx + .86, BAIXO + .12, cz + 1.15], 0xd3141c, 'conversa', { ry: Math.PI, assento: .46 }); boneco(formacao, [cx, BAIXO + .12, cz - 1.15], 0xd3141c, 'escreve', { ry: 0, assento: .46 }); boneco(formacao, [cx + 1.72, BAIXO + .12, cz - 1.15], 0x17181c, 'conversa', { ry: 0, assento: .46 }); boneco(formacao, [-56.6, BAIXO + .09, 9.75], 0xd3141c, 'observa', { ry: -Math.PI / 2 - .3 }); // quem dá a formação, junto ao ecrã
        formacao.add(vasoP(-60, BAIXO + .09, z1 + .55, 1.1), vasoP(-56.1, BAIXO + .09, LP - .45, 1.2));
        const todos9 = () => telas9.forEach(g => g()); emb9.onload = () => document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(todos9, todos9) : todos9(); emb9.onerror = todos9; emb9.src = 'images/sponsors/scroll/BENFICAESCOLAS.png';
    }
    const letreiro = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .6, map: pintar(512, 220, (c, a, b) => { c.fillStyle = '#e9edf0'; c.fillRect(0, 0, a, b); c.fillStyle = '#1d2756'; c.fillRect(0, b * .36, a, b * .64); c.fillStyle = '#ffffff'; c.font = '74px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SECRETARIA', a / 2, b * .69, a * .9); }) });
    [[0, .03], [Math.PI, -.03]].forEach(([r, d]) => { const t = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .64), letreiro); t.rotation.y = r; t.position.set(-63.8, BAIXO + 2.5, -9.1 + d); tampaS.add(t); });
    { // por dentro: balcão com o emblema para receber as pessoas e três salas com secretárias
        const { z1, z2 } = SEC, cz = (z1 + z2) / 2, A = (cor4, i = .22, mais = {}) => mat(cor4, { emissive: cor4, emissiveIntensity: i, ...mais }), c = (xa, xb, za, zb, y, h, m) => { const o = caixa(xb - xa, h, zb - za, m, (xa + xb) / 2, BAIXO + y + h / 2, (za + zb) / 2); secretaria.add(o); return o; }, cil = (r, h, m, x, y, z) => secretaria.add(tubo(r, h, m, x, BAIXO + y + h / 2, z));
        const br = A(0xf3f4f6, .26), az = A(0x1d4f9c, .3), azE = A(0x1d2756, .4), chaoS = A(0xb7b2a6, .2), mad = A(0xb98a57, .25), madE = A(0x7a5535, .25), pr = mat(0x15181e), al = A(0xc3cad0, .2, { metalness: .4, roughness: .35 }), ecraS = new THREE.MeshBasicMaterial({ color: 0x3f9fd8 }), luzS = new THREE.MeshBasicMaterial({ color: 0xfff3d8 }), vidS = new THREE.MeshStandardMaterial({ color: 0xbfe3f7, transparent: true, opacity: .16, roughness: .05, depthWrite: false });
        c(-62.85, -55.3, z1, z2, .02, .07, chaoS); c(-62.85, -55.3, z1, z2, PISO - .08, .06, br); c(-55.4, -55.28, z1, z2, 0, PISO, br); [z1, z2 - .1].forEach(z => c(-62.85, -55.3, z, z + .1, 0, PISO, br));
        const foscoS = new THREE.MeshBasicMaterial({ color: 0xeaf4fb, transparent: true, opacity: .62, depthWrite: false, side: THREE.DoubleSide });
        { const n0 = secretaria.children.length, P = -7.4; [-1.22, 1.22].forEach(d => c(-62.85, -62.7, P + d - .05, P + d + .05, .05, 2.23, al)); c(-62.85, -62.7, P - 1.27, P + 1.27, 2.23, .1, al); marcaAro(5, secretaria, n0); } // aro da porta de duas folhas: fica à vista quando a frente desce
        const XS = -58.55, L3 = (z2 - z1) / 3; // frente das salas
        for (let n = 0; n < 3; n++) {
            const a = z1 + L3 * n, b = a + L3, m = (a + b) / 2, zp = a + .75; // porta de cada sala à esquerda
            if (n) c(XS, -55.4, a - .05, a + .05, 0, PISO - .08, br);
            c(XS - .04, XS + .04, zp + .5, b - (n < 2 ? 0 : .1), .09, .95, n % 2 ? az : azE); const v = c(XS - .015, XS + .015, zp + .5, b, 1.04, 1.3, vidS); v.castShadow = false; { const o = c(XS - .022, XS - .018, zp + .52, b - .06, 1.14, .72, foscoS); o.castShadow = false; o.renderOrder = 3; } // faixa em vidro fosco
            c(XS - .05, XS + .05, a, b, 2.34, .12, al); [a + .02, zp - .5, zp + .46, b - .06].forEach(z => c(XS - .05, XS + .05, z, z + .05, .09, 2.3, al));
            { const p9 = c(XS, XS + .9, zp - .47, zp - .42, .09, 2.22, mad); p9.castShadow = false; } // porta aberta para dentro
            // secretária virada para a frente, com computador, cadeira, armário e quadro
            c(-57.45, -56.75, m - .45, m + 1.35, .79, .06, mad); c(-57.4, -57.36, m - .4, m + 1.3, .25, .55, br); [m - .4, m + 1.26].forEach(z => c(-57.4, -56.8, z, z + .05, .09, .7, al));
            c(-57.2, -57.17, m + .1, m + .68, 1.02, .36, pr); c(-57.168, -57.16, m + .13, m + .65, 1.05, .3, ecraS); c(-57.22, -57.14, m + .36, m + .42, .85, .2, pr); c(-57.02, -56.88, m + .2, m + .6, .85, .02, pr); c(-57.3, -57, m - .3, m, .85, .04 + n * .03, br);
            c(-56.55, -56.1, m + .15, m + .62, .5, .08, az); c(-56.12, -56.05, m + .15, m + .62, .6, .55, az); cil(.03, .42, al, -56.32, .09, m + .39); cil(.22, .03, pr, -56.32, .09, m + .39);
            c(-58.15, -57.75, m + .2, m + .62, .5, .07, azE); c(-58.2, -58.14, m + .2, m + .62, .55, .45, azE); cil(.03, .42, al, -57.95, .09, m + .41); // cadeira de quem vem tratar de alguma coisa
            c(-55.85, -55.42, a + .25, a + 1.75, .09, 1.95, n === 1 ? br : madE); for (let k = 0; k < 3; k++) for (let q = 0; q < 8; q++) if ((q * 3 + k + n) % 7) c(-55.9, -55.6, a + .34 + q * .165, a + .34 + q * .165 + .11, .35 + k * .58, .34, [az, A(0xc21d27, .25), A(0x6fb4e6, .25), br][(q + k + n) % 4]);
            c(-55.43, -55.4, m + .6, m + 1.7, 1.45, .75, [azE, A(0x6fb4e6, .3), az][n]);
            boneco(secretaria, [-56.32, BAIXO + .09, m + .39], [0x2f7fbe, 0xd8452f, 0xf4f4f2][n], 'escreve', { ry: -Math.PI / 2, assento: .46 });
            c(-57.4, -56.2, m - .06, m + .06, PISO - .12, .04, luzS); c(-61.8, -59.4, m - .06, m + .06, PISO - .12, .04, luzS);
        }
        // balcão de receção
        const ZB = -9; c(-60.75, -60.15, ZB - 1.9, ZB + 1.9, .09, 1.05, az); c(-60.82, -60.05, ZB - 1.98, ZB + 1.98, 1.14, .06, mad); c(-60.77, -60.74, ZB - 1.9, ZB + 1.9, .09, .14, pr); [-1, 1].forEach(k => c(-60.2, -59.35, ZB + k * 1.9 - .06, ZB + k * 1.9 + .06, .09, 1.05, az));
        const emb = new THREE.Mesh(new THREE.PlaneGeometry(.82, .82), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 })), nomeS = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
        const iS = new Image(); iS.onload = () => { emb.material.map = pintar(512, 512, (k, a, b) => { k.clearRect(0, 0, a, b); k.drawImage(iS, 0, 0, a, b); }); emb.material.opacity = 1; emb.material.needsUpdate = true; sujo = true; }; iS.src = 'images/loja/brasao.webp';
        const dizerS = () => { nomeS.material.map = pintar(950, 200, (k, a, b) => { k.clearRect(0, 0, a, b); k.fillStyle = '#ffffff'; k.textBaseline = 'middle'; k.textAlign = 'left'; k.font = '138px Gilroy-Bold, Arial'; const w = k.measureText('grc ').width; k.fillText('grc ', 10, b / 2); k.font = '138px Gilroy-Regular, Arial'; k.fillText('canicense', 10 + w, b / 2); }); nomeS.material.needsUpdate = true; sujo = true; };
        document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(dizerS, dizerS) : dizerS();
        [emb, nomeS].forEach(o => { o.rotation.y = -Math.PI / 2; secretaria.add(o); }); emb.position.set(-60.78, BAIXO + .66, ZB - 1.2); nomeS.position.set(-60.78, BAIXO + .64, ZB + .45);
        c(-60.45, -60.42, ZB + .5, ZB + 1.05, 1.28, .34, pr); c(-60.418, -60.41, ZB + .53, ZB + 1.02, 1.3, .29, ecraS); c(-60.6, -60.35, ZB - 1.2, ZB - .9, 1.2, .05, br);
        boneco(secretaria, [-59.55, BAIXO + .09, ZB + .1], 0x1d4f9c, 'conversa', { ry: -Math.PI / 2 }); boneco(secretaria, [-61.5, BAIXO + .09, ZB + 1.25], 0xd8452f, 'conversa', { ry: Math.PI / 2 }); boneco(secretaria, [-61.6, BAIXO + .09, ZB + 2], 0xf2c21b, 'observa', { ry: 1.2, ate: [-61.6, z2 - 1.6, -Math.PI / 2], pausa: 6 });
        // cadeiras de espera, encostadas às pontas
        [z1 + .45, z2 - .45].forEach((z, n) => { const k = n ? -1 : 1; [-61.9, -61.25, -60.6].forEach(x => { c(x - .25, x + .25, z - .22, z + .22, .48, .07, azE); c(x - .25, x + .25, z - k * .25 - .03, z - k * .25 + .03, .52, .5, azE); cil(.03, .4, al, x, .09, z); }); });
        secretaria.add(vasoP(-59.4, BAIXO + .09, z2 - .42, 1.35), vasoP(-59.2, BAIXO + .09, z1 + .5, 1.35));
        { // só para quem está lá dentro: a parede do parque em lâminas de madeira sobre azul do clube, e no canto um expositor da loja
            const gD = new THREE.Group(); gD.userData.vivo = true; gD.visible = false; secretaria.add(gD); dentroSec = gD;
            const d = (xa, xb, za, zb, y, h, m) => { const o = caixa(xb - xa, h, zb - za, m, (xa + xb) / 2, BAIXO + y + h / 2, (za + zb) / 2); o.userData.vivo = true; gD.add(o); return o; };
            const azC = A(0x1f4fa8, .3), madL = A(0xb98a57, .28), madX = A(0x8a6038, .28), W0 = -62.69, furos = [[-13.65 - .08, -11.15 + .08, 1.5 - .7, 1.5 + .72], [-8.65 - .06, -6.15 + .06, 0, 2.36]], Y1 = .09, Y2 = PISO - .1;
            const livre = (z, y1, y2) => !furos.some(([a9, b9, c9, e9]) => z > a9 && z < b9 && y2 > c9 && y1 < e9);
            // fundo azul, partido à volta da janela e da porta
            const cortes = [z1 + .1, -13.73, -11.07, -8.71, -6.09, z2 - .1];
            d(W0, W0 + .02, cortes[0], cortes[1], Y1, Y2 - Y1, azC); d(W0, W0 + .02, cortes[1], cortes[2], Y1, .8 - Y1, azC); d(W0, W0 + .02, cortes[1], cortes[2], 2.22, Y2 - 2.22, azC); d(W0, W0 + .02, cortes[2], cortes[3], Y1, Y2 - Y1, azC); d(W0, W0 + .02, cortes[3], cortes[4], 2.36, Y2 - 2.36, azC); d(W0, W0 + .02, cortes[4], cortes[5], Y1, Y2 - Y1, azC);
            for (let z = z1 + .3; z < z2 - .2; z += .24) { const em = (a9, b9) => z > a9 - .03 && z < b9 + .03; if (em(cortes[1], cortes[2])) { d(W0 + .02, W0 + .055, z - .03, z + .03, Y1, .8 - Y1 - .02, madL); d(W0 + .02, W0 + .055, z - .03, z + .03, 2.24, Y2 - 2.24, madL); } else if (em(cortes[3], cortes[4])) d(W0 + .02, W0 + .055, z - .03, z + .03, 2.38, Y2 - 2.38, madL); else d(W0 + .02, W0 + .055, z - .03, z + .03, Y1, Y2 - Y1, madL); } // lâminas espaçadas
            // expositor da loja, em madeira, no canto entre a janela e a parede do fundo
            const ZA = z1 + .9, ZB2 = -13.95, XE = W0 + .04, P9 = .52, H9 = 2.3;
            d(XE, XE + P9, ZA - .05, ZA, Y1, H9, madX); d(XE, XE + P9, ZB2, ZB2 + .05, Y1, H9, madX); d(XE, XE + P9, ZA, ZB2, Y1 + H9 - .06, .06, madX); d(XE, XE + .03, ZA, ZB2, Y1, H9, madX); d(XE, XE + P9, ZA, ZB2, Y1, .32, madX);
            [.95, 1.2].forEach(h => d(XE, XE + P9 - .02, ZA, ZB2, h, .035, madL)); d(XE + .05, XE + .07, ZA + .1, ZB2 - .1, 2.22, .02, A(0xc3cad0, .3, { metalness: .4 })); // prateleiras e varão
            { const luz9 = new THREE.MeshBasicMaterial({ color: 0xfff1d6 }); d(XE + .1, XE + .45, ZA + .05, ZB2 - .05, Y1 + H9 - .08, .015, luz9); }
            { const tP = new THREE.MeshBasicMaterial({ transparent: true }); tP.map = pintar(512, 96, (k, a, b) => { k.fillStyle = '#1d2756'; k.fillRect(0, 0, a, b); k.fillStyle = '#ffffff'; k.font = '54px Gilroy-Bold, Arial'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('LOJA DO CRUZADO', a / 2, b / 2 + 2, a * .9); }); const o = new THREE.Mesh(new THREE.PlaneGeometry(ZB2 - ZA - .1, .26).rotateY(Math.PI / 2), tP); o.position.set(XE + P9 + .005, BAIXO + Y1 + H9 + .1, (ZA + ZB2) / 2); o.userData.vivo = true; gD.add(o); d(XE, XE + P9, ZA, ZB2, Y1 + H9, .23, A(0x1d2756, .3)); }
            ['azul-frente', 'laranja-frente', 'preta-frente'].forEach((nome, n) => { const m9 = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide }), i9 = new Image(); i9.onload = () => { m9.map = pintar(320, 400, (k, a, b) => { k.clearRect(0, 0, a, b); const h = b * .96, w = h * i9.naturalWidth / i9.naturalHeight; k.drawImage(i9, (a - w) / 2, (b - h) / 2, w, h); }); m9.opacity = 1; m9.needsUpdate = true; sujo = true; }; i9.src = `images/loja/camisola-${nome}.webp`; const o = new THREE.Mesh(new THREE.PlaneGeometry(.6, .72).rotateY(Math.PI / 2), m9); o.position.set(XE + .3, BAIXO + 1.84, ZA + .45 + n * .72); o.userData.vivo = true; gD.add(o); }); // camisolas penduradas no varão
            for (let n = 0; n < 6; n++) { const z = ZA + .25 + n * .4; d(XE + .1, XE + .38, z - .1, z + .1, .98, .07 + (n % 3) * .04, [A(0x1f4fa8, .3), A(0xc21d27, .3), A(0xf3f4f6, .3)][n % 3]); } // cachecóis e t-shirts dobrados
            for (let n = 0; n < 5; n++) { const z = ZA + .3 + n * .5; if (n % 2) { const b9 = new THREE.Mesh(new THREE.SphereGeometry(.11, 14, 10), A(0xf6f7f9, .3)); b9.position.set(XE + .26, BAIXO + 1.235 + .11, z); b9.userData.vivo = true; gD.add(b9); } else { const t9 = tubo(.045, .1, A(0x1d4f9c, .3), XE + .26, BAIXO + 1.235 + .05, z); t9.userData.vivo = true; gD.add(t9); } } // bolas e canecas
            for (let n = 0; n < 4; n++) d(XE + .12, XE + .4, ZA + .3 + n * .55, ZA + .3 + n * .55 + .32, Y1 + .32, .3, [A(0x1d2756, .3), A(0xc21d27, .3)][n % 2]); // caixas em baixo
        }
    }
    // piso 1
    const furosB = [[-24.5, -4.2, 1.1, .95, 5, true, true /* sem soleira */], [-18.6, -4.15, 3.2, 1, 4], [-10.6, -4.15, 3.4, 1, 4], [-3.6, -4.15, 2.2, .9, 3]];
    comFuros(tampaB, -62.8, .2, BIL.y + .01, BIL.y + PISO - .01, BIL.z1, BIL.z2, cal, [...furosB, [BIL.porta, BIL.y + 1.04, .92, 2.08]]); furosB.forEach(([z, y, w, h, n, g, sem]) => janelaB(tampaB, z, y, w, h, n, g, true, sem));
    // porta do salão de bilhar, no patamar da escada de ferro
    { const azB = mat(0x2457b5, { roughness: .5 }); ferragens(folhaP(tampaB, -62.83, BIL.y, BIL.porta - .45, -1, 7, q => q(.055, 1.965, .9, azB, 0, 1.0825, .45)), { W: .9, H: 1.965, e: .055, y0: .1, puxador: -1, ferro: azB }); tampaB.add(caixa(.3, .092, .92, pedraS, -62.78, BIL.y + .046, BIL.porta)); }
    {
        const M = { z1: BIL.z1, z2: BIL.z2 }, A = (cor4, i = .2, mais = {}) => mat(cor4, { emissive: cor4, emissiveIntensity: i, ...mais }), c = (x1, x2, z1, z2, y, h, m) => bilhar.add(caixa(x2 - x1, h, z2 - z1, m, (x1 + x2) / 2, BIL.y + y + h / 2, (z1 + z2) / 2)), cil = (r, h, m, x, y, z) => bilhar.add(tubo(r, h, m, x, BIL.y + y + h / 2, z));
        const paredeV = A(0xeceff3, .22), azul9 = A(0x1d2756, .4), chao9 = A(0x8c6a4a, .18), junta9 = mat(0x6a4d34), aro = A(0x6d3f1f, .25), verde9 = A(0x1f8a50, .32, { roughness: .95 }), taco9 = A(0xd8b27a, .25), preto = mat(0x15171c), luz9 = new THREE.MeshBasicMaterial({ color: 0xfff3d8 }), assento9 = A(0x1d4f9c, .25), inox9 = A(0xb9c2c9, .2, { metalness: .4, roughness: .4 });
        c(-62.85, -55.3, M.z1, M.z2, .02, .07, chao9); for (let x = -62.5; x < -55.4; x += .45) c(x, x + .012, M.z1, M.z2, .09, .004, junta9);
        c(-62.85, -55.3, M.z1, M.z2, PISO - .08, .06, paredeV); c(-55.4, -55.28, M.z1, M.z2, 0, PISO, paredeV); c(-55.43, -55.39, M.z1, M.z2, .09, 1.1, azul9);
        [M.z1, M.z2 - .1].forEach((z, n) => { c(-62.85, -55.3, z, z + .1, 0, PISO, paredeV); c(-62.85, -55.3, n ? z - .03 : z + .1, n ? z : z + .13, .09, 1.1, azul9); });
        const n0A = bilhar.children.length; [-62.82, -62.7].forEach(x => [-.5, .5].forEach(d => c(x, x + .1, BIL.porta + d - .05, BIL.porta + d + .05, .05, 2.1, A(0x2457b5, .3)))); c(-62.82, -62.6, BIL.porta - .55, BIL.porta + .55, 2.15, .1, A(0x2457b5, .3)); marcaAro(7, bilhar, n0A); // aro da porta
        // seis mesas, em duas filas de três, cada uma com o seu candeeiro
        const bolas = [], CORES9 = [0xf2c21b, 0x1d4f9c, 0xc21d27, 0x6a3a9a, 0xe8792b, 0x1f7a45, 0x7c1f2a, 0x15171c];
        [-18.6, -11.6, -4.6].forEach((z, a) => [-60.85, -57.35].forEach((x, b) => {
            const L = 2.7, W = 1.5;
            c(x - W / 2, x + W / 2, z - L / 2, z + L / 2, .62, .22, aro); c(x - W / 2 + .12, x + W / 2 - .12, z - L / 2 + .12, z + L / 2 - .12, .84, .015, verde9);
            [-1, 1].forEach(k => { c(x + k * (W / 2 - .06) - .06, x + k * (W / 2 - .06) + .06, z - L / 2, z + L / 2, .84, .06, aro); c(x - W / 2, x + W / 2, z + k * (L / 2 - .06) - .06, z + k * (L / 2 - .06) + .06, .84, .06, aro); [-1, 1].forEach(q => c(x + k * .6 - .08, x + k * .6 + .08, z + q * 1.15 - .08, z + q * 1.15 + .08, .09, .53, aro)); [-1, 0, 1].forEach(q => cil(.065, .01, preto, x + k * (W / 2 - .12), .9, z + q * (L / 2 - .12))); });
            if ((a + b) % 2) { for (let r = 0, n = 0; r < 5; r++) for (let q = 0; q <= r; q++, n++) bolas.push([x + (q - r / 2) * .094, BIL.y + .9, z + .45 + r * .082, 1, CORES9[n % 8]]); bolas.push([x, BIL.y + .9, z - .75, 1, 0xffffff]); }
            else for (let n = 0; n < 8; n++) bolas.push([x + (acaso() - .5) * 1, BIL.y + .9, z + (acaso() - .5) * 2.2, 1, n ? CORES9[n] : 0xffffff]);
            c(x - .2, x + .2, z - .85, z + .85, 1.95, .1, A(0x1f6b43, .3)); c(x - .16, x + .16, z - .8, z + .8, 1.93, .02, luz9); [-.6, .6].forEach(d => cil(.012, .72, preto, x, 2.05, z + d));
        }));
        bilhar.add(repetir(new THREE.SphereGeometry(.045, 8, 6), mat(0xffffff, { roughness: .25, emissive: 0xffffff, emissiveIntensity: .08 }), bolas));
        [-15.1, -8.1].forEach(z => { c(-55.5, -55.43, z - .6, z + .6, .7, 1.6, aro); for (let n = 0; n < 6; n++) c(-55.56, -55.52, z - .5 + n * .2 - .012, z - .5 + n * .2 + .012, .4, 1.5, taco9); }); // tacos na parede
        // à entrada: bancos, mesa alta e marcador
        [[-56, -27.6], [-56, -26], [-56, -24.4]].forEach(([x, z]) => { c(x - .25, x + .25, z - .65, z + .65, .5, .08, assento9); c(x + .2, x + .3, z - .65, z + .65, .5, .6, assento9); c(x - .2, x + .2, z - .6, z + .6, .09, .41, preto); });
        [[-59.6, -27.5], [-59.2, -24.2]].forEach(([x, z]) => { cil(.36, .05, branco, x, 1.1, z); cil(.04, 1.02, preto, x, .09, z); cil(.22, .04, preto, x, .09, z); [0, 2.1, 4.2].forEach(r => { cil(.17, .06, assento9, x + Math.cos(r) * .72, .78, z + Math.sin(r) * .72); cil(.03, .7, inox9, x + Math.cos(r) * .72, .09, z + Math.sin(r) * .72); }); });
        // jogadores
        const Yb = BIL.y + .09;
        boneco(bilhar, [-60.85, Yb, -20.75], 0x2f7fbe, 'bilhar', { tem: 'taco' }); boneco(bilhar, [-59.25, Yb, -18], 0xd8452f, 'bebe', { ry: -Math.PI / 2, tem: 'copo' });
        boneco(bilhar, [-57.35, Yb, -9.45], 0x1d4f9c, 'bilhar', { ry: Math.PI, tem: 'taco' }); boneco(bilhar, [-59.1, Yb, -11.5], 0xf4f4f2, 'observa', { ry: Math.PI / 2, ate: [-59.1, -8.2, Math.PI / 2] });
        boneco(bilhar, [-60.85, Yb, -6.75], 0xf2c21b, 'bilhar', { tem: 'taco' }); boneco(bilhar, [-59.1, Yb, -2.5], 0x2f7fbe, 'conversa', { ry: -.9, ate: [-59.1, -5.8, -Math.PI / 2] });
    }
    // piso 2: janelas a seguir ao canto aberto do bar
    comFuros(tampaBar, -62.775, .25, -2.845, .005, -23.4, HALL[0], cal, furosBar); furosBar.forEach(([z, y, w, h]) => janelaB(tampaBar, z, y, w, h, w < 2 ? 3 : 4, false, true));
    { const A = (c, i) => mat(c, { emissive: c, emissiveIntensity: i }); andar1.add(caixa(7.35, .2, 23.3, A(0xd99a5b, .22), -58.975, -2.75, -11.65), caixa(7.35, .06, 23.3, A(0xf6f1e4, .5), -58.975, -.03, -11.65), caixa(.06, 2.8, 23.3, A(0xf1ede2, .25), -55.34, -1.42, -11.65)); }
    { // costas do bar, em três painéis: atrás do balcão, a televisão e o logo do bar
        const Y0 = -2.65, XP = -55.4, A = (c, i, mais = {}) => mat(c, { emissive: c, emissiveIntensity: i, ...mais }), noz = A(0x5a3b24, .3), nozE = A(0x3b2617, .3), preto = A(0x14161b, .2), ouroB = A(0xe2b23c, .35, { metalness: .5, roughness: .35 }), luzB = new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), azulL = new THREE.MeshBasicMaterial({ color: 0x57c2ff });
        const c = (e, y1, y2, z1, z2, m, x = XP) => { const o = caixa(e, y2 - y1, z2 - z1, m, x - e / 2, Y0 + (y1 + y2) / 2, (z1 + z2) / 2); o.castShadow = false; andar1.add(o); return o; };
        const P1 = [-18.85, -10.55], P2 = [-10.4, -5.35], P3 = [-5.2, -.1], TOPO9 = 2.5;
        const quadro = (w, h, z, y, px, fazer, x = XP - .03) => { const m = new THREE.MeshBasicMaterial({ color: 0x1d2756 }), o = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2), m); m.userData.solto = true; o.position.set(x, Y0 + y, z); andar1.add(o); return () => { m.map?.dispose(); m.map = pintar(px, Math.round(px * h / w), fazer); m.color.set(0xffffff); m.needsUpdate = true; sujo = true; }; };
        const foto = new Image(), bar = new Image(), clube = new Image(), telas = [];
        [P1[0] - .06, P1[1], P2[1], P3[1] - .04].forEach(z => c(.1, .05, TOPO9 + .04, z, z + .15, nozE)); // prumos entre os painéis
        const RIP = [], RIPJ = [], TR = [0x9a673d, 0xa8744a, 0x8a5a34, 0xb07d50, 0x945f37], ripa = (lista, eixoZ, f, a, b, y1, y2) => { const n = Math.max(1, Math.round((b - a) / .082)), q = (b - a) / n; for (let k = 0; k < n; k++) { const v = a + q * (k + .5), cor9 = TR[(k * 7 + (k >> 2)) % 5]; lista.push(eixoZ ? [f, Y0 + (y1 + y2) / 2, v, [.04, y2 - y1, q * .6], cor9] : [v, Y0 + (y1 + y2) / 2, f, [q * .6, y2 - y1, .04], cor9]); } }; // lâminas de madeira ao alto, sobre fundo escuro
        // 1: parede simples em madeira. Da entrada da cozinha para a direita: duas vitrinas de bebidas, três prateleiras, a máquina de café e, no fim do balcão, a moldura
        c(.02, .05, TOPO9, P1[0], P1[1], nozE); ripa(RIP, true, XP - .04, P1[0] + .02, P1[1] - .02, .05, TOPO9);
        const garrafasP = [], canecas = [], b5 = (x1, x2, y1, y2, z1, z2, m) => { const o = caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, Y0 + (y1 + y2) / 2, (z1 + z2) / 2); o.castShadow = false; andar1.add(o); return o; };
        const cromoP = A(0xd9dfe4, .2, { metalness: .6, roughness: .25 }), luzF = new THREE.MeshBasicMaterial({ color: 0xeaf6ff }), vidroF = new THREE.MeshStandardMaterial({ color: 0xbfe3f7, transparent: true, opacity: .18, roughness: .05, depthWrite: false }), CORV = [0x2f6b3c, 0xc21d27, 0x8a4a20, 0x1d4f9c, 0xd9b23c, 0xe8e2d0];
        [[-18.4, 0xc21d27], [-17.36, 0x1d4f9c]].forEach(([z, cor9], n) => { // vitrinas iguais às do parque: uma vermelha e uma azul
            const x1 = -56.12, x2 = -55.46, w = .49, m = A(cor9, .34); b5(x2 - .05, x2, 0, 2.05, z - w, z + w, m); [-1, 1].forEach(k => b5(x1 + .03, x2, 0, 2.05, z + k * w - .03, z + k * w + .03, m)); b5(x1, x2, 0, .22, z - w, z + w, m); b5(x1 - .02, x2, 1.82, 2.12, z - w - .03, z + w + .03, m); b5(x2 - .07, x2 - .05, .22, 1.82, z - w, z + w, luzF); b5(x1 + .03, x1 + .05, .24, 1.8, z - w + .03, z + w - .03, vidroF); b5(x1 - .02, x1 + .01, .8, 1.25, z + w - .13, z + w - .1, cromoP);
            for (let k = 0; k < 4; k++) { const y = .3 + k * .38; b5(x1 + .08, x2 - .07, y - .02, y, z - w + .03, z + w - .03, cromoP); for (let q = 0; q < 7; q++) garrafasP.push([x1 + .2, Y0 + y + .13, z - .39 + q * .13, 1, CORV[(q * (n + 2) + k * 3) % 5]]); }
        });
        const ZP1 = -16.55, ZP2 = -13.75; [1.3, 1.68, 2.06].forEach((y, n) => { // prateleiras
            b5(-55.72, -55.44, y, y + .035, ZP1, ZP2, nozE); b5(-55.7, -55.68, y - .014, y, ZP1 + .05, ZP2 - .05, luzB); [ZP1 + .25, ZP2 - .25].forEach(z => b5(-55.68, -55.44, y - .09, y, z - .015, z + .015, preto));
            for (let k = 0; k < 16; k++) { const z = ZP1 + .14 + k * .17 + ((k * 7) % 5 - 2) * .008; if ((k * 5 + n * 3) % 8 === 4) continue; n === 0 && k > 8 ? canecas.push([-55.58, Y0 + y + .095, z, 1]) : garrafasP.push([-55.58, Y0 + y + .165, z, [1, .95 + ((k * 3 + n) % 3) * .06, 1], CORV[(k * 5 + n * 2) % 6]]); }
        });
        [repetir(new THREE.LatheGeometry([[0, -.13], [.04, -.13], [.042, -.12], [.042, .02], [.036, .05], [.016, .08], [.015, .125], [.018, .128], [.018, .14], [0, .14]].map(q => new THREE.Vector2(...q)), 10), mat(0xffffff, { roughness: .22, emissive: 0xffffff, emissiveIntensity: .06 }), garrafasP), repetir(new THREE.CylinderGeometry(.042, .036, .12, 12), mat(0xeef6fa, { roughness: .12, emissive: 0xcfe6f2, emissiveIntensity: .25 }), canecas)].forEach(o => { o.castShadow = false; andar1.add(o); });
        { // máquina de café, sobre a bancada de trás: corpo cromado, dois grupos, manípulos, chávenas em cima e o moinho ao lado
            const z = -12.85, Y = .96, v = A(0xb3161f, .34); b5(-56, -55.5, Y + .07, Y + .5, z - .46, z + .46, cromoP); b5(-56.04, -55.48, Y + .5, Y + .56, z - .5, z + .5, v); b5(-56.12, -55.5, Y, Y + .07, z - .46, z + .46, preto); b5(-56.02, -55.99, Y + .36, Y + .48, z - .44, z + .44, v); [-.24, .2].forEach(d => { andar1.add(tubo(.05, .09, cromoP, -56.06, Y0 + Y + .34, z + d)); b5(-56.28, -56.06, Y + .27, Y + .3, z + d - .016, z + d + .016, preto); [-.025, .025].forEach(e => andar1.add(tubo(.028, .05, A(0xf6f6f2, .4), -56.06, Y0 + Y + .1, z + d + e * 1.5))); }); [-.45, .42].forEach(d => andar1.add(tubo(.009, .28, cromoP, -56.07, Y0 + Y + .27, z + d)));
            const ch = []; for (let k = 0; k < 9; k++) for (let q = 0; q < 3; q++) ch.push([-55.94 + q * .13, Y0 + Y + .59 + (k % 3 === 0 && q === 1 ? .05 : 0), z - .4 + k * .1, 1]); andar1.add(repetir(new THREE.CylinderGeometry(.036, .027, .05, 10), mat(0xffffff, { roughness: .3, emissive: 0xffffff, emissiveIntensity: .2 }), ch));
            const g9 = z - .76; b5(-55.95, -55.65, Y, Y + .3, g9 - .1, g9 + .1, preto); andar1.add(tubo(.1, .24, A(0x6b4326, .3), -55.8, Y0 + Y + .42, g9)); andar1.add(tubo(.105, .03, preto, -55.8, Y0 + Y + .555, g9));
        }
        const zm = P1[1] - .74, ym = 1.83; c(.07, ym - .62, ym + .62, zm - .52, zm + .52, ouroB); c(.085, ym - .57, ym + .57, zm - .47, zm + .47, preto); c(.06, ym + .66, ym + .69, zm - .3, zm + .3, luzB, XP - .12);
        telas.push(quadro(.9, 1.1, zm, ym, 720, (k, a, b) => { // a camisola listada verde e vermelha sobre o relvado desfocado; à direita, o 30 a verde e o nome a branco
            const fundo = k.createLinearGradient(0, 0, 0, b); [[0, '#1b2436'], [.5, '#24324a'], [.66, '#16351f'], [1, '#0c2413']].forEach(q => fundo.addColorStop(...q)); k.fillStyle = fundo; k.fillRect(0, 0, a, b);
            let sem = 3; const R = () => (sem = (sem * 16807) % 2147483647) / 2147483647; for (let n = 0; n < 90; n++) { const x = R() * a, y = R() * b * .55, q = 8 + R() * 22, g = k.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, ['rgba(255,240,210,.22)', 'rgba(120,170,230,.2)', 'rgba(230,90,80,.16)'][n % 3]); g.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = g; k.fillRect(x - q, y - q, q * 2, q * 2); }
            const U = (x, y) => [a * .44 + x * a * 1.02, b * .42 + y * a * 1.02], molde = () => { k.beginPath(); [[-.1, -.36], [-.21, -.31], [-.4, -.14], [-.31, 0], [-.21, -.08], [-.21, .4], [.21, .4], [.21, -.08], [.31, 0], [.4, -.14], [.21, -.31], [.1, -.36]].forEach((p, n) => k[n ? 'lineTo' : 'moveTo'](...U(...p))); k.quadraticCurveTo(...U(0, -.25), ...U(-.1, -.36)); k.closePath(); };
            k.save(); k.shadowColor = 'rgba(0,0,0,.6)'; k.shadowBlur = 34; k.shadowOffsetY = 14; molde(); k.fillStyle = '#0a7a3c'; k.fill(); k.restore(); k.save(); molde(); k.clip(); for (let n = -6; n < 7; n += 2) { k.fillStyle = '#c8102e'; k.fillRect(a * .44 + (n - .5) * a * .064, 0, a * .064, b); } const g = k.createLinearGradient(a * .05, 0, a * .85, 0); g.addColorStop(0, 'rgba(0,0,0,.3)'); g.addColorStop(.35, 'rgba(255,255,255,.12)'); g.addColorStop(.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.34)'); k.fillStyle = g; k.fillRect(0, 0, a, b); k.restore();
            k.strokeStyle = '#ffffff'; k.lineWidth = 11; k.beginPath(); k.moveTo(...U(-.1, -.36)); k.quadraticCurveTo(...U(0, -.25), ...U(.1, -.36)); k.stroke();
            const faixa = k.createLinearGradient(0, b * .58, 0, b); faixa.addColorStop(0, 'rgba(6,12,10,0)'); faixa.addColorStop(.45, 'rgba(6,12,10,.82)'); faixa.addColorStop(1, 'rgba(6,12,10,.95)'); k.fillStyle = faixa; k.fillRect(0, b * .58, a, b * .42);
            k.textAlign = 'right'; k.textBaseline = 'alphabetic'; k.fillStyle = '#22c065'; k.font = '190px Gilroy-Bold, Arial'; k.fillText('30', a * .93, b * .86); k.fillStyle = '#ffffff'; k.font = '64px Gilroy-Bold, Arial'; k.fillText('Joel Santos', a * .93, b * .945, a * .84);
        }, XP - .09));
        // 2: a televisão grande, num fundo com as cores e a cruz do clube
        telas.push(quadro(P2[1] - P2[0] - .12, TOPO9 - .05, (P2[0] + P2[1]) / 2 + .07, TOPO9 / 2 + .03, 1600, (k, a, b) => { // o campo visto de cima, em azul do clube: a televisão fica no círculo do meio
            for (let n = 0; n < 12; n++) { k.fillStyle = n % 2 ? '#14245f' : '#182b70'; k.fillRect(n * a / 12, 0, a / 12 + 1, b); }
            const v = k.createRadialGradient(a / 2, b * .55, b * .2, a / 2, b * .55, a * .62); v.addColorStop(0, 'rgba(60,140,220,.35)'); v.addColorStop(1, 'rgba(6,10,36,.55)'); k.fillStyle = v; k.fillRect(0, 0, a, b);
            const T = b * .2, m = a * .03; k.strokeStyle = 'rgba(255,255,255,.82)'; k.lineWidth = 6; k.strokeRect(m, T, a - 2 * m, b - T - m); k.beginPath(); k.moveTo(a / 2, T); k.lineTo(a / 2, b - m); k.stroke(); k.beginPath(); k.arc(a / 2, (T + b - m) / 2, b * .36, 0, 7); k.stroke();
            [0, 1].forEach(q => { const h = b - T - m, X = w => q ? a - m - w : m; k.strokeRect(X(0), T + h * .2, (q ? -1 : 1) * a * .12, h * .6); k.strokeRect(X(0), T + h * .36, (q ? -1 : 1) * a * .045, h * .28); k.beginPath(); k.arc(X(a * .085), T + h / 2, a * .062, q ? Math.PI - .95 + .0 : -.95, q ? Math.PI + .95 : .95); k.stroke(); });
            k.fillStyle = '#0b1236'; k.fillRect(0, 0, a, b * .155); k.fillStyle = '#c21d27'; k.fillRect(0, b * .155, a, b * .012); k.fillStyle = '#fff'; k.fillRect(0, b * .167, a, b * .005);
            k.textBaseline = 'middle'; k.textAlign = 'center'; k.fillStyle = '#fff'; k.font = '74px Gilroy-Bold, Arial'; k.fillText('BANCADA CENTRAL', a / 2, b * .084); // aqui só o nome, sem brasão
        }));
        const zt = (P2[0] + P2[1]) / 2 + .07, yt = 1.45, TW = 1.9, TH = 1.07, XT = XP - .2; // mais pequena e afastada da parede, num braço
        c(.05, yt - .12, yt + .12, zt - .2, zt + .2, preto); andar1.add(caixa(.16, .06, .06, preto, XP - .11, Y0 + yt, zt)); andar1.add(caixa(.05, TH + .06, TW + .06, preto, XT + .045, Y0 + yt, zt));
        { // na televisão passa um jogo, a mexer: só se desenha quando se está no bar
            const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; const k = cv.getContext('2d'), tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
            const m = new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }); m.userData.solto = true; const o = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH).rotateY(-Math.PI / 2), m); o.position.set(XT, Y0 + yt, zt); andar1.add(o);
            const J = Array.from({ length: 22 }, (_, i) => ({ x: .12 + (i % 11) / 11 * .76 + (i < 11 ? -.03 : .03), y: .15 + ((i * 7) % 11) / 11 * .7, f: 1 + (i * 13 % 7) / 5, a: i * 1.7, casa: i < 11 }));
            let ult = 0; tvBar = t => { if (t - ult < 80) return; ult = t; const a = 640, b = 360, s9 = t / 1000;
                k.fillStyle = '#2f7d32'; k.fillRect(0, 0, a, b); for (let n = 0; n < 10; n++) { k.fillStyle = n % 2 ? '#2b7430' : '#33873a'; k.fillRect(n * a / 10, 0, a / 10, b); }
                k.strokeStyle = 'rgba(255,255,255,.85)'; k.lineWidth = 3; k.strokeRect(20, 20, a - 40, b - 40); k.beginPath(); k.moveTo(a / 2, 20); k.lineTo(a / 2, b - 20); k.stroke(); k.beginPath(); k.arc(a / 2, b / 2, 46, 0, 7); k.stroke(); k.strokeRect(20, b / 2 - 80, 70, 160); k.strokeRect(a - 90, b / 2 - 80, 70, 160);
                const bx = .5 + .36 * Math.sin(s9 * .37) * Math.cos(s9 * .11), by = .5 + .3 * Math.sin(s9 * .53 + 1);
                J.forEach(p => { const x = p.x + (bx - .5) * .25 + .03 * Math.sin(s9 * p.f + p.a), y = p.y + (by - .5) * .2 + .03 * Math.cos(s9 * p.f * .8 + p.a); k.fillStyle = p.casa ? '#1f3f9e' : '#f28a1d'; k.beginPath(); k.arc(20 + x * (a - 40), 20 + y * (b - 40), 7, 0, 7); k.fill(); k.strokeStyle = '#fff'; k.lineWidth = 1.5; k.stroke(); });
                k.fillStyle = '#fff'; k.beginPath(); k.arc(20 + bx * (a - 40), 20 + by * (b - 40), 4.5, 0, 7); k.fill();
                const mn = 74 + Math.floor(s9 / 60) % 16, sg = Math.floor(s9) % 60; k.fillStyle = 'rgba(9,14,40,.92)'; k.fillRect(18, 16, 250, 40); k.fillStyle = '#c21d27'; k.fillRect(18, 16, 6, 40); k.fillStyle = '#fff'; k.textBaseline = 'middle'; k.textAlign = 'left'; k.font = '24px Gilroy-Bold, Arial'; k.fillText('CANICENSE  2 - 0', 32, 37); k.fillStyle = '#57c2ff'; k.textAlign = 'right'; k.font = '20px Gilroy-Bold, Arial'; k.fillText(mn + ':' + String(sg).padStart(2, '0'), 262, 37); k.fillStyle = '#e01f2b'; k.fillRect(a - 100, 16, 82, 30); k.fillStyle = '#fff'; k.textAlign = 'center'; k.font = '17px Gilroy-Bold, Arial'; k.fillText('DIRETO', a - 59, 32);
                tx.needsUpdate = true; sujo = true; };
            tvBar(1e4);
        }
        // 3: até à parede da porta, o logo do bar sobre o campo do Canicense
        telas.push(quadro(P3[1] - P3[0] - .1, TOPO9 - .05, (P3[0] + P3[1]) / 2 + .04, TOPO9 / 2 + .03, 1500, (k, a, b) => {
            k.fillStyle = '#0f6fa3'; k.fillRect(0, 0, a, b); if (foto.naturalWidth) { const w = foto.naturalWidth, h = w * b / a; k.drawImage(foto, 0, Math.max(0, (foto.naturalHeight - h) / 2), w, Math.min(h, foto.naturalHeight), 0, 0, a, b); } const g = k.createLinearGradient(0, 0, 0, b); g.addColorStop(0, 'rgba(9,40,92,.78)'); g.addColorStop(.55, 'rgba(9,60,120,.62)'); g.addColorStop(1, 'rgba(8,16,48,.88)'); k.fillStyle = g; k.fillRect(0, 0, a, b);
            const poe = (i, x, y, w, h) => { if (!i.naturalWidth) return; const q = Math.min(w / i.naturalWidth, h / i.naturalHeight); k.drawImage(i, x - i.naturalWidth * q / 2, y - i.naturalHeight * q / 2, i.naturalWidth * q, i.naturalHeight * q); }; k.save(); k.shadowColor = 'rgba(0,0,0,.55)'; k.shadowBlur = 30; poe(bar, a * .5, b * .34, a * .72, b * .56); k.restore();
            poe(clube, a * .2, b * .72, 90, b * .15); k.fillStyle = '#fff'; k.textAlign = 'left'; k.textBaseline = 'middle'; k.font = '54px Gilroy-Bold, Arial'; k.fillText('NO CAMPO DO CANICENSE', a * .255, b * .725, a * .66);
        }));
        { // sala completa, para se ver de dentro, a toda a volta: soalho, faixa de mosaico ao balcão, teto com vigas e candeeiros, e a cozinha fechada
            const tabuas = pintar(1024, 1024, (k, a, b) => { let sem = 5; const R = () => (sem = (sem * 16807) % 2147483647) / 2147483647, T = ['#8f5f38', '#9c6b41', '#84552f', '#a5744a', '#93643b']; for (let n = 0; n < 8; n++) { const x = n * a / 8; let y = -R() * 400; while (y < b) { const h = 300 + R() * 330; k.fillStyle = T[Math.floor(R() * 5)]; k.fillRect(x, y, a / 8, h); for (let m = 0; m < 16; m++) { k.fillStyle = `rgba(50,26,10,${.05 + R() * .09})`; k.fillRect(x + R() * a / 8, y, 1 + R() * 3, h); } k.fillStyle = 'rgba(30,15,5,.6)'; k.fillRect(x, y, a / 8, 3); k.fillRect(x, y, 2.5, h); y += h; } } }); tabuas.wrapS = tabuas.wrapT = THREE.RepeatWrapping;
            const mosaico = pintar(512, 512, (k, a, b) => { k.fillStyle = '#eef1f4'; k.fillRect(0, 0, a, b); for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { const x = u * a / 2, y = v * b / 2, q = a / 2; k.save(); k.translate(x + q / 2, y + q / 2); k.fillStyle = '#1d3f8c'; for (let n = 0; n < 4; n++) { k.rotate(Math.PI / 2); k.beginPath(); k.moveTo(0, 0); k.quadraticCurveTo(q * .2, -q * .28, 0, -q * .46); k.quadraticCurveTo(-q * .2, -q * .28, 0, 0); k.fill(); k.beginPath(); k.moveTo(-q / 2, -q / 2); k.lineTo(-q * .2, -q / 2); k.quadraticCurveTo(-q * .24, -q * .24, -q / 2, -q * .2); k.fill(); } k.fillStyle = '#c21d27'; k.beginPath(); k.arc(0, 0, q * .07, 0, 7); k.fill(); k.restore(); k.strokeStyle = 'rgba(70,80,100,.5)'; k.lineWidth = 3; k.strokeRect(x, y, q, q); } }); mosaico.wrapS = mosaico.wrapT = THREE.RepeatWrapping;
            const chaoR = (x1, x2, z1, z2, y, mapa, esc, forca) => { const g = new THREE.PlaneGeometry(x2 - x1, z2 - z1).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let n = 0; n < 4; n++) uv.setXY(n, uv.getX(n) * (x2 - x1) / esc, uv.getY(n) * (z2 - z1) / esc); const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: mapa, roughness: .55, emissive: 0xffffff, emissiveMap: mapa, emissiveIntensity: forca })); o.position.set((x1 + x2) / 2, Y0 + y, (z1 + z2) / 2); o.receiveShadow = true; andar1.add(o); };
            chaoR(-62.7, -55.35, -23.42, -.02, .006, tabuas, 1.5, .34); chaoR(-60.6, -58.95, -18.2, -9.7, .012, mosaico, .9, .3); [[-60.64, -60.6], [-58.95, -58.91]].forEach(([a, b]) => andar1.add(caixa(b - a, .012, 8.5, ouroB, (a + b) / 2, Y0 + .012, -13.95)));
            const tetoB = A(0xefe9dd, .5), neon = new THREE.MeshBasicMaterial({ color: 0xffe6b8 }); andar1.add(caixa(7.3, .04, 23.3, tetoB, -59.05, -.04, -11.7)); for (let z = -22.4; z < -.4; z += 1.85) andar1.add(caixa(7.3, .16, .16, noz, -59.05, -.14, z)); andar1.add(caixa(.05, .03, 22.6, neon, -62.2, -.24, -11.7));
            [[-58.55, -16.1, 0], [-58.55, -12.7, 0], [-58.55, -10.37, 0]].forEach(([x, z, ry]) => { // três lustres suspensos, cada um com quatro focos: os três direitos, ao longo do balcão, entre as vigas
                const g = new THREE.Group(); g.position.set(x, Y0, z); g.rotation.y = ry; [-.42, .42].forEach(d => g.add(tubo(.007, .62, preto, 0, 2.29, d))); g.add(caixa(.07, .05, 1.3, preto, 0, 1.97, 0), caixa(.075, .012, 1.3, ouroB, 0, 1.94, 0), caixa(.12, .025, 1, preto, 0, 2.59, 0));
                [-.51, -.17, .17, .51].forEach(d => g.add(tubo(.012, .09, preto, 0, 1.9, d), tubo(.052, .15, preto, 0, 1.79, d), tubo(.055, .02, ouroB, 0, 1.72, d), tubo(.043, .012, neon, 0, 1.708, d))); g.traverse(o => { o.castShadow = false; }); andar1.add(g);
            });
            [[-57.1, -5.6], [-57.1, -3], [-61.2, -4.3], ...[-19.9, -17.3, -14.7, -12.1].map(z => [-61.85, z]) ].forEach(([x, z]) => andar1.add(tubo(.008, .5, preto, x, -.3, z), tubo(.17, .13, ouroB, x, -.6, z), tubo(.14, .012, neon, x, -.67, z)));
            // cozinha fechada, com passa-pratos para trás do balcão
            const par = A(0xe9e4d8, .34), b4 = (x1, x2, z1, z2, y1, y2, m) => andar1.add(caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, Y0 + (y1 + y2) / 2, (z1 + z2) / 2)); b4(-60.5, -60.4, -23.3, -18.95, 0, 2.6, par); b4(-60.4, -57.4, -19.05, -18.95, 0, 2.6, par); b4(-56.3, -55.35, -19.05, -18.95, 0, 2.6, par); b4(-57.4, -56.3, -19.05, -18.95, 2.1, 2.6, par); b4(-60.52, -60.5, -23.3, -18.93, 0, 2.6, nozE); b4(-60.5, -57.4, -18.95, -18.93, 0, 2.6, nozE); b4(-57.4, -56.3, -18.95, -18.93, 2.1, 2.6, nozE); b4(-56.3, -55.45, -18.95, -18.93, 0, 2.6, nozE); ripa(RIP, true, -60.54, -23.28, -18.95, .03, 2.56); ripa(RIP, false, -18.91, -60.5, -57.42, .03, 2.56); ripa(RIP, false, -18.91, -57.4, -56.3, 2.14, 2.56); [[-57.42, -57.36], [-56.32, -56.26]].forEach(([a, b]) => b4(a, b, -18.97, -18.87, 0, 2.14, nozE)); b4(-57.42, -56.26, -18.97, -18.87, 2.1, 2.16, nozE);
            b4(-60.45, -55.4, -23.3, -23.28, 0, 2.6, par); // parede do fundo do lado da entrada
            // na parede da cozinha, virado para quem entra: o nome do bar em néon
            const sinalB = (w, h, px, fazer, x, y, z, ry) => { const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0xffffff, opacity: 0 }), o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, Y0 + y, z); o.rotation.y = ry; m.userData.solto = true; andar1.add(o); telas.push(() => { m.map?.dispose(); m.map = pintar(px, Math.round(px * h / w), fazer); m.opacity = 1; m.needsUpdate = true; sujo = true; }); };
            const neonT = (k, t, x, y, fonte, cor9, w) => { k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = fonte; k.shadowColor = cor9; for (const q of [46, 24, 10]) { k.shadowBlur = q; k.fillStyle = cor9; k.fillText(t, x, y, w); } k.shadowBlur = 0; k.fillStyle = '#ffffff'; k.fillText(t, x, y, w); };
            const brasaoL = (x, y, z, ry, w = 1.15, im = bar) => sinalB(w, w * 1.2, 640, (k, a, b) => { k.clearRect(0, 0, a, b); if (!im.naturalWidth) return; const g9 = k.createRadialGradient(a / 2, b / 2, a * .12, a / 2, b / 2, a * .5); g9.addColorStop(0, 'rgba(255,226,170,.85)'); g9.addColorStop(.6, 'rgba(255,206,140,.32)'); g9.addColorStop(1, 'rgba(255,200,130,0)'); k.fillStyle = g9; k.fillRect(0, 0, a, b); const h = b * .68, w9 = h * im.naturalWidth / im.naturalHeight, X = (a - w9) / 2, Y = (b - h) / 2; k.shadowColor = '#fff3d2'; for (const q of [60, 30]) { k.shadowBlur = q; k.drawImage(im, X, Y, w9, h); } k.shadowBlur = 0; k.drawImage(im, X, Y, w9, h); }, x, y, z, ry); // o emblema do bar, com luz por trás
            brasaoL(-60.6, 1.6, -21.1, -Math.PI / 2, 1.5); sinalB(2.3, 1.62, 1100, (k, a, b) => { // ao pé do balcão, na parede da cozinha: a ementa como um onze inicial
                k.fillStyle = '#123a24'; k.fillRect(0, 0, a, b); for (let n = 0; n < 8; n++) { k.fillStyle = n % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; k.fillRect(0, b * .16 + n * b * .105, a, b * .105); }
                k.strokeStyle = 'rgba(255,255,255,.55)'; k.lineWidth = 4; k.strokeRect(a * .04, b * .17, a * .92, b * .79); k.beginPath(); k.moveTo(a * .04, b * .565); k.lineTo(a * .96, b * .565); k.stroke(); k.beginPath(); k.arc(a / 2, b * .565, b * .09, 0, 7); k.stroke(); k.strokeRect(a * .3, b * .83, a * .4, b * .13); k.strokeRect(a * .3, b * .17, a * .4, b * .1);
                k.fillStyle = '#c21d27'; k.fillRect(0, 0, a, b * .13); k.fillStyle = '#fff'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = '64px Gilroy-Bold, Arial'; k.fillText('ONZE INICIAL', a / 2, b * .055); k.font = '30px Gilroy-Regular, Arial'; k.fillText('a ementa do Bar do Campo', a / 2, b * .105);
                const J = [[.5, .89, 1, 'Café'], [.14, .72, 2, 'Água'], [.38, .75, 3, 'Galão'], [.62, .75, 4, 'Chá'], [.86, .72, 5, 'Sumos'], [.22, .5, 6, 'Tosta mista'], [.5, .47, 8, 'Bifana'], [.78, .5, 10, 'Prego'], [.16, .27, 7, 'Hambúrguer'], [.5, .24, 9, 'Cerveja'], [.84, .27, 11, 'Pastel de nata']];
                J.forEach(([x, y, n, t]) => { const X = a * x, Y = b * y; k.fillStyle = '#1f3f9e'; k.beginPath(); k.arc(X, Y - 18, 30, 0, 7); k.fill(); k.strokeStyle = '#fff'; k.lineWidth = 4; k.stroke(); k.fillStyle = '#fff'; k.font = '30px Gilroy-Bold, Arial'; k.fillText(n, X, Y - 17); k.font = '30px Gilroy-Bold, Arial'; k.fillStyle = '#ffe9a8'; k.fillText(t.toUpperCase(), X, Y + 34, a * .24); });
            }, -58.95, 1.45, -18.86, 0); brasaoL(-58.1, 1.45, -.13, Math.PI, 1.9, clube); // ao fundo, o emblema do clube; à entrada, o logo do bar
        }
        { // logo à entrada, à direita: a máquina de tabaco
            const x1 = -62.62, x2 = -62.1, z = -21.75, b6 = (a1, a2, y1, y2, z1, z2, m) => andar1.add(caixa(a2 - a1, y2 - y1, z2 - z1, m, (a1 + a2) / 2, Y0 + (y1 + y2) / 2, (z1 + z2) / 2)); b6(x1, x2, .06, 1.86, z - .46, z + .46, A(0x23272f, .3)); b6(x1, x2 - .04, 0, .06, z - .42, z + .42, preto); b6(x2 - .03, x2 - .01, 0, .03, z - .4, z + .4, preto);
            const m = new THREE.MeshBasicMaterial({ color: 0x3a4250 }), o = new THREE.Mesh(new THREE.PlaneGeometry(.86, 1.74).rotateY(Math.PI / 2), m); m.userData.solto = true; o.position.set(x2 + .006, Y0 + .97, z); andar1.add(o);
            telas.push(() => { m.map?.dispose(); m.map = pintar(430, 870, (k, a, b) => { const g = k.createLinearGradient(0, 0, 0, b); g.addColorStop(0, '#39414e'); g.addColorStop(1, '#1c2129'); k.fillStyle = g; k.fillRect(0, 0, a, b); k.fillStyle = '#eef3f7'; k.fillRect(22, 24, a - 44, 92); k.fillStyle = '#1c2129'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = '60px Gilroy-Bold, Arial'; k.fillText('TABACO', a / 2, 73, a - 80);
                k.fillStyle = '#f7f9fb'; k.fillRect(22, 134, a - 44, 400); const C = ['#b5262e', '#e9e6df', '#2c4f8f', '#c9a24a', '#37734f', '#5c5f66', '#8c3b6b']; for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { const X = 38 + x * 60, Y = 148 + y * 96; k.fillStyle = C[(x * 3 + y * 5) % 7]; k.fillRect(X, Y, 50, 74); k.fillStyle = 'rgba(20,20,20,.82)'; k.fillRect(X, Y + 34, 50, 40); k.fillStyle = 'rgba(255,255,255,.55)'; k.fillRect(X + 12, Y + 12, 26, 8); k.fillStyle = '#b9c2cb'; k.fillRect(X + 12, Y + 79, 26, 9); }
                k.fillStyle = '#101319'; k.fillRect(22, 556, 190, 120); k.fillStyle = '#6fe0a0'; k.font = '34px Gilroy-Bold, Arial'; k.fillText('ESCOLHA', 117, 616, 170); k.strokeStyle = '#d22630'; k.lineWidth = 11; k.fillStyle = '#fff'; k.beginPath(); k.arc(320, 616, 52, 0, 7); k.fill(); k.stroke(); k.fillStyle = '#15181e'; k.font = '54px Gilroy-Bold, Arial'; k.fillText('18+', 320, 619, 80); k.fillStyle = '#0c0e12'; k.fillRect(60, 716, a - 120, 96); k.strokeStyle = '#9aa5b0'; k.lineWidth = 5; k.strokeRect(60, 716, a - 120, 96); }); m.color.set(0xffffff); m.needsUpdate = true; sujo = true; });
        }
        { // parede do fundo, toda em ripas, com a porta; e a da janela, por baixo, por cima e entre os vãos
            const b5f = (x1, x2, y1, y2) => andar1.add(caixa(x2 - x1, y2 - y1, .02, nozE, (x1 + x2) / 2, Y0 + (y1 + y2) / 2, -.03)); b5f(-62.64, -62.28, 0, 2.6); b5f(-62.28, -61.12, 2.15, 2.6); b5f(-61.12, -55.42, 0, 2.6); ripa(RIP, false, -.06, -62.62, -62.3, .03, 2.56); ripa(RIP, false, -.06, -62.28, -61.12, 2.18, 2.56); ripa(RIP, false, -.06, -61.1, -55.44, .03, 2.56);
            const yb = -1.95 - Y0, yc = -.62 - Y0, bordas = [-23.3, ...furosBar.flatMap(([z, , w]) => [z - w / 2 - .08, z + w / 2 + .08]), -.1]; const fj = (y1, y2, z1, z2) => { const o = caixa(.012, y2 - y1, z2 - z1, nozE, -62.645, Y0 + (y1 + y2) / 2, (z1 + z2) / 2); o.castShadow = false; tampaBar.add(o); }; fj(0, yb - .05, -23.3, -.1); fj(yc + .05, 2.6, -23.3, -.1); for (let n = 0; n < bordas.length; n += 2) fj(yb - .05, yc + .05, bordas[n], bordas[n + 1]); ripa(RIPJ, true, -62.63, -23.3, -.1, .03, yb - .06); ripa(RIPJ, true, -62.63, -23.3, -.1, yc + .06, 2.56); for (let n = 0; n < bordas.length; n += 2) if (bordas[n + 1] - bordas[n] > .12) ripa(RIPJ, true, -62.63, bordas[n], bordas[n + 1], yb - .06, yc + .06);
            const mR = () => mat(0xffffff, { roughness: .7, emissive: 0x7a4c28, emissiveIntensity: .34 }); [[andar1, RIP], [tampaBar, RIPJ]].forEach(([onde, l]) => { const o = repetir(new THREE.BoxGeometry(1, 1, 1), mR(), l); o.castShadow = false; onde.add(o); });
            // entre as janelas, as camisolas do clube emolduradas, à mesma altura
            const mold = mat(0x1b1e24, { roughness: .45 }), YM = -.75; [['azul-frente', -17.8], ['laranja-frente', -13.5], ['preta-frente', -9.27], ['azul-costas', -6.42]].forEach(([nome, z]) => {
                const m = new THREE.MeshBasicMaterial({ color: 0xf4f3ef }), q = new THREE.Mesh(new THREE.PlaneGeometry(.64, .82).rotateY(Math.PI / 2), m), i = new Image(); m.userData.solto = true;
                i.onload = () => { m.map = pintar(320, 410, (c, a, b) => { c.fillStyle = '#f4f3ef'; c.fillRect(0, 0, a, b); c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 10; c.shadowOffsetY = 5; const h = b - 60, w = h * i.naturalWidth / i.naturalHeight; c.drawImage(i, (a - w) / 2, 30, w, h); }); m.needsUpdate = true; sujo = true; }; i.src = `images/loja/camisola-${nome}.webp`;
                q.position.set(-62.585, YM, z); tampaBar.add(caixa(.04, .92, .74, mold, -62.61, YM, z), q);
            });
        }
        // na parede do fundo, a porta
        const zp = HALL[0] - .04; [[-62.2, -61.2, .02, 2.07, 0x3a62b0, .05], [-62.28, -62.2, .02, 2.15, 0xf4f6f8, .08], [-61.2, -61.12, .02, 2.15, 0xf4f6f8, .08], [-62.28, -61.12, 2.07, 2.15, 0xf4f6f8, .08]].forEach(([x1, x2, y1, y2, cor9, e]) => { const o = caixa(x2 - x1, y2 - y1, e, A(cor9, .3), (x1 + x2) / 2, Y0 + (y1 + y2) / 2, zp); o.castShadow = false; andar1.add(o); }); { const f = new THREE.Group(); ferragens(f, { W: 1, H: 2.05, e: .05, eixo: 'x', vedante: false, dobra: 0 }); f.position.set(-62.2, Y0 + .02, zp); andar1.add(f); }
        const gravar = () => telas.forEach(f => f()), pronto = () => document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(gravar, gravar) : gravar(); let faltam = 3; [foto, bar, clube].forEach(i => { i.onload = i.onerror = () => { if (!--faltam) pronto(); }; }); foto.src = 'images/estadio/vista-aerea.webp'; bar.src = 'images/sponsors/outros/SPORTSBAR_CORES.png'; clube.src = 'images/loja/brasao.webp';
    }
    /* museu: a parede do lado do parque corre para o lado e deixa ver a sala */
    casa.add(museu, tampa);
    comFuros(tampa, -62.8, .2, MUSEU.y + .01, MUSEU.y + PISO - .01, MUSEU.z1, MUSEU.recanto, cal, [8.9, 13.5].map(z => [z, MUSEU.y + 1.6, 2.5, .85]));
    // janelas do piso 1: duas estreitas, duas do museu e duas da sala a seguir
    ESTREITAS.forEach(([z, y, w, h]) => janelaI(casa, -62.9, z, y, w, h, 1));
    { // as duas casas de banho do bilhar, vistas por estas janelas: sanita, lavatório com espelho e porta
        const A = (c, i = .3) => mat(c, { emissive: c, emissiveIntensity: i }), c = (x1, x2, z1, z2, y, h, m) => { const o = caixa(x2 - x1, h, z2 - z1, m, (x1 + x2) / 2, MUSEU.y + y + h / 2, (z1 + z2) / 2); o.castShadow = false; casa.add(o); }, azul = A(0xa9d3ea), claro = A(0xeef2f5), chao = A(0xb9c4cb), louca = A(0xffffff, .35), real9 = A(0x3a62b0), luz = new THREE.MeshBasicMaterial({ color: 0xfff3d8 }), XW = -60.6;
        [[1.85, 3.6], [3.7, 5.2]].forEach(([a, b]) => {
            c(-62.7, XW, a, b, .02, .06, chao); c(-62.7, XW, a, b, PISO - .1, .06, claro); c(-62, -61.3, (a + b) / 2 - .06, (a + b) / 2 + .06, PISO - .13, .03, luz);
            [[a, a + .02], [b - .02, b]].forEach(([u, v]) => { c(-62.7, XW, u, v, .08, 1.5, azul); c(-62.7, XW, u, v, 1.58, PISO - 1.68, claro); }); c(XW - .02, XW, a, b, .08, 1.5, azul); c(XW - .02, XW, a, b, 1.58, PISO - 1.68, claro);
            c(XW - .06, XW - .02, a + .12, a + .92, .08, 2.05, real9); c(XW - .1, XW - .06, a + .8, a + .86, 1.05, .04, louca); // porta
            c(-62.15, -61.75, b - .58, b - .22, .08, .4, louca); c(-62.17, -61.73, b - .22, b - .03, .08, .82, louca); // sanita
            c(-61.4, -60.95, b - .45, b - .02, .85, .13, louca); c(-61.4, -60.95, b - .04, b - .02, 1.2, .7, A(0xd8ecf5, .4)); // lavatório e espelho
        });
    }
    [8.9, 13.5].forEach(z => janelaB(tampa, z, MUSEU.y + 1.6, 2.5, .85, 4, false, true));
    { // recanto do museu: a escada de ferro chega a um patamar, e a porta fica recuada para dentro
        const Y = MUSEU.y, A = MUSEU.recanto, B = MUSEU.z2, XR = MUSEU.xr, r = (x1, x2, z1, z2, y1, y2, m) => casa.add(caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, Y + (y1 + y2) / 2, (z1 + z2) / 2)), ch = mat(0xa39b8c, { roughness: 1 }), luzR = new THREE.MeshBasicMaterial({ color: 0xfff3d8 });
        r(-62.9, XR, A - .08, A + .06, 0, PISO, cal); r(XR - .03, XR + .08, A, B, 0, PISO, cal); r(-62.9, XR, B - .06, B + .02, 0, PISO, cal); r(-62.9, XR, A, B, .03, .11, ch); r(-62.9, XR, A, B, 2.35, 2.42, cal); r(-62.9, -62.69, A, B, 2.3, PISO, cal); r(-62.4, -61.9, (A + B) / 2 - .12, (A + B) / 2 + .12, 2.31, 2.35, luzR);
        const m = (A + B) / 2, xd = -62.02; [[B - .06, -1]].forEach(([z, k]) => { const q = (x1, x2, e1, e2, y1, y2, mm) => r(x1, x2, Math.min(z + k * e1, z + k * e2), Math.max(z + k * e1, z + k * e2), y1, y2, mm); q(xd - .46, xd + .46, 0, .03, .11, 2.12, vao); { const g = new THREE.Group(); g.add(caixa(.91, 2, .06, real, -.455, 1.11, 0), caixa(.9, 1.99, .03, real, -.455, 1.105, .255)); ferragens(g, { W: .91, H: 2, e: .06, eixo: 'x', s: -1, y0: .11, faces: [-1], dobra: 0, ferro: real }); ferragens(g, { W: .9, H: 1.99, e: .03, eixo: 'x', s: -1, y0: .11, dx0: .255, faces: [1], dobra: 1, vedante: false }); juntar(g); /* a mesma folha vista da área técnica, com puxador */ g.position.set(xd + .46, Y, z + k * .08); g.userData.vivo = true; casa.add(g); /* fica fechada: as duas faces da mesma folha não se separam */ } [[xd - .52, xd - .46], [xd + .46, xd + .52]].forEach(([a, b]) => q(a, b, 0, .12, .11, 2.17, cal)); q(xd - .52, xd + .52, 0, .12, 2.12, 2.18, cal); }); // à direita de quem sobe, a porta da área técnica
        // a escada de ferro, do estacionamento até ao patamar
        const ferrugem = mat(0x70777d, { metalness: .1, roughness: .9 }), galva = mat(0x9fabb6, { metalness: .4, roughness: .5 }), X = -63.6, Z0 = B + .05, Z1 = Z0 + PISO / Math.tan(.96), ND = 13, deg = [], alto = PISO, corre = Z1 - Z0, ang = Math.atan2(alto, corre), comp = Math.hypot(alto, corre);
        for (let n = 0; n < ND; n++) for (let k = 0; k < 3; k++) deg.push([X, Y + .07 - (n + .6) * alto / ND, Z0 + n * corre / ND + (k + .5) * .078, [1.2, .025, .036], [0x8f979e, 0x9aa2a9, 0x858d94][(n * 3 + k * 2) % 3]]);
        casa.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .9 }), deg), chapaDiamante(1.3, .08, B - A + .1, X, Y + .07, m)); // degraus e patamar
        { const tg = Math.tan(ang), v = new THREE.Shape([[0, .105], [.15 / tg, .105], [(alto + .255) / tg, -alto], [(alto - .09) / tg, -alto], [0, -.09]].map(q => new THREE.Vector2(...q))); // de perfil: z, altura
            [-.65, .59].forEach(d => { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(v, { depth: .06, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(.06, 0, 0), ferrugem); o.position.set(X + d, Y, Z0); casa.add(o); casa.add(caixa(.06, .195, B - A + .1, ferrugem, X + d + .03, Y + .0075, m)); });
            casa.add(caixa(1.18, .14, .05, ferrugem, X, Y - .04, Z0 - .025), caixa(1.18, .14, .05, ferrugem, X, Y - .04, A - .025)); }
        [1.07, .62].forEach(h => { const P = [[X + .6, Y + h, A - .03], [X - .62, Y + h, A - .03], [X - .62, Y + h, Z0], [X - .62, Y + h - alto, Z1]].map(q => new THREE.Vector3(...q)), c = new THREE.CurvePath(); let u = P[0];
            [1, 2].forEach(n => { const e = P[n].clone().lerp(P[n - 1], .07 / P[n].distanceTo(P[n - 1])), f = P[n].clone().lerp(P[n + 1], .07 / P[n].distanceTo(P[n + 1])); c.add(new THREE.LineCurve3(u, e)); c.add(new THREE.QuadraticBezierCurve3(e, P[n], f)); u = f; }); c.add(new THREE.LineCurve3(u, P[3]));
            const o = new THREE.Mesh(new THREE.TubeGeometry(c, 160, .027, 12), galva); o.castShadow = o.receiveShadow = true; casa.add(o); [[P[0], 0], [P[3], 0]].forEach(([q]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(.0265, 12, 8), galva); b.position.copy(q); casa.add(b); }); }); // corrimão e barra do meio, cada um numa peça só, da parede até ao fundo da escada
        [[X - .6025, A - .0125, 0], [X + .58, A - .03, 0], [X - .62, m, 0], ...[0, 1, 2, 3, 4].map(n => [X - .62, Z0 + corre * n / 4, alto * n / 4])].forEach(([x, z, d]) => casa.add(tubo(.022, .975, galva, x, Y + .5615 - d, z))); // os prumos acabam dentro do corrimão
        [m].forEach(z => { const o = caixa(Math.hypot(1.05, .85), .07, .07, ferrugem, X + .12, Y - .4, z); o.rotation.z = -Math.atan2(.85, 1.05); casa.add(o, caixa(1.25, .07, .07, ferrugem, X, Y - .005, z), caixa(.05, 1, .09, ferrugem, -62.95, Y - .45, z)); }); // sem postes: um só esquadro, a meio do patamar
    }
    {
        const { y, z1, z2 } = MUSEU, cz = (z1 + z2) / 2, L = z2 - z1, aceso = (cor4, i = .35, mais = {}) => mat(cor4, { emissive: cor4, emissiveIntensity: i, ...mais }), q = (w, h, d, m, x, yy, z) => museu.add(caixa(w, h, d, m, x, y + yy, z));
        const azulM = aceso(0x1d2756, .55), brancoM = aceso(0xeef1f6, .3), soalho = aceso(0x9a6b43, .25), ouroM = mat(0xe2b23c, { metalness: .55, roughness: .3, emissive: 0x8a5f10, emissiveIntensity: .7 }), prataM = mat(0xd5dae0, { metalness: .5, roughness: .3, emissive: 0x6a7078, emissiveIntensity: .5 }), luzM = new THREE.MeshBasicMaterial({ color: 0xfff3d8 }), madeiraM = aceso(0x6b4a30, .25);
        q(7.5, .08, L, soalho, -59.1, .05, cz); q(7.5, .06, L, brancoM, -59.1, PISO - .05, cz);
        q(.1, PISO, L, azulM, -55.35, PISO / 2, cz); [z1 + .05, z2 - .05].forEach(z => q(7.5, PISO, .1, brancoM, -59.1, PISO / 2, z));
        for (let z = z1 + .3; z < z2; z += .4) q(7.4, .005, .015, mat(0x6f4a2c), -59.1, .095, z);
        for (let z = z1 + 1.8; z < z2; z += 2.4) z > MUSEU.recanto ? q(3.1, .03, .12, luzM, (MUSEU.xr - 55.87) / 2, PISO - .1, z) : q(5.4, .03, .12, luzM, -59, PISO - .1, z); // a do fundo fica inteira, ao meio do espaço ao lado do recanto
        // metal polido: reflete uma sala com focos e janelas, para as taças parecerem de metal
        const reflexo = (() => { const t = pintar(512, 256, (k, w, h) => {
            const g = k.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8d97ad'); g.addColorStop(.42, '#39435f'); g.addColorStop(.52, '#151a2c'); g.addColorStop(1, '#5a4330'); k.fillStyle = g; k.fillRect(0, 0, w, h);
            [[20, 26, 70, 22], [150, 18, 110, 20], [320, 28, 80, 22], [440, 16, 60, 18]].forEach(q => { k.fillStyle = '#ffffff'; k.fillRect(...q); }); [[70, 74, 26, 66], [214, 66, 16, 80], [380, 76, 34, 58]].forEach(q => { k.fillStyle = '#fff4dc'; k.fillRect(...q); }); [[120, 84, 10, 60], [290, 80, 12, 64], [470, 84, 10, 56]].forEach(q => { k.fillStyle = '#9fd0ff'; k.fillRect(...q); });
        }); t.mapping = THREE.EquirectangularReflectionMapping; const P = new THREE.PMREMGenerator(desenhador), o = P.fromEquirectangular(t).texture; P.dispose(); t.dispose(); return o; })();
        const metalT = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: .16, envMap: reflexo, envMapIntensity: 1.5, side: THREE.DoubleSide }), pedraT = new THREE.MeshStandardMaterial({ color: 0x14161c, metalness: .1, roughness: .22, envMap: reflexo, envMapIntensity: .8 }), cristalT = new THREE.MeshStandardMaterial({ color: 0xbfe4ff, metalness: .1, roughness: .04, envMap: reflexo, envMapIntensity: 1.6, transparent: true, opacity: .5, flatShading: true });
        const METAL = [0xffc94d, 0xe9eef3, 0xd98a4e], lados = movel ? 18 : 28, torneia = (pts, fino = 34) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(v => new THREE.Vector2(...v))).getPoints(fino), lados);
        const asaC = new THREE.CatmullRomCurve3([[0, .92, .29], [0, 1.02, .4], [0, .95, .52], [0, .78, .5], [0, .64, .36], [0, .6, .2]].map(v => new THREE.Vector3(...v))), asaG = new THREE.TubeGeometry(asaC, 18, .021, 7);
        const FORMAS = { // cada peça é feita uma vez e repetida
            A: [torneia([[.17, .16], [.165, .19], [.09, .22], [.045, .28], [.035, .36], [.062, .4], [.045, .44], [.055, .48], [.15, .53], [.24, .63], [.285, .76], [.295, .9], [.31, 1], [.325, 1.03], [.308, 1.03], [.285, .95], [.25, .72], [.02, .56]]), []],
            B: [torneia([[.15, .16], [.14, .19], [.05, .25], [.032, .4], [.036, .5], [.062, .54], [.036, .58], [.09, .64], [.16, .78], [.19, .95], [.235, 1.12], [.222, 1.12], [.16, .86], [.01, .68]]), []],
            tampa: [torneia([[.325, 1.03], [.3, 1.07], [.17, 1.13], [.05, 1.17], [.032, 1.21], [.055, 1.25], [.03, 1.29], [0, 1.3]], 18), []],
            asa: [asaG, []], asa2: [asaG.clone().rotateY(Math.PI), []],
            prato: [new THREE.LatheGeometry([[0, 0], [.27, 0], [.29, .025], [.4, .05], [.42, .045], [.42, .03], [.3, -.012], [0, -.02]].map(v => new THREE.Vector2(...v)), lados + 10).rotateZ(Math.PI / 2 - .16).translate(0, .46, 0), []]
        }, bases = [], bases2 = [], chapas = [], cristais = [];
        const taca = (forma, x, y0, z, h, cor8, tampa8) => {
            bases.push([x, y0 + .05 * h, z, [.42 * h, .1 * h, .42 * h]]); bases2.push([x, y0 + .13 * h, z, [.34 * h, .06 * h, .34 * h]]); chapas.push([x - .212 * h, y0 + .05 * h, z, [.006 * h, .062 * h, .24 * h], METAL[cor8 === 1 ? 1 : 0]]);
            if (forma === 'cristal') { cristais.push([x, y0 + .56 * h, z, h]); return; }
            FORMAS[forma][1].push([x, y0, z, h, METAL[cor8]]); if (forma === 'A') ['asa', 'asa2'].forEach(n => FORMAS[n][1].push([x, y0, z, h, METAL[cor8]])); if (tampa8) FORMAS.tampa[1].push([x, y0, z, h, METAL[cor8]]);
        };
        const porTacas = () => [...Object.values(FORMAS).filter(f => f[1].length).map(([g, l]) => repetir(g, metalT, l)), repetir(new THREE.BoxGeometry(1, 1, 1), pedraT, bases), repetir(new THREE.BoxGeometry(1, 1, 1), pedraT, bases2), repetir(new THREE.BoxGeometry(1, 1, 1), metalT, chapas), repetir(new THREE.CylinderGeometry(.09, .17, .8, 4, 1).rotateY(Math.PI / 4).scale(.7, 1, 1.15), cristalT, cristais)];
        // troféus das modalidades: futebol, padel, bilhar e atletismo, cada um com a sua figura em cima de uma coluna
        const pedras = [], colunasT = [], bolasT = [], raq = [], cabosT = [], tacosT = [], corpoT = [], cabecaT = [];
        const trofeu = (x, y0, z, tipo, cor8, e = 1) => {
            const metal = [0xe2b23c, 0xd5dae0, 0xc98a4a][cor8]; pedras.push([x, y0 + .025 * e, z, [.13 * e, .05 * e, .13 * e], 0x1b1e26]); colunasT.push([x, y0 + .11 * e, z, [e, .12 * e, e], metal]); const Y = y0 + .17 * e;
            if (tipo === 0) bolasT.push([x, Y + .075 * e, z, .08 * e, 0xfafbfc]); // bola de futebol
            else if (tipo === 1) { raq.push([x, Y + .14 * e, z, e, 0x2f8fe0]); cabosT.push([x, Y + .03 * e, z, e, 0x20242c]); bolasT.push([x - .03 * e, Y + .03 * e, z + .07 * e, .025 * e, 0xd8ef3c]); } // raquete e bola de padel
            else if (tipo === 2) { bolasT.push([x, Y + .06 * e, z, .065 * e, [0x15171c, 0xc21d27, 0xf2c21b][cor8]]); [-1, 1].forEach(q8 => tacosT.push([x + .02, Y + .09 * e, z, e, 0xd8b27a, 0, q8 * .6])); } // bola e tacos de bilhar
            else { corpoT.push([x, Y + .12 * e, z, [.034 * e, .1 * e, .034 * e], metal, 0, .3], [x, Y + .04 * e, z - .045 * e, [.02 * e, .1 * e, .02 * e], metal, 0, .9], [x, Y + .035 * e, z + .02 * e, [.02 * e, .1 * e, .02 * e], metal, 0, -.35], [x, Y + .15 * e, z + .065 * e, [.016 * e, .09 * e, .016 * e], metal, 0, 1.2], [x, Y + .14 * e, z - .03 * e, [.016 * e, .09 * e, .016 * e], metal, 0, -1]); cabecaT.push([x, Y + .205 * e, z + .03 * e, .03 * e, metal]); } // corredor
        };
        // a parede do lado do campo: nichos de larguras diferentes, com fundo retroiluminado, prateleiras finas e poucas peças em cada um
        let sementeT = 4711; const sorteT = () => (sementeT = (sementeT * 16807) % 2147483647) / 2147483647;
        const E1 = z1 + 1.75, E2 = z2 - .35, LE = E2 - E1, carvalho = aceso(0xb88a58, .28), fundoE = aceso(0x121a3d, .5), aroE = mat(0x20242c, { roughness: .4, metalness: .5 });
        const claroE = new THREE.MeshBasicMaterial({ map: pintar(64, 128, (k, a, b) => { const g = k.createLinearGradient(0, 0, 0, b); g.addColorStop(0, '#d9efff'); g.addColorStop(.35, '#6fb2e8'); g.addColorStop(1, '#1c3a86'); k.fillStyle = g; k.fillRect(0, 0, a, b); }) });
        q(.06, 2.5, LE + .16, fundoE, -55.44, 1.36, (E1 + E2) / 2); [[2.62, .05], [.1, .05]].forEach(([yy, h]) => q(.46, h, LE + .16, carvalho, -55.64, yy, (E1 + E2) / 2)); [E1 - .08, E2 + .08].forEach(z => q(.46, 2.55, .05, carvalho, -55.64, 1.36, z));
        [[.13, .86, [.2, .46, .74]], [.89, 1.74, [.3, .55, .82]], [1.77, 2.57, [.16, .42, .7]]].forEach(([b1, b2, cortes8], fila) => {
            const hN = b2 - b1; if (fila) q(.42, .03, LE + .1, aroE, -55.65, b1 - .015, (E1 + E2) / 2);
            [0, ...cortes8, 1].forEach((f, n, todos) => {
                if (n === todos.length - 1) return; const za = E1 + f * LE, zb = E1 + todos[n + 1] * LE, w = zb - za, meio = (za + zb) / 2;
                if (n) q(.42, hN, .035, carvalho, -55.65, (b1 + b2) / 2, za);
                if ((n + fila) % 2 === 0) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w - .06, hN - .04).rotateY(-Math.PI / 2), claroE); o.position.set(-55.48, y + (b1 + b2) / 2, meio); museu.add(o); }
                q(.03, .018, w - .12, luzM, -55.8, b2 - .03, meio); // fita de luz em cima de cada nicho
                // cada nicho é arrumado ao acaso: peças de vários tamanhos, umas juntas, outras com espaço, mais à frente ou mais atrás
                let z = za + .1 + sorteT() * .16, ultimo = -1; while (z < zb - .12) {
                    let t = Math.floor(sorteT() * 11); if (t === ultimo) t = (t + 1 + Math.floor(sorteT() * 4)) % 11; ultimo = t; const g9 = .34 + sorteT() * .5, h = hN * g9, cor8 = [0, 0, 0, 1, 1, 2][Math.floor(sorteT() * 6)], dx = (sorteT() - .5) * .16; let meiaL;
                    if (t < 4) { const H8 = Math.min(h, hN * (t ? .84 : .68)); meiaL = H8 * .5; if (z + meiaL * 2 > zb - .05) { z += .1; if (z > zb - .3) break; continue; } taca('A', -55.68 + dx, y + b1, z + meiaL, H8, cor8, !t); }
                    else if (t < 6) { meiaL = h * .26; if (z + meiaL * 2 > zb - .04) break; taca('B', -55.68 + dx, y + b1, z + meiaL, Math.min(h * 1.1, hN * .82), cor8); }
                    else if (t === 6) { const H8 = hN * (.45 + sorteT() * .35); meiaL = H8 * .44; if (z + meiaL * 2 > zb - .04) continue; taca('prato', -55.62, y + b1, z + meiaL, H8, sorteT() < .6 ? 1 : 0); }
                    else if (t === 7) { meiaL = h * .22; if (z + meiaL * 2 > zb - .04) break; taca('cristal', -55.68 + dx, y + b1, z + meiaL, h); }
                    else { const e9 = .95 + sorteT() * 1; meiaL = .1 * e9; if (z + meiaL * 2 > zb - .04) break; trofeu(-55.7 + dx, y + b1, z + meiaL, Math.floor(sorteT() * 4), cor8, Math.min(e9, hN * 2.3)); }
                    z += meiaL * 2 + (sorteT() < .28 ? .2 + sorteT() * .3 : .015 + sorteT() * .09);
                }
            });
        });
        // parede da direita, inteira: o nome do clube e a cruz desenhada em linhas de luz; e o emblema iluminado na parede do recanto, virado para a sala
        {
            const clubeM = new Image(), LW = 4.3, AW = PISO - .1, mW = new THREE.MeshBasicMaterial({ color: 0x1d2756 }), mE = new THREE.MeshBasicMaterial({ color: 0x1d2756 });
            const parW = new THREE.Mesh(new THREE.PlaneGeometry(LW, AW).rotateY(Math.PI), mW), parE = new THREE.Mesh(new THREE.PlaneGeometry(MUSEU.xr + 62.69, AW).rotateY(Math.PI), mE); parW.position.set(-57.6, y + .06 + AW / 2, z2 - .12); parE.position.set((-62.69 + MUSEU.xr) / 2, y + .06 + AW / 2, MUSEU.recanto - .1); museu.add(parW, parE); // o emblema a meio da parede do recanto, por trás das duas taças
            const letrasM = [0, 1].map(n => new THREE.MeshBasicMaterial({ color: n ? 0xffffff : 0x8fa6cf, transparent: true, depthWrite: false, opacity: 0 })); [.1, .112, .124, .136, .148, .16].forEach((d, n) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(LW * .62, AW).rotateY(Math.PI), letrasM[n > 4 ? 1 : 0]); o.position.set(-57.6 + LW * .19, y + .06 + AW / 2, z2 - .12 - d); o.renderOrder = 2 + n; museu.add(o); }); // letras em relevo, a dez centímetros da parede, com a luz por trás
            const escreveM = (c, a, b, cor9, cor10) => { c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = cor9; c.font = `${Math.round(b * .3)}px Gilroy-Bold, Arial`; c.fillText('grc', a * .175, b * .52, a * .4); c.font = `${Math.round(b * .155)}px Gilroy-Regular, Arial`; c.fillText('canicense', a * .18, b * .71, a * .4); c.fillStyle = cor10; c.fillRect(a * .182, b * .79, a * .05, b * .012); c.font = `${Math.round(b * .07)}px Gilroy-Regular, Arial`; c.fillText('desde 1938', a * .245, b * .82); };
            const gravarM = () => {
                const r = (clubeM.naturalWidth || 1) / (clubeM.naturalHeight || 1);
                mW.map = pintar(movel ? 1400 : 2048, Math.round((movel ? 1400 : 2048) * AW / LW), (c, a, b) => { // a cruz do clube, cortada e enorme, em linhas de luz; o nome por baixo, como no site
                    const g = c.createLinearGradient(0, b, a, 0); g.addColorStop(0, '#0a1030'); g.addColorStop(.55, '#15205a'); g.addColorStop(1, '#0f6fa3'); c.fillStyle = g; c.fillRect(0, 0, a, b);
                    const cruz = (R, l) => { c.beginPath(); for (let n = 0; n < 4; n++) { const v = (x, y8) => { const u = n * Math.PI / 2; return [Math.cos(u) * x - Math.sin(u) * y8, Math.sin(u) * x + Math.cos(u) * y8]; }; const p8 = [[l * .5, -l * .5], [R * .62, -l * .5], [R * .8, -l * 1.15], [R, -l * 1.15], [R, l * 1.15], [R * .8, l * 1.15], [R * .62, l * .5], [l * .5, l * .5]]; p8.forEach((q8, m) => c[n || m ? 'lineTo' : 'moveTo'](...v(...q8))); } c.closePath(); };
                    c.save(); c.translate(a * .76, b * .46); c.lineJoin = 'round';
                    for (let n = 0; n < 15; n++) { const f = n / 14, R = b * (.34 + f * .95); cruz(R, b * (.11 + f * .3)); c.strokeStyle = n === 4 ? '#ff4452' : `rgba(${Math.round(150 + 90 * (1 - f))},${Math.round(215 + 30 * (1 - f))},255,${(.85 - f * .74).toFixed(2)})`; c.lineWidth = b * (n === 4 ? .011 : .0055); c.stroke(); }
                    cruz(b * .3, b * .085); c.shadowColor = '#bfe6ff'; c.shadowBlur = b * .07; c.fillStyle = '#ffffff'; c.fill(); c.restore();
                    const s9 = c.createLinearGradient(0, 0, a * .66, 0); s9.addColorStop(0, 'rgba(10,16,48,.95)'); s9.addColorStop(.7, 'rgba(10,16,48,.6)'); s9.addColorStop(1, 'rgba(10,16,48,0)'); c.fillStyle = s9; c.fillRect(0, 0, a * .66, b);
                    c.save(); c.shadowColor = 'rgba(120,205,255,.95)'; c.shadowBlur = b * .07; escreveM(c, a, b, 'rgba(90,170,235,.55)', 'rgba(90,170,235,.55)'); c.restore(); // na parede fica só o halo
                }); mW.color.set(0xffffff); mW.needsUpdate = true;
                { const W9 = movel ? 1400 : 2048, H9 = Math.round(W9 * AW / LW); [['#8fa6cf', '#4f86b8'], ['#ffffff', '#6fd0ff']].forEach(([u, v], n) => { letrasM[n].map = pintar(Math.round(W9 * .62), H9, (c, a, b) => { c.clearRect(0, 0, a, b); escreveM(c, W9, b, u, v); }); letrasM[n].color.set(0xffffff); letrasM[n].opacity = 1; letrasM[n].needsUpdate = true; }); }
                mE.map = pintar(512, Math.round(512 * AW / (MUSEU.xr + 62.69)), (c, a, b) => {
                    c.fillStyle = '#131b42'; c.fillRect(0, 0, a, b); const m = b * .46, g = c.createRadialGradient(a / 2, m, 40, a / 2, m, a * .62); g.addColorStop(0, 'rgba(190,228,255,.95)'); g.addColorStop(.45, 'rgba(90,165,230,.5)'); g.addColorStop(1, 'rgba(19,27,66,0)'); c.fillStyle = g; c.fillRect(0, 0, a, b);
                }); mE.color.set(0xffffff); mE.needsUpdate = true;
                { const hE = AW * .82, wE = hE * r, tx = pintar(512, Math.round(512 / r), (c, a, b) => { c.clearRect(0, 0, a, b); c.drawImage(clubeM, 0, 0, a, b); }); for (let n = 0; n < 7; n++) { const mR = new THREE.MeshBasicMaterial({ map: tx, transparent: true, alphaTest: .4, color: n < 6 ? new THREE.Color(0x46557a).lerp(new THREE.Color(0x9aa8c8), n / 6) : 0xffffff }), o = new THREE.Mesh(new THREE.PlaneGeometry(wE, hE).rotateY(Math.PI), mR); o.position.set((-62.69 + MUSEU.xr) / 2, y + .06 + AW * .5, MUSEU.recanto - .11 - n * .012); o.renderOrder = 3 + n; museu.add(o); } } // o brasão em relevo, grande, a ocupar a parede toda
                sujo = true;
            };
            clubeM.onload = () => (document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(gravarM, gravarM) : gravarM()); clubeM.src = 'images/loja/brasao.webp';
        }
        // parede da esquerda: a porta, encostada à parede do campo, e camisolas emolduradas
        q(1.12, 2.16, .04, brancoM, -56.3, 1.17, z1 + .12); q(1, 2.06, .06, aceso(0x3a62b0, .35), -56.3, 1.12, z1 + .13); q(.16, .05, .06, prataM, -56.68, 1.1, z1 + .18);
        const camisola = new THREE.Shape([[-.2, .42], [-.46, .3], [-.4, .06], [-.27, .12], [-.27, -.42], [.27, -.42], [.27, .12], [.4, .06], [.46, .3], [.2, .42], [.08, .34], [-.08, .34]].map(v => new THREE.Vector2(...v)));
        [-61.6, -60.1, -58.6].forEach((x, n) => {
            q(1.15, 1.25, .05, mat(0x2a2320), x, 1.55, z1 + .12); q(1.03, 1.13, .06, aceso(0xf7f5ee, .4), x, 1.55, z1 + .125);
            const c = new THREE.Mesh(new THREE.ShapeGeometry(camisola), aceso([0x1f4fb0, 0xf28a1d, 0x1d2756][n], .35)); c.position.set(x, y + 1.55, z1 + .17); museu.add(c);
        });
        // mais para trás, junto ao recanto: a Taça da Madeira de 2015/16, num expositor de vidro com a base branca e o brasão à volta
        const vidroM = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: .16, roughness: .1, depthWrite: false }), E9 = 1.25, XF = TACA.x, ZF = TACA.z, baseM = aceso(0xffffff, .42); // as duas taças lado a lado, à frente do recanto
        q(.86 * E9, .86 * E9, .86 * E9, baseM, XF, .09 + .43 * E9, ZF); { const v = new THREE.Mesh(new THREE.BoxGeometry(.84 * E9, 1.02 * E9, .84 * E9), vidroM); v.position.set(XF, y + .09 + 1.37 * E9, ZF); museu.add(v); } // base lisa, sem molduras
        taca('A', XF, y + .09 + .86 * E9, ZF, .74 * E9, 1, true); // a Taça da Madeira é de prata
        /* só a taça de prata, ao meio */
        { // só o brasão, nos quatro lados da base
            const mB = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 }), im = new Image();
            im.onload = () => { mB.map = pintar(512, 512, (c, a, b) => { c.clearRect(0, 0, a, b); const k = Math.min(a / im.naturalWidth, b / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; c.drawImage(im, (a - w) / 2, (b - h) / 2, w, h); }); mB.opacity = 1; mB.needsUpdate = true; sujo = true; }; im.src = 'images/loja/brasao.webp';
            [[XF, .436 * E9, .58 * E9, .09 + .44 * E9]].forEach(([X9, e9, w9, y9]) => [[-1, 0], [0, -1], [0, 1], [1, 0]].forEach(([dx, dz]) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w9, w9).rotateY(Math.atan2(dx, dz)), mB); o.position.set(X9 + dx * e9, y + y9, ZF + dz * e9); museu.add(o); }));
        }
        { // só para quem está lá dentro: a parede das janelas em lâminas de madeira sobre azul escuro, e uma planta entre as janelas
            const gD = new THREE.Group(); gD.userData.vivo = true; gD.visible = false; museu.add(gD); dentroMus = gD;
            const W0 = -62.69, azE = aceso(0x18244f, .12), madL = aceso(0xb98a57, .28), Y1 = .08, Y2 = PISO - .1, ja = [[7.65, 10.15], [12.25, 14.75]], j1 = 1.15, j2 = 2.05, d = (za, zb, ya, yb, xa, xb, m) => { const o = caixa(xb - xa, yb - ya, zb - za, m, (xa + xb) / 2, y + (ya + yb) / 2, (za + zb) / 2); o.userData.vivo = true; gD.add(o); };
            const cz9 = [z1 + .1, ja[0][0] - .04, ja[0][1] + .04, ja[1][0] - .04, ja[1][1] + .04, MUSEU.recanto - .2]; [[0, 1], [2, 3], [4, 5]].forEach(([a, b]) => d(cz9[a], cz9[b], Y1, Y2, W0, W0 + .02, azE)); ja.forEach(([a, b]) => { d(a - .04, b + .04, Y1, j1, W0, W0 + .02, azE); d(a - .04, b + .04, j2, Y2, W0, W0 + .02, azE); });
            for (let z = z1 + .3; z < MUSEU.recanto - .25; z += .26) { const jn = ja.find(([a, b]) => z > a - .06 && z < b + .06); if (jn) { d(z - .03, z + .03, Y1, j1 - .02, W0 + .02, W0 + .055, madL); d(z - .03, z + .03, j2 + .02, Y2, W0 + .02, W0 + .055, madL); } else d(z - .03, z + .03, Y1, Y2, W0 + .02, W0 + .055, madL); } // lâminas espaçadas
            { const zE = (ja[0][1] + ja[1][0]) / 2, o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, alphaTest: .02 })), im = new Image(); o.userData.vivo = true; gD.add(o); im.onload = () => { const h = 1.5, w = h * im.naturalWidth / im.naturalHeight; o.scale.set(1, h, w); o.position.set(W0 + .075, y + 1.5, zE); o.material.map = pintar(700, Math.round(700 * h / w), (c, a, b) => { c.clearRect(0, 0, a, b); c.drawImage(im, 0, 0, a, b); }); o.material.opacity = 1; o.material.needsUpdate = true; sujo = true; }; im.src = 'images/estadio/emblema-antigo.webp';
                const A = .75, B = A * 478 / 564, E = .09; [[-B - E, B + E, A, A + E], [-B - E, B + E, -A - E, -A], [-B - E, -B, -A, A], [B, B + E, -A, A]].forEach(([a, b, c, e]) => d(zE + a, zE + b, 1.5 + c, 1.5 + e, W0 + .03, W0 + .12, madL)); } // o emblema antigo do clube, em grande, entre as duas janelas, com moldura da madeira das lâminas
            const zP = 15.25, xP9 = W0 + .42, vaso = new THREE.Mesh(new THREE.CylinderGeometry(.22, .17, .5, 18), aceso(0xe9e4da, .2)); vaso.position.set(xP9, y + .33, zP); vaso.userData.vivo = true; gD.add(vaso);
            const folhas = [], cs9 = [0x3f7a3a, 0x4f8f45, 0x2f6a34, 0x5c9a4c]; for (let k = 0; k < 14; k++) { const h = .65 + k * .07, a = k * 2.4, rr = .1 + (k % 3) * .07; folhas.push([xP9 + Math.cos(a) * rr, y + h, zP + Math.sin(a) * rr, [.2, .34, .12], cs9[k % 4], a]); } const fM = repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { roughness: .9 }), folhas); fM.userData.vivo = true; const caule = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, 1.2, 6), aceso(0x6b4a2e, .1)); caule.position.set(xP9, y + 1.1, zP); caule.userData.vivo = true; gD.add(fM, caule);
        }
        // duas vitrinas baixas e bancos corridos
        [z1 + 2.2, z1 + 6.1].forEach((z, n) => { q(.75, .85, 2.1, brancoM, -59.4, .5, z); q(.8, .04, 2.15, ouroM, -59.4, .94, z); const v = new THREE.Mesh(new THREE.BoxGeometry(.72, .6, 2.05), vidroM); v.position.set(-59.4, y + 1.26, z); museu.add(v); [-.75, -.25, .25, .75].forEach((d, k) => trofeu(-59.4, y + .96, z + d, (k + n * 2) % 4, k % 3, 1.7)); });
        q(.45, .42, 2, madeiraM, -60.9, .3, z1 + 4.2);
        { const bri = mat(0xffffff, { roughness: .4 }), cilT = new THREE.CylinderGeometry(1, 1, 1, 8);
            museu.add(repetir(new THREE.BoxGeometry(1, 1, 1), bri, pedras), repetir(new THREE.CylinderGeometry(.022, .03, 1, 16), metalT, colunasT), repetir(new THREE.SphereGeometry(1, 18, 12), bri, bolasT), repetir(new THREE.CylinderGeometry(.075, .075, .02, 16).rotateZ(Math.PI / 2).scale(1, 1.2, 1), bri, raq), repetir(new THREE.CylinderGeometry(.013, .013, .09, 6), bri, cabosT), repetir(new THREE.CylinderGeometry(.004, .009, .3, 5), bri, tacosT), repetir(cilT, metalT, corpoT), repetir(new THREE.SphereGeometry(1, 12, 9), metalT, cabecaT)); }
        museu.add(...porTacas());
        // quem está a ver
        boneco(museu, [-56.6, y + .09, z1 + 3.4], 0x2f7fbe, 'observa', { ry: Math.PI / 2, ate: [-56.6, z1 + 5.6, Math.PI / 2], pausa: 6 }); // do outro lado da sala, longe do recanto boneco(museu, [-58.3, y + .09, z1 + 1.7], 0xd8452f, 'observa', { ry: Math.PI / 2, ate: [-58.3, z1 + 6.9, Math.PI / 2], pausa: 4 }); boneco(museu, [-60.9, y + .09, z1 + 4.3], 0xf4f4f2, 'conversa', { ry: Math.PI / 2, assento: .42 });
    }
    /* área técnica, no piso 1, por baixo dos balneários 6 e 7: lobby com o emblema e três espaços em vidro */
    const tecnica = new THREE.Group(), tampaT = new THREE.Group(); casa.add(tecnica, tampaT);
    comFuros(tampaT, -62.8, .2, MUSEU.y + .01, MUSEU.y + PISO - .01, MUSEU.z2, 29.65, cal, [[22, MUSEU.y + 1.6, 2.2, .85], [27.3, MUSEU.y + 1.6, 2.4, .85]]); janelaB(tampaT, 22, MUSEU.y + 1.6, 2.2, .85, 3, false, true); janelaB(tampaT, 27.3, MUSEU.y + 1.6, 2.4, .85, 4, false, true);
    {
        const y = MUSEU.y, z1 = MUSEU.z2 + .03, z2 = 29.65, XF = -59.3, ZL = 20.9, A = (cor4, i = .24, mais = {}) => mat(cor4, { emissive: cor4, emissiveIntensity: i, ...mais }), c = (xa, xb, za, zb, h1, h2, m) => { const o = caixa(xb - xa, h2 - h1, zb - za, m, (xa + xb) / 2, y + (h1 + h2) / 2, (za + zb) / 2); tecnica.add(o); return o; };
        const br = A(0xf3f4f6, .28), az = A(0x1d4f9c, .3), noiteT = A(0x1d2756, .45), chaoT = A(0xb9b4a8, .22), tapete = A(0x24408c, .28), mad = A(0xb98a57, .27), pr = mat(0x15181e), al = A(0xc3cad0, .2, { metalness: .4, roughness: .35 }), ecraT = new THREE.MeshBasicMaterial({ color: 0x3f9fd8 }), luzT = new THREE.MeshBasicMaterial({ color: 0xfff3d8 }), vidT = new THREE.MeshStandardMaterial({ color: 0xbfe3f7, transparent: true, opacity: .17, roughness: .05, depthWrite: false }), verdeT = A(0x4f8a3c, .25), ouroT = A(0xe2b23c, .3, { metalness: .5, roughness: .35 }), prataT = A(0xd5dade, .3, { metalness: .5, roughness: .3 });
        c(-62.85, -55.3, z1, z2, .02, .09, chaoT); c(-62.85, -55.3, z1, z2, PISO - .08, PISO - .02, br); c(-55.4, -55.28, z1, z2, 0, PISO, br); [[z1, z1 + .08], [z2 - .08, z2]].forEach(([a, b]) => c(-62.85, -55.3, a, b, 0, PISO, br));
        /* luzes do teto centradas em cada espaço, sem apanhar as calhas dos vidros: quatro no corredor, uma na sala de reuniões e uma em cada gabinete */
        [[-61, 18.72, .4], [-61, 20.95, .4], [-61, 23.18, .4], [-61, 25.4, .4], [-61.35, 28.1, .3], [-57.5, 19.15, .3], [-57.5, 22.65, .3], [-57.5, 25.55, .3]].forEach(([x, z, m]) => { c(x - m - .04, x + m + .04, z - .64, z + .64, PISO - .105, PISO - .08, al); c(x - m, x + m, z - .6, z + .6, PISO - .12, PISO - .1, luzT); });
        // porta que dá para o recanto da escada de ferro
        { const aroP = A(0xe8eaee, .2), xd = -62.02; c(xd - .55, xd - .47, z1 + .06, z1 + .13, .09, 2.2, aroP); c(xd + .47, xd + .55, z1 + .06, z1 + .13, .09, 2.2, aroP); c(xd - .55, xd + .55, z1 + .06, z1 + .13, 2.13, 2.21, aroP); } // a porta da escada de ferro, vista de dentro: só o aro; a folha é a mesma de fora
        // lobby: parede azul com o emblema grande, balcão e sofás
        c(XF, XF + .12, z1, ZL, 0, PISO, noiteT);
        { const w = ZL - z1 - .1, o = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.5).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1d2756 })), im = new Image(); o.position.set(XF - .012, y + 1.42, (z1 + ZL) / 2); tecnica.add(o);
            const gravar = () => { o.material.map = pintar(880, 660, (k, a, b) => { k.fillStyle = '#1d2756'; k.fillRect(0, 0, a, b); if (im.naturalWidth) { const h = 220, l = h * im.naturalWidth / im.naturalHeight; k.drawImage(im, (a - l) / 2, 78, l, h); } k.fillStyle = '#fff'; k.textBaseline = 'middle'; k.textAlign = 'left'; k.font = '56px Gilroy-Bold, Arial'; const g = k.measureText('grc ').width; k.font = '56px Gilroy-Regular, Arial'; const n = k.measureText('canicense').width, x0 = (a - g - n) / 2; k.fillText('canicense', x0 + g, 340); k.font = '56px Gilroy-Bold, Arial'; k.fillText('grc ', x0, 340); k.textAlign = 'center'; k.font = '24px Gilroy-Regular, Arial'; k.fillStyle = '#9fd8ff'; k.fillText('ÁREA TÉCNICA', a / 2, 388); }); o.material.color.set(0xffffff); o.material.needsUpdate = true; sujo = true; };
            im.onload = () => (document.fonts ? document.fonts.load('40px Gilroy-Bold').then(gravar, gravar) : gravar()); im.src = 'images/loja/brasao.webp'; }
const zs = (z1 + ZL) / 2; c(XF - .72, XF - .18, zs - .95, zs + .95, .09, .42, az); c(XF - .18, XF - .02, zs - .95, zs + .95, .09, .74, az); [-.95, .83].forEach(d => c(XF - .72, XF - .02, zs + d, zs + d + .12, .09, .56, az)); // sofá por baixo do emblema
        const roda8 = (r, h1, h2, m, x, z) => tecnica.add(tubo(r, h2 - h1, m, x, y + (h1 + h2) / 2, z)); roda8(.27, .38, .42, mad, -60.75, zs); roda8(.04, .09, .38, al, -60.75, zs);
        // presidente por trás do emblema, direção em espaço aberto, coordenação e sala de reuniões com vidro do chão ao teto
        const VA = .09, VB8 = PISO - .08, SALAS8 = [[ZL, ZL + 3.55], [ZL + 3.55, ZL + 5.75], [ZL + 5.75, z2 - .08]], preto = A(0x20242c, .2), ripa = A(0x9a6b3f, .3), fundo8 = A(0x4d3522, .25), soalho = A(0xb08458, .26), fosco = new THREE.MeshBasicMaterial({ color: 0xeaf4fb, transparent: true, opacity: .62, depthWrite: false, side: THREE.DoubleSide }), FA = .8, FB = 1.6, led8 = new THREE.MeshBasicMaterial({ color: 0xffe9c4 }), planta8 = [];
        const semSombra = o => { o.castShadow = false; return o; }, cadeira = (x, z, lado, m) => { c(x - .22, x + .22, z - .22, z + .22, .46, .53, m); c(x + lado * .2 - .03, x + lado * .2 + .03, z - .22, z + .22, .53, 1.02, m); roda8(.03, .09, .46, al, x, z); roda8(.2, .09, .12, al, x, z); };
        const mesa8 = (z, dois) => { // secretária: tampo de madeira em pés pretos, ecrã e cadeira
            c(-57.8, -57.05, z - .74, z + .74, .78, .83, mad); [z - .7, z + .65].forEach(q => c(-57.75, -57.1, q, q + .05, .09, .78, preto)); c(-57.78, -57.75, z - .6, z + .6, .42, .74, preto);
            (dois ? [-.31, .31] : [0]).forEach(d => { c(-57.3, -57.27, z + d - .28, z + d + .28, .98, 1.31, pr); c(-57.268, -57.26, z + d - .25, z + d + .25, 1.01, 1.28, ecraT); c(-57.31, -57.25, z + d - .03, z + d + .03, .83, 1, pr); }); cadeira(-56.6, z, 1, pr);
        };
        const planta9 = (x, z) => { roda8(.16, .09, .46, br, x, z); for (let q = 0; q < 9; q++) planta8.push([x + Math.cos(q * 2.4) * .13, y + .62 + q * .06, z + Math.sin(q * 2.4) * .13, [.09, .3, .09], [0x4f8a3c, 0x3f7a34, 0x62a048][q % 3], 0, Math.sin(q * 2.4) * .45, -Math.cos(q * 2.4) * .45]); };
        c(-62.85, -55.4, z1, z2, .09, .1, soalho); for (let z = z1 + .24; z < z2; z += .24) c(-62.85, -55.4, z, z + .012, .1, .102, fundo8); // o mesmo chão em tudo
        SALAS8.forEach(([a, b], n) => {
            // parede do fundo em ripas de madeira, com uma linha de luz em cima
            c(-55.46, -55.4, a, b, .1, VB8, fundo8); for (let z = a + .06; z < b - .06; z += .13) c(-55.52, -55.46, z, z + .075, .1, VB8, ripa); c(-55.62, -55.52, a + .05, b - .05, VB8 - .05, VB8 - .02, led8);
            if (!n) return; // o primeiro espaço é aberto, sem vidro
            const abrir = (x, z, ry, L = .88) => { const g = new THREE.Group(); g.add(semSombra(caixa(.03, VB8 - VA - .02, L, vidT, 0, (VB8 + VA) / 2, L / 2)), semSombra(caixa(.004, FB - FA, L, fosco, -.02, (FA + FB) / 2, L / 2)), caixa(.05, 1.3, .03, preto, -.04, 1.15, L - .08), caixa(.07, 1.3, .03, preto, .03, 1.15, L - .08)); g.position.set(x, y, z); g.rotation.y = ry; tecnica.add(g); };
            if (n === 1) { // coordenação: à frente, dois panos de vidro sem caixilho e a porta, também de vidro, entreaberta
                const p1 = a + .12, p2 = p1 + .9; [[a + .01, p1 - .01], [p2 + .01, b - .01]].forEach(([u, v]) => semSombra(c(XF - .015, XF + .015, u, v, VA, VB8, vidT)));
                [[a + .01, p1 - .01], [p2 + .01, b - .01]].forEach(([u, v]) => semSombra(c(XF - .022, XF - .018, u, v, FA, FB, fosco))); // vidro fosco a meia altura
                abrir(XF, p1, .95); c(XF - .02, XF + .02, a, b, VB8 - .03, VB8, preto); c(XF - .02, XF + .02, p2, b, VA, VA + .025, preto);
                semSombra(c(XF, -55.5, a - .012, a + .012, VA, VB8, vidT)); semSombra(c(XF + .02, -55.5, a - .02, a - .016, FA, FB, fosco)); c(XF - .015, XF + .015, a - .012, a + .012, VA, VB8, preto);
            } else { // sala de reuniões: vai até à parede da frente, com a porta de lado, para o hall
                const d1 = -61.75, d2 = -60.83; [[-62.68, d1 - .01], [d2 + .01, -55.5]].forEach(([u, v]) => semSombra(c(u, v, a - .015, a + .015, VA, VB8, vidT))); [[-62.68, d1 - .01], [d2 + .02, -55.5]].forEach(([u, v]) => semSombra(c(u, v, a - .022, a - .018, FA, FB, fosco)));
                c(-62.68, -55.5, a - .02, a + .02, VB8 - .03, VB8, preto); c(d2, -55.5, a - .02, a + .02, VA, VA + .025, preto); [d1 - .02, d2].forEach(x => c(x, x + .02, a - .02, a + .02, VA, VB8, preto)); abrir(d1, a + .02, .5);
            }
        });
        { // direção, aberta para o hall, com uma secretária; à esquerda, a porta do gabinete que fica por trás do emblema
            const [a, b] = SALAS8[0], m = (a + b) / 2 + .25, d1 = -59.05, d2 = -58.15, md = b - .8; mesa8(md); cadeira(-58.6, md, -1, az);
            c(-55.95, -55.52, a + .2, b - .2, .25, .72, br); c(-55.97, -55.52, a + .18, b - .18, .72, .75, mad);
            const e8 = new THREE.Mesh(new THREE.PlaneGeometry(.95, .95).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 })), i8 = new Image(); e8.position.set(-55.54, y + 1.75, m); tecnica.add(e8);
            i8.onload = () => { const r = i8.naturalWidth / i8.naturalHeight; e8.material.map = pintar(384, 384, (k, w, h) => { k.clearRect(0, 0, w, h); k.drawImage(i8, (w - h * r) / 2, 0, h * r, h); }); e8.material.opacity = 1; e8.material.needsUpdate = true; sujo = true; }; i8.src = 'images/loja/brasao.webp';
            [m - .5, m + .5].forEach((z, q) => roda8(.06, .75, q ? .98 : 1.06, q ? prataT : ouroT, -55.75, z));
            [[XF + .12, d1], [d2, -55.5]].forEach(([u, v]) => { semSombra(c(u, v, ZL - .062, ZL - .038, VA, VB8, vidT)); semSombra(c(u, v, ZL - .034, ZL - .03, FA, FB, fosco)); }); c(XF + .12, -55.5, ZL - .07, ZL - .03, VB8 - .03, VB8, preto); c(d2, -55.5, ZL - .07, ZL - .03, VA, VA + .025, preto); [d1 - .02, d2].forEach(x => c(x, x + .02, ZL - .07, ZL - .03, VA, VB8, preto)); // parede de vidro
            { const po = new THREE.Group(); po.add(semSombra(caixa(.88, VB8 - VA - .02, .03, vidT, .44, (VB8 + VA) / 2, 0)), semSombra(caixa(.88, FB - FA, .004, fosco, .44, (FA + FB) / 2, .02)), caixa(.03, 1.3, .05, preto, .8, 1.15, .035), caixa(.03, 1.3, .05, preto, .8, 1.15, -.035)); po.position.set(d1 + .01, y, ZL - .05); po.rotation.y = .95; tecnica.add(po); }
            // o gabinete por trás do emblema
            const g0 = (z1 + ZL) / 2; c(-55.46, -55.4, z1 + .08, ZL - .1, .1, VB8, fundo8); for (let z = z1 + .14; z < ZL - .2; z += .13) c(-55.52, -55.46, z, z + .075, .1, VB8, ripa); mesa8(g0 - .2); cadeira(-58.5, g0 - .2, -1, az); planta9(-56, z1 + .45);
        }
        { // coordenação: dois ecrãs e o quadro da semana
            const [a, b] = SALAS8[1], m = (a + b) / 2; mesa8(m + .05, 1); cadeira(-58.6, m + .3, -1, az);
            c(-55.56, -55.52, m - .8, m + .8, 1.2, 2.15, br); for (let l = 0; l < 4; l++) for (let d = 0; d < 7; d++) if ((l * 3 + d * 5) % 4) c(-55.575, -55.56, m - .72 + d * .21, m - .56 + d * .21, 1.28 + l * .21, 1.43 + l * .21, [az, A(0x6fb4e6, .3), A(0xffd23f, .3), verdeT][(l + d * 2) % 4]);
            c(-55.9, -55.52, a + .2, b - .2, .09, .8, br);
        }
        { // sala de reuniões: mesa comprida para oito, ecrã na parede e dois candeeiros por cima
            const [a, b] = SALAS8[2], m = (a + b) / 2 + .1; c(-61.1, -56.5, m - .48, m + .48, .75, .8, mad); [-60.5, -58.8, -57.1].forEach(x => c(x - .05, x + .05, m - .3, m + .3, .09, .75, preto));
            [-60.6, -59.7, -58.8, -57.9, -57].forEach((x, q) => [-1, 1].forEach(k => { c(x - .22, x + .22, m + k * .74 - .2, m + k * .74 + .2, .46, .53, q % 2 ? pr : az); c(x - .22, x + .22, m + k * .93 - .03, m + k * .93 + .03, .53, 1.02, q % 2 ? pr : az); roda8(.03, .09, .46, al, x, m + k * .74); c(x - .13, x + .13, m + k * .28 - .09, m + k * .28 + .09, .8, .805, br); }));
            c(-55.56, -55.5, m - .78, m + .78, 1.2, 2.12, pr); c(-55.568, -55.56, m - .74, m + .74, 1.24, 2.08, ecraT);
            [-60.3, -58.8, -57.3].forEach(x => { roda8(.2, 1.95, 2.1, preto, x, m); roda8(.16, 1.94, 1.952, led8, x, m); roda8(.01, 2.1, VB8, preto, x, m); });
            // parede da direita, inteira: a vista aérea do estádio com o emblema do clube
            const LP = 7.1, AP = VB8 - .1, mP = new THREE.MeshBasicMaterial({ color: 0x1d2756 }), oP = new THREE.Mesh(new THREE.PlaneGeometry(LP, AP).rotateY(Math.PI), mP), foto = new Image(), emb = new Image(); oP.position.set(-59.1, y + .1 + AP / 2, b - .02); tecnica.add(oP);
            const gravarP = () => { if (!foto.naturalWidth || !emb.naturalWidth) return; const WP = movel ? 1280 : 2048; mP.map = pintar(WP, Math.round(WP * AP / LP), (k, w, h) => {
                const fw = foto.naturalWidth, fh = fw * h / w; k.imageSmoothingQuality = 'high'; k.drawImage(foto, 0, limita(foto.naturalHeight * .52 - fh / 2, 0, foto.naturalHeight - fh), fw, fh, 0, 0, w, h);
                const g = k.createLinearGradient(0, 0, w * .46, 0); g.addColorStop(0, 'rgba(12,18,52,.94)'); g.addColorStop(.6, 'rgba(12,18,52,.6)'); g.addColorStop(1, 'rgba(12,18,52,0)'); k.fillStyle = g; k.fillRect(0, 0, w * .46, h);
                const H = h * .5, L = H * emb.naturalWidth / emb.naturalHeight, x = w * .16, q = Math.round(h * .105); k.drawImage(emb, x - L / 2, h * .16, L, H);
                k.fillStyle = '#ffffff'; k.textBaseline = 'middle'; k.textAlign = 'left'; k.font = `${q}px Gilroy-Bold, Arial`; const g9 = k.measureText('grc ').width; k.font = `${q}px Gilroy-Regular, Arial`; const x0 = x - (g9 + k.measureText('canicense').width) / 2; k.fillText('canicense', x0 + g9, h * .79); k.font = `${q}px Gilroy-Bold, Arial`; k.fillText('grc ', x0, h * .79);
            }); mP.color.set(0xffffff); mP.needsUpdate = true; sujo = true; };
            foto.onload = emb.onload = () => document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(gravarP, gravarP) : gravarP(); foto.src = 'images/estadio/vista-aerea.webp'; emb.src = 'images/loja/brasao.webp';
        }
        planta9(-60.6, z1 + .5); // no lugar onde estava o sofá
        tecnica.add(repetir(new THREE.SphereGeometry(1, 6, 5), mat(0xffffff, { roughness: .9 }), planta8));
        // quem lá está: o presidente, um diretor, quem coordena e uma pessoa no lobby
        [[-1.9, 0x1d2756], [2.75, 0x2f7fbe], [4.7, 0xd8452f]].forEach(([d, c2]) => boneco(tecnica, [-56.62, y + .1, ZL + d], c2, 'escreve', { ry: -Math.PI / 2, assento: .44 })); boneco(tecnica, [-61.4, y + .09, ZL - .4], 0xf4f4f2, 'observa', { ry: Math.PI / 2, ate: [-61.2, ZL + 4.9, Math.PI / 2], pausa: 4 });
    }
    /* cozinha de convívio, ao nível do estacionamento: a parede do parque também corre para o lado */
    const cozinha = new THREE.Group(), tampaC = new THREE.Group();
    casa.add(cozinha, tampaC);
    { const F = [[COZ.porta, BAIXO + 1.06, 1, 2.12]]; comFuros(tampaC, -62.8, .2, BAIXO + .01, BAIXO + PISO - .01, COZ.z1, COZ.z2, cal, F); comFuros(tampaC, -62.853, .1, BAIXO - .005, BAIXO + 1.245, COZ.z1, COZ.z2, claraAzul, F); portaAzul(tampaC, COZ.porta, 6); }
    {
        const A = (cor4, i = .22, mais = {}) => mat(cor4, { emissive: cor4, emissiveIntensity: i, ...mais }), c = (x1, x2, z1, z2, y, h, m) => cozinha.add(caixa(x2 - x1, h, z2 - z1, m, (x1 + x2) / 2, BAIXO + y + h / 2, (z1 + z2) / 2)), cil = (r, h, m, x, y, z) => cozinha.add(tubo(r, h, m, x, BAIXO + y + h / 2, z));
        const { z1, z2 } = COZ, branco5 = A(0xf1efe8, .28), azul5 = A(0x8ecbe8, .25), mosaico = A(0xb9794f, .2), junta5 = mat(0x8d5a3a), tijolo5 = A(0xa5563a, .22), tijolo6 = A(0x8c4630, .22), pedra5 = A(0x4a4e55, .25), inox5 = A(0xbcc5cc, .2, { metalness: .4, roughness: .35 }), pinho = A(0xc08a4e, .25), pinho2 = A(0x9c6a38, .25), brasa = new THREE.MeshBasicMaterial({ color: 0xff6a1f }), negro = mat(0x17181b), luz5 = new THREE.MeshBasicMaterial({ color: 0xfff3d8 });
        c(-62.85, -55.3, z1, z2, .02, .07, mosaico); for (let z = z1 + .6; z < z2; z += .8) c(-62.8, -55.3, z, z + .02, .09, .004, junta5); for (let x = -62.4; x < -55.4; x += .8) c(x, x + .02, z1, z2, .09, .004, junta5);
        c(-62.85, -55.3, z1, z2, PISO - .08, .06, branco5); c(-55.4, -55.28, z1, z2, 0, PISO, branco5); c(-62.85, -55.3, z1, z1 + .1, 0, PISO, branco5); c(-62.85, -55.3, z2 - .1, z2, 0, PISO, branco5);
        c(-55.43, -55.39, z1, z2, .09, 1.25, azul5); c(-62.85, -55.3, z2 - .13, z2 - .09, .09, 1.25, azul5); c(-62.85, -55.3, z1 + .09, z1 + .13, .09, 1.25, azul5);
        [18.5, 22.1, 26.4].forEach(z => c(-60.6, -58, z - .06, z + .06, PISO - .12, .04, luz5));
        // à esquerda, no canto: casa de banho encostada à parede do estacionamento, com a porta virada para o lado do campo
        const ZC = 17.3, XC = -60.5, loica = A(0xffffff, .3, { roughness: .3 }), azulejo5 = A(0xbfe0ee, .25);
        c(-62.85, XC, ZC - .12, ZC, 0, PISO - .08, branco5); c(XC - .12, XC, z1, 15.45, 0, PISO - .08, branco5); c(XC - .12, XC, 16.4, ZC, 0, PISO - .08, branco5); c(XC - .12, XC, 15.45, 16.4, 2.1, PISO - 2.18, branco5);
        c(-62.85, XC - .12, ZC - .15, ZC - .12, .09, 1.3, azulejo5); c(XC - .15, XC - .12, z1, 15.45, .09, 1.3, azulejo5); c(XC - .15, XC - .12, 16.4, ZC - .12, .09, 1.3, azulejo5); c(-62.85, XC, ZC, ZC + .04, .09, 1.25, azul5);
        c(XC - .1, XC - .04, 15.47, 16.38, .09, 2, A(0x3a62b0, .3)); { const f = new THREE.Group(); ferragens(f, { W: .91, H: 2, e: .06, dobra: 1 }); f.position.set(XC - .07, BAIXO + .09, 15.47); cozinha.add(f); } /* ferragens dos dois lados */
        c(-62.2, -61.55, z1 + .5, z1 + .95, .09, .42, loica); c(-62.2, -61.6, z1 + .12, z1 + .34, .4, .5, loica); // sanita
        c(-61.9, -61.2, ZC - .62, ZC - .16, .85, .12, loica); cil(.14, .02, inox5, -61.55, .97, ZC - .4); c(-61.85, -61.25, ZC - .16, ZC - .14, 1.35, .6, A(0xbfe3f2, .3, { roughness: .15 })); // lavatório e espelho
        { // na parede da casa de banho, do lado da sala: quadro com o emblema antigo do clube
            const r8 = 478 / 564, H8 = 1.2, X8 = -61.68, Y8 = 1.72, i8 = new Image(), m8 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, emissive: 0xffffff, emissiveIntensity: .25 }), o8 = new THREE.Mesh(new THREE.PlaneGeometry(H8 * r8, H8), m8); m8.userData.solto = true;
            c(X8 - H8 * r8 / 2 - .07, X8 + H8 * r8 / 2 + .07, ZC + .04, ZC + .09, Y8 - H8 / 2 - .07, H8 + .14, pinho2); o8.position.set(X8, BAIXO + Y8, ZC + .096); cozinha.add(o8);
            i8.onload = () => { m8.map = m8.emissiveMap = pintar(508, 600, (k, a, b) => { k.fillStyle = '#fff'; k.fillRect(0, 0, a, b); k.drawImage(i8, 0, 0, a, b); }); m8.needsUpdate = true; sujo = true; }; i8.src = 'images/estadio/emblema-antigo.webp';
        }
        // à direita, ao canto: churrasqueira de tijolo, com brasas, grelhas e chaminé
        const g1 = 25.5, g2 = z2 - .15, gx = -56.75;
        c(gx, -55.4, g1, g2, .09, .62, tijolo5); c(gx, -55.4, g1, g2, .71, .1, pedra5); const gm = g1 + (g2 - g1 - .2) / 2; c(gx + .12, -55.45, gm + .2, g2 - .2, .8, .05, brasa); // o churrasco fica junto à parede
        for (let z = g1; z <= g2; z += (g2 - g1 - .2) / 2) c(gx, -55.4, z, z + .2, .8, .65, tijolo6);
        for (let z = gm + .3; z < g2 - .2; z += .1) c(gx + .05, -55.5, z, z + .018, 1.02, .02, inox5);
        c(gx - .06, -55.4, g1 - .05, g2 + .05, 1.45, .12, pedra5);
        { const f = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [1.35, 0], [1.35, 1.22], [.75, 1.22]].map(q => new THREE.Vector2(...q))), { depth: g2 - g1, bevelEnabled: false }), tijolo5); f.position.set(gx, BAIXO + 1.57, g1); cozinha.add(f); }
        for (let i = 0; i < 5; i++) { const z = gm + .38 + i * .3; c(gx + .25 + (i % 2) * .35, gx + .55 + (i % 2) * .35, z - .09, z + .09, 1.04, .07, A([0x8a3f22, 0xb4642f, 0x74301c][i % 3], .3)); }
        cozinha.add(Object.assign(new THREE.PointLight(0xff8a3c, 9, 7), {})); cozinha.children.at(-1).position.set(-57.2, BAIXO + 1.35, 28.2);
        { // o segundo vão, com a mesma base e a mesma talha, tem um fogão de duas bocas
            const m5 = (g1 + .2 + gm) / 2; c(gx + .1, -55.6, m5 - .62, m5 + .62, .81, .14, inox5); c(gx + .08, gx + .1, m5 - .6, m5 + .6, .83, .1, negro);
            [-.31, .31].forEach((d, n) => { const X = -56.15, Z = m5 + d; cil(.2, .02, negro, X, .95, Z); cil(.12, .02, new THREE.MeshBasicMaterial({ color: 0x4fa8ff }), X, .97, Z); c(X - .25, X + .25, Z - .015, Z + .015, 1, .025, negro); c(X - .015, X + .015, Z - .25, Z + .25, 1, .025, negro); cil(n ? .17 : .2, n ? .16 : .26, inox5, X, 1.025, Z); cil(.03, .03, inox5, gx + .07, .86, Z); });
        }
        { // logo a seguir, outro frigorífico
            const a = g1 - .9, b = g1 - .08, F5 = A(0xe9edf0, .28, { roughness: .35 }); c(-56.15, -55.42, a, b, .12, 1.85, F5); c(-56.17, -56.15, a + .01, b - .01, 1.3, .015, negro); c(-56.2, -56.15, b - .12, b - .08, 1.4, .4, inox5); c(-56.2, -56.15, b - .12, b - .08, .72, .5, inox5); c(-56.1, -55.45, a + .05, b - .05, .09, .04, negro);
        }
        // ilha à frente do churrasco
        c(-59.3, -58.2, 24.7, 27.6, .09, .85, branco5); c(-59.42, -58.08, 24.55, 27.75, .94, .08, pedra5);
        c(-59, -58.5, 25.4, 26.1, 1.02, .04, pinho); [25.55, 25.75, 25.95].forEach(z => c(-58.9, -58.6, z - .06, z + .06, 1.06, .06, A(0xa8452e, .3))); cil(.2, .12, A(0x4f8f3c, .3), -58.75, 1.02, 26.9);
        // bancada na parede da direita, com a pia da loiça, a dobrar para a parede do estacionamento
        const ZB = z2 - .13, VB = 26.7;
        c(-62.7, -57.3, ZB - .62, ZB, .09, .85, branco5); c(-62.72, -57.25, ZB - .67, ZB, .94, .06, pedra5);
        c(-62.7, -62.05, VB, ZB - .62, .09, .85, branco5); c(-62.72, -62, VB - .05, ZB - .6, .94, .06, pedra5);
        c(-60.6, -59.2, ZB - .56, ZB - .1, 1, .025, inox5); [-60.25, -59.6].forEach(x => c(x - .24, x + .24, ZB - .5, ZB - .16, 1.02, .01, A(0x7f898f, .2))); cil(.02, .34, inox5, -59.93, 1, ZB - .1); c(-59.95, -59.91, ZB - .32, ZB - .1, 1.32, .03, inox5); // pia e torneira
        [0, .09, .18, .27].forEach(d => cil(.11, .012, loica, -58.75 + d * .4, 1.02 + d * .2, ZB - .34)); c(-61.9, -61.3, ZB - .5, ZB - .15, 1, .22, inox5); // loiça e micro-ondas
        c(-62.2, -57.6, ZB - .36, ZB, 1.75, .6, A(0xe4e0d4, .25)); // armários
        { // a seguir ao balcão, o frigorífico, virado para dentro; logo depois, a porta
            const b = VB - .1, a = b - .78; c(-62.66, -61.94, a, b, .12, 1.82, A(0xe9edf0, .28, { roughness: .35 })); c(-61.945, -61.925, a + .01, b - .01, 1.28, .015, negro); c(-61.93, -61.88, a + .07, a + .11, 1.38, .4, inox5); c(-61.93, -61.88, a + .07, a + .11, .7, .5, inox5); c(-62.6, -62, a + .05, b - .05, .09, .04, negro);
            c(-62.69, -62.66, a + .12, b - .12, .2, .4, mat(0x3a3f45)); // a grelha do motor, nas costas
        }
        { const gD = new THREE.Group(); gD.userData.vivo = true; gD.visible = false; cozinha.add(gD); dentroCoz = gD; const cD = (x1, x2, z1, z2, y, h, m) => { const o = caixa(x2 - x1, h, z2 - z1, m, (x1 + x2) / 2, BAIXO + y + h / 2, (z1 + z2) / 2); o.userData.vivo = true; gD.add(o); }; cD(-62.69, -62.65, ZC, COZ.porta - .6, .09, 1.25, azul5); cD(-62.69, -62.65, COZ.porta + .6, z2 - .13, .09, 1.25, azul5); cD(-62.69, -62.655, ZC, COZ.porta - .6, 1.34, PISO - 1.44, branco5); cD(-62.69, -62.655, COZ.porta + .6, z2 - .13, 1.34, PISO - 1.44, branco5); cD(-62.69, -62.655, COZ.porta - .6, COZ.porta + .6, 2.22, PISO - 2.32, branco5); } // por cima da faixa azul, branco
        { const n0 = cozinha.children.length, aroC = A(0x3a62b0, .3), cA = (x1, x2, z1, z2, y, h) => { const o = caixa(x2 - x1, h, z2 - z1, aroC, (x1 + x2) / 2, BAIXO + y + h / 2, (z1 + z2) / 2); cozinha.add(o); }; [-.525, .525].forEach(d => cA(-62.97, -62.63, COZ.porta + d - .025, COZ.porta + d + .025, .03, 2.12)); cA(-62.97, -62.63, COZ.porta - .55, COZ.porta + .55, 2.12, .05); marcaAro(6, cozinha, n0); } // aro da porta, à vista por fora e por dentro /* o aro e a faixa azul do lado do parque só se veem lá dentro */ c(XC, XC + .04, z1 + .13, 15.4, .09, 1.25, azul5); c(XC, XC + .04, 16.45, ZC, .09, 1.25, azul5); /* faixa azul clara na parede da casa de banho, dos dois lados da porta */ [15.395, 16.405].forEach(z => c(XC - .14, XC + .05, z - .025, z + .025, 0, 2.12, A(0x3a62b0, .3))); c(XC - .14, XC + .05, 15.37, 16.43, 2.1, .05, A(0x3a62b0, .3)); /* aro da porta da casa de banho */ // um pouco para dentro do vão, para não piscar com a parede c(-62.85, -62.7, COZ.porta - .6, COZ.porta + .6, 2.15, .1, A(0x3a62b0, .3)); // aro da porta
        { // ao lado do frigorífico, a máquina de imperial: móvel, coluna com duas torneiras, pingadeira e copos
            const a = g1 - 1.72, b = g1 - .98, m = (a + b) / 2, X = -55.8, cromado = A(0xdfe5ea, .3, { metalness: .6, roughness: .2 }), cerveja = A(0xf0b429, .45), espuma = A(0xfffaf0, .4);
            c(-56.15, -55.42, a, b, .09, .86, A(0x2a2d33, .2)); c(-56.19, -55.42, a - .02, b + .02, .95, .05, inox5); c(-56.17, -56.15, a + .05, b - .05, .2, .62, inox5); c(-56.12, -55.82, m - .2, m + .2, 1, .025, negro);
            cil(.05, .42, cromado, X + .06, 1, m); c(X - .02, X + .14, m - .24, m + .24, 1.4, .13, cromado); c(X - .03, X - .02, m - .2, m + .2, 1.42, .09, new THREE.MeshBasicMaterial({ color: 0xe23b2e }));
            [-.13, .13].forEach(d => { cil(.016, .1, cromado, X - .07, 1.32, m + d); c(X - .09, X, m + d - .012, m + d + .012, 1.41, .024, cromado); cil(.018, .13, negro, X - .07, 1.44, m + d); });
            cil(.04, .13, cerveja, X - .07, 1.03, m + .13); cil(.042, .035, espuma, X - .07, 1.16, m + .13); [[-.28, .12], [-.28, .02], [.29, .1], [.29, 0]].forEach(([d, e]) => cil(.036, .15, A(0xd8eef8, .3), X + e, 1, m + d));
        }
        { // mesão corrido junto à parede do parque, da casa de banho até à porta
            const a = ZC + .55, b = COZ.porta - 1.2, X = -61.72; c(X - .42, X + .42, a, b, .78, .07, pinho); [a + .3, (a + b) / 2 - .05, b - .4].forEach(z => c(X - .34, X + .34, z, z + .1, .09, .7, pinho2));
            [-.78, .78].forEach(d => { c(X + d - .15, X + d + .15, a + .1, b - .1, .48, .05, pinho); [a + .35, (a + b) / 2 - .04, b - .45].forEach(z => c(X + d - .12, X + d + .12, z, z + .08, .09, .4, pinho2)); });
            for (let z = a + .5, n = 0; z < b - .3; z += .75, n++) [-1, 1].forEach(k => { cil(.13, .015, branco5, X + k * .24, .85, z); if ((n + (k > 0)) % 2) cil(.035, .22, A([0x2f6b3c, 0x8a4a20, 0xd9b23c][n % 3], .3), X + k * .05, .85, z + .24); });
        }
        // mesas para o convívio
        [16.6, 19.4, 22.2].forEach(z => { c(-59.7, -56.6, z - .42, z + .42, .78, .07, pinho); [-59.3, -57.1].forEach(x => c(x, x + .1, z - .34, z + .34, .09, .7, pinho2)); [-.78, .78].forEach(d => { c(-59.6, -56.7, z + d - .15, z + d + .15, .48, .05, pinho); [-59.3, -57.1].forEach(x => c(x, x + .08, z + d - .12, z + d + .12, .09, .4, pinho2)); }); [-59, -58.1, -57.2].forEach((x, i) => { cil(.13, .015, branco5, x, .85, z + (i % 2 ? .2 : -.2)); cil(.035, .22, A([0x2f6b3c, 0x8a4a20, 0xd9b23c][i], .3), x + .3, .85, z); }); });
        const Yc = BAIXO + .09; boneco(cozinha, [-57.5, Yc, 28.25], 0xf4f4f2, 'grelha', { ry: Math.PI / 2, ate: [-57.5, 26.5, Math.PI / 2], pausa: 5 }); boneco(cozinha, [-59.93, Yc, 28.3], 0x1f4fb0, 'lava'); boneco(cozinha, [-61.65, Yc, 27.5], 0x1d2756, 'cozinha', { ry: -Math.PI / 2 });
        boneco(cozinha, [-58.6, Yc, 20.18], 0xd8452f, 'conversa', { ry: Math.PI, assento: .44 }); boneco(cozinha, [-57.9, Yc, 15.82], 0x1d4f9c, 'bebe', { assento: .44, tem: 'copo' });
        boneco(cozinha, [-60.94, Yc, 20.6], 0xf2c21b, 'conversa', { ry: -Math.PI / 2, assento: .44 }); boneco(cozinha, [-60.94, Yc, 21.5], 0xf4f4f2, 'bebe', { ry: -Math.PI / 2, assento: .44, tem: 'copo' }); boneco(cozinha, [-57.7, Yc, 21.42], 0x2f7fbe, 'bebe', { assento: .44, tem: 'copo' });
    }
    { // escada de ferro por fora, do estacionamento ao bar
        const ferrugem = mat(0x70777d, { metalness: .1, roughness: .9 }), galva = mat(0x8f969c, { metalness: .1, roughness: .55 }) /* cinzento: branca é só a varanda */, sobeE = PISO * 2, z0 = -19.95, compE = 6.34, deg = []; // começa depois da saída do bar, por isso é mais curta e inclinada
        const PATAMAR = 1.3, LANCO = (compE - PATAMAR) / 2, ND = 13, meia = sobeE / 2;
        [0, 1].forEach(l2 => { // dois lanços com um patamar a meio; cada degrau são três barras, com vãos
            const zi = z0 - l2 * (LANCO + PATAMAR), yi = BAIXO + l2 * meia;
            const Zt = zi - LANCO, Yt = yi + meia, tg = meia / LANCO, Q = meia - .1; // iguais aos da escada da área técnica: três barras por degrau, metidas entre duas chapas
            for (let n = 0; n < ND; n++) for (let k = 0; k < 3; k++) deg.push([-63.655, Yt - .03 - (n + .6) * meia / ND, Zt + n * LANCO / ND + (k + .5) * .078, [1.36, .025, .036], [0x8f979e, 0x9aa2a9, 0x858d94][(n * 3 + k * 2) % 3]]);
            const v = new THREE.Shape([[0, .105], [.15 / tg, .105], [(Q + .255) / tg, -Q], [(Q - .09) / tg, -Q], [0, -.09]].map(q => new THREE.Vector2(...q)));
            [-64.39, -62.98 /* fica a 2 cm da parede */].forEach(x => { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(v, { depth: .06, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(.06, 0, 0), ferrugem); o.position.set(x, Yt - .1, Zt); casa.add(o); });
            for (let i = 0; i <= 3; i++) { const b = i < 3 ? .14 : 0; casa.add(tubo(.03, 1.05 - b, galva, -64.36, yi + meia * i / 3 + (1.05 + b) / 2, zi - LANCO * i / 3)); } // assentes em cima da chapa, todos na mesma linha
        });
        casa.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .9 }), deg));
        { // corrimão numa só peça: sobe a escada, vira na esquina e segue à volta da esplanada até ao muro do jardim
            const X = -64.36, ZV = -27.74, XF = ESP.x + .2, zf = zMuro(XF) + .16, topo8 = BAIXO + sobeE, sobe8r = [[X, z0, BAIXO], [X, z0 - LANCO, BAIXO + meia], [X, z0 - LANCO - PATAMAR, BAIXO + meia], [X, z0 - compE, topo8], [X, ZV, topo8]], volta8 = [[X, ZV, topo8], [XF, ZV, topo8], [XF, zf, topo8]];
            const barra = (pts, h, e, m = ferro) => casa.add((m === galva ? dobrado : canos)(pts.map(([x, z, y]) => [x, y + h, z]), e / 2 + .003, m));
            barra(sobe8r, 1.06, .069, galva); barra(volta8, 1.06, .07); barra(sobe8r, .55, .04, galva); [.78, .5, .22].forEach(h => barra(volta8, h, .04));
            const poste8 = (x, z) => casa.add(tubo(.034, 1.06, ferro, x, topo8 + .52, z)); for (let k = 0; k <= 7; k++) poste8(mistura(X, XF, k / 7), ZV); { const n8 = Math.round((ZV - zf) / 1.8); for (let k = 1; k <= n8; k++) poste8(XF, mistura(ZV, zf + .04, k / n8)); }
        }
        { // patamar do meio
            const zp = z0 - LANCO - PATAMAR / 2, yp = BAIXO + meia;
            casa.add(chapaDiamante(1.47, .06, PATAMAR, -63.655, yp - .02, zp), caixa(.06, .16, PATAMAR, ferrugem, -64.36, yp - .12, zp));
            [-1, 1].forEach(k => { const z = zp + k * (PATAMAR / 2 - .1), o = caixa(Math.hypot(1.2, .7), .07, .07, ferrugem, -63.6, yp - .42, z); o.rotation.z = -Math.atan2(.7, 1.2); casa.add(o, caixa(1.45, .07, .07, ferrugem, -63.645, yp - .08, z), caixa(.05, .85, .09, ferrugem, -62.95, yp - .47, z)); }); // em esquadro para a parede, sem postes na terra
        }
        // talude de erva por baixo da esplanada, com estrelícias
        const ZM = MURO_J, ZE = MURO_J, XE = -64.42 /* o degrau do muro, mesmo encostado à varanda da escada */, AJ = 1.5, AE = 1.28 /* alturas do muro: até ao PT, e debaixo da escada, onde só baixa um palmo */, perfilV = (pts, fundo, x) => { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y))), { depth: fundo, bevelEnabled: false }).rotateY(Math.PI / 2), mat(0x5c8f38, { roughness: 1 })); o.position.set(x, BAIXO, 0); o.receiveShadow = true; return o; };
        const t = perfilV([[ZM, 0], [ZM, AJ - .1], [-29.7, sobeE - .35], [-29.7, 0]], XE - ESP.x, ESP.x);
        casa.add(perfilV([[ZE, 0], [ZE, AE - .1], [-22.4, 1.62], [-23.9, 2.1], [-27.5, 4.6], [-29.7, sobeE - .35], [-29.7, 0]], XE * -1 - 62.9, XE)); // por baixo da escada, encostado à parede
        { const mJ = mat(0xcfcbc1, { roughness: 1 }), rJ = mat(0xb5b0a6, { roughness: 1 }), xa = PORTAO_P.x - .1, L = XE - xa; // fino e a direito, do PT ao edifício; por baixo da escada é mais baixo
            const L2 = -62.87 - XE; casa.add(caixa(L, AJ - .05, .13, mJ, xa + L / 2, BAIXO + (AJ - .05) / 2, ZM + .065), caixa(L, .05, .16, rJ, xa + L / 2, BAIXO + AJ - .025, ZM + .065), caixa(L2, AE - .05, .13, mJ, XE + L2 / 2, BAIXO + (AE - .05) / 2, ZM + .065), caixa(L2, .05, .16, rJ, XE + L2 / 2, BAIXO + AE - .025, ZM + .065)); }
        const relvaV = mat(0xffffff, { vertexColors: true, roughness: 1, side: THREE.DoubleSide }), lanca = [], fios = [], secos = [];
        // encosta de relva por trás do palco, do estacionamento até ao muro da estrada
        const zPe = () => ZM;
        const bermas = new Map(), berma = x => { // onde começa a estrada, e a que altura
            const c = Math.round(x * 4) / 4;
            if (!bermas.has(c)) { let z = -30; while (z > -46 && ate(c, z)[0] > 4.9) z -= .2; bermas.set(c, [z, ate(c, z)[1].y]); }
            return bermas.get(c);
        };
        const beira9 = new Map(), naEstrada = x => { const c = Math.round(x * 10) / 10; if (!beira9.has(c)) { let e = null; for (let u = c - 4; u < c + 1; u += .05) { const q = BERMA(u); if (!e || Math.abs(q.x - c) < Math.abs(e.x - c)) e = q; } beira9.set(c, [e.z + .1, e.y + .42]); } return beira9.get(c); };
        const murR = z => Math.min(-.86, yMB(z) + .3), xMurete = z => xMB(z) - .1; // topo e linha do murete da rampa
        const canteiro = (x, z) => { const [zb, yb] = naEstrada(x), zm9 = zMuro(x) - .12, y = mistura(topoMuro(x) - .025, yb, suave(limita((zm9 - .9 - z) / (zm9 - .9 - zb)))); return x < ESP.x ? y : mistura(y, murR(z) - .04, suave(limita(1 - (xMurete(z) - x) / 1.4)) * limita((zm9 - z) / .5)); }; // a terra chega rente ao topo do muro
        const relvado = (x, z) => {
            const plano = mistura(BAIXO + mistura(AJ - .1, sobeE - .35, limita((ZM - z) / (ZM + 29.7))), canteiro(x, Math.min(z, zMuro(x))), degrau(zMuro(x) + 1.6, zMuro(x), z)); // por baixo da esplanada e, depois do muro, o jardim
            if (x >= ESP.x) return z > zMuro(x) ? BAIXO + mistura(AJ - .1, sobeE - .35, limita((ZM - z) / (ZM + 29.7))) : canteiro(x, z);
            const [zb, yb] = berma(x), t2 = limita((zPe(x) - z) / (zPe(x) - zb)), y = Math.max(mistura(BAIXO + AJ - .1, yb - .15, Math.pow(t2, .85)), altura(x, z) + .3);
            return mistura(y, plano, degrau(ESP.x - 4.5, ESP.x, x));
        };
        {
            const v = [], cs = [], ind = [], NX = 30, NZ = 16;
            for (let i = 0; i <= NX; i++) for (let k = 0; k <= NZ; k++) {
                const x = mistura(-82.6, ESP.x + .12, i / NX), z = mistura(zPe(x), berma(x)[0], k / NZ);
                v.push(x, relvado(Math.min(x, ESP.x - .001), z) - (x < -81.95 ? .1 : 0), z);
                cor.set(0x4f8a30).lerp(outra.set(0x7aa845), acaso() * .7);
                cs.push(cor.r, cor.g, cor.b);
                if (i && k) { const a = i * (NZ + 1) + k, b = a - NZ - 1; ind.push(b - 1, a - 1, a, b - 1, a, b); }
            }
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
            g.setIndex(ind); g.computeVertexNormals();
            const o = new THREE.Mesh(g, relvaV); o.receiveShadow = true; casa.add(o);
        }
        { // jardim das árvores, entre o muro da esplanada, a rampa e a estrada
            const v = [], cs = [], ind = [], NX = 20, NZ = 11;
            for (let i = 0; i <= NX; i++) for (let k = 0; k <= NZ; k++) {
                const xa = mistura(ESP.x - .12, ESP.d, i / NX), za = zMuro(xa) - .1, zb = naEstrada(xa)[0], z = k < 3 ? za - k * .42 : mistura(za - .84, zb, (k - 2) / (NZ - 2)), x = mistura(ESP.x - .12, xMurete(z), i / NX);
                v.push(x, canteiro(x, z) + .01, z); cor.set(0x4f8a30).lerp(outra.set(0x7aa845), acaso() * .7); if (k < 3) cor.lerp(outra.set(0x76593b), k < 2 ? 1 : .6); cs.push(cor.r, cor.g, cor.b);
                if (i && k) { const a = i * (NZ + 1) + k, b = a - NZ - 1; ind.push(b - 1, a - 1, a, b - 1, a, b); }
            }
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setIndex(ind); g.computeVertexNormals(); const o = new THREE.Mesh(g, relvaV); o.receiveShadow = true; casa.add(o);
        }
        const soltas = []; // pontos de relva livres, entre as palmeiras e a esquina da rampa
        { // entre a estrada, a rampa e o PT é tudo terreno, sem cova: do cimo do muro da rampa até à berma da estrada
            const S = MURO_R.map(p => [p.x - p.q.nx * .1, p.y - .12, p.z - p.q.nz * .1]), yA = S.at(-1)[1], XF8 = -81.9; for (let n = 0; n <= 8; n++) S.push([mistura(-86.2, XF8, n / 8), mistura(yA, relvado(XF8, PT_P.z1 + .1), n / 8), PT_P.z1 + .1]);
            const c = [0]; for (let n = 1; n < S.length; n++) c.push(c[n - 1] + Math.hypot(S[n][0] - S[n - 1][0], S[n][2] - S[n - 1][2])); const v = [], cs = [], ind = [], NK = 10;
            S.forEach((a, n) => { const x = mistura(S[0][0], XF8, c[n] / c.at(-1)), e = BERMA(x), kE = limita((x - S[0][0]) / .9), [zb, yb] = [mistura(S[0][2], e.z, kE) + .1, mistura(S[0][1], e.y + .3, kE)]; /* na esquina a relva fecha com o murete: não passa para o lado da estrada */ for (let k = 0; k <= NK; k++) { const u = k / NK, fim = n === S.length - 1; const X = mistura(a[0], x, u), Z = mistura(a[2], zb, u); v.push(X, mistura(a[1], yb, Math.pow(u, .85)) + (k && k < NK && !fim ? Math.sin(n * 2.1 + k * 1.7) * .05 : 0), Z); if (fim) v[v.length - 2] = relvado(X, Z); if (!fim && k && k < NK && ate(X, Z)[0] > 5.5 && !MURO_R.some(p => Math.hypot(p.x - X, p.z - Z) < 1.05)) soltas.push([X, v.at(-2), Z]); cor.set(0x4f8a30).lerp(outra.set(0x7aa845), .35 + .35 * Math.sin(n * 5.3 + k * 3.1)); cs.push(cor.r, cor.g, cor.b); if (n && k) { const A = n * (NK + 1) + k, B = A - NK - 1; ind.push(B - 1, B, A - 1, B, A, A - 1); } } });
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setIndex(ind); g.computeVertexNormals(); const o = new THREE.Mesh(g, relvaV); o.receiveShadow = true; casa.add(o);
        }
        { // plantas diferentes no jardim e na encosta; as estrelícias junto ao muro ficam como estavam
            const moitaP = [], florP = [], folhaP9 = [], S = () => acaso() - .5;
            const lamina = (x, y, z, h, l, cor9, ang, inc) => { const a = Math.cos(ang) * inc, b = Math.sin(ang) * inc; folhaP9.push([x - Math.sin(b) * h / 2, y + Math.cos(a) * Math.cos(b) * h / 2, z + Math.sin(a) * Math.cos(b) * h / 2, [l, h, l * .5], cor9, 0, a, b]); };
            const TIPOS9 = [
                (x, y, z) => { const q = .32 + acaso() * .25, f = [0xd65aa8, 0xfaf7f2, 0xf2c21b, 0xe8452f][Math.floor(acaso() * 4)]; for (let k = 0; k < 5; k++) moitaP.push([x + S() * q * 1.5, y + q * .6 + acaso() * q * .5, z + S() * q * 1.5, [q, q * .85, q], [0x4f7d34, 0x5f8f3c, 0x3f6a2c][k % 3], acaso() * 6]); for (let k = 0; k < 14; k++) { const A = acaso() * 6.3, R = q * 1.5; florP.push([x + Math.cos(A) * R * .9, y + q * (.7 + acaso() * .9), z + Math.sin(A) * R * .9, [.065, .065, .065], f]); } }, // arbusto florido
                (x, y, z) => { for (let k = 0; k < 12; k++) lamina(x + S() * .2, y, z + S() * .2, .5 + acaso() * .25, 1, [0x3f7a35, 0x55903f][k % 2], k * .52, .5 + acaso() * .3); const f = acaso() < .6 ? 0x4f6fd0 : 0xf5f5ff; for (let k = 0; k < 4; k++) { const X = x + S() * .5, Z = z + S() * .5; lamina(X, y, Z, 1, .7, 0x6f9a45, 0, 0); for (let n = 0; n < 5; n++) florP.push([X + S() * .16, y + .86 + S() * .12, Z + S() * .16, [.06, .06, .06], f]); } }, // agapantos
                (x, y, z) => { for (let k = 0; k < 16; k++) lamina(x, y + .03, z, .65 + acaso() * .2, 1.9, [0x7f9f86, 0x6d8f78, 0x93ad92][k % 3], k * 2.4, .25 + (k / 16) * 1); }, // piteira
                (x, y, z) => { for (let k = 0; k < 18; k++) lamina(x, y, z, .75 + acaso() * .35, 1.3, [0x6fa544, 0x83b552, 0x5a9038][k % 3], k * 2.4, .35 + acaso() * .6); }, // feto
                (x, y, z) => { for (let k = 0; k < 14; k++) lamina(x + S() * .25, y, z + S() * .25, 1 + acaso() * .5, 1.3, [0x3f7a35, 0x2f6230][k % 2], k * 2.4, acaso() * .35); for (let k = 0; k < 3; k++) { const X = x + S() * .6, Z = z + S() * .6, h = 1.2 + acaso() * .3; lamina(X, y, Z, h + .12, .8, 0x55803a, 0, 0); florP.push([X, y + h, Z, [.16, .06, .05], 0xf08a1e, acaso() * 6]); } }, // estrelícia
                (x, y, z) => { for (let k = 0; k < 16; k++) lamina(x, y, z, .9 + acaso() * .4, .5, [0x8fae5a, 0x7a9c4a][k % 2], k * 2.4, .3 + acaso() * .5); for (let k = 0; k < 4; k++) { const X = x + S() * .5, Z = z + S() * .5; lamina(X, y, Z, 1.6, .6, 0xcbb878, 0, 0); moitaP.push([X, y + 1.6, Z, [.07, .26, .07], 0xf0e6cf, 0]); } }  // capim de pluma
            ];
            const feitas = [], noPT = (x, z) => x < PORTAO_P.x + .3 && z > PT_P.z1 - .7, cabe = (x, z, d) => !noPT(x, z) && !feitas.some(q => Math.hypot(q[0] - x, q[1] - z) < d) && Math.hypot(x + 78.3, z + 30.6) > 1.7, planta = (x, z, y = relvado(x, z)) => { feitas.push([x, z]); TIPOS9[(feitas.length * 5 + Math.floor(acaso() * 2)) % 6](x, y, z); };
            for (let i = 0, x = ESP.x + .5; x < -63.4; i++, x += .72) planta(x, zMuro(x) - 1.5 - acaso() * .35); // só depois da faixa de terra
            for (let i = 0; i < 60; i++) { const x = mistura(ESP.x, -63.4, acaso()), z = mistura(zMuro(x) - 1.3, naEstrada(x)[0] + .6, acaso()); if (cabe(x, z, 1.5)) planta(x, z); }
            for (let i = 0, n = 0; i < 500 && n < (movel ? 34 : 60); i++) { const x = mistura(-81.6, ESP.x - .7, acaso()), z = mistura(ZM - 1.9, berma(x)[0] + .8, acaso()); if (cabe(x, z, 1.15)) { planta(x, z); n++; } }
            for (let i = 0, n = 0; i < 900 && n < (movel ? 42 : 72); i++) { const [x, y, z] = soltas[Math.floor(acaso() * soltas.length)]; if (cabe(x, z, 1.05)) { planta(x, z, y); n++; } }
            casa.add(repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { flatShading: true }), moitaP), repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff), florP), repetir(new THREE.ConeGeometry(.045, 1, 4), mat(0xffffff), folhaP9));
            for (let i = 0; i < (movel ? 200 : 420); i++) { const x = mistura(ESP.x, -63, acaso()), z = mistura(zMuro(x) - .3, berma(x)[0] + .2, acaso()), h = .18 + acaso() * .2; fios.push([x, relvado(x, z) + h * .4, z, [1, h, 1], [0x5f9a38, 0x79ad48, 0x4c8530][i % 3], acaso() * 6, S() * .5, S() * .5]); }
        }
        for (let i = 0; i < (movel ? 700 : 1500); i++) {
            const x = -81.5 + acaso() * 16.9, ate2 = x < ESP.x ? berma(x)[0] + .3 : -29.6, z = mistura(ZM - .9, ate2, acaso()), y = relvado(x, z), h = .22 + acaso() * .3;
            fios.push([x, y + h * .4, z, [1, h, 1], [0x5f9a38, 0x79ad48, 0x4c8530, 0x8bb653][i % 4], acaso() * 6, (acaso() - .5) * .5, (acaso() - .5) * .5]);
            if (i % 26 === 0) for (let k = 0; k < 7; k++) { const H = 1 + acaso() * .9; secos.push([x + (acaso() - .5) * .4, y + H * .46, z + (acaso() - .5) * .4, [1, H, 1], [0xcbb878, 0xb7a35f, 0x9fae62][k % 3], 0, (acaso() - .5) * .5, (acaso() - .5) * .5]); }
        }
        // sebe de estrelícias junto ao estacionamento
        for (let i = 0; i < 460; i++) { const x = -79.5 + acaso() * 14.9, k = acaso() * .8, z = zPe(x) - .1 - k, h = .9 + acaso() * .7, y = relvado(x, z); lanca.push([x, y + h / 2, z, [1, h, .5], [0x3f7a35, 0x55903f, 0x2f6230][i % 3], acaso() * 6, (acaso() - .5) * .7, (acaso() - .5) * .7]); if (i % 14 === 0) lanca.push([x, y + .3 + h, z, [1.1, .3, .5], 0xf08a1e, 0, .6]); }
        { // a palmeira grande: folhas em arco, com os folíolos pendurados
            const px = -78.3, pz = -30.6, y0 = relvado(px, pz), topo = y0 + 3.1, v = [], cs = [], eixo2 = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
            const ponto = (ang, sobe2, comp, t2, para2) => { const r = comp * (t2 - t2 * t2 * .12); return para2.set(px + Math.cos(ang) * r, topo + sobe2 * t2 - comp * .62 * t2 * t2, pz + Math.sin(ang) * r); };
            for (let f2 = 0; f2 < 46; f2++) {
                const ang = f2 * 2.4, nivel = f2 / 46, comp = 3.6 + acaso() * 1.1, sobe2 = mistura(4.6, .5, nivel);
                for (let k = 1; k < 17; k++) {
                    const t2 = k / 17; ponto(ang, sobe2, comp, t2, A); ponto(ang, sobe2, comp, t2 + .05, B);
                    const L = .95 * Math.sin(Math.PI * Math.min(1, t2 * .9 + .12));
                    [-1, 1].forEach(l2 => {
                        eixo2.set(A.x - Math.sin(ang) * l2 * L + Math.cos(ang) * L * .5, A.y - L * .55, A.z + Math.cos(ang) * l2 * L + Math.sin(ang) * L * .5);
                        v.push(A.x, A.y, A.z, B.x, B.y, B.z, eixo2.x, eixo2.y, eixo2.z);
                        cor.set([0x2f6230, 0x3d7537, 0x4f8a3c][(f2 + k) % 3]); for (let q = 0; q < 3; q++) cs.push(cor.r, cor.g, cor.b);
                    });
                }
            }
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
            g.computeVertexNormals();
            const o = new THREE.Mesh(g, relvaV); o.castShadow = true;
            const casca = []; for (let i = 0; i < 9; i++) casca.push([px, y0 + .1 + i * .34, pz, [.52 - i * .012, .4, .52 - i * .012], i % 2 ? 0x6f5a44 : 0x5d4a38, i]);
            casa.add(o, repetir(new THREE.CylinderGeometry(1.06, .88, 1, 9), mat(0xffffff, { flatShading: true }), casca));
        }
        // arbusto no cimo da escada
        const moita = []; for (let i = 0; i < 12; i++) { const A = acaso() * 6.3, r = acaso() * .55; moita.push([-65.4 + Math.cos(A) * r, relvado(-65.6, -26.8) + .3 + acaso() * .6, -26.8 + Math.sin(A) * r, [.34, .28, .34], [0x6fa544, 0x5a9038, 0x83b552][i % 3], A]); }
        const relvaFina = [repetir(new THREE.ConeGeometry(.035, 1, 3), mat(0xffffff, { roughness: 1 }), fios.filter(q => !(q[0] < PORTAO_P.x + .1 && q[2] > PT_P.z1 - .1)).filter(q => q[2] > -27.4 || q[2] < ESP.z || q[0] < ESP.x - .1)), repetir(new THREE.ConeGeometry(.02, 1, 3), mat(0xffffff, { roughness: 1 }), secos.filter(q => q[2] > -27.4 || q[2] < ESP.z || q[0] < ESP.x - .1))];
        relvaFina.forEach(o => { o.castShadow = false; casa.add(o); });
        casa.add(repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { flatShading: true }), moita));
        casa.add(t, repetir(new THREE.CylinderGeometry(.015, .09, 1, 4), mat(0xffffff), lanca));
    }

    /* Arraial do Cruzado, a festa de aniversário, no parque de estacionamento */
    const madeiraMesa = mat(0x9c5a36), festa = new THREE.Group(), lona = mat(0x241f2b, { side: THREE.DoubleSide }), alva = mat(0xf7f4f2, { side: THREE.DoubleSide });
    const verdura = new THREE.Group();
    festa.position.y = verdura.position.y = BAIXO;
    cena.add(verdura);
    const f = (a, b, c, m, x, y, z) => { const o = caixa(a, b, c, m, x, y, z); festa.add(o); return o; };
    const ZP = -18.4; f(9, .9, 5, mat(0x23262e), -71.2, .45, ZP); f(9, 3.55, .2, lona, -71.2, 2.675, ZP - 2.4); f(9.6, .3, 5.4, mat(0xd8dade), -71.2, 4.6, ZP); // palco: as paredes acabam por baixo da cobertura, que tem aba; à face, piscava
    [-1, 1].forEach(k => { f(.2, 3.65, 5, lona, -71.2 + k * 4.6, 2.625, ZP); f(1.1, 2.6, 1, mat(0x14161b), -71.2 + k * 5.5, 1.3, ZP + 3.4); });
    for (let i = 0; i < 4; i++) f(.16, .16, 4.8, ferro, -74.6 + i * 2.3, 4.3, ZP);
    f(.9, 1.05, 17, mat(0xfafafa), -66, .53, 1); f(1.9, 1.05, .9, mat(0xfafafa), -64.7, .53, -7.05); f(.95, .75, 16.96, mat(0xb8242a), -66.05, .42, 1); // balcão, encostado ao edifício
    { // atrás do balcão, duas máquinas de cerveja; encostadas à parede, duas vitrinas frigoríficas com bebidas
        const cromo = mat(0xdfe5ea, { metalness: .6, roughness: .25 }), negroV = mat(0x1c2026, { roughness: .5 }), luzV = new THREE.MeshBasicMaterial({ color: 0xeaf6ff }), vidroV = new THREE.MeshStandardMaterial({ color: 0xcfe9f7, transparent: true, opacity: .2, roughness: .05, depthWrite: false }), garrafas = [];
        [-.6, 4.2].forEach(z => { f(.62, .95, .8, negroV, -65.15, .5, z); f(.66, .05, .84, cromo, -65.15, 1, z); festa.add(tubo(.06, .5, cromo, -65.2, 1.27, z)); f(.16, .15, .7, cromo, -65.15, 1.55, z); f(.02, .1, .6, mat(0xd2232a, { emissive: 0xd2232a, emissiveIntensity: .5 }), -65.06, 1.55, z); [-.22, 0, .22].forEach(d => { f(.1, .03, .03, cromo, -65.03, 1.5, z + d); f(.03, .15, .03, negroV, -65.04, 1.66, z + d); }); garrafas.push([-64.95, 1.09, z - .22, [1, .55, 1], 0xf0b429], [-64.95, 1.09, z + .05, [1, .55, 1], 0xf0b429]); }); // torneiras para dentro, para quem serve
        [-4.1, -2.75].forEach((z, n) => { f(.06, 2.05, 1.25, negroV, -63.02, 1.08, z); [-.6, .6].forEach(d => f(.68, 2.05, .05, negroV, -63.35, 1.08, z + d)); f(.68, .28, 1.25, mat(n ? 0x1d4f9c : 0xb8242a, { emissive: n ? 0x1d4f9c : 0xb8242a, emissiveIntensity: .5 }), -63.35, 2.18, z); f(.68, .22, 1.25, negroV, -63.35, .14, z); f(.03, 1.75, 1.12, luzV, -63.07, 1.12, z);
            for (let k = 0; k < 4; k++) { const y = .3 + k * .45; f(.5, .02, 1.14, cromo, -63.33, y, z); for (let q = 0; q < 8; q++) garrafas.push([-63.42, y + .15, z - .49 + q * .14, 1, [0x2f6b3c, 0xc21d27, 0x8a4a20, 0x2f7fbe, 0xf2c21b][(q + k * 2 + n) % 5]]); } const v = caixa(.03, 1.75, 1.14, vidroV, -63.68, 1.12, z); v.castShadow = false; festa.add(v); });
        festa.add(repetir(new THREE.CylinderGeometry(.04, .045, .27, 8), mat(0xffffff, { roughness: .3 }), garrafas));
        boneco(festa, [-64.25, .03, 4.2], 0x1d2430, 'cozinha', { ry: -Math.PI / 2, ate: [-64.25, 7.4], pausa: 4 }); boneco(festa, [-64.25, .03, -.6], 0x1d2430, 'cozinha', { ry: -Math.PI / 2 });
    }
    { // no balcão das bebidas, alguns copos e garrafas
        const copos = [], cerveja = [], garrafasB = [];
        [[-5.8, -66.1], [-5.62, -65.94], [-2.9, -66.25], [-.7, -65.8], [1.9, -66.15], [2.03, -66.02], [2.14, -66.21], [6.1, -65.9], [8.6, -66.2]].forEach(([w, x], n) => { copos.push([x, 1.14, w]); if (n % 4 === 3) return; cerveja.push([x, 1.13, w], [x, 1.195, w, [1, .18, 1], 0xffffff]); }); // espalhados, sem padrão
        [[-3.4, -65.75, 0], [.35, -66.05, 1], [.5, -65.88, 0], [4.7, -65.8, 2], [7.4, -66.1, 0]].forEach(([w, x, c]) => garrafasB.push([x, 1.2, w, 1, [0x8a4a20, 0x2f6b3c, 0xc21d27][c]]));
        festa.add(repetir(new THREE.CylinderGeometry(.05, .04, .16, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xeaf4fb, transparent: true, opacity: .4, roughness: .1, side: THREE.DoubleSide, depthWrite: false }), copos), repetir(new THREE.CylinderGeometry(.044, .037, .12, 10), mat(0xffffff, { roughness: .4 }), cerveja.map(q => q.length > 3 ? q : [...q, 1, 0xf0b429])), repetir(new THREE.CylinderGeometry(.036, .042, .26, 8), mat(0xffffff, { roughness: .3 }), garrafasB), repetir(new THREE.CylinderGeometry(.015, .02, .1, 6).translate(0, .17, 0), mat(0xffffff, { roughness: .3 }), garrafasB));
    }
    { // zona das comidas: balcão igual ao das bebidas, mas atravessado no fim do parque, junto à escada da área técnica; do lado do edifício fica a abertura para a cozinha
        const xA = -66.65, xB = -62.9, ZC = 15.6, inoxC = mat(0xc9d0d6, { metalness: .5, roughness: .35 }), negroC = mat(0x1d1f22, { roughness: .7 }), brasaC = new THREE.MeshBasicMaterial({ color: 0xff6a1f }), comida = [];
        f(xB - xA, 1.05, .9, mat(0xfafafa), (xA + xB) / 2, .53, ZC); f(xB - xA - .04, .75, .95, mat(0xb8242a), (xA + xB) / 2, .42, ZC - .05);
        [-65.8, -64.3].forEach((x, n) => { // só duas travessas: bolo do caco e espetadas
            f(.62, .05, .5, inoxC, x, 1.08, ZC); for (let k = 0; k < 4; k++) comida.push([x - .2 + k * .135, 1.13, ZC, [.1, .07, n ? .3 : .16], n ? 0x7c3b1e : 0xd9a860]);
        });
        f(.2, .16, .2, mat(0xf7f8fa), -63.4, 1.14, ZC + .1); festa.add(tubo(.045, .22, mat(0xc21d27), -63.5, 1.17, ZC - .2), tubo(.045, .22, mat(0xe9b23a), -63.35, 1.17, ZC - .2)); // guardanapos e molhos
        festa.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .9 }), comida));
        [[-65.3, 22.7], [-65.3, 25.6]].forEach(([X9, Z9], n) => { // dois churrascos grandes, à frente da cozinha
            const gr = new THREE.Group(), x = 0, z = 0, espetos = [], carnes = [], f = (a, b, c, m, u, y, w) => { const o = caixa(a, b, c, m, u, y, w); gr.add(o); return o; }; gr.position.set(X9, 0, Z9); gr.scale.set(1.55, 1.14, 1.75); festa.add(gr);
            const cuba = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, 1.1, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2 * 2), negroC); cuba.position.set(x, .92, z); cuba.castShadow = true; gr.add(cuba);
            [[-.24, -.45], [.24, -.45], [-.24, .45], [.24, .45]].forEach(([a, b]) => gr.add(tubo(.025, .72, inoxC, x + a, .36, z + b))); f(.56, .02, 1, inoxC, x, .22, z); f(.6, .03, 1.04, brasaC, x, .86, z);
            for (let k = 0; k < 9; k++) f(.66, .012, .014, inoxC, x, .95, z - .48 + k * .12); [-.33, .33].forEach(d => f(.03, .05, 1.12, inoxC, x + d, .94, z)); [-.62, .62].forEach(d => f(.4, .04, .12, mat(0x8a5a35), x, .92, z + d));
            for (let k = 0; k < 5; k++) { espetos.push([x, .985, z - .4 + k * .2, [.62, .012, .012], 0x6b4a2c]); for (let q = 0; q < 4; q++) carnes.push([x - .18 + q * .12, 1, z - .4 + k * .2, [.085, .06, .08], (k + q + n) % 4 ? 0x7c3b1e : 0x9c2f22]); }
            gr.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .8 }), [...espetos, ...carnes])); boneco(festa, [X9 + 1.05, .03, Z9], n ? 0x1d4fb0 : 0xf4f5f7, 'grelha', { ry: -Math.PI / 2 });
        });
boneco(festa, [-66, .03, ZC + .85], 0x1d2430, 'cozinha', { ry: Math.PI }); boneco(festa, [-64.8, .03, ZC + .85], 0x1d2430, 'cozinha', { ry: Math.PI }); // quem serve
        [[-66.3, 0x2a6fc4], [-65.2, 0xd8452f]].forEach(([x, cor]) => boneco(festa, [x, .03, ZC - .95], cor, 'conversa')); // quem pede
    }
    const tenda = (x, z, w, h, m) => { const t = new THREE.Mesh(new THREE.ConeGeometry(w * .72, 1.3, 4, 1, true).rotateY(Math.PI / 4), m); t.position.set(x, h + .65, z); t.castShadow = true; festa.add(t); return t; };
    tenda(-72.9, -.6, 5, 2.5, lona); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => festa.add(tubo(.05, 2.5, ferro, -72.9 + a * 2.3, 1.25, -.6 + b * 2.3)));
    tenda(-73.6, 9.6, 3.9, 2.4, alva); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => festa.add(tubo(.05, 2.45, ferro, -73.6 + a * 1.85, 1.22, 9.6 + b * 1.85))); // só duas tendas; o resto são mesões corridos
    const MESOES = [[-73.6, 4.5], [-73.6, 9.6], [-70.9, 5.4], [-70.7, 10.4], [-74, -.75], [-71.9, -.75], [-74.4, -5.2], [-72.2, -5.2]], MESAO = 3.6;
    { // mesões com bancos, iguais aos da cozinha, com pratos e garrafas
        const pinhoF = mat(0xc08a4e), pinhoE = mat(0x9c6a38), pratos = [], garrafasM = [], coposM = [];
        MESOES.forEach(([x, z], m) => {
            f(.84, .07, MESAO, pinhoF, x, .815, z); [-1.3, 0, 1.3].forEach(d => f(.68, .75, .1, pinhoE, x, .405, z + d));
            [-.78, .78].forEach(k => { f(.3, .05, MESAO - .2, pinhoF, x + k, .5, z); [-1.3, 0, 1.3].forEach(d => f(.24, .46, .08, pinhoE, x + k, .25, z + d)); });
            const calha = n => { const v = Math.sin((m + 1) * 91.7 + n * 47.3) * 43758.5; return v - Math.floor(v); }, postos = []; // cada mesa à sua maneira: uns pratos, umas garrafas, uns copos, e lugares vazios
            for (let n = 0, quantos = 3 + Math.floor(calha(0) * 5); n < quantos; n++) { const px = x + (calha(n + 1) - .5) * .58, pz = z + (calha(n + 20) - .5) * 3.2, t = calha(n + 40); if (postos.some(o => Math.hypot(o[0] - px, o[1] - pz) < .3)) continue; postos.push([px, pz]); if (t < .42) pratos.push([px, .86, pz]); else if (t < .72) garrafasM.push([px, .96, pz, 1, [0x2f6b3c, 0x8a4a20, 0xd9b23c][Math.floor(calha(n + 60) * 3)]]); else coposM.push([px, .91, pz, 1, [0xf0b429, 0xf7f8fa, 0xc21d27][Math.floor(calha(n + 80) * 3)]]); }
        });
        festa.add(repetir(new THREE.CylinderGeometry(.13, .13, .015, 14), mat(0xf7f8fa), pratos), repetir(new THREE.CylinderGeometry(.035, .04, .22, 8), mat(0xffffff, { roughness: .35 }), garrafasM), repetir(new THREE.CylinderGeometry(.042, .034, .12, 10), mat(0xffffff, { roughness: .4 }), coposM));
    }
    // bandeirolas azuis e brancas, do edifício às canas
    const bandeiras = [[], []], linhas = [];
    [[-11, -10.6, -79.7], [-4, -5.5, -76.5], [6, 4.9, -75.2], [13.5, 14, -75.1]].forEach(([za, zb, xb]) => {
        for (let i = 0; i <= 22; i++) { const k = i / 22, x = mistura(-63.2, xb, k), y = mistura(5.2, 3.4, k) - Math.sin(k * Math.PI) * 1.1, z = mistura(za, zb, k); linhas.push(x, y, z); if (i && i < 22) linhas.push(x, y, z); bandeiras[i % 2].push([x, y - .28, z, 1, i % 2 ? 0x46b3dc : 0xffffff, .2, 0, Math.PI]); }
    });
    const BANDEIROLAS = bandeiras.map(b => [repetir(new THREE.ConeGeometry(.24, .55, 3).scale(1, 1, .15), mat(0xffffff), b), b]);
    BANDEIROLAS.forEach(([o]) => festa.add(o));
    festa.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(linhas, 3)), new THREE.LineBasicMaterial({ color: 0xe6edf5 })));
    const povo = [], pernasP = [], caras = [], ROUPA = [0x1d4fb0, 0x2a6fc4, 0xf4f5f7, 0x15181f, 0x2f6a55, 0xd8452f, 0x7aa7c9, 0xe8c24a, 0x1f3f9e];
    // ao acaso, mas sem ninguém por dentro de ninguém nem de mesas e postes: cada lugar é [x, z, rumo, e para onde vai, se andar]
    const LUGAR = (() => {
        const out = [], trilhos = [], sorte = (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(90210), dist = (x, z, [a, b, c, d]) => { const L = (c - a) ** 2 + (d - b) ** 2, k = L ? limita(((x - a) * (c - a) + (z - b) * (d - b)) / L) : 0; return Math.hypot(x - a - (c - a) * k, z - b - (d - b) * k); };
        const postes = [[-70.6, -2.9], [-75.2, -2.9], [-70.6, 1.7], [-75.2, 1.7], [-71.75, 7.75], [-71.75, 11.45]];
        const serve = (x, z, d) => postes.every(q => Math.hypot(q[0] - x, q[1] - z) > .42) && MESOES.every(([a, b]) => Math.abs(x - a) > 1.42 || Math.abs(z - b) > MESAO / 2 + .4) && out.every(q => Math.hypot(q[0] - x, q[1] - z) > d) && trilhos.every(q => dist(x, z, q) > .66);
        const pela = (quantos, d, sitio, rumo) => { for (let i = 0; i < quantos;) { let pos = null; for (let k = 0; k < 500 && !pos; k++) { const [x, z] = sitio(); if (serve(x, z, d)) pos = [x, z]; } if (pos) { out.push([...pos, rumo(pos)]); i++; } else d -= .03; } };
        [[-68.6, 1.2, -68.9, 4.6], [-67.9, 12.4, -68.5, 8.9], [-69.9, -6.6, -69.3, -3.6], [-74.2, 1.55, -71.3, 2.1], [-72.2, 12.9, -69, 13], [-76, -11.8, -75.5, -8.2]].forEach(q => trilhos.push(q)); // quem anda tem caminho livre
        pela(19, .78, () => [-67.02 - Math.pow(sorte(), 1.7) * 2.2, -6.6 + sorte() * 18], ([x]) => x > -67.6 || sorte() < .35 ? Math.PI / 2 + (sorte() - .5) * .9 : sorte() * 6.3);
        pela(42, .86, () => [-76.1 + sorte() * 8.2, -12.8 + sorte() * (sorte() < .8 ? 8.5 : 14)], () => 0);
        trilhos.forEach(([a, b, c, d]) => out.push([a, b, 0, c, d]));
        pela(8, .8, () => [-74.4 + sorte() * 7, -1 + sorte() * 14.4], () => sorte() * 6.3);
        MESOES.forEach(([x, z], m) => [[-1, -1.25], [-1, .1], [-1, .9], [1, -.8], [1, .05], [1, 1.3]].forEach(([k, d], n) => { if ((n + m * 2) % 6 < 5) out.push([x + k * .78, z + d + (sorte() - .5) * .2, -k * Math.PI / 2]); }));
        return out;
    })();
    const naIda = ([a, b, , c, d], s7) => { // vai, para um bocado, e volta
        const L = Math.hypot(c - a, d - b), anda = L / .7, ciclo = 2 * (anda + 2.6), u = ((s7 % ciclo) + ciclo) % ciclo, volta = u > ciclo / 2, e = u % (ciclo / 2), k = limita((e - 2.6) / anda), r = Math.atan2(c - a, d - b), q = volta ? 1 - k : k;
        return [a + (c - a) * q, b + (d - b) * q, r + Math.PI * (volta ? 1 : 0) - Math.PI * (1 - suave(limita((e - 1.9) / .7))), e > 2.6];
    };
    const QUANTOS = LUGAR.length; let semente = 4711; const acasoF = i => i < 95 || i >= QUANTOS ? acaso() : (semente = (semente * 16807) % 2147483647) / 2147483647; // os das mesas a mais têm sorteio próprio, para o resto da paisagem não mudar
    for (let i = 0; i < QUANTOS; i++) {
        const acaso = () => acasoF(i); acaso(); acaso(); const [x, z] = LUGAR[i], h = .92 + acaso() * .16;
        povo.push([x, 1.12 * h, z, h, ROUPA[Math.floor(acaso() * 9)]]); pernasP.push([x, .4 * h, z, h, [0x23314f, 0x8d8a7d, 0x15181f][i % 3]]); caras.push([x, 1.68 * h, z, h, [0xc99a78, 0x9a6a4c, 0xd9ad8c][i % 3]]);
    }
    for (let i = 0; i < 5; i++) { povo.push([-73.8 + i * 1.3, 2.02, ZP + .6, 1, ROUPA[[2, 0, 7, 2, 1][i]]]); pernasP.push([-73.8 + i * 1.3, 1.3, ZP + .6, 1, 0x23314f]); caras.push([-73.8 + i * 1.3, 2.58, ZP + .6, 1, 0xc99a78]); }
    const GENTE = povo.map(([x, , z, h], i) => ({ x, z, h, chao: i >= QUANTOS ? .9 : 0, tipo: i >= QUANTOS ? 'banda' : i < 19 ? 'bar' : i < 61 ? 'danca' : i < 67 ? 'passeia' : i < 75 ? 'mesa' : 'sentado', vira: (LUGAR[i] || [])[2] || 0, f: acasoF(i) * 6.3, v: .7 + acasoF(i) * .6 }));
    const DANCA = GENTE, bracosP = DANCA.flatMap((g, i) => [0, 1].map(() => [g.x, 1.5, g.z, 1, caras[GENTE.indexOf(g)][4]]));
    const MASSA = [repetir(new THREE.CapsuleGeometry(.26, .34, 3, 10), mat(0xffffff), povo), repetir(G9.pernas, mat(0xffffff), pernasP), repetir(new THREE.SphereGeometry(.19, 10, 8), mat(0xffffff), caras)];
    const bracos = repetir(new THREE.CapsuleGeometry(.054, .4, 3, 8).translate(0, .25, 0), mat(0xffffff), bracosP), mangas = repetir(new THREE.CapsuleGeometry(.07, .14, 3, 8).translate(0, .08, 0), mat(0xffffff), DANCA.flatMap((g, i) => [0, 1].map(() => [g.x, 1.5, g.z, 1, povo[i][4]])));
    const sombras = repetir(new THREE.CircleGeometry(.36, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x05070f, transparent: true, opacity: .32, depthWrite: false }), povo.map(q => [q[0], .03, q[2]]));
    [...MASSA, bracos, mangas, sombras].forEach(o => { o.castShadow = false; o.frustumCulled = false; festa.add(o); });
    const projetores = [0xff4d6d, 0x46b3dc, 0xffd23f, 0x7bd389].map((c, i) => { const m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); festa.add(caixa(.34, .3, .3, m, -74.2 + i * 2, 4.2, ZP + 2.4)); return m; });
    const pecaF = new THREE.Object3D(), BATIDA = 60000 / 120; // ao ritmo da música da página
    let vezF = 0; const LARGO_F = new THREE.Vector3(-71, BAIXO, 2); // o meio do arraial
    function festejar(agora) {
        let nb = 0;
        GENTE.forEach((g, i) => {
            const t = agora / BATIDA * Math.PI, onda = Math.abs(Math.sin(t * (g.tipo === 'bar' ? .25 : .5) + (g.f > 4 ? .5 : 0)));
            let x = g.x, z = g.z, y = g.chao, gira = g.f, inclina = 0, passo2 = 0;
            if (g.tipo === 'danca') { y += onda * .17 * g.v; gira = Math.atan2(-71.2 - x, ZP - z) + Math.sin(t * .25 + g.f) * .5; x += Math.sin(t * .25 + g.f) * .07; inclina = Math.sin(t * .5 + g.f) * .07; passo2 = Math.sin(t * .5 + g.f) * .25; }
            else if (g.tipo === 'banda') { y += onda * .06; gira = Math.sin(t * .25 + g.f) * .35; inclina = Math.sin(t * .5) * .06; }
            else if (g.tipo === 'bar') { gira = g.vira + Math.sin(agora / 1700 + g.f) * .4; inclina = Math.sin(agora / 900 + g.f) * .04; }
            else if (g.tipo === 'mesa' || g.tipo === 'sentado') { gira = g.vira + Math.sin(agora / 1500 + g.f) * .4; inclina = Math.sin(agora / 1000 + g.f) * .035; }
            else { // vão e vêm, cada um no seu caminho e a seu tempo
                const w = agora / 1000 * 4.4 + g.f; let anda; [x, z, gira, anda] = naIda(LUGAR[i], agora / 1000 * g.v + g.f * 7);
                if (anda) { y += Math.abs(Math.sin(w)) * .035; passo2 = Math.sin(w) * .45; }
            }
            const sentado = g.tipo === 'sentado'; if (sentado) { y -= .2 * g.h; inclina *= .6; }
            [1.03, .37, 1.58].forEach((alto, n) => {
                pecaF.position.set(x + (n === 2 ? inclina * -.6 : 0), y + alto * g.h, z);
                pecaF.rotation.set(n === 1 ? passo2 * .5 : 0, gira, n === 1 ? 0 : inclina, 'YXZ');
                pecaF.scale.setScalar(g.h); if (sentado && n === 1) { pecaF.position.set(x + Math.sin(gira) * .2, .56, z + Math.cos(gira) * .2); pecaF.rotation.set(Math.PI / 2, gira, 0, 'YXZ'); pecaF.scale.set(g.h * .95, g.h * .72, g.h * .8); } pecaF.updateMatrix(); MASSA[n].setMatrixAt(i, pecaF.matrix);
            });
            pecaF.position.set(x, g.chao + .03, z); pecaF.rotation.set(0, 0, 0); pecaF.scale.setScalar(1); pecaF.updateMatrix(); sombras.setMatrixAt(i, pecaF.matrix);
            [-1, 1].forEach(k => {
                const cima = g.tipo === 'danca' && g.f > 1.6 ? 1 : 0; // a maior parte de braços no ar
                pecaF.position.set(x + Math.cos(gira) * .3 * k, y + 1.27 * g.h, z - Math.sin(gira) * .3 * k);
                pecaF.rotation.set(cima ? -.25 + Math.sin(t * .5 + g.f) * .3 : g.tipo === 'banda' ? 2.1 + Math.sin(t + k) * .25 : g.tipo === 'bar' || g.tipo === 'mesa' || sentado ? 2.1 + Math.max(0, Math.sin(agora / 900 + g.f + k)) * -.9 : 2.9 - k * passo2 * 1.1, gira, cima ? -k * (.3 + Math.sin(t * .5 + g.f) * .25) : 0, 'YXZ');
                pecaF.scale.setScalar(g.h); pecaF.updateMatrix(); mangas.setMatrixAt(nb, pecaF.matrix); bracos.setMatrixAt(nb++, pecaF.matrix);
            });
        });
        [...MASSA, bracos, mangas, sombras].forEach(o => { o.instanceMatrix.needsUpdate = true; });
        BANDEIROLAS.forEach(([o, lista]) => { lista.forEach(([x, y, z, , , ry], i) => { pecaF.position.set(x, y, z); pecaF.rotation.set(Math.sin(agora / 420 + x * .8 + z) * .38, ry, Math.PI); pecaF.scale.setScalar(1); pecaF.updateMatrix(); o.setMatrixAt(i, pecaF.matrix); }); o.instanceMatrix.needsUpdate = true; });
        projetores.forEach((m, i) => m.color.setHSL((agora / 4200 + i * .25) % 1, .85, .5 + .18 * Math.abs(Math.sin(agora / BATIDA * Math.PI * .5 + i))));
    }
    // riscos do estacionamento, canavial e palmeiras
    const bordaP = new THREE.Group(), CLAREIA = { value: 0 }, planta9 = mais => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, ...mais }); m.onBeforeCompile = h => { h.uniforms.clareia = CLAREIA; h.vertexShader = h.vertexShader.replace('void main() {', 'varying float vC9;\nvoid main() {\n vC9 = length((modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz);'); h.fragmentShader = h.fragmentShader.replace('void main() {', 'uniform float clareia; varying float vC9;\nvoid main() {\n if (vC9 < clareia) discard;'); /* cada planta sai inteira, nunca cortada */ }; return m; }; bordaP.position.y = BAIXO; cena.add(bordaP); // o que fica à volta do parque: esconde-se quando se espreita o edifício do lado de fora
    { // os lugares: riscas de tinta gasta, pintadas no alcatrão, sem altura nenhuma
        const m = new THREE.MeshStandardMaterial({ transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, map: pintar(1024, 32, (k, a, b) => { k.clearRect(0, 0, a, b); k.fillStyle = '#e9e9e4'; k.fillRect(0, 2, a, b - 4); k.globalCompositeOperation = 'destination-out'; let q = 11; const s9 = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let n = 0; n < 520; n++) { k.globalAlpha = .15 + s9() * .35; k.fillRect(s9() * a, s9() * b, 1 + s9() * 2, 1 + s9() * 2); } for (let n = 0; n < 26; n++) { k.globalAlpha = .1 + s9() * .2; k.beginPath(); k.ellipse(s9() * a, s9() * b, 6 + s9() * 26, 2 + s9() * 5, 0, 0, 7); k.fill(); } }) });
        for (let z = -9.65; z < 13; z += 2.45) { const o = new THREE.Mesh(new THREE.PlaneGeometry(4.2, .1).rotateX(-Math.PI / 2), m); o.position.set(limiteP(z) + 2.5, .034, z); o.receiveShadow = true; o.renderOrder = 1; verdura.add(o); } }
    [['PSP', -9.65], ['ÁRBITROS', -7.2]].forEach(([t, z]) => { // à direita de quem entra, os dois primeiros lugares, pintados no chão
        const m = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), o = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.4).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), m); o.position.set(limiteP(z + 1.2) + 2.75, .05, z + 1.225); o.receiveShadow = true; o.renderOrder = 1; verdura.add(o);
        const fazer = () => { m.map = pintar(630, 1020, (k, a, b) => { k.clearRect(0, 0, a, b); k.strokeStyle = k.fillStyle = '#f4f4f0'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.save(); k.translate(a / 2, b * .5); k.scale(1, t === 'PSP' ? 1.5 : 2.6); k.font = `${t === 'PSP' ? 290 : 128}px Gilroy-Bold, Arial`; k.fillText(t, 0, 0, a * .94); k.restore(); k.globalCompositeOperation = 'destination-out'; let n9 = 3; for (let n = 0; n < 900; n++) { n9 = (n9 * 16807) % 2147483647; const x = n9 % a; n9 = (n9 * 16807) % 2147483647; k.globalAlpha = .5; k.fillRect(x, n9 % b, 3, 3); } }); m.opacity = .95; m.needsUpdate = true; sujo = true; }; document.fonts ? document.fonts.load('40px Gilroy-Bold').then(fazer, fazer) : fazer();
    });
    { const o = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(CHAO_P.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), mat(0x46484f)); asfalta(o, true); o.position.y = .03; o.receiveShadow = true; verdura.add(o); }
    const canavial = [];
    for (let i = 0; i < 420; i++) { const h = 3 + acaso() * 2.6; const fora9 = acaso() * 5.5, z9 = -12 + acaso() * 42; const h9 = z9 > 13.5 ? h * .62 : h; canavial.push([limiteP(z9) - (z9 > 13.5 && z9 < 16.2 ? 9.3 : 1.6) - fora9, h9 / 2, z9, [1, h9, 1], [0x7f9a46, 0x93a858, 0x6b8a3c][i % 3], 0, (acaso() - .5) * .35, (acaso() - .5) * .35]); }
    bordaP.add(repetir(new THREE.CylinderGeometry(.04, .13, 1, 4), planta9(), canavial.filter(q => q[2] > -9)));
    { const mato = []; let q9 = 5; const s9 = () => (q9 = (q9 * 16807) % 2147483647) / 2147483647; for (let n = 0; n < (movel ? 150 : 280); n++) { const x = -86 + s9() * 32, z = -8 + s9() * 44, e = .5 + s9() * 1.1; if (z < 29 && x > limiteP(z) - (z > 13 && z < 16.4 ? 9.6 : 1.9) - e || (z >= 28.5 && x > -66 && z < 31.4 + e) || (x > -55.6 && z > 29)) continue; mato.push([x, e * .35, z, [e * 1.2, e * .8, e * 1.1], [0x4f7a34, 0x6f8f3e, 0x3f6a2c, 0x86a04a][n % 4], s9() * 6]); } bordaP.add(repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), planta9({ flatShading: true }), mato)); }
    const folhas = [];
    [[-84.5, -30, 6.5], [-81, -33, 8]].forEach(([x, z, h]) => { verdura.add(tubo(.35, h, mat(0x7a5f44), x, h / 2, z)); for (let i = 0; i < 22; i++) folhas.push([x + Math.cos(i * 2.4) * 1.3, h + .5 + (i % 3) * .25, z + Math.sin(i * 2.4) * 1.3, 1, i % 2 ? 0x4c7a35 : 0x5d8a3c, -i * 2.4, 0, -.15 - (i % 3) * .22]); });
    verdura.add(repetir(new THREE.ConeGeometry(.34, 3.4, 4).rotateZ(-Math.PI / 2).scale(1, .25, 1), mat(0xffffff), folhas));
    cena.add(festa);
    { // posto de transformação, ao lado da rampa de acesso, como na vista aérea
        const g = new THREE.Group(), reboco = mat(0xe4e1da, { roughness: 1 }), chapaT = mat(0x70767c, { roughness: .6, metalness: .2 }), porta8 = mat(0x8a949b, { metalness: .35, roughness: .5 }), esc = mat(0x3d444b), H = 3.5;
        const LT8 = PT_P.z2 - PT_P.z1, F8 = LT8 / 2; { const o = caixa(6.6, H + 1.6, LT8, reboco, 0, H / 2 - .8, 0), v = o.geometry.attributes.position; for (let i = 0; i < v.count; i++) if (v.getY(i) > 0) v.setY(i, H + .125 + v.getX(i) * .035 - o.position.y); o.geometry.computeVertexNormals(); g.add(o); } /* as paredes sobem até ao telhado, com a mesma inclinação: sem folga */ const tecto = caixa(7.3, .12, LT8 + .7, chapaT, 0, H + .18, 0); tecto.rotation.z = .035; g.add(tecto); for (let k = -F8 - .2; k <= F8 + .25; k += .34) { const o = caixa(7.3, .05, .06, mat(0x5f656b), 0, H + .25, k); o.rotation.z = .035; g.add(o); }
        g.add(caixa(6.7, .5, LT8 + .1, mat(0xa7a49d, { roughness: 1 }), 0, -.1, 0)); // rodapé, abaixo do degrau
        { /* à frente das portas, um degrau que fica sempre um palmo acima da rampa e do alcatrão */ const yR = (x, z) => { let m = null, d = 1e9; for (const q of PONTOS_A) { const k = (q.x - x) ** 2 + (q.z - z) ** 2; if (k < d) { d = k; m = q; } } return pisoA(x, z); }, X8 = -83.05 - 3.55 /* entra um pouco na parede: sem folga nem risca */, pts = []; for (let n = 0; n <= 10; n++) { const z = mistura(PT_P.z1 - .05, PT_P.z2 + .05, n / 10); pts.push([X8, z, BAIXO - .8, BAIXO + .22 /* baixo e direito, igual a toda a frente */]); } cena.add(prisma(pts, .76, mat(0xa7a49d, { roughness: 1 }))); }
        const frente8 = new THREE.Group(), verdePT = mat(0x7d8460, { roughness: .9 }), verdeE = mat(0x4f553b); frente8.position.set(-.1, .15, .75 /* as portas chegadas para a direita: à esquerda fica o poste */); frente8.rotation.y = -Math.PI / 2; g.add(frente8);
        // de frente para quem desce: duas meias portas grandes, do mesmo verde das janelas do lado
        [-1, 1].forEach(k => { const X = -.4 + k * .84; frente8.add(caixa(1.62, 2.8, .07, verdePT, X, 1.5, 3.22), caixa(.06, .22, .1, esc, -.4 + k * .14, 1.4, 3.27)); for (let n = 0; n < 7; n++) [.5, 2.35].forEach(y => frente8.add(caixa(1.2, .04, .1, verdeE, X, y + n * .085, 3.23))); });
        { const jg = mat(0x7d8460, { roughness: .9 }); g.add(caixa(1.5, .75, .05, mat(0x1b1e1a), 1.9, 2.85, F8 + .01)); for (let n = 0; n < 6; n++) { const o = caixa(1.46, .09, .06, jg, 1.9, 2.55 + n * .12, F8 + .04); o.rotation.x = .5; g.add(o); } } // grelha alta, do lado do portão
        const sinal = new THREE.Mesh(new THREE.PlaneGeometry(.5, .46), new THREE.MeshStandardMaterial({ transparent: true, roughness: .5, map: pintar(128, 118, (c, a, b) => { c.clearRect(0, 0, a, b); c.fillStyle = '#16181c'; c.beginPath(); c.moveTo(a / 2, 2); c.lineTo(a - 2, b - 3); c.lineTo(2, b - 3); c.closePath(); c.fill(); c.fillStyle = '#ffd21f'; c.beginPath(); c.moveTo(a / 2, 15); c.lineTo(a - 14, b - 10); c.lineTo(14, b - 10); c.closePath(); c.fill(); c.fillStyle = '#16181c'; c.beginPath(); [[70, 32], [52, 72], [63, 72], [54, 102], [80, 62], [67, 62], [76, 32]].forEach(([x, y], n) => c[n ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.fill(); }) }));
        sinal.position.set(-1.24, 1.7, 3.28); const sinal2 = sinal.clone(); sinal2.position.x = .44; frente8.add(sinal, sinal2); // perigo, eletricidade
        g.position.set(-83.05, BAIXO, (PT_P.z1 + PT_P.z2) / 2); // a parede de trás fica na linha dos pilares do portão
         casa.add(g);
    }
    const PORTAP = [];
    { // entrada do parque: dois pilares na linha do posto, vedação até ele, um portão aberto e, do segundo pilar ao monte, muro com vedação
        const g = new THREE.Group(), XP = PORTAO_P.x, Z1 = PORTAO_P.z1, Z2 = PORTAO_P.z2, tuboG = mat(0xa9b3bb, { metalness: .4, roughness: .5 }), pilarG = mat(0xe6e3dc, { roughness: 1 }), muroG = mat(0xbdb8ad, { roughness: 1 });
        const betaoV = mat(0xaaa294, { roughness: 1 }), azulG = mat(0x4f86cc, { side: THREE.DoubleSide }); // azul, igual ao portão de cima
        [Z1, Z2].forEach(z => g.add(caixa(.38, 3.4, .38, betaoV, XP, 1.25, z)));
        { const a = PT_P.z2, b = Z1 - .25; g.add(caixa(.05, 2.1, .05, tuboG, XP, 1.05, b), malha([[XP, .05, a, XP, .05, b, 2.05]]), caixa(.05, .05, b - a, tuboG, XP, 2.1, (a + b) / 2), caixa(.05, 2.1, .05, tuboG, XP, 1.05, a + .03)); } // rede até ao posto, mais baixa do que o portão
        [[Z1 + .22, 1, 1.42], [Z2 - .22, -1, -1.5]].forEach(([z, k, abre]) => { // duas folhas, abertas para dentro
            const L = (Z2 - Z1) / 2 - .24, fo = new THREE.Group(), q = (w, h, e, m, u, y) => fo.add(caixa(e, h, w, m, 0, y, k * u)); [.03, L - .03].forEach(u => q(.07, 2.75, .07, azulG, u, 1.43)); [.08, .86, 2.8].forEach(y => q(L, .06, .06, azulG, L / 2, y)); q(.05, .78, .05, azulG, L / 2, .47);
            const ch = new THREE.Mesh(new THREE.PlaneGeometry(L - .06, .74).rotateY(Math.PI / 2), azulG); ch.position.set(0, .47, k * L / 2); const di = caixa(.05, .05, Math.hypot(L - .1, 1.9), azulG, 0, 1.83, k * L / 2); di.rotation.x = k * Math.atan2(1.9, L - .1); fo.add(ch, di, malha([[0, .88, 0, 0, .88, k * L, 1.9]])); fo.position.set(XP + .05, .03, z); fo.rotation.y = abre; fo.userData.vivo = true; PORTAP.push({ fo, abre }); g.add(fo);
        });
        { // grelha da água: um caleiro direito, da parede do PT até ao outro pilar, paralelo ao portão
            const a = PT_P.z2 + .01, b = Z2 + .19, xg = XP - .38, ferroG = mat(0x8b9196, { metalness: .4, roughness: .5 }); g.add(caixa(.34, .03, b - a, mat(0x1d2024), xg, .05, (a + b) / 2)); [-.16, .16].forEach(d => g.add(caixa(.04, .03, b - a, ferroG, xg + d, .062, (a + b) / 2)));
            const n = Math.round((b - a) / .075), bar = []; for (let k = 0; k <= n; k++) bar.push([xg, .064, mistura(a + .015, b - .015, k / n), [.3, .02, .026], 0x8b9196]); g.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { metalness: .4, roughness: .5 }), bar));
        }
        { // à volta da entrada: postes, a árvore de vários troncos, o muro com trepadeiras e o lancil
            g.add(tubo(.13, 8.5, mat(0x7a6a58, { roughness: 1 }), -83.6, 3.9, -11.7)); { const o = tubo(.03, 4.2, mat(0xd6b53a), -84.9, 1.8, -11.5); o.rotation.z = -.42; g.add(o); } // poste de madeira, com a espia
            const troncos9 = [], copa9 = []; for (let n = 0; n < 7; n++) { const a = n * .9, i9 = .22 + (n % 3) * .12; troncos9.push([-81.3 + Math.cos(a) * i9 * 1.5, 1.5, -11 + Math.sin(a) * i9 * 1.5, [.07, 3.2, .07], 0xb59f80, 0, Math.sin(a) * i9, -Math.cos(a) * i9]); copa9.push([-81.3 + Math.cos(a) * .9, 3.7 + (n % 3) * .5, -11 + Math.sin(a) * .9, [1.15, .95, 1.15], [0x6f8f2e, 0x5d7f2a, 0x83a03a][n % 3], a]); } copa9.push([-81.3, 4.7, -11, [1.5, 1.1, 1.5], 0x78982f]);
            const trep = [], semente9 = n => (Math.sin(n * 12.9898) * 43758.5453) % 1, v9 = [], q9 = (A, B, C, D) => v9.push(...A, ...B, ...C, ...C, ...B, ...D);
            const fiada = (onde, e, h) => { // muro corrido ao longo da rampa, sem dentes
                const P = onde.map(q => /* o lancil vai até ao portão do parque */ { const u = .12, x = q.x + q.nx * u, z = q.z + q.nz * u, [d] = ate(x, z); return { x, z, d, q, y: pisoA(x, z) - BAIXO, h: h(d, q, x, z), at: w => [x + q.nx * w, 0, z + q.nz * w] }; });
                const c = (p, w, y) => { const a = p.at(w); a[1] = p.y + y; return a; };
                P.forEach((p, n) => { const m = P[n + 1]; if (!m || p.h <= 0 || m.h <= 0) return; q9(c(p, -e, p.h), c(p, e, p.h), c(m, -e, m.h), c(m, e, m.h)); [-e, e].forEach(w => q9(c(p, w, -.4), c(p, w, p.h), c(m, w, -.4), c(m, w, m.h))); [[p, !n || P[n - 1].h <= 0], [m, !P[n + 2] || P[n + 2].h <= 0]].forEach(([k, sim]) => { if (sim) q9(c(k, -e, -.4), c(k, e, -.4), c(k, -e, k.h), c(k, e, k.h)); }); });
                return P;
            };
            const beiraFina = []; BEIRA_D.forEach((b, i) => { const a = BEIRA_D[i - 1]; if (!a) return; const ex = b.x - a.x, ez = b.z - a.z, L = Math.hypot(ex, ez), N = Math.max(1, Math.round(L / .7)); for (let k = 0; k < N; k++) { const x = a.x + ex * k / N, z = a.z + ez * k / N; if (x < -80.4 && x > BEIRA_D.inicio) beiraFina.push({ x, z, nx: -ez / L, nz: ex / L }); } });
            fiada(beiraFina, .1, (d, q, x, z) => folgaA(x, z, Math.max(4.34, d)) - .16 * degrau(3.5, 6, d) * (1 - ladeA(x, z, d)) + .25 /* 25 cm, sempre igual, da estrada até ao parque */); // lancil: nasce rente à estrada e vai subindo
{ // muro cinzento, sempre à mesma altura, da esquina até ao PT, com a vedação por cima
                const cimo = p => p.y - BAIXO, P = [...MURO_R.map(p => [p.x, cimo(p), p.z, p.q.nx, p.q.nz])], u = P.at(-1), e = .14; P.push([-86.2, u[1], PT_P.z1 - .08, .05, 1]);
                const c = ([x, y, z, nx, nz], w, h) => [x + nx * w, y + h, z + nz * w]; P.forEach((a, n) => { const b = P[n + 1]; if (!b) return; q9(c(a, -e, 0), c(a, e, 0), c(b, -e, 0), c(b, e, 0)); [-e, e].forEach(w => q9(c(a, w, -2.6), c(a, w, 0), c(b, w, -2.6), c(b, w, 0))); if (!n) q9(c(a, -e, -2.6), c(a, e, -2.6), c(a, -e, 0), c(a, e, 0)); });
                g.add(malha(P.slice(1, MURO_R.length) /* só até ao último tubo */.map((b, n) => [P[n][0], P[n][1] - .02, P[n][2], b[0], b[1] - .02, b[2], 2.34 /* a mesma altura da vedação da estrada */]))); /* a rede assenta no muro */ /* sem pedra por cima: simples, como o murete da estrada */ // remate em pedra clara por cima do muro, mais largo
                let dentro9 = [0, 0]; // para que lado fica o jardim
                { // a esquina: os dois muros encontram-se em V, de aresta viva, e as duas redes no mesmo poste
                    const a = P[0], b = P[1], r9 = BERMA(a[0] + 1.2), da = [r9.x - a[0], r9.z - a[2]], db = [b[0] - a[0], b[2] - a[2]], la = Math.hypot(...da), lb = Math.hypot(...db), A = da.map(v => v / la), B = db.map(v => v / lb), w = .14, nA = [-A[1], A[0]], nB = [-B[1], B[0]], sA = nA[0] * B[0] + nA[1] * B[1] > 0 ? -1 : 1, sB = nB[0] * A[0] + nB[1] * A[1] > 0 ? -1 : 1; // para fora do jardim
                    const p1 = nA.map(v => v * w * sA), p2 = nB.map(v => v * w * sB), D = A[0] * B[1] - A[1] * B[0], t = ((p2[0] - p1[0]) * B[1] - (p2[1] - p1[1]) * B[0]) / D, bico = [p1[0] + A[0] * t, p1[1] + A[1] * t], Q = [[0, 0], p1, bico, p2].map(([x, z]) => [a[0] + x, a[2] + z]), y1 = a[1] + .002, y0 = a[1] - 2.7;
                    [[1, 2], [2, 3]].forEach(([m, n]) => q9([Q[m][0], y0, Q[m][1]], [Q[n][0], y0, Q[n][1]], [Q[m][0], y1, Q[m][1]], [Q[n][0], y1, Q[n][1]])); q9([Q[0][0], y1, Q[0][1]], [Q[1][0], y1, Q[1][1]], [Q[3][0], y1, Q[3][1]], [Q[2][0], y1, Q[2][1]]);
                    g.add(tubo(.065, 2.32, mat(0x6f7b7e, { roughness: .6 }), a[0] - bico[0] * .068 / w, a[1] + 1.16, a[2] - bico[1] * .068 / w)); dentro9 = nB.map(v => -v * sB); }
                const pv = [], a9 = P[0], b9 = P[MURO_R.length - 1], nP = Math.round(Math.hypot(b9[0] - a9[0], b9[2] - a9[2]) / 2.4); for (let k = 1; k <= nP; k++) pv.push([0, 1, 2].map(m => mistura(a9[m], b9[m], k / nP) + (m === 1 ? 1.09 : dentro9[m / 2] * .068 /* por trás da rede */))); /* espaços iguais, da esquina até ao PT */
                { const V9 = 1 / nP, L9 = Math.hypot(b9[0] - a9[0], b9[2] - a9[2]), em9 = (u, dy) => [0, 1, 2].map(m => mistura(a9[m], b9[m], u) + (m === 1 ? dy : dentro9[m / 2] * .068)); // reforços iguais aos da estrada: no início da rampa e ao chegar ao poste de alta tensão
                    [[V9 - .14 / L9, .1 / L9], [1 - V9 + .14 / L9, 1 - .1 / L9]].forEach(([pe, cimo9]) => g.add(tuboDe(em9(pe, -.06), em9(cimo9, 2.2), .045, mat(0x6f7b7e, { roughness: .6 })))); }
                g.add(repetir(new THREE.CylinderGeometry(.055, .055, 2.46, 20), mat(0x6f7b7e, { roughness: .6 }), pv));
            }
            { const gm = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v9, 3)); gm.computeVertexNormals(); const o = new THREE.Mesh(gm, mat(0xaaa294, { roughness: 1, side: THREE.DoubleSide })); o.castShadow = o.receiveShadow = true; g.add(o); }
            g.add(repetir(new THREE.CylinderGeometry(1, 1, 1, 6), mat(0xffffff, { roughness: 1 }), troncos9), repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true, roughness: 1 }), [...copa9, ...trep]));
        }
        const corrido = (pts, y1, y2, e, m) => pts.slice(1).forEach(([x2, z2], n) => { const [x1, z1] = pts[n], o = caixa(Math.hypot(x2 - x1, z2 - z1) + e * .6, y2 - y1, e, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); o.rotation.y = -Math.atan2(z2 - z1, x2 - x1); bordaP.add(o); });
        // murete baixo e simples, sem pedra de remate, com a vedação por cima, 60 cm atrás do limite do piso; nesse espaço, um canteiro com flores
        const LIM = [...VEDA_P, ...MURETE_P.slice(1)], NV = VEDA_P.length, FIMR = 14.5 /* o canteiro vai até à vedação do lado direito */, REC = LIM.map((p, n) => { const a = LIM[Math.max(0, n - 1)], b = LIM[Math.min(LIM.length - 1, n + 1)], n1 = [p[0] - a[0], p[1] - a[1]], n2 = [b[0] - p[0], b[1] - p[1]], l1 = Math.hypot(...n1) || 1, l2 = Math.hypot(...n2) || 1, dx = (n ? n1[0] / l1 : n2[0] / l2) + (n < LIM.length - 1 ? n2[0] / l2 : n1[0] / l1), dz = (n ? n1[1] / l1 : n2[1] / l2) + (n < LIM.length - 1 ? n2[1] / l2 : n1[1] / l1), l = Math.hypot(dx, dz), cosM = l / 2, e = n ? .7 / Math.max(.6, cosM) : 0; return [p[0] - dz / l * e, p[1] + dx / l * e]; }); // tudo 70 cm para trás, do pilar do portão até ao edifício
        const AM = .34, V9 = REC.slice(0, NV); { const [a, b] = V9, l = Math.hypot(b[0] - a[0], b[1] - a[1]); V9[0] = [a[0] + (b[0] - a[0]) * .3 / l, a[1] + (b[1] - a[1]) * .3 / l]; } /* a rede começa no primeiro tubo, por fora do pilar */  corrido(REC, -.6, AM, .18, muroG); // murete baixo e simples, sem remate
        const V9T = V9.map((p, n) => { const a = V9[Math.max(0, n - 1)], b = V9[Math.min(V9.length - 1, n + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / l * .048, p[1] + (b[0] - a[0]) / l * .048]; }); // os tubos por trás da rede
        corrido(V9T, 2.15, 2.2, .05, tuboG); bordaP.add(malha(V9.slice(1).map(([x2, z2], n) => [V9[n][0], AM, V9[n][1], x2, AM, z2, 1.83])));
        { const v = []; LIM.slice(1).forEach((b, n) => { const a = LIM[n]; if (b[1] <= FIMR) return; const c = REC[n], d = REC[n + 1]; [a, c, b, b, c, d].forEach(([x, z]) => v.push(x, .031, z)); }); const gA = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gA.computeVertexNormals(); const o = asfalta(new THREE.Mesh(gA, mat(0x46484f, { side: THREE.DoubleSide }))); o.receiveShadow = true; bordaP.add(o); } // depois das riscas o alcatrão chega ao murete: o último lugar fica com a ponta inclinada
        bordaP.add(repetir(new THREE.CylinderGeometry(.04, .04, 1.9, 6), tuboG, (() => { /* o primeiro encostado ao pilar do portão, por fora, e os outros com espaços iguais */ const c = [0]; for (let n = 1; n < V9.length; n++) c.push(c[n - 1] + Math.hypot(V9[n][0] - V9[n - 1][0], V9[n][1] - V9[n - 1][1])); const T = c.at(-1), a = 0, N = Math.round((T - a) / 2.2); return Array.from({ length: N + 1 }, (_, k) => { const q = mistura(a, T, k / N), n = Math.max(1, c.findIndex(v => v >= q - 1e-6)), t = (q - c[n - 1]) / (c[n] - c[n - 1]); return [mistura(V9T[n - 1][0], V9T[n][0], t), 1.28, mistura(V9T[n - 1][1], V9T[n][1], t)]; }); })()));
        { // o canteiro: lancil baixo, terra e flores
            const nC = LIM.findIndex(q => q[1] > FIMR), dentroC = LIM.slice(0, nC), foraC = REC.slice(0, nC); { const a = dentroC[nC - 2], b = dentroC[nC - 1], c = foraC[nC - 1], d = REC[nC], ux = b[0] - a[0], uz = b[1] - a[1], wx = d[0] - c[0], wz = d[1] - c[1], t = ((c[0] - a[0]) * wz - (c[1] - a[1]) * wx) / (ux * wz - uz * wx); dentroC[nC - 1] = [a[0] + ux * t, a[1] + uz * t]; } /* o lancil segue a direito até ao murete */ corrido(dentroC, -.1, .16, .09, mat(0xc9c5bb, { roughness: 1 })); const v = [], cor9 = [], plantas = [], flores = [], hastes = []; let q9 = 11; const R = () => (q9 = (q9 * 16807) % 2147483647) / 2147483647;
            dentroC.slice(1).forEach((b, n) => { const a = dentroC[n], c = foraC[n], d = foraC[n + 1]; [a, c, b, b, c, d].forEach(([x, z]) => v.push(x, .13, z));
                const L = Math.hypot(b[0] - a[0], b[1] - a[1]), N = Math.round(L * (movel ? 5 : 9)); for (let k = 0; k < N; k++) { const t = (k + R() * .8) / N, w = .18 + R() * .6, x = mistura(mistura(a[0], b[0], t), mistura(c[0], d[0], t), w), z = mistura(mistura(a[1], b[1], t), mistura(c[1], d[1], t), w), e = .1 + R() * .09; if (Math.hypot(c[0] - a[0], c[1] - a[1]) < .2 && t < .6) continue; plantas.push([x, .14 + e * .55, z, [e * 1.15, e * (.9 + R() * .7), e * 1.15], [0x4f8a35, 0x3f7a30, 0x6a9c40, 0x5b8f3a][k % 4], R() * 6]); const tom = [0xd9304a, 0xffd23f, 0xffffff, 0xb04ac0, 0xf28a2e, 0xe86a9a][Math.floor(t * L / 1.1 + n * 2) % 6]; for (let m = 0; m < 4; m++) { const u = R() * 6.28, h = e * (1.25 + R() * .7); flores.push([x + Math.cos(u) * e * .75, .14 + h, z + Math.sin(u) * e * .75, .028 + R() * .016, tom]); } if (k % 3 === 0) for (let m = 0; m < 3; m++) hastes.push([x + (R() - .5) * .12, .28, z + (R() - .5) * .12, [1, .8 + R() * .7, 1], 0x86a850, 0, (R() - .5) * .5, (R() - .5) * .5]); } });
            const gt = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gt.computeVertexNormals(); const terraC = new THREE.Mesh(gt, mat(0x5a3d28, { roughness: 1, side: THREE.DoubleSide })); terraC.receiveShadow = true; bordaP.add(terraC, repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true, roughness: 1 }), plantas), repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { roughness: .8 }), flores), repetir(new THREE.ConeGeometry(.012, .32, 4), mat(0xffffff, { roughness: 1 }), hastes));
        }
        juntar(bordaP);
        g.position.y = BAIXO; casa.add(g);
    }
    { // poste de betão da rede elétrica, como na fotografia: grande, a afunilar, com painéis rebaixados e furos; do lado de fora do muro, na esquina, à frente do PT
        const ALTO = 14, g = new THREE.Group(), betao = mat(0xa39c8f, { roughness: 1, side: THREE.DoubleSide }), fundoB = mat(0x857e72, { roughness: 1, side: THREE.DoubleSide }), verdeT = mat(0x1f4a3c, { roughness: .6 }), ferroP = mat(0x4b4f45, { metalness: .3, roughness: .7 }), vidroI = mat(0xb9cfc8, { roughness: .15, metalness: .1 }), cinzaL = mat(0x9aa0a0, { roughness: .6 }), luzL = new THREE.MeshBasicMaterial({ color: 0xfff1cf }), preto = mat(0x17181a, { roughness: .8 });
        const LG = y => mistura(.95, .4, y / ALTO), FD = y => mistura(.5, .27, y / ALTO), AB = y => mistura(.15, .075, y / ALTO); // largura, fundo e aba, conforme a altura
        const bloco = (o, m, y0, y1, x0, x1, z0, z1) => { // peça a afunilar: as medidas são funções da altura
            const c = [[y0, 0], [y1, 1]].flatMap(([y]) => [[x0(y), y, z0(y)], [x1(y), y, z0(y)], [x1(y), y, z1(y)], [x0(y), y, z1(y)]]), v = []; [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]].forEach(([a, b, d, e]) => v.push(...c[a], ...c[e], ...c[d], ...c[a], ...c[d], ...c[b]));
            const G = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); G.computeVertexNormals(); const q = new THREE.Mesh(G, m); q.castShadow = q.receiveShadow = true; o.add(q); };
        const corpo = o => { // as duas abas, a alma com furos e as travessas entre painéis
            [-1, 1].forEach(k => bloco(o, betao, -1, ALTO, y => k > 0 ? LG(y) / 2 - AB(y) : -LG(y) / 2, y => k > 0 ? LG(y) / 2 : -LG(y) / 2 + AB(y), y => -FD(y) / 2, y => FD(y) / 2));
            const dentro = y => LG(y) / 2 - AB(y) + .01, alma = new THREE.Shape([[-dentro(1), 1], [dentro(1), 1], [dentro(ALTO), ALTO], [-dentro(ALTO), ALTO]].map(q => new THREE.Vector2(...q)));
            const N = 6, passoN = (ALTO - 1.1) / N; for (let n = 0; n < N; n++) for (let k = 0; k < 3; k++) { const f = new THREE.Path(); f.absarc(0, 1.1 + n * passoN + .5 + k * .62, .065, 0, Math.PI * 2, true); alma.holes.push(f); }
            const w = new THREE.Mesh(new THREE.ExtrudeGeometry(alma, { depth: .08, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -.04), fundoB); w.castShadow = w.receiveShadow = true; o.add(w);
            for (let n = 0; n <= N; n++) { const y = Math.min(ALTO - .16, 1 + n * passoN); bloco(o, betao, y, y + .16, u => -dentro(u), u => dentro(u), u => -FD(u) / 2 + .015, u => FD(u) / 2 - .015); }
        };
        const barra9 = (o, A, B, r, m) => { const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B), q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8), m); q.position.copy(a).lerp(b, .5); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); q.castShadow = true; o.add(q); };
        // travessas: dois ferros aparafusados às faces do poste, um de cada lado, sem o atravessar, com duas escoras por baixo; emZ: viradas para a frente (z do poste) ou para o lado (x)
        const travessa = (o, y, emZ) => { const d = (emZ ? FD(y) : LG(y)) / 2 + .045, b = (emZ ? LG(y) : FD(y)) / 2 - .02, P = (u, h, w) => emZ ? [u, h, w] : [w, h, u];
            [-1, 1].forEach(k => { const [x, , z] = P(0, 0, k * d); o.add(emZ ? caixa(2.3, .1, .08, ferroP, x, y, z) : caixa(.08, .1, 2.3, ferroP, x, y, z)); [-1, 1].forEach(m => { barra9(o, P(m * .78, y - .04, k * d), P(m * b, y - .62, k * (d - .02)), .022, ferroP); barra9(o, P(m * (b - .03), y, k * (d - .02)), P(m * (b - .03), y, k * (d + .07)), .022, cinzaL); }); });
            [-1, 1].forEach(m => barra9(o, P(m * 1.05, y, -d), P(m * 1.05, y, d), .018, cinzaL)); return d; };
        const disco = (o, P, u, r9 = .085) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(.03, r9, .05, 12), vidroI); q.position.set(...P); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...u)); o.add(q); };
        const X0 = -89.98, Z0 = -25.6 /* encostado à frente do PT, no canto da esquerda, rente à beira do telhado */, eS = noEixo(kDeX(-4)), POSTE_S = [eS.x + eS.dz * 5.4, eS.z - eS.dx * 5.4, eS.y - .6] /* o segundo poste: atrás da pala central, quase encostado ao muro da vedação */, ALEM = [-eS.dz, eS.dx] /* daí a linha atravessa a estrada a direito */, POSTES9 = [[X0, Z0, BAIXO + .28], ...[44, 98, 152, 206].map(d => { const x = POSTE_S[0] + ALEM[0] * d, z = POSTE_S[1] + ALEM[1] * d; return [x, z, altura(puxa0(x), z)]; }), ...[1, 2, 3, 4].map(n => { const x = X0 - n * 16, z = Z0 + n * 54; return [x, z, altura(puxa0(x), z)]; }), POSTE_S]; // a linha de alta tensão segue pelo terreno, de poste em poste: pela encosta acima e, do outro lado, pelo vale
        const VALE = [-16 / Math.hypot(16, 54), 54 / Math.hypot(16, 54)], ATE_S = (() => { const dx = POSTE_S[0] - X0, dz = POSTE_S[1] - Z0, L = Math.hypot(dx, dz); return [dx / L, dz / L]; })(); // rumos da linha: do vale ao primeiro poste, deste ao segundo e, depois, por cima da estrada
        const RUMOS = POSTES9.map((_, n) => n === 0 ? -Math.PI / 2 : n === 9 ? Math.atan2(-eS.dz, eS.dx) + Math.PI / 2 : n < 5 ? Math.atan2(ALEM[0], ALEM[1]) : Math.atan2(VALE[0], VALE[1])); // para onde está virado cada poste: os do meio da linha, na direção dela; o segundo, a direito com a estrada
        POSTES9.forEach(([x, z, y], n) => { const o = new THREE.Group(); o.position.set(x, y, z); const c = new THREE.Group(); c.rotation.y = RUMOS[n]; corpo(c); o.add(c); // no primeiro, os painéis virados para quem sobe pela rampa
            travessa(c, ALTO - .35, n !== 0 && n !== 9); if (n === 0 || n === 9) travessa(c, ALTO - 1.25, true); // nas esquinas da linha, uma travessa para cada lado, a alturas diferentes
            else [[-.95, ALTO - .3], [0, ALTO], [.95, ALTO - .3]].forEach(([l, h]) => { barra9(c, [l, h - .02, l ? FD(ALTO) / 2 + .045 : 0], [l, h + .36, l ? FD(ALTO) / 2 + .045 : 0], .018, ferroP); [.1, .18, .26].forEach(q => disco(c, [l, h + q, l ? FD(ALTO) / 2 + .045 : 0], [0, 1, 0], .1)); }); // nos do meio, isoladores de pé
            if (!n) { // só neste: tubo verde, degraus, candeeiro 
                const xf = y9 => LG(y9) / 2 - AB(y9) / 2, zf = y9 => FD(y9) / 2 + .06; barra9(c, [xf(0), -.3, zf(0)], [xf(11.6), 11.6, zf(11.6)], .055, verdeT); [2.2, 4.4, 6.6, 8.8, 11].forEach(y9 => c.add(caixa(.2, .04, .13, cinzaL, xf(y9), y9, zf(y9) - .02)));
                for (let y9 = 8.6; y9 < 11.8; y9 += .75) [-1, 1].forEach(k => { barra9(c, [k * LG(y9) / 2, y9, 0], [k * (LG(y9) / 2 + .2), y9, 0], .013, ferroP); });
            } g.add(o); });
        // fios: três de cada lado no cimo, só os de alta tensão, com a barriga do peso
        const v = [], fio = (A0, B0, barriga, r) => { const [A, B] = [A0, B0].map(q => [q[0], q[1], empurraZ(q[0], q[2])]), K = 22, /* as pontas acompanham os postes, já nas posições finais, e o fio vai a direito de uma à outra */ pt = k => { const t = k / K; return [mistura(A[0], B[0], t), mistura(A[1], B[1], t) - barriga * 4 * t * (1 - t), mistura(A[2], B[2], t)]; }; for (let k = 1; k <= K; k++) { const a = pt(k - 1), b = pt(k), L = Math.hypot(b[0] - a[0], b[2] - a[2]), nx = -(b[2] - a[2]) / L * r, nz = (b[0] - a[0]) / L * r; [[nx, 0, nz], [0, r, 0]].forEach(([dx, dy, dz]) => { const q = [[a, -1], [a, 1], [b, -1], [b, 1]].map(([m, e]) => [m[0] + dx * e, m[1] + dy * e, m[2] + dz * e]); v.push(...q[0], ...q[1], ...q[2], ...q[2], ...q[1], ...q[3]); }); } };
        const mundo = (n, [a, h, b]) => { const [x, z, y] = POSTES9[n], f = RUMOS[n]; return [x + Math.cos(f) * a + Math.sin(f) * b, y + h, z - Math.sin(f) * a + Math.cos(f) * b]; };
        const ESQ = { '0,5': [1, false, ALTO - .35], '0,9': [-1, true, ALTO - 1.25], '9,0': [1, true, ALTO - 1.25], '9,1': [-1, false, ALTO - .35] }, pontes = { 0: [], 9: [] }; // de que face sai cada linha
        const saida = (n, para) => { const q = ESQ[n + ',' + para]; return [-.95, 0, .95].map(l => { if (!q) return mundo(n, [l, l ? ALTO + .08 : ALTO + .38, l ? FD(ALTO) / 2 + .045 : 0]); const [k, emZ, h] = q, w = k * ((emZ ? FD(h) : LG(h)) / 2 + .1); return mundo(n, emZ ? [l, h, w] : [w, h, l]); }); };
        const CAD = .86, cadeia = (A, u) => { const em = d => A.map((a, i) => a + u[i] * d); barra9(g, A, em(CAD), .014, ferroP); for (let n = 0; n < 7; n++) disco(g, em(.17 + n * .085), u.map(a => -a)); barra9(g, em(CAD - .1), em(CAD), .03, cinzaL); return em(CAD); }; // cadeia de amarração, esticada no sentido do fio
        [[0, 9], [9, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8]].forEach(([m, n]) => {
            const [xa, za] = POSTES9[m], [xb, zb] = POSTES9[n], lado = P => (P[0] - xa) * -(zb - za) + (P[2] - za) * (xb - xa), A = saida(m, n).sort((p, q) => lado(p) - lado(q)), B = saida(n, m).sort((p, q) => lado(p) - lado(q)), FLECHA = .1; // esticados, a direito; // de cada ponta à que lhe fica em frente: os fios nunca se cruzam
            A.forEach((a, k) => { const b = B[k], L = Math.hypot(b[0] - a[0], b[2] - a[2]), rumo9 = (p, q) => { const v3 = new THREE.Vector3(q[0] - p[0], q[1] - p[1] - 4 * FLECHA, q[2] - p[2]).normalize(); return [v3.x, v3.y, v3.z]; };
                const a2 = ESQ[m + ',' + n] ? cadeia(a, rumo9(a, b)) : a, b2 = ESQ[n + ',' + m] ? cadeia(b, rumo9(b, a)) : b; if (pontes[m] && ESQ[m + ',' + n]) pontes[m].push([n, a2, a]); if (pontes[n] && ESQ[n + ',' + m]) pontes[n].push([m, b2, b]); fio(a2, b2, FLECHA, .016); }); });
        [0, 9].forEach(n => { // os arcos de cabo que ligam um lado da linha ao outro, por fora do poste
            const [x, z] = POSTES9[n], alvo = [...new Set(pontes[n].map(q => q[0]))], [P, Q] = alvo.map(t => pontes[n].filter(q => q[0] === t).map(q => q[1])), meio = V => V.reduce((u, q) => [u[0] + (q[0] - x) / 3, u[1] + (q[2] - z) / 3], [0, 0]), u = L => { const h = Math.hypot(...L); return [L[0] / h, L[1] / h]; }, fa = u(meio(P)), fb = u(meio(Q)), cresce = (V, f) => V.sort((a, b) => (b[0] - a[0]) * f[0] + (b[2] - a[2]) * f[1]);
            cresce(P, fb); cresce(Q, fa); P.forEach((a, k) => { const b = Q[k], m = [1.15, .8, .72][k], baixo = Math.min(a[1], b[1]) - [.12, .4, .75][k], curva9 = new THREE.CatmullRomCurve3([a, [mistura(a[0], x + (fa[0] + fb[0]) * m, .45), mistura(a[1], baixo, .75), mistura(a[2], z + (fa[1] + fb[1]) * m, .45)], [x + (fa[0] + fb[0]) * m, baixo, z + (fa[1] + fb[1]) * m], [mistura(b[0], x + (fa[0] + fb[0]) * m, .45), mistura(b[1], baixo, .75), mistura(b[2], z + (fa[1] + fb[1]) * m, .45)], b].map(q => new THREE.Vector3(...q)), false, 'centripetal'); g.add(new THREE.Mesh(new THREE.TubeGeometry(curva9, 28, .016, 5), preto)); }); });
        const gf = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gf.computeVertexNormals(); { const mF = new THREE.MeshBasicMaterial({ color: 0x17181a, side: THREE.DoubleSide }); mF.defines = { RIGIDO: '', DIREITO: '' }; g.add(new THREE.Mesh(gf, mF)); }
        juntar(g); cena.add(rigido(g)); // tudo numa peça só, para ser leve no telemóvel
    }
    // sem festa, o parque tem as carrinhas do clube
    // carrinhas do clube, de nove lugares, com a decoração tirada do emblema: os arcos do escudo, a cruz, o azul e o vermelho
    /* as carrinhas do clube: Fiat Ducato de passageiros. A malha vem do ficheiro carrinha-3d.js (modelo de razor24 / OpenX Assets, adaptado); aqui levam as cores, os bancos de trás, as matrículas e o brasão */
    const fazCarrinha = async () => {
        const { cabecalho, dados } = await import('./carrinha-3d.js'), g = new THREE.Group(), cru = Uint8Array.from(atob(dados), c => c.charCodeAt(0)).buffer; let o9 = 0;
        const preto = mat(0x1b1d20, { roughness: .82 }), estofo = mat(0x2a2e34, { roughness: 1 }), MV = { corpo: refl(0xeef0f1, { roughness: .24, metalness: .02, envMapIntensity: .72 }), preto, borracha: mat(0x101214, { roughness: .7 }), espelho: refl(0xc9d0d6, { roughness: .06, metalness: .95, envMapIntensity: 1 }), cromo: refl(0xc7ccd1, { roughness: .2, metalness: .85, envMapIntensity: .9 }), cristal: refl(0xffffff, { roughness: .03, metalness: 0, envMapIntensity: 1.4, transparent: true, opacity: .16, depthWrite: false }), otica: refl(0xcfd6dc, { roughness: .15, metalness: .4, envMapIntensity: .9 }), verm: refl(0x8d0d10, { roughness: .16, metalness: .05, envMapIntensity: .7 }), ambar: refl(0xd9781a, { roughness: .16, metalness: .05, envMapIntensity: .7 }), ferro: mat(0x5b6065, { roughness: .6, metalness: .3 }), jante: refl(0xb4babf, { roughness: .36, metalness: .6, envMapIntensity: .85 }), pneu: mat(0x17181a, { roughness: .92 }), estofo, forro: mat(0x8b8d8c, { roughness: 1 }), painel: mat(0x33363b, { roughness: .95 }), forroD: mat(0x8f9395, { roughness: 1 }), vidro: refl(0x0b1115, { roughness: .04, metalness: 0, envMapIntensity: 1.3, transparent: true, opacity: .5 }), vidroT: refl(0x07090b, { roughness: .04, metalness: 0, envMapIntensity: 1.3, transparent: true, opacity: .74 }) };
        const mete = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = !m.transparent; if (m.transparent) o.renderOrder = 3; o.userData.vivo = true; g.add(o); return o; };
        cabecalho.m.forEach(([nome, nv, ni]) => { const p = new Int16Array(cru.slice(o9, o9 += nv * 6)), n = new Int8Array(cru.slice(o9, o9 += nv * 3)); o9 += o9 % 2; const ix = new Uint16Array(cru.slice(o9, o9 += ni * 2)), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3); for (let i = 0; i < nv * 3; i++) { P[i] = p[i] / 1e4; N[i] = n[i] / 127; }
            const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nv * 2), 2)); G.setIndex(new THREE.BufferAttribute(ix, 1)); mete(G, MV[nome]); });
        // por dentro: chão, e duas filas de três lugares atrás dos da frente
        const caixaR = (a, b, c, r) => { const f = new THREE.Shape(), w = a / 2 - r, u = b / 2 - r; f.absarc(w, u, r, 0, Math.PI / 2); f.absarc(-w, u, r, Math.PI / 2, Math.PI); f.absarc(-w, -u, r, Math.PI, Math.PI * 1.5); f.absarc(w, -u, r, Math.PI * 1.5, Math.PI * 2); const e = Math.min(r * .8, c * .3); return new THREE.ExtrudeGeometry(f, { depth: c - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: movel ? 1 : 2, curveSegments: movel ? 2 : 4 }).translate(0, 0, -c / 2 + e); };
        const bancos = new THREE.Group(), poeB = (geo, x, y, z, rz = 0) => { const o = new THREE.Mesh(geo, estofo); o.position.set(x, y, z); o.rotation.z = rz; bancos.add(o); }, B9 = [caixaR(.46, .14, .47, .05), caixaR(.13, .64, .46, .05), caixaR(.09, .17, .25, .035)];
        [-.42, -1.32].forEach(x => [-.56, 0, .56].forEach(z => { poeB(B9[0].clone(), x, .98, z); poeB(B9[1].clone(), x - .26, 1.31, z, .16); poeB(B9[2].clone(), x - .34, 1.72, z, .1); poeB(new THREE.BoxGeometry(.3, .3, .06), x, .77, z); })); bancos.userData.vivo = true; juntar(bancos); g.add(bancos);
        mete(new THREE.BoxGeometry(2.7, .03, 1.86), MV.painel).position.set(-.98, .62, 0);
        // o brasão e o nome, colados à chapa dos dois lados e atrás: o brasão sempre antes do nome
        const im = new Image(), pinturas = []; cabecalho.decal.forEach(({ nx, ny, p }, q) => { const tx = pintar(q === 2 ? 640 : movel ? 1024 : 2048, q === 2 ? 142 : movel ? 228 : 455, () => { }), G = new THREE.BufferGeometry(), ix = [], uv = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { uv.push(i / nx, j / ny); if (i < nx && j < ny) { const a = j * (nx + 1) + i, b = a + nx + 1; ix.push(a, a + 1, b + 1, a, b + 1, b); } }
            G.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(ix); G.computeVertexNormals(); const o = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); o.renderOrder = 2; o.receiveShadow = true; o.userData.vivo = true; g.add(o);
            pinturas.push(() => { const c = tx.image.getContext('2d'), a = tx.image.width, b = tx.image.height, t = b * .5; c.clearRect(0, 0, a, b); const le = b * .94 * (im.naturalWidth ? im.naturalWidth / im.naturalHeight : .85); if (im.naturalWidth) c.drawImage(im, 0, b * .03, le, b * .94); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#1d2756'; c.font = `${t}px Gilroy-Bold, Arial`; const l1 = c.measureText('grc ').width; c.fillText('grc ', le + b * .22, b * .53); c.font = `${t}px Gilroy-Regular, Arial`; c.fillText('canicense', le + b * .22 + l1, b * .53); tx.needsUpdate = true; }); });
        const tudo9 = () => { pinturas.forEach(q => q()); sujo = true; }; im.onload = () => document.fonts ? Promise.all([document.fonts.load('40px Gilroy-Bold'), document.fonts.load('40px Gilroy-Regular')]).then(tudo9, tudo9) : tudo9(); im.src = 'images/loja/brasao.webp'; tudo9();
        [[2.502, .5, 0, 1], [-2.396, .876, -.42, -1]].forEach(([x, y, z, k]) => { const a = new THREE.Mesh(new THREE.PlaneGeometry(.52, .112).rotateY(k * Math.PI / 2), mat(0xffffff)); a.position.set(x, y, z); a.userData.matr = a.userData.vivo = true; g.add(a); });
        g.add(sombraCarro(5, 2.05)); return g; };
    /* os outros carros e os autocarros: modelos livres, cada um no seu ficheiro (autores e licenças no cimo de cada um), sem símbolos nem marcas. Uma malha por modelo; cada carro leva a sua cor e a sua matrícula */
    const folgaE = g => { g.traverse(o => { if (o.isMesh && !o.geometry.userData.folga) { o.geometry.userData.folga = true; o.geometry.computeBoundingSphere(); o.geometry.boundingSphere.radius += 5; } }); return g; }; // conta com o que o passeio empurra: sem isto, uma peça à beira da imagem desaparecia
    const FAROLE = [], frota = (() => {
        const jogoM = anda => { const d = anda ? { defines: { RIGIDO: '' } } : {}, R = (c, m) => { const q = refl(c, m); if (anda) q.defines = { ...q.defines, RIGIDO: '' }; return q; }, A = (m, x) => { if (anda) m.defines = { ...m.defines, RIGIDO: '' }; m.userData.vivo = true; return m; };
            const farol = R(0xd5dbe0, { roughness: .12, metalness: .3, envMapIntensity: .9, emissive: 0xfff3d2, emissiveIntensity: 0 }), tras = R(0x8d0d10, { roughness: .16, metalness: .05, envMapIntensity: .7, emissive: 0xd0201a, emissiveIntensity: 0 }); if (anda) FAROLE.push([farol, 1.1], [tras, .7]);
            return { fosco: A(mat(0xffffff, { vertexColors: true, roughness: .84 })), brilho: R(0xffffff, { vertexColors: true, roughness: .24, metalness: .72, envMapIntensity: 1 }), lente: R(0xffffff, { vertexColors: true, roughness: .16, metalness: .05, envMapIntensity: .7 }), vidro: R(0x0b1115, { roughness: .04, metalness: 0, envMapIntensity: 1.3, transparent: true, opacity: .5 }), cristal: R(0xffffff, { roughness: .03, metalness: 0, envMapIntensity: 1.4, transparent: true, opacity: .16, depthWrite: false }), farol, tras, nova: cor => R(cor, { roughness: .24, metalness: .04, envMapIntensity: .72 }) }; };
        const jogos = {}, le = async nome => { const { cabecalho: H, dados } = await import(`./${nome}-3d.js`), cru = Uint8Array.from(atob(dados), c => c.charCodeAt(0)).buffer; let o9 = 0;
            const G = H.m.map(([g, nv, ni, vc]) => { const p = new Int16Array(cru.slice(o9, o9 += nv * 6)), n = new Int8Array(cru.slice(o9, o9 += nv * 3)), k = vc ? new Uint8Array(cru.slice(o9, o9 += nv * 3)) : null; o9 += o9 % 2; const ix = new Uint16Array(cru.slice(o9, o9 += ni * 2)), q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, v => v / H.e), 3)); q.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(n, v => v / 127), 3)); if (vc) q.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(k, v => (v / 255) ** 2), 3)); q.setIndex(new THREE.BufferAttribute(ix, 1)); return [g, q]; });
            return { H, G, ...separa9(G) }; };
        /* as rodas vêm na mesma malha do carro: separa-se cada peça solta que cabe dentro de um pneu, para os carros da estrada andarem com as rodas a rodar */
        const separa9 = G => {
            const pecas = []; G.forEach(([nome, q], m) => { const P = q.attributes.position, I = q.index.array, n = P.count, id = new Map(), K = new Int32Array(n); for (let i = 0; i < n; i++) { const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`; let v = id.get(k); if (v === undefined) id.set(k, v = id.size); K[i] = v; }
                const pai = Int32Array.from({ length: id.size }, (_, i) => i), raiz = a => { while (pai[a] !== a) a = pai[a] = pai[pai[a]]; return a; }; for (let i = 0; i < I.length; i += 3) { const a = raiz(K[I[i]]); pai[raiz(K[I[i + 1]])] = a; pai[raiz(K[I[i + 2]])] = raiz(a); }
                const B = new Map(); for (let i = 0; i < I.length; i += 3) { const k = raiz(K[I[i]]); let b = B.get(k); if (!b) { B.set(k, b = { m, nome, tri: [], lo: [9, 9, 9], hi: [-9, -9, -9] }); pecas.push(b); } b.tri.push(I[i], I[i + 1], I[i + 2]); for (let j = 0; j < 3; j++) [P.getX(I[i + j]), P.getY(I[i + j]), P.getZ(I[i + j])].forEach((v, c) => { b.lo[c] = Math.min(b.lo[c], v); b.hi[c] = Math.max(b.hi[c], v); }); } });
            const eixos = []; pecas.forEach(b => { const [a, h, l] = b.hi.map((v, c) => v - b.lo[c]); if (b.lo[1] > .06 || a < .4 || a > .95 || Math.abs(a - h) > .12 || l > .45) return; const x = (b.lo[0] + b.hi[0]) / 2, y = (b.lo[1] + b.hi[1]) / 2, z = Math.min(Math.abs(b.lo[2]), Math.abs(b.hi[2])), e = eixos.find(q => Math.abs(q.x - x) < .08); if (e) { e.z = Math.min(e.z, z); e.r = Math.max(e.r, a / 2); } else eixos.push({ x, y, z, r: a / 2 }); });
            const de = pecas.map(b => eixos.findIndex(e => { if (b.lo[2] * b.hi[2] < 0 || Math.min(Math.abs(b.lo[2]), Math.abs(b.hi[2])) < e.z - .03 || b.nome === 'vidro' || b.nome === 'cristal') return false; const P = G[b.m][1].attributes.position, R = (e.r * 1.03) ** 2, C9 = G[b.m][1].attributes.color; if (C9 && b.tri.every(i => C9.getX(i) > .12 && C9.getX(i) > C9.getY(i) * 2.2)) return false; /* a pinça vermelha do travão fica parada */ return b.tri.every(i => (P.getX(i) - e.x) ** 2 + (P.getY(i) - e.y) ** 2 < R); }));
            const corta = (m, k) => { const I = []; pecas.forEach((b, i) => { if (b.m === m && de[i] === k) for (const t of b.tri) I.push(t); }); if (!I.length) return null; const q = new THREE.BufferGeometry(), a = G[m][1]; Object.entries(a.attributes).forEach(([n, v]) => q.setAttribute(n, v)); q.setIndex(new THREE.BufferAttribute(new Uint16Array(I), 1)); return q; };
            return { GA: G.map(([n], m) => [n, corta(m, -1)]).filter(q => q[1]), RD: eixos.map((e, k) => ({ ...e, G: G.map(([n], m) => [n, corta(m, k)]).filter(q => q[1]) })) }; };
        const pessoa = (x, y, z, roupa, cabelo) => [[new THREE.CapsuleGeometry(.17, .3, 4, 10).translate(x, y - .33, z), roupa], [new THREE.SphereGeometry(.1, 12, 10).scale(.95, 1.15, .9).translate(x + .02, y + .06, z), 0xc58f6e], [new THREE.SphereGeometry(.108, 12, 8, 0, 6.3, 0, 1.55).scale(1, 1.1, .95).translate(x, y + .08, z), cabelo]];
        const monta = ({ H, G, GA, RD }, { cor, anda, gente = [] }) => { const M = jogos[anda ? 1 : 0] ||= jogoM(anda), g = new THREE.Group(), corpo = M.nova(cor), mete = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = !anda && !m.transparent; o.receiveShadow = !m.transparent; if (m.transparent) o.renderOrder = m === M.cristal ? 4 : 3; o.userData.vivo = true; g.add(o); return o; };
            const daM = n => n === 'corpo' ? corpo : M[n], rodas = []; (anda ? GA : G).forEach(([n, geo]) => mete(geo, daM(n))); if (anda) RD.forEach(e => { const q = new THREE.Group(); q.position.set(e.x, e.y, 0); e.G.forEach(([n, geo]) => { const o = mete(geo, daM(n)); o.position.set(-e.x, -e.y, 0); q.add(o); }); g.add(q); rodas.push({ q, r: e.r }); });
            gente.forEach(p => pessoa(...p).forEach(([geo, c]) => { const k = new THREE.Color(c), v = geo.attributes.position.count; geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: v }, () => [k.r, k.g, k.b]).flat(), 3)); mete(geo, M.fosco); }));
            { const n9 = nCarro++, mt = MATRm[n9 % MATR.length] ||= MATR[n9 % MATR.length](); H.pl.forEach(([a, b]) => { const s = Math.sign(a[0] + b[0]), o = mete(new THREE.PlaneGeometry(.52, .113).rotateY(s * Math.PI / 2), mt); o.position.set((s > 0 ? b[0] : a[0]) + s * .004, (a[1] + b[1]) / 2, Math.abs(a[2] + b[2]) > .2 ? (a[2] + b[2]) / 2 : 0); if (Math.abs(b[0] - a[0]) > .012) o.rotation.z = s * Math.atan2(b[0] - a[0], b[1] - a[1]) * .8; }); }
            g.add(sombraCarro(H.L, H.L > 5 ? 2 : H.L < 3 ? 1.6 : 1.85)); if (anda) rigido(g); folgaE(g); return { g, corpo, rodas }; };
        /* o autocarro interurbano: casco com a pintura e os vidros em textura, rodas, espelhos e faróis; o letreiro diz a carreira */
        const autocarros = async letreiros => { const { autocarro } = await import('./autocarro-3d.js?v=20261229a'), B = autocarro(THREE, { movel }), M = jogos[1] ||= jogoM(true), LX = movel ? 1230 : 2706, AX = Math.round(LX * B.prop[1] / B.prop[0]), logos = [new Image(), new Image()];
            const folha = modo => pintar(LX >> modo, AX >> modo, (c, a, b) => B.pintura(c, a, b, modo, logos)), cores = folha(0), brilho = folha(1); brilho.colorSpace = THREE.NoColorSpace; const casco = refl(0xffffff, { map: cores, roughnessMap: brilho, roughness: 1, metalness: 0, envMapIntensity: .62, alphaTest: .5, defines: { RIGIDO: '' } }); casco.defines = { STANDARD: '', RIGIDO: '' };
            logos.forEach((im, i) => { im.onload = () => { B.pintura(cores.image.getContext('2d'), LX, AX, 0, logos); cores.needsUpdate = true; sujo = true; }; im.src = `images/estadio/${['siga', 'siga-ram'][i]}.webp`; });
            return letreiros.map(t => { const g = new THREE.Group(), mete = (geo, m) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = !m.transparent; o.userData.vivo = true; g.add(o); return o; }; mete(B.casco, casco); const eixos = B.rodas.map(({ x, y, r }) => { const q = new THREE.Group(); q.position.set(x, y, 0); g.add(q); return { q, r, x, y }; }); g.userData.rodas = eixos; Object.entries(B.partes).forEach(([k, geo]) => { const [m, n] = k.split('@'), o = mete(geo, M[m === 'brilhoB' ? 'fosco' : m]); if (n !== undefined) { const e = eixos[+n]; o.position.set(-e.x, -e.y, 0); e.q.add(o); } });
                mete(B.letreiro, new THREE.MeshBasicMaterial({ toneMapped: false, map: pintar(816, 106, (c, a, b) => { c.fillStyle = '#07080a'; c.fillRect(0, 0, a, b); c.fillStyle = '#ffb02e'; c.font = 'bold 74px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, a / 2, b / 2 + 5, a * .95); c.fillStyle = 'rgba(7,8,10,.5)'; for (let x = 0; x < a; x += 4) c.fillRect(x, 0, 1, b); for (let y = 0; y < b; y += 4) c.fillRect(0, y, a, 1); }) }));
                { const n9 = nCarro++, mt = MATRm[n9 % MATR.length] ||= MATR[n9 % MATR.length](); B.pl.forEach(([a, b], i) => { const k = i ? -1 : 1, o = mete(new THREE.PlaneGeometry(.52, .113).rotateY(k * Math.PI / 2), mt); o.position.set((a[0] + b[0]) / 2 + k * .012, (a[1] + b[1]) / 2, 0); }); }
                g.add(sombraCarro(B.L, 2.55)); rigido(g); return folgaE(g); }); };
        return { le, monta, autocarros }; })();
    (async () => {
        const nomes = movel ? ['carro-a', 'carro-b', 'carro-c', 'carro-d', 'carro-g', 'carro-h', 'carro-i', 'carro-k', 'carro-l'] : ['carro-a', 'carro-b', 'carro-c', 'carro-d', 'carro-e', 'carro-f', 'carro-g', 'carro-h', 'carro-i', 'carro-j', 'carro-k', 'carro-l'], prontos = [], /* f carrinha familiar, g citadino, h pequeno de duas cores, i camioneta de caixa aberta, j e k carrinhas de mercadorias, l pick-up */ CORES9 = { 'carro-i': [0xf2f4f7, 0x2f62a8, 0xc21d27, 0x2f6b4f, 0xe9ebef, 0x8fb4d6], 'carro-j': [0xf2f4f7, 0xe9ebef, 0xf0c22e, 0xb9c0cb, 0x2b3550], 'carro-k': [0xf2f4f7, 0xe9ebef, 0x8d949e, 0x2f62a8, 0xc21d27], 'carro-l': [0x2b3038, 0xc21d27, 0xb9c0cb, 0x2b3550, 0x5b6345, 0xf2f4f7, 0xb5532a] }, baralha = L => { const q = [...L]; for (let n = q.length - 1; n > 0; n--) { const m = Math.floor(Math.random() * (n + 1)); [q[n], q[m]] = [q[m], q[n]]; } return q; }, LIG9 = baralha(nomes.flatMap((n, k) => /-[ijkl]$/.test(n) ? [] : [k])), NOPARQUE = LIG9.slice(0, 5), EMCIMA = baralha([...LIG9.slice(5), nomes.indexOf('carro-l'), ...LIG9].slice(0, 4)), CORP9 = baralha([...new Set(TINTAS)]); /* os carros estacionados mudam de cada vez que se abre, e não há dois iguais no mesmo sítio */ let n9 = 0;
        const ROUPA = [0x3b5f8a, 0x7a3b3b, 0x4a4a52, 0x3f6b4c, 0xd9d4c6], CABELO = [0x2a1c14, 0x5a4632, 0x1b1917, 0x8d8a84];
        const carros9 = nomes.map((nome, k) => frota.le(nome).then(q => { prontos.push(k);
            LUGARES.forEach((z, i) => { if (NOPARQUE[i] !== k) return; const { g } = frota.monta(q, { cor: CORP9[i] }); g.position.set(limiteP(z) + 2.55, BAIXO + .02, z); carrosP.add(g); }); EMCIMA.forEach((m, n) => { if (m === k) TN.carro?.(n, frota.monta(q, { cor: CORES9[nome] ? CORES9[nome][Math.floor(Math.random() * 5)] : CORP9[5 + n] }).g); });
            CARROS.forEach((o, i) => { if (o.bus || i % nomes.length !== k) return; const v = q.H.v, { g, corpo, rodas } = frota.monta(q, { cor: o.cor || CORES_CARRO[i % 6], anda: true, gente: [[v[0] - .56, v[1] + .3, v[2], ROUPA[i % 5], CABELO[i % 4]], ...(i % 2 ? [[v[0] - .56, v[1] + .28, -v[2], ROUPA[(i + 2) % 5], CABELO[(i + 1) % 4]]] : [])] }); o.tinta = [corpo]; o.rodas = rodas; o.modelo = k; o.comp = q.H.L; o.cores = CORES9[nome]; if (o.cores && !o.cores.includes(o.cor)) { o.cor = o.cores[(i * 5 + k) % o.cores.length]; corpo.color.setHex(o.cor); } o.g.add(g); });
            desenhador.shadowMap.needsUpdate = true; sujo = true; }));
        const bus9 = frota.autocarros(['553  FUNCHAL', '553  MOINHOS / FONTES']).then(L => { CARROS.filter(o => o.bus).forEach((o, i) => { o.g.add(L[i]); o.rodas = L[i].userData.rodas; }); sujo = true; }); // a descer vai para o Funchal, a subir para os Moinhos e as Fontes
        await Promise.all([...carros9, bus9]);
    })().catch(e => console.warn('carros', e)); // chegam depois, já com o estádio à vista
    const carrinhas = new THREE.Group();
    carrinhas.position.y = BAIXO;
    casa.add(carrinhas);
    fazCarrinha().then(uma => { const outra = uma.clone(); /* a segunda é a mesma malha, com outra matrícula */
        [[-68.9, -20], [-68.7, -17]].forEach(([x, z], i) => { const g = i ? outra : uma, n9 = nCarro++, mt = MATRm[n9 % MATR.length] ||= MATR[n9 % MATR.length](); g.children.forEach(o => { if (o.userData.matr) o.material = mt; }); g.position.set(x, .02, z); g.userData.vivo = true; carrinhas.add(folgaE(g)); });
        desenhador.shadowMap.needsUpdate = true; sujo = true; }).catch(e => console.warn('carrinhas', e)); // vêm num ficheiro à parte, já com o estádio à vista
    const canto = new THREE.Group(); casa.add(canto); // o fundo do passeio: sai para dar lugar à arrecadação do material
    { // a seguir à cabine 7: um murete para o lado do campo, o muro a direito até ao fundo e o quadrado que fecha no muro dos patrocinadores
        const Z1 = 29.7, ZM = 30.7, Z2 = FUNDO_P, H = 1.5, branco3 = mat(0xeef0f0, { roughness: 1 }), m = (x1, x2, z1, z2, h = H, y = 0, cor = branco3, onde = casa) => onde.add(caixa(x2 - x1, h, z2 - z1, cor, (x1 + x2) / 2, y + h / 2, (z1 + z2) / 2));
        m(DEGRAU - .2, DEGRAU, ZM, Z2 + .2, -BAIXO + .05, BAIXO - .05); m(-55.4, DEGRAU, Z1, ZM + .2, -BAIXO + .05, BAIXO - .05); m(DEGRAU - .2, REDE + .2, Z2, Z2 + .2, -BAIXO + .05, BAIXO - .05); // por fora, o muro do campo desce a direito até ao estacionamento
        for (let i = 0; i < 184; i++) acaso(); // mantém o resto da paisagem igual
        m(-55.4, -55.2, Z1, ZM, H, 0, cal); m(-55.21, -55.15, Z1, ZM, 1.05, .025, real); /* na mesma linha da parede das cabines */ // só do lado de dentro: por fora não toca na face branca, senão pisca
        m(-55.4, DEGRAU, ZM, ZM + .2); m(-55.15, -54.15, ZM - .03, ZM, 1.05, .03, real); // murete, azul em baixo
        m(DEGRAU - .2, DEGRAU, ZM, Z2); m(DEGRAU - .2, REDE + .2, Z2, Z2 + .2, H, 0, branco3, canto); m(REDE, REDE + .2, 36.4, Z2 + .2, H, 0, branco3, canto); // a direito, fundo e volta ao muro
    }
    let panoRede;
    // rede verde com postes brancos atrás da baliza sul
    const rede = new THREE.Group();
    casa.add(rede); const HR = 8.4; // altura da rede
    
    for (let z = -32; z <= 32.1; z += 5.333) rede.add(tubo(.055, HR + .05, ferro, REDE, HR / 2, z));
    const EQ = { z1: -31.4, z2: -30.2, alto: 2.5 }; // entrada das equipas: 1,20 m por 2,50 m, a metro e meio da bandeirola de canto
    rede.add(tuboDe([REDE, 1.1, EQ.z2], [REDE, 1.1, 32], .03, ferro), tuboDe([REDE, 1.1, -32], [REDE, 1.1, EQ.z1], .03, ferro), tuboDe([REDE, HR - .03, -32], [REDE, HR - .03, 32], .03, ferro));
    [EQ.z1 - .03, EQ.z2 + .03].forEach(z => rede.add(tubo(.045, EQ.alto + .06, ferro, REDE, EQ.alto / 2 + .03, z))); rede.add(canos([[REDE, EQ.alto + .04, EQ.z1 - .03], [REDE, EQ.alto + .04, EQ.z2 + .03]], .045, ferro));
    { // rede de nylon: malha fina em losangos, esticada e direita em cima
        const t = pintar(128, 128, c => { // um losango por repetição, de 10 cm, com o fio grosso
            c.clearRect(0, 0, 128, 128); [['rgba(96,122,114,1)', 15], ['rgba(222,238,231,1)', 10]].forEach(([cor, w]) => { c.strokeStyle = cor; c.lineWidth = w; c.beginPath(); [-128, 0, 128].forEach(x => { c.moveTo(x - 20, -20); c.lineTo(x + 148, 148); c.moveTo(x + 148, -20); c.lineTo(x - 20, 148); }); c.stroke(); });
        });
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16;
        panoRede = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false });
        [[EQ.z2, 32, 0, HR - .03], [EQ.z1, EQ.z2, EQ.alto + .04, HR - .03], [-32, EQ.z1, 0, HR - .03]].forEach(([z1, z2, y1, y2]) => { // em três panos, à volta da entrada das equipas
            const g = new THREE.PlaneGeometry(z2 - z1, y2 - y1).rotateY(Math.PI / 2), v = g.attributes.position, uv = g.attributes.uv;
            for (let i = 0; i < v.count; i++) {
                const z = v.getZ(i) + (z1 + z2) / 2, y = v.getY(i) + (y1 + y2) / 2;
                uv.setXY(i, z / .1, y / .1); v.setXYZ(i, 0, y, z);
            }
            g.computeVertexNormals();
            const o = new THREE.Mesh(g, panoRede); o.position.x = REDE; o.renderOrder = 3; rede.add(o);
        });
    }
    let portaV = null;
    { // porta de separação da zona dos balneários, onde começa o varandim: da rede do campo à vedação das caldeiras, entreaberta
        const g = new THREE.Group(), XA = REDE - .09, XB = empurra(DEGRAU) + .065 /* encostado à face do murete, por fora: não se mete nele */, L = (XA - XB) / 2 - .05, verde = mat(0xf2f4f5, { roughness: .5 }), ZS = -32.12, Y0 = .24;
        [[XA, 1, .95], [XB, -1, -.22]].forEach(([x, k, abre]) => { // duas folhas
            const f = new THREE.Group(); [0, 1.1, 2.15].forEach(h => f.add(caixa(L, .06, .06, verde, -k * L / 2, h, 0))); [0, L].forEach(d => f.add(caixa(.06, 2.21, .06, verde, -k * d, 1.075, 0)));
            { const r9 = malha([[0, 0, 0, -k * L, 0, 0, 2.15]]); r9.material = r9.material.clone(); r9.material.emissive.set(0xffffff); r9.material.emissiveIntensity = .34; f.add(r9); } /* a rede também é branca */ f.add(caixa(.1, .16, .12, mat(0x2a3342), -k * (L - .06), 1.12, 0)); f.position.set(x, Y0, ZS); f.rotation.y = abre; const q = new THREE.Group(); q.add(f, tubo(.055, 2.5, verde, x, Y0 + 1.1, ZS)); g.add(q); if (k < 0) { // nos próximos anos, a rouparia nova avança: o poste e a folha passam para a face da parede, presos por duas chapas
                const dx = empurra(DEGRAU + .07) + .075 - x, ch = new THREE.Group(); [.5, 1.9].forEach(h => ch.add(caixa(.1, .16, .2, verde, x - .05, Y0 + h, ZS))); ch.visible = false; q.add(ch); portaV = { q, ch, dx }; }
        });
        cena.add(rigido(g));
    }
    // varandim branco e passeio entre o campo e a bancada
    const prumos = [];
    { const XD = (entreCadeiras(MEIO2)[0] + SN.sul) / 2; [[REDE, XD], [XD, 51.93]].forEach(([a, b]) => { const n = Math.round((b - a) / 2.5); for (let i = 0; i < n; i++) prumos.push([a + (b - a) * i / n, .55, VARANDIM + .06]); }); } // os prumos assentam na faixa de baixo, encostados ao degrau; espaços iguais de cada lado, com um prumo mesmo na linha da divisória do Sector Norte, onde a porta bate
    prumos.push([51.93, .55, VARANDIM + .06]); // o último, encostado ao muro azul
    casa.add(repetir(new THREE.CylinderGeometry(.036, .036, 1.1, 16), ferro, prumos));
    casa.add(canos([[REDE, 1.1, VARANDIM + .06], [51.93, 1.1, VARANDIM + .06]], .042, ferro)); // acaba num prumo encostado ao muro azul
    { // da parede do brasão para a frente, cimento liso, sem quadrados; a faixa entre o varandim e o relvado fica 15 cm abaixo
        const p4 = (x1, x2, z1, z2, topo, cor4) => casa.add(passeioP(caixa(x2 - x1, .3, z2 - z1, mat(cor4, { roughness: 1 }), (x1 + x2) / 2, topo - .15, (z1 + z2) / 2)));
        p4(X1, 52, FRENTE - .1, VARANDIM, .2, 0xc9bda9); p4(REDE, 52, VARANDIM, RELVA_P - VALETA, .05, 0xc4b6a0);
    }
    // passeio corrido entre o relvado e o muro dos patrocinadores, um pouco mais estreito do que o da bancada
    casa.add(passeioP(caixa(104.5, .1, 2.45 - VALETA, mat(0xbdb6a6, { roughness: 1 }), .25, .05, 35.22 + VALETA / 2)));
    { // valetas à volta do relvado, tapadas com grelhas de proteção de meio metro
        const lancilV = mat(0x8f897e, { roughness: 1 }), fundoV = mat(0x26282a, { roughness: 1 });
        const tg = pintar(512, 128, (k, a, b) => {
            k.fillStyle = '#8d949a'; k.fillRect(0, 0, a, b); k.fillStyle = '#15181b';
            for (let m = 0; m < 2; m++) { for (let n = 0; n < 8; n++) k.fillRect(m * 256 + 12 + n * 30, 14, 18, b - 28); k.fillRect(m * 256, 0, 4, b); }
            k.fillStyle = '#8d949a'; k.fillRect(0, b / 2 - 5, a, 10);
        });
        tg.wrapS = THREE.RepeatWrapping; tg.anisotropy = 8;
        const valeta = (comp, larg, x, z, aoLongoZ, fora, alto = 0) => { // fora: até onde sobe o lancil do lado do passeio
            const g = new THREE.Group(), pg = new THREE.PlaneGeometry(comp, larg - .04).rotateX(-Math.PI / 2), u = pg.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * comp);
            const gr = new THREE.Mesh(pg, mat(0xffffff, { map: tg, metalness: .25, roughness: .55 })); gr.position.y = .036; gr.receiveShadow = true;
            g.add(gr, caixa(comp, .1, larg, fundoV, 0, -.03, 0), caixa(comp, .2, .025, lancilV, 0, fora - .1, -larg / 2 + .012), caixa(comp, .2, .025, lancilV, 0, -.055, larg / 2 - .012));
            g.position.set(x, alto, z); g.rotation.y = aoLongoZ; casa.add(g);
        };
        const a = REDE + .02, b = 52;
        valeta(b - a, VALETA, (a + b) / 2, RELVA_P - VALETA / 2, 0, .052);
        valeta(b - a, VALETA, (a + b) / 2, 34 + VALETA / 2, Math.PI, .102);
        valeta(34 - RELVA_P, SULCO - REDE, (REDE + SULCO) / 2, (34 + RELVA_P) / 2, Math.PI / 2, .1);
        valeta(34 - RELVA_P, VALETA, 52.005 - VALETA / 2, (34 + RELVA_P) / 2, -Math.PI / 2, .052, .03); // e encostada ao muro azul, atrás da baliza norte
    }

    // painéis dos parceiros, pela ordem em que estão no estádio
    const PASTA = 'images/sponsors/';
    const painel = (w, h, fundo, logo, { ocupa = .86, texto, cor = '#3a3f4a', extra, altoMax = .8 } = {}) => {
        const W = movel ? 448 : 768, H = Math.round(W * h / w * (w > 5 ? 2 : 1)), L = w > 5 ? W * 2 : W;
        const t = pintar(L, Math.round(L * h / w), (c, a, b) => {
            c.fillStyle = fundo; c.fillRect(0, 0, a, b);
            extra?.(c, a, b);
            if (texto) { c.fillStyle = cor; c.textAlign = 'center'; c.textBaseline = 'middle'; let k = b * .34; do { c.font = `${k}px Gilroy-Bold, Arial`; k *= .94; } while (c.measureText(texto).width > a * ocupa); c.fillText(texto, a / 2, b / 2); }
        });
        if (logo) {
            const i = new Image();
            i.onload = () => {
                const c = t.image.getContext('2d'), a = t.image.width, b = t.image.height, r = (i.naturalWidth || 300) / (i.naturalHeight || 100), zona = extra ? .46 : ocupa;
                const lw = Math.min(a * zona, b * altoMax * r), lh = lw / r;
                c.drawImage(i, extra ? a * .04 : (a - lw) / 2, (b - lh) / 2, lw, lh);
                t.needsUpdate = true;
                sujo = true;
            };
            let vez = 0; i.onerror = () => { if (vez++ < 3) setTimeout(() => { i.src = PASTA + logo + '?r=' + vez; }, 900 * vez); }; // se a rede falhar, volta a tentar
            i.src = PASTA + logo;
        }
        return new THREE.MeshStandardMaterial({ map: t, roughness: .7, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .22 });
    };
    // painéis com o desenho verdadeiro, em images/estadio/paineis: 'arte:nome' no lugar do fundo
    const carregador = new THREE.TextureLoader();
    const arte = nome => {
        const m = new THREE.MeshStandardMaterial({ color: 0xf1eff0, roughness: .7 });
        m.userData.solto = true; // o desenho chega depois
        const pede = vez => carregador.load(`images/estadio/paineis/${nome}.webp${vez ? '?r=' + vez : ''}`, t => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = 8;
            Object.assign(m, { map: t, emissiveMap: t, emissiveIntensity: .22 });
            m.color.set(0xffffff); m.emissive.set(0xffffff);
            m.needsUpdate = true;
            sujo = true;
        }, undefined, () => { if (vez < 3) setTimeout(() => pede(vez + 1), 900 * (vez + 1)); });
        pede(0);
        return m;
    };
    const branca = '#f6f5f8';
    const NASCENTE = [ // [largura, fundo, logótipo, opções] de norte para sul; null = muro vazio
        /* os postes de luz ficam à frente do muro: onde há poste não há lona; 'torre' = o meio de cada poste */
        [1.1], [2.8, branca, 'outros/ELECTROCANICO_CORES.png'], [3, 'arte:super-tradicional'],
        [3, 'arte:casa-de-pasto'], [3, '#e0218a', 'scroll/SMARTCARTRIDGE.png'], [3, '#1e6b3a', 'scroll/AUDITRIUS.png'], ['torre', 35.2], [3.1],
        [2.6, branca, 'outros/VENDADOBELLO_CORES.png'], [3, 'arte:just-add-vino'], [3, 'arte:irmaos-caldeira'], [.2], ['banco', 'G.R.C. CANICENSE'], [.3],
        [3, 'arte:caleiramado'], [2.7, branca, 'outros/MADPREDIO_CORES.png'], [3, 'arte:on24h'], [6, 'arte:hospital-da-luz'], ['torre', 1.5], [1.4],
        [6, 'arte:hospital-da-luz'], [6, 'arte:concorencia'], [2.3], ['banco', 'VISITANTE'], [1],
        [2.9, branca, 'outros/DIVAGUAS_CORES.png'], [3, 'arte:af'], [3, 'arte:omg'], ['torre', -31], [1.4],
        [2.7, branca, 'outros/BENFICAESCOLAS_CORES.png'], [.1], [2.8, branca, 'outros/SPORTSBAR_CORES.png', { altoMax: .94 }], [.1], [2.8, branca, 'outros/ELECTROCARREIRA_CORES.png'], [.1], [2.8, branca, 'outros/ALBANOAKTIV_CORES.png']
    ];
    const PAINEIS = [], MURO = 36.4, ALTO = 1.5, muroBranco = mat(0xf1eff0), muroAzul = mat(0x9fcbe8);
    const pretoL = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), pontosL = (w, h) => { // os pontos de fixação, como na lona da Caleiramado: em cima e em baixo de 75 em 75 cm, e um a meio de cada lado
        const v = [], cv = [], n = Math.max(2, Math.round(w / .75)), a = w / 2 - .016, b = h / 2 - .016, P = [[-a, 0], [a, 0]]; for (let k = 0; k <= n; k++) P.push([mistura(-a, a, k / n), b], [mistura(-a, a, k / n), -b]);
        P.forEach(([x, y]) => [[.0105, .004, .42], [.0062, .008, .008]].forEach(([R, z, c]) => { for (let k = 0; k < 10; k++) { const p = k / 10 * Math.PI * 2, q = (k + 1) / 10 * Math.PI * 2; v.push(x, y, z, x + Math.cos(p) * R, y + Math.sin(p) * R, z, x + Math.cos(q) * R, y + Math.sin(q) * R, z); for (let m = 0; m < 9; m++) cv.push(c); } })); // aro de metal e o furo escuro
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)).setAttribute('color', new THREE.Float32BufferAttribute(cv, 3)); g.computeVertexNormals(); return new THREE.Mesh(g, pretoL); };
    const por = (m, w, x, z, ry, h = 1.16, y = .74, onde = casa) => { PAINEIS.push({ x, z, w }); const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; o.add(pontosL(w, h)); onde.add(o); return o; };
    const telasHL = []; // a lona do Hospital da Luz e a da Concorência: chegam-se para o lado dos visitantes quando entra o banco dos árbitros
    const bancosV = new THREE.Group(); casa.add(bancosV);
    const VAOS = [], DESLOCA = 1, lonasB = new THREE.Group(); casa.add(lonasB); // onde ficam os bancos novos, os dois com 7,5 m; as três lonas a norte do da casa chegam-se um metro para o lado
    const brancoB = mat(0xe3e6ea, { roughness: .85 }); // os bancos dos suplentes são brancos, sem brilho próprio, para se notar a luz e a sombra
    // a sombra de dentro dos bancos vem pintada: a da pala no fundo e nos lados, a dos cantos e a debaixo dos bancos. A do sol fazia riscas
    const rebocoB = (c, a, b, n = 900) => { // tinta sobre reboco: grão miúdo, escorridos e sujidade junto ao chão
        for (let i = 0; i < n; i++) { const v = Math.random(); c.fillStyle = v < .5 ? `rgba(40,46,60,${.015 + Math.random() * .03})` : `rgba(255,255,255,${.03 + Math.random() * .06})`; c.fillRect(Math.random() * a, Math.random() * b, 1 + Math.random() * 5, 1 + Math.random() * 3); }
        for (let i = 0; i < a / 22; i++) { const x = Math.random() * a, h = b * (.08 + Math.random() * .3), g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `rgba(70,72,74,${.05 + Math.random() * .08})`); g.addColorStop(1, 'rgba(70,72,74,0)'); c.fillStyle = g; c.fillRect(x, 0, 1 + Math.random() * 3, h); }
    };
    const sombraB = (px, py, fazer) => new THREE.MeshStandardMaterial({ roughness: .95, map: pintar(px, py, (c, a, b) => { const faixa = (x0, y0, x1, y1, cs) => { const g = c.createLinearGradient(x0 * a, y0 * b, x1 * a, y1 * b); cs.forEach(([t, k]) => g.addColorStop(t, `rgba(28,36,56,${k})`)); c.fillStyle = g; c.fillRect(0, 0, a, b); }; c.fillStyle = '#e3e6ea'; c.fillRect(0, 0, a, b); rebocoB(c, a, b); fazer(faixa, c, a, b); }) });
    const mancha = (c, x, y, rx, ry, k) => { c.save(); c.translate(x, y); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, .2, 0, 0, 1); g.addColorStop(0, `rgba(18,24,44,${k})`); g.addColorStop(1, 'rgba(18,24,44,0)'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); };
    const fundoS = sombraB(1536, 420, (f, c, a, b) => { f(0, 0, 0, 1, [[0, .66], [.22, .52], [.36, .3], [.5, .18], [1, .22]]); f(0, 0, 1, 0, [[0, .38], [.04, .14], [.1, 0], [.9, 0], [.96, .14], [1, .38]]); for (let i = 0; i < 12; i++) mancha(c, a * (.5 + (i - 5.5) * .493 / 5.92), b * .9, a * .046, b * .32, .5); [1, 2, 3].forEach(k => { c.fillStyle = 'rgba(40,46,62,.28)'; c.fillRect(a * k / 4 - 1, 0, 2, b); c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(a * k / 4 + 1, 0, 1.5, b); }); }),
        ladoS = sombraB(384, 512, f => { f(0, 0, 0, 1, [[0, .55], [.3, .38], [.6, .18], [.94, .2], [1, .42]]); f(0, 0, 1, 0, [[0, .46], [.08, .3], [.45, .14], [1, 0]]); }), tetoS = sombraB(1024, 256, (f, c, a, b) => { f(0, 0, 0, 1, [[0, .7], [.6, .54], [1, .34]]); for (let k = 1; k < 5; k++) { c.fillStyle = 'rgba(16,20,34,.4)'; c.fillRect(a * k / 5 - 2, 0, 4, b); } }), baixoS = sombraB(1024, 64, (f, c, a, b) => { f(0, 0, 0, 1, [[0, .7], [.45, .42], [.85, .34], [1, .55]]); }),
        chaoSB = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: pintar(512, 256, (c, a, b) => { c.clearRect(0, 0, a, b); const g = c.createLinearGradient(0, 0, 0, b); g.addColorStop(0, 'rgba(20,24,36,.6)'); g.addColorStop(.35, 'rgba(20,24,36,.4)'); g.addColorStop(1, 'rgba(20,24,36,.3)'); c.fillStyle = g; c.fillRect(0, 0, a, b); [0, 1].forEach(k => { const h = c.createLinearGradient(k ? a : 0, 0, k ? a * .92 : a * .08, 0); h.addColorStop(0, 'rgba(20,24,36,.4)'); h.addColorStop(1, 'rgba(20,24,36,0)'); c.fillStyle = h; c.fillRect(0, 0, a, b); }); }) });
    const zincoB = mat(0x9aa2aa, { metalness: .5, roughness: .45 }), brancoT = new THREE.MeshStandardMaterial({ roughness: .9, map: pintar(512, 512, (c, a, b) => { c.fillStyle = '#e3e6ea'; c.fillRect(0, 0, a, b); rebocoB(c, a, b, 1600); const g = c.createLinearGradient(0, b * .84, 0, b); g.addColorStop(0, 'rgba(96,88,72,0)'); g.addColorStop(1, 'rgba(96,88,72,.3)'); c.fillStyle = g; c.fillRect(0, 0, a, b); }) }); // por fora, a mesma tinta com o pé sujo
    const banco = (x, nome, ini, fim) => { // x = canto norte; de ini a fim vai o banco novo: esse bocado de muro sai com o banco velho
        const w = 6, g = new THREE.Group(), p = (a, b, c, m, px, py, pz, rx = 0) => { const o = caixa(a, b, c, m, px, py, pz); o.rotation.x = rx; g.add(m === chaoS ? passeioP(o) : o); }, chaoS = mat(0xbdb6a6, { roughness: 1 });
        const fundoB = brancoB;
        p(w - .08, .1, .66, chaoS, 0, .05, .475); // por baixo dos bancos, o passeio continua a direito até à parede
        const ate9 = o => { const v = o.geometry.attributes.position; for (let i = 0; i < v.count; i++) if (v.getY(i) > 0) v.setY(i, 2.112 - (v.getZ(i) + o.position.z - .1) * .06 - o.position.y); o.geometry.computeVertexNormals(); g.add(o); }; // as paredes sobem até ao teto, que é inclinado: sem folga
        ate9(caixa(w, 2, .1, fundoB, 0, 1, .75)); p(w - .08, .34, .443, brancoB, 0, .27, .4785); // o muro baixo onde assentam os bancos, da frente até à parede
        p(w + .2, .1, 1.7, brancoB, 0, 2.15, .1, .06);
        [-1, 1].forEach(s => ate9(caixa(.08, 2, 1.4, brancoT, s * w / 2, 1, .1)));
        g.add(repetir(concha, plastico, Array.from({ length: 12 }, (_, i) => [(i - 5.5) * .493, .44, .4, [.458 / .52, 1, .85], AZUL_PORTO, Math.PI]), true)); // os mesmos bancos das bancadas, virados para o campo: 12, de parede a parede; com 45,8 cm em vez de 47, e 3,5 cm entre eles, cabe mais um
        const tL = pintar(1024, 52, (c, a, b) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, a, b); c.fillStyle = '#22262f'; c.font = '38px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(nome, a / 2, b / 2 + 1); }), letra = new THREE.Mesh(new THREE.PlaneGeometry(w, .3), new THREE.MeshStandardMaterial({ map: tL, emissive: 0xffffff, emissiveMap: tL, emissiveIntensity: .06 }));
        [[ini, x], [x - w, fim]].forEach(([a, b]) => g.add(caixa(a - b, ALTO, .24, muroBranco, (a + b) / 2 - x + w / 2, ALTO / 2, .22))); VAOS.push([ini - .03, fim + .03]);
        { // as faces de dentro, com a sombra pintada
            const face = (l, h, m, x9, y9, z9, rx = 0, ry = 0) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(l, h), m); o.rotation.order = 'YXZ'; o.position.set(x9, y9, z9); o.rotation.set(rx, ry, 0); g.add(o); return o; }, L9 = w - .08;
            face(L9, 1.65, fundoS, 0, 1.262, .696, 0, Math.PI); face(L9, .33, baixoS, 0, .272, .253, 0, Math.PI); face(L9, 1.45, tetoS, 0, 2.094, -.03, Math.PI / 2 + .06); { const o = face(L9, .86, chaoSB, 0, .108, -.17, -Math.PI / 2); o.castShadow = false; o.rotation.z = 0; }
            p(w + .24, .035, .03, zincoB, 0, 2.048, -.757); p(w + .24, .02, 1.74, zincoB, 0, 2.212, .1, .06); [-1, 1].forEach(k => { p(.05, .012, 1.3, zincoB, k * (w / 2 - .065), .111, .02); }); // pingadeira e chapa do telhado, e a cantoneira no pé de cada parede
            [[-1, 1], [1, -1]].forEach(([k, d]) => { const o = face(1.4, 1.98, ladoS, k * (w / 2 - .044), 1.1, .1, 0, d * Math.PI / 2); if (d < 0) { const u = o.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); } });
        }
        letra.position.set(0, 2.2, -.8);
        letra.rotation.y = Math.PI;
        g.add(letra);
        g.traverse(o => { o.receiveShadow = false; }); // lá dentro não se desenham sombras: faziam riscas em diagonal e o chão parecia inclinado
        const chaoB = passeioP(caixa(w - .08, .02, 1.3, chaoS, 0, .094, .05)); chaoB.castShadow = chaoB.receiveShadow = false; g.add(chaoB); // o mesmo chão do passeio, direito, até à parede
        g.position.set(x - w / 2, 0, MURO - .1);
        bancosV.add(g);
    };
    let px = 51.8;
    const troco = (a, b, z = MURO + .12) => { if (a - b > .05) casa.add(caixa(a - b, ALTO, .24, muroBranco, (a + b) / 2, ALTO / 2, z)); };
    let inicio = 52.25; // encosta ao muro norte
    NASCENTE.forEach(([w, fundo, logo, op], i9) => {
        if (w === 'torre') { px = fundo; return; }
        if (w === 'banco') { const casaB = fundo !== 'VISITANTE', fim = casaB ? px - 6 - NASCENTE[i9 + 1][0] : px - 6.75, ini = fim + 7.5; troco(inicio, ini); banco(px, fundo, ini, fim); px -= 6; inicio = fim; return; }
        const tela5 = fundo && por(fundo.startsWith('arte:') ? arte(fundo.slice(5)) : painel(w, 1.16, fundo, logo, op), w - .04, px - w / 2, MURO - .02, Math.PI, 1.16, .74, px > 23.4 && px < 32.2 ? lonasB : casa); if (px < 1 && (fundo === 'arte:hospital-da-luz' || fundo === 'arte:concorencia')) telasHL.push({ o: tela5, x: tela5.position.x });
        px -= w;
    });
    troco(inicio, -43.9); { const o = caixa(-43.9 - REDE, ALTO, .24, muroBranco, (REDE - 43.9) / 2, ALTO / 2, MURO + .12); canto.add(o); } // depois do Albano Aktiv o muro abre, nos próximos anos, para o espaço das balizas


    // muro norte, azul-claro, com a passagem ao lado da baliza
    [[-37.75, -2.4], [-1.75, 36.64]].forEach(([a, b]) => casa.add(caixa(.24, 1.5, b - a, muroAzul, 52.13, .75, (a + b) / 2)));
    casa.add(caixa(.24, 1.5, 1.05, muroAzul, 52.13, .75, -38.275)); // o muro azul encosta ao muro da bancada, sem vão
    casa.add(passeioP(caixa(8.4, .12, 2, mat(0xbdb6a6), 48.4, .03, -36)));
    por(arte('farmacia-canico'), 6, 51.98, -9.2, -Math.PI / 2, 1, .8);
    por(arte('taco-bell'), 6, 51.98, 8.7, -Math.PI / 2, 1.2, .8);
    cena.add(casa);

    /* ---------- torres de iluminação ---------- */
    const LUZ_LED = new THREE.Color(0xf3f9ff), LUZ_ANTIGA = new THREE.Color(0xffc27a), luzAgora = LUZ_LED.clone();
    const halo = pintar(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const TORRES = [];
    [[-30.6, -34.7], [1.5, -34.7], [35.3, -34.7], [-31, 35.7], [1.5, 35.7], [35.2, 35.7]] /* do lado nascente também à frente do muro das lonas, como na vista aérea */.forEach(([x, z]) => {
        const g = new THREE.Group(), s = Math.sign(-z), alto = 16.5 /* altura dos projetores, tirada das fotografias, a comparar com a guarda do patamar e com a largura dos projetores */, PL = alto - 1.95 /* e da plataforma */;
        { const o = new THREE.Mesh(new THREE.CylinderGeometry(.1, .215, alto + .17, 28), mat(0xc3cad1, { metalness: .3, roughness: .45 })); o.position.y = (alto + .17) / 2; o.castShadow = o.receiveShadow = true; g.add(o, tubo(.108, .03, mat(0x9aa3ab, { metalness: .4, roughness: .5 }), 0, alto + .185, 0), tubo(.34, .035, mat(0x9aa3ab, { metalness: .4, roughness: .5 }), 0, .517, 0)); for (let k = 0; k < 8; k++) g.add(tubo(.018, .07, mat(0x7f888f, { metalness: .5, roughness: .5 }), Math.cos(k * Math.PI / 4) * .285, .56, Math.sin(k * Math.PI / 4) * .285)); } // mais largo na base do que no topo, com chapa e parafusos em baixo e uma tampa em cima
        { // como nas fotografias: uma escada simples nas costas do poste, que só começa a 4 m do chão, e em cima um patamar pequeno com guarda à volta
            const zinco = mat(0x9aa3ab, { metalness: .3, roughness: .5 }), deg = [], tras = new THREE.Group(), y0 = 4, zE = .37, [px, pz1, pz2] = [.62, -.24, .74];
            tras.rotation.y = z < 0 ? Math.PI : 0; g.add(tras);
            [-.24, .24].forEach(d => tras.add(tubo(.02, PL - y0, zinco, d, (PL + y0) / 2, zE))); for (let y = y0 + .2; y < PL - .1; y += .33) deg.push([0, y, zE, [.48, .026, .026]]);
            for (let y = y0 + .5; y < PL; y += 2.4) [-.24, .24].forEach(d => tras.add(tuboDe([d * .4, y, .12], [d, y, zE], .014, zinco))); // três ou quatro apoios ao poste
            deg.push([0, PL, (pz1 + pz2) / 2, [px * 2, .035, pz2 - pz1]]); [[0, pz1], [0, pz2]].forEach(([x9, z9]) => deg.push([x9, PL - .03, z9, [px * 2, .06, .05]])); [-px, px].forEach(x9 => deg.push([x9, PL - .03, (pz1 + pz2) / 2, [.05, .06, pz2 - pz1]])); // o patamar
            [[-px, pz1], [px, pz1], [px, pz2], [px * .4, pz2], [-px, pz2]].forEach(([x9, z9]) => tras.add(tubo(.018, 1, zinco, x9, PL + .5, z9))); tras.add(canos([[-px, PL + 1, pz1], [px, PL + 1, pz1], [px, PL + 1, pz2], [-px, PL + 1, pz2], [-px, PL + 1, pz1]], .02, zinco)); // a guarda
            [-1, 1].forEach(k => tras.add(tuboDe([k * .13, PL - .85, .14], [k * .5, PL - .04, pz2 - .06], .018, zinco)));
            tras.add(repetir(new THREE.BoxGeometry(1, 1, 1), zinco, deg, true), caixa(1.1, .5, 1.1, mat(0x9b958b), 0, .25, 0));
        }
        const cabeca = new THREE.Group(), led = new THREE.MeshBasicMaterial({ color: 0x222831, toneMapped: false });
        { // quatro projetores por poste, do tamanho verdadeiro: dois ao meio, virados para o campo, e um em cada ponta a três quartos, para a esquerda e para a direita
            const alP = mat(0x8d959d, { metalness: .4, roughness: .5 }), corpoP = mat(0x2a2f37, { roughness: .5 });
            [[-.7, -1], [-.225, 0], [.225, 0], [.7, 1]].forEach(([a, lado]) => { const h = new THREE.Group(), q = (w9, h9, d9, m, x9, y9, z9) => h.add(caixa(w9, h9, d9, m, x9, y9, s * z9));
                q(.4, .34, .05, corpoP, 0, 0, 0); q(.35, .29, .012, led, 0, 0, .028); [-.0585, .0585].forEach(d => q(.007, .29, .008, corpoP, d, 0, .033)); q(.35, .007, .008, corpoP, 0, 0, .033); // a caixa e o vidro, com seis módulos
                for (let n = 0; n < 9; n++) q(.008, .29, .055, alP, -.16 + n * .04, 0, -.05); q(.17, .13, .06, corpoP, 0, .02, -.105); // alhetas de arrefecer e a caixa da corrente
                [-1, 1].forEach(k => q(.014, .27, .035, alP, k * .211, -.115, -.01)); q(.436, .014, .035, alP, 0, -.25, -.01); // estribo
                h.position.set(a, 0, 0); h.rotation.y = s * lado * Math.PI / 4; cabeca.add(h); });
            cabeca.add(caixa(1.75, .06, .06, alP, 0, -.287, -s * .01));
        }
        cabeca.position.set(0, alto, s * .5); g.add(caixa(.09, .09, .5, escuro, 0, alto - .27, s * .27), caixa(.2, .16, .03, escuro, 0, alto - .27, s * .2)); // os projetores à frente do poste, numa travessa presa por um braço
        cabeca.rotation.x = s * .5;
        // antes do LED: quatro projetores compridos por poste, dois por cima e dois por baixo de uma travessa, com 25 anos de uso
        const velhos = new THREE.Group(), vidroV = new THREE.MeshBasicMaterial({ color: 0x3a3126, toneMapped: false }), vidroMorto = mat(0x4a4236), ferrugemV = mat(0x7d6a58, { roughness: 1 }), chapaV = mat(0x8f8c85, { roughness: .9 }), travV = mat(0x87939b, { metalness: .2, roughness: .6 });
        { const W9 = .5, f = new THREE.Shape(); f.moveTo(-.46, -.12); f.lineTo(-.46, .13); f.lineTo(.2, .15); f.lineTo(.56, -.09); f.lineTo(.56, -.12); f.closePath(); const geo = new THREE.ExtrudeGeometry(f, { depth: W9, bevelEnabled: false }).translate(0, 0, -W9 / 2).rotateY(-Math.PI / 2); // comprido, com a pala a afilar para a frente e o vidro por baixo
        [[-.58, .36], [.36, .36], [-.36, -.34], [.58, -.34]].forEach(([a, b], i) => {
            const h = new THREE.Group(), fundido = i === 2 && x > 0 && z > 0; // um deles já não acende
            const c9 = new THREE.Mesh(geo, i % 3 ? chapaV : mat(0x857f76, { roughness: 1 })); c9.castShadow = true; h.add(c9); for (let k = 0; k < 5; k++) h.add(caixa(W9 + .012, .27, .012, ferrugemV, 0, .01, -.4 + k * .13)); h.add(caixa(.2, .05, .16, chapaV, 0, .16, -.16)); // corpo, nervuras e tampa
            const v = new THREE.Mesh(new THREE.BoxGeometry(W9 - .07, .012, .8), fundido ? vidroMorto : vidroV); v.position.set(0, -.127, .08); h.add(v);
            [-1, 1].forEach(k => h.add(caixa(.02, .2, .04, travV, k * (W9 / 2 + .015), b > 0 ? -.1 : .1, 0))); h.add(caixa(W9 + .05, .02, .04, travV, 0, b > 0 ? -.2 : .2, 0), caixa(.05, Math.abs(b) - .2, .05, travV, 0, (b > 0 ? -1 : 1) * (Math.abs(b) + .2) / 2, 0)); // estribo e braço até à travessa
            h.rotation.order = 'YXZ'; h.rotation.set((i - 1.5) * .02 - .12, (s > 0 ? 0 : Math.PI) + (i % 2 ? -1 : 1) * .07, (i - 1.5) * .02); h.position.set(a, b, s * .1); velhos.add(h); // já um pouco tortos
        }); }
        velhos.add(caixa(1.8, .1, .1, travV, 0, 0, s * .1), caixa(1.3, .06, .14, travV, 0, .06, s * .1)); [-1, 1].forEach(k => velhos.add(caixa(.13, .24, .17, mat(0x59616a, { roughness: .7 }), k * .92, -.1, s * .1), caixa(.12, .05, .05, travV, k * .87, 0, s * .1))); // a travessa e os balastros nas pontas
        velhos.position.set(0, alto + .1, 0);
        g.add(velhos);
        const brilho = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false }));
        brilho.scale.setScalar(15);
        brilho.position.set(0, alto, s * 1.1);
        // feixe de luz: cone que se desfaz
        const alvo = new THREE.Vector3(0, 0, s * 24), dir = alvo.clone().sub(new THREE.Vector3(0, alto, 0)), comp = dir.length();
        const feixe = new THREE.Mesh(new THREE.CylinderGeometry(.42, 11, comp, 28, 1, true).translate(0, -comp / 2, 0), new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
            uniforms: { cor: { value: luzAgora }, forca: { value: 0 } },
            vertexShader: 'varying float t; varying vec3 n, o; void main(){ t = uv.y; n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); o = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
            fragmentShader: 'varying float t; varying vec3 n, o; uniform vec3 cor; uniform float forca; void main(){ float b = pow(abs(dot(n, o)), 2.2); gl_FragColor = vec4(cor, forca * b * t * t * .34); }'
        }));
        feixe.position.y = alto;
        feixe.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
        const mancha = new THREE.Mesh(new THREE.PlaneGeometry(78, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: halo, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
        mancha.position.set(x, .45, z + s * 20);
        mancha.renderOrder = 2;
        g.add(cabeca, brilho, feixe);
        g.position.set(x, 0, z);
        cena.add(g, mancha);
        TORRES.push({ g, led, brilho, feixe, mancha, cabeca, velhos, vidroV });
    });
    const foco = new THREE.DirectionalLight(0xffffff, 0); // claridade geral das torres na bancada e nas pessoas
    foco.position.set(20, 60, 50);
    cena.add(foco);

    /* ---------- estado e desenho ---------- */
    const estado = {};
    // secretaria e museu veem-se do lado do estacionamento
    const RUAS = { 12: movel ? [new THREE.Vector3(-86, BAIXO + 13, 20), new THREE.Vector3(-68.5, BAIXO + 1, -4)] : [new THREE.Vector3(-82.5, BAIXO + 12, 15), new THREE.Vector3(-68.8, BAIXO + .5, -4)], 3: movel ? [new THREE.Vector3(-80, 1.4, -5), new THREE.Vector3(-59, -4.2, -10.8)] : [new THREE.Vector3(-76.4, .5, -4.6), new THREE.Vector3(-59.5, -1.9, -12.6)], 9: movel ? [new THREE.Vector3(-78.5, BAIXO + 5.4, 10), new THREE.Vector3(-59, BAIXO - 2.2, 9.5)] : [new THREE.Vector3(-76.2, BAIXO + 5.4, 12.4), new THREE.Vector3(-59, BAIXO + .9, 9)], 4: movel ? [new THREE.Vector3(-84, MUSEU.y + 3.1, 7), new THREE.Vector3(-59, MUSEU.y + .6, 13)] : [new THREE.Vector3(-76.2, MUSEU.y + 2.5, 3.4), new THREE.Vector3(-58.5, MUSEU.y + 1.1, 12.2)], 5: movel ? [new THREE.Vector3(-82, BAIXO + 5, 2.5), new THREE.Vector3(-59, BAIXO + .6, -9.8)] : [new THREE.Vector3(-77.4, BAIXO + 5, -8.4), new THREE.Vector3(-58.5, BAIXO + .9, -11.2)], 6: movel ? [new THREE.Vector3(-85.5, BAIXO + 4.4, 23.4), new THREE.Vector3(-59, BAIXO + .9, 23.2)] : [new THREE.Vector3(-78.2, BAIXO + 4, 18), new THREE.Vector3(-58.5, BAIXO + .9, 19.7)], 7: movel ? [new THREE.Vector3(-79, BIL.y + 3.6, 9), new THREE.Vector3(-59.5, BIL.y + .5, -9.5)] : [new THREE.Vector3(-76, BIL.y + 3.2, 7.5), new THREE.Vector3(-61.5, BIL.y + .6, -13.5)], 8: movel ? [new THREE.Vector3(-82.5, MUSEU.y + 3.4, 24), new THREE.Vector3(-59, MUSEU.y + .5, 23.4)] : [new THREE.Vector3(-75.4, MUSEU.y + 3, 24.6), new THREE.Vector3(-58.5, MUSEU.y + 1, 23.3)] };
    /* ---------- próximos anos: rouparia por cima das caldeiras, bilheteira por cima do jardim, e a rouparia de hoje passa a cabine ---------- */
    const futuro = new THREE.Group(), futCabine = new THREE.Group();
    futuro.visible = futCabine.visible = false;
    cena.add(futuro, futCabine);
    {
        const F = DEGRAU + .04, W = -59.06, N = -29.86, DIV = -34.3, DJ9 = cena.userData.DJ, ZL = -39.7, S1 = -41.95 - DJ9, S2 = -40.53 - DJ9 /* a frente fica em cima do muro do jardim, que avançou para a rua: quase todo esse espaço foi para a lavandaria, que fica bem maior do que a loja */, FL = .5, MA = FL + .95, Y1 = 3.19, PT = 1.07, XP7 = -56.2; // Y1: o telhado fica à altura do edifício de hoje; PT: patamar por cima das caldeiras, até XP7; DIV: equipamentos e lavagem; ZL: parede da loja
        const M7 = (cor7, mais = {}) => mat(cor7, mais), branco7 = M7(0xfbfcfd, { emissive: 0xffffff, emissiveIntensity: .05 }), azul7 = M7(0x1d4f9c, { roughness: .6 }), beira7 = M7(0x2f7fd0, { roughness: .6 }), teto7 = M7(0x9ba3ad), vidro7 = M7(0x22304a, { roughness: .2, metalness: .3 }), porta7 = M7(0x3a62b0), dentro7 = M7(0xeef1f4, { emissive: 0xfff4e0, emissiveIntensity: .12 }), chao7 = M7(0xcdbb9c), inox7 = M7(0xc3cad0, { metalness: .4, roughness: .35 }), madeira7 = M7(0xb98a57), preto7 = M7(0x15181e), linha7 = new THREE.LineBasicMaterial({ color: 0x9fe1ff }), pele7 = M7(0xc99a78);
        const corpo7 = new THREE.Group(), cima7 = new THREE.Group(), frente = new THREE.Group(), frenteCima = new THREE.Group(); // 'cima7' levanta-se para se ver lá dentro
        futuro.add(corpo7, cima7, frente); frente.add(frenteCima);
        futuro.userData = { cima: cima7, frenteCima };
        const planta = (f, fF = f) => new THREE.Shape([[F + fF, N], [F + fF, S1 - f], [W - f, S2 - f], [W - f, N]].map(([x, z]) => new THREE.Vector2(x, -z)));
        const volume = (onde, forma, y, h, m, linhas) => { const g = new THREE.ExtrudeGeometry(forma, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = o.receiveShadow = true; onde.add(o); if (linhas) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), linha7); l.position.y = y; onde.add(l); } };
        volume(corpo7, planta(0), .41, FL - .41, branco7); volume(corpo7, planta(-.1), FL, .012, chao7);
        volume(cima7, planta(.35, .05), Y1, .41, M7(0x5f83b8, { roughness: .9 })); volume(cima7, planta(.35, .05), Y1 + .41, .025, M7(0x8a8c90)); // sem linha branca à volta // beirado e telhado no seguimento dos que lá estão
        const b = (onde, x1, x2, z1, z2, y1, y2, m) => { const o = caixa(x2 - x1, y2 - y1, Math.abs(z2 - z1), m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); onde.add(o); return o; };
        // paredes: a do terraço divide-se a meia altura, para se poder abrir; de LA a LB fica a montra da loja
        const LA = S1 + .5, LB = ZL - .75, LT = 2.62, LP = FL + .35;
        grelhaA(corpo7, F + .17, grelhaA.zAte(F + .17), N); // a mesma grelha da vista de hoje continua ao longo do edifício todo da rouparia
        b(corpo7, F - .5, F, S1 + .1, N, .1, FL, branco7); b(corpo7, F - .16, F, LB, N, FL, MA, branco7); b(corpo7, F - .16, F, S1 + .04, LA, FL, MA, branco7); b(corpo7, F - .16, F, LA, LB, FL, LP - .05, branco7); b(cima7, F - .16, F, LB, N, MA, 2.46, branco7); b(cima7, F - .16, F, LB, N, 2.96, Y1, branco7); [[LB, -38], [-36.4, -35.4], [-33.8, -32.8], [-31.2, N]].forEach(([z1, z2]) => b(cima7, F - .16, F, z1, z2, 2.46, 2.96, branco7)); /* a parede para o terraço tem as três janelas abertas, para se ver lá dentro */ b(cima7, F - .16, F, S1 + .04, LA, MA, Y1, branco7); b(cima7, F - .16, F, LA, LB, LT, Y1, branco7);
        b(corpo7, F, F + .03, LB, N, .2, 1.25, azul7); b(corpo7, F, F + .03, S1 + .04, LA, .2, 1.25, azul7); b(corpo7, F, F + .03, LA, LB, .2, LP - .05, azul7); b(corpo7, W, W + .16, S2, N, FL, Y1, branco7); b(corpo7, W - .03, W, S2, N, .41, 1.25, azul7);
        { const vJ = new THREE.MeshStandardMaterial({ color: 0xbfe3f7, transparent: true, opacity: .2, roughness: .06, metalness: .1, depthWrite: false }), aJ = M7(0xe9edf2); [-32, -34.6, -37.2].forEach(z => { b(cima7, F - .09, F - .07, z - .8, z + .8, 2.46, 2.96, vJ); [z - .8, z + .76].forEach(q => b(cima7, F - .16, F + .02, q, q + .04, 2.46, 2.96, aJ)); [2.46, 2.92].forEach(y => b(cima7, F - .16, F + .02, z - .8, z + .8, y, y + .04, aJ)); }); } // vidro a sério: vê-se a rouparia e a lavandaria
        [[-32, 2.4], [-35.3, 1.5], [-37.2, 1.5], [-40.7, 1.4]].forEach(([z, w]) => { // para o estacionamento, só janelas altas com grades, iguais às dos balneários
            const y = 2.8, cx = M7(0xe9edf2), gr = M7(0x2b4379); b(corpo7, W - .01, W + .17, z - w / 2, z + w / 2, y - .24, y + .24, janela); for (let n = 1; n * .42 < w; n++) { const q = z - w / 2 + n * .42; b(corpo7, W - .05, W - .01, q - .02, q + .02, y - .25, y + .25, gr); }
            [-.26, .26].forEach(d => b(corpo7, W - .06, W - .01, z - w / 2 - .05, z + w / 2 + .05, y + d - .03, y + d + .03, cx)); [-1, 1].forEach(k => b(corpo7, W - .06, W - .01, z + k * w / 2 - .03, z + k * w / 2 + .03, y - .27, y + .27, cx));
        });
        // porta da rouparia: virada para o passeio baixo dos balneários, com um só degrau
        const PX1 = -54.92, PX2 = -53.98;
        b(corpo7, W, PX1, N - .16, N, FL, Y1 - .02, branco7); b(corpo7, PX2, F, N - .16, N, FL, FL + 2.1, branco7); b(cima7, PX2, F, N - .16, N, FL + 2.1, Y1 - .02, branco7); b(cima7, PX1, PX2, N - .16, N, FL + 2.1, Y1 - .02, branco7); // encostada ao edifício de hoje, à mesma altura
        { const o = b(corpo7, PX1, PX2, N - .08, N - .02, FL, FL + 2.08, porta7); o.geometry.translate((PX2 - PX1) / 2, 0, 0); o.position.x = PX1; o.rotation.y = 1.15; o.position.z = N - .12; } // aberta para dentro
        [PX1 - .05, PX2].forEach(x => b(corpo7, x, x + .05, N, N + .05, FL, FL + 2.12, inox7));
        b(corpo7, -55.05, F - .03, N, N + .42, .05, .3, M7(0xc9c4b8, { roughness: 1 }));
        // a meio, uma parede com passagem: à frente os equipamentos, atrás a lavagem
        b(corpo7, W + .16, -55.95, DIV - .06, DIV + .06, FL, FL + 2.3, dentro7); b(corpo7, -55, F - .16, DIV - .06, DIV + .06, FL, FL + 2.3, dentro7); b(corpo7, -55.95, -55, DIV - .06, DIV + .06, FL + 2.12, FL + 2.3, dentro7);
        // o patamar, que é o teto da casa das caldeiras, com dois degraus para lá subir
        const cimento7 = M7(0xb9b4a8, { roughness: 1 }); b(corpo7, W + .16, XP7, DIV + .06, N - .16, FL, PT, cimento7); b(corpo7, XP7, XP7 + .02, DIV + .06, N - .16, PT - .07, PT + .005, azul7); [1, 2].forEach(n => b(corpo7, XP7, XP7 + .3 * n, -33.35, -32.5, FL, PT - n * (PT - FL) / 3, cimento7));
        // parede a direito entre a rouparia e a loja, com uma porta de passagem
        b(corpo7, W + .16, -55.95, ZL - .05, ZL + .05, FL, FL + 2.3, dentro7); b(corpo7, -55, F - .16, ZL - .05, ZL + .05, FL, FL + 2.3, dentro7); b(corpo7, -55.95, -55, ZL - .05, ZL + .05, FL + 2.12, FL + 2.3, dentro7); [-55.95, -55.05].forEach(x => b(corpo7, x, x + .05, ZL - .08, ZL + .08, FL, FL + 2.12, inox7));
        { const o = new THREE.Group(); o.add(caixa(.84, 2.04, .05, porta7, .42, 1.04, 0), caixa(.12, .04, .14, inox7, .74, 1.02, 0)); o.position.set(-55.9, FL + .01, ZL + .06); o.rotation.y = -1.25; corpo7.add(o); }
        // bilheteira: um retângulo com postigo e, logo ao lado, a porta
        const L7 = Math.hypot(F - W, S2 - S1), f7 = (onde, x1, x2, y1, y2, z1, z2, m) => { const o = caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); onde.add(o); return o; };
        frente.position.set((F + W) / 2, 0, (S1 + S2) / 2); frente.rotation.y = Math.atan2(S1 - S2, W - F);
        const J1 = -1.75, J2 = .35, H7 = L7 / 2;
        f7(frente, -H7, J1, -2.95, Y1, -.16, 0, branco7); f7(frente, J2, H7, -2.95, Y1, -.16, 0, branco7);
        f7(frente, J1, J2, -2.95, 1.16, -.16, 0, branco7); f7(frente, J1, J2, 2.42, Y1, -.16, 0, branco7);
        f7(frente, -H7, H7, .3, 1.02, 0, .03, azul7);
        { // a loja, no mesmo espaço da bilheteira: só uma montra de vidro para o terraço; vende-se no postigo
            const vidroL = new THREE.MeshStandardMaterial({ color: 0xbfe3f7, transparent: true, opacity: .18, roughness: .06, metalness: .1, depthWrite: false }); b(corpo7, F - .1, F - .08, LA, LB, LP, MA, vidroL); b(cima7, F - .1, F - .08, LA, LB, MA, LT, vidroL);
            [LA, LB - .05].forEach(z => { b(corpo7, F - .17, F + .04, z, z + .05, LP, MA, azul7); b(cima7, F - .17, F + .04, z, z + .05, MA, LT, azul7); }); b(corpo7, F - .17, F + .05, LA, LB, LP - .05, LP, azul7); b(cima7, F - .17, F + .04, LA, LB, LT - .05, LT, azul7); b(corpo7, F - .95, F - .175, LA + .06, LB - .06, FL, LP - .004, M7(0xe9edf2)); // caixilho e estrado da montra
            const camisa = new THREE.Shape([[-.13, .34], [-.25, .3], [-.4, .08], [-.3, .01], [-.23, .1], [-.23, -.36], [.23, -.36], [.23, .1], [.3, .01], [.4, .08], [.25, .3], [.13, .34], [0, .27]].map(q => new THREE.Vector2(...q))), geoC = new THREE.ExtrudeGeometry(camisa, { depth: .05, bevelEnabled: false }).translate(0, 0, -.025), rodaL = Math.atan2(S1 - S2, W - F);
            const camisola7 = (x, y, z, ry, cor, faixa, e = 1) => { const g = new THREE.Group(), m = new THREE.Mesh(geoC, M7(cor, { roughness: .85 })); m.castShadow = true; g.add(m, caixa(.46, .07, .056, M7(faixa), 0, -.02, 0), caixa(.07, .08, .06, M7(0xc21d27), .11, .14, 0)); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(e); corpo7.add(g); };
            [[0x1d4f9c, 0xffffff], [0xffffff, 0x1d4f9c], [0xf28c28, 0x1d2756]].forEach(([c1, c2], n) => camisola7(-58.35 + n * .86, FL + 1.7, ZL - .1, Math.PI, c1, c2)); // na parede do fundo
            [[0x1d4f9c, 0xffffff], [0xf28c28, 0x1d2756], [0xffffff, 0x1d4f9c]].map((q, n) => [mistura(LA + .46, LB - .46, n / 2), ...q]).forEach(([z, c1, c2]) => { corpo7.add(tubo(.17, .03, inox7, -54.2, LP + .015, z), tubo(.018, .7, inox7, -54.2, LP + .36, z)); camisola7(-54.2, LP + 1.02, z, Math.PI / 2, c1, c2, 1.15); }); // na montra
            { // armário da loja, do chão ao teto, em madeira, cheio de artigos do clube para vender
                const xa = W + .17, xb = W + .62, za = Math.max(ZL - 2.5, S2 + .2), zb = ZL - .12, yt = Y1 - .03, pr = [FL + .04, FL + .5, FL + .92, FL + 1.32, FL + 1.72, FL + 2.12, FL + 2.5], artigos = [], bolas = [], cores = [0x1d4f9c, 0xffffff, 0xc21d27, 0xf28c28, 0x1d2756, 0x6fb4e6];
                b(corpo7, xa, xa + .03, za, zb, FL, yt, madeira7); [za, zb - .03].forEach(z => b(corpo7, xa, xb, z, z + .03, FL, yt, madeira7)); b(corpo7, xa, xb, za, zb, yt - .04, yt, madeira7); b(corpo7, xa, xb + .02, za, zb, FL, FL + .04, madeira7); b(corpo7, xa + .03, xb, (za + zb) / 2 - .015, (za + zb) / 2 + .015, FL, yt, madeira7);
                pr.slice(1).forEach(y => b(corpo7, xa + .03, xb, za + .03, zb - .03, y - .025, y, madeira7));
                pr.slice(0, -1).forEach((y, k) => { const tipo = k % 5; for (let n = 0; n < Math.floor((zb - za - .34) / .33) + 1; n++) { const z = za + .2 + n * .33, c = cores[(n + k * 2) % cores.length], xm = (xa + xb) / 2 + .03;
                    if (tipo === 0) [0, 1, 2].forEach(q => artigos.push([xm, y + .03 + q * .045, z, [.3, .04, .26], cores[(n + q + k) % cores.length]])); // camisolas dobradas
                    else if (tipo === 1) artigos.push([xm, y + .06, z, [.32, .1, .1], c], [xm, y + .06, z + .1, [.32, .1, .1], cores[(n + 3) % cores.length]]); // cachecóis enrolados
                    else if (tipo === 2) bolas.push([xm, y + .12, z, [.11, .11, .11], [0xffffff, 0x1d4f9c][n % 2]]); // bolas
                    else if (tipo === 3) [0, .1].forEach(d => artigos.push([xm, y + .05, z + d - .05, [.08, .1, .08], d ? 0xffffff : c])); // canecas
                    else artigos.push([xm, y + .07, z, [.26, .13, .22], c]); } }); // bonés e caixas
                corpo7.add(repetir(new THREE.BoxGeometry(1, 1, 1), M7(0xffffff, { roughness: .9 }), artigos), repetir(new THREE.IcosahedronGeometry(1, 1), M7(0xffffff, { roughness: .6 }), bolas));
            }
        }
        f7(frente, J1 - .08, J2 + .08, 1.16, 1.22, -.5, .36, M7(0xe4e6e8)); // balcão, para dentro e para fora
        f7(frente, J1, J2, 1.22, 2.42, -.09, -.07, new THREE.MeshStandardMaterial({ color: 0xbfe3f7, transparent: true, opacity: .16, roughness: .08, depthWrite: false })); [J1, J2 - .05].forEach(x => f7(frente, x, x + .05, 1.22, 2.42, -.14, .02, porta7)); f7(frente, J1, J2, 2.37, 2.42, -.14, .02, porta7);
        f7(frente, -H7 + .1, H7 - .1, 2.52, 2.59, 0, 1, beira7); // pala
        // lá dentro, uma pessoa e o computador
        f7(frente, -1.15, -.55, 1.3, 1.68, -.42, -.39, preto7); f7(frente, -1.11, -.59, 1.34, 1.64, -.43, -.42, new THREE.MeshBasicMaterial({ color: 0x3f9fd8 })); f7(frente, -.87, -.83, 1.22, 1.32, -.42, -.38, preto7); f7(frente, -.42, .08, 1.22, 1.24, -.42, -.26, preto7);
        f7(frenteCima, J1 + .1, J2 - .1, 3.02, 3.06, -1.1, -.9, new THREE.MeshBasicMaterial({ color: 0xfff3d8 }));
        boneco(frente, [-.25, .36, -.8], 0x2f7fd6, 'conversa'); // sentada
        // rouparia por dentro: o que há na de hoje, com um balcão para entregar os equipamentos
        const maquina7 = (x, z, ry, secar, y = 0) => { // a de lavar tem a faixa azul, a de secar a amarela
            const g = new THREE.Group(), branca = M7(0xf7f8fa, { roughness: .35 }), boca = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, .04, 20).rotateZ(Math.PI / 2), M7(0x2a3446, { roughness: .2 })), aro = new THREE.Mesh(new THREE.TorusGeometry(.27, .035, 6, 20).rotateY(Math.PI / 2), inox7); boca.position.set(.39, .42, 0); aro.position.set(.4, .42, 0);
            g.add(caixa(.78, .92, .88, branca, 0, .48, 0), caixa(.8, .05, .88, M7(secar ? 0xe9b23a : 0x3f9fd8), 0, .965, 0), caixa(.02, .12, .8, preto7, .38, .84, 0), boca, aro); g.position.set(x, FL + y, z); g.rotation.y = ry; corpo7.add(g);
        };
        for (let n = 0; n < 5; n++) { maquina7(W + .6, DIV - 1.2 - n * .92, 0, 0); maquina7(W + .6, DIV - 1.2 - n * .92, 0, 1, .98); } // cinco de lavar e, por cima, cinco de secar, viradas para o relvado
        { // tanque para lavar à mão, de frente para o relvado: torneira na parede, água e, à frente, a pedra de esfregar às riscas
            const tq = new THREE.Group(), X1 = 0, X2 = .8, Z1 = -.53, Z2 = .53, A7 = FL + .86, m = (Z1 + Z2) / 2, pedraT = M7(0xd9d6cd, { roughness: .9 });
            b(tq, X1, X2, Z1, Z2, FL, FL + .5, pedraT); b(tq, X1, X2, Z1, Z1 + .07, FL + .5, A7, pedraT); b(tq, X1, X2, Z2 - .07, Z2, FL + .5, A7, pedraT); b(tq, X1, X1 + .07, Z1, Z2, FL + .5, A7, pedraT); b(tq, X2 - .07, X2, Z1, Z2, FL + .5, A7, pedraT);
            b(tq, X1 + .07, X2 - .42, Z1 + .07, Z2 - .07, FL + .5, FL + .74, M7(0x6fc0e8, { roughness: .1, emissive: 0x2f86b8, emissiveIntensity: .25 }));
            const pedra7 = new THREE.Group(); pedra7.add(caixa(.42, .05, Z2 - Z1 - .14, pedraT)); for (let n = 0; n < 7; n++) pedra7.add(caixa(.022, .025, Z2 - Z1 - .2, M7(0xb3afa4), -.17 + n * .057, .035, 0)); pedra7.position.set(X2 - .25, A7 - .06, m); pedra7.rotation.z = .28; tq.add(pedra7);
            b(tq, X1 - .02, X1 + .04, m - .03, m + .03, A7, A7 + .42, inox7); b(tq, X1, X1 + .3, m - .03, m + .03, A7 + .37, A7 + .42, inox7); b(tq, X1 + .25, X1 + .3, m - .03, m + .03, A7 + .27, A7 + .4, inox7);
            tq.rotation.y = -Math.PI / 2; tq.position.set(-57.1, 0, ZL + .06); corpo7.add(tq); // encostado à parede da loja
        }
        // mesa para dobrar a roupa lavada
        b(corpo7, -54.85, F - .2, DIV - 4.6, DIV - 1.5, FL + .86, FL + .92, madeira7); [DIV - 4.55, DIV - 3.1, DIV - 1.6].forEach(z => [-54.8, F - .27].forEach(x => b(corpo7, x, x + .05, z, z + .05, FL, FL + .86, inox7)));
        [0xffffff, 0x1d4f9c, 0x6fb4e6, 0xffffff, 0xc21d27, 0x1d4f9c, 0xffffff].forEach((cor7, n) => b(corpo7, -54.65, -54.2, DIV - 4.42 + n * .41, DIV - 4.1 + n * .41, FL + .92, FL + 1.04 + (n % 3) * .06, M7(cor7)));
        const roupa7 = [], CORES7 = [0x1d4f9c, 0xffffff, 0x6fb4e6, 0x1d4f9c, 0xc21d27, 0xffffff], estante = (x1, x2, z1, z2, y0 = FL, niveis = 4, passo = .52) => { // prateleiras cheias, ao comprido de x ou de z
            const aoX = x2 - x1 > Math.abs(z2 - z1), L = aoX ? x2 - x1 : z2 - z1;
            const H7e = .12 + niveis * passo - .1; for (let k = 0; k < niveis; k++) { const y = y0 + .12 + k * passo; b(corpo7, x1, x2, z1, z2, y, y + .04, inox7); for (let q = .25, n = 0; q < L - .15; q += .42, n++) { const a = (.18 + ((n * 7 + k * 3) % 4) * .05) * passo / .52; if ((n * 5 + k * 11) % 13) roupa7.push(aoX ? [x1 + q, y + .04 + a / 2, (z1 + z2) / 2, [.34, a, .42], CORES7[(Math.floor(n / 3) + k) % 6]] : [(x1 + x2) / 2, y + .04 + a / 2, z1 + q, [.42, a, .34], CORES7[(Math.floor(n / 3) + k) % 6]]); } }
            for (let q = 0; q <= 1; q += aoX ? .5 : .25) aoX ? b(corpo7, x1 + (L - .05) * q, x1 + (L - .05) * q + .05, z1, z2, y0, y0 + H7e, inox7) : b(corpo7, x1, x2, z1 + (L - .05) * q, z1 + (L - .05) * q + .05, y0, y0 + H7e, inox7);
        };
        estante(W + .75, XP7 - .05, DIV + .1, DIV + .6, PT, 4, .5); estante(W + .2, W + .7, DIV + .1, -30.2, PT, 3, .42); estante(W + 1.2, -56.05, DIV - .62, DIV - .1); // no patamar, encostadas à divisória e à parede do fundo, abaixo das janelas; e na lavagem
        corpo7.add(repetir(new THREE.BoxGeometry(1, 1, 1), M7(0xffffff, { roughness: .9 }), roupa7));
        // balcão de entrega, à frente da porta
        b(corpo7, XP7 + .02, F - .95, -32.35, -31.8, FL, FL + 1, M7(0xf1f3f6)); b(corpo7, XP7 + .02, F - .9, -32.4, -31.75, FL + 1, FL + 1.06, madeira7); b(corpo7, XP7 + .02, F - .95, -31.79, -31.76, FL, FL + .3, azul7);
        [[-55.9, 0x1d4f9c], [-55.45, 0xffffff], [-55, 0x6fb4e6]].forEach(([x, cor7], n) => b(corpo7, x - .18, x + .18, -32.25, -31.85, FL + 1.06, FL + 1.22 + n * .05, M7(cor7)));
        boneco(corpo7, [-55.15, FL, -32.9], 0x1d4f9c, 'conversa'); boneco(corpo7, [-55.25, FL, -31.2], 0xd8452f, 'conversa', { ry: Math.PI }); boneco(corpo7, [-57.1, FL, ZL + 1.4], 0x2f7fd6, 'lava', { ry: Math.PI });
        [[-57, -35.5, 0x3f9fd8], [-56.3, -35.6, 0xf4f4f2]].forEach(([x, z, cor7]) => { b(corpo7, x - .28, x + .28, z - .22, z + .22, FL, FL + .42, M7(cor7)); b(corpo7, x - .22, x + .22, z - .17, z + .17, FL + .42, FL + .5, azul7); });
        { // por cima do postigo: letras em relevo, a mesma letra em camadas
            const relevo7 = (txt, alt, onde, x, y, z, ry) => {
                const H = 128, w = Math.ceil(txt.length * H * .78), fazer = cor7 => new THREE.MeshStandardMaterial({ alphaTest: .5, roughness: .5, map: pintar(w, H, (k, a, b2) => { k.clearRect(0, 0, a, b2); k.fillStyle = cor7; k.font = `${H * .86}px Gilroy-Bold, Arial`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(txt, a / 2, b2 / 2 + 5, a * .99); }) }), tras = fazer('#0b76a5'), cara = fazer('#1d2756'), geo = new THREE.PlaneGeometry(alt * w / H, alt, 24, 1), g = new THREE.Group();
                for (let n = 0; n <= 8; n++) { const o = new THREE.Mesh(geo, n === 8 ? cara : tras); if (n === 8) { cara.transparent = true; cara.alphaTest = .02; cara.depthWrite = false; } o.position.z = .012 + n * .013; g.add(o); }
                g.position.set(x, y, z); g.rotation.y = ry; onde.add(g);
            }, gravar7 = () => { const placaL = new THREE.Mesh(new THREE.BoxGeometry(5.2, .48, .15, 24, 1, 1), M7(0xfbfcfd, { emissive: 0xffffff, emissiveIntensity: .12 })); const xA = empurra(F), xB = empurra(W), gP = new THREE.Group(), gL = new THREE.Group(); gP.position.set((xA + xB) / 2, 0, (S1 + S2) / 2); gP.rotation.y = Math.atan2(S1 - S2, xB - xA); placaL.position.set(0, 2.88, .09); gL.position.z = .17; gP.add(placaL, gL); futuro.add(gP); rigido(gP); relevo7('LOJA CRUZADO | BILHETEIRA', .34, gL, 0, 2.87, 0, 0); rigido(gL); sujo = true; };
            document.fonts ? document.fonts.load('40px Gilroy-Bold').then(gravar7, gravar7) : gravar7();
        }
    }
    // entrada do bar fechada em vidro e alumínio: duas portas na passagem e vidro por cima do murete
    const fecho = { g: new THREE.Group(), vidros: [], folhas: [], logos: [], caixilho: new THREE.Group() };
    fecho.g.visible = false; cena.add(fecho.g); fecho.g.add(fecho.caixilho);
    {
        const X = -62.8, CHAO = -2.78, MURETE = -1.74, TOPO6 = -.58, ZP1 = -29.38, ZP2 = -27.6, ZF = -24.1, alu = mat(0xffffff, { roughness: .35, emissive: 0xffffff, emissiveIntensity: .22 }), vid = new THREE.MeshStandardMaterial({ color: 0xbfe3f7, transparent: true, opacity: .26, roughness: .05, metalness: .1, depthWrite: false, side: THREE.DoubleSide });
        const a6 = (onde, z1, z2, y1, y2, e = .07) => onde.add(caixa(e, y2 - y1, z2 - z1, alu, 0, (y1 + y2) / 2, (z1 + z2) / 2));
        fecho.caixilho.position.x = X;
        [[ZP1 - .02, ZP1 + .05], [ZP2 - .05, ZP2 + .03]].forEach(([a, b]) => a6(fecho.caixilho, a, b, CHAO, TOPO6)); a6(fecho.caixilho, ZP1, ZF, TOPO6 - .07, TOPO6 + .02, .09); a6(fecho.caixilho, ZP2, ZF, MURETE, MURETE + .06, .09);
        const N6 = 3, P6 = (ZF - ZP2) / N6; for (let n = 1; n <= N6; n++) a6(fecho.caixilho, ZP2 + P6 * n - .03, ZP2 + P6 * n + .03, MURETE, TOPO6);
        for (let n = 0; n < N6; n++) { const o = caixa(.02, TOPO6 - MURETE - .1, P6 - .05, vid, X, (TOPO6 + MURETE) / 2, ZP2 + P6 * (n + .5)); o.castShadow = false; fecho.g.add(o); fecho.vidros.push({ o, z: o.position.z }); }
        const foscoP = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide }), iF = new Image();
        iF.onload = () => { foscoP.map = pintar(512, 512, (k, a, b) => { // só branco, mais ou menos opaco, como vinil fosco
            k.clearRect(0, 0, a, b); k.drawImage(iF, 0, 0, a, b); const d = k.getImageData(0, 0, a, b), v = d.data; for (let n = 0; n < v.length; n += 4) { const luzF = (v[n] * .3 + v[n + 1] * .59 + v[n + 2] * .11) / 255; v[n + 3] *= .12 + .83 * degrau(.12, .8, luzF); v[n] = 240; v[n + 1] = 247; v[n + 2] = 251; } k.putImageData(d, 0, 0);
        }); foscoP.opacity = .9; foscoP.needsUpdate = true; sujo = true; }; iF.src = 'images/loja/brasao.webp';
        const L6 = (ZP2 - ZP1 - .12) / 2, H6 = TOPO6 - .08 - CHAO;
        [[ZP1 + .06, 1], [ZP2 - .06, -1]].forEach(([z, k]) => { // duas folhas
            const f = new THREE.Group(), q = (w, h, zz, y, m = alu, e = .05) => f.add(caixa(e, h, w, m, 0, y, k * zz));
            q(.07, H6, .035, H6 / 2); q(.07, H6, L6 - .035, H6 / 2); q(L6, .09, L6 / 2, H6 - .045); q(L6, .16, L6 / 2, .08); q(L6, .05, L6 / 2, .98); q(L6 - .12, H6 - .2, L6 / 2, H6 / 2, vid, .02); q(.03, .5, L6 - .13, 1.15, mat(0x2a3342), .12);
            const em = new THREE.Mesh(new THREE.PlaneGeometry(.66, 1.32), foscoP), uv = em.geometry.attributes.uv; for (let n = 0; n < 4; n++) uv.setX(n, uv.getX(n) / 2 + (k > 0 ? 0 : .5)); em.rotation.y = -Math.PI / 2; em.position.set(-.014, 1.12, k * (L6 - .07 - .33)); em.renderOrder = 4; f.add(em); // um só emblema do clube, grande, em fosco: metade em cada porta
            f.position.set(X, CHAO, z); fecho.g.add(f); fecho.folhas.push({ f, k });
        });
        [['images/sponsors/outros/SPORTSBAR_CORES.png', 1.5]].forEach(([src, q]) => { // só o emblema do bar, colado no vidro do meio
            const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 }), o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m), i = new Image();
            i.onload = () => { const r = i.naturalHeight / i.naturalWidth, h = 1; m.map = pintar(512, Math.round(512 * r), (k, a, b) => { k.clearRect(0, 0, a, b); k.drawImage(i, 0, 0, a, b); }); m.needsUpdate = true; o.scale.set(h / r, h, 1); sujo = true; }; i.src = src;
            o.rotation.y = -Math.PI / 2; o.position.set(X - .05, (TOPO6 + MURETE) / 2, ZP2 + P6 * q); o.renderOrder = 4; fecho.g.add(o); fecho.logos.push(o);
        });
    }
    // placar eletrónico a meio campo, alto, no terreno por trás do muro do Hospital da Luz
    const terraF = mat(0x6a5a3e, { roughness: 1, side: THREE.DoubleSide, emissive: 0x6a5a3e, emissiveIntensity: .18 }), cinzaF = mat(0xbdb6a6, { roughness: 1, side: THREE.DoubleSide }), taludeF = (pts, cor9 = terraF) => { // corte de terra a prumo, do chão até à superfície: por trás das obras vê-se terra e não o mar
        const v = []; for (let n = 1; n < pts.length; n++) { const [x1, z1] = pts[n - 1], [x2, z2] = pts[n], K = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / .4)); for (let k = 0; k < K; k++) { const a = [mistura(x1, x2, k / K), mistura(z1, z2, k / K)], b = [mistura(x1, x2, (k + 1) / K), mistura(z1, z2, (k + 1) / K)], ya = Math.max(.3, altura(...a) + .12), yb = Math.max(.3, altura(...b) + .12); v.push(a[0], -1.2, a[1], b[0], -1.2, b[1], b[0], yb, b[1], a[0], -1.2, a[1], b[0], yb, b[1], a[0], ya, a[1]); } }
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, cor9); o.receiveShadow = true; return o;
    };
    const novos = new THREE.Group(), placar = { s: -1 }; novos.visible = false; cena.add(novos);
    {
        const XP = -2.9, YP = 6.7, W9 = 6.6, H9 = 2.62, ZP9 = MURO + 3.1, CHAO9 = altura(XP, ZP9 + .3), preto9 = mat(0x10141c, { roughness: .5 }), alu9 = mat(0xc3cacf, { metalness: .5, roughness: .4 });
        const SEG7 = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg', 'afedc', 'fed', 'abfeg', 'abcefg', 'eg', 'fedg', 'afged', 'abcdeg']; // do 0 ao 9, depois G, L, P, A, r, t, E e o ª
        const digito = (c, n, x, y, w, h, cor9) => { const e = w * .2, v = { a: [x + e, y, w - 2 * e, e], d: [x + e, y + h - e, w - 2 * e, e], g: [x + e, y + h / 2 - e / 2, w - 2 * e, e], f: [x, y + e * .6, e, h / 2 - e], b: [x + w - e, y + e * .6, e, h / 2 - e], e: [x, y + h / 2 + e * .4, e, h / 2 - e], c: [x + w - e, y + h / 2 + e * .4, e, h / 2 - e] }; Object.entries(v).forEach(([k, r]) => { c.fillStyle = SEG7[n].includes(k) ? cor9 : '#161c2a'; c.fillRect(...r); }); };
        placar.pintar = (casa9, fora9, seg, golo) => {
            const c = placar.t.image.getContext('2d'), a = 1160, b = 460;
            c.fillStyle = '#070a12'; c.fillRect(0, 0, a, b); c.textAlign = 'center'; c.textBaseline = 'middle';
            c.font = '58px Gilroy-Bold, Arial'; c.fillStyle = '#ffffff'; c.fillText('CANICENSE', 225, 62); c.fillText('VISITANTE', a - 225, 62);
            digito(c, casa9, 150, 120, 150, 270, golo ? '#ffd23f' : '#ff5340'); digito(c, fora9, a - 300, 120, 150, 270, '#ff5340');
            if (golo) [10, 0, 11, 0].forEach((n, k) => digito(c, n, 388 + k * 102, 175, 78, 150, '#ffd23f')); // GOLO nos mesmos dígitos de segmentos
            else { const m9 = Math.floor(seg / 60), q9 = seg % 60; [[Math.floor(m9 / 10), 410], [m9 % 10, 492], [Math.floor(q9 / 10), 598], [q9 % 10, 680]].forEach(([n, x]) => digito(c, n, x, 190, 66, 130, '#35e08a')); c.fillStyle = '#35e08a'; c.fillRect(572, 225, 14, 14); c.fillRect(572, 272, 14, 14); digito(c, 2, 396, 352, 40, 70, '#9fd8ff'); digito(c, 17, 446, 350, 22, 34, '#9fd8ff'); [12, 13, 14, 15, 16].forEach((n, k) => digito(c, n, 510 + k * 53, 352, 40, 70, '#9fd8ff')); }
            placar.t.needsUpdate = true;
        };
        placar.hora = d => { // o placar desligado: só as horas, mais pequenas, com os dois pontos a piscar
            const c = placar.t.image.getContext('2d'), a = 1160, b = 460; c.fillStyle = '#05070c'; c.fillRect(0, 0, a, b);
            const n = [d.getHours(), d.getMinutes()].map(v => String(v).padStart(2, '0')).join(''), W = 90, xs = [340, 450, 620, 730];
            [...n].forEach((q, k) => digito(c, +q, xs[k], 140, W, 180, '#35e08a')); if (d.getSeconds() % 2 === 0) { c.fillStyle = '#35e08a'; c.fillRect(571, 192, 18, 18); c.fillRect(571, 250, 18, 18); } // só horas e minutos; os dois pontos piscam ao segundo
            placar.t.needsUpdate = true;
        };
        placar.t = pintar(1160, 460, () => {}); placar.pintar(1, 1, 4471, false); placar.zona = [XP, ZP9, CHAO9];
        const ecra = new THREE.Mesh(new THREE.PlaneGeometry(W9, H9), new THREE.MeshBasicMaterial({ map: placar.t, toneMapped: false })); ecra.rotation.y = Math.PI; ecra.position.set(XP, YP, ZP9); const pg9 = new THREE.Group(); pg9.userData.vivo = true; novos.add(pg9); placar.ecra = ecra; placar.chao = CHAO9; placar.y = YP;
        // constrói-se à vista: primeiro as sapatas, depois sobem os postes, a seguir o painel e por fim a faixa e o ecrã a acender
        const quadro9 = new THREE.Group(); quadro9.position.set(XP, YP - H9 / 2 - .12, ZP9); quadro9.add(caixa(W9 + .24, H9 + .24, .3, preto9, 0, H9 / 2 + .12, .16)); ecra.position.set(0, H9 / 2 + .12, 0); quadro9.add(ecra); pg9.add(quadro9);
        placar.postes = [-2.1, 2.1].map(d => { const h = YP - CHAO9 + .6, o = caixa(.26, h, .26, alu9, 0, h / 2, 0), g9 = new THREE.Group(); g9.position.set(XP + d, CHAO9 - .6, ZP9 + .3); g9.add(o); pg9.add(g9); return g9; });
        placar.sapatas = [-2.1, 2.1].map(d => { const o = caixa(.8, .7, .8, mat(0xb5b2aa), XP + d, altura(XP + d, ZP9 + .3) + .05, ZP9 + .3); pg9.add(o); return o; }); placar.quadro = quadro9; // postes assentes no terreno, atrás do muro
        // faixa do clube por cima
        placar.faixa = caixa(W9 + .24, .34, .32, mat(0x1d4f9c), XP, YP + H9 / 2 + .28, ZP9 + .16); pg9.add(placar.faixa);
        { // obra: primeiro desenha-se em linhas de luz, de baixo para cima; depois um feixe sobe e deixa-o pronto; por fim o ecrã acende
            const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 99), clipL = new THREE.Plane(new THREE.Vector3(0, -1, 0), 99), copias = new Map(), linhas = new THREE.Group(), luzL = new THREE.LineBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0, clippingPlanes: [clipL], toneMapped: false });
            pg9.updateMatrixWorld(true); pg9.traverse(o => { if (!o.isMesh) return; if (!copias.has(o.material)) { const m = o.material.clone(); m.clippingPlanes = [clip]; copias.set(o.material, m); } o.material = copias.get(o.material); const l = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry), luzL); l.matrixAutoUpdate = false; l.matrix.copy(o.matrixWorld); linhas.add(l); });
            const feixe = new THREE.Mesh(new THREE.BoxGeometry(W9 + 1.4, .05, 1.2), new THREE.MeshBasicMaterial({ color: 0xcff1ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); feixe.position.set(XP, 0, ZP9 + .2);
            const brilho = new THREE.Mesh(new THREE.PlaneGeometry(W9 + 2.4, 1.6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, map: pintar(256, 64, (c, a, b) => { const g = c.createLinearGradient(0, 0, 0, b); g.addColorStop(0, 'rgba(140,220,255,0)'); g.addColorStop(.5, 'rgba(170,230,255,1)'); g.addColorStop(1, 'rgba(140,220,255,0)'); c.fillStyle = g; c.fillRect(0, 0, a, b); }) })); brilho.position.set(XP, 0, ZP9 - .05);
            linhas.userData.vivo = feixe.userData.vivo = brilho.userData.vivo = true; novos.add(linhas, feixe, brilho); Object.assign(placar, { clip, clipL, luzL, feixe, brilho, base: CHAO9 - .7, topo: YP + H9 / 2 + .6 });
            // agora monta-se como um ecrã de verdade: sobem os postes e os módulos de LED chegam um a um e encaixam; depois acende da esquerda para a direita
            const NC = 8, NL = 3, mod = mat(0x161b26, { roughness: .4, metalness: .2 }), aroM = new THREE.MeshBasicMaterial({ color: 0x5fc8ff, toneMapped: false }), mods = []; let s9 = 7; const R = () => (s9 = (s9 * 16807) % 2147483647) / 2147483647;
            for (let l = 0; l < NL; l++) for (let c = 0; c < NC; c++) { const g = new THREE.Group(), w = (W9 + .24) / NC, h = (H9 + .24) / NL, x = XP + (W9 + .24) / 2 - w * (c + .5), y = YP - (H9 + .24) / 2 + h * (l + .5); g.add(caixa(w - .03, h - .03, .3, mod, 0, 0, 0), new THREE.Mesh(new THREE.PlaneGeometry(w - .05, h - .05), aroM)); g.children[1].position.z = -.16; g.children[1].rotation.y = Math.PI; g.userData.vivo = true; novos.add(g); mods.push({ g, alvo: new THREE.Vector3(x, y, ZP9 + .16), de: new THREE.Vector3(x + (R() - .5) * 6, y + 7 + R() * 4, ZP9 + 2 + R() * 3), rot: (R() - .5) * 2, t0: 1900 + (l * NC + (l % 2 ? NC - 1 - c : c)) * 85 }); }
            const cortina = new THREE.Mesh(new THREE.PlaneGeometry(W9, H9).translate(-W9 / 2, 0, 0), new THREE.MeshBasicMaterial({ color: 0x05070c, toneMapped: false })); cortina.rotation.y = Math.PI; cortina.position.set(XP - W9 / 2, YP, ZP9 - .02); cortina.userData.vivo = true; novos.add(cortina);
            mods.forEach(m => { m.g.visible = false; }); cortina.visible = false; Object.assign(placar, { mods, aroM, cortina });
        }
    }
    { // bancos dos suplentes novos: concha de vidro, assentos estofados com encosto alto e luz quente
        const alu9 = mat(0xdfe4e9, { metalness: .5, roughness: .3 }), azul9 = mat(0x2f6fd0, { roughness: .75, emissive: 0x2f6fd0, emissiveIntensity: .18 }), azulE = mat(0x16306e, { roughness: .7 }), branco9 = mat(0xf7f8fa), vid9 = new THREE.MeshStandardMaterial({ color: 0x9fd6f5, transparent: true, opacity: .24, roughness: .05, metalness: .1, side: THREE.DoubleSide, depthWrite: false }), luz9 = new THREE.MeshBasicMaterial({ color: 0xfff0cf });
        const curva9 = []; for (let n = 0; n <= 12; n++) { const a = n / 12 * Math.PI * .52; curva9.push([-.25 + Math.cos(a) * 1.2, 1.15 + Math.sin(a) * 1.15]); } curva9.unshift([.95, 0]); curva9.push([-1.05, 2.22]);
        const casca = (e, larg, m, x) => { const fora9 = curva9, dentro9 = curva9.map(([z, y]) => [z - (z > -.2 ? e : 0), y - (y > 1.2 ? e : 0)]).reverse(), g = new THREE.ExtrudeGeometry(new THREE.Shape([...fora9, ...dentro9].map(([z, y]) => new THREE.Vector2(-z, y))), { depth: larg, bevelEnabled: false }); g.rotateY(Math.PI / 2); const o = new THREE.Mesh(g, m); o.position.x = x; return o; };
        const brasaoB = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), iB = new Image(); iB.onload = () => { brasaoB.map = pintar(256, 256, (k, a, b) => { k.clearRect(0, 0, a, b); k.drawImage(iB, 0, 0, a, b); }); brasaoB.opacity = 1; brasaoB.needsUpdate = true; sujo = true; }; iB.src = 'images/loja/brasao.webp';
                const preto9 = mat(0x1b1f27, { roughness: .6 });
        const borracha = larg => new THREE.MeshStandardMaterial({ roughness: .95, map: (() => { const t = pintar(256, 256, (c, a, b) => { c.fillStyle = '#4a505a'; c.fillRect(0, 0, a, b); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const X = x * 32 + 16, Y = y * 32 + 16; c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(X + 1.5, Y + 2, 9, 0, 7); c.fill(); c.fillStyle = '#5b626d'; c.beginPath(); c.arc(X, Y, 8.5, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.arc(X - 2, Y - 2.5, 4, 0, 7); c.fill(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(larg / .42, 1.86 / .42); return t; })() });
        const ASSENTO = (() => { // o assento: uma superfície curva da dobra do joelho ao cimo da cabeça, com abas dos lados, gomos cosidos nas costas e casco por trás
            const curva = new THREE.CatmullRomCurve3([[.11, .435], [.03, .47], [.0, .53], [.045, .585], [.14, .602], [.3, .585], [.44, .568], [.53, .6], [.562, .7], [.565, .85], [.583, 1], [.612, 1.16], [.636, 1.3], [.64, 1.4], [.638, 1.5], [.655, 1.6], [.7, 1.655]].map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal'), NU = movel ? 20 : 32, NV = movel ? 44 : 76;
            const larg = [[0, .27], [.1, .295], [.36, .3], [.46, .285], [.6, .3], [.72, .285], [.79, .235], [.84, .172], [.9, .158], [.96, .15], [1, .12]], meia = v => { for (let i = 1; i < larg.length; i++) if (v <= larg[i][0]) return mistura(larg[i - 1][1], larg[i][1], suave((v - larg[i - 1][0]) / (larg[i][0] - larg[i - 1][0]))); return .12; };
            const deg = (a, b, x) => suave(limita((x - a) / (b - a))), aba = v => .034 * deg(.1, .2, v) * (1 - deg(.4, .46, v)) + .062 * deg(.44, .54, v) * (1 - deg(.7, .8, v)) + .012 * deg(.84, .88, v), GOMOS = [.5, .553, .606, .659, .712], COXA = [.2, .27, .34];
            const alt = (u, v) => { const e = Math.abs(u), q = limita((e - .8) / .2), centro = 1 - deg(.5, .62, e); return aba(v) * deg(.52, .8, e) - .062 * (1 - Math.sqrt(Math.max(0, 1 - q * q))) - .011 * Math.exp(-Math.pow((e - .56) / .028, 2)) - centro * (GOMOS.reduce((s9, g9) => s9 + .012 * Math.exp(-Math.pow((v - g9) / .0065, 2)), 0) + COXA.reduce((s9, g9) => s9 + .008 * Math.exp(-Math.pow((v - g9) / .0065, 2)), 0)) + centro * .01 * deg(.46, .5, v) * (1 - deg(.72, .76, v)); };
            const ponto = (u, v, fora) => { const P = curva.getPointAt(v), T = curva.getTangentAt(v); return [u * meia(v), P.y + T.z * fora, P.z - T.y * fora]; };
            const folha = (f, vira) => { const pos = [], uv = [], ind = []; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const t = i / NU * 2 - 1, u = Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.25)), v = j / NV; pos.push(...ponto(u, v, f(u, v))); uv.push((u + 1) / 2, v); if (i && j) { const q = j * (NU + 1) + i, a = q - 1, b = q - NU - 1, c = b - 1; vira ? ind.push(c, b, a, b, q, a) : ind.push(c, a, b, b, a, q); } } const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals(); return g; };
            const frente = folha(alt, false), costas = folha((u, v) => -.062 - .03 * Math.sqrt(Math.max(0, 1 - u * u)) * deg(0, .08, v) * (1 - deg(.95, 1, v)), true);
            const fio = k => { const pts = []; for (let j = 0; j <= 40; j++) { const v = mistura(.06, .775, j / 40); pts.push(new THREE.Vector3(...ponto(k * .56, v, alt(k * .56, v) + .006))); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), movel ? 36 : 60, .0055, 5); }, f1 = fio(1), f2 = fio(-1), vivo = new THREE.BufferGeometry(); // o vivo branco que contorna as abas
            { const n1 = f1.attributes.position.count; ['position', 'normal'].forEach(q => vivo.setAttribute(q, new THREE.Float32BufferAttribute([...f1.attributes[q].array, ...f2.attributes[q].array], 3))); vivo.setIndex([...f1.index.array, ...Array.from(f2.index.array, i => i + n1)]); }
            const tecido = (centro, lado, brasao) => { const PX = 512, PY = 1536, tela = document.createElement('canvas'); tela.width = PX; tela.height = PY; const tx = new THREE.CanvasTexture(tela); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const c = tela.getContext('2d'), Y = v => PY * (1 - v), X = u => PX * (u + 1) / 2;
                const desenha = im => { c.fillStyle = lado; c.fillRect(0, 0, PX, PY); c.fillStyle = centro; c.fillRect(X(-.56), Y(.775), X(.56) - X(-.56), Y(0) - Y(.775));
                    for (let i = 0; i < 9000; i++) { c.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; c.fillRect(Math.random() * PX, Math.random() * PY, 2, 2); } // trama do tecido
                    c.fillStyle = 'rgba(0,0,0,.2)'; for (let y = Y(.77); y < Y(.12); y += 13) for (let x = X(-.5) + (Math.round(y / 13) % 2) * 6; x < X(.5); x += 13) { c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); } // tecido furado, que respira
                    const sulco = (v, e = 9) => { const g = c.createLinearGradient(0, Y(v) - e, 0, Y(v) + e); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,8,30,.6)'); g.addColorStop(1, 'rgba(255,255,255,.12)'); c.fillStyle = g; c.fillRect(X(-.56), Y(v) - e, X(.56) - X(-.56), e * 2); c.setLineDash([9, 6]); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.55)'; [-e - 3, e + 3].forEach(d => { c.beginPath(); c.moveTo(X(-.52), Y(v) + d); c.lineTo(X(.52), Y(v) + d); c.stroke(); }); c.setLineDash([]); }; GOMOS.forEach(v => sulco(v)); COXA.forEach(v => sulco(v, 7));
                    [-1, 1].forEach(k => { const x = X(k * .56), g = c.createLinearGradient(x - 22, 0, x + 22, 0); g.addColorStop(0, 'rgba(0,6,26,0)'); g.addColorStop(.5, 'rgba(0,6,26,.6)'); g.addColorStop(1, 'rgba(0,6,26,0)'); c.fillStyle = g; c.fillRect(x - 22, Y(.79), 44, Y(0) - Y(.79)); c.setLineDash([9, 6]); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(X(k * .84), Y(.77)); c.lineTo(X(k * .84), Y(.1)); c.stroke(); c.setLineDash([]); });
                    [[.44, .06, .6], [.8, .03, .45], [0, .05, .5]].forEach(([v, d, k]) => { const g = c.createLinearGradient(0, Y(v + d), 0, Y(v - d)); g.addColorStop(0, 'rgba(0,4,20,0)'); g.addColorStop(.5, `rgba(0,4,20,${k})`); g.addColorStop(1, 'rgba(0,4,20,0)'); c.fillStyle = g; c.fillRect(0, Y(v + d), PX, Y(v - d) - Y(v + d)); }); // sombra na dobra das costas e no pescoço
                    if (im) { const h = Y(.853) - Y(.945), l = h * .185 / .13 * im.naturalWidth / im.naturalHeight * 1.12 * (brasao ? 1.16 : 1); c.drawImage(im, PX / 2 - l / 2 * 1.0, Y(.945), l, h); }
                    tx.needsUpdate = true; sujo = true; }; desenha(); if (brasao) { const im = new Image(); im.onload = () => desenha(im); im.src = 'images/loja/brasao.webp'; } return new THREE.MeshStandardMaterial({ map: tx, roughness: .82, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: .1 }); };
            const casco9 = c => mat(c, { roughness: .38, metalness: .05 });
            return { frente, costas, vivo, nosso: { estofo: tecido('#2360c4', '#14285f', true), casco: casco9(0x101f4d), vivo: mat(0xf4f6fa, { roughness: .6 }) }, arb: { estofo: tecido('#3b414d', '#23272f', false), casco: casco9(0x1b1f27), vivo: mat(0xaab2bd, { roughness: .6 }) } };
        })();
        const bancoNovo = ([x, fim], nome, arb) => { // treze lugares, mais um do que hoje; dois no dos árbitros
            const w = x - fim, lug = arb ? 2 : 13, PB = arb ? .78 : (w - .2) / 13, eB = arb ? 1 : .86 /* assentos mais estreitos, com meio metro */, g = new THREE.Group(), p = (a, b, c, m, px, py, pz) => { const o = caixa(a, b, c, m, px, py, pz); g.add(o); return o; };
            const vidroC = casca(.03, w - .1, vid9, -w / 2 + .05); vidroC.castShadow = false; g.add(vidroC);
            Array.from({ length: Math.round(w / 2.2) + 1 }, (_, k, q = Math.round(w / 2.2)) => -w / 2 + (w - .07) * k / q).forEach(d => g.add(casca(.09, .07, alu9, d)));
            [-w / 2 + .02, w / 2 - .06].forEach(d => { const lado = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-.3, .05], ...curva9, [-.3, 2.2]].map(([z, y]) => new THREE.Vector2(-z, y))), { depth: .04, bevelEnabled: false }).rotateY(Math.PI / 2), vid9); lado.position.x = d; lado.castShadow = false; g.add(lado); p(.06, .55, 1.2, azulE, d + .02, .33, .3); });
            p(w, .12, 1.9, mat(0xb9bec6, { roughness: .9 }), 0, .06, 0); p(w, .6, .06, azulE, 0, .42, .84);
            const xs = Array.from({ length: lug }, (_, i) => (i - (lug - 1) / 2) * PB), D9 = arb ? ASSENTO.arb : ASSENTO.nosso; // assentos estofados iguais, cada um numa peça só
            g.add(repetir(ASSENTO.frente, D9.estofo, xs.map(X => [X, 0, 0, [eB, 1, 1]]), true), repetir(ASSENTO.costas, D9.casco, xs.map(X => [X, 0, 0, [eB, 1, 1]]), true), repetir(ASSENTO.vivo, D9.vivo, xs.map(X => [X, 0, 0, [eB, 1, 1]]), true));
            const T9 = Math.min(w - .2, xs.at(-1) - xs[0] + .6), pes = Array.from({ length: Math.max(2, Math.round(T9 / 1.45) + 1) }, (_, k, q) => -T9 / 2 + .16 + (T9 - .32) * k / (Math.max(2, Math.round(T9 / 1.45) + 1) - 1)); [.2, .44].forEach(z => p(T9, .06, .06, alu9, (xs[0] + xs.at(-1)) / 2, .37, z)); xs.forEach(X => [-.15, .15].forEach(d => p(.04, .1, .42, preto9, X + d, .445, .32)));
            pes.forEach(d => { const X = d + (xs[0] + xs.at(-1)) / 2; p(.05, .24, .3, alu9, X, .235, .32); p(.14, .015, .42, alu9, X, .128, .32); [.16, .48].forEach(z => { const o = tubo(.014, .02, preto9, X + .045, .14, z); g.add(o); const o2 = tubo(.014, .02, preto9, X - .045, .14, z); g.add(o2); }); }); // calha corrida em alumínio, pés com sapata e parafusos
            { const o = new THREE.Mesh(new THREE.PlaneGeometry(w - .04, 1.86).rotateX(-Math.PI / 2), borracha(w)); o.position.set(0, .1225, 0); o.receiveShadow = true; g.add(o); p(w, .03, .03, alu9, 0, .118, -.945); } // chão de borracha com pitões e perfil de alumínio na frente
            [.735, .12].forEach(y => p(w - .06, .035, .035, alu9, 0, y, .805)); Array.from({ length: Math.round(w / 1.1) - 1 }, (_, k) => -w / 2 + w * (k + 1) / Math.round(w / 1.1)).forEach(d => p(.012, .56, .012, alu9, d, .43, .808)); // remates e juntas do painel de baixo
            p(w - .3, .05, .11, alu9, 0, 2.16, -.2); p(w - .36, .02, .07, luz9, 0, 2.128, -.2); p(w, .26, .1, azulE, 0, 2.3, -1.02);
            const dizer = () => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w - .4, .2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: pintar(Math.round(250 * (w - .4)), 50, (c, a, b) => { c.clearRect(0, 0, a, b); c.fillStyle = '#ffffff'; c.font = '44px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(nome, a / 2, b / 2 + 2); }) })); o.rotation.y = Math.PI; o.position.set(0, 2.3, -1.08); g.add(o); sujo = true; };
            document.fonts ? document.fonts.load('40px Gilroy-Bold').then(dizer, dizer) : dizer();
            g.position.set(x - w / 2, 0, MURO - .1); novos.add(g); return g;
        };
        novos.userData.bancos = [bancoNovo(VAOS[0], 'G.R.C. CANICENSE'), bancoNovo(VAOS[1], 'VISITANTE')];
        { // a meio-campo, encostado ao muro: dois lugares para os árbitros
            const g = novos.userData.arbitros = bancoNovo([.26, -1.32], 'ÁRBITROS', true); g.position.z = MURO - 1; g.visible = false;
        }
        VAOS.forEach(([x, f]) => { const a = f - .6, b = x + .6, z = MURO + 1.24; novos.add(taludeF([[a, MURO + .26], [a, z], [b, z], [b, MURO + .26]], cinzaF), caixa(x - f + .3, .12, 2.1, cinzaF, (x + f) / 2, .032, MURO + .2)); }); // chão e fundo da cor do passeio, sem terra à vista
        novos.userData.muros = VAOS.map(([x, f]) => { const g = new THREE.Group(), q = (x1, x2, z1, z2) => g.add(caixa(x2 - x1, ALTO, z2 - z1, muroBranco, (x1 + x2) / 2, ALTO / 2, (z1 + z2) / 2)); q(f - .2, x + .2, MURO + .98, MURO + 1.2); q(f - .2, f - .02, MURO + .1, MURO + 1); q(x + .02, x + .2, MURO + .1, MURO + 1); novos.add(g); return g; }); // o muro passa por trás do banco
    }
    /* as três bancadas, para a vista 'por dentro': cada uma acende com a sua cor e o seu nome */
    const DIVISA = MEIO2 /* na escada entre a Central e o Sector Norte, que já não tem escadas a meio */, BANC = { g: new THREE.Group(), partes: [] }; BANC.g.visible = false; cena.add(BANC.g);
    {
        // cartões de cada bancada: nome do sector, para quem é e a lotação a contar, presos à bancada por um fio de luz
        const cartao = (gr, [t1, t2], quem, n, cor, x, y, z, base) => {
            const W = movel ? 9.6 : 7, H = W * .42, PX = 1024, PY = Math.round(PX * .42), cv = document.createElement('canvas'); cv.width = PX; cv.height = PY; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
            const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, opacity: 0 })); o.scale.set(W, H, 1); o.center.set(.5, 0); o.position.set(x, y, z); o.renderOrder = 9; BANC.g.add(o);
            const desenha = v => { const k = cv.getContext('2d'), a = PX, b = PY, r = 34; k.clearRect(0, 0, a, b); k.save(); k.beginPath(); k.roundRect(8, 8, a - 16, b - 16, r); k.fillStyle = 'rgba(8,13,36,.86)'; k.fill(); k.lineWidth = 4; k.strokeStyle = cor + '88'; k.stroke(); k.clip(); const g = k.createLinearGradient(0, 0, a, 0); g.addColorStop(0, cor + '55'); g.addColorStop(.5, cor + '00'); k.fillStyle = g; k.fillRect(0, 0, a, b); k.fillStyle = cor; k.fillRect(8, 8, 18, b - 16); k.restore();
                k.textBaseline = 'alphabetic'; k.textAlign = 'left'; k.fillStyle = 'rgba(255,255,255,.86)'; k.font = '62px Gilroy-Bold, Arial'; k.fillText(t1, 70, 104, a * .5); k.fillStyle = '#ffffff'; k.font = '108px Gilroy-Bold, Arial'; k.fillText(t2, 68, 214, a * .52); // o sector em cima, o bloco em baixo
                k.fillStyle = 'rgba(255,255,255,.18)'; k.fillRect(70, 254, a * .5, 3); k.fillStyle = cor; k.font = '50px Gilroy-Bold, Arial'; k.fillText(quem.toUpperCase(), 70, 330, a * .5);
                k.textAlign = 'right'; k.fillStyle = '#ffffff'; k.shadowColor = cor; k.shadowBlur = 30; k.font = '190px Gilroy-Bold, Arial'; k.fillText(String(v), a - 60, 262); k.shadowBlur = 0; k.fillStyle = cor; k.font = '40px Gilroy-Bold, Arial'; k.fillText('LUGARES', a - 64, 330); tex.needsUpdate = true; sujo = true; };
            const fio = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1, 6).translate(0, .5, 0), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })), ponto = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0, toneMapped: false })), aro = new THREE.Mesh(new THREE.RingGeometry(.35, .5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
            fio.position.set(x, base, z); fio.scale.y = y - base; ponto.position.set(x, base, z); aro.position.set(x, base + .02, z); BANC.g.add(fio, ponto, aro); desenha(0);
            return { gr, W, H, nome: o, k: 0, n, v: -1, desenha, fio, ponto, aro };
        };
        const fazer = () => { const e1 = CX - CL / 2, e2 = CX + CL / 2, OURO = '#ffc83d', CEU9 = '#4cc3ff', yC = movel ? 9.4 : 9.1, yB = movel ? 4.5 : 4.3; // sete blocos; os números somam os três sectores: 300, 936 e 400
            BANC.partes = [[0, ['TOPO POENTE', 'SUL'], 'Sócios', 136, OURO, (MEIO1 + e1) / 2, yC, -45.2, 7.9], [0, ['TOPO POENTE', 'CENTRAL'], 'Sócios', 28, OURO, CX, yC, -44.4, 7.2], [0, ['TOPO POENTE', 'NORTE'], 'Sócios', 136, OURO, (e2 + MEIO2) / 2, yC, -45.2, 7.9], [1, ['SECTOR', 'SUL'], 'Público', 280, CEU9, (X1 + MEIO1) / 2, yB, -38.6, 2.6], [1, ['CENTRAL', 'SUL'], 'Público', 328, CEU9, (MEIO1 + CX) / 2, yB, -38.6, 2.6], [1, ['CENTRAL', 'NORTE'], 'Público', 328, CEU9, (CX + MEIO2) / 2, yB, -38.6, 2.6], [2, ['SECTOR', 'NORTE'], 'Visitantes', 400, '#ff5a66', (MEIO2 + X2) / 2, yB, -38.6, 2.6]].map(q => cartao(...q)); sujo = true; };
        document.fonts ? document.fonts.load('40px Gilroy-Bold').then(fazer, fazer) : fazer();
    }
    /* próximos anos: uma porta na estrada, por trás da cabine de som, serve duas bancadas. De um lado, o Topo Poente dos sócios; do outro, o Sector Norte dos visitantes.
       O terreno é escavado, seguro por muros de contenção, e o chão vai sempre de nível, encostado à parede da bancada */
    /* Áreas delimitadas: uma folha de luz por cima das filas, com o contorno a desenhar-se, um impulso a correr à volta e cortinas de luz nas bordas. E as rotas dos acessos, com setas a andar. */
    const relogioH = { value: 0 }, luzH = (frag, u) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: relogioH, k: { value: 0 }, f: { value: 0 }, ...u }, vertexShader: 'attribute vec2 m; varying vec2 q; void main() { q = m; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float t, k, f; uniform vec2 T; uniform vec3 C; varying vec2 q; ' + frag });
    const fitaL = (pontos, metros, indices, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pontos.flat(), 3)); g.setAttribute('m', new THREE.Float32BufferAttribute(metros.flat(), 2)); g.setIndex(indices); const o = new THREE.Mesh(g, m); o.renderOrder = 5; o.frustumCulled = false; o.userData.vivo = true; return o; };
    const delimitar = (onde, x1, x2, frente9, fundo9, [u0, v0, sobe, n9], corH = 0x73c7ff) => { // o contorno assenta no próprio cimento: à frente da primeira fila, pelos degraus das escadas acima e junto à parede de trás
        const g = new THREE.Group(), lado9 = [[frente9, v0]]; for (let i = 0; i < n9; i++) { const u = u0 + .8 * i, v = v0 + sobe * i; lado9.push([u + .3, v], [u + .3, v + .225], [u + .785, v + .225], [u + .785, v + sobe]); } lado9.push([fundo9, v0 + sobe * n9]);
        const sobe9 = lado9.map(([u, v]) => [FRENTE - u, v + .03]), L = x2 - x1, LG = .13, yT = z => mistura(sobe9[0][1], sobe9.at(-1)[1], limita((sobe9[0][0] - z) / (sobe9[0][0] - sobe9.at(-1)[0]))) + 1.1; let s9 = 0; const V = [], M9 = [], I = [], VC = [], MC = [], IC = [];
        const troco = (a, b, dir) => { const c = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (c < 1e-4) return; const n = V.length; [[a, s9], [b, s9 + c]].forEach(([p, m]) => { V.push([p[0] - dir[0] * LG / 2, p[1], p[2] - dir[1] * LG / 2], [p[0] + dir[0] * LG / 2, p[1], p[2] + dir[1] * LG / 2]); M9.push([m, 0], [m, 1]); }); I.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); const q = VC.length; [[a, s9], [b, s9 + c]].forEach(([p, m]) => { VC.push(p, [p[0], Math.max(p[1] + .05, yT(p[2])), p[2]]); MC.push([m, 0], [m, 1]); }); if (Math.abs(b[2] - a[2]) + Math.abs(b[0] - a[0]) > 1e-3) IC.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); s9 += c; };
        const F9 = sobe9[0], T9 = sobe9.at(-1); troco([x1, F9[1], F9[0]], [x2, F9[1], F9[0]], [0, 1]); for (let i = 1; i < sobe9.length; i++) troco([x2, sobe9[i - 1][1], sobe9[i - 1][0]], [x2, sobe9[i][1], sobe9[i][0]], [1, 0]); troco([x2, T9[1], T9[0]], [x1, T9[1], T9[0]], [0, 1]); for (let i = sobe9.length - 1; i > 0; i--) troco([x1, sobe9[i][1], sobe9[i][0]], [x1, sobe9[i - 1][1], sobe9[i - 1][0]], [1, 0]);
        const T = { T: { value: new THREE.Vector2(s9, 1) }, C: { value: new THREE.Color(corH) } };
        const linha = luzH(`void main() { float P = T.x, feito = smoothstep(0., .03, k * 1.04 - q.x / P), b = smoothstep(1., .45, abs(q.y - .5) * 2.), cauda = fract(q.x / P - t * .07), pulso = pow(cauda, 14.) + pow(fract(cauda + .5), 14.); gl_FragColor = vec4(mix(C, vec3(1.), .5 + .5 * min(pulso, 1.)), feito * b * (.16 + .84 * f)); }`, T);
        const cortina = luzH(`void main() { float P = T.x, feito = smoothstep(0., .03, k * 1.04 - q.x / P), v = 1. - q.y, cauda = fract(q.x / P - t * .07), pulso = pow(cauda, 10.) + pow(fract(cauda + .5), 10.); gl_FragColor = vec4(mix(C, vec3(1.), pulso * .5), feito * v * v * (.24 + .3 * f + pulso * .5) * (.12 + .88 * f)); }`, T);
        g.add(fitaL(V, M9, I, linha), fitaL(VC, MC, IC, cortina)); [linha, cortina].forEach(m => { m.uniforms.t = relogioH; }); onde.add(g); return { g, por(k, f) { g.visible = k > .003; [linha, cortina].forEach(m => { m.uniforms.k.value = k; m.uniforms.f.value = f; }); } };
    };
    const rota = (onde, pts, larg) => { // fita no chão com setas a andar para a bancada; pts = [x, y, z]
        const V = [], M = [], I = []; let s9 = 0; pts.forEach((p, n) => { const a = pts[Math.max(0, n - 1)], b = pts[Math.min(pts.length - 1, n + 1)], u1 = [p[0] - a[0], p[2] - a[2]], u2 = [b[0] - p[0], b[2] - p[2]], l1 = Math.hypot(...u1) || 1, l2 = Math.hypot(...u2) || 1; let dx = (n ? u1[0] / l1 : 0) + (n < pts.length - 1 ? u2[0] / l2 : 0), dz = (n ? u1[1] / l1 : 0) + (n < pts.length - 1 ? u2[1] / l2 : 0); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const u = n ? u1.map(v => v / l1) : u2.map(v => v / l2), e = larg / 2 / Math.max(.55, dx * u[0] + dz * u[1]); if (n) s9 += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]); V.push([p[0] - dz * e, p[1], p[2] + dx * e], [p[0] + dz * e, p[1], p[2] - dx * e]); M.push([s9, 0], [s9, 1]); if (n) { const q = n * 2; I.push(q - 2, q, q - 1, q - 1, q, q + 1); } });
        const m = luzH(`void main() { float v = abs(q.y - .5) * 2., feito = smoothstep(0., .02, k * 1.03 - q.x / T.x); float s = fract((q.x + v * .55) / 1.15 - t * .8), seta = smoothstep(0., .06, s) * smoothstep(.36, .3, s) * step(v, .74); float borda = smoothstep(.88, .93, v); float frente = exp(-abs(k * 1.03 * T.x - q.x) * 1.2) * step(k, .999); gl_FragColor = vec4(mix(vec3(.42, .76, 1.), vec3(1.), seta), feito * clamp(.16 + seta * .95 + borda * .85 + frente, 0., 1.) * f); }`, { T: { value: new THREE.Vector2(s9, 1) } }); m.uniforms.t = relogioH; const o = fitaL(V, M, I, m); onde.add(o); return { por(k, f) { o.visible = k > .003 && f > .003; m.uniforms.k.value = k; m.uniforms.f.value = f; } };
    };
    const FB9 = [-.14, medidas.muro - .08, [0, .12, .43, 8]]; // as de baixo: da frente da fila A à parede de trás da passagem; na escada entre a Central e o Sector Norte, cada uma fica com a sua metade
    { const e1 = CX - CL / 2 - ESC_C / 2, e2 = CX + CL / 2 + ESC_C / 2, P9 = medidas.muro + PASSAGEM, FC9 = [medidas.muro + .16, P9 + 4.55, [P9, NIVEL, .44, 4]], O9 = 0xffc83d, B9 = 0x4cc3ff, m9 = .09; // cada bloco vai até ao meio da escada que o separa do seguinte
        BANC.areas = [[0, MEIO1 + .24, e1 - m9, ...FC9, O9], [0, e1 + m9, e2 - m9, medidas.muro + .16, P9 + 2.34, [P9, NIVEL, .44, 2], O9], [0, e2 + m9, MEIO2 - .24, ...FC9, O9], [1, X1 + .1, MEIO1 - m9, ...FB9, B9], [1, MEIO1 + m9, CX - m9, ...FB9, B9], [1, CX + m9, MEIO2 - m9, ...FB9, B9], [2, MEIO2 + m9, X2 - .1, ...FB9, 0xff5a66]].map(([gr, ...q]) => ({ gr, a: delimitar(cena, ...q), k: 0, f: 0 })); }
    BANC.areas.forEach(q => q.a.por(0, 0));
    { // o bloco debaixo do rato (ou do dedo): planos à altura das cadeiras
        const P9 = medidas.muro + PASSAGEM, e1 = CX - CL / 2 - ESC_C / 2, e2 = CX + CL / 2 + ESC_C / 2, cimaP = [[P9 - .1, NIVEL + .5], [P9 + 3.3, NIVEL + 2.3]], baixoP = [[-.15, .5], [6.6, 4]], alvosB = [[MEIO1, e1, cimaP], [e1, e2, [cimaP[0], [P9 + 1.7, NIVEL + 1.4]]], [e2, MEIO2, cimaP], [X1, MEIO1, baixoP], [MEIO1, CX, baixoP], [CX, MEIO2, baixoP], [MEIO2, X2, baixoP]].map(([a, b, [[u1, v1], [u2, v2]]], n) => { const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([a, v1, FRENTE - u1, b, v1, FRENTE - u1, b, v2, FRENTE - u2, a, v1, FRENTE - u1, b, v2, FRENTE - u2, a, v2, FRENTE - u2], 3)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); o.userData.n = n; return o; });
        const raioB = new THREE.Raycaster(), pontoB = new THREE.Vector2(), qualB = e => { if (!BANC.g.visible || BANC.k9 < .6 || e.target.closest?.('button, a, .est-placa')) return -1; const q = tela.getBoundingClientRect(); if (e.clientX < q.left || e.clientX > q.right || e.clientY < q.top || e.clientY > q.bottom) return -1; pontoB.set((e.clientX - q.left) / q.width * 2 - 1, 1 - (e.clientY - q.top) / q.height * 2); raioB.setFromCamera(pontoB, camara); const h = raioB.intersectObjects(alvosB, false)[0], n = h ? h.object.userData.n : -1, f = faseB(); return n >= 0 && (f === 3 || BANC.areas[n].gr === f) ? n : -1; };
        BANC.toque = -1; let xT = null; addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !BANC.g.visible) return; const n = e.buttons ? BANC.toque : qualB(e); if (n !== BANC.toque) { BANC.toque = n; sujo = true; } tela.style.cursor = n >= 0 ? 'pointer' : ''; }, { passive: true });
        addEventListener('pointerdown', e => { xT = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]; }, { passive: true }); addEventListener('pointerup', e => { if (!xT || !BANC.g.visible || Math.hypot(e.clientX - xT[0], e.clientY - xT[1]) > 9 || e.target.closest?.('button, a')) return; const n = qualB(e); BANC.toque = n === BANC.toque ? -1 : n; sujo = true; }, { passive: true }); // no telemóvel, um toque no bloco
    }
    const TN = { g: new THREE.Group(), passos: [], pedras: [], via: false, corte: { value: 0 } }; TN.g.visible = false; cena.add(TN.g); cena.add(cena.userData.muroEstrada);
    {
        const piso9 = mat(0xbdb6a6, { roughness: 1 }), cinza9 = mat(BETAO, { roughness: 1 }) /* só os degraus e os patamares das escadas: o cinzento liso do Topo Poente. O chão é igual ao passeio junto ao relvado */, muro9 = mat(0xc9c6bf, { roughness: 1 }), terra9 = mat(0x6a4a38, { roughness: 1 }), galvaN = mat(0x9aa3a9, { metalness: .4, roughness: .5 }), poste9 = mat(0xaaa294, { roughness: 1 });
        const luzM = new THREE.MeshBasicMaterial({ color: 0xffe9c2 }), aroM = mat(0x2b2f33, { metalness: .4, roughness: .5 }); TN.luzes = [];
        const luzP = (g, x, y, z, nx, nz) => { const o = new THREE.Group(), ao = nz ? caixa(.3, .1, .03, aroM, 0, 0, 0) : caixa(.03, .1, .3, aroM, 0, 0, 0), lu = nz ? caixa(.24, .05, .01, luzM, 0, 0, nz * .012) : caixa(.01, .05, .24, luzM, nx * .012, 0, 0); ao.userData.vivo = lu.userData.vivo = o.userData.vivo = true; o.add(ao, lu); const b = new THREE.Vector3(x + nx * .005, y, z + nz * .005); o.position.copy(b); g.add(o); TN.luzes.push([o, TN.passos.indexOf(g), nx, nz, b]); }; // luz embutida: a face da parede em (x, z), a apontar para (nx, nz); na animação sai de dentro da parede
        const passo9 = () => { const g = new THREE.Group(); TN.g.add(g); TN.passos.push(g); return g; }, b9 = (g, x1, x2, y1, y2, z1, z2, m) => { const o = caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); g.add(m === piso9 ? passeioP(o) : m === cinza9 ? passeioP(o, 3) : o); return o; };
        const varanda = (g, pts, ult = true) => { // guarda branca corrida: pts = [x, z, y]
            [[1.05, .06], [.7, .04], [.35, .04]].forEach(([h, e]) => g.add(canos(pts.map(([x, z, y]) => [x, y + h, z]), e / 2 + .003, ferro)));
            pts.forEach(([x, z, y], n) => { const m = pts[n + 1], N = m ? Math.max(1, Math.round(Math.hypot(m[0] - x, m[1] - z) / 1.5)) : 1; for (let k = 0; k < (m ? N : ult ? 1 : 0); k++) g.add(tubo(.03, 1.06, ferro, m ? mistura(x, m[0], k / N) : x, (m ? mistura(y, m[2], k / N) : y) + .52, m ? mistura(z, m[1], k / N) : z)); });
        };
        const berma9 = x => { let m = null; for (let u = x - 3; u < x + 3; u += .05) { const e = BERMA(u); if (!m || Math.abs(e.x - x) < Math.abs(m.x - x)) m = e; } return m; };
        const YP = 6.4, YB = TOPO2 /* ao nível da bancada: com as escoras quase a prumo, passa-se de pé por fora delas */, ZF = -56, ZW = FRENTE - FUNDO + .02, ZN = FRENTE - FUNDO2, ZE = ZN - 2.95, XA = -2.9, XB = .1, CG = (XA + XB) / 2 /* o portão, de correr */, XL = -11.54, A0 = -11.75, E0 = -2.35 /* os lugares começam mais acima, para o passeio dar a volta ao poste de betão da rua */, E1 = E0 - 1.95 /* a faixa de manobra ao lado do lugar de deficientes */, LG9 = [4.95, 3.54, 3.54, 3.54] /* a frente de cada lugar, ao longo da estrada: o primeiro é o largo */, U9 = LG9.reduce((l, w) => [...l, l.at(-1) + w], [E0]), B0 = U9[4] + .35, LT9 = 2.05 /* o patamar de cima, da largura da porta */, XC1 = MEIO2 + .5, XC2 = MEIO2 + 3.5, XD0 = 11, XD1 = 13.1, XD2 = 14.3, XD3 = 16.4, YM = (YP + YB) / 2 /* a descida para o Sector Norte, em dois lanços com patamar, ainda por trás da Central */, XV = 34.35, XD = 35.3, eA = berma9(XA), eB = berma9(XB), YR = YP;
        const T0 = -46, cru9 = Array.from({ length: 154 }, (_, n) => BERMA(-50 + n * .5)).sort((a, b) => a.x - b.x), TAB = Array.from({ length: 138 }, (_, n) => { const x = T0 + n * .5, i = Math.max(1, cru9.findIndex(e => e.x >= x)), a = cru9[i - 1], b = cru9[i], k = limita((x - a.x) / (b.x - a.x)); return Object.fromEntries(['y', 'z', 'dx', 'dz'].map(c => [c, mistura(a[c], b[c], k)])); }), daTab = (x, c) => { const u = limita((x - T0) / .5, 0, 136.99), n = Math.floor(u); return mistura(TAB[n][c], TAB[n + 1][c], u - n); }, ruaY = x => daTab(x, 'y') + .374, ruaZ = x => daTab(x, 'z') - .5 /* a beira do alcatrão */, ZT = ZF - .2 /* até onde vão o átrio e os lugares */;
        const XN9 = (() => { let a = -9, b = -4; for (let n = 0; n < 30; n++) { const m = (a + b) / 2; ruaY(m) + .15 < YP ? a = m : b = m; } return a; })(); /* onde o passeio chega à altura do portão */  const entradaU = (x, z) => { let u = x; for (let k = 0; k < 4; k++) u = x - (z - ruaZ(u)); return u; }; const BX9 = 2.25 /* a que distância da estrada fica o rebaixo, ao lado do lugar de deficientes */, baixa9 = (x, z, so) => { const u = entradaU(x, z), z9 = z - ruaZ(x), s9 = Math.abs(z9 - BX9) * 1.414, p9 = Math.max(0, E0 - u) * .707; return limita((1.05 - s9) / .45) * (so ? 1 : limita(1 - (p9 - .06) / 1.3)); }, cimaE = (x, z) => ruaY(x) + .15 - .131 * baixa9(x, z); const solo = (x, z) => { // o chão: o átrio nivelado pelo portão, a ligar à estrada; os quatro lugares todos no mesmo plano, a subir com ela
            const u = entradaU(x, z); if (u > E0 + .16) return ruaY(x); const cima = cimaE(x, z); if (u > E1 || x < -5.5) return cima; const fz = ZT - z, fx = Math.max(0, XA - x, x - XB), F = YP + .2 * Math.max(0, Math.hypot(fx, fz) - .5), k = limita(.5 + (F - cima) / .1); return mistura(F, cima, k) - .025 * k * (1 - k) * 2; /* dois planos lisos: o passeio, que sobe com a estrada, e à frente do portão uma descida suave até à soleira */ }, FP = [-43.7, -31.4, -30.4, -9.15, -8.75] /* o passeio do portão ao átrio: junto à estrada, a alargar, e por trás dos quatro lugares ao comprido */, XP = FP[4], fundoP = x => mistura(1.55, 3.68, limita((x + 33.4) / 1.2));
        TN.limpa = (x, z) => x > -43.9 && x < A0 && z > ruaZ(x) - .4 && z < ruaZ(x) + fundoP(x) + 1.1 || x > A0 - .5 && z < ZF + .6 && z > ruaZ(limita(x, A0, 21)) - .4 && entradaU(x, z) < U9[4] + 1;
        { const [a, b, c] = [A0, (A0 + B0) / 2, B0], [p, q, w] = [a, b, c].map(x => daTab(x, 'z') - .55), d1 = (q - p) / (b - a), d2 = ((w - q) / (c - b) - d1) / (c - a); TN.linhaR = [p - d1 * a + d2 * a * b, d1 - d2 * (a + b), d2]; } { const [a, b, c] = [-43.7, -27.7, A0], [p, q, w] = [a, b, c].map(x => ruaZ(x)), d1 = (q - p) / (b - a), d2 = ((w - q) / (c - b) - d1) / (c - a); TN.linhaP = [p - d1 * a + d2 * a * b, d1 - d2 * (a + b), d2]; } // a berma, para o corte da terra e da rede acompanhar a curva
        TN.caixas = [[A0 - .02, B0 + .02, -63, ZF], [XL - .2, XC2, ZF - .2, ZW], [MEIO2 + .02, XC2, ZF, ZN], [XC1, X2 + .1, ZE, ZN], [X2, X2 + 14.6, (ZE + ZN) / 2 - 1.07, (ZE + ZN) / 2 + 1.07], [X2 + .3, X2 + 16.1, (ZE + ZN) / 2 - 1.2, -31.5]]; // o que se escava
        const LINHA_E = x => -54.93 + .3406 * (x - 44) /* a berma da estrada, por trás do Sector Norte */, chaoT = (x, z) => aterro(x, z) + .16, cimoT = (x, z) => Math.max(chaoT(x, z), chaoT(x, z - .5)), contencao = (g, pts, fundo, piso, sempre, direito) => { // muro de contenção, meio metro acima da terra e sem varanda
            const q = []; pts.forEach((p, n) => { const m = pts[n + 1]; const N = m ? Math.max(1, Math.ceil(Math.hypot(m[0] - p[0], m[1] - p[1]) / 1.2)) : 1; for (let k = 0; k < (m ? N : 1); k++) q.push(m ? [mistura(p[0], m[0], k / N), mistura(p[1], m[1], k / N)] : p); });
            let y = q.map(([x, z]) => cimoT(x, Math.min(z, ZE - 1.2))); for (let v = 0; v < 5; v++) y = y.map((a, n) => (y[Math.max(0, n - 1)] + a * 2 + y[Math.min(y.length - 1, n + 1)]) / 4 + .012); let topo = q.map(([x, z], n) => [x, z, Math.max(y[n], piso + .12) + .5]); if (direito) { const tM = Math.max(...topo.map(t => t[2])), t0 = topo[0][2], nM = topo.length - 1; const iC = Math.max(1, topo.findIndex(([x, z]) => Math.abs(x - pts[1][0]) < .01 && Math.abs(z - pts[1][1]) < .01)), tC = Math.max(...topo.slice(0, iC + 1).map((t, n) => t0 + (t[2] - t0) / Math.max(.05, n / iC))), tF = TOPO2 + 3.3, iE = topo.findIndex(([x, z]) => Math.abs(x - pts[2][0]) < .01 && Math.abs(z - pts[2][1]) < .01); topo = topo.map(([x, z], n) => [x, z, n <= iC ? mistura(t0, Math.min(tC, tM + .3), n / iC) : mistura(Math.min(tC, tM + .3), tF, limita((n - iC) / (iE - iC)))]); TN.topoMuro = tF; } // direito: começa baixo, só meio metro acima da terra, e vai subindo sempre a direito até ao canto
            g.add(prisma(topo.map(([x, z, t]) => [x, z, fundo, t]), .22, muro9), prisma(topo.map(([x, z, t]) => [x, z, t, t + .06]), .3, piso9));
        };
        const degraus9 = (g, x1, x2, z1, z2, ya, yb, emX) => { const n = Math.round(Math.abs(ya - yb) / .17), dy = (yb - ya) / n, base = Math.min(ya, yb) - .9; for (let k = 0; k < n; k++) { const y = yb < ya ? ya + (k + 1) * dy : ya + (k + 1) * dy, a = k / n, b = (k + 1) / n; emX ? b9(g, Math.min(mistura(x1, x2, a), mistura(x1, x2, b)), Math.max(mistura(x1, x2, a), mistura(x1, x2, b)) + .001, base, y, z1, z2, cinza9) : b9(g, x1, x2, base, y, Math.min(mistura(z1, z2, a), mistura(z1, z2, b)), Math.max(mistura(z1, z2, a), mistura(z1, z2, b)) + .001, cinza9); } }; // todos os degraus do mesmo cinzento, sem alternar cores
        const laje9 = (g, pts, y0, y1, m = piso9) => { const o = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0), m); o.receiveShadow = true; g.add(passeioP(o)); return o; };
        const corrimao9 = (g, pts, k) => { // corrimão das escadas, a 90 cm, preso à parede; k: para que lado fica a parede
            g.add(canos(pts.map(([x, z, y]) => [x, y + .92, z]), .021, ferro)); const d = [0]; pts.forEach((p, n) => n && d.push(d[n - 1] + Math.hypot(p[0] - pts[n - 1][0], p[2] - pts[n - 1][2]))); const L = d.at(-1), N = Math.max(1, Math.round((L - .3) / 1.1)); for (let i = 0; i <= N; i++) { const l = .15 + (L - .3) * i / N, n = Math.max(1, d.findIndex(q => q >= l)), t = (l - d[n - 1]) / (d[n] - d[n - 1]), [x, y] = [0, 2].map(c => mistura(pts[n - 1][c], pts[n][c], t)), z = pts[0][1]; g.add(tuboDe([x, y + .9, z], [x, y + .83, z - k * .1], .01, ferro)); } };
        { // a terra escavada, que se vê enquanto o chão novo não chega
            const g = TN.fundo = new THREE.Group(); TN.g.add(g); b9(g, A0 + .2, 8, 3.5, 4.3, -59, ZF, terra9); b9(g, XL + .05, XD0, 3.2, 4, ZF - .1, ZW, terra9); b9(g, XD0, XC2 + .2, 2, YB - .35, ZF - .2, ZW, terra9); b9(g, XC1, XD + .2, 2, YB - .35, ZE - .2, ZN, terra9);
            const lado9 = (x1, z1, x2, z2, y) => g.add(prisma(Array.from({ length: 13 }, (_, n) => { const x = mistura(x1, x2, n / 12), z = mistura(z1, z2, n / 12); return [x, z, y, cimoT(x, Math.min(z, ZE - 1.2)) - .2]; }), .1, terra9)); { const o = prisma(Array.from({ length: 14 }, (_, n) => { const x = mistura(XC2 + .1, 36.5, n / 13); return [x, ZE - .72, 2.5, chaoT(x, ZE - 1.35) - .13]; }), 1.35, mat(0x7fa03f, { roughness: 1 })); o.castShadow = false; g.add(o); } lado9(XL - .1, ZF - .14, XC2 + .1, ZF - .14, 2.3); lado9(XC2 + .14, ZF, XC2 + .14, ZE, 2.3); lado9(XC2, ZE - .14, XD, ZE - .14, 2.2); lado9(XL - .14, ZF, XL - .14, ZW, 4);
        }
        { const n2 = Math.round((TOPO - YP) / .17), xs = XL + LT9 + n2 * .29, zm = -54.3, zn = ZE + 1.02, xc = (XC1 + XC2) / 2 + .2, y = .06, ini = [-7.8, ruaY(-7.8) + y, ruaZ(-7.8) - 1.6], noChao9 = (x, z) => [x, solo(x, z) + y, z], base = [noChao9(-6.7, ruaZ(-6.7) + .15), noChao9(-6.1, -59.2), noChao9(-4.7, -57.7), noChao9(CG, -56.6), [CG, YP + y, zm]], baseS = [...base, [-6.4, YP + y, zm], [xs + .1, YP + y, zm], [XL + LT9 - .1, TOPO + y + .05, zm], [-10.4, TOPO + y, zm]]; // o caminho de cada lado, da porta à bancada
            TN.caminhos = [[ini, ...baseS, [-10.4, TOPO + y, ZW + 1.2]], [noChao9(-8.4, -60.6), noChao9(-7, -58.9), noChao9(-4.6, -57.7), noChao9(CG - .2, -56.7), [CG + .5, YP + y, -55.3], [2.6, YP + y, zm], [XD0, YP + y, zm], [XD1, YM + y + .05, zm], [XD2, YM + y, zm], [XD3, YB + y + .05, zm], [xc, YB + y, zm], [xc, YB + y, zn], [XV, YB + y, zn], [XV, TOPO2 + y, ZN + .75], [38.2, TOPO2 + y, ZN + .75]]]; TN.logo = new THREE.Vector3(-7.3, 7.55, -56.2); // para o Sector Norte começa-se em frente ao logótipo e vai-se sempre em frente, sem voltas
            TN.rotas = [rota(TN.g, [...baseS, [-10.4, TOPO + y, ZW + 1.2]], .95), rota(TN.g, [...base, [XD0, YP + y, zm], [XD1, YM + y + .05, zm], [XD2, YM + y, zm], [XD3, YB + y + .05, zm], [xc, YB + y, zm], [xc, YB + y, zn], [XV, YB + y, zn], [XV, TOPO2 + y, ZN + .75]], .95)].map(q => ({ q, k: 0, f: 0 })); }
        { // 1: a porta simples na estrada, os degraus com varanda dos dois lados e o chão de nível até à parede da cabine
            const g = passo9(), alcatrao9 = mat(0x4b4e53, { roughness: 1, side: THREE.DoubleSide }), branco9 = mat(0xe8eaec, { roughness: .9, side: THREE.DoubleSide, polygonOffsetFactor: -4, polygonOffsetUnits: -6 }), tubo9 = mat(0x6f7b7e, { roughness: .6 });
            // paralelos de betão, 20 por 10, assentes em meia vez, com relevo: juntas fundas, arestas boleadas e cada bloco assente um nadinha à sua maneira. O desenho tem 4 m de lado, para não se ver a repetir
            const LP9 = movel ? 1024 : 2048, BLOCOS9 = (() => { let q9 = 90217; const ale = () => (q9 = (q9 * 16807) % 2147483647) / 2147483647; for (let n = 0; n < 40; n++) ale(); return Array.from({ length: 40 }, () => Array.from({ length: 20 }, () => { const u = ale(); return { t: 143 + (ale() + ale() - 1) * 15 + (u < .07 ? -17 : u > .94 ? 15 : 0), ax: (ale() - .5) * 2, ay: (ale() - .5) * 2, h: ale(), q: ale(), dx: (ale() - .5) * 2, dy: (ale() - .5) * 2 }; })); })(), porBloco = (a, f) => { const W = a / 20, H = a / 40; for (let l = 0; l < 40; l++) for (let n = -1; n < 20; n++) { const b = BLOCOS9[l][(n + 20) % 20]; f((n + (l % 2) / 2) * W + b.dx * a / 2600, l * H + b.dy * a / 2600, W, H, b); } };
            const pav9 = new THREE.MeshStandardMaterial({ roughness: .93, side: THREE.DoubleSide, map: pintar(LP9, LP9, (c, a) => {
                let q9 = 5501; const ale = () => (q9 = (q9 * 16807) % 2147483647) / 2147483647, e9 = a / 2048; c.fillStyle = '#57554f'; c.fillRect(0, 0, a, a);
                porBloco(a, (x, y, W, H, b) => { const g = 2.3 * e9; [[0, -24], [2 * e9, -9], [4.4 * e9, 0]].forEach(([k, d]) => { const t = Math.round(b.t + d); c.fillStyle = `rgb(${t},${t},${t - 4})`; c.beginPath(); c.roundRect(x + g + k, y + g + k, W - 2 * (g + k), H - 2 * (g + k), 4 * e9); c.fill(); }); });
                for (let n = 0; n < 42000; n++) { const f = ale(); c.fillStyle = f < .5 ? 'rgba(32,32,30,.16)' : f < .93 ? 'rgba(255,255,248,.1)' : 'rgba(20,20,20,.3)'; const k = (1 + ale() * 2) * e9 + .4; c.fillRect(ale() * a, ale() * a, k, k); }
                for (let n = 0; n < 30; n++) { const x = ale() * a, y = ale() * a, R = (.05 + ale() * .13) * a, claro = ale() < .4; [-a, 0, a].forEach(dx => [-a, 0, a].forEach(dy => { if (x + dx < -R || x + dx > a + R || y + dy < -R || y + dy > a + R) return; const g9 = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); g9.addColorStop(0, claro ? 'rgba(205,200,188,.1)' : 'rgba(48,46,42,.13)'); g9.addColorStop(1, 'rgba(90,88,82,0)'); c.fillStyle = g9; c.fillRect(x + dx - R, y + dy - R, R * 2, R * 2); })); } }),
                normalMap: pintar(LP9, LP9, (c, a) => { // o relevo: a altura de cada ponto, passada a inclinação
                    const h = new Float32Array(a * a), e9 = a / 2048, bis = 9 * e9, jun = 2 * e9; let q9 = 777; const ale = () => (q9 = (q9 * 16807) % 2147483647) / 2147483647;
                    porBloco(a, (x, y, W, H, b) => { const x0 = x + jun, x1 = x + W - jun, y0 = y + jun, y1 = y + H - jun; for (let j = Math.floor(y0); j <= y1; j++) for (let i = Math.floor(x0); i <= x1; i++) { const d = Math.min(i - x0, x1 - i, j - y0, y1 - j); if (d < 0) continue; const k = Math.min(1, d / bis), u = (i - x0) / W - .5, v = (j - y0) / H - .5; h[((j + a) % a) * a + (i + a) % a] = 9 * Math.sqrt(1 - (1 - k) * (1 - k)) + (u * b.ax * 2.4 + v * b.ay * 1.5 + b.h * 1.2) * k; } });
                    for (let i = 0; i < h.length; i++) h[i] += ale() * .55; const im = c.createImageData(a, a), D = im.data, f = 2048 / a * .42;
                    for (let j = 0; j < a; j++) for (let i = 0; i < a; i++) { const n = j * a + i, dx = (h[j * a + (i + 1) % a] - h[j * a + (i + a - 1) % a]) * f, dy = (h[((j + 1) % a) * a + i] - h[((j + a - 1) % a) * a + i]) * f, L = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = n * 4; D[o] = 127.5 - dx * L * 127.5; D[o + 1] = 127.5 + dy * L * 127.5; D[o + 2] = 127.5 + L * 127.5; D[o + 3] = 255; } c.putImageData(im, 0, 0); }) });
            pav9.normalMap.colorSpace = THREE.NoColorSpace; [pav9.map, pav9.normalMap].forEach(q => { q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 8; });
            const manta = (f, NS, NT, m, dy = 0, pequena) => { // um pano de chão: f(s, t) dá o sítio e a altura é a do chão desse sítio
                const v = [], uv = [], ind = []; for (let a = 0; a <= NS; a++) for (let b = 0; b <= NT; b++) { const [x, z, y] = f(a / NS, b / NT); v.push(x, (y ?? solo(x, z)) + dy, z); m === pav9 ? uv.push(x * 1.04 / 4, (z - ruaZ(x)) * .96 / 4) : uv.push(a / NS, b / NT); if (a && b) { const q = a * (NT + 1) + b, p = q - NT - 1; ind.push(p - 1, p, q - 1, p, q, q - 1); } }
                const o = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(ind); o.computeVertexNormals(); if (o.attributes.normal.getY(0) < 0) { for (let i = 0; i < ind.length; i += 3) [ind[i], ind[i + 1]] = [ind[i + 1], ind[i]]; o.setIndex(ind); o.computeVertexNormals(); }
                const h = new THREE.Mesh(o, m); h.receiveShadow = true; g.add(m === piso9 ? passeioP(h) : h); return h; };
            const varre9 = (fino9, baixa) => { // um lancil ao longo de um caminho: alto e direito, ou baixo e boleado onde passa a cadeira de rodas
                const LG = .18, sec = R => { const q = [[-LG / 2, -.4]]; for (let n = 0; n <= 5; n++) { const a = Math.PI - n / 5 * Math.PI / 2; q.push([-LG / 2 + R + Math.cos(a) * R, -R + Math.sin(a) * R]); } for (let n = 0; n <= 5; n++) { const a = Math.PI / 2 - n / 5 * Math.PI / 2; q.push([LG / 2 - R + Math.cos(a) * R, -R + Math.sin(a) * R]); } q.push([LG / 2, -.4]); return q; };
                const v = [], ind = [], M = 14; fino9.forEach((p, n) => { const a = fino9[Math.max(0, n - 1)], b = fino9[Math.min(fino9.length - 1, n + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, q9 = baixa(p, n), y = ruaY(p[0]) + .156 - .131 * q9; sec(mistura(.012, .075, q9)).forEach(([d, h]) => v.push(p[0] + nx * d, y + h, p[1] + nz * d)); if (n) for (let k = 1; k < M; k++) { const q = n * M + k, o = q - M; ind.push(o - 1, q - 1, o, o, q - 1, q); } });
                const o = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); o.setIndex(ind); o.computeVertexNormals(); if (o.attributes.normal.getY(M + 6) < 0) { for (let i = 0; i < ind.length; i += 3) [ind[i], ind[i + 1]] = [ind[i + 1], ind[i]]; o.setIndex(ind); o.computeVertexNormals(); } const m = new THREE.Mesh(o, mat(0xb9b5ab, { roughness: 1, side: THREE.DoubleSide })); m.receiveShadow = true; g.add(m); };
            const recorte9 = t => degrau(2.6, 2.85, t * (ZT - ruaZ(E0))), naDiag = (u, t) => { const z0 = ruaZ(u), D = ZT - z0; return [u + t * D, z0 + t * D]; }; // ao longo da risca que começa na estrada em u, a 45 graus
            manta((s9, t) => { const f9 = .16 / (ZT - ruaZ(E0)), t9 = f9 + t * (1 - f9), [xd0] = naDiag(E0, t9), xd = xd0 - (E0 - E1) * recorte9(t9), x = mistura(XP - .02, xd + .04 - .11 * (1 - limita(t * 12)), s9); return [x, mistura(ruaZ(Math.min(x, E0)) + .16, ZT, t)]; }, 130, 80, pav9); // o átrio
            { // o muro está recuado: o passeio em paralelos vem de nível até à linha do lugar de deficientes, com um lancil rente ao chão
                const t0 = 2.56 / (ZT - ruaZ(E0)); manta((s9, t) => { const q = mistura(t0, 1, t), [x, z] = naDiag(E0, q), X = x - (E0 - E1) * recorte9(q) * (1 - s9); return [X, z, cimaE(X, z)]; }, 40, 60, pav9, .002); }
            { // o passeio, do portão principal até ao átrio, 15 cm acima da estrada, com o lancil numa peça só; e três lugares ao comprido entre a paragem e o acesso novo
                const aoMuro = x => x > A0 - .06 ? ZT + .45 * limita((-10.35 - x) / 1.36) - ruaZ(x) + .02 : 3.68, lanc9 = x => .15, baixaP = (x, d) => limita((1.05 - Math.abs(x + 41.95) * 1.03) / .45) * limita(1 - (d - .15) / 1.3) /* junto ao portão principal, o mesmo rebaixo para a cadeira de rodas */, yP = x => ruaY(x) + lanc9(x), tira = (xa, xb, a, b, n) => manta((s9, t) => { const x = mistura(xa, xb, s9); return [x, ruaZ(x) + mistura(typeof a === 'function' ? a(x) : a, typeof b === 'function' ? b(x) : b, t), yP(x)]; }, n, 3, pav9), [p0, p1, p2, p3, p4] = FP, LB = 2.1;
                manta((s9, t) => { const x = mistura(p0, p2, s9), d = mistura(.16, fundoP(x), t); return [x, ruaZ(x) + d, ruaY(x) + .15 - .131 * baixaP(x, d)]; }, 170, 16, pav9); tira(p2, p3, x => LB + .16 - 2.04 * (1 - limita((x - p2) / .01)), aoMuro, 60); tira(p3, XP + .01, .16, aoMuro, 3);
                manta((s9, t) => { const x = mistura(p2 - .02, p3 + .02, s9); return [x, ruaZ(x) + t * (LB + .02), ruaY(x)]; }, 34, 4, alcatrao9); const Lb = (p3 - p2 - .2) / 4; [1, 2, 3].forEach(n => manta((s9, t) => { const x = p2 + .1 + n * Lb + (s9 - .5) * .1; return [x, ruaZ(x) + .03 + t * (LB - .05), ruaY(x)]; }, 1, 4, branco9, .012)); manta((s9, t) => { const x = mistura(p2 + .05, p3 - .05, s9); return [x, ruaZ(x) - .02 + t * .1, ruaY(x)]; }, 34, 1, branco9, .014);
                const pt = (x, d) => [x, ruaZ(x) + d, ruaY(x) - .4, ruaY(x) + lanc9(x) + .004], linha = (xa, xb, d, n) => Array.from({ length: n + 1 }, (_, i) => pt(mistura(xa, xb, i / n), d)), pedra9 = mat(0xb9b5ab, { roughness: 1 }); varre9(Array.from({ length: 51 }, (_, n) => { const x = mistura(p0, -40.2, n / 50); return [x, ruaZ(x) + .09]; }), p => baixaP(p[0], 0)); g.add(prisma([...linha(-40.2, p2 - .09, .09, 40), ...linha(p2 - .09, p3 + .09, LB + .09, 32), ...linha(p3 + .09, -7.9, .09, 4)], .18, pedra9));
                const ved = [pt(-43.6, .5), ...linha(-42.5, -33.4, 1.65, 14), ...linha(-32.2, A0 + .05, 3.75, 26)].map(([x, z, y]) => [x, z, y - 1.4, y + .55 + .38]); g.add(prisma(ved, .2, poste9)); TN.vedP = ved.map(([x, z, , t], n) => n ? [x, z, t] : [x + .06, z + .06, t]); /* junto ao pilar do portão a vedação vira para a frente e acaba num poste encostado a ele */ // a vedação recua para trás do passeio
                TN.carro9 = (n, c) => { const x = p2 + .1 + (n - .5) * Lb, dir = new THREE.Vector3(1, ruaY(x + .5) - ruaY(x - .5), ruaZ(x + .5) - ruaZ(x - .5)).normalize(), lad = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), up = lad.clone().cross(dir).normalize(); if (up.y < 0) up.negate(); const m = new THREE.Matrix4().makeBasis(dir, up, dir.clone().cross(up)); c.quaternion.setFromRotationMatrix(m); c.position.set(x, ruaY(x) + .015, ruaZ(x) + 1.12); }; }
            for (let n = 0; n < 4; n++) { const a = U9[n], b = U9[n + 1]; manta((s9, t) => { const u = mistura(a, b, s9), [x, z] = naDiag(u, t); return [x, z, ruaY(x)]; }, 10, 14, alcatrao9); }
            { const [xe] = naDiag(U9[4], 1); manta((s9, t) => { const [x, z] = naDiag(U9[4], t); return [x + s9 * .3, z, ruaY(x)]; }, 1, 10, alcatrao9); }
            const risca9 = (u, t0, t1, lado) => manta((s9, t) => { const [x, z] = naDiag(u, mistura(t0, t1, t)), d = (s9 - .5) * .1 * 1.414 + lado; return [x + d, z, ruaY(x + d)]; }, 1, 14, branco9, .012);
            risca9(E0, .05, .97, .17); [1, 2, 3, 4].forEach(n => risca9(U9[n], .03, .97, 0));
            const pinta = (u, t, larg, comp, W, H, f) => { // um desenho no chão, virado para quem entra no lugar
                const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10, map: pintar(W, H, f) }), [cx, cz] = naDiag(u, t), q = Math.SQRT1_2, o = manta((a, b) => { const l = (a - .5) * larg, c = (b - .5) * comp, x = cx + (c - l) * q, z = cz + (c + l) * q; return [x, z, ruaY(x)]; }, 6, 6, m, .016); o.renderOrder = 2; };
            const meio9 = n => (U9[n] + U9[n + 1]) / 2, letra9 = t => (c, a, b) => { c.clearRect(0, 0, a, b); c.fillStyle = 'rgba(240,242,244,.94)'; c.font = `${Math.round(b * .8)}px Gilroy-Bold, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, a / 2, b * .53, a * .96); };
            const poeTinta = () => { pinta(meio9(0), .56, 2.5, 2.5, 512, 512, (c, a, b) => { // o símbolo de deficientes: branco sobre azul
                    c.fillStyle = '#1c5caa'; c.beginPath(); c.roundRect(4, 4, a - 8, b - 8, 26); c.fill(); c.strokeStyle = '#f2f5f8'; c.lineWidth = 10; c.beginPath(); c.roundRect(20, 20, a - 40, b - 40, 18); c.stroke(); c.fillStyle = '#f2f5f8'; c.beginPath(); c.arc(222, 104, 34, 0, 7); c.fill(); c.lineWidth = 34; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(226, 160); c.lineTo(236, 282); c.lineTo(338, 282); c.lineTo(378, 392); c.lineTo(408, 380); c.stroke(); c.beginPath(); c.moveTo(232, 212); c.lineTo(318, 212); c.stroke(); c.lineWidth = 26; c.beginPath(); c.arc(238, 326, 98, -2.35 + Math.PI * 0, .95, true); c.stroke(); });
                pinta(meio9(1), .3, 1.7, .8, 512, 240, letra9('PSP')); [2, 3].forEach(n => pinta(meio9(n), .16, 1.9, .5, 640, 170, letra9('ÁRBITROS'))); sujo = true; }; document.fonts ? document.fonts.load('40px Gilroy-Bold').then(poeTinta, poeTinta) : poeTinta();
            { // os quatro lugares ficam todos no mesmo plano; o muro de sustentação segura o de deficientes, do lado do átrio, e começa onde deixa de haver passagem de nível
                const D0 = ZT - ruaZ(E1), l9 = Array.from({ length: 13 }, (_, n) => { const t = mistura(2.98 / D0, 1, n / 12), [x, z] = naDiag(E1, t); return [x - .1, z, 4.6, ruaY(x) + .35]; }); g.add(prisma(l9, .2, muro9), prisma(l9.map(([x, z, , t]) => [x, z, t, t + .05]), .26, piso9)); }
            { // o lancil do átrio, numa peça só, com a esquina em curva: alto como o normal; só ao lado do lugar de deficientes é que baixa e fica boleado, à largura de uma cadeira de rodas
                const D0 = ZT - ruaZ(E0), P0 = []; for (let n = 0; n <= 30; n++) { const x = mistura(-7.92, E0 + .09, n / 30); P0.push([x, ruaZ(x) + .09]); } const canto9 = P0.length - 1; for (let n = 1; n <= 30; n++) P0.push(naDiag(E0, mistura(.09, D0 - .03, n / 30) / D0));
                const q0 = P0[canto9], a9 = P0[canto9 - 1], b9q = P0[canto9 + 1], para9 = (p, d) => { const l = Math.hypot(p[0] - q0[0], p[1] - q0[1]); return [q0[0] + (p[0] - q0[0]) / l * d, q0[1] + (p[1] - q0[1]) / l * d]; }, T9 = .42, A = para9(a9, T9), B = para9(b9q, T9), longe = p => Math.hypot(p[0] - q0[0], p[1] - q0[1]) > T9 + .02;
                const cam9 = [...P0.slice(0, canto9).filter(longe), ...Array.from({ length: 11 }, (_, n) => { const t = n / 10; return [0, 1].map(c => (1 - t) ** 2 * A[c] + 2 * t * (1 - t) * q0[c] + t * t * B[c]); }), ...P0.slice(canto9 + 1).filter(longe)];
                const fino9 = [cam9[0]]; cam9.slice(1).forEach((p, n) => { const a = cam9[n], N = Math.max(1, Math.round(Math.hypot(p[0] - a[0], p[1] - a[1]) / .07)); for (let k = 1; k <= N; k++) fino9.push([mistura(a[0], p[0], k / N), mistura(a[1], p[1], k / N)]); });
                varre9(fino9, (p, n) => n < fino9.length * .5 && p[0] < E0 - .5 ? 0 : baixa9(p[0], p[1], true)); }
            { // proteção do poste de betão, em tubo, a toda a volta
                let e = null; for (let u = -5; u < -1; u += .04) { const q = BERMA(u); if (!e || Math.abs(q.X - q.dz * 4.5 + 4) < Math.abs(e.X - e.dz * 4.5 + 4)) e = q; } const X = e.X + e.dz * .9, Z = e.z - e.dx * .9, am9 = mat(0xf2b705, { roughness: .45, metalness: .1 }), R = .62, c9 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = X + (a * e.dx - b * e.dz) * R, z = Z + (a * e.dz + b * e.dx) * R; return [x, z]; }), y0 = solo(X - .8, Z), alto = 1.05;
                [alto, .58].forEach(h => g.add(canos([...c9, c9[0], c9[1]].map(([x, z]) => [x, y0 + h, z]), .032, am9))); c9.forEach(([x, z]) => { const y = Math.min(solo(x, z), y0) - .1; g.add(tubo(.036, y0 + alto - y, am9, x, (y + y0 + alto) / 2, z), tubo(.075, .012, tubo9, x, solo(x, z) + .012, z)); }); }
            const arameN = arame.clone() /* a rede nova não leva o corte da obra */, ALT9 = YP + 2.5, pil9 = (x, z, y0, y1, r9 = 0) => { const o = caixa(.34, y1 + .06 - y0, .34, poste9, x, (y0 + y1 + .06) / 2, z); /* à altura do capeamento do muro */ o.rotation.y = r9; g.add(o); }, zM = ZF - .1;
            pil9(XA - .17, zM, 4.6, ALT9); pil9(XB + .17, zM, 4.6, ALT9); // os pilares do portão
            const lanco9 = (pts, alto, pontas = [1, 1]) => { // postes todos à mesma distância e um reforço em diagonal em cada ponta e em cada esquina
                const d = [0]; pts.forEach((p, n) => n && d.push(d[n - 1] + Math.hypot(p[0] - pts[n - 1][0], p[1] - pts[n - 1][1]))); const L = d.at(-1), em = l => { let n = Math.max(1, d.findIndex(q => q >= l - 1e-6)); const k = limita((l - d[n - 1]) / (d[n] - d[n - 1] || 1)); return [0, 1, 2].map(c => mistura(pts[n - 1][c], pts[n][c], k)); };
                const M = Math.max(1, Math.round(L / 2.4)), v = L / M, N = Math.max(M, Math.round(L / .6)), pn = Array.from({ length: N }, (_, k) => { const a = em(k * L / N), b = em((k + 1) * L / N); return [a[0], a[2] - .02, a[1], b[0], b[2] - .02, b[1], alto]; }), m9 = malha(pn); m9.material = arameN; g.add(m9);
                const es = []; for (let k = pontas[0] ? 0 : 1; k <= (pontas[1] ? M : M - 1); k++) { const p = em(k * v); es.push([p[0], p[2] + alto / 2, p[1]]); } if (es.length) g.add(repetir(new THREE.CylinderGeometry(.045, .045, alto + .04, 14), tubo9, es));
                const reforco = (a, b) => { const p = em(a), q = em(b); g.add(tuboDe([p[0], p[2] + alto * .86, p[1]], [q[0], q[2] + .06, q[1]], .036, tubo9)); }, c = Math.min(v - .1, L * .9); reforco(.04, c); if (M > 1) reforco(L - .04, L - c); if (M > 7) { const h = Math.round(M / 2) * v; reforco(h - .04, h - c); reforco(h + .04, h + c); } };
            const rede9 = (l9, alto) => { // parte a vedação nas esquinas, para haver sempre um poste em cada uma
                const pts = l9.filter((p, n) => !n || Math.hypot(p[0] - l9[n - 1][0], p[1] - l9[n - 1][1]) > .05), rumo = n => Math.atan2(pts[n + 1][1] - pts[n][1], pts[n + 1][0] - pts[n][0]); let i9 = 0;
                for (let n = 1; n < pts.length; n++) if (n === pts.length - 1 || Math.abs(rumo(n) - rumo(n - 1)) > .3) { lanco9(pts.slice(i9, n + 1), alto, [i9 === 0, 1]); i9 = n; } };
            { // o muro do átrio, fechado até ao portão
                const xW = A0 + .04; g.add(prisma([[xW, zM + .45, 4, ALT9], [-10.35, zM, 4, ALT9], [XA - .34, zM, 4, ALT9]], .22, muro9), prisma([[xW, zM + .45, ALT9, ALT9 + .06], [-10.35, zM, ALT9, ALT9 + .06], [XA - .34, zM, ALT9, ALT9 + .06]], .3, piso9)); // a esquina do muro é cortada, para sobrar passeio
                rede9(TN.vedP, 1.9);
                TN.portaS = new THREE.Group(); } // entra-se por um portão só; lá dentro é que se escolhe o lado
            { const m = cena.userData.marcaGRC(1.35, .7); m.rotation.y = Math.PI; m.position.set(-7.05, 7.6, zM - .112); g.add(m); } // o emblema e o nome do clube, na parede nova, virados para a estrada
            { // o muro que segura os lugares por cima da passagem, com a rede em cima, e o do fundo, em diagonal, até à estrada
                const xD = naDiag(E1, 1)[0] - .1, xF = TN.fimL = naDiag(U9[4], 1)[0] + .42, x0 = XB + .34, y1 = YP + .55, topoP9 = x => ruaY(x) + .28, atrasP = Array.from({ length: 9 }, (_, n) => { const x = mistura(xD, xF, n / 8); return [x, zM, 2.2, topoP9(x)]; }), fimP = Array.from({ length: 9 }, (_, n) => { const [x, z] = naDiag(U9[4], mistura(.5 / (ZT - ruaZ(U9[4])), 1, n / 8)); return [x + .4, z, 3, topoP9(x)]; }), capa = (l, w) => prisma(l.map(([x, z, , t]) => [x, z, t, t + .06]), w, piso9), baixo9 = [[x0, zM, 3, y1], [Math.max(x0 + .06, xD + .02), zM, 3, y1]];
                [[baixo9, .22], [atrasP, .22], [fimP, .22]].forEach(([l, w]) => g.add(prisma(l, w, muro9), capa(l, .28))); const p3 = ([x, z, , t]) => [x, z, t + .05]; rede9(baixo9.map(p3), 1.85); rede9([atrasP[0], atrasP.at(-1)].map(p3), 1.8); rede9([fimP[0], fimP.at(-1)].map(p3), 1.8);
            }
            { // o portão: uma folha só, de correr, azul, com chapa até meio e rede por cima; corre por dentro do muro
                const f = TN.portao = new THREE.Group(), L = XB - XA + .3, az9 = mat(0x1d4f9c, { roughness: .55 }), fio9 = mat(0x9aa3a9, { metalness: .4, roughness: .5 }), H9 = 2.15, HP9 = 1.02, q9 = (l, h, e, x, y, m = az9) => f.add(caixa(l, h, e, m, x, y, 0)), Mv = 3;
                q9(L, HP9, .04, L / 2, HP9 / 2 + .09); [.1, HP9 + .09, H9].forEach(y => q9(L, .08, .07, L / 2, y)); Array.from({ length: Mv + 1 }, (_, k) => q9(.08, H9 - .02, .08, mistura(.04, L - .04, k / Mv), H9 / 2 + .05));
                for (let k = 0; k < Mv; k++) { const xa = mistura(.04, L - .04, k / Mv) + .04, xb = mistura(.04, L - .04, (k + 1) / Mv) - .04, a = [xa, H9 - .06], b = [xb, HP9 + .15], d = caixa(Math.hypot(b[0] - a[0], b[1] - a[1]), .045, .04, az9, (xa + xb) / 2, (a[1] + b[1]) / 2, 0); d.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]); f.add(d); }
                for (let x = .14; x < L - .08; x += .1) f.add(caixa(.008, H9 - HP9 - .1, .008, fio9, x, (H9 + HP9 + .09) / 2, 0)); for (let y = HP9 + .2; y < H9 - .05; y += .1) f.add(caixa(L - .14, .008, .008, fio9, L / 2, y, 0)); f.add(caixa(.05, .2, .12, mat(0x2a3342), .06, 1.1, 0)); [.35, L - .35].forEach(x => { const o = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .03, 16).rotateX(Math.PI / 2), fio9); o.position.set(x, .055, 0); f.add(o); });
                const zG = ZF + .16; TN.portao0 = XA - .15; TN.portaoL = XB - XA + .12; f.position.set(TN.portao0, YP + .02, zG); f.userData.vivo = true; f.traverse(o => { o.castShadow = false; }); g.add(f); // corre pelo lado de dentro do muro, para o lado dos visitantes
                g.add(caixa(XB - XA + TN.portaoL + .3, .05, .07, fio9, (XB + XA + TN.portaoL) / 2, YP - .012, zG)); [XA - .17, XB + .17].forEach(x => { g.add(caixa(.05, .12, .24, tubo9, x, YP + H9 + .1, zM + .27)); [-.075, .075].forEach(d => g.add(tubo(.022, .1, fio9, x, YP + H9 + .07, zG + d))); }); // a calha no chão e as guias em cima, nos pilares
                g.add(passeioP(caixa(XB - XA, .3, .5, piso9, CG, YP - .148, zM))); }
            TN.carro = (k, c) => { if (k > 1) { TN.carro9(k === 2 ? 1 : 3, c); c.userData.vivo = true; g.add(c); sujo = true; return; } const n = 2 + k, [x, z] = naDiag(meio9(n), .56), up = new THREE.Vector3(-(ruaY(x + .5) - ruaY(x - .5)), 1, 0).normalize(); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 4)); c.position.set(x, ruaY(x) + .015, z); c.userData.vivo = true; g.add(c); sujo = true; }; // dois carros nos lugares dos árbitros
            laje9(g, [[XL, ZF + .43], [-10.3, ZF], [XD0, ZF], [XD0, ZW], [XL, ZW]], YP - 1.2, YP); degraus9(g, XD0, XD1, ZF, ZW, YP, YM, true); b9(g, XD1, XD2, YB - .8, YM, ZF, ZW, cinza9); degraus9(g, XD2, XD3, ZF, ZW, YM, YB, true); b9(g, XD3, XC2, YB - .8, YB, ZF, ZW, piso9); // sem varandas na descida, a pedido
            contencao(g, [[TN.fimL, ZF - .1], [XC2 + .1, ZF - .1], [XC2 + .1, ZE - .1], [X2 + .16, ZE - .1]], 2.2, YP, false, true); /* uma peça só até ao fim do pátio: nas esquinas os dois panos encontram-se em esquadria, sem pilar */
            const placa9 = () => { [['SECTOR NORTE', 'VISITANTES', '#ff7d87', -1, 1.22 /* no muro, à esquerda da caixa do pilar; a dos sócios fica à direita */, FRENTE - FUNDO - .03], ['TOPO POENTE', 'SÓCIOS', '#ffd15c', 1, -2.22, FRENTE - FUNDO - .03]].forEach(([t, u, cor9, d, x, z]) => { // uma placa por entrada, com a seta para o lado certo
                const m = new THREE.MeshStandardMaterial({ roughness: .6, map: pintar(900, 420, (k, a, b) => { k.fillStyle = '#1d2756'; k.fillRect(0, 0, a, b); k.textBaseline = 'middle'; k.textAlign = 'center'; k.fillStyle = '#fff'; k.font = '104px Gilroy-Bold, Arial'; k.fillText(t, a / 2, b * .33, a * .9); k.fillStyle = cor9; k.font = '82px Gilroy-Bold, Arial'; k.fillText(u, a / 2 - d * 50, b * .69, a * .6); const X = a / 2 + d * 285, Y = b * .68; k.lineWidth = 16; k.strokeStyle = cor9; k.beginPath(); k.moveTo(X - d * 62, Y); k.lineTo(X + d * 38, Y); k.moveTo(X + d * 2, Y - 36); k.lineTo(X + d * 40, Y); k.lineTo(X + d * 2, Y + 36); k.stroke(); }) }), o = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .7).rotateY(Math.PI), m); o.position.set(x, YP + 1.75, z); g.add(o); }); TN.placaP = new THREE.Vector3(-3.55, YP + 1.6, FRENTE - FUNDO); sujo = true; }; document.fonts ? document.fonts.load('40px Gilroy-Bold').then(placa9, placa9) : placa9();
        }
        { // 2: para os sócios, degraus encostados à parede até à passagem ao lado da cabine de som
            const g = passo9(), xo = XL + .01, xc9 = XL + LT9, nD9 = Math.max(2, Math.round((TOPO - YP) / .17)), xb9 = xc9 + nD9 * .29, zA9 = ZF - .02, yT = YP + 2.5 /* a mesma altura do muro do emblema, até ao muro existente */; // os sócios entram pelo mesmo portão, viram à direita e sobem até à porta do Topo Poente
            degraus9(g, xb9, xc9, zA9, ZW, YP, TOPO, true); laje9(g, [[xo, ZF + .43], [-10.3, zA9], [xc9 + .002, zA9], [xc9 + .002, ZW], [xo, ZW]], YP - .5, TOPO); b9(g, xo, -9.49, YP - .5, TOPO, ZW - .01, ZW + .25, cinza9);
            [ZF + .1, ZW - .09].forEach((z, n) => corrimao9(g, [[xb9 + .3, z, YP], [xb9 + .05, z, YP], [xc9 + .05, z, TOPO], [xc9 - (n ? .02 : .35), z, TOPO]], n ? -1 : 1)); // um corrimão de cada lado, preso à parede
            g.add(prisma([[XL - .1, ZF + .36, 4.2, yT], [XL - .1, -53.62, 4.2, yT]], .2, muro9), prisma([[XL - .1, ZF + .36, yT, yT + .06], [XL - .1, -53.62, yT, yT + .06]], .27, piso9));
            { // a porta dos sócios: de tubo, branca, igual às outras duas, com a mesma placa virada para quem sobe da rua; abre quando se chega
                const f = TN.portaTP = new THREE.Group(), [va, vb] = VAOS_TN[0], zW9 = FRENTE - FUNDO + .11, R = .028, xh = va + .075, W9 = vb - xh - .06, t = (a, b) => f.add(canos([a, b], R, ferro)), inoxE = mat(0xd5dade, { metalness: .1, roughness: .4 });
                [1.1, .7, .3].forEach(y => t([0, y, 0], [W9, y, 0])); [0, W9].forEach(x => t([x, .3, 0], [x, 1.1, 0]));
                TN.gonzos = new THREE.Group(); TN.gonzos.userData.vivo = true; g.add(TN.gonzos); [.92, .48].forEach(y => TN.gonzos.add(tubo(.0125, .085, ferro, (va + xh) / 2, TOPO + y, zW9), caixa((xh - va) / 2 + .01, .03, .012, ferro, va + (xh - va) / 4, TOPO + y - .022, zW9), caixa((xh - va) / 2, .03, .012, ferro, va + (xh - va) * .72, TOPO + y + .022, zW9))); g.add(caixa(.03, .12, .05, ferro, vb - .015, TOPO + .9, zW9 + .045)); // gonzos simples na parede e, do outro lado, o batente
                f.add(caixa(.075, .15, .045, inoxE, W9 - .066, .9, 0), caixa(.11, .02, .012, inoxE, W9 - .1, .93, .034), caixa(.11, .02, .012, inoxE, W9 - .1, .93, -.034));
                const H = .8, W = H * 700 / 1029, X = W9 / 2, o = new THREE.Mesh(new THREE.PlaneGeometry(W, H), placaS.m); o.rotation.y = Math.PI; o.position.set(X, .7, -.0375); f.add(caixa(W, H, .006, mat(0xf4f6f8, { roughness: .5 }), X, .7, -.033), o);
                [1.085, .7, .315].forEach(y => [-1, 1].forEach(b => { const x = X + b * (W / 2 - .022), c = new THREE.Mesh(new THREE.CylinderGeometry(.0105, .012, .007, 16).rotateX(-Math.PI / 2), parafS), e = caixa(.013, .0028, .0015, mat(0x3a4048), x, y, -.0445); c.position.set(x, y, -.0405); e.rotation.z = y * 5 + b; f.add(c, e); }));
                f.position.set(xh, TOPO, zW9); f.userData.vivo = true; g.add(f); }
            luzP(g, -6.2, YP + .55, ZF + .01, 0, 1); luzP(g, -9.6, TOPO + .3, ZF + .01, 0, 1);
        }
        { // 3: para os visitantes, o chão segue de nível até ao fim da bancada, vira e desce encostado à parede do Sector Norte
            const g = passo9(), x2 = XC2; b9(g, MEIO2 + .02, XC2, YB - .8, YB + .007, ZW - .02, ZN + .02, piso9); b9(g, MEIO2 + .02, MEIO2 + 2.3, YB - .8, YB + .007, ZN, ZN + .135, piso9); b9(g, XC2, X2 + .05, YB - .8, YB + .007, ZE, ZN + .02, piso9); { const xD = (entreCadeiras(MEIO2)[0] + SN.sul) / 2, xE9 = MEIO2 + 2.05, zS9 = FRENTE - 6.47, zM9 = FRENTE - medidas.muro + .12, yS = YB + .007; b9(g, xE9, X2 - .01, YB - .02, yS, ZN + .02, zS9, piso9); b9(g, xD, xE9, YB - .02, yS, zM9, zS9, piso9); } /* e o passeio por trás das cadeiras do Sector Norte fica do mesmo piso, sem emenda, desde a divisória até ao fundo */ // o chão segue de nível, com 3 metros de largura, por baixo das escoras
            b9(g, XV - .6, XV + .6, TOPO2 - .3, TOPO2, ZN - .02, ZN + .26, piso9); // a porta dos visitantes, sem degraus; a parede da bancada fica de pé
            { const am9 = mat(0xffc800, { roughness: .55 }); ESCORAS_N.forEach(([P, Q]) => { const L = Math.hypot(Q[1] - P[1], Q[2] - P[2]), em = d => [P[0], mistura(P[1], Q[1], d / L), mistura(P[2], Q[2], d / L)]; g.add(tuboDe(em(.21), em(.262), .1, am9), tuboDe(em(.25), em(.77), .0585, am9)); }); } // sem a parede, quem passa vê a escora: os primeiros 50 cm são amarelos
            // muro novo, alto e direito, ao comprido da bancada até encontrar a parede do fim, que já existe
            const TOPO_M = TOPO2 + 3.3, PD1 = 999, PD2 = 999, DZ1 = (ZE + ZN) / 2 + .02 /* chegada à direita: à esquerda passa o muro da estrada */, DZ2 = DZ1 + 1.16, XF9 = X2 + .15, YV = YB + 2.2, ALT0 = Math.max(YP + 1, TN.topoMuro || 0); // a porta para a pedreira: ao fundo do passeio, de frente, ao nível do chão
            { // corrimãos nos dois lanços da escada dos visitantes, presos às paredes
                [[XD0, XD1, YP, YM], [XD2, XD3, YM, YB]].forEach(([a, b, y1, y2], n) => { corrimao9(g, [[a - .3, ZF + .1, y1], [a, ZF + .1, y1], [b, ZF + .1, y2], [b + .3, ZF + .1, y2]], 1); const A = n ? a - .3 : 11.45, B = n ? 15.92 : b + .3, yy = x => mistura(y1, y2, limita((x - a) / (b - a))); corrimao9(g, [...new Set([A, a, b, B].filter(x => x >= A && x <= B))].sort((p, q) => p - q).map(x => [x, ZW - .09, yy(x)]), -1); }); }
            { // luz embutida nas paredes do acesso, baixa e espaçada, iguais em todo o caminho
                const yC = x => x < XD0 ? YP : x < XD1 ? mistura(YP, YM, (x - XD0) / (XD1 - XD0)) : x < XD2 ? YM : x < XD3 ? mistura(YM, YB, (x - XD2) / (XD3 - XD2)) : YB;
                for (let x = XB + 4; x < XC2 - 1; x += 4.4) luzP(g, x, yC(x) + .45, ZF + .01, 0, 1); // do muro do lado da estrada
                for (let z = ZF + 2; z < ZE - .4; z += 6) luzP(g, XC2 - .01, YB + .45, z, -1, 0);
                for (let x = x2 + 2; x < X2 - .5; x += 6) luzP(g, x, YB + .45, ZE + .03, 0, 1);
            }
            { // atrás da porta: patamar com grelha no chão e escada encostada ao muro, a subir até à pedreira
                const zA = DZ1 - .25, zB = DZ2 + .25, ySoc = altura(56.5, -44.6), n = Math.round((ySoc - YB) / .17), dy9 = (ySoc - YB) / n, x0 = XF9 + .12, PE9 = .28, xP = x0 + .8, xT = xP + n * PE9; // passa-se a porta e a escada sobe a direito, de frente, só até ao primeiro socalco
                b9(g, x0, xP, YB - .6, YB, zA, zB, piso9); degraus9(g, xP, xT, zA, zB, YB, ySoc, true); b9(g, xT, xT + 1.2, ySoc - .6, ySoc, zA, zB, cinza9);
                const xE = xT + 1.2, yT = ySoc, xF = xE + 3.5, zR = -36.9, yPat = socalco(52.9, -37.1), yF = yT - .04, sY = x => Math.max(YB, YB + (x - xP) / PE9 * dy9) - .35; // xE: fim do patamar de cima; para lá do muro do fundo a terra fica mais baixa do que ele
                g.add(prisma(Array.from({ length: 20 }, (_, k) => { const x = mistura(x0 - .12, xE + .12, k / 19); return [x, zA - .12, YB - .6, TOPO_M]; }), .24, muro9)); // o muro novo segue a direito até ao cimo da escada
                { const tF = Math.max(yT + 1.1, ...[zA - .3, (zA + zB) / 2, zB + .3].map(z => Math.max(altura(xE + .5, z), altura(xE + 1, z)) + .1)); /* sem muro no cimo: o patamar abre para a terra */ } b9(g, x0 - .12, xE, yPat - .4, YB - .55, zA - .24, zB + .02, muro9); // por baixo da escada é cheio, de betão, até ao patamar // e vira, a fechar o cimo da escada; do lado direito não há muro: a terra fica abaixo da escada
                { // a terra à volta da escada, numa peça só: junto aos muros à altura certa e, para fora, a juntar-se devagar à que lá está
                    const pS = altura(56.5, -36), yP0 = altura(52.9, -36.3), suaveS = x => yP0 + Math.max(0, x - 52.7) * .4, zL = zA - 4.2, topoE = () => TOPO_M, alvo = (x, z) => z < zA - .24 ? (x > xE ? yF : topoE(x) - .05) : z <= zB + .3 ? (x > xT ? yF : Math.min(sY(x), YB + Math.max(0, x - xP) / PE9 * dy9 - .5)) : Math.min(altura(x, z) + (z < -46.5 ? .12 : -.03), yF + .1 + Math.max(0, x - xE - .8) * 1.4 + Math.max(0, z + 46.6) * 3); /* do lado direito: o socalco segue de nível até ao cimo da escada, para se ir buscar as bolas; mais para lá, o terreno de hoje */
                    const fora = (x, z) => limita(1 - (xF - x) / 3);
                    const NX = Math.round((xF - X2 - .3) / .45), NZ = Math.round((zR - zL) / .45), v = [], cor = [], ind = [], c1 = new THREE.Color(0x5f7f36), c2 = new THREE.Color(0x6f8f3c), c = new THREE.Color();
                    for (let a = 0; a <= NX; a++) for (let b = 0; b <= NZ; b++) { const x = mistura(X2 + .3, xF, a / NX), z = Math.max(mistura(zL, zR, b / NZ), LINHA_E(x) + .3), k = suave(fora(x, z)); v.push(x, mistura(alvo(x, z), altura(x, z), k), z); z > zB + .2 && x < 60 ? c.set(x < 53.5 ? 0x8d7058 : 0x87864f) : c.copy(c1).lerp(c2, Math.min(1, k * 1.3 + .15)); cor.push(c.r, c.g, c.b); if (a && b) { const q = a * (NZ + 1) + b, q2 = q - NZ - 1; ind.push(q2 - 1, q - 1, q2, q2, q - 1, q); } }
                    const gg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); gg.setIndex(ind); gg.computeVertexNormals(); const o = new THREE.Mesh(gg, mat(0xffffff, { roughness: 1, vertexColors: true, flatShading: true, side: THREE.DoubleSide })); o.receiveShadow = true; g.add(o); { /* no cimo da escada: terra arranjada, com arbustos, flores e árvores a enquadrar */ const hT = (x, z) => mistura(alvo(x, z), altura(x, z), suave(fora(x, z))), ar = [], fl = [], tr = []; for (let x = xE + .5; x < xF - .2; x += .55) for (let z = zA - 1.6; z < zB + 1.6; z += .55) { if (acaso() < .55 && z > LINHA_E(x) + .9) { const q = .28 + acaso() * .35, xx = x + (acaso() - .5) * .35, zz = z + (acaso() - .5) * .35; ar.push([xx, hT(xx, zz) + q * .4, zz, [q * 1.1, q * .8, q], [0x4f7d34, 0x5f8f3c, 0x3f6a2c, 0x6f9a45][ar.length % 4], acaso() * 6]); if (acaso() < .5) fl.push([xx + .1, hT(xx, zz) + q * .85, zz, .07, [0xd65aa8, 0xf2c21b, 0xfaf7f2, 0xe8552f][fl.length % 4]]); } } for (let x = x0; x < xE - .4; x += .6) [zA - .95, zA - 1.6, zA - 2.3, zA - 3].forEach(z => { if (acaso() < .7 && x > XF9 + .8 && z > LINHA_E(x) + .8) { const q = .25 + acaso() * .25, zz = z + (acaso() - .5) * .2; ar.push([x, hT(x, zz) + q * .4, zz, [q, q * .8, q], [0x4f7d34, 0x5f8f3c, 0x3f6a2c][ar.length % 3], acaso() * 6]); } }); [[xE + 2.2, zB + 1.5, 1], [xE + 1.5, zB + 3.2, .85]].forEach(([x, z, k]) => { const y = hT(x, z); g.add(tubo(.09 * k, 1.6 * k, mat(0x6b4a2e), x, y + .8 * k, z)); [[0, 1.9, 0, .85], [.35, 1.65, .2, .6], [-.3, 1.7, -.25, .62], [.1, 2.35, -.1, .55]].forEach(([dx, dy, dz, r]) => tr.push([x + dx * k, y + dy * k, z + dz * k, [r * k, r * k * .9, r * k], [0x3f6a2c, 0x4f7d34, 0x5c8a3a][tr.length % 3], acaso() * 6])); }); g.add(repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { roughness: .9, flatShading: true }), ar), repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { roughness: .9, flatShading: true }), tr), repetir(new THREE.SphereGeometry(1, 6, 4), mat(0xffffff, { roughness: .7 }), fl)); } { const mo = []; for (let x = 52.9; x < 52.9; x += .9) for (let z = -37.3; z > zB + .8; z -= .9) if (acaso() < .45) { const q = .25 + acaso() * .5, xx = x + (acaso() - .5) * .5, zz = z + (acaso() - .5) * .5; mo.push([xx, pS + q * .15, zz, [q * 1.2, q * .75, q], [0x6f8e3e, 0x5c7a35, 0x8ba64f, 0x4e7236][mo.length % 4], acaso() * 6]); } g.add(repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { roughness: 1 }), mo)); } /* o socalco de trás da baliza segue, de nível, com as mesmas plantas, até à escada nova */ g.add(prisma(Array.from({ length: 16 }, (_, k) => { const x = mistura(X2 + .25, xT, k / 15); return [x, zB + .15, -.4, ySoc + .1]; }), .3, muro9) /* o muro grande de suporte, do lado direito */ /* e nunca fica abaixo da terra que segura; para lá dele fica o terreno de hoje, como na vista normal */); /* o muro de suporte da bancada segue até encontrar o muro de trás da baliza */ b9(g, X2 + .005, XF9 + .3, YB - .6, TOPO_M, ZE - .2, zA - .0, muro9); /* à esquerda o muro novo fecha até à porta; à direita há uma parede só, de nível, que nasce por trás da parede da bancada; no cimo a escada abre para o socalco */ TN.caixas[5] = [X2 + .3, xF, zL, -46.4]; TN.caixas[6] = [XC2 + .15, X2 + .32, ZE - 4.2, ZE + 1.2]; /* por trás do muro novo, terra nova e direita */ TN.caixas[4] = [X2, xF, zA - .24, zB + .24]; TN.caixas[7] = [-43.7, -33.1, -63, -40]; TN.caixas[8] = [-33.1, -11.72, -63, -40];
                }
                { // a porta do fundo, branca e alta, de grades, de muro a muro
                    const pb = new THREE.Group(), Lb = zB - zA - .14, Hb = 2.1, q = (a, b, c, y, z, m = ferro) => pb.add(caixa(a, b, c, m, 0, y, z)); [.05, 1.02, Hb - .03].forEach(y => q(.05, .06, Lb, y, Lb / 2)); [.03, Lb - .03].forEach(z => q(.05, Hb, .06, Hb / 2 + .02, z)); for (let z = .15; z < Lb - .1; z += .11) q(.02, Hb - .08, .02, Hb / 2 + .02, z); q(.06, .16, .1, 1.05, Lb - .08); [1, -1].forEach(k => pb.add(caixa(.02, .02, .12, mat(0xd5dade, { metalness: .1, roughness: .4 }), k * .055, 1.09, Lb - .11)));
                    pb.position.set(XF9 + .1, YB + .02, zA + .07); pb.userData.vivo = true; g.add(pb); [zA + .03, zB - .03].forEach(z => g.add(caixa(.07, Hb + .06, .06, ferro, XF9 + .1, YB + Hb / 2 + .03, z))); const gz = new THREE.Group(); gz.userData.vivo = true; g.add(gz); [.35, 1.05, 1.75].forEach(y => gz.add(tubo(.016, .1, ferro, XF9 + .052, YB + y, zA + .066), caixa(.02, .035, .07, ferro, XF9 + .056, YB + y, zA + .035))); TN.portaF = pb; TN.gonzosF = gz; }
                { // a grelha para escoar as águas, sempre encostada ao muro novo: no patamar das placas e, depois das escadas, dá a volta ao canto e segue até à porta do fundo. Na animação abre-se o rasgo no chão e as barras caem no sítio, uma a uma
                    const zinco9 = mat(0x9aa1a8, { metalness: .2, roughness: .5 }), fundo9 = mat(0x14171b), P = [], lanco = [], passo = movel ? .09 : .05, MG = .135 /* meia largura */;
                    const correGrelha = (YG, pts) => pts.slice(1).forEach((b, i) => { // cada lanço acaba em meia-esquadria contra o seguinte: aros unidos no canto, uma régua na diagonal e as barras cortadas por ela
                        const a = pts[i], dir = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l, l]; }, [dx, dz, L] = dir(a, b), vira = (u, v) => -Math.sign(u[0] * v[1] - u[1] * v[0]), s0 = i ? vira(dir(pts[i - 1], a), [dx, dz]) : 0, s1 = pts[i + 2] ? vira([dx, dz], dir(b, pts[i + 2])) : 0, ry = -Math.atan2(dz, dx), rg = new THREE.Group(); // s0 e s1: de que lado fica o canto de fora em cada ponta
                        const q = (x1, x2, h, d, m, y, w) => { const o = caixa(x2 - x1, h, d, m, 0, y, w); o.geometry.translate((x1 + x2) / 2, 0, 0); rg.add(o); }, fim = (s9, w) => s9 ? s9 * w + (s9 * w > 0 ? .009 : -.009) : 0; rg.position.set(a[0], YG, a[1]); rg.rotation.y = ry; rg.userData.vivo = true; g.add(rg);
                        q(s0 ? -MG : 0, L + (s1 ? MG : 0), .012, MG * 2, fundo9, .002, 0); [-.142, .142].forEach(w => q(-fim(s0, w), L + fim(s1, w), .02, .018, zinco9, .004, w)); q(0, L, .012, .012, zinco9, .009, 0); if (!s0) q(-.009, .009, .02, .302, zinco9, .004, 0); if (!s1) q(L - .009, L + .009, .02, .302, zinco9, .004, 0);
                        if (s1) { const o = caixa(MG * 2 * Math.SQRT2, .013, .014, zinco9, L, .0085, 0); o.rotation.y = -s1 * Math.PI / 4; rg.add(o); }
                        const n0 = P.length; for (let u = passo / 2 - (s0 ? Math.floor(MG / passo) * passo : 0), k = 0; u < L + (s1 ? MG : 0); u += passo, k++) { let w1 = -MG, w2 = MG; [[s0, u], [s1, L - u]].forEach(([s9, t]) => { if (!s9 || t >= MG) return; s9 > 0 ? w1 = Math.max(w1, -t) : w2 = Math.min(w2, t); }); const l = w2 - w1; if (l < .015) continue; const w = (w1 + w2) / 2, grossa = k % 20 === 10; P.push([a[0] + dx * u - dz * w, YG + .008, a[1] + dz * u + dx * w, [grossa ? 1.5 : 1, grossa ? 1.4 : 1, l / (MG * 2)], undefined, ry]); } lanco.push({ rg, a: n0, b: P.length }); });
                    correGrelha(YP - .001, [[3.7, ZF + .17], [XD0 - .06, ZF + .17]]); // no patamar das placas, só do lado do muro da rua
                    correGrelha(YB + .006, [[XD3 + .06, ZF + .17], [XC2 - .17, ZF + .17], [XC2 - .17, ZE + .17], [X2 - .17, ZE + .17], [X2 - .17, FRENTE - 6.4 - .27]]); // no pátio: passa em frente à porta do socalco e acaba 20 cm antes da escada para o relvado
                    const o = repetir(new THREE.BoxGeometry(passo * .42, .012, .27), zinco9, P, true), mb = new THREE.Object3D(); mb.rotation.order = 'YXZ'; o.castShadow = false; o.frustumCulled = false; g.add(o); let feito = -1;
                    TN.grelha = k => { if (k === feito) return; feito = k; o.visible = k > .001; const nR = k * 1.2 * P.length; lanco.forEach(({ rg, a, b }) => { const e = limita((nR - a) / (b - a)); rg.visible = e > .001; rg.scale.x = Math.max(.001, e); }); P.forEach(([x, y, z0, e, , ry], n) => { const v = limita((k * 1.12 - .06 - n / P.length) / .06), c = v * v; mb.position.set(x, y + .55 * (1 - c), z0); mb.rotation.set((1 - c) * 1.6, ry, (1 - c) * (n % 2 ? .5 : -.5)); Array.isArray(e) ? mb.scale.set(...e) : mb.scale.setScalar(1); if (v <= 0) mb.scale.setScalar(0); mb.updateMatrix(); o.setMatrixAt(n, mb.matrix); }); o.instanceMatrix.needsUpdate = true; }; 
                }
                { // a terra por trás do muro novo: de nível, rente ao muro, e depois a subir por igual até à encosta e ao muro da estrada
                    const x1 = XC2 + .22, x2 = X2 + .36, zw = ZE - .2, NX = Math.round((x2 - x1) / .55), NZ = 9, v = [], cs = [], ind = [], c = new THREE.Color(), c2 = new THREE.Color(), pl = []; for (let i = 0; i <= NX; i++) { const x = mistura(x1, x2, i / NX), D = Math.min(4.35, zw - LINHA_E(x) - .3); for (let k = 0; k <= NZ; k++) { const d = D * k / NZ, z = zw - d, fim = k === NZ ? .0 : 0; v.push(x, mistura(TOPO_M - .06, aterro(x, z) + .05, suave(limita((d - .5) / Math.max(.3, D - .5))) * limita((D - .7) / 1.8)) - fim, z); c.set(0x5f7d3a).lerp(c2.set(0x7d9a48), limita(.5 + ruido(x * 4, z * 4) * .6)); cs.push(c.r, c.g, c.b); if (i && k) { const a = i * (NZ + 1) + k, b = a - NZ - 1; ind.push(b - 1, a - 1, a, b - 1, a, b); } } }
                    const gg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); gg.setIndex(ind); gg.computeVertexNormals(); const o = new THREE.Mesh(gg, mat(0xffffff, { vertexColors: true, roughness: 1, side: THREE.DoubleSide })); o.receiveShadow = true; g.add(o);
                    for (let x = x1 + .8; x < x2 - 1.4; x += .95) { const D = Math.min(4.35, zw - LINHA_E(x) - .3), d = .9 + acaso() * Math.max(.1, D - 1.6), q = .22 + acaso() * .28, y = mistura(TOPO_M - .06, aterro(x, zw - d) + .05, suave(limita((d - .5) / Math.max(.3, D - .5))) * limita((D - .7) / 1.8)); if (acaso() < .75) pl.push([x, y + q * .3, zw - d, [q * 1.2, q * .8, q], [0x7c9a45, 0x5c7a35, 0x8ba64f, 0x4e7236][pl.length % 4], acaso() * 6]); } g.add(repetir(new THREE.IcosahedronGeometry(1, movel ? 0 : 1), mat(0xffffff, { roughness: 1 }), pl, true));
                }
            }
        }
        { TN.vista = [40.5, TOPO2 + 1.7, ZN + .75]; TN.aPorta = 0; // a vista final: em cima, no passeio por trás do Sector Norte, virada para a bancada e o campo
        }
        { // 4: a divisória, a meio da escada alargada: tubo branco como o da varanda, um pouco mais alta, com os prumos a direito em cada degrau e duas portas de tubo iguais às do Topo Poente; e a escada nova a meio do Sector Norte. Cada peça sobe na sua vez
            const g = passo9(), [xa, xb0] = entreCadeiras(MEIO2), X = (xa + SN.sul) / 2, HS = [1.45, 1.06, .67, .28], chaoU = u => u < 0 ? .2 : u >= 6.4 ? TOPO2 : .12 + .43 * Math.floor(u / .8 + 1e-6), solta9 = o => { o.userData.vivo = true; g.add(o); return o; }; TN.lancos = []; TN.degrausN = [];
            const prumo = (f, u, x = X, y0 = chaoU(u), y1 = y0 + HS[0]) => { const z = FRENTE - u; f.add(tubo(.03, y1 - y0, ferro, x, (y0 + y1) / 2, z), ); const c = new THREE.Mesh(new THREE.SphereGeometry(.032, 16, 12), ferro); c.position.set(x, y1, z); f.add(c); }; // prumo a direito, com a base aparafusada ao chão
            const uB = -(VARANDIM - 1.47 - FRENTE), uV = -(VARANDIM - .07 - FRENTE), uP = 6.46, uF = medidas.muro - .17, linha = u => u <= .16 ? .2 : u >= uP ? TOPO2 : mistura(.2, TOPO2, (u - .16) / (uP - .16)); // de baixo para cima; 'linha' é a inclinação da escada
            const uM = FRENTE - VARANDIM - .06, baixa9 = u => mistura(.9 / HS[0], 1, limita((u - uM) / (.16 - uM))); /* do varandim, à altura dele, os tubos sobem a direito até ao primeiro prumo da escada */ const nos = [uB, (uB + .16) / 2, .16, 1.76, 3.36, 4.96, uP]; nos.slice(1).forEach((b, i) => { const a = nos[i], f = new THREE.Group(); if (!i) prumo(f, a, X, chaoU(a), linha(a) + HS[0] * baixa9(a)); prumo(f, b, X, chaoU(b), linha(b) + HS[0] * baixa9(b)); HS.forEach((h, n) => f.add(canos([[X, linha(a) + h * baixa9(a), FRENTE - a], [X, linha(b) + h * baixa9(b), FRENTE - b]], n ? .026 : .032, ferro))); TN.lancos.push(solta9(f)); });
            const borr9 = mat(0x23272e, { roughness: .9 }), porta9 = (u0, u1, y, k0 = 1, k1 = 1) => { // a porta: três lados e travessas de tubo, sem pernas, presa por dois suportes ao prumo; do outro lado, o prumo onde encosta
                const p = new THREE.Group(), d9 = Math.sign(u0 - u1), L = Math.abs(u1 - u0) - .15, f = new THREE.Group(), t = (a, b, r = .028) => f.add(canos([a, b], r, ferro)); const naParede = k1 === 1; if (naParede) { // o batente: uma aba simples no prumo da varanda, a meio da porta, do lado dos visitantes, para ela só abrir para dentro da Central
                    const h = (HS[1] + HS[2]) / 2, zb = FRENTE - u1 - d9 * .062; p.add(caixa(.012, .09, .11, ferro, X + .037, y + h, zb + d9 * .02), caixa(.008, .06, .045, borr9, X + .029, y + h, zb - d9 * .008)); } HS.forEach(h => t([0, h * k0, 0], [0, h * k1, d9 * L])); [[0, k0], [L, k1]].forEach(([z, k]) => t([0, HS[3] * k, d9 * z], [0, HS[0] * k, d9 * z]));
                if (naParede) [.94, .46].forEach(h => p.add(caixa(.11, .13, .014, ferro, X, y + h, FRENTE - u0 + d9 * .007), caixa(.034, .06, .061, ferro, X, y + h, FRENTE - u0 + d9 * .044))); /* dois suportes aparafusados à parede, iguais aos da porta a sul */ else [HS[0] * k0 - .16, HS[3] * k0 + .16].forEach(h => p.add(caixa(.05, .06, .08, ferro, X, y + h, FRENTE - u0 + d9 * .035))); const inox9 = mat(0xd5dade, { metalness: .1, roughness: .4 }); f.add(caixa(.05, .15, .09, inox9, 0, (HS[0] + HS[1]) / 2 * k1 - .06, d9 * (L - .05)), ...[1, -1].map(s => caixa(.02, .02, .12, inox9, s * .045, (HS[0] + HS[1]) / 2 * k1 - .04, d9 * (L - .1)))); // suportes, fechadura e puxadores
                f.position.set(X, y, FRENTE - u0 + d9 * .075); f.userData.vivo = true; p.add(f); TN.lancos.push(solta9(p)); return f; };
            TN.porta = porta9(uB, uM, .2, baixa9(uB), baixa9(uM)); TN.portaT = porta9(medidas.muro - .11, uP, TOPO2); // em baixo, do passeio até ao varandim; em cima, na passagem por trás da última fila, até à face da escada do patamar
            SN.filas.forEach(([d, y]) => { const f = new THREE.Group(), de = (x1, x2) => f.add(passeioP(caixa(x2 - x1, .22, .4, mat(0xc9c6bf), (x1 + x2) / 2, y + .11, FRENTE - d - .1), 4)); de(xb0 - .02, SN.sul); de(...SN.meio); const i = TN.degrausN.length; f.add(letras9([SN.sul - .15, SN.meio[0] + .15, SN.meio[1] - .15].map(x => [x, i ? y + .115 : .285, FRENTE - d + .104, 1, i]))); TN.degrausN.push(solta9(f)); }); // os degraus, iguais aos das outras escadas, um a um
            { // a obra, passo a passo: as cadeiras levantam e somem, os muros descem, nascem os degraus, sobe a vedação e fecham as portas
                const cad = SN.g.children.find(o => o.isInstancedMesh), muros = SN.g.children.filter(o => !o.isInstancedMesh), m0 = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), roda = new THREE.Quaternion(), eixo = new THREE.Vector3(1, 0, 0), M = new THREE.Matrix4(), NADA9 = new THREE.Matrix4().makeScale(0, 0, 0), yM = muros.map(o => o.position.y), zs = [...new Set(muros.map(o => o.position.z.toFixed(2)))].map(Number).sort((a, b) => b - a); cad.frustumCulled = false;
                for (let i = 0; i < cad.count; i++) { const m = new THREE.Matrix4(); cad.getMatrixAt(i, m); v.setFromMatrixPosition(m); const fila = zs.findIndex(z => Math.abs(z - v.z) < .4), col = SAEM.findIndex(c => Math.abs(c - v.x) < .05); m0.push([m, (fila < 0 ? 0 : fila) * 190 + col * 90]); }
                let feito = null; const mola = k => k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 7) : 1;
                TN.obra = t => { const fase = t < 11500 ? -1 : t > 23000 ? 1 : 0; if (fase && fase === feito) return; const passo9s = Math.floor(t / 400); if (feito !== fase || (!fase && TN.sombraT !== passo9s)) { TN.sombraT = passo9s; desenhador.shadowMap.needsUpdate = true; } /* as sombras acompanham a obra: senão ficava no chão a das cadeiras que já saíram */ feito = fase; sujo = true; const p = (a, d) => limita((t - a) / d);
                    m0.forEach(([m, at], i) => { const k = p(11800 + at, 620); SN.num.setMatrixAt(i, k <= 0 ? m : NADA9); if (k <= 0) { cad.setMatrixAt(i, m); return; } if (k >= 1) { cad.setMatrixAt(i, NADA); return; } m.decompose(v, q, s); const e = suave(k); v.y += .75 * e; roda.setFromAxisAngle(eixo, -.9 * e); q.multiply(roda); s.multiplyScalar(1 - Math.pow(k, 3)); cad.setMatrixAt(i, M.compose(v, q, s)); }); cad.instanceMatrix.needsUpdate = SN.num.instanceMatrix.needsUpdate = true;
                    muros.forEach((o, i) => { const k = suave(p(13500 + zs.indexOf(Number(o.position.z.toFixed(2))) * 110, 700)); o.position.y = yM[i] - .62 * k; o.visible = k < .995; }); SN.g.visible = fase < 1;
                    TN.degrausN.forEach((f, i) => { const k = p(14700 + i * 210, 520); f.visible = k > 0; f.position.y = -.26 * (1 - suave(k)); });
                    TN.lancos.forEach((f, i) => { const k = p(17000 + i * 260, 950); f.visible = k > 0; f.position.y = -2 * (1 - suave(k)); });
                    TN.porta.rotation.y = -1.5 * (1 - mola(p(20700, 1300))); TN.portaT.rotation.y = -1.5 * (1 - mola(p(21400, 1300))); };
                [TN.porta, TN.portaT, ...TN.lancos].forEach(f => juntar(f)); TN.obra(-1);
            }
        }
        TN.nome = null; const dizerN = () => { TN.nome = solto(TN.g, 3.4, .92, 1040, (k, a, b) => { k.clearRect(0, 0, a, b); k.fillStyle = 'rgba(9,14,36,.9)'; k.beginPath(); k.roundRect(6, 6, a - 12, b - 12, 34); k.fill(); k.strokeStyle = '#ff5a66'; k.lineWidth = 9; k.stroke(); k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillStyle = '#fff'; k.font = '112px Gilroy-Bold, Arial'; k.fillText('SECTOR NORTE', a / 2, b * .39, a * .9); k.fillStyle = '#ff5a66'; k.font = '56px Gilroy-Bold, Arial'; k.fillText('EQUIPA VISITANTE', a / 2, b * .76, a * .9); }); TN.nome.position.set(38.4, 7.4, -33.5); sujo = true; }; /* sem o nome flutuante do Sector Norte */
    }
    // casa do material de campo, ao fundo do passeio, e ao lado, até à lona do Albano Aktiv, um espaço sem cobertura para as balizas da formação
    const zonaM = { g: new THREE.Group(), corpo: new THREE.Group(), tampa: new THREE.Group(), balizas: [], folhas: [], corte: { value: 0 }, cerca: new THREE.Group() }; zonaM.g.add(zonaM.cerca); zonaM.g.visible = false; cena.add(zonaM.g); zonaM.g.add(zonaM.corpo); zonaM.corpo.add(zonaM.tampa);
    {
        const E = -43.9, D = DEGRAU, P = REDE + .05, F1 = 36.4, F2 = 36.65, T2 = 41.1, CH = .2, AL = 3.42, VP = 2.3, HE = -49.3, TC = 42.2, PA = .104, DP = D + .22, EP = DP + 1.5, g = zonaM.corpo, fora = cal, dentroM = mat(0xe9edf2, { emissive: 0xfff3dc, emissiveIntensity: .3 }), azulM = mat(0x1d4f9c, { roughness: .6 }), realM = mat(0x3a62b0, { roughness: .6 }), aluM = mat(0xc9d0d6, { metalness: .5, roughness: .4 }), chapaM = mat(0xf7f8fa, { roughness: .45 }), amarelo = mat(0xffd23f), laranja = 0xff6a1a;
        const b = (x1, x2, y1, y2, z1, z2, m, onde = g) => { const o = caixa(x2 - x1, y2 - y1, z2 - z1, m, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); onde.add(o); return o; };
        b(D + .02, HE - .03, .05, CH + .015, F1 + .06, TC - .03, mat(0xb9b3a7, { roughness: 1 }), zonaM.g); b(HE - .02, E, .02, PA, F1 - .03, T2, mat(0xbfb7a8, { roughness: 1 }), zonaM.g); // chão, à altura do passeio
        b(D - .23, D + .03, BAIXO, .05, F1, TC, cal, zonaM.g); b(D - .23, HE, BAIXO, .05, TC - .2, TC, cal, zonaM.g); // por fora desce até ao estacionamento, como o muro
        b(D - .23, D + .03, 0, AL, F1, TC, fora); b(D - .23, HE, 0, AL, TC - .16, TC, fora); const JA = 37.5, JB = 39.5, JP = 1.27, JT = 2.4, comVao = (x1, x2, y1, y2, z1, z2, m) => { b(x1, x2, y1, y2, z1, JA, m); b(x1, x2, y1, y2, JB, z2, m); b(x1, x2, y1, Math.min(y2, JP), JA, JB, m); if (y2 > JT) b(x1, x2, JT, y2, JA, JB, m); }; comVao(HE - .16, HE, 0, AL, F1, TC, fora); // casa, com a janela do balcão aberta para o espaço das balizas
        b(HE, E, 0, 2.35, T2 - .2, T2, muroBranco); b(E - .2, E, 0, 1.5, F2 - .01, 39.4, muroBranco); b(E - .2, E, 0, 2.35, 39.4, T2 - .2, muroBranco); // muros do espaço das balizas, à altura do das publicidades; ao fundo, mais alto, a segurar a terra
        b(D + .03, D + .05, CH, AL, F1 + .2, TC - .16, dentroM); b(D, HE - .16, CH, AL, TC - .18, TC - .16, dentroM); comVao(HE - .18, HE - .16, CH, AL, F2, TC - .16, dentroM);
        b(D, HE, VP, AL, F1, F1 + .2, fora); b(D, DP, 0, VP + .03, F1, F1 + .2, fora); b(EP, HE, 0, VP + .03, F1, F1 + .2, fora); b(DP, DP + .07, CH, VP, F1 - .01, F1 + .21, aluM); b(EP - .07, EP, CH, VP, F1 - .01, F1 + .21, aluM); b(DP, EP, VP - .06, VP, F1 - .01, F1 + .21, aluM); // frente: uma só porta, encostada à direita
        // o que se levanta para se ver lá dentro: a cobertura e a frente por cima do muro das publicidades
        const solta = m => { m.transparent = true; m.userData.solto = true; return m; }, coberta = solta(mat(0x9b9d9e, { roughness: .9 })), azulT = solta(mat(0x2f62b5, { roughness: .6 }));
        // no estilo dos balneários: branco em cima, azul em baixo, beirado azul e janela alta com grades
        b(D - .3, HE + .25, AL + .02, AL + .18, F1 - .5, TC + .18, coberta, zonaM.tampa); b(D - .34, HE + .29, AL - .06, AL + .16, F1 - .55, F1 - .5, azulT, zonaM.tampa); b(D - .34, HE + .29, AL - .06, AL + .16, TC + .18, TC + .23, azulT, zonaM.tampa); b(D - .35, D - .3, AL - .06, AL + .16, F1 - .55, TC + .23, azulT, zonaM.tampa); b(HE + .25, HE + .3, AL - .06, AL + .16, F1 - .55, TC + .23, azulT, zonaM.tampa);
        b(EP, HE + .015, .03, CH + 1.05, F1 - .02, F1 + .1, real); b(HE, HE + .015, PA, CH + 1.05, F1, T2 - .2, real); b(D - .24, DP, .03, CH + 1.05, F1 - .02, F1 + .1, real); b(DP, EP, .03, CH + .02, F1 - .012, F1 + .14, mat(0xbdb6a6, { roughness: 1 }), zonaM.g); b(D + .05, D + .06, CH, CH + 1.05, F1 + .2, TC - .18, azulM); b(D, HE - .18, CH, CH + 1.05, TC - .195, TC - .18, azulM); b(HE - .195, HE - .18, CH, CH + 1.05, F2, TC - .18, azulM); // azul até meio, por fora e por dentro
        { // janela aberta, sem pala, e o balcão de entrega do lado de dentro
            const c = mat(0xe9edf2), tampo = mat(0xb98a57, { roughness: .6 }); [[JA - .05, JA], [JB, JB + .05]].forEach(([u, v]) => b(HE - .2, HE + .05, JP, JT + .05, u, v, c)); b(HE - .2, HE + .05, JT, JT + .05, JA, JB, c); b(HE - .2, HE, JP - .04, JP + .02, JA - .05, JB + .05, tampo);
            b(HE - .84, HE - .2, CH, CH + 1, JA - .3, JB + .3, azulM); b(HE - .9, HE - .18, CH + 1, CH + 1.06, JA - .35, JB + .35, tampo); b(HE - .86, HE - .84, CH + .1, CH + .9, JA - .2, JB + .2, realM);
            [[38, 0x1d4f9c], [38.35, 0xffffff]].forEach(([z, cor]) => b(HE - .66, HE - .36, CH + 1.06, CH + 1.2, z - .13, z + .13, mat(cor))); b(HE - .62, HE - .42, CH + 1.06, CH + 1.075, 39, 39.3, mat(0xf7f5ee)); // coletes dobrados e a folha das requisições
            boneco(g, [HE - 1.22, CH, 38.6], 0x1d4f9c, 'conversa', { ry: Math.PI / 2 });
        }
        { // vedação por cima do muro, da esquina dos balneários até à casa, com a altura do edifício
            const H9 = 1.5, T9 = 3.58, via = [[-55.2, 29.75], [-55.2, 30.8], [D - .1, 30.8], [D - .1, F1]], posteV = mat(0xe9edf0, { metalness: .3, roughness: .5 });
            for (let n = 1; n < via.length; n++) { const [x1, z1] = via[n - 1], [x2, z2] = via[n], L = Math.hypot(x2 - x1, z2 - z1), o = caixa(x1 === x2 ? .05 : L, .05, x1 === x2 ? L : .05, posteV, (x1 + x2) / 2, T9, (z1 + z2) / 2); zonaM.cerca.add(malha([[x1, H9, z1, x2, H9, z2, T9 - H9]]), o); for (let k = 0, q = Math.max(1, Math.round(L / 1.9)); k <= q; k++) zonaM.cerca.add(tubo(.04, T9 - H9, posteV, mistura(x1, x2, k / q), (T9 + H9) / 2, mistura(z1, z2, k / q))); }
        }
        zonaM.g.add(taludeF([[D - .22, TC + .03], [HE + .03, TC + .03], [HE + .03, T2 + .03], [E + .03, T2 + .03], [E + .03, F2]]));
        zonaM.mats = [coberta, azulT];
        // uma só porta
        const L = EP - DP - .14; [[DP + .07, 1, 1.6]].forEach(([x, k, abre]) => {
            const f = new THREE.Group(), q = (a, c, y1, y2, e, m, z = 0) => f.add(caixa(c - a, y2 - y1, e, m, k * (a + c) / 2, (y1 + y2) / 2, z));
            q(.01, L - .01, .04, VP - CH - .08, .06, azulM); for (let n = 1; n < 8; n++) q(L * n / 8 - .012, L * n / 8 + .012, .1, VP - CH - .14, .075, realM); q(L - .16, L - .12, .85, 1.25, .16, aluM); [.3, 1.75].forEach(y => q(0, .1, y, y + .12, .09, aluM));
            f.position.set(x, CH + .02, F1 + .04); g.add(f); zonaM.folhas.push({ f, k, abre });
        });
        // duas balizas da formação, arrumadas de topo para o campo, encostadas ao muro, com o balcão livre
        const redeM = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .42 }), LM = 2.1, AM = 2;
        for (let n = 0; n < 2; n++) {
            const q = new THREE.Group(), r = [], perfilM = v => [-.35 - v * .75, AM * (1 - v)];
            [-LM, LM].forEach(z => { q.add(caixa(.1, AM + .05, .1, chapaM, 0, (AM + .05) / 2, z)); const f = tubo(.032, Math.hypot(.75, AM), chapaM, -.725, AM / 2, z); f.rotation.z = -Math.atan2(.75, AM); q.add(f, caixa(.36, .05, .05, chapaM, -.18, AM, z), caixa(1.1, .05, .05, chapaM, -.55, .05, z)); const roda = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .06, 14).rotateX(Math.PI / 2), mat(0x20242c)); roda.position.set(-1, .1, z + Math.sign(z) * .06); q.add(roda); });
            q.add(caixa(.1, .1, LM * 2 - .1, chapaM, 0, AM, 0), caixa(.05, .05, LM * 2, chapaM, -.35, AM, 0), caixa(.05, .05, LM * 2, chapaM, -1.1, .05, 0));
            for (let z = -LM; z <= LM + .01; z += .19) { const a = perfilM(0), c = perfilM(1); r.push(0, AM, z, ...a, z, ...a, z, ...c, z); }
            for (let k = 0; k <= 1; k += .1) { const a = perfilM(k); r.push(...a, -LM, ...a, LM); [-LM, LM].forEach(z => r.push(...a, z, 0, a[1], z)); }
            q.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(r, 3)), redeM));
            q.position.set(E - .36 - n * .7, PA, 38.7); g.add(q); zonaM.balizas.push(q);
        }
        // prateleiras ao fundo, de frente para a porta
        const A = D + .08, B = HE - .24, Z = TC - .2, bolas = [], cones = [], chapeus = [], pinos = [];
        [.55, 1.12, 1.68, 2.22].forEach(y => b(A, B, CH + y, CH + y + .04, Z - .52, Z, aluM)); [A, (A + B) / 2, B - .04].forEach(x => b(x, x + .04, CH, CH + 2.3, Z - .52, Z - .48, aluM));
        for (let k = 0; k < 12; k++) bolas.push([A + .25 + k * .33, CH + 1.27, Z - .28, .11, [0xffffff, 0xffffff, 0x6fb4e6][k % 3]], [A + .25 + k * .33, CH + 1.83, Z - .28, .11, [0xffffff, 0xffd23f, 0xffffff][k % 3]]);
        for (let k = 0; k < 6; k++) for (let n = 0; n < 4; n++) cones.push([A + .22 + k * .32, CH + .74 + n * .035, Z - .28, 1, [laranja, 0xffd23f][k % 2]]);
        for (let k = 0; k < 4; k++) for (let n = 0; n < 9; n++) chapeus.push([A + 2.4 + k * .4, CH + .605 + n * .022, Z - .28, 1, [0xff6a1a, 0xffd23f, 0x35c46a, 0x3f9fd8][k]]);
        [0x1d4f9c, 0xffffff, 0xc21d27, 0x1d4f9c, 0x6fb4e6, 0xffffff, 0x1d4f9c, 0xffffff].forEach((c, n) => b(A + .15 + n * .46, A + .5 + n * .46, CH + 2.26, CH + 2.44, Z - .42, Z - .1, mat(c))); // equipamento dobrado
        [0x1d4f9c, 0xff6a1a, 0xffd23f, 0x35c46a].forEach((c, n) => b(D + .06, D + .13, 1.35, 1.95, 38.35 + n * .34, 38.62 + n * .34, mat(c))); // coletes pendurados
        for (let k = 0; k < 9; k++) pinos.push([A + .12 + (k % 3) * .09, CH + .85, 40.45 + Math.floor(k / 3) * .1, 1, [0xffd23f, 0xff6a1a, 0x3f9fd8][k % 3]]); b(A + .02, A + .4, CH, CH + .28, 40.35, 40.75, azulM); // pinos altos, num suporte
        const cx = -51.3, cz = 40.2; [[-.42, -.28], [.42, -.28], [-.42, .28], [.42, .28]].forEach(([x, z]) => g.add(tubo(.02, .75, aluM, cx + x, CH + .5, cz + z))); [.2, .5, .86].forEach(y => { [-.28, .28].forEach(z => g.add(caixa(.86, .025, .025, aluM, cx, CH + y, cz + z))); [-.42, .42].forEach(x => g.add(caixa(.025, .025, .58, aluM, cx + x, CH + y, cz))); }); // carrinho das bolas
        for (let k = 0; k < 24; k++) bolas.push([cx - .29 + (k % 4) * .193, CH + .32 + Math.floor(k / 8) * .19, cz - .12 + (Math.floor(k / 4) % 2) * .24, .11, [0xffffff, 0x6fb4e6, 0xffffff, 0xffd23f][(k * 7) % 4]]);
        for (let k = 0; k < 4; k++) cones.push([-52.3 + k * .2, CH + .17, 41, 1, laranja]);
        [0, 1, 2].forEach(n => { const x = -53.1 + n * .16; [38.7, 39.35].forEach(z => b(x, x + .03, CH, CH + .42, z, z + .03, amarelo)); b(x, x + .03, CH + .4, CH + .43, 38.7, 39.38, amarelo); }); // barreiras
        const E8 = 1 + PX[2] / PX[1]; [bolas, cones, chapeus, pinos].forEach(l => l.forEach(q => { const e = q[3]; q[3] = [e / E8, e, e]; })); // o passeio estica nesta zona: assim ficam redondas
        g.add(repetir(new THREE.SphereGeometry(1, 12, 9), mat(0xffffff, { roughness: .5 }), bolas), repetir(new THREE.ConeGeometry(.105, .3, 12), mat(0xffffff, { roughness: .7 }), cones), repetir(new THREE.CylinderGeometry(.05, .13, .03, 14), mat(0xffffff, { roughness: .7 }), chapeus), repetir(new THREE.CylinderGeometry(.018, .018, 1.65, 6), mat(0xffffff, { roughness: .6 }), pinos));
        const nomeM = () => { zonaM.nome = solto(zonaM.g, 3.3, .42, 1100, (c, a, b2) => { c.clearRect(0, 0, a, b2); c.fillStyle = '#fff'; c.shadowColor = 'rgba(5,9,25,.85)'; c.shadowBlur = 16; c.font = '96px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ARMAZÉM', a / 2, b2 / 2 + 4, a * .95); }); zonaM.nome.position.set((D + HE) / 2, AL + .75, F1 + .6); sujo = true; }; // nome a flutuar
        document.fonts ? document.fonts.load('40px Gilroy-Bold').then(nomeM, nomeM) : nomeM();
        // a terra, as pedras e o mato que estão nesse sítio deixam de se desenhar
        const recorta = (m, mais) => { if (m.userData.recorta) return; m.userData.recorta = true; const antes9 = m.onBeforeCompile; m.onBeforeCompile = (sh, d9) => { antes9.call(m, sh, d9);
            sh.uniforms.corteM = zonaM.corte; sh.uniforms.corteN = TN.corte; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCorte;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 pCorte = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\npCorte = instanceMatrix * pCorte;\n#endif\nvCorte = (modelMatrix * pCorte).xyz;');
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCorte;\nuniform float corteM, corteN;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (corteN > .001 && abs(vCorte.x - ${CX.toFixed(2)}) < 70. * corteN && (vCorte.y > 2. || vCorte.x > 52.4 || vCorte.x < -14.) && (${[...TN.caixas, ...(mais ? [mais] : [])].map(q => q.map(v => v.toFixed(3))).map(([a, b, c, d], n) => `(vCorte.x > ${a} && vCorte.x < ${b} && vCorte.z > ${c} && vCorte.z < ${d}${n === 5 || n === 6 ? ' && vCorte.z > vCorte.x * .3406 - 69.77' : n === 0 ? ` && vCorte.z > ${TN.linhaR[0].toFixed(4)} + vCorte.x * (${TN.linhaR[1].toFixed(5)} + vCorte.x * (${TN.linhaR[2].toFixed(6)}))` : n > 6 ? (l => ` && vCorte.z > ${l} - .1 && vCorte.z < ${l} + ${n === 7 ? '1.6' : '3.72'}`)(`(${TN.linhaP[0].toFixed(4)} + vCorte.x * (${TN.linhaP[1].toFixed(5)} + vCorte.x * (${TN.linhaP[2].toFixed(6)})))`) : ''})`).join(' || ')})) discard;\nif (corteM > .001 && vCorte.x < mix(${(D - .05).toFixed(2)}, ${E.toFixed(2)}, corteM) && vCorte.y > .1 && vCorte.x > ${(D - .05).toFixed(2)} && vCorte.x < ${(E - .02).toFixed(2)} && vCorte.z > 36.62 && vCorte.z < (vCorte.x < ${(HE - .02).toFixed(2)} ? ${(TC - .02).toFixed(2)} : ${(T2 - .02).toFixed(2)})) discard;`);
        }; m.customProgramCacheKey = () => 'recorta' + (mais || '') + (m.userData.chave || ''); m.needsUpdate = true; };
        zonaM.pedras = []; recorta(terreno.material); recorta(terreno.userData.fina.material); recorta(terreno.userData.barreira.material, [22, 66, -54, -47.5]); /* a barreira de terra já não passa por cima da escada */ recorta(terreno.userData.faixa.material); recorta(terreno.userData.socalco.material); recorta(arame); recorta(mat(0xaaa294, { roughness: 1, side: THREE.DoubleSide })); const mi = new THREE.Matrix4(), vi = new THREE.Vector3();
        { // a mancha de luz na rampa do bar, assente no plano do chão que lá está
            cena.updateMatrixWorld(true); const [X, z, y] = cena.userData.luzBar, x = puxa0(X), raio9 = new THREE.Raycaster(), cx9 = new THREE.Box3(), alvos = []; cena.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry.attributes.position) return; cx9.setFromObject(o); if (cx9.min.x < x + 2 && cx9.max.x > x - 2 && cx9.min.z < z + 2 && cx9.max.z > z - 2 && cx9.min.y < y + 1) alvos.push(o); });
            const pts = []; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { raio9.set(new THREE.Vector3(x + a * .5, y + .7, z + b * .5), new THREE.Vector3(0, -1, 0)); raio9.far = 4; const h = raio9.intersectObjects(alvos, false)[0]; if (h) pts.push([a * .5, b * .5, h.point.y]); }
            const ys = pts.map(q => q[2]).sort((a, b) => a - b), med = ys[ys.length >> 1], bons = pts.filter(q => Math.abs(q[2] - med) < .35), N9 = bons.length || 1, m0 = [0, 1, 2].map(i => bons.reduce((u, q) => u + q[i], 0) / N9); let sxx = 1e-6, szz = 1e-6, sxy = 0, szy = 0; bons.forEach(q => { const dx = q[0] - m0[0], dz = q[1] - m0[1], dy = q[2] - m0[2]; sxx += dx * dx; szz += dz * dz; sxy += dx * dy; szy += dz * dy; });
            if (bons.length > 5) { const ix = limita(sxy / sxx, -.3, .3), iz = limita(szy / szz, -.3, .3), R = 3.4, em = (a, b) => [x + a, m0[2] + (a - m0[0]) * ix + (b - m0[1]) * iz + .05, z + b], v = [...em(-R, -R), ...em(R, -R), ...em(-R, R), ...em(R, R)], g9 = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g9.setIndex([0, 2, 1, 1, 2, 3]);
                const m9 = brilhoRua.clone(); m9.defines = {}; const o = new THREE.Mesh(g9, m9); o.onBeforeRender = () => { m9.opacity = brilhoRua.opacity * .7; }; cena.add(o); }
        }
        cena.updateMatrixWorld(true); cena.traverse(o => { if (!o.isInstancedMesh) return; let p = o; while (p.parent && p.parent !== cena) p = p.parent; if (p === TN.g || p === cobertura || o.parent.userData.banco) return; for (let n = 0; n < o.count; n++) { o.getMatrixAt(n, mi); vi.setFromMatrixPosition(mi).applyMatrix4(o.matrixWorld); if (vi.z > -30 || vi.z < -64 || vi.x < -44.5 || vi.x > 68 || vi.y < (vi.x > 52.4 ? -1 : vi.x < -14 ? .4 : 2) || (o.geometry.type === 'CylinderGeometry' && (vi.x > 24 ? vi.z < vi.x * .3406 - 69.72 : vi.z < -58 && (vi.x < -44 || vi.x > TN.caixas[0][1] + .36)))) continue; /* os prumos da vedação da rua ficam */ if (TN.limpa(vi.x, vi.z) || TN.caixas.some(([a, b, c, d], k) => k && vi.x > a - (k ? .9 : .75) && vi.x < b + (k ? .9 : .75) && vi.z > c - [-.2, .9, .9, 2.3, .3, .5, 0][k] && vi.z < d + .9)) TN.pedras.push({ o, n, m: mi.clone() }); } });
        cena.traverse(o => { if (!o.isInstancedMesh || g.children.includes(o)) return; for (let n = 0; n < o.count; n++) { o.getMatrixAt(n, mi); vi.setFromMatrixPosition(mi).applyMatrix4(o.matrixWorld); if (vi.x > D - .4 && vi.x < E + 1.3 && vi.z > 36.3 && vi.z < TC + 1.7 && vi.y > -.3 && vi.y < 6) { let p = o; while (p.parent && p.parent !== cena) p = p.parent; if (p !== zonaM.g && p !== casa) zonaM.pedras.push({ o, n, m: mi.clone() }); } if (vi.x > D - 3 && vi.x < E + 3 && vi.z > 35.6 && vi.z < TC + 3 && vi.y < 5) { recorta(o.material); } } });
        { const [px, pz, py] = placar.zona; placar.mato = []; cena.traverse(o => { if (!o.isInstancedMesh) return; for (let n = 0; n < o.count; n++) { o.getMatrixAt(n, mi); vi.setFromMatrixPosition(mi).applyMatrix4(o.matrixWorld); if (Math.abs(vi.x - px) < 4.6 && vi.z > pz - 1.6 && vi.z < pz + 2.2 && vi.y < py + 4) placar.mato.push({ o, n, m: mi.clone() }); } }); } // o mato e as pedras onde assentam as sapatas e os postes do placar saem quando ele se constrói
    }
    // [de, para]: tudo, rouparia, bilheteira, cabine nova, água quente, entrada do bar, placar, bancos e zona do material
    const FUTUROS = (movel ? [[[-24, 19, -27], [-55.5, -5, -25.5]], [[-39.5, 17, -37.4], [-56.4, -2.2, -35.4]], [[-58.6, 4.6, -52], [-56.4, .5, -42.4]], [[-36, 32, 1], [-58.6, 2.4, 1]], [[-65.3, .7, -32.3], [-57.3, -2.05, -32.1]], [[-72.6, .4, -26.4], [-62.8, -2.9, -26.6]], [[-3.4, 3.6, 12.6], [-2.9, 2.5, 39.4]], [[20.6, 2.6, 23.4], [20.2, -0.9, 36.4]], [[-41.2, 11.6, 23.8], [-48.5, -1, 38.2]]]
        : [[[-30.5, 14.5, -27.5], [-55.5, -.6, -29.5]], [[-45.2, 11.2, -38.2], [-56.5, .4, -34.4]], [[-58.6, 3.2, -49], [-54.9, 1.7, -41.2]], [[-38, 21.5, 4.6], [-59.4, 5.4, 3.6]], [[-64.6, .5, -33], [-57.3, -1.1, -31.3]], [[-71.3, .2, -24.6], [-62.8, -1.7, -27.7]], [[.7, 3.2, 20.4], [.4, 4.55, 39.4]], [[21, 2.5, 25.6], [22.4, 1.25, 36.4]], [[-43.6, 8.2, 26.4], [-46.9, 1.1, 37.8]]]).map(v => v.map(q => new THREE.Vector3(...q)));
    // estacionamento: da estrada, pela rampa, até ao portão; ele abre e vê-se o parque todo, sem o arraial
    const VP = [[[-110, -2.1, -41], [-95, -5.4, -26]], [[-100.4, -1.6, -34.5], [-89, -7.6, -17.5]], [[-91.2, -4.6, -17.6], [-80, -7.3, -12.6]], [[-87.6, -5.9, -13.6], [-78, -7.1, -12.2]], [[-81.5, -3.2, -15.8], [-70, -7.6, -1]], movel ? [[-86, 10, -23.5], [-69.5, -9.5, -.5]] : [[-83.4, 7.4, -22.5], [-71.2, -8.8, -2.6]]];
    let pausaP = null; const tempoP = () => reduzido ? 1e5 : (pausaP ?? performance.now()) - trocaEm, VPv = [new THREE.Vector3(), new THREE.Vector3()];
    const CAMINHO = new THREE.CatmullRomCurve3([
        ...[-176, -164, -152, -140, -128, -119, -112].map(x => /* desde o início da estrada */ { const e = eixoEstrada.reduce((u, q) => Math.abs(q.x - x) < Math.abs(u.x - x) ? q : u), b = eixoEstrada[Math.min(280, eixoEstrada.indexOf(e) + 1)], a = eixoEstrada[Math.max(0, eixoEstrada.indexOf(e) - 1)], k = b.x > a.x ? 1 : -1, L = Math.hypot(b.x - a.x, b.z - a.z); return new THREE.Vector3(e.x - (b.z - a.z) * k / L * 1.9, e.y + 3.5, e.z + (b.x - a.x) * k / L * 1.9); }), // a subir, pela faixa da direita
        ...[6, 14, 22, 30, 38, 46, 52, 60].map(n => { const q = PONTOS_A[n]; const X = empurra(q.x + q.nx * .5), Z = q.z + q.nz * .5; return new THREE.Vector3(X, pisoA(q.x, q.z) + mistura(3.6, 2.5, limita(n / 40)), empurraZ(X, Z)); /* nas posições finais, pelo meio da rampa: não roça na vedação nem no PT */ }) // e pela rampa abaixo
    ], false, 'centripetal'); CAMINHO.arcLengthDivisions = 600;
    const LC = CAMINHO.getLength(), PARA = (() => { let u = 0; while (u < 1 && CAMINHO.getPointAt(u).x < -88.6) u += .002; return u; })(); // pára em frente ao portão
    const olharC = (u, v) => { CAMINHO.getPointAt(Math.min(1, u + 13 / LC), v); v.y -= 1.5; return v; };
    const FIMde = new THREE.CatmullRomCurve3([CAMINHO.getPointAt(PARA), ...VP.slice(-2).map(q => new THREE.Vector3(...q[0]))], false, 'centripetal'), FIMpara = new THREE.CatmullRomCurve3([olharC(PARA, new THREE.Vector3()), ...VP.slice(-2).map(q => new THREE.Vector3(...q[1]))], false, 'centripetal');
    const voltaP = () => { if (pausaP !== null) { VPv[0].copy(FUT.de); VPv[1].copy(FUT.para); return VPv; } /* parado: a câmara fica onde está */ const t = tempoP(); if (t < 11500) { const k = limita((t - 500) / 9500), u = PARA * mistura(k, suave(k), .75); CAMINHO.getPointAt(u, VPv[0]); olharC(u, VPv[1]); } else { const k = suave(limita((t - 11500) / 4400)); FIMde.getPoint(k, VPv[0]); FIMpara.getPoint(k, VPv[1]); } return VPv; };
    FUTUROS[9] = [CAMINHO.getPointAt(0), olharC(0, new THREE.Vector3())];
    const LV = (movel ? [[-47.2, 7.4, -44], [-55.2, -1.3, -40.9]] : [[-47.8, 5.8, -43.2], [-55.2, 1.3, -41.4]]).map(q => new THREE.Vector3(...q)); // a loja vista do terraço
    const V3 = (...q) => new THREE.Vector3(...q), VTN = movel ? [[V3(5, 18, -76), V3(-1, 4.8, -56)], [V3(-3, 12.5, -66), V3(-8.4, 6, -53)], [V3(32, 19, -58.5), V3(30, 3, -49.6)], [V3(43, 14, -11), V3(32.5, 1.6, -41)], [V3(32.5, 8.6, -28.5), V3(25.4, 3, -41.2)]] : [[V3(7, 15, -72.5), V3(-.8, 5.6, -56.5)], [V3(-1, 11, -63), V3(-7.4, 6.6, -53)], [V3(33, 14.5, -55.5), V3(29, 3, -49.5)], [V3(42, 10, -21), V3(32, 2, -41.5)], [V3(33, 6.6, -31.5), V3(25.6, 3, -41)]]; FUTUROS[10] = VTN[0]; { const b9 = BRASAO(movel); FUTUROS[11] = [V3(...b9.de), V3(...b9.para)]; } // ao abrir os próximos anos, antes de se escolher: o emblema junto à entrada
const BAN = movel ? [[V3(-5, 19, 12), V3(-1, -3.5, -50)], [V3(-10, 16, 14), V3(-7, -3.5, -42)], [V3(38, 14, -2), V3(42, -2, -44)], [V3(18, 2.2, 33), V3(18, 7.5, -46)]] : [[V3(9, 15.5, -17), V3(-4.5, 5.6, -51)], [V3(9, 8, -19), V3(-13, 1.2, -44)], [V3(43, 9.5, -20), V3(36.5, 2.4, -45)], [V3(13, 27, 33), V3(-3, 0, -46)]], BANv = [BAN[0][0].clone(), BAN[0][1].clone()];
    const PT9b = new THREE.Vector3(); let bancSel = 3; const faseB = () => bancSel; // 0 a 2: uma bancada; 3: as três
    const NADA = new THREE.Matrix4().makeScale(0, 0, 0), encolhe = new THREE.Matrix4();
    const MV = FUTUROS[7].map((v, n) => v.clone().add(new THREE.Vector3(-18.5, 0, 0)));
    const BV = FUTUROS[7].map((v, n) => v.clone().add(new THREE.Vector3(-35.9, 0, 0))), alvoFut = () => vistaFut === 10 && DA.sel >= 0 ? vistaAcesso() : vistaFut === 10 ? VTN[tempoP() < 4800 ? 0 : tempoP() < 8600 ? 1 : tempoP() < 11200 ? 2 : tempoP() < 16700 ? 3 : 4] : vistaFut === 9 ? voltaP() : vistaFut === 2 && tempoP() > 3600 ? LV : vistaFut === 7 && !reduzido && performance.now() - trocaEm > 4900 ? performance.now() - trocaEm > 9700 ? BV : MV : FUTUROS[vistaFut]; // nos bancos, a câmara segue para o dos visitantes
    const AP = [[V3(-9, TOPO + 1.75, -50.6), .15], [V3(...TN.vista), TN.aPorta]], AV = movel ? [[V3(-13, 18, -74), V3(-4.5, 4.8, -56)], [V3(-8.8, 8.6, -66.5), TN.logo]] : [[V3(4, 14, -71), V3(-4, 5.4, -56)], [V3(-8.4, 8.1, -63), TN.logo]], Av = [new THREE.Vector3(), new THREE.Vector3()];
    const ANDA = [new THREE.Vector3(), new THREE.Vector3()], ANDA_T = 2200, PARA_P = 0;
    const PASSEIO_TN = [[...TN.vista], [X2 - 2.6, TN.vista[1], TN.vista[2]], [X2 - 3.5, TN.vista[1] - .35, -47], [X2 - 3.5, 2.3, -35.5]], PT9 = new THREE.Vector3(); // no Sector Norte, a pé: o passeio, o fundo, o cimo da bancada e lá em baixo, junto ao relvado // o caminho a pé, como o carro até ao parque: da porta da estrada à bancada, ao nível dos olhos
    const noCaminho = (C, d, v) => { let r = d; for (let n = 1; n < C.length; n++) { const a = C[n - 1], b = C[n], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (r <= l || n === C.length - 1) { const k = l ? limita(r / l) : 1; return v.set(mistura(a[0], b[0], k), mistura(a[1], b[1], k), mistura(a[2], b[2], k)); } r -= l; } return v.set(...C.at(-1)); };
    const alisa9 = (C, passo = .25, meia = 8) => { // o mesmo caminho com as esquinas arredondadas: a câmara não vira de repente
        const v = new THREE.Vector3(), L = C.reduce((s9, q, n) => n ? s9 + Math.hypot(q[0] - C[n - 1][0], q[1] - C[n - 1][1], q[2] - C[n - 1][2]) : 0, 0), N = Math.round(L / passo), P = Array.from({ length: N + 1 }, (_, i) => noCaminho(C, L * i / N, v).toArray());
        return P.map((_, i) => { const m = Math.min(meia, i, N - i); let t = 0; const s9 = [0, 0, 0]; for (let j = -m; j <= m; j++) { const g = Math.exp(-j * j / (meia * meia * .32)); t += g; [0, 1, 2].forEach(c => { s9[c] += P[i + j][c] * g; }); } return s9.map(q => q / t); }); };
    if (TN.caminhos) TN.caminhos[1] = alisa9(TN.caminhos[1]);
    const vistaAcesso = () => { const agora = performance.now(), dt = Math.min(60, Math.max(0, agora - DA.em)); DA.em = agora; const [P] = AP[DA.sel], V = AV[DA.sel], C = TN.caminhos?.[DA.sel], L = C ? C.reduce((s9, q, n) => n ? s9 + Math.hypot(q[0] - C[n - 1][0], q[1] - C[n - 1][1], q[2] - C[n - 1][2]) : 0, 0) : 0, W = Math.min(13000, Math.max(6000, L / 1.8 * 1000)), t = agora - DA.desde;
        const e = reduzido || !C ? suave(limita((t - 5200) / 2600)) : suave(limita((t - ANDA_T - W - PARA_P) / 2200)); DA.k = e; rodar360(DA, e > .98, dt);
        DA.anda = (DA.anda || 0) + ((DA.andaQ || 0) - (DA.anda || 0)) * (1 - Math.exp(-dt / 420)); let P9 = P;
        if (DA.sel === 1 && DA.anda > .002) { const q = DA.anda * (PASSEIO_TN.length - 1), i9 = Math.min(PASSEIO_TN.length - 2, Math.floor(q)), f9 = q - i9, A9 = PASSEIO_TN[i9], B9 = PASSEIO_TN[i9 + 1]; P9 = PT9.set(mistura(A9[0], B9[0], f9), mistura(A9[1], B9[1], f9), mistura(A9[2], B9[2], f9)); sujo = true; }
        aux.set(P9.x + Math.sin(DA.a) * 6, P9.y - (DA.sel ? .7 : .9), P9.z + Math.cos(DA.a) * 6);
        if (!C || reduzido) { Av[0].lerpVectors(V[0], P9, e); Av[1].lerpVectors(V[1], aux, e); return Av; }
        const norte = DA.sel === 1, LONGE = norte ? 6.5 : 4.5, dS = -4.5 + C.slice(1, 6).reduce((s9, q, n) => s9 + Math.hypot(q[0] - C[n][0], q[1] - C[n][1], q[2] - C[n][2]), 0), tS = dS / L * W, t9 = t - ANDA_T, para = t9 > tS && t9 < tS + PARA_P, d = norte ? mistura(limita(t9 / W), suave(limita(t9 / W)), .6) * L : (t9 < tS ? limita(t9 / W) : t9 < tS + PARA_P ? tS / W : limita((t9 - PARA_P) / W)) * L; // pára dois segundos à frente da placa que diz para onde ir
        TN.abreR = t9 > -600 && e < .99 ? suave(limita((t9 + 600) / 900)) : 0; PORTAS_E.forEach(o => { o.quer = o.lado === DA.sel ? suave(limita((t9 + 300) / 1400)) : 0; }); if (TN.portaTP) { const ab = DA.sel === 0 ? suave(limita((d - (L - 5)) / 1.6)) : 0; if (Math.abs(TN.portaTP.rotation.y - 1.45 * ab) > 1e-4) { TN.portaTP.rotation.y = 1.45 * ab; sujo = true; } } noCaminho(C, d, ANDA[0]).y += 1.62; noCaminho(C, Math.min(L, d + LONGE), ANDA[1]).y += norte ? 1.45 : 1.35; if (norte) { const kL = 1 - suave(limita((d - .4) / 4.2)); if (kL > 0) ANDA[1].lerp(TN.logo, kL); } /* ao começar olha-se para o logótipo */ else if (TN.placaP && DA.sel) { const kP = t9 < tS ? suave(limita((t9 - tS + 900) / 900)) : para ? 1 : 1 - suave(limita((t9 - tS - PARA_P) / 900)); if (kP > 0) ANDA[1].lerp(TN.placaP, kP); } if (L - d < LONGE) ANDA[1].lerp(aux, suave(1 - (L - d) / LONGE));
        const k0 = suave(limita(t / ANDA_T)); // primeiro o caminho visto de cima, depois a pé, e no fim a vista de quem lá está, a toda a volta
        Av[0].lerpVectors(V[0], ANDA[0], k0).lerp(P9, e); Av[1].lerpVectors(V[1], ANDA[1], k0).lerp(aux, e); return Av; };
    const FUT = { de: FUTUROS[0][0].clone(), para: FUTUROS[0][1].clone() };
    let abreCab = 0, fut = 0, querFut = 0, vistaFut = 0, trocaEm = 0, abreFut = 0;
    { /* na vista do parque: um clique ou um toque no ecrã pára o movimento; outro, e continua */ let p0 = null;
        tela.addEventListener('pointerdown', e => { p0 = { x: e.clientX, y: e.clientY, t: performance.now() }; });
        tela.addEventListener('pointerup', e => { if (!p0 || vistaFut !== 9 || fut < .5 || reduzido) return; const toque = Math.hypot(e.clientX - p0.x, e.clientY - p0.y) < 8 && performance.now() - p0.t < 450; p0 = null; if (!toque) return;
            const agora9 = performance.now(); if (pausaP !== null) { trocaEm += agora9 - pausaP; pausaP = null; } else if (agora9 - trocaEm < 22900) pausaP = agora9; sujo = true; }); }
    /* Troca dos termoacumuladores: um anel de luz sobe por cada um; por baixo dele já está a bomba de calor, por cima ainda está o antigo. */
    const ANEL = termos.map((T, n) => {
        const antigo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 99), novo = new THREE.Plane(new THREE.Vector3(0, -1, 0), 99), B = bombas[n];
        [[T, antigo], [B, novo]].forEach(([g, plano]) => { const copias = new Map(); g.position.x = -60.3; g.traverse(o => { if (!o.isMesh) return; if (!copias.has(o.material)) { const m = o.material.clone(); m.defines = { ...(o.material.defines || {}) }; m.clippingPlanes = [plano]; copias.set(o.material, m); } o.material = copias.get(o.material); }); });
        const a = new THREE.Group(), luz = (cor, opacity) => Object.assign(new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), m1 = new THREE.MeshBasicMaterial({ color: 0xd8f6ff, transparent: true, toneMapped: false }), m2 = luz(0x6fd0ff, .5), m3 = luz(0x6fd0ff, .22);
        a.add(new THREE.Mesh(new THREE.TorusGeometry(.47, .014, 8, 48).rotateX(Math.PI / 2), m1), new THREE.Mesh(new THREE.RingGeometry(.3, .62, 48).rotateX(-Math.PI / 2), m2), new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .34, 40, 1, true).translate(0, -.17, 0), m3));
        a.position.set(-60.3, 0, T.userData.z0); a.visible = false; cena.add(rigido(a)); a.mats = []; a.traverse(o => { if (o.isMesh) a.mats.push([o.material, o.material.opacity]); });
        return { antigo, novo, a, y0: T.userData.y0 };
    });
    const RUA = { de: RUAS[5][0].clone(), para: RUAS[5][1].clone() }, barFrente = () => salaAcesa === 3, naRua = () => (barFrente() || salaAcesa > 3 && salaAcesa < 10 || salaAcesa === 12) && fut < .3 ? estado.salas : 0;
    // o bar: chega-se pela esplanada, vêem-se as casas de banho, entra-se pela porta e dá-se a volta completa à sala
    const BAR_P = new THREE.CatmullRomCurve3([[-67.6, -1.15, -28.75], [-65, -1.12, -28.6], [-62, -1.1, -28.3], [-61.7, -1.12, -26.4], [-61.5, -1.15, -24.6], [-61.4, -1.05, -22.6], [-61.05, -.95, -20], [-61, -.9, -14], [-60.75, -.9, -9.5], [-59.4, -.9, -5.7]].map(q => new THREE.Vector3(...q)), false, 'centripetal'), BARv = [new THREE.Vector3(), new THREE.Vector3()];
    // a ver de dentro: a câmara fica num sítio e dá a volta devagar; quem arrasta pára a volta e roda à mão
    const avisar360 = () => { const D = DD(); tela.dispatchEvent(new CustomEvent('volta', { detail: { bar: D.quer ? D.sitio : -1, roda: D.roda, rodaA: DA.roda } })); };
    const DB = { quer: 0, k: 0, sitio: 1, u: .72, a: Math.PI / 2, aQ: Math.PI / 2, roda: true, em: 0, zoom: 1 }, DA = { sel: -1, k: 0, a: 0, aQ: 0, roda: true, em: 0, desde: 0 };
    const USITIO = (() => { const q = new THREE.Vector3(), acha = z => { let m = 0, d = 1e9; for (let u = .2; u <= 1; u += .004) { BAR_P.getPointAt(u, q); if (Math.abs(q.z - z) < d) { d = Math.abs(q.z - z); m = u; } } return m; }; return [acha(-26.3), acha(-13.6), acha(-6)]; })(), ANG = [-.35, Math.PI / 2, -.1]; // entrada, balcão e fundo da sala
    const rodar360 = (D, pronto, dt) => { if (D.roda && pronto && !reduzido) D.aQ -= dt / 34000 * Math.PI * 2; D.a += (D.aQ - D.a) * (reduzido ? 1 : 1 - Math.exp(-dt / 170)); };
    const vistaBar = () => { const agora = performance.now(), dt = Math.min(60, Math.max(0, agora - DB.em)); DB.em = agora; const [p, o] = BARv, [F, O] = RUAS[3];
        DB.k = reduzido ? DB.quer : limita(DB.k + (DB.quer ? 1 : -1) * dt / 3000); const uq = DB.k < .96 ? Math.max(USITIO[DB.sitio], USITIO[1] - .12) : USITIO[DB.sitio]; if (DB.k < .02) DB.u = uq; DB.u += (uq - DB.u) * (reduzido ? 1 : 1 - Math.exp(-dt / 750)); rodar360(DB, DB.k > .98, dt);
        const e = suave(DB.k); BAR_P.getPointAt(limita(DB.u), p); o.set(p.x + Math.sin(DB.a) * 6, p.y - .5 + (DB.inc || 0) * 6, p.z + Math.cos(DB.a) * 6); p.lerpVectors(F, p, e); aux.copy(o); o.lerpVectors(O, aux, suave(limita(DB.k * 1.2))); return BARv; };
    // as outras salas com janela para a estrada: a mesma entrada, de fora para dentro, e a volta de 360 graus em cada sítio
    const SITIOS = { 12: [[-73.6, BAIXO + 1.65, -13.5, .55], [-69.6, BAIXO + 1.65, 1.5, 2.6]], 4: [[-60.4, MUSEU.y + 1.6, 6.3, 0], [-57.4, MUSEU.y + 1.6, 11.6, -.35], [TACA.x, MUSEU.y + 1.74, TACA.z, .5, TACA.r]], 5: [[-61.25, BAIXO + 1.12, SEC.z1 + .5, -1.1], [-61.9, BAIXO + 1.6, -9, Math.PI / 2]], 6: [[-59.2, BAIXO + 1.6, 18.6, 0], [-59.2, BAIXO + 1.6, 25.4, 3.1]], 7: [[-59.1, BIL.y + 1.6, -22.5, 0], [-59.1, BIL.y + 1.6, -9.5, 3.1]], 8: [[-59.3, MUSEU.y + 1.6, 20.4, 0], [-59.3, MUSEU.y + 1.6, 26.6, 3.1]], 9: [[-61.95, BAIXO + 1.6, 12.1, .6]], 11: [[2.6, 6.95, -49.3, 0], [-8, 3.05, -42.4, 0], [43, TOPO2 + .85, -46.3, 0]] }; // nas bancadas, sentado a meio de cada uma
    const DI = { quer: 0, k: 0, sitio: 0, a: 0, aQ: 0, roda: true, em: 0, zoom: 1, p: new THREE.Vector3() }, DIv = [new THREE.Vector3(), new THREE.Vector3()];
    const vistaSala = () => { const agora = performance.now(), dt = Math.min(60, Math.max(0, agora - DI.em)); DI.em = agora; const L = SITIOS[salaAcesa], q = L[Math.min(DI.sitio, L.length - 1)], [F, O] = RUAS[salaAcesa] || BANv, [p, o] = DIv;
        DI.k = reduzido ? DI.quer : limita(DI.k + (DI.quer ? 1 : -1) * dt / 2800); rodar360(DI, DI.k > .98, dt); const R9 = q[4] || 0; aux.set(q[0] - Math.sin(DI.a) * R9, q[1], q[2] - Math.cos(DI.a) * R9); /* com raio, anda-se à volta do que está no centro */ if (DI.k < .02) DI.p.copy(aux); DI.p.lerp(aux, reduzido ? 1 : 1 - Math.exp(-dt / (R9 && DI.p.distanceTo(aux) < .5 ? 60 : 700)));
        const e = suave(DI.k); DI.inc = DI.inc || 0; o.set(DI.p.x + Math.sin(DI.a) * 6, DI.p.y - (q[4] ? .22 : .45) + DI.inc * 6, DI.p.z + Math.cos(DI.a) * 6);
        const PT = PORTAS_S[salaAcesa]; if (!PT) { p.lerpVectors(F, DI.p, e); aux.copy(o); o.lerpVectors(O, aux, suave(limita(DI.k * 1.2))); return DIv; }
        // entra-se sempre pela porta: de fora até à porta, passa-se a porta e só depois se vai ao sítio
        const [zd, yd] = PT, D0 = aux.set(-66.2, yd + 1.6, zd), D1 = new THREE.Vector3(-61.6, yd + 1.6, zd), dentro9 = new THREE.Vector3(-56, yd + 1.3, zd), k = DI.k;
        if (k < .45) { const t = suave(k / .45); p.lerpVectors(F, D0, t); o.lerpVectors(O, D1, t); }
        else if (k < .72) { const t = suave((k - .45) / .27); p.lerpVectors(D0, D1, t); o.lerpVectors(D1, dentro9, t); }
        else { const t = suave((k - .72) / .28); p.lerpVectors(D1, DI.p, t); const oo = new THREE.Vector3(DI.p.x + Math.sin(DI.a) * 6, DI.p.y - (q[4] ? .22 : .45) + (DI.inc || 0) * 6, DI.p.z + Math.cos(DI.a) * 6); o.lerpVectors(dentro9, oo, t); }
        return DIv; };
    const PORTAS_S = { 4: [7.2, MUSEU.y], 5: [-7.4, BAIXO], 6: [COZ.porta, BAIXO], 7: [BIL.porta, BIL.y], 8: [20.4, MUSEU.y], 9: [FORMA.porta, BAIXO] }; // a porta de cada espaço, na parede do estacionamento
    // nos parceiros: no meio do relvado, a câmara dá a volta inteira e vêem-se todas as lonas
    const DP = { quer: 0, k: 0, a: Math.PI / 2, aQ: Math.PI / 2, roda: true, em: 0 };
    const avisarCampo = () => tela.dispatchEvent(new CustomEvent('campo', { detail: { sim: !!DP.quer, roda: DP.roda } }));
    const entrarSala = (sim, sitio = 0) => { const L = SITIOS[salaAcesa]; if (!L) return; sitio = Math.min(sitio, L.length - 1); const a = L[sitio][3]; if (sim && !DI.quer) { DI.aQ = DI.a = a; DI.roda = true; } else if (sim && sitio !== DI.sitio) { const d = a - DI.aQ; DI.aQ += d - Math.PI * 2 * Math.round(d / (Math.PI * 2)); DI.roda = true; } DI.quer = sim ? 1 : 0; if (sim) DI.sitio = sitio; DI.zoom = 1; lupaAlvo = 1; querGiro = giro = 0; sujo = true; avisar360(); };
    const DD = () => salaAcesa === 3 ? DB : DI, comDentro = () => salaAcesa === 3 || !!SITIOS[salaAcesa], dentroK = i => salaAcesa === i ? DD().k : 0;
    const entrarBar = (sim, sitio = 1) => { if (sim && !DB.quer) { DB.aQ = DB.a = ANG[sitio]; DB.roda = true; } else if (sim && sitio !== DB.sitio) { const d = ANG[sitio] - DB.aQ; DB.aQ += d - Math.PI * 2 * Math.round(d / (Math.PI * 2)); DB.roda = true; } DB.quer = sim ? 1 : 0; if (sim) DB.sitio = sitio; DB.zoom = 1; lupaAlvo = 1; querGiro = giro = 0; sujo = true; avisar360(); };
    const passaPorta = () => DI.k > .74; // a frente só sobe depois de se estar lá dentro; a sair, volta a descer
    let abrePortao = 0;
    const querPortao = () => passo > 6.95 && passo < 7.7 && porta > .3 ? 1 : 0; // só se entreabre quando se chega ao emblema
    let abreTec = 0, abreMuseu = 0, abreCoz = 0, abreBil = 0, abreSec = 0, abreFor = 0, abreBar = 0;
    let som = 0, querSom = 0, dae = 0, querDae = 0, porta = 0, querPorta = 0, jogou = false, festejou = false, rua = 0, desce = 0, desvio = 0, par = false, passo = 0, alvo = 0, abertura = reduzido ? 1 : 0, salaAcesa = -1, modoLed = 1, querLed = 1, giro = 0, querGiro = 0, ratoX = 0, ratoY = 0, vivo = false, ultimo = 0;
    const deV = new THREE.Vector3(), paraV = new THREE.Vector3(), aux = new THREE.Vector3(), eixo = new THREE.Vector3(0, 1, 0);
    const NOITE = { cima: new THREE.Color(0x050919), baixo: new THREE.Color(0x1b2a5c), nevoa: new THREE.Color(0x111b40), mar: new THREE.Color(0x0d1f3f) };
    const DIA = { cima: new THREE.Color(0x3f86c9), baixo: new THREE.Color(0xcfe2ef), nevoa: new THREE.Color(0xcfe2ef), mar: new THREE.Color(0x2d78a8) };
    const TARDE = new THREE.Color(0xffa367);
    let alturaAntes = -1;
    /* Lonas: com o scroll, a câmara dá a volta por todas, da Farmácia, atrás da baliza norte, até à ponta sul do muro nascente.
       Parada, pode-se olhar à volta, ampliar e saltar de lona em lona. */
    const NORTE_L = 52.4 - (movel ? 6 : 8.2), LESTE_L = MURO - 14, FIM_L = -41.5;
    const RONDA = new THREE.CatmullRomCurve3([[NORTE_L, -9.4], [NORTE_L, 0], [NORTE_L, 9], [NORTE_L - .7, 16], [NORTE_L - 3, LESTE_L - 3.2], [NORTE_L - 7, LESTE_L - .5], [33, LESTE_L], [15, LESTE_L], [-5, LESTE_L], [-25, LESTE_L], [FIM_L, LESTE_L]].map(q => new THREE.Vector3(q[0], 1.8, q[1])), false, 'centripetal');
    const COMP_L = RONDA.getLength();
    const viraEm = v => degrau(.15, .36, v) * Math.PI / 2; // de frente para o muro norte, depois para o nascente
    const rondaV = new THREE.Vector3();
    { // para cada lona, o ponto do caminho em que fica mesmo à frente
        const P = new THREE.Vector3();
        PAINEIS.forEach(o => { o.perto = 1e9; });
        for (let i = 0; i <= 500; i++) {
            const v = i / 500, d = viraEm(v); RONDA.getPointAt(v, P);
            PAINEIS.forEach(o => { const f = (o.x - P.x) * Math.cos(d) + (o.z - P.z) * Math.sin(d), l = Math.abs((o.x - P.x) * Math.sin(d) - (o.z - P.z) * Math.cos(d)); if (f > 2 && l < o.perto) { o.perto = l; o.v = v; } });
        }
        PAINEIS.sort((a, b) => a.v - b.v);
    }
    let ronda = 0, rondaVel = 0, rolado = 0, aMao = 0, pressa = 0, lupa = 1, lupaAlvo = 1;
    const rondaAlvo = () => limita(rolado + aMao);
    // mola amortecida, com velocidade máxima: com o scroll vai devagar, com a mão acompanha logo
    function andarRonda(seg) {
        lupa += (lupaAlvo - lupa) * (reduzido ? 1 : 1 - Math.exp(-7 * seg));
        if (estado.muro < .03) aMao = 0;
        if (reduzido || estado.muro < .03) { ronda = rondaAlvo(); rondaVel = 0; return; }
        const F = mistura(2.6, 11, pressa), teto = mistura(.06, .9, pressa);
        rondaVel += ((rondaAlvo() - ronda) * F * F - 2 * F * rondaVel) * seg;
        rondaVel = limita(rondaVel, -teto, teto);
        ronda = limita(ronda + rondaVel * seg);
        if (Math.abs(rondaAlvo() - ronda) < .02) pressa = Math.max(0, pressa - seg * .55); // só abranda quando lá chega
    }
    const larguraVista = () => 2 * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * camara.aspect * mistura(52.4 - NORTE_L, MURO - LESTE_L, degrau(.15, .36, ronda)) / lupa; // metros de muro no ecrã
    const irPara = (v, depressa = .3) => { aMao = v - rolado; pressa = Math.max(pressa, depressa); sujo = true; };
    let desvioEcra = -1;

    let cabV = 0, fovBar = 0, fov0 = 38, espreita = false, salaEm = 0, vB = 0, salto = null; // salto: do menu, a câmara vai direta de uma vista para outra, sem passar pelas do meio
    function aplicar(agora) {
        const i = Math.min(PASSOS.length - 2, Math.floor(passo)), t = suave(limita(passo - i));
        const a = PASSOS[i], b = PASSOS[i + 1];
        if (salto) { const u = limita((agora - salto.t0) / salto.dura); salto.e = u * u * u * (u * (u * 6 - 15) + 10); if (u >= 1) salto = null; }
        CAMPOS.forEach(k => { estado[k] = mistura(a[k] || 0, b[k] || 0, t); if (salto) estado[k] = mistura(salto.estado[k], estado[k], salto.e); });
        const cru = limita(passo - i), tc = i === 10 ? suave(limita(cru / .72)) : t; // ao sair do átrio a câmara recua e sobe primeiro, e só depois se levanta o piso
        if (i === 10 && PASSOS[11] === PASSO11) { /* só quando se vai para «Por dentro»; a caminho do relvado a rede volta a subir */ const k = suave(limita((cru - .42) / .58)) * suave(limita((cabV - .9) / .1)); estado.piso = 15 * k; estado.salas = k; estado.cabines = 1; }
        { const q = salaAcesa === 11 && estado.salas > .5 ? 1 : 0; vB += (q - vB) * (reduzido ? 1 : .06); if (Math.abs(q - vB) < .002) vB = q; BANC.g.visible = vB > .01;
            if (vB > .001) { const k = suave(vB), f = faseB(), m = reduzido || vB < .05 ? 1 : .045; BANv[0].lerp(BAN[f][0], m); BANv[1].lerp(BAN[f][1], m); estado.piso *= 1 - suave(limita(vB * 1.5)); estado.dia = mistura(estado.dia, .3, k); estado.led = mistura(estado.led, .55, k);
                BANC.k9 = k; const fora = 1 - suave(limita(DI.k * 2)); if (BANC.f9 !== f) { BANC.f9 = f; BANC.toque = -1; } const qB = f === 2 ? 6 : BANC.toque; BANC.partes.forEach((p, n) => { const a = n === qB ? 1 : 0; if (!a && p.k < .02) p.v = -1; p.k += (a - p.k) * (reduzido ? 1 : .13); if (p.k > .01) { const d9 = camara.position.distanceTo(p.nome.position), e9 = Math.max(1, d9 / (movel ? 34 : 40)); p.nome.scale.set(p.W * e9, p.H * e9, 1); const x9 = PT9b.copy(p.nome.position).project(camara).x, h9 = p.W * e9 / 2 / (d9 * Math.tan(camara.fov * Math.PI / 360) * camara.aspect); p.nome.center.x = .5 + (x9 + h9 > .96 ? Math.min(.5, (x9 + h9 - .96) / 2 / h9) : x9 - h9 < -.96 ? Math.max(-.5, (x9 - h9 + .96) / 2 / h9) : 0); } /* nunca sai do ecrã, nem fica pequeno ao longe */ const op = k * limita(p.k) * fora; p.nome.material.opacity = op; p.fio.material.opacity = op * .8; p.ponto.material.opacity = op; p.aro.material.opacity = op * (.5 + .5 * Math.sin(agora / 260)); p.aro.scale.setScalar(1 + .35 * ((agora / 900) % 1)); const c = suave(limita(p.k * 1.15 - .1)), v = c > .995 ? p.n /* acaba no número certo, sem arredondar */ : Math.round(p.n * c / 5) * 5; if (v !== p.v && op > .01) { p.v = v; p.desenha(v); } }); } }
        { // contornos de luz: os das bancadas e, nos acessos, o da bancada para onde se vai e a rota até lá
            const antesH = relogioH.value; relogioH.value = reduzido ? 3 : agora / 1000 % 3600; const passoH = reduzido ? 1 : limita(relogioH.value - antesH, 0, .08) / 1.3, ac = vistaFut === 10 && fut > .5 ? DA.sel : -2, f = faseB(), noAc = ac === 0 ? 0 : ac === 1 ? 2 : -1;
            BANC.areas.forEach((q, n) => { const sim = ac > -2 ? false : vB > .6 && !(salaAcesa === 11 && (DI.quer || DI.k > .05)), forte = ac > -2 ? q.gr === noAc : f === 3 || f === q.gr, qB = f === 2 ? 6 : BANC.toque; const atraso = ac === -2 && n && BANC.areas[n - 1].k < .1 && vB > .6; q.k = sim ? atraso ? q.k : Math.min(1, q.k + passoH) : Math.max(0, q.k - passoH * 2.4); q.f += ((sim ? forte ? n === qB ? 1 : qB >= 0 ? .3 : .6 : .06 : 0) - q.f) * (reduzido ? 1 : .1); q.a.por(suave(q.k), q.f); const l9 = sim && forte ? n === qB ? 1 : qB >= 0 ? .16 : .42 + .1 * Math.sin(agora / 700 + n * .8) : 0; ACESOS.value[n] += (l9 * suave(q.k) - ACESOS.value[n]) * (reduzido ? 1 : .12); });
            if (TN.rotas) TN.rotas.forEach((q, n) => { const sim = false; q.k = sim ? Math.min(1, q.k + passoH * .7) : 0; q.f += ((sim ? 1 : 0) - q.f) * (reduzido ? 1 : .08); q.q.por(q.k, q.f); });
        }
        querDae = salaAcesa === 10 && estado.salas > .5 ? 1 : 0; // o DAE é um dos espaços de 'por dentro': o piso assenta e a câmara entra no átrio
        const vD = suave(limita(dae)); if (vD > .001) { estado.piso *= 1 - suave(limita(dae * 2.4)); estado.cabines = Math.max(estado.cabines, vD); estado.dia = mistura(estado.dia, .6, vD); }
        if (RUAS[salaAcesa]) { const k = rua < .05 || reduzido ? 1 : 1 - Math.pow(1 - (comDentro() && DD().k > .001 ? .09 : .045), passoF), V = salaAcesa === 3 ? vistaBar() : SITIOS[salaAcesa] ? vistaSala() : RUAS[salaAcesa]; RUA.de.lerp(V[0], k); RUA.para.lerp(V[1], k); }
        rua += (naRua() - rua) * (reduzido ? 1 : .06);
        abreMuseu += ((salaAcesa === 4 && rua > .6 && dentroK(4) < .97 ? 1 : 0) - abreMuseu) * (reduzido ? 1 : .07);
        tampa.position.set(limita(abreMuseu / .12) * .28, -suave(limita((abreMuseu - .1) / .87)) * PISO, 0);
        tampa.visible = abreMuseu < .97;
        museu.visible = abreMuseu > .01 || espreita;
        abreCoz += ((salaAcesa === 6 && rua > .6 && !passaPorta() ? 1 : 0) - abreCoz) * (reduzido ? 1 : .07);
        tampaC.position.z = -suave(limita(abreCoz)) * (COZ.z2 - COZ.z1);
        tampaC.visible = abreCoz < .97;
        cozinha.visible = abreCoz > .01;
        abreBil += ((salaAcesa === 7 && rua > .6 && !passaPorta() ? 1 : 0) - abreBil) * (reduzido ? 1 : .07);
        tampaB.position.set(limita(abreBil / .12) * .28, -suave(limita((abreBil - .1) / .87)) * PISO, 0); // recua um pouco e desce para dentro do piso de baixo
        tampaB.visible = abreBil < .97;
        bilhar.visible = abreBil > .01 || espreita;
        abreTec += ((salaAcesa === 8 && rua > .6 && dentroK(8) < .97 ? 1 : 0) - abreTec) * (reduzido ? 1 : .07);
        tampaT.position.set(limita(abreTec / .12) * .28, -suave(limita((abreTec - .1) / .87)) * PISO, 0);
        tampaT.visible = abreTec < .97; tecnica.visible = abreTec > .01 || espreita;
        abreSec += ((salaAcesa === 5 && rua > .6 && !passaPorta() ? 1 : 0) - abreSec) * (reduzido ? 1 : .07);
        tampaS.position.set(limita(abreSec / .12) * .28, -suave(limita((abreSec - .1) / .87)) * (PISO + .1), 0);
        tampaS.visible = abreSec < .97;
        abreFor += ((salaAcesa === 9 && rua > .6 && !passaPorta() ? 1 : 0) - abreFor) * (reduzido ? 1 : .07);
        tampaF.position.set(limita(abreFor / .12) * .28, -suave(limita((abreFor - .1) / .87)) * (PISO + .1), 0);
        abreBar += ((salaAcesa === 3 && rua > .6 && DB.k < .97 ? 1 : 0) - abreBar) * (reduzido ? 1 : .07); tampaBar.position.set(limita(abreBar / .12) * .3, -suave(limita((abreBar - .1) / .87)) * (PISO + .02), 0);
        tampaF.visible = abreFor < .97; formacao.visible = abreFor > .01 || espreita;
        secretaria.visible = abreSec > .01 || espreita;
        AROSP.forEach(({ o, sala }) => { o.visible = sala === 6 ? abreCoz > .9 : salaAcesa === sala && ({ 5: abreSec, 7: abreBil, 9: abreFor })[sala] > .35; });
        { const g9 = DI.k > .01 && ({ 4: museu, 5: secretaria, 6: cozinha, 7: bilhar, 8: tecnica, 9: formacao })[salaAcesa]; if (g9) g9.visible = true; } // lá dentro, com a janela fechada
        { const dentro = rua > .3 && salaAcesa > 3 && salaAcesa < 10; PORTASP.forEach(o => { const q = o.fixa && !(dentro && o.sala === salaAcesa && DI.k > .02 && DI.k < .6) ? 0 : festa.visible && !dentro && [9, 5, -1].includes(o.sala) ? 0 : !dentro && o.sala === 5 ? .95 : dentro ? o.sala === salaAcesa ? (o.sala === 8 && DI.k > .95 ? 0 : o.sala !== 8 && DI.k > .02 && DI.k < .6 ? 1.5 : .3) : .1 : .42; o.a = o.a === undefined || reduzido ? q : o.a + (q - o.a) * .08; o.g.rotation.y = o.k * o.a; }); }
        if (rua < .002) rua = 0;
        const kFut = suave(limita(fut));
        if (ENT.k > .001) { const kE = suave(limita(ENT.k)); CAMPOS.forEach(k => { estado[k] = mistura(estado[k], k === 'dia' ? 1 : k === 'vento' ? .4 : 0, kE); }); } // na vista por dentro, os edifícios ficam fechados e no chão, como são
        if (kFut) { // o passeio de hoje fica em pausa, de dia e com tudo no sítio
            CAMPOS.forEach(k => { estado[k] = mistura(estado[k], k === 'dia' ? 1 : k === 'vento' ? .4 : 0, kFut); });
            const k = fut < .03 || reduzido || (vistaFut === 10 && DA.sel === 1) /* no caminho do Sector Norte vai sempre em cima dele, mesmo num telemóvel lento */ ? 1 : 1 - Math.pow(1 - (DA.sel >= 0 && DA.k > 0 ? .09 : .045), passoF); if (vistaFut !== 10 || DA.sel < 0) DA.k = 0; const va = alvoFut(); FUT.de.lerp(va[0], k); FUT.para.lerp(va[1], k);
        }
        const fu = vistaFut === 9 || vistaFut === 4 || vistaFut === 5 ? 0 : fut; // o estacionamento e a água quente mostram o edifício como está hoje, sem obras
        futuro.visible = futCabine.visible = fu > .02; portaV.ch.visible = futuro.visible; portaV.q.position.x = futuro.visible ? portaV.dx : 0; lixo.forEach(({ g, x }) => { g.position.x = futuro.visible ? empurra(DEGRAU + .07) + .95 : x; }); // encostados à parede nova
        abreCab += ((vistaFut === 3 && fu > .6 ? 1 : 0) - abreCab) * (reduzido ? 1 : .045); if (abreCab < .002) abreCab = 0;
        { // as duas cabines novas: saem do telhado em linhas de luz, a rodar, e uma moldura vai-as construindo de baixo para cima
            const u = novaCab.userData, d = tempoP(), parte = (a, b) => suave(limita((d - a) / (b - a))), sobe = parte(700, 2300), obra = parte(2300, 4700), pronto = parte(4600, 5300);
            u.prato.visible = vistaFut === 3 && fu > .04 && d > 650;
            if (u.prato.visible) {
                const y = u.y0 - 3 + 8.4 * sobe, altoO = 2.95 * obra; u.prato.position.y = y; u.prato.rotation.y = reduzido ? 0 : (1 - parte(700, 4900)) * -Math.PI * 2 + Math.sin(Math.max(0, d - 5200) / 2600) * .3;
                u.corte.constant = y + altoO - .02; novaCab.visible = obra > .005; u.moldura.position.y = altoO; u.moldura.visible = obra > .005 && pronto < .99; u.luzM.opacity = 1 - pronto;
                u.luzL.opacity = sobe * mistura(1, .0, pronto) * (.75 + .25 * Math.sin(d / 90)); u.arestas.visible = pronto < .99;
            }
        }
        conversa.visible = placaRoup.visible = fu < .02;
        jardim.visible = beiralS.visible = fu < .3;
        const querAbrir = (vistaFut === 1 && fu > .75) || (vistaFut === 2 && tempoP() > 6200) ? 1 : 0;
        abreFut += (querAbrir - abreFut) * (reduzido ? 1 : .05);
        futuro.userData.cima.position.y = suave(limita(abreFut)) * 7; futuro.userData.cima.visible = abreFut < .93; futuro.userData.frenteCima.visible = abreFut < .2; // o telhado sobe e deixa ver a rouparia
        if (estado.cabines > .02 || fu > .02) { // ora fala um, ora fala o outro; quem fala mexe as mãos, quem ouve acena com a cabeça
            const T9 = reduzido ? .9 : agora / 1000;
            FALAM.forEach(({ tronco, cab, bracos9 }, n) => {
                const fala = suave(limita(Math.sin(T9 * .9 + n * Math.PI) * 1.6 + .5));
                tronco.rotation.set(Math.sin(T9 * 1.3 + n) * .03, Math.sin(T9 * .8 + n * 2) * .12, 0); cab.rotation.set(mistura(Math.max(0, Math.sin(T9 * 4.2 + n)) * .22, Math.sin(T9 * 6) * .06, fala), Math.sin(T9 * 1.1 + n) * .16, 0);
                bracos9.forEach(([b, ante], k) => { b.rotation.x = mistura(-.12, -.55 + Math.sin(T9 * 3.1 + k * 1.7) * .22, fala); b.rotation.z = (k ? 1 : -1) * mistura(.06, .16, fala); ante.rotation.x = mistura(-.35, -1.25 + Math.sin(T9 * 4.3 + k * 2.1) * .45, fala); });
            });
        }
        { // Sector Norte: primeiro o passadiço, depois a escada e por fim a vedação, que fecha a porta
            const sim = vistaFut === 10 && fu > .02, t = !sim ? -1 : reduzido ? 1e5 : agora - trocaEm, p9 = (a, b) => suave(limita((t - a) / (b - a))), kP = p9(700, 2100);
            TN.corte.value = p9(1600, 3200); TN.g.visible = TN.corte.value > .001; tampasTN.forEach((o, n) => { o.visible = !(sim && t > (n ? 8600 : 4600)); }); { const kD = p9(8600, 10400); paredesTN.forEach(o => { if (o.userData.xT < 26.8) return; o.visible = kD < .99; const y0 = o.userData.yT ??= o.position.y; o.position.y = y0 - 1.9 * kD; }); TN.obra(t); const { alta, baixa, vara } = VAOS_TN, kV = p9(9800, 11300); alta.visible = kD < .99; alta.position.y = -1.75 * kD; baixa.visible = kD > 0; vara.visible = kV > .01; vara.position.y = -1.15 * (1 - kV); if (VAOS_TN.gonzos) { const kG = p9(11300, 12000); VAOS_TN.gonzos.visible = kG > .01; VAOS_TN.gonzos.position.z = -.1 * (1 - kG); } } /* do primeiro pilar para a frente saem as paredes todas; depois, as cadeiras a mais, os degraus, a vedação e as portas */ if (ruaPorta) ruaPorta.visible = !(sim && t > 2000);  // entre os pilares, por trás do Sector Norte, as paredes saem e a bancada fica aberta para o caminho
            if (TN.kP !== kP) { TN.kP = kP; TN.pedras.forEach(({ o, n, m }, i) => { const e = suave(limita(kP * 1.6 - (i % 7) * .1)); o.setMatrixAt(n, e >= 1 ? NADA : e <= 0 ? m : encolhe.makeScale(1 - e, 1 - e, 1 - e).premultiply(m)); o.instanceMatrix.needsUpdate = true; }); }
            { const novo9 = TN.g.visible && p9(2100, 3600) >= .5; if (cena.userData.novo9 !== novo9) { cena.userData.novo9 = novo9; cena.userData.poste9A.forEach(o => { o.visible = !novo9; }); cena.userData.poste9B.forEach(o => { o.visible = novo9; }); } }
            if (TN.g.visible) { [[2100, 2200], [4700, 1900], [8300, 2200], [11500, 1]].forEach(([a, d], n) => { const k = suave(limita((t - a) / d)), g = TN.passos[n]; g.visible = k > .004; g.position.y = -3.6 * (1 - k); }); TN.luzes.forEach(([o, n, nx, nz, b]) => { const a = [2100, 4700, 8300, 11500][n] + [2200, 1900, 2200, 1700][n], kL = suave(limita((t - a - 200) / 1100)); o.visible = kL > .01; o.position.set(b.x - nx * .16 * (1 - kL), b.y, b.z - nz * .16 * (1 - kL)); }); { if (TN.abreT < 2e4) { TN.abreT += limita((agora - (TN.abreU ?? agora)) / 250) * 250; sujo = true; } TN.abreU = agora; const c9 = TN.abreT ?? 1e9, k9 = suave(limita((c9 - 500) / 2600)) * (1 - suave(limita((c9 - 9500) / 2600))), x9 = TN.portao0 + TN.portaoL * Math.max(k9, TN.abreR || 0); if (Math.abs(TN.portao.position.x - x9) > .0004) { TN.portao.position.x = x9; sujo = true; } } /* o portão só abre quando se escolhe um dos acessos; passados uns segundos, fecha */ /* a abrir toda quando se faz o caminho */ if (TN.nome) TN.nome.material.opacity = p9(13900, 14700);
                { // os gonzos saem de dentro da parede e só depois sobem as portas; por fim, as grelhas
                    const g1 = p9(6700, 7400), p1 = p9(7300, 8400), g2 = p9(10600, 11300), p2 = p9(11200, 12500), q = limita((t - 11000) / 3200); TN.gonzos.visible = g1 > .01; TN.gonzos.position.x = -.14 * (1 - g1); TN.portaTP.visible = p1 > .01; TN.portaTP.position.y = TOPO - 1.3 * (1 - p1);
                    TN.gonzosF.visible = g2 > .01; TN.gonzosF.position.z = -.14 * (1 - g2); TN.portaF.visible = p2 > .01; TN.portaF.position.y = (TN.portaF.userData.y0 ??= TN.portaF.position.y) - 2.3 * (1 - p2); TN.fundo.children.forEach((o, i) => { if (i > 3) o.visible = t < 11200; }); /* os taludes da escavação; o fundo fica, por baixo do chão */ TN.grelha(q); } }
        }
        novos.visible = fu > .02; if (!novos.visible && placar.semMato) { placar.semMato = false; placar.mato?.forEach(({ o, n, m }) => { o.setMatrixAt(n, m); o.instanceMatrix.needsUpdate = true; }); } fecho.g.visible = fu > .02 || (vistaFut === 5 && fut > .02); { // no armazém parte-se do que lá está hoje: desce o muro do fundo, saem as pedras e o mato, abre-se o terreno com o chão novo e só depois se ergue a obra
            const t8 = vistaFut === 8 && fu > .02 ? reduzido ? 1e5 : agora - trocaEm : fu > .02 ? 1e5 : -1, p8 = (a, b) => suave(limita((t8 - a) / (b - a)));
            const kM = p8(900, 2300), kP = p8(1500, 2900), kC = p8(2500, 3900); canto.position.y = -2.6 * kM; canto.visible = kM < .99; zonaM.g.visible = kC > .001; zonaM.corte.value = kC; zonaM.cerca.position.y = -2.6 * (1 - p8(3600, 4600));
            if (zonaM.kP !== kP) { zonaM.kP = kP; zonaM.pedras.forEach(({ o, n, m }, i) => { const e = suave(limita(kP * 1.6 - (i % 7) * .1)); o.setMatrixAt(n, e >= 1 ? NADA : e <= 0 ? m : encolhe.makeScale(1 - e, 1 - e, 1 - e).premultiply(m)); o.instanceMatrix.needsUpdate = true; }); }
        }
        if (zonaM.g.visible) { // ergue-se, abrem-se as duas folhas e levanta-se a cobertura para se ver o que tem dentro
            const mostra = vistaFut === 8, d = reduzido ? 1e5 : agora - trocaEm, parte = (a, b) => suave(limita((d - a) / (b - a)));
            zonaM.corpo.scale.y = mostra ? Math.max(.01, parte(3700, 5100)) : 1; zonaM.corpo.visible = zonaM.corpo.scale.y > .012;
            zonaM.folhas.forEach(({ f, k, abre }, n) => { f.rotation.y = mostra ? k * abre * parte(5300 + n * 200, 6700 + n * 200) : 0; });
            const c = mostra ? parte(7100, 8500) : 0; zonaM.tampa.position.y = c * 2.4; zonaM.tampa.visible = c < .99; zonaM.mats.forEach(m => { m.opacity = 1 - c; });
            if (zonaM.nome) { const q = mostra ? parte(5100, 6100) : 0; zonaM.nome.material.opacity = q; zonaM.nome.visible = q > .01; zonaM.nome.position.y = 4.65 + (reduzido ? 0 : Math.sin(agora / 620) * .08); }
        }
        arame.opacity = vistaFut === 2 && tempoP() < 4600 ? 1 - .72 * suave(limita(fu)) : 1; // a bilheteira vê-se através da rede
        if (novos.visible && vistaFut !== 6 && (placar.clip.constant < 98 || !placar.quadro.visible || placar.cortina.visible || placar.mods.some(m => m.g.visible))) { placar.clip.constant = placar.clipL.constant = 99; placar.luzL.opacity = 0; placar.feixe.visible = placar.brilho.visible = false; placar.ecra.material.color.setScalar(1); placar.mods.forEach(m => { m.g.visible = false; }); placar.cortina.visible = false; [...placar.sapatas, ...placar.postes].forEach(o => { o.scale.y = 1; o.visible = true; }); placar.quadro.visible = placar.faixa.visible = true; placar.faixa.position.y = placar.y + 2.62 / 2 + .28; } // nas outras vistas já está feito
        if (dentroMus) { const v = !!(salaAcesa === 4 && DI.quer && DI.k > .9); if (dentroMus.visible !== v) { dentroMus.visible = v; sujo = true; } }
        if (dentroSec) { const v = !!(salaAcesa === 5 && DI.quer && DI.k > .9); if (dentroSec.visible !== v) { dentroSec.visible = v; sujo = true; } }
        if (dentroCoz) { const v = !!(salaAcesa === 6 && DI.quer && DI.k > .9); if (dentroCoz.visible !== v) { dentroCoz.visible = v; sujo = true; } }
        if (parBen) { parBen.position.copy(tampaF.position); /* sobe com a parede */ const v = salaAcesa === 9 && DI.k > .5 && abreFor < .97; if (parBen.visible !== v) { parBen.visible = v; sujo = true; } }
        if (camTec) { const v = !!(salaAcesa === 8 && DI.quer && DI.k > .9); if (camTec.visible !== v) { camTec.visible = v; sujo = true; } }
        if (tvBar && DB.k > .02 && barVisto) tvBar(performance.now()); // o jogo na televisão do bar só corre com quem lá está
        if (novos.visible && vistaFut === 10 && DA.sel >= 0) { const sg = Math.floor(Date.now() / 1000); if (placar.s !== -9 - sg) { placar.s = -9 - sg; placar.hora(new Date()); sujo = true; } } // no acesso ao Topo Poente o placar está desligado: só o relógio
        else if (novos.visible && vistaFut !== 6 && placar.s < -8) { placar.s = -1; placar.pintar(1, 1, 4471, false); }
        if (novos.visible && vistaFut === 6) { // o relógio anda e, a certa altura, há golo
            const t9 = reduzido ? 1e5 : agora - trocaEm, f9 = (a, b) => suave(limita((t9 - a) / (b - a))), P = placar, sob = f9(200, 900), pos = f9(700, 2000), fim = t9 > 4300, fx = f9(4300, 4900), liga = f9(4900, 5600);
            P.clip.constant = P.clipL.constant = 99; P.luzL.opacity = 0; P.feixe.visible = P.brilho.visible = false;
            { const sem = sob > .01; if (placar.semMato !== sem) { placar.semMato = sem; placar.mato?.forEach(({ o, n, m }) => { o.setMatrixAt(n, sem ? NADA : m); o.instanceMatrix.needsUpdate = true; }); } }
            P.sapatas.forEach(o => { o.scale.y = Math.max(.01, sob); o.visible = sob > .01; }); P.postes.forEach(o => { o.scale.y = Math.max(.01, pos); o.visible = pos > .01; }); P.quadro.visible = fim; P.faixa.visible = fx > .01; P.faixa.position.y = P.y + 2.62 / 2 + .28 + (1 - fx) * 3;
            P.mods.forEach(m => { const k = limita((t9 - m.t0) / 650), e = 1 - Math.pow(1 - k, 3); m.g.visible = !fim && k > 0; if (!m.g.visible) return; m.g.position.lerpVectors(m.de, m.alvo, e); m.g.rotation.set(m.rot * (1 - e), m.rot * .6 * (1 - e), 0); m.g.children[1].visible = k > .97; }); P.aroM.color.setRGB(.03, .12, .25).multiplyScalar(.6 + .8 * Math.abs(Math.sin(t9 / 160))); // cada módulo, ao encaixar, fica a piscar azul até o ecrã acender
            P.cortina.visible = fim && liga < 1; P.cortina.scale.x = Math.max(.001, 1 - liga); // acende da esquerda para a direita
            const q = reduzido ? 0 : Math.max(0, Math.floor((t9 - 5600) / 500)), golo = !reduzido && q >= 9 && q < 23, estado9 = golo ? -2 - (q % 2) : q;
            if (estado9 !== placar.s) { placar.s = estado9; placar.pintar(!reduzido && q >= 9 ? 2 : 1, 1, 4471 + (q >> 1), golo && q % 2 === 1); }
            if (q >= 9 && !placar.golou) { placar.golou = true; tela.dispatchEvent(new CustomEvent('golo')); } else if (q < 9) placar.golou = false; // a música toca quando o golo aparece no placar, nem antes nem depois
        }
        novos.userData.bancos.forEach((g, n) => { // só na vista dos bancos é que mudam, e as lonas só aí se afastam; nas outras ficam os de hoje; o antigo desce, fecha-se o muro atrás e sobe o novo; primeiro o da casa, depois o dos árbitros e por fim o dos visitantes
            const hoje = vistaFut !== 7, d = hoje ? -1 : vistaFut !== 7 || reduzido ? 1e5 : agora - trocaEm - 1100 - n * 9600, antigo = bancosV.children[n], k = fu < .02 || hoje ? 0 : vistaFut !== 7 ? (fu < .3 ? 0 : 1) : suave(limita(d / 1300)), sobe = suave(limita((d - 1500) / 1600));
            if (!n) lonasB.position.x = DESLOCA * suave(limita(k * 2)); // primeiro afastam-se as lonas
            antigo.position.y = -2.7 * k; antigo.visible = k < .995; novos.userData.muros[n].scale.y = Math.max(.01, suave(limita((d - 1000) / 800))); g.position.y = -2.75 * (1 - sobe); g.visible = sobe > .005;
        });
        { const g = novos.userData.arbitros, d = vistaFut !== 7 || fu < .02 ? -1 : reduzido ? 1e5 : agora - trocaEm - 5700, q = suave(limita(d / 900)), sobe = suave(limita((d - 700) / 1500)); telasHL.forEach(({ o, x }) => { o.position.x = x - 1.45 * q; }); g.position.y = -2.75 * (1 - sobe); g.visible = sobe > .005; } // as lonas deslizam e, no espaço que fica, sobe o banco dos árbitros
        if (fecho.g.visible) { // monta-se à frente de quem vê: caixilho, vidros, portas e os dois emblemas
            const d = vistaFut !== 5 || reduzido ? 1 : limita((agora - trocaEm - 1300) / 4200), parte = (a, b) => suave(limita((d - a) / (b - a)));
            const k = parte(0, .25); fecho.caixilho.scale.y = Math.max(.01, k); fecho.caixilho.position.y = -2.78 * (1 - k);
            fecho.vidros.forEach(({ o, z }, n) => { const q = parte(.2 + n * .1, .5 + n * .1); o.visible = q > .01; o.position.z = z + (1 - q) * 2.2; });
            fecho.folhas.forEach(({ f, k: lado }, n) => { const q = parte(.5 + n * .08, .85 + n * .08); f.visible = d > .45; f.rotation.y = lado * (1 - q) * 1.5; });
            fecho.logos.forEach((o, n) => { o.material.opacity = o.material.map ? parte(.78 + n * .08, .92 + n * .08) : 0; });
        }
        const agua = vistaFut === 4 && fut > .02;
{ const k = !agua ? 0 : reduzido ? 1 : suave(limita((agora - trocaEm - 1100) / 1500)); portasC.forEach(({ g, abre }, n) => { g.rotation.y += (abre * k - g.rotation.y) * (reduzido || k ? 1 : .12); }); } // abrem-se as portas e só depois se faz a troca
        { // as cabines estão sempre equipadas; ao chegar, saltam as colunas e entra o DJ
            const b9 = reduzido ? 0 : agora / 60000 * 120 * Math.PI, salto = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);
            colunas.forEach(({ g, cones }, n) => { const k = salto(limita((estado.cabine - .4 - n * .12) / .34)); g.visible = k > .01; g.scale.setScalar(Math.max(.01, k)); cones.forEach((o, m) => o.scale.setScalar(1 + (m < 2 ? .1 : .04) * Math.pow(Math.abs(Math.sin(b9 / 2)), 6))); });
            if (estado.cabine > .86 && som > .8) chegouCab ||= agora; else if (estado.cabine < .3 || som < .3) chegouCab = 0;
            postos.forEach(({ c }, n) => {
                const d = !chegouCab ? 0 : reduzido ? 1 : limita((agora - chegouCab - (n === 3 ? 100 : 950)) / 600), k = salto(d);
                c.visible = k > .01; c.scale.setScalar(Math.max(.01, k)); c.position.z = (1 - Math.max(.01, k)) * postos.z;
            });
            dj.userData.cab.rotation.x = Math.sin(b9) * .13; dj.userData[1].rotation.y = Math.sin(b9 / 2) * .22; dj.userData[-1].rotation.x = .8 + Math.max(0, Math.sin(b9)) * -.12;
        }
        termos.forEach((T, n) => { // um de cada vez, da esquerda para a direita
            const k = !agua ? 0 : reduzido ? 1 : limita((agora - trocaEm - 3500 - n * 2100) / 1900), { antigo, novo, a, y0 } = ANEL[n], h = y0 - .05 + suave(k) * 2.1, B = bombas[n];
            T.visible = k < 1; B.visible = k > 0; antigo.constant = k > 0 ? -h : 99; novo.constant = k < 1 ? h : 99;
            a.visible = k > 0 && k < 1; a.position.y = h; a.mats.forEach(([m, op]) => { m.opacity = op * limita(Math.min(k, 1 - k) * 12); });
            if (k >= 1 && !reduzido) helices[n].rotation.x = agora / 170;
        });
        futuro.scale.y = Math.max(.01, suave(limita((fu - .25) / .7)));
        const volta = suave(limita(rua * 1.02));
        estado.piso *= 1 - volta;
        estado.sul = Math.max(estado.sul, volta);
        deV.fromArray(a.de).lerp(aux.fromArray(b.de), tc);
        paraV.fromArray(a.para).lerp(aux.fromArray(b.para), tc);
        if (i === 7 || (i === 6 && porta)) { // das bandeiras ao brasão
            const q = i === 7 ? 1 - t : t, p7 = PASSOS[7], br = BRASAO(movel), k = suave(limita(porta));
            ['de', 'para'].forEach((n, w) => { const v = w ? paraV : deV; v.x += (br[n][0] - p7[n][0]) * k * q; v.y += (br[n][1] - p7[n][1]) * k * q; v.z += (br[n][2] - p7[n][2]) * k * q; }); deV.y += Math.sin(k * Math.PI) * 6 * q; deV.z -= Math.sin(k * Math.PI) * 4 * q; // por cima e ao lado da árvore do jardim
        }
        if (i === 6 || (i === 5 && t > 0)) { // chega-se com a bancada toda à vista e só depois se aproxima da cabine
            const p6 = PASSOS[6], am = SOM(movel), k = (1 - suave(limita(som))) * (i === 5 ? tc : 1 - tc);
            ['de', 'para'].forEach((n, w) => { const v = w ? paraV : deV; ['x', 'y', 'z'].forEach((e, m) => { v[e] += (am[n][m] - p6[n][m]) * k; }); });
        }
        if (dae > .001) { const li = LINHA(movel), at = ATRIO(movel), k1 = suave(limita(dae / .48)), k2 = suave(limita((dae - .58) / .42)); deV.lerp(aux.fromArray(li.de), k1).lerp(aux.fromArray(at.de), k2); paraV.lerp(aux.fromArray(li.para), k1).lerp(aux.fromArray(at.para), k2); } // primeiro desce à linha do campo, pára um instante e só depois se aproxima
        if (vB > .001) { const k = suave(vB); deV.lerp(BANv[0], k); paraV.lerp(BANv[1], k); if (salaAcesa === 11 && (DI.k > 0 || DI.quer)) { const V = vistaSala(); deV.copy(V[0]); paraV.copy(V[1]); } } // sentado na bancada, a toda a volta
        avisoDae.visible = dae > .36; if (avisoDae.visible) { const k = suave(limita((dae - .36) / .14)), b10 = reduzido ? 0 : Math.pow(Math.abs(Math.sin(agora / 520)), 8); avisoDae.children.forEach(o => { o.material.opacity = k; }); avisoDae.children[0].scale.setScalar(.6 + b10 * .05); }
        { // Wi-Fi: um de cada lado da cabine, ao centro de cada metade da bancada dos sócios
            const q = Math.max(estado.socios, estado.cabine), longe = estado.cabine * (1 - suave(limita(som))); wifi.g.visible = wifi.g2.visible = q > .05;
            if (wifi.g.visible) { wifi.g.scale.setScalar(1.5 + longe * 1.1); wifi.g2.scale.copy(wifi.g.scale); wifi.g.position.y = wifi.g2.position.y = 10.2 - longe * .9; // por baixo da cobertura, sem lhe tocar
                wifi.partes.forEach((o, n) => { o.material.opacity = limita((q - .4) / .4) * (n === 4 ? 1 - limita(estado.cabine * 2) : reduzido ? 1 : .22 + .78 * degrau(n * .16, n * .16 + .12, (agora / 2100) % 1)); wifi.partes2[n].opacity = n === 4 ? 0 : o.material.opacity * limita(estado.cabine * 2 - .6); }); } // o da esquerda só acende quando se vê a bancada toda
        }
        abrePortao += (querPortao() - abrePortao) * (reduzido ? 1 : .035); { const k = suave(limita(abrePortao)); PORTAO.forEach(({ g, r0, abre }) => { g.rotation.y = r0 + abre * k; }); } // abre entre as bandeiras e o brasão, e fica aberto na entrada do bar
        if (b.arco) deV.y += Math.sin(t * Math.PI) * b.arco; // passa por cima do edifício
        { /* cabines: por cima do edifício chega-se logo à cabine 1 e, com o scroll, a câmara vai-se afastando até à 7, sempre no mesmo sentido */
            const w = i === 9 ? t : i === 10 ? 1 - t : 0;
            if (w > 0) { const u = suave(limita(cabV)), z = mistura(-26.5, 26.5, u), P = PASSOS[10];
                aux.set(mistura(movel ? -50.6 : -51.2, -38, u * u), mistura(1.9, 8, u), z + mistura(movel ? 4.5 : 3.6, 6, u)); deV.x += (aux.x - P.de[0]) * w; deV.y += (aux.y - P.de[1]) * w; deV.z += (aux.z - P.de[2]) * w;
                aux.set(-56, mistura(1.35, 1.5, u), z - mistura(3.2, 14, u)); paraV.x += (aux.x - P.para[0]) * w; paraV.y += (aux.y - P.para[1]) * w; paraV.z += (aux.z - P.para[2]) * w; }
        }
        { const naAc = vistaFut === 10 && fut > .5; PORTAS_E.forEach(o => { const alvo = o.k * (.55 + (naAc ? (o.quer || 0) * .9 : 0)), r = o.g.rotation.y; if (Math.abs(alvo - r) > 1e-3) { o.g.rotation.y = r + (alvo - r) * (reduzido ? 1 : .08); sujo = true; } }); } // as portas das escadas do patamar: entreabertas no acesso de cada lado
        const focoX = focoSala();
        desvio += (focoX - desvio) * (reduzido ? 1 : .09);
        deV.z += desvio * estado.salas;
        paraV.z += desvio * estado.salas;
        // junto ao muro, a câmara segue o scroll por todas as lonas
        if (estado.muro > 0) {
            RONDA.getPointAt(ronda, rondaV);
            const vira = viraEm(ronda);
            deV.lerp(rondaV, estado.muro);
            rondaV.x += Math.cos(vira) * 8; rondaV.z += Math.sin(vira) * 8; rondaV.y = mistura(1.15, .95, limita((lupa - 1) / 1.5));
            paraV.lerp(rondaV, estado.muro);
        }
        if (DP.k > 0 || DP.quer) { const dt = Math.min(60, Math.max(0, agora - DP.em)); DP.em = agora; DP.k = reduzido ? DP.quer : limita(DP.k + (DP.quer ? 1 : -1) * dt / 2400); rodar360(DP, DP.k > .98, dt);
            const e = suave(DP.k) * limita(estado.muro * 1.3); deV.lerp(aux.set(-2, 1.8, 2), e); paraV.lerp(aux.set(-2 + Math.sin(DP.a) * 6, 1.25, 2 + Math.cos(DP.a) * 6), e); }
        if (volta) { deV.lerp(RUA.de, volta); paraV.lerp(RUA.para, volta); deV.y += Math.sin(volta * Math.PI) * 13; }
        if (kFut) { deV.lerp(FUT.de, kFut); paraV.lerp(FUT.para, kFut); deV.y += Math.sin(kFut * Math.PI) * 8; }
        const kBar = suave(limita(desce * estado.salas * 1.02)); cheio.visible = desce > .02 && !kFut;
        if (kBar) { deV.lerp(aux.fromArray(SB.de), kBar); paraV.lerp(aux.fromArray(SB.para), kBar); }
        poco.visible = salaAcesa < 3 || salaAcesa > 9 || estado.salas < .03 && estado.piso < .05; tapaP.visible = !poco.visible;
        const parqueV = vistaFut === 9 && fut > .2; PORTAP.forEach(({ fo, abre }) => { fo.rotation.y = abre * (parqueV ? suave(limita((tempoP() - 9400) / 1900)) : 1); });
        festa.visible = volta < .45 && kBar < .5 && !parqueV && !(estado.salas > .5 && fut < .3); // nos espaços vê-se o parque como é nos outros dias, sem o arraial
        carrinhas.visible = !festa.visible; carrosP.visible = !festa.visible && salaAcesa !== 9; /* na formação do Benfica, sem carros à frente */ const em360 = comDentro() && DD().k > .5; bordaP.visible = true; CLAREIA.value = em360 ? 0 : RUA.de.distanceTo(RUA.para) * (salaAcesa === 12 ? .95 : .85) * limita(volta * 2); // de qualquer espaço, o parque vê-se inteiro: chão, carros, carrinhas e plantas
        if (festa.visible && (!movel || estado.sul > .04 || !festejou || (vezF = (vezF + 1) % 3) === 0)) { /* sempre em festa, seja qual for a vista; no telemóvel, ao longe, com menos quadros */ festejou = true; festejar(reduzido ? 4000 : agora); }
        ANDANTES.mover(agora, estado.cabines > .02); animarVivos(agora);
        chegar();
        // junto às lonas roda-se a olhar à volta, sem sair do sítio; no resto, anda-se à volta do que se vê
        const dentroBar = comDentro() && (rua > .6 || salaAcesa === 11) && (DD().k > .01 || DD().quer > 0), olhar = dentroBar ? 1 : suave(limita(estado.muro));
        let giroV = giro * (1 - .7 * vD); if (rua > .3 && !dentroBar) { const dx9 = deV.x - paraV.x, dz9 = deV.z - paraV.z; for (let n = 0; n < 40 && (paraV.x + dx9 * Math.cos(giroV) + dz9 * Math.sin(giroV) > Math.max(-69, deV.x + .5) || paraV.z - dx9 * Math.sin(giroV) + dz9 * Math.cos(giroV) < Math.min(-16.5, deV.z - .5)); n++) giroV *= .92; } // a ver uma sala pela rua, a rodar nunca se entra no edifício nem se vai para trás das plantas da encosta
        const k9em = x => rua > .3 || kFut ? 0 : i === 9 ? degrau(-69, -64, x) * (1 - suave(limita((t - .72) / .2))) : i === 8 ? degrau(-69, -64, x) * suave(limita((t - .5) / .25)) * suave(limita(Math.abs(giro) * 5)) : 0, alto9 = (x, y) => Math.max(y, mistura(y, 8.5 + 17 * degrau(-63, -46, x), k9em(x))); // a rodar do arraial para o campo, sobe-se por cima do edifício, sempre por fora, a ver a festa
        if ((i === 9 && t > .4 || i === 10) && rua < .3 && !kFut && Math.abs(giro) > .001) { // nas cabines: a rotação pára na parede, nunca se entra no edifício
            const ate9 = (de, para, g0, alto) => { // até onde se pode rodar a partir desta posição
                const dx9 = de.x - para.x, dz9 = de.z - para.z, dentro9 = g => { const x = para.x + dx9 * Math.cos(g) + dz9 * Math.sin(g), z = para.z - dx9 * Math.sin(g) + dz9 * Math.cos(g); return x < -53 && x > -66 && Math.abs(z) < 32 && alto(x, de.y) < 5; };
                if (dentro9(0)) return g0; for (let n = 1; n <= 120; n++) if (dentro9(g0 * n / 120)) return g0 * (n - 1) / 120; return g0;
            };
            const V9 = q => ({ x: q[0], y: q[1], z: q[2] }), baixo9 = (x, y) => Math.min(y, 0);
            if (i === 9) giroV = ate9(deV, paraV, mistura(giro, ate9(V9(PASSOS[10].de), V9(PASSOS[10].para), giro, baixo9), suave(limita((t - .4) / .32))), alto9); // ao sair do arraial vai-se já pondo a direito, antes de descer do outro lado
            else giroV = mistura(ate9(deV, paraV, giro, baixo9), ate9(deV, paraV, giro, alto9), suave(limita((t - .15) / .5)));
        }
        paraV.sub(deV).applyAxisAngle(eixo, -giroV * olhar).add(deV);
        deV.sub(paraV).applyAxisAngle(eixo, giroV * (1 - olhar) + ratoX * .05).add(paraV);
        deV.y = alto9(deV.x, deV.y);
        deV.y += ratoY * 1.5;
        if (Math.abs(giro) > .02 && !estado.camadas) { // a rodar, a câmara nunca entra na encosta, nem a encosta fica à frente do que se vê
            let sobe9 = altura(deV.x, deV.z) + 2; [.15, .3, .45, .6].forEach(k => { sobe9 = Math.max(sobe9, (altura(mistura(deV.x, paraV.x, k), mistura(deV.z, paraV.z, k)) + 1.2 - paraV.y * k) / (1 - k)); });
            if (sobe9 > deV.y) deV.y += (sobe9 - deV.y) * suave(limita(Math.abs(giro) * 4));
        }
        if (salto) { aux.copy(deV); deV.copy(salto.de).lerp(aux, salto.e); aux.copy(paraV); paraV.copy(salto.para).lerp(aux, salto.e); }
        { // a entrada principal: primeiro o brasão na parede da Central, depois ao pé dos mastros do clube, a olhar para dentro
            const agE = performance.now(), dtE = Math.min(60, Math.max(0, agE - (ENT.em || agE))); ENT.em = agE; if (ENT.quer) ENT.t += dtE; ENT.k += (ENT.quer - ENT.k) * (reduzido ? 1 : 1 - Math.exp(-dtE / 520)); if (ENT.k < .001) ENT.k = 0;
            if (ENT.k > 0) { const t = ENT.t, B = BRASAO(movel), A = ATRIO(movel), dentro = ENT.quer ? suave(limita((t - 3200) / 2600)) : 1; rodar360(ENT, dentro > .98, dtE);
                const P = aux.set(-51.1, 1.8, -43.6), de9 = new THREE.Vector3(...B.de).lerp(P, dentro), para9 = new THREE.Vector3(...B.para).lerp(new THREE.Vector3(P.x + Math.sin(ENT.a) * 6, P.y - .15, P.z + Math.cos(ENT.a) * 6), dentro);
                const e = suave(ENT.k); deV.lerp(de9, e); paraV.lerp(para9, e); sujo = true; }
        }
        camara.position.set(empurra(deV.x), deV.y, empurraZ(empurra(deV.x), deV.z));
        { const n = deV.y > 40 ? Math.min(50, (deV.y - 34) * .5) : comDentro() && (rua > .5 || salaAcesa === 11) && DD().k > .3 || vistaFut === 10 && DA.k > .3 || ENT.k > .3 ? .12 : perto0; if (Math.abs(camara.near - n) > n * .04) { camara.near = n; camara.updateProjectionMatrix(); } } // vista de muito alto, a profundidade ganha precisão e nada pisca
        camara.lookAt(empurra(paraV.x), paraV.y, empurraZ(empurra(paraV.x), paraV.z));
        { const e = camara.position.x < -66 && camara.position.x > -120 && camara.position.y < 14; const noBar = Math.max(suave(ENT.k) * (ENT.quer ? suave(limita((ENT.t - 3200) / 2600)) : 1), suave(DP.k) * limita(estado.muro * 1.3), comDentro() ? (salaAcesa === 11 ? 1 : limita((rua - .5) / .4)) * suave(DD().k) * (salaAcesa === 3 ? 1 : .8) : 0, vistaFut === 10 ? suave(limita(fut)) * DA.k : 0); if (Math.abs(fovBar - noBar) > .004) { fovBar = noBar; camara.fov = mistura(fov0, movel ? 74 : 60, suave(noBar)); camara.updateProjectionMatrix(); } if (e !== espreita) { espreita = e; museu.visible = e || abreMuseu > .01; bilhar.visible = e || abreBil > .01; tecnica.visible = e || abreTec > .01; secretaria.visible = e || abreSec > .01; formacao.visible = e || abreFor > .01; } { const g9 = DI.k > .01 && ({ 4: museu, 5: secretaria, 6: cozinha, 7: bilhar, 8: tecnica, 9: formacao })[salaAcesa]; if (g9) g9.visible = true; } barVisto.visible = (e || salaAcesa === 3 && rua > .02) && andar1.visible; } // do lado do parque vê-se pelas janelas

        const d = estado.dia, meiaLuz = 1 - Math.abs(d * 2 - 1);
        ceu.material.uniforms.cima.value.copy(NOITE.cima).lerp(DIA.cima, d);
        ceu.material.uniforms.baixo.value.copy(NOITE.baixo).lerp(DIA.baixo, d).lerp(TARDE, meiaLuz * .5);
        cena.fog.color.copy(NOITE.nevoa).lerp(DIA.nevoa, d).lerp(TARDE, meiaLuz * .3);
        mar.material.color.copy(NOITE.mar).lerp(DIA.mar, d);
        estrelas.material.opacity = limita(1 - d * 2.5);
        sol.intensity = mistura(.12, 3.2, d);
        sol.color.set(0xfff3e0).lerp(TARDE, meiaLuz * .55);
        ambiente.intensity = mistura(.3, 1.35, d);
        ambiente.color.set(0x8fb0ff).lerp(aux2.set(0xd6e8ff), d);

        // as torres acendem uma a uma na abertura
        luzAgora.copy(LUZ_ANTIGA).lerp(LUZ_LED, modoLed);
        const potencia = mistura(1.05, 1.5, modoLed), novo = modoLed > .5;
        let total = 0;
        TORRES.forEach((o, n) => {
            const ordem = [0, 3, 1, 4, 2, 5].indexOf(n), k = limita(abertura * 7.4 - ordem * 1.1);
            const pisca = k > 0 && k < 1 ? (Math.sin(k * 46) > -.2 ? k : k * .3) : k;
            const f = pisca * estado.led * potencia;
            total += f;
            o.cabeca.visible = novo; o.velhos.visible = !novo;
            o.vidroV.color.set(0x3a3126).lerp(aux2.set(0xffb45e), limita(pisca * estado.led * (n === 2 ? .55 + .3 * Math.sin(agora / 90) * Math.sin(agora / 37) : .9))); // um poste a tremelicar
            o.brilho.scale.setScalar(novo ? 13.5 : 10);
            o.led.color.set(0x262c38).lerp(aux2.copy(luzAgora).multiplyScalar(1.7), limita(f * 1.6));
            o.brilho.material.opacity = Math.min(1, f * (novo ? .95 : 2.2));
            o.brilho.material.color.copy(luzAgora);
            o.feixe.material.uniforms.forca.value = f * (1 - d * .85);
            o.mancha.material.opacity = f * .36 * (1 - d * .8) * (1 - estado.camadas);
            o.mancha.material.color.copy(luzAgora);
        });
        total /= TORRES.length;
        foco.intensity = total * 2.1 * (1 - d * .75);
        foco.color.copy(luzAgora);
        ambiente.intensity += total * .95 * (1 - d * .8);

        plasticoSocios.emissiveIntensity = estado.socios * .05; // realce sem mudar a cor das cadeiras
        vidro.emissiveIntensity = .12 + estado.cabine * 1.5 + (1 - d) * .5;
        piso.position.y = estado.piso;
        rede.position.y = ENT.k > .01 ? 0 : -8.8 * Math.max(limita(estado.piso / 5), limita(estado.cabines * 1.6), limita(abreCab * 1.6), limita(abreFut * 1.6)); // a rede baixa para se ver lá dentro
        piso.visible = estado.piso < 14.5;
        // o snack-bar está no piso 2: o das cabines levanta-se também
        const querDescer = salaAcesa === 3 && !barFrente() && rua < .25 ? estado.salas : 0;
        desce += (querDescer - desce) * (reduzido ? 1 : .1);
        salas.position.y = 13 * desce - .095; // o chão de dentro e o do átrio ficam ao nível do passeio, sem degrau
        andar1.visible = desce < .02; tampaBar.visible = andar1.visible && abreBar < .97;
        salasPiso1.visible = !andar1.visible;
        salas.visible = desce < .97; // os balneários estão sempre lá dentro: vêem-se pelas portas e pelas janelas, e quando o telhado sobe
        salas.scale.y = 1; // crescem à medida que o piso sobe
        janela.emissiveIntensity = (1 - d) * .9; vidroCab.emissiveIntensity = (1 - d) * .9; vidroCab.opacity = .26 + (1 - d) * .55; vidroR.uniforms.dia.value = d;
        panoRede.color.setScalar(.3 + .7 * d);
        quente.emissiveIntensity = .15 + (1 - d) * .75;
        lampada.emissiveIntensity = (1 - d) * 2.2;
        brilhoPala.opacity = limita(1 - d * 1.5) * .34; { const n9 = limita(1 - d * 1.5); farolN.emissiveIntensity = farolV9.emissiveIntensity = n9 * 1.1; trasN.emissiveIntensity = trasV9.emissiveIntensity = n9 * .7; FAROLE.forEach(([m, k]) => { m.emissiveIntensity = n9 * k; }); brilhoV.forEach(m => { m.envMapIntensity = m.userData.env * (.12 + .88 * d); }); }
        brilhoRua.opacity = limita(1 - d * 1.5) * .55; luzRua.emissiveIntensity = limita(1 - d * 1.4) * 3;
        SALAS.forEach((s, n) => {
            const acesa = salaAcesa < 0 ? .12 : s.tipo === TIPOS[salaAcesa] ? .3 : 0;
            s.piso.emissiveIntensity += (acesa * estado.salas - s.piso.emissiveIntensity) * (reduzido ? 1 : .2);
            const sobe = salaAcesa >= 0 && s.tipo === TIPOS[salaAcesa] ? 1.6 * estado.salas : 0;
            s.g.position.y += (sobe - s.g.position.y) * (reduzido ? 1 : .18);
        });

        const c = estado.camadas;
        sintetico.position.y = mistura(-.205, 25, c); // rente à faixa do lado da bancada e às grelhas das valetas
        rega.position.y = mistura(-.35, 17, c);
        areia.position.y = mistura(-.7, 15, c);
        brita.position.y = mistura(-1.3, 8.5, c);
        drenagem.position.y = mistura(-1.9, 3, c);
        fundo.position.y = mistura(-2.6, .25, c);
        // árvores e torres descem para deixar ver as camadas
        arvores.position.y = -40 * c;
        TORRES.forEach(o => { o.g.position.y = -34 * c; });
        rega.visible = drenagem.visible = areia.visible = brita.visible = fundo.visible = c > .01;
        aguas.material.opacity = c * .9;
        if (c > .05) correrAguas(reduzido ? 1200 : agora);
        jogo.visible = estado.jogo > .02;
        if (estado.vento > .02 || estado.jogo > .02 || estado.muro > .02 || !jogou) ondular(reduzido ? 900 : agora);
        if (jogo.visible || !jogou) { jogou = true; jogar(reduzido ? 4000 : agora); }
        andarCarros(reduzido ? 4000 : agora); // os carros na estrada andam sempre, mesmo sem jogo


        sol.position.set(mistura(mistura(70, -50, estado.muro), -90, estado.sul), mistura(90, 62, estado.sul), mistura(mistura(78, -70, estado.muro), 60, estado.sul)); // o sol da tarde dá no muro nascente
        const forma = estado.piso + desce * 9 + c * 20 + estado.muro * 40 + estado.sul * 60;
        if (Math.abs(forma - alturaAntes) > .05) { desenhador.shadowMap.needsUpdate = true; alturaAntes = forma; }
    }
    // x local da sala acesa, passado para o lado do campo
    const focoSala = () => { const g = SALAS.find(o => salaAcesa > 0 && o.tipo === TIPOS[salaAcesa]); return salaAcesa < 0 ? 0 : g ? -g.g.position.x - (g.g.userData.foco || 0) : salaAcesa === 0 ? 18.4 : 0; };
    const aux2 = new THREE.Color(), TIPOS = ['cabine', 'rouparia', 'enfermaria', 'snack', 'museu', 'secretaria', 'cozinha', 'bilhar', 'tecnica', 'formacao', 'dae', 'bancadas'];
    const peca = new THREE.Object3D();
    const lugar = Array.from({ length: EQUIPA * 2 }, () => null);
    function andarCarros(agora) {
        FILA.forEach(L => { if (L.prox === null || agora - L.prox > VOLTA9) L.prox = agora - VOLTA9 + Math.random() * 40000; }); // à chegada já há carros a meio do caminho
        for (let n = 0; n < 40; n++) { const L = FILA[0].prox < FILA[1].prox ? FILA[0] : FILA[1]; if (L.prox > agora) break; sai9(L, L.prox); }
        const LR = andarCarros.L ||= curva.getLength(), dt9 = Math.min(3000, Math.max(0, agora - (andarCarros.em ?? agora))); andarCarros.em = agora;
        CARROS.forEach(o => { if (o.t0 !== null && o.u === null) { o.u = (agora - o.t0) / VOLTA9; o.f = 1; if (o.bus && o.u > PARA_BUS[o.s] - .02) o.para = 0; } });
        for (let p = Math.ceil(dt9 / 60), n = 0; n < p; n++) { const d = dt9 / p; [1, -1].forEach(s => { let frente = null; CARROS.filter(o => o.t0 !== null && o.s === s && o.u < 1.02).sort((a, b) => b.u - a.u).forEach(o => { // do primeiro para o último, em cada sentido
            let quer = 1; if (o.para === 1) { const m = (PARA_BUS[s] - o.u) * LR; quer = limita(m / 20, .06); if (m < .12) { o.para = 2; o.ate = 7500 + Math.random() * 5000; } } // abranda e encosta
            if (o.para === 2) { quer = 0; o.f = 0; if ((o.ate -= d) < 0) o.para = 3; }
            if (frente) quer = Math.min(quer, limita(((frente.u - o.u) * LR - (frente.bus ? 11.5 : 5.3 + (frente.comp || 4.4) / 2) - (o.bus ? 3.7 : (o.comp || 4.4) / 2 - 2.2)) / 18)); // quem vem atrás espera
            o.f += limita(quer - o.f, -d / 1500, d / 3800); o.u += d / VOLTA9 * o.f; frente = o; }); }); }
        CARROS.forEach(o => { const u = o.t0 === null ? 2 : o.u; { const m = (u - (o.uR ?? u)) * LR; o.uR = u; if (m > 0 && m < 60) o.rodas?.forEach(e => { e.q.rotation.z = (e.q.rotation.z - m / e.r) % (Math.PI * 2); }); } /* as rodas rodam o que o carro anda */ o.g.visible = u >= 0 && u < 1; if (!o.g.visible) return; const k = o.s > 0 ? u : 1 - u; const e = noEixo(k), s = o.s, lado = e.w / 2 + s * (2 + e.w / 4 + (o.bus && o.para ? .42 * (1 - degrau(3, 24, Math.abs(PARA_BUS[s] - u) * LR)) : 0)), a9 = noEixo(limita(k - .003)), b9 = noEixo(limita(k + .003)), inc = Math.atan2((b9.y - a9.y) * s, Math.hypot(b9.x - a9.x, b9.z - a9.z)); o.g.position.set(e.x - e.dz * lado, e.y + .36, e.z + e.dx * lado); /* o alcatrão está .35 acima do eixo: as rodas assentam nele */ o.g.rotation.set(0, -Math.atan2(e.dz * s, e.dx * s), inc, 'YXZ'); }); // assentes na estrada, inclinados como ela
    }
    function jogar(agora) {
        const t = agora / 2100, [bx, by, bz] = bolaEm(t);
        bola.position.set(bx, .35 + by, bz);
        // quem está mais perto vai à bola, os outros acompanham a jogada
        const alvos = lugar.map((_, i) => {
            const s = i < EQUIPA ? 1 : -1, [fx, fz] = TATICA[i % EQUIPA], g = i % EQUIPA === 0;
            return [s * fx + (g ? 0 : bx * .42 + s * 9) + Math.sin(agora / 1900 + i * 2.1) * (g ? .6 : 2.2), s * fz * .92 + (g ? bz * .12 : bz * .22) + Math.cos(agora / 2300 + i * 1.7) * (g ? 1 : 2)];
        });
        [0, 1].forEach(e => {
            let m = -1, d = 1e9;
            for (let i = e * EQUIPA + 1; i < (e + 1) * EQUIPA; i++) { const k = Math.hypot(alvos[i][0] - bx, alvos[i][1] - bz); if (k < d) { d = k; m = i; } }
            alvos[m] = [mistura(alvos[m][0], bx - (e ? -1 : 1) * 1.1, .85), mistura(alvos[m][1], bz + e * .8, .85)];
        });
        const anda = k => [corpos, pernas, cabecas, manchas].forEach((o, n) => { peca.position.set(lugar[k][0], [1.5, .55, 2.3, .03][n], lugar[k][1]); peca.rotation.set(0, n === 1 ? Math.sin(agora / 110 + k) * .5 : 0, 0); peca.scale.setScalar(1.25); peca.updateMatrix(); o.setMatrixAt(k, peca.matrix); });
        alvos.forEach((a, i) => { const l = lugar[i] || (lugar[i] = [...a]); l[0] += (a[0] - l[0]) * .07; l[1] += (a[1] - l[1]) * .07; l[0] = limita(l[0], -48, 48); l[1] = limita(l[1], -31.5, 31.5); anda(i); });
        peca.scale.setScalar(1);
        [corpos, pernas, cabecas, manchas].forEach(o => { o.instanceMatrix.needsUpdate = true; });
        /* os carros andam à parte: ver andarCarros */
    }
    function correrAguas(agora) {
        let n = 0;
        RAMAIS.forEach(([x1, z1, x2, z2], r) => {
            for (let k = 0; k < 5; k++) { const t = (agora / 2600 + k / 5 + r * .13) % 1; peca.position.set(mistura(x1, x2, t), .35, mistura(z1, z2, t)); peca.updateMatrix(); gotas.setMatrixAt(n++, peca.matrix); }
        });
        for (let k = 0; k < 10; k++) { const t = (agora / 3600 + k / 10) % 1; peca.position.set(0, .7, mistura(-33, 33.5, t)); peca.updateMatrix(); gotas.setMatrixAt(n++, peca.matrix); }
        gotas.instanceMatrix.needsUpdate = true;
        const p = jato.attributes.position;
        ASPERSORES.forEach(([x, z], r) => {
            const volta = agora / 1500 + r;
            for (let k = 0; k < NJ; k++) { const t = k / NJ, ang = volta - t * .5; p.setXYZ(r * NJ + k, x + Math.cos(ang) * t * 10, 1.2 + 4 * t * 2.4 * (1 - t), z + Math.sin(ang) * t * 10); }
        });
        p.needsUpdate = true;
    }

    // etiquetas em HTML, presas a pontos da maquete
    const ANCORAS = { sintetico: [52, 25, 26], rega: [52, 17, 26], base: [52, 8.5, 26], drenagem: [52, 2.5, 26] };
    function porEtiquetas() {
        const w = tela.clientWidth, h = tela.clientHeight;
        etiquetas.forEach(e => {
            const a = ANCORAS[e.dataset.etiqueta];
            aux.fromArray(a).project(camara);
            e.style.transform = `translate(${limita((aux.x + 1) / 2 * w, 8, w - e.offsetWidth - 8).toFixed(1)}px, ${((1 - aux.y) / 2 * h).toFixed(1)}px) translateY(-50%)`;
            e.style.opacity = degrau(.75, 1, estado.camadas);
        });
    }

    // nas lonas, no computador, o texto desce e o muro ocupa a largura toda
    function chegar() {
        const w = tela.clientWidth, h = tela.clientHeight, m = suave(limita(estado.muro || 0)), chave = m + lupa * 10;
        if (chave === desvioEcra || !w) return;
        desvioEcra = chave;
        camara.zoom = lupa;
        if (w / h < 1.1) camara.setViewOffset(w, h, 0, h * .17, w, h);
        else camara.setViewOffset(w, h, -w * .13 * (1 - m), h * .12 * m, w, h);
        camara.updateProjectionMatrix();
    }
    function medir() {
        const w = tela.clientWidth, h = tela.clientHeight;
        if (!w || !h) return;
        desenhador.setPixelRatio(Math.min(devicePixelRatio || 1, movel ? 1.75 : 2));
        desenhador.setSize(w, h, false);
        camara.aspect = w / h;
        const estreito = w / h < 1.1;
        fov0 = estreito ? Math.min(66, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(19)) * Math.min(2, 1.25 / (w / h))))) : 38; camara.fov = mistura(fov0, movel ? 82 : 72, suave(fovBar)); // lá dentro, um olhar mais largo, como quem lá está
        // o texto fica à esquerda no computador e em baixo no telemóvel: a maquete chega-se para o outro lado
        desvioEcra = -1;
        chegar();
        sujo = true;
    }

    let vistaLivre = null;
    function desenhar(agora = performance.now()) {
        aplicar(agora);
        if (reduzido) aplicar(agora); // sem animação não há quadros seguintes para a câmara acertar com as salas
        if (vistaLivre) { const { fov } = vistaLivre, [de, para] = vistaLivre.descida ? voltaP() : [vistaLivre.de, vistaLivre.para]; camara.clearViewOffset(); camara.zoom = 1; camara.fov = fov; camara.position.set(...de); camara.lookAt(...para); camara.updateProjectionMatrix(); desvioEcra = -1; } // só na pré-visualização
        desenhador.render(cena, camara);
        porEtiquetas();
        sujo = false;
    }
    function ciclo(agora) {
        if (!vivo) return;
        if (vistaLivre?.descida) sujo = true;
        requestAnimationFrame(ciclo);
        const dt = limita(agora - ultimo, 0, 60) / 16.7; passoF = dt;
        ultimo = agora;
        const puxa = f => reduzido ? 1 : 1 - Math.pow(1 - f, dt);
        const antes = passo;
        if (salto) { passo = alvo; sujo = true; } else passo += (alvo - passo) * puxa(.11);
        const andou = Math.abs(querPorta - porta) > .001 || Math.abs(querDae - dae) > .001 || Math.abs(querSom - som) > .001 || Math.abs(querFut - fut) > .001 || Math.abs((vistaFut === 3 && fut > .6 ? 1 : 0) - abreCab) > .003 || (fut > .001 && FUT.de.distanceTo(alvoFut()[0]) > .01);
        porta += (querPorta - porta) * puxa(.07); dae = reduzido ? querDae : querDae > dae ? Math.min(1, dae + dt * 16.7 / 6400) : Math.max(0, dae - dt * 16.7 / 3000); som += (querSom - som) * puxa(.05);
        fut += (querFut - fut) * puxa(.055); if (Math.abs(querFut - fut) < .001) fut = querFut;
        giro += (querGiro - giro) * puxa(.12);
        modoLed += (querLed - modoLed) * puxa(.09);
        if (abertura < 1) { abertura = Math.min(1, abertura + dt * 16.7 / 3400); sujo = true; }
        andarRonda(dt * .0167);
        const mexe = andou || Math.abs(querPortao() - abrePortao) > .004 || Math.abs(lupaAlvo - lupa) > .002 || (estado.muro > .01 && (Math.abs(rondaAlvo() - ronda) > .0001 || Math.abs(rondaVel) > .0002 )) || Math.abs(alvo - antes) > .0004 || Math.abs(querGiro - giro) > .0005 || Math.abs(querLed - modoLed) > .003;
        const salasMexem = estado.salas > .02 && (Math.abs(naRua() - rua) > .004 || Math.abs((salaAcesa === 4 ? 1 : 0) - abreMuseu) > .01 || Math.abs((salaAcesa === 6 ? 1 : 0) - abreCoz) > .01 || Math.abs((salaAcesa === 7 ? 1 : 0) - abreBil) > .01 || Math.abs((salaAcesa === 8 ? 1 : 0) - abreTec) > .01 || Math.abs((salaAcesa === 5 ? 1 : 0) - abreSec) > .01 || Math.abs((salaAcesa === 9 ? 1 : 0) - abreFor) > .01 || salaAcesa === 3 || abreBar > .01 || (RUAS[salaAcesa] && RUA.de.distanceTo(RUAS[salaAcesa][0]) > .02) || Math.abs((salaAcesa === 3 ? estado.salas : 0) - desce) > .004 || Math.abs((focoSala()) - desvio) > .02 || SALAS.some(s => { const q = salaAcesa >= 0 && s.tipo === TIPOS[salaAcesa] ? 1.6 * estado.salas : 0; return Math.abs(q - s.g.position.y) > .01; }));
        // parado só o jogo, os carros e a água se mexem, a metade dos quadros, para poupar bateria
        const viva = !reduzido && (estado.cabine > .05 || estado.socios > .05 || estado.cabines > .05 || estado.salas > .05 || ((vistaFut > 0 && fut > .02) || Math.abs((vistaFut === 1 && fut > .75 || vistaFut === 2 && tempoP() > 6200 ? 1 : 0) - abreFut) > .004) || estado.camadas > .05 || estado.jogo > .02 || estado.muro > .05 || estado.vento > .05 || (festa.visible && (estado.sul > .05 || camara.position.distanceTo(LARGO_F) < 150))) && (par = !par);
        if (mexe || sujo || salasMexem || viva) desenhar(agora);
    }

    /* As peças fixas do mesmo grupo e da mesma cor passam a uma só malha: o telemóvel desenha dez vezes menos peças.
       'moveis' são os grupos que se mexem ou escondem à parte, e que por isso ficam de fora. */
    function juntar(raiz, moveis = [], soDiretos = false) {
        raiz.updateMatrixWorld(true);
        const volta = new THREE.Matrix4().copy(raiz.matrixWorld).invert(), montes = new Map(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), q = new THREE.Vector3();
        const ver = o => {
            o.children.forEach(f => { if (!f.userData.vivo && !moveis.includes(f) && f.visible && !(soDiretos && f.children.length)) ver(f); });
            const m = o.material;
            if (o === raiz || !o.isMesh || o.isInstancedMesh || o.children.length || !m?.isMeshStandardMaterial || m.map || m.transparent || m.vertexColors || m.userData.solto || (soDiretos && !/Box|Cylinder/.test(o.geometry.type))) return;
            const brilha = m.emissive.getHex() && m.emissiveIntensity !== undefined;
            const chave = [brilha ? m.uuid : m.color.getHex(), m.roughness, m.metalness, m.side, m.flatShading, m.polygonOffset, o.castShadow, o.receiveShadow, !!m.defines && 'RIGIDO' in m.defines].join();
            (montes.get(chave) || montes.set(chave, []).get(chave)).push(o);
        };
        ver(raiz);
        montes.forEach(lista => {
            if (lista.length < 2) return;
            let nv = 0, ni = 0;
            lista.forEach(o => { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
            const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), ind = new Uint32Array(ni);
            let v = 0, k = 0;
            lista.forEach(o => {
                const { position: P, normal: R } = o.geometry.attributes, I = o.geometry.index;
                M.multiplyMatrices(volta, o.matrixWorld); N.getNormalMatrix(M);
                const vira = M.determinant() < 0;
                for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, (v + i) * 3); q.fromBufferAttribute(R, i).applyMatrix3(N).normalize().toArray(nor, (v + i) * 3); }
                const c = I ? I.count : P.count;
                for (let i = 0; i < c; i += 3) { const [a, b, d] = I ? [I.getX(i), I.getX(i + 1), I.getX(i + 2)] : [i, i + 1, i + 2]; ind[k++] = v + a; ind[k++] = v + (vira ? d : b); ind[k++] = v + (vira ? b : d); }
                v += P.count;
                o.removeFromParent();
                o.geometry.dispose();
            });
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3));
            g.setIndex(new THREE.BufferAttribute(ind, 1));
            const tudo = new THREE.Mesh(g, lista[0].material);
            tudo.customDepthMaterial = lista[0].customDepthMaterial; tudo.castShadow = lista[0].castShadow; tudo.receiveShadow = lista[0].receiveShadow;
            raiz.add(tudo);
        });
    }
    [bancada, casa, TN.g].forEach(g => g.traverse(o => { if (o.isMesh && o.material === ferro) o.receiveShadow = false; })); // as varandas são brancas: a sombra da pala não as põe cinzentas
    bancada.children.forEach(o => { if (o.isMesh && o.material === betao) passeioP(o, 3); }); fundeP(bancada); fundeP(casa); TN.passos.forEach(g => fundeP(g));
    [piso, andar1, rede, bancada, festa, verdura].forEach(g => juntar(g, g === piso ? [conversa, beiralS, portasG] : g === andar1 ? [tapaP] : []));
    { // as sombras de contacto de cada peça numa malha só, para ser leve no telemóvel
        const pais = new Set(); cena.traverse(o => { if (o.userData.sombraC && o.parent) pais.add(o.parent); });
        pais.forEach(pai => { const m9 = new Map(); pai.children.forEach(o => { if (o.userData.sombraC) (m9.get(o.material) || m9.set(o.material, []).get(o.material)).push(o); }); m9.forEach((L9, m) => { if (L9.length < 2) return; const pos = [], uv = [], nor = []; L9.forEach(o => { o.updateMatrix(); const g = o.geometry.clone().applyMatrix4(o.matrix); pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); nor.push(...g.attributes.normal.array); o.removeFromParent(); });
            const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)), m); o.renderOrder = 1; o.userData.vivo = true; pai.add(o); }); });
    }
    juntar(poco); juntar(beiralS); juntar(carrinhas); juntar(carrosP);
    PORTAO.forEach(({ g }) => juntar(g)); juntar(jardim); zonaM.balizas.forEach(g => juntar(g)); zonaM.folhas.forEach(({ f }) => juntar(f)); juntar(zonaM.corpo, [...zonaM.balizas, zonaM.tampa, ...zonaM.folhas.map(o => o.f)]); juntar(frenteC, portasC.map(o => o.g)); portasC.forEach(({ g }) => juntar(g)); PORTASP.forEach(({ g }) => juntar(g)); PORTAS_V.forEach(({ f }) => f && juntar(f)); juntar(fecho.caixilho); bancosV.children.forEach(g => juntar(g)); novos.userData.bancos.forEach(g => juntar(g)); juntar(novos, [...novos.userData.bancos, ...novos.userData.muros]); futuro.children.forEach(g => juntar(g));
    { // rodapés nas salas, a toda a volta: do lado da estrada vão com a parede que abre, nos outros ficam na sala
        const rod = mat(0x4a515c, { roughness: .55, emissive: 0x4a515c, emissiveIntensity: .25 }), R = (onde, x1, x2, z1, z2, y) => { if (x2 - x1 > .01 && z2 - z1 > .01) onde.add(caixa(x2 - x1, .11, z2 - z1, rod, (x1 + x2) / 2, y + .055, (z1 + z2) / 2)); }; // grossos: metidos na parede, saem sempre para fora do reboco e dos azulejos
        [[tampaS, secretaria, BAIXO, SEC.z1, SEC.z2, [[-7.4, 2.5]]], [tampaC, cozinha, BAIXO, COZ.z1, COZ.z2, [[COZ.porta, 1.1]]], [tampaF, formacao, BAIXO, FORMA.z1, FORMA.z2, [[FORMA.porta, 1.2]]], [tampaB, bilhar, BIL.y, BIL.z1, BIL.z2, [[BIL.porta, 1]]], [tampaT, tecnica, MUSEU.y, MUSEU.z2 + .1, 29.6, []], [tampa, museu, MUSEU.y, MUSEU.z1, MUSEU.z2, []]].forEach(([rua, sala, y, z1, z2, portas]) => {
            let z = z1 + .02; [...portas].sort((a, b) => a[0] - b[0]).forEach(([pz, w]) => { R(rua, -62.7, -62.62, z, pz - w / 2, y); z = pz + w / 2; }); R(rua, -62.7, -62.62, z, z2 - .02, y);
            R(sala, -55.46, -55.38, z1 + .02, z2 - .02, y); R(sala, -62.62, -55.46, z1 + .02, z1 + .1, y); R(sala, -62.62, -55.46, z2 - .1, z2 - .02, y);
        });
    }
    { // área técnica: a parede do lado do estacionamento, só por dentro
        camTec = new THREE.Group(); camTec.userData.vivo = true; camTec.visible = false; tecnica.add(camTec);
        { const azE = mat(0x18244f, { roughness: .9 }), madL = mat(0xb98a57, { roughness: .8 }), W0 = -62.69, y0 = MUSEU.y + .09, y1 = MUSEU.y + PISO - .1, ja = [[20.9, 23.1], [26.1, 28.5]], j1 = MUSEU.y + 1.17, j2 = MUSEU.y + 2.03, z0 = MUSEU.z2 + .25, zf = 29.55, d = (za, zb, ya, yb, xa, xb, m) => camTec.add(caixa(xb - xa, yb - ya, zb - za, m, (xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2));
            [[z0, ja[0][0]], [ja[0][1], ja[1][0]], [ja[1][1], zf]].forEach(([a, b]) => d(a, b, y0, y1, W0, W0 + .02, azE)); ja.forEach(([a, b]) => { d(a, b, y0, j1, W0, W0 + .02, azE); d(a, b, j2, y1, W0, W0 + .02, azE); });
            { /* microcimento claro, alisado à talocha, com as camisolas azuis emolduradas e, entre as janelas, lâminas de madeira sobre fundo azul só com o emblema antigo, em grande; cada moldura com o seu foco */
                const LZ = zf - z0, HY = y1 - y0, CW = 2048, CH = Math.round(CW * HY / LZ), px = CW / LZ, XZ = z => (1 - (z - z0) / LZ) * CW, zE = (ja[0][1] + ja[1][0]) / 2, zN = (z0 + ja[0][0]) / 2, YM = y0 + HY * .53, negro9 = mat(0x1b1e24, { roughness: .45 }), peitoril = mat(0xf0ede6, { roughness: .7, emissive: 0xf0ede6, emissiveIntensity: .25 }), foco9 = new THREE.MeshBasicMaterial({ color: 0xfff0d2 });
                const QUADROS = [['camisola-azul-frente', zN - .68, .92, 1.16], ['camisola-azul-costas', zN + .68, .92, 1.16], ['antigo', zE, 1.5, 1.72]];
                const tx = pintar(CW, CH, (c, a, b) => { let s = 1938; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; c.fillStyle = '#d3cec4'; c.fillRect(0, 0, a, b);
                    for (let i = 0; i < 150; i++) { const x = R() * a, y = R() * b, r = 60 + R() * 260, g = c.createRadialGradient(x, y, 0, x, y, r), cl = R() < .5; g.addColorStop(0, cl ? 'rgba(250,247,240,.24)' : 'rgba(150,143,131,.2)'); g.addColorStop(1, 'rgba(200,196,188,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); } // manchas largas
                    for (let i = 0; i < 520; i++) { const x = R() * a, y = R() * b, r = 40 + R() * 150, a0 = R() * 6.3; c.strokeStyle = R() < .55 ? `rgba(255,253,247,${.05 + R() * .08})` : `rgba(128,121,110,${.03 + R() * .06})`; c.lineWidth = 3 + R() * 16; c.beginPath(); c.arc(x, y, r, a0, a0 + .5 + R() * 1.1); c.stroke(); } // passagens da talocha, em arco
                    for (let i = 0; i < 9000; i++) { c.fillStyle = R() < .5 ? 'rgba(255,255,255,.1)' : 'rgba(110,104,96,.09)'; c.fillRect(R() * a, R() * b, 1 + R() * 1.6, 1 + R() * 1.6); } // grão fino
                    QUADROS.forEach(([, z, w, h]) => { const x = XZ(z), y = b - (YM - y0 + h / 2 - .05) * px, g = c.createRadialGradient(x, y - .12 * px, 0, x, y, .85 * px); g.addColorStop(0, 'rgba(255,246,222,.6)'); g.addColorStop(.45, 'rgba(255,243,214,.26)'); g.addColorStop(1, 'rgba(255,243,214,0)'); c.fillStyle = g; c.fillRect(x - px, y - px, 2 * px, 2 * px); }); }); // a luz de cada foco na parede
                const microM = new THREE.MeshBasicMaterial({ map: tx }), pano = (za, zb, ya, yb) => { const g = new THREE.BufferGeometry(), X = W0 + .03, u = z => 1 - (z - z0) / LZ, v = yy => (yy - y0) / HY; g.setAttribute('position', new THREE.Float32BufferAttribute([X, ya, za, X, ya, zb, X, yb, zb, X, yb, za], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([u(za), v(ya), u(zb), v(ya), u(zb), v(yb), u(za), v(yb)], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); camTec.add(new THREE.Mesh(g, microM)); };
                microM.side = THREE.DoubleSide; [[z0 - .17, ja[0][0]], [ja[1][1], zf]].forEach(([a, b]) => pano(a, b, y0, y1)); { /* entre as janelas, um painel de lâminas de madeira sobre fundo azul, de alto a baixo */ const a = ja[0][1] + .1, b = ja[1][0] - .1, tabuas = [0xb98a57, 0xad7d4b, 0xc49663, 0xb48350].map(c => mat(c, { roughness: .6, emissive: c, emissiveIntensity: .24 })), fundo9 = mat(0x1d4f9c, { roughness: .8, emissive: 0x1d4f9c, emissiveIntensity: .45 }), N = Math.round((b - a) / .115), passo = (b - a) / N; pano(ja[0][1], a, y0, y1); pano(b, ja[1][0], y0, y1); d(a, b, y0, y1, W0 + .026, W0 + .034, fundo9); for (let i = 0; i < N; i++) d(a + i * passo + .024, a + (i + 1) * passo - .024, y0 + .01, y1 - .01, W0 + .034, W0 + .078, tabuas[(i * 7 + (i >> 2)) % 4]); } ja.forEach(([a, b]) => { pano(a, b, y0, j1); pano(a, b, j2, y1); d(a - .04, b + .04, j1 - .05, j1 - .01, W0 + .03, W0 + .2, peitoril); });
                QUADROS.forEach(([nome, z, w, h]) => { const R0 = nome === 'antigo' ? W0 + .05 : W0; const m = new THREE.MeshBasicMaterial({ color: 0xf6f5f1 }), q = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2), m), i = new Image(), velho = nome === 'antigo'; m.userData.solto = true;
                    i.onload = () => { const pw = 520, ph = Math.round(pw * h / w); m.map = pintar(pw, ph, (c, a, b) => { c.fillStyle = '#f6f5f1'; c.fillRect(0, 0, a, b); if (!velho) { c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 14; c.shadowOffsetY = 6; } const k = Math.min((a - (velho ? 70 : 60)) / i.naturalWidth, (b - (velho ? 70 : 80)) / i.naturalHeight), l = i.naturalWidth * k * .972 /* a sala estica 3% ao comprido: assim o emblema fica nas proporções certas */, t = i.naturalHeight * k; c.drawImage(i, (a - l) / 2, (b - t) / 2, l, t); }); m.color.set(0xffffff); m.needsUpdate = true; sujo = true; }; i.src = velho ? 'images/estadio/emblema-antigo.webp' : `images/loja/${nome}.webp`;
                    q.position.set(R0 + .086, YM, z); camTec.add(q); const e = .035; d(z - w / 2 - e, z + w / 2 + e, YM - h / 2 - e, YM + h / 2 + e, R0 + .03, R0 + .08, negro9); [[z - w / 2 - e, z - w / 2, YM - h / 2 - e, YM + h / 2 + e], [z + w / 2, z + w / 2 + e, YM - h / 2 - e, YM + h / 2 + e], [z - w / 2, z + w / 2, YM - h / 2 - e, YM - h / 2], [z - w / 2, z + w / 2, YM + h / 2, YM + h / 2 + e]].forEach(k => d(...k, R0 + .08, R0 + .1, negro9));
                    const yF = YM + h / 2 + .2; d(z - .02, z + .02, yF, yF + .03, R0 + .03, R0 + .16, negro9); d(z - .07, z + .07, yF - .02, yF + .035, R0 + .14, R0 + .2, negro9); d(z - .055, z + .055, yF - .028, yF - .02, R0 + .145, R0 + .195, foco9); });
            }
        }
        camTec.traverse(o => { o.userData.vivo = true; });
    }
    juntar(museu); juntar(tampa); juntar(cozinha); juntar(tampaC); juntar(bilhar); juntar(tampaB); juntar(secretaria); juntar(tampaS); juntar(formacao); juntar(tampaF); juntar(tampaBar); juntar(tecnica); juntar(tampaT);
    juntar(casa, [lonasB, poco, canto, bancosV, piso, andar1, rede, carrinhas, museu, tampa, cozinha, tampaC, bilhar, tampaB, secretaria, tampaS, tecnica, tampaT, formacao, tampaF, tampaBar]);
    SALAS.forEach(o => juntar(o.g)); juntar(novaCab); juntar(novaCab.userData.moldura);
    TORRES.forEach(o => { juntar(o.cabeca); juntar(o.velhos); juntar(o.g, [o.cabeca, o.velhos]); });
    juntar(cena, [], true);
    { // as esferas que dizem se uma peça está à vista contam com o que foi empurrado
        const vistas = new Set();
        cena.traverse(o => { if (o.isSprite) { o.frustumCulled = false; return; } if (!o.geometry || !o.frustumCulled) return; const a = o.isInstancedMesh ? o : o.geometry; if (vistas.has(a)) return; vistas.add(a); a.computeBoundingSphere(); a.boundingSphere.radius += 3.2 / Math.min(1, o.scale.x || 1); });
    }

    const vigia = new ResizeObserver(medir);
    vigia.observe(tela);
    medir();
    desenhador.shadowMap.needsUpdate = true;
    return {
        ver(v) { if (vistaLivre && !v) medir(); vistaLivre = v; sujo = true; }, repetir(ms = 0) { trocaEm = performance.now() - ms; pausaP = null; sujo = true; }, // só na pré-visualização
        saltar(p) { if (reduzido || estado.dia === undefined) return; salto = { de: deV.clone(), para: paraV.clone(), estado: { ...estado }, t0: performance.now(), dura: 3400, e: 0 }; passo = alvo = p; querGiro = giro = 0; sujo = true; },
        ir(p) { p = limita(p, 0, PASSOS.length - 1); if (ENT.quer && Math.abs(p - ENT.p0) > .3) { ENT.quer = 0; tela.dispatchEvent(new CustomEvent('entrada', { detail: { sim: false } })); } if (Math.abs(p - alvo) > .004) { querGiro *= .85; lupaAlvo = 1 + (lupaAlvo - 1) * .8; } alvo = p; },
        // lonas: 'v' de 0 a 1 é o que já se desceu na página; o que se andou à mão vai-se desfazendo com o scroll
        porta(v) { querPorta = v; },
        som(v) { querSom = v; },
        cabines(v) { if (v !== cabV) { cabV = v; sujo = true; } },
        ronda(v) {
            v = limita(v); { const P = [[0, 0], [.09, 0], [.27, .245], [.4, .315], [1, 1]], n = P.findIndex(q => q[0] >= v), b = P[Math.max(1, n)], a = P[Math.max(1, n) - 1]; v = mistura(a[1], b[1], (v - a[0]) / (b[0] - a[0])); } // a Farmácia e a Electrocaniço ficam mais tempo à vista
            const passou = Math.abs(v - rolado);
            if (passou > .0005) { const resto = Math.max(0, 1 - passou * 4); aMao *= resto; querGiro *= resto; lupaAlvo = 1 + (lupaAlvo - 1) * resto; }
            rolado = v;
        },
        vizinha(lado) { // a lona a seguir, para um lado ou para o outro
            const aqui = rondaAlvo(), o = lado > 0 ? PAINEIS.find(q => q.v > aqui + .004) : PAINEIS.filter(q => q.v < aqui - .004).pop();
            querGiro = 0;
            irPara(o ? o.v : lado > 0 ? 1 : 0);
        },
        campo(sim) { sim = sim ? 1 : 0; if (sim === DP.quer) return; if (sim && DP.k < .02) { DP.a = DP.aQ = Math.PI / 2; DP.em = performance.now(); } DP.quer = sim; DP.roda = true; DP.em = DP.em || performance.now(); lupaAlvo = 1; sujo = true; avisarCampo(); },
        bar: (sim, sitio) => salaAcesa === 3 ? entrarBar(sim, sitio) : entrarSala(sim, sitio), dentro: () => salaAcesa === 3 ? 3 : SITIOS[salaAcesa] ? SITIOS[salaAcesa].length : 0, // de fora para dentro e de volta: 0 entrada, 1 balcão, 2 fundo da sala
        parar(sim) { if (DP.quer) { DP.roda = !sim; sujo = true; avisarCampo(); return; } const D = vistaFut === 10 && fut > .5 ? DA : DD(); D.roda = !sim; sujo = true; avisar360(); },
        andarTN(v) { DA.andaQ = limita(v, 0, 1); sujo = true; },
        portao() { TN.abreT = 0; sujo = true; }, // abre o portão do acesso novo, uma vez
        acesso(i) { if (i >= 0) TN.abreT = 0; if (i === DA.sel) return; DA.sel = i; DA.andaQ = 0; DA.desde = performance.now(); DA.roda = true; if (i === 1 && !reduzido) { FUT.de.copy(AV[1][0]); FUT.para.copy(AV[1][1]); } /* começa logo em frente ao logótipo, sem atravessar o estádio */ if (i >= 0) { DA.a = DA.aQ = AP[i][1]; trocaEm = Math.min(trocaEm, performance.now() - 24000); } querGiro = giro = 0; sujo = true; avisar360(); }, // 0 Topo Poente, 1 Sector Norte, -1 a obra
        ampliar(f) { if (vistaFut === 10 && DA.sel === 1 && DA.k > .9) { DA.andaQ = limita((DA.andaQ || 0) + (f - 1) * .9, 0, 1); sujo = true; tela.dispatchEvent(new CustomEvent('andar', { detail: DA.andaQ })); return; }
            if (comDentro() && (rua > .5 || salaAcesa === 11 && bancSel < 3) && vistaFut !== 10) { const D = DD(), ir = (sim, k) => salaAcesa === 3 ? entrarBar(sim, k) : entrarSala(sim, k); if (!D.quer && f > 1) { D.zoom *= f; if (D.zoom > 1.3) return ir(true, salaAcesa === 3 ? 1 : salaAcesa === 11 ? bancSel : 0); return; } if (D.quer && f < 1 && lupaAlvo < 1.03) { D.zoom *= f; if (D.zoom < .75) return ir(false); return; } } lupaAlvo = limita(lupaAlvo * f, .65, 3.4); sujo = true; },
        tocar(x, y) { // toque numa lona: vai a ela e amplia; outro toque volta ao normal
            if (lupaAlvo > 1.15) { lupaAlvo = 1; sujo = true; return; }
            const r = tela.getBoundingClientRect(), P = new THREE.Vector3();
            let melhor = null, dist = 1e9;
            PAINEIS.forEach(o => { P.set(o.x, .75, o.z).project(camara); if (P.z > 1) return; const d = Math.abs((P.x + 1) / 2 * r.width + r.left - x), dy = Math.abs((1 - P.y) / 2 * r.height + r.top - y); if (d < dist && d < o.w * .6 / larguraVista() * r.width && dy < r.height * .16) { dist = d; melhor = o; } });
            if (!melhor) return;
            irPara(melhor.v, .4);
            lupaAlvo = limita(larguraVista() * lupa * .86 / melhor.w, 1.3, 3.4);
        },
        paragem(x, y, dedo) { // que paragem de autocarro está debaixo do rato ou do dedo, se nada a tapar
            const r = tela.getBoundingClientRect(), P = new THREE.Vector3(), em = v => { P.copy(v).project(camara); return P.z > 1 ? null : [(P.x + 1) / 2 * r.width + r.left, (1 - P.y) / 2 * r.height + r.top]; }; let melhor = null, dist = 1e9;
            PARAGENS.forEach((o, n) => { const a = em(o.placa), b = em(o.pe), D = camara.position.distanceTo(o.placa); if (!a || !b || D > 130) return; const L = Math.max(b[1] - a[1], 1), f = Math.max(dedo ? 24 : 13, L * .16), d = Math.abs(x - a[0]); if (d > f || y < a[1] - f || y > Math.max(b[1], a[1] + f) || d >= dist) return;
                const t = performance.now(), chave = camara.position.toArray().map(v => v.toFixed(1)).join(); if (!o.vista || o.vista.chave !== chave || t - o.vista.t > 1500) { const raio = new THREE.Raycaster(camara.position, o.placa.clone().sub(camara.position).normalize(), camara.near, Math.max(camara.near + .01, D - .8)), alvos = []; cena.traverseVisible(q => { if (q.isMesh && !q.isInstancedMesh && !q.material.transparent && !q.material.alphaTest && !q.material.isShaderMaterial && q.geometry.attributes.position) alvos.push(q); }); o.vista = { t, chave, livre: !raio.intersectObjects(alvos, false).length }; }
                if (o.vista.livre) { dist = d; melhor = { n, x: a[0], y: a[1] - L * .08 }; } });
            return melhor;
        },
        placa(x, y) { // que placa da parede do parque está debaixo do rato
            if (camara.position.x > -67) return null;
            const r = tela.getBoundingClientRect(), P = new THREE.Vector3(), aberta = [tampaF, tampaB];
            for (const [n, py, pz, w, h] of [[0, BAIXO + 1.55, 11.05, .86, 1.22], [1, BIL.y + 1.6, -22.12, .88, .88]]) {
                if (!aberta[n].visible || aberta[n].position.y < -.2) continue;
                const X = empurra(-63.02), q = [[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([a, b]) => { P.set(X, py + b * h / 2, empurraZ(X, pz + a * w / 2)).project(camara); return [(P.x + 1) / 2 * r.width + r.left, (1 - P.y) / 2 * r.height + r.top, P.z]; });
                if (q.some(v => v[2] > 1)) continue;
                const X1 = Math.min(...q.map(v => v[0])), X2 = Math.max(...q.map(v => v[0])), Y1 = Math.min(...q.map(v => v[1])), Y2 = Math.max(...q.map(v => v[1])), f = Math.max(4, (26 - (X2 - X1)) / 2);
                if (X2 - X1 > 5 && x > X1 - f && x < X2 + f && y > Y1 - f && y < Y2 + f) return { n, x: (X1 + X2) / 2, y: Y1 };
            }
            return null;
        },
        bancada(i) { bancSel = i; if (salaAcesa === 11 && DI.quer) { if (i < 3) entrarSala(true, i); else entrarSala(false); } sujo = true; }, // 0 Topo Poente, 1 Central, 2 Sector Norte, 3 todas
        sala(i) { if (i !== salaAcesa) { salaEm = performance.now(); DB.quer = DB.k = DI.quer = DI.k = 0; DB.em = DI.em = salaEm; salaAcesa = i; lupaAlvo = 1; avisar360(); } salaAcesa = i; sujo = true; },
        futuro(i) { pausaP = null; lupaAlvo = 1; querFut = i < 0 ? 0 : 1; if (i > 1 && !(i === 9 && vistaFut === 9 && fut > .03)) trocaEm = performance.now(); DA.sel = -1; avisar360(); if (i >= 0) { if (fut < .03) { FUT.de.copy(FUTUROS[i][0]); FUT.para.copy(FUTUROS[i][1]); } vistaFut = i; } querGiro = 0; sujo = true; }, // -1 volta ao passeio
        led(sim) { querLed = sim ? 1 : 0; },
        dentroNoTour(sim) { PASSOS[11] = sim ? PASSO11 : { ...PASSOS[12] }; sujo = true; }, // sem o botão, das cabines vai-se direto ao relvado
        entrada(sim, p0) { sim = sim ? 1 : 0; if (sim === ENT.quer) return; if (sim) { ENT.desde = performance.now(); ENT.t = 0; ENT.p0 = p0 ?? alvo; ENT.a = ENT.aQ = .86; ENT.roda = false; } ENT.quer = sim; lupaAlvo = 1; sujo = true; tela.dispatchEvent(new CustomEvent('entrada', { detail: { sim: !!sim } })); },
        rodar(r) { r /= Math.max(1, lupa); if (ENT.quer) { ENT.aQ -= r; ENT.roda = false; sujo = true; return; } if (DP.quer && estado.muro > .5) { DP.aQ += r; if (DP.roda) { DP.roda = false; avisarCampo(); } sujo = true; return; } const D = comDentro() && DD().quer && estado.salas > .5 && fut < .5 ? DD() : vistaFut === 10 && DA.sel >= 0 && fut > .5 ? DA : null; if (D) { D.aQ -= r; if (D.roda) { D.roda = false; if (D === DA) D.desde = Math.min(D.desde, performance.now() - 5200); avisar360(); } sujo = true; return; } const L = alvo > 3.6 && alvo < 4.4 ? Math.PI : alvo > 8.6 && alvo < 9.4 ? Math.PI / 2 : 1.1; querGiro = limita(querGiro + r, -L, L); sujo = true; },
        rato(x, y) { ratoX = x; ratoY = y; sujo = true; },
        imersivo: () => !!(comDentro() && DD().quer), // dentro de uma divisão: a página não anda
        inclinar(d) { if (!(comDentro() && DD().quer)) return false; const D = DD(); D.inc = limita((D.inc || 0) + d / Math.max(1, lupa), -.9, .9); sujo = true; return true; }, // olhar para cima e para baixo
        andar(sim) { if (sim && !vivo) { vivo = true; ultimo = performance.now(); requestAnimationFrame(ciclo); } else if (!sim) vivo = false; },
        fotografar(p, extra = {}) { passo = alvo = p; if ('porta' in extra) porta = querPorta = extra.porta; if ('ronda' in extra) { ronda = extra.ronda; aMao = ronda - rolado; lupa = lupaAlvo = extra.lupa || 1; } abertura = 1; if ('led' in extra) modoLed = querLed = extra.led; if ('sala' in extra) { salaAcesa = extra.sala; for (let i = 0; i < 40; i++) aplicar(1200); } medir(); desenhar(1200); } // para testes
    };
}
