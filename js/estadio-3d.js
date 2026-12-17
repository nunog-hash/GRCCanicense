/* =========================================================
   MAQUETE 3D DO ESTÁDIO (usada por js/estadio.js)
   ---------------------------------------------------------
   Planta medida na fotografia aérea: campo, três corpos de cobertura,
   edifício atrás da baliza sul, estrada ER205 por trás da bancada.
   A posição das salas por baixo da bancada é ilustrativa.

   const estadio = criarEstadio(canvas, { etiquetas, reduzido });
   estadio.ir(passo)      0 a 8, com casas decimais: é o scroll que manda
   estadio.sala(i)        acende uma sala (-1 = nenhuma)
   estadio.led(true)      true = LED novo, false = iluminação antiga
   Medidas em metros. x = comprimento do campo (norte positivo), z = largura, bancada (poente) em z negativo.
   ========================================================= */
import * as THREE from './three-0.170.0/three.module.min.js';

const AZUL = 0x1d4f9c, BRANCO = 0xe9edf3, COBERTURA = 0x1f78c4, BETAO = 0xa7a49d;
const mistura = (a, b, t) => a + (b - a) * t;
const suave = t => t * t * (3 - 2 * t);
const limita = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const degrau = (a, b, v) => suave(limita((v - a) / (b - a)));
const acaso = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); // sempre igual

/* cada passo do scroll: câmara e estado do estádio.
   dia 0 = noite, 1 = dia | bancada e cobertura = metros que sobem | camadas = relvado aberto */
const PASSOS = [
    { de: [47, 12.5, 29], para: [-8, 5.5, -16], dia: 0, led: 1, jogo: 1 },                              // entrada
    { de: [-9, 168, -6], para: [0, 0, -7], dia: 1, led: 0, jogo: 1 },                                  // visto do céu, norte para cima
    { de: [76, 56, 92], para: [-20, -2, -12], dia: 1, led: 0, jogo: 1 },                               // entre a serra e o mar
    { de: [31, 7, -14], para: [-9, 5, -42], dia: 1, led: 0 },                                          // bancada
    { de: [-18, 12.2, -33], para: [12, 7.6, -46], dia: .62, led: .25, socios: 1 },                     // sócios
    { de: [9, 13.2, -32.5], para: [0, 10.6, -50], dia: .4, led: .6, cabine: 1 },                       // som e média
    { de: [4, 25, -14], para: [1, 1, -41.5], dia: .6, led: .4, bancada: 19, cobertura: 9, salas: 1 },   // por dentro
    { de: [92, 38, 66], para: [4, 8, -4], dia: .72, led: .1, camadas: 1 },                             // debaixo do relvado
    { de: [-38, 7, 29], para: [8, 9.5, -22], dia: 0, led: 1, jogo: 1 }                                 // luzes
];
const CAMPOS = ['dia', 'led', 'socios', 'cabine', 'bancada', 'cobertura', 'salas', 'camadas', 'jogo'];

export function criarEstadio(tela, { etiquetas = [], reduzido = false } = {}) {
    const movel = matchMedia('(max-width: 767.98px)').matches;
    const desenhador = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' });
    desenhador.toneMapping = THREE.ACESFilmicToneMapping;
    desenhador.shadowMap.enabled = true;
    desenhador.shadowMap.type = THREE.PCFSoftShadowMap;
    desenhador.shadowMap.autoUpdate = false; // só se refaz quando alguma coisa muda de sítio

    const cena = new THREE.Scene();
    cena.fog = new THREE.Fog(0x0b1230, 160, 900);
    const camara = new THREE.PerspectiveCamera(38, 1, .5, 2600);
    const mat = (cor, mais = {}) => new THREE.MeshStandardMaterial({ color: cor, roughness: .85, metalness: 0, ...mais });
    const caixa = (w, h, d, m, x = 0, y = 0, z = 0) => {
        const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        o.position.set(x, y, z);
        o.castShadow = o.receiveShadow = true;
        return o;
    };
    const tubo = (r, h, m, x, y, z) => {
        const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), m);
        o.position.set(x, y, z);
        o.castShadow = true;
        return o;
    };
    // muitas cópias da mesma peça num só desenho. itens: [x, y, z, escala|[sx,sy,sz], cor, rotaçãoY, rotaçãoX, rotaçãoZ]
    const repetir = (geo, material, itens) => {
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
    sol.shadow.mapSize.setScalar(movel ? 1024 : 2048);
    Object.assign(sol.shadow.camera, { left: -78, right: 78, top: 72, bottom: -72, near: 10, far: 300 });
    sol.shadow.bias = -.0006;
    sol.shadow.normalBias = .06;
    cena.add(ambiente, sol);

    /* ---------- estrada, encosta e mar ---------- */
    // eixo da ER205, medido na fotografia aérea: [x, z]
    const ESTRADA = [[230, -2], [160, -16], [101, -41], [79, -50], [64, -56], [41, -63], [26, -66.3], [0, -68.7], [-18, -65.7], [-36, -59.6], [-54, -49.3], [-76, -41], [-95, -38], [-125, -38], [-170, -46], [-230, -70]];
    const alturaEstrada = x => 5.5 * degrau(-84, -10, x) + 5 * degrau(40, 200, x) - 26 * degrau(-100, -240, x);
    const curva = new THREE.CatmullRomCurve3(ESTRADA.map(([x, z]) => new THREE.Vector3(x, alturaEstrada(x), z)));
    const eixoEstrada = curva.getSpacedPoints(220);
    const ate = (x, z) => { // distância à estrada, e de que lado
        let d = 1e9, q = null;
        for (const e of eixoEstrada) { const k = (e.x - x) ** 2 + (e.z - z) ** 2; if (k < d) { d = k; q = e; } }
        return [Math.sqrt(d), q, z < q.z];
    };
    const ruido = (x, z) => Math.sin(x * .071 + z * .037) * .5 + Math.sin(x * .023 - z * .081 + 2) * .5;
    const PLANO = { x1: -84, x2: 53, z1: -54, z2: 36 }; // recinto: campo, bancada, edifício e estacionamento
    function altura(x, z) {
        const fx = Math.max(PLANO.x1 - x, 0, x - PLANO.x2), fz = Math.max(PLANO.z1 - z, 0, z - PLANO.z2), fora = Math.hypot(fx, fz);
        const [d, q, poente] = ate(x, z);
        let v;
        if (poente) { // campo de terra vermelha, em socalcos, acima da estrada
            const t = Math.max(0, d - 5) * .3 * degrau(-170, 40, x) + Math.max(0, d - 5) * .06;
            v = q.y + Math.floor(t / 4) * 4 + degrau(.5, 1, (t % 4) / 4) * 4 + ruido(x, z) * 1.6 * limita((d - 5) / 12);
        } else {
            const nasce = Math.max(0, z - PLANO.z2), norte = Math.max(0, x - PLANO.x2), sul = Math.max(0, PLANO.x1 - x);
            v = Math.min(34, nasce * .34) * (.3 + .7 * degrau(-110, 20, x)) + Math.min(24, norte * .24) - sul * .42 + ruido(x, z) * 2 * limita(fora / 16);
            v = mistura(q.y, v, degrau(4.5, 13, d)); // talude até à estrada
        }
        v -= 90 * degrau(-150, -285, x); // a encosta mergulha no mar
        return mistura(poente ? v : 0, v, limita(fora / 4));
    }
    const SEG = movel ? 130 : 190;
    const chao = new THREE.PlaneGeometry(620, 520, SEG, SEG).rotateX(-Math.PI / 2);
    const pos = chao.attributes.position, cores = [], cor = new THREE.Color(), outra = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), y = altura(x, z);
        pos.setY(i, y - .12);
        const [d, , poente] = ate(x, z);
        const recinto = x > PLANO.x1 && x < PLANO.x2 && z > PLANO.z1 && z < PLANO.z2;
        const verde = poente ? limita(ruido(x * 1.7, z * 1.3) * .5 - .05 + degrau(60, 150, x) * .5) : limita(.72 + ruido(x * 1.7, z * 1.3) * .5 - (x > 52 && z < 20 ? .3 : 0));
        if (recinto) cor.set(x < -64 ? 0x55565a : 0x8b847c); // alcatrão do estacionamento, betão à volta do campo
        else cor.set(0x7b5748).lerp(outra.set(0x4d5f38), d < 8 && !poente ? .8 : verde).offsetHSL(0, 0, (acaso() - .5) * .035);
        cores.push(cor.r, cor.g, cor.b);
    }
    chao.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
    chao.computeVertexNormals();
    const terreno = new THREE.Mesh(chao, mat(0xffffff, { vertexColors: true, flatShading: true, roughness: 1 }));
    terreno.receiveShadow = true;
    cena.add(terreno);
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
    const alcatrao = mat(0x46484f, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    cena.add(fita(curva.getSpacedPoints(300), 8, alcatrao, .35));
    const acesso = new THREE.CatmullRomCurve3([[-99, -36], [-92, -24], [-86, -16], [-77, -13]].map(([x, z]) => new THREE.Vector3(x, Math.max(altura(x, z), alturaEstrada(x) * .5), z)));
    cena.add(fita(acesso.getSpacedPoints(30), 6, alcatrao, .3));
    const tracos = [];
    for (let i = 4; i < 296; i += 4) { const t = i / 300, q = curva.getPointAt(t), g = curva.getTangentAt(t); tracos.push([q.x, q.y + .42, q.z, [2.6, .04, .22], 0xf4f4f4, -Math.atan2(g.z, g.x)]); }
    const riscos = repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff), tracos);
    riscos.castShadow = false;
    cena.add(riscos);
    const CORES_CARRO = [0xf2f4f7, 0x2b3550, 0xb9c0cb, 0xc21d27, 0xe9ebef, 0x8fb4d6], parados = [], vidros = [];
    [[-67, -11, 0], [-67, -6, 0], [-67, 4, 0], [-67, 9, 0], [-75, 2, 0], [-75, 6, 0], [-75, 10, 0], [-72, -13, 1.57], [-78, -10, 1.57]].forEach(([x, z, r], i) => { parados.push([x, .75, z, [4.3, .9, 1.8], CORES_CARRO[i % 6], r]); vidros.push([x, 1.4, z, [2.3, .6, 1.6], 0x2a3346, r]); });
    cena.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .35 }), parados), repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .2 }), vidros));
    const CARROS = [0, 1, 2, 3].map(i => {
        const g = new THREE.Group(), farol = new THREE.MeshBasicMaterial({ color: 0xfff3cf });
        g.add(caixa(4.3, .9, 1.8, mat(CORES_CARRO[i], { roughness: .35 }), 0, .75, 0), caixa(2.3, .6, 1.6, mat(0x2a3346, { roughness: .2 }), -.2, 1.4, 0));
        [-.6, .6].forEach(z => { const f = new THREE.Mesh(new THREE.BoxGeometry(.1, .22, .4), farol), t = new THREE.Mesh(new THREE.BoxGeometry(.1, .2, .4), new THREE.MeshBasicMaterial({ color: 0xff2a1c })); f.position.set(2.16, .8, z); t.position.set(-2.16, .8, z); g.add(f, t); });
        g.traverse(o => { o.castShadow = false; });
        cena.add(g);
        return { g, t: i * .27, v: (i % 2 ? -1 : 1) * (.0000115 + i * .000001) };
    });

    const copas = [], troncos = [], pinheiros = [];
    const QUANTAS = movel ? 900 : 1700;
    for (let i = 0; i < QUANTAS; i++) {
        // mata fechada a nascente e a norte, como na fotografia; poucas árvores na terra vermelha
        const perto = i < QUANTAS * .62, x = perto ? -70 + acaso() * 190 : -260 + acaso() * 520, z = perto ? -56 + acaso() * 150 : -200 + acaso() * 400;
        if (x > PLANO.x1 - 3 && x < PLANO.x2 + 5 && z > PLANO.z1 - 1 && z < PLANO.z2 + 4) continue;
        const [d, , poente] = ate(x, z);
        if (d < 7 || (poente && acaso() < .93) || (x > 54 && z > 36 && z < 70 && Math.abs(z - 50 - (x - 70) * -.5) < 5)) continue;
        const y = altura(x, z);
        if (y < -38) continue;
        const s = 1.5 + acaso() * 2.4, tom = [0x35552c, 0x41642f, 0x2c4a2b, 0x55713a][i % 4];
        if (i % 7) copas.push([x, y + s * .7, z, [s * 1.2, s, s * 1.2], tom, acaso() * 6]);
        else { pinheiros.push([x, y + s * 2.3, z, [s * .8, s * 1.7, s * .8], 0x2f4e30, acaso() * 6]); troncos.push([x, y + s * .5, z, [1, s * 1.2, 1]]); }
    }
    const arvores = new THREE.Group();
    cena.add(arvores);
    arvores.add(repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { flatShading: true }), copas),
        repetir(new THREE.ConeGeometry(1, 2, 6), mat(0xffffff, { flatShading: true }), pinheiros),
        repetir(new THREE.CylinderGeometry(.16, .22, 1, 5), mat(0x57402e), troncos));

    /* ---------- relvado e camadas por baixo ---------- */
    const relva = pintar(2048, 1339, (c, w, h) => {
        for (let i = 0; i < 14; i++) { c.fillStyle = i % 2 ? '#456b3c' : '#507846'; c.fillRect(i * w / 14, 0, w / 14 + 1, h); }
        for (let i = 0; i < 26000; i++) { c.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,20,0'},.045)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 5); }
        const e = w / 104, X = m => w / 2 + m * e, Y = m => h / 2 + m * e;
        c.strokeStyle = c.fillStyle = 'rgba(255,255,255,.92)';
        c.lineWidth = .16 * e;
        const r = (x, y, a, b) => c.strokeRect(X(x), Y(y), a * e, b * e);
        const arco = (x, y, raio, a, b) => { c.beginPath(); c.arc(X(x), Y(y), raio * e, a, b); c.stroke(); };
        r(-50, -32, 100, 64);
        c.beginPath(); c.moveTo(X(0), Y(-32)); c.lineTo(X(0), Y(32)); c.stroke();
        arco(0, 0, 9.15, 0, 7);
        [-1, 1].forEach(s => {
            r(s < 0 ? -50 : 33.5, -20.15, 16.5, 40.3);
            r(s < 0 ? -50 : 44.5, -9.16, 5.5, 18.32);
            const a = Math.acos(5.5 / 9.15);
            arco(s * 39, 0, 9.15, (s < 0 ? 0 : Math.PI) - a, (s < 0 ? 0 : Math.PI) + a);
            c.beginPath(); c.arc(X(s * 39), Y(0), .25 * e, 0, 7); c.fill();
            [-1, 1].forEach(t => arco(s * 50, t * 32, 1, Math.atan2(-t, -s) - Math.PI / 4, Math.atan2(-t, -s) + Math.PI / 4));
        });
        c.beginPath(); c.arc(X(0), Y(0), .25 * e, 0, 7); c.fill();
    });
    const camadas = new THREE.Group();
    const placa = (m, alto) => { const o = new THREE.Mesh(new THREE.BoxGeometry(104, alto, 68), m); o.receiveShadow = o.castShadow = true; return o; };
    const beira = mat(0x2f5c2e);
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
        const x = s * 50;
        balizas.add(tubo(.07, 2.44, ferro, x, 1.22, -3.66), tubo(.07, 2.44, ferro, x, 1.22, 3.66));
        const t = tubo(.07, 7.32, ferro, x, 2.44, 0);
        t.rotation.x = Math.PI / 2;
        balizas.add(t);
        for (let i = 0; i <= 18; i++) { const z = -3.66 + i * 7.32 / 18; redes.push(x, 2.44, z, x + s * .9, 2.44, z, x + s * .9, 2.44, z, x + s * 2, 0, z); }
        for (let i = 0; i <= 6; i++) { const k = i / 6; redes.push(x + s * mistura(.9, 2, k), 2.44 * (1 - k), -3.66, x + s * mistura(.9, 2, k), 2.44 * (1 - k), 3.66); }
    });
    balizas.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(redes, 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .35 })));
    balizas.position.y = .25;
    sintetico.add(balizas);

    /* ---------- jogo a decorrer ---------- */
    const jogo = new THREE.Group(), EQUIPA = 11, camisolas = [];
    const TATICA = [[-47, 0], [-34, -20], [-37, -7], [-37, 7], [-34, 20], [-20, -13], [-23, 0], [-20, 13], [-4, -19], [-2, 1], [-4, 18]];
    for (let i = 0; i < EQUIPA * 2; i++) camisolas.push([0, 0, 0, 1, i === 0 ? 0x35b04a : i === EQUIPA ? 0xf3d02f : i < EQUIPA ? 0x1d4fb0 : 0xf28a1d]);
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

    /* ---------- bancada: três corpos, o do meio mais fundo e com segundo patamar ---------- */
    const FRENTE = -36.8, betao = mat(BETAO), bancada = new THREE.Group(), cobertura = new THREE.Group();
    const X1 = -43, X2 = 44, COMP = X2 - X1, MEIO1 = -20.4, MEIO2 = 22;
    const FILAS = [], perfil = alto => {
        const f = new THREE.Shape();
        let u = 0, v = 1.2;
        f.moveTo(0, 0);
        f.lineTo(0, v);
        for (let i = 0; i < 8; i++) { if (alto) FILAS.push([u + .42, v, 0]); u += .8; f.lineTo(u, v); v += .42; f.lineTo(u, v); }
        if (alto) {
            u += 1.6; f.lineTo(u, v); v += 1.5; f.lineTo(u, v);
            for (let i = 0; i < 6; i++) { FILAS.push([u + .42, v, 1]); u += .78; f.lineTo(u, v); v += .46; f.lineTo(u, v); }
            u += 2.5;
        } else u += 2.6;
        f.lineTo(u, v);
        f.lineTo(u, 0);
        return [f, u, v];
    };
    const [perfilMeio, FUNDO, TOPO] = perfil(true), [perfilPonta, FUNDO2, TOPO2] = perfil(false);
    [[perfilMeio, MEIO1, MEIO2], [perfilPonta, X1, MEIO1], [perfilPonta, MEIO2, X2]].forEach(([f, a, b]) => {
        const corpo = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: b - a, bevelEnabled: false }), betao);
        corpo.rotation.y = Math.PI / 2; // perfil para trás, comprimento em x
        corpo.position.set(a, 0, FRENTE);
        corpo.castShadow = corpo.receiveShadow = true;
        bancada.add(corpo);
    });
    bancada.add(caixa(8.5, 1.2, 8, mat(0xc9ad86), X1 - 4.4, .6, FRENTE - 4)); // terraço do topo sul

    // cadeiras: azuis nas pontas e brancas ao meio, como nas fotografias. O patamar de cima é o dos sócios
    const assento = new THREE.BoxGeometry(.42, .1, .42), costas = new THREE.BoxGeometry(.42, .42, .07);
    const lugares = { 0: [], 1: [] }, costasDe = { 0: [], 1: [] }, ESCADAS = [X1 + .7, -31.7, MEIO1, -6.3, 7.9, MEIO2, 33, X2 - .7];
    FILAS.forEach(([d, y, patamar]) => {
        for (let x = X1 + 1.3; x < X2 - 1; x += patamar ? .46 : .56) {
            if (ESCADAS.some(e => Math.abs(e - x) < .75) || (patamar && (x < MEIO1 + .5 || x > MEIO2 - .5))) continue;
            const c = patamar ? (Math.abs(x - .8) < 7 ? BRANCO : AZUL) : x > MEIO1 && x < MEIO2 ? BRANCO : AZUL;
            lugares[patamar].push([x, y + .4, FRENTE - d, 1, c]);
            costasDe[patamar].push([x, y + .62, FRENTE - d - .2, 1, c]);
        }
    });
    const plastico = mat(0xffffff, { roughness: .55 }), plasticoSocios = mat(0xffffff, { roughness: .5, emissive: 0x2aa6ee, emissiveIntensity: 0 });
    [0, 1].forEach(p => bancada.add(repetir(assento, p ? plasticoSocios : plastico, lugares[p]), repetir(costas, p ? plasticoSocios : plastico, costasDe[p])));
    const degraus = [];
    ESCADAS.forEach(x => FILAS.forEach(([d, y, p]) => { if (!p || (x > MEIO1 + 1 && x < MEIO2 - 1)) degraus.push([x, y + .12, FRENTE - d + .1, [1.2, .22, .4], 0xc9c6bf]); }));
    bancada.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff), degraus));
    const varas = [], NIVEL = TOPO - 6 * .46; // varandins brancos
    for (let x = X1; x <= X2; x += 2) { varas.push([x, 1.7, FRENTE + .05]); if (x > MEIO1 && x < MEIO2) varas.push([x, NIVEL + .5, FRENTE - 7.9]); }
    bancada.add(repetir(new THREE.CylinderGeometry(.035, .035, 1, 5), ferro, varas));
    [2.2, 1.75].forEach(y => bancada.add(caixa(COMP, .06, .06, ferro, (X1 + X2) / 2, y, FRENTE + .05)));
    [NIVEL + 1, NIVEL + .5].forEach(y => bancada.add(caixa(MEIO2 - MEIO1, .06, .06, ferro, .8, y, FRENTE - 7.9)));
    const fundoParede = mat(0xd9d6cf);
    bancada.add(caixa(MEIO2 - MEIO1, 3.4, .3, fundoParede, .8, TOPO + 1.7, FRENTE - FUNDO + .15),
        caixa(MEIO1 - X1, 3, .3, fundoParede, (X1 + MEIO1) / 2, TOPO2 + 1.5, FRENTE - FUNDO2 + .15), caixa(X2 - MEIO2, 3, .3, fundoParede, (X2 + MEIO2) / 2, TOPO2 + 1.5, FRENTE - FUNDO2 + .15));

    // cabine de som e dos média, ao centro do patamar superior
    const cabine = new THREE.Group(), vidro = mat(0x9fd6f5, { roughness: .15, metalness: .2, emissive: 0xffe2ad, emissiveIntensity: .15 }), zc = FRENTE - FUNDO;
    cabine.add(caixa(13, 2.5, 2.1, mat(0xf2f3f5), .8, TOPO + 1.25, zc + 1.3), caixa(12.2, 1.2, .12, vidro, .8, TOPO + 1.5, zc + 2.4));
    for (let i = -3; i <= 3; i++) cabine.add(caixa(.12, 1.25, .16, mat(0x2a3766), .8 + i * 2.03, TOPO + 1.5, zc + 2.43));
    cabine.add(caixa(13.4, .22, 2.7, mat(0x24386f), .8, TOPO + 2.6, zc + 1.4));
    bancada.add(cabine);

    // coberturas azuis: [início, fim, frente, trás, altura], medidas na fotografia aérea
    const chapa = mat(COBERTURA, { roughness: .6, side: THREE.DoubleSide, emissive: 0x16476f, emissiveIntensity: .45 }), clara = mat(0x52a3df, { roughness: .6 }), beiral = mat(0x1763ab);
    [[MEIO1, MEIO2, -39.2, -52.6, TOPO + 4], [X1 + .5, MEIO1 - .2, -36.9, -46.6, TOPO2 + 3.6], [MEIO2 + .2, X2 - .2, -36.9, -46.8, TOPO2 + 3.6]].forEach(([a, b, z1, z2, y]) => {
        const g = new THREE.Group(), w = b - a, f = z1 - z2, n = Math.round(w / 7);
        g.add(caixa(w, .24, f, chapa), caixa(w, .62, .16, beiral, 0, .1, f / 2), caixa(w, .05, f * .3, clara, 0, .15, 0));
        for (let i = 0; i <= n; i++) g.add(caixa(.16, .3, f - .6, ferro, -w / 2 + i * w / n, .28, 0)); // nervuras brancas por cima
        g.position.set((a + b) / 2, y, (z1 + z2) / 2);
        g.rotation.x = -.07;
        cobertura.add(g);
        for (let i = 0; i <= n; i += 1) cobertura.add(tubo(.14, y - .4, ferro, mistura(a + .3, b - .3, i / n), y / 2, z2 + 1.1));
    });
    bancada.add(cobertura);
    cena.add(bancada);

    /* ---------- as salas, por baixo da bancada ---------- */
    const salas = new THREE.Group(), SALAS = [];
    const NOMES = ['cabine', 'cabine', 'cabine', 'cabine', 'cabine', 'cabine', 'rouparia', 'enfermaria', 'snack', 'museu', 'secretaria'];
    const LARGO = COMP / NOMES.length, FUNDURA = 8, meio = FRENTE - 5.2;
    const madeira = mat(0xb98a57), parede = mat(0xeef1f6), tecidoAzul = mat(0x1d4f9c), branco = mat(0xffffff), escuro = mat(0x25305c), vermelho = mat(0xc21d27), ouro = mat(0xe2b23c, { metalness: .6, roughness: .3 });
    NOMES.forEach((tipo, i) => {
        const g = new THREE.Group(), x = X1 + (i + .5) * LARGO, w = LARGO - .25;
        const piso = new THREE.MeshStandardMaterial({ color: { cabine: 0x5b8fc7, rouparia: 0xc9b18c, enfermaria: 0xe6eef0, snack: 0xd99a5b, museu: 0x8f2b33, secretaria: 0x8aa0b8 }[tipo], roughness: .7, emissive: 0xffe6b5, emissiveIntensity: 0 });
        const p = (a, b, c, m, px, py, pz) => g.add(caixa(a, b, c, m, px, py, pz));
        p(w, .2, FUNDURA, piso, 0, .1, 0);
        p(.18, 2.7, FUNDURA, parede, -w / 2, 1.35, 0);
        p(.18, 2.7, FUNDURA, parede, w / 2, 1.35, 0);
        p(w, 2.7, .18, parede, 0, 1.35, -FUNDURA / 2);
        p(w * .32, 2.7, .18, parede, -w * .34, 1.35, FUNDURA / 2);
        p(w * .32, 2.7, .18, parede, w * .34, 1.35, FUNDURA / 2);
        const L = w / 2, F = FUNDURA / 2;
        if (tipo === 'cabine') {
            [-1, 1].forEach(s => { p(.7, .12, 5, madeira, s * (L - .55), .75, .6); p(.1, .1, 5, escuro, s * (L - .16), 1.9, .6); });
            for (let k = 0; k < 5; k++) [-1, 1].forEach(s => p(.14, .95, .7, k % 2 ? tecidoAzul : branco, s * (L - .24), 1.4, -1.5 + k * 1.05));
            p(w - .6, 1.9, .1, mat(0xbfe3f2), 0, 1.15, -F + 1.3); // duches
        } else if (tipo === 'rouparia') {
            for (let k = 0; k < 3; k++) for (let n = 0; n < 5; n++) p(1, .45, 1.3, [tecidoAzul, branco, mat(0xf08a24)][(k + n) % 3], -L + .8, .5 + k * .75, -2.8 + n * 1.35);
            p(1.9, 1, 1.5, branco, 1.3, .7, -2.8); p(2, .9, 2.4, madeira, .9, .65, 1.6);
        } else if (tipo === 'enfermaria') {
            p(1.5, .75, 4, branco, -1.1, .6, -1); p(1.5, .2, .9, tecidoAzul, -1.1, 1.05, -2.4);
            p(1.6, .12, .5, vermelho, 1.3, 1.9, -F + .18); p(.5, 1.6, .12, vermelho, 1.3, 1.9, -F + .18); p(1.1, 1.6, 2, parede, L - .8, 1, 1.8);
        } else if (tipo === 'snack') {
            p(w - 1.6, 1.1, .9, madeira, -.4, .75, -2.6); p(w - 1.4, .12, 1.2, escuro, -.4, 1.35, -2.6);
            for (let k = 0; k < 3; k++) { g.add(tubo(.75, .1, branco, -1.9 + k * 1.9, .95, 1.4 + (k % 2) * 1.9), tubo(.1, .9, escuro, -1.9 + k * 1.9, .5, 1.4 + (k % 2) * 1.9)); }
        } else if (tipo === 'museu') {
            for (let k = 0; k < 4; k++) { const px = k % 2 ? 1.7 : -1.7, pz = k < 2 ? -2.6 : 1.2; p(1.2, 1, 1.2, branco, px, .7, pz); g.add(tubo(.32, .7, ouro, px, 1.6, pz), tubo(.14, .35, ouro, px, 1.3, pz)); }
            p(3.2, 1.5, .08, tecidoAzul, 0, 1.7, -F + .16);
        } else {
            p(3, .1, 1.5, madeira, -.6, 1, -1); p(.12, .9, 1.4, escuro, -2, .55, -1); p(.12, .9, 1.4, escuro, .8, .55, -1);
            p(1.2, .8, .08, escuro, -.6, 1.5, -1.3); p(.9, 1, .9, tecidoAzul, -.6, .7, .7); p(.8, 2, 3.5, parede, L - .6, 1.2, -1.8);
        }
        g.position.set(x, 0, meio);
        salas.add(g);
        SALAS.push({ piso, tipo, g });
    });
    salas.traverse(o => { if (o.isMesh) o.castShadow = false; });
    cena.add(salas);

    /* ---------- à volta ---------- */
    // edifício comprido atrás da baliza sul
    const casa = new THREE.Group();
    casa.add(caixa(7.6, 3.4, 59.4, mat(0xeceae4), -59, 1.7, 0), caixa(8.4, .35, 60.4, mat(0x6b6d72), -59, 3.55, 0), caixa(.3, .5, 60.4, mat(0x2a6fb5), -54.75, 3.3, 0));
    for (let i = 0; i < 15; i++) casa.add(caixa(.1, 1.1, 2, mat(0x33415f, { roughness: .3 }), -55.15, 1.9, -27 + i * 3.85), caixa(.1, 1.1, 1.6, mat(0x33415f, { roughness: .3 }), -62.85, 1.9, -27 + i * 3.85));
    casa.add(caixa(5, 2.6, 4.5, mat(0xd9d3c7), -83, 1.3, -20));
    // muros brancos e rede alta atrás das balizas
    casa.add(caixa(.25, 1.1, 68, ferro, 52.6, .55, 0), caixa(104, 1.1, .25, ferro, 0, .55, 35));
    const malha = [];
    for (let z = -32; z <= 32; z += 5.33) { casa.add(tubo(.08, 7, ferro, -53.6, 3.5, z), tubo(.08, 5, ferro, 52.9, 2.5, z)); }
    for (let z = -32; z <= 32; z += 1) malha.push(-53.6, 0, z, -53.6, 7, z);
    for (let y = 1; y <= 7; y++) malha.push(-53.6, y, -32, -53.6, y, 32);
    casa.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(malha, 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .13 })));
    const faixa = pintar(2048, 128, (c, w, h) => {
        c.fillStyle = '#f5f7fb'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#1D2756'; c.font = 'bold 84px Gilroy-Bold, Arial'; c.textBaseline = 'middle'; c.textAlign = 'center';
        for (let i = 0; i < 4; i++) c.fillText(i % 2 ? 'DESDE 1938' : 'GRC CANICENSE', (i + .5) * w / 4, h / 2 + 4);
    });
    const placar = (x, z, w, r) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, 1, .12), mat(0xffffff, { map: faixa })); o.position.set(x, .5, z); o.rotation.y = r; o.castShadow = true; return o; };
    casa.add(placar(52.3, 0, 60, -Math.PI / 2), placar(-25, 34.7, 48, Math.PI), placar(25, 34.7, 48, Math.PI));
    [-10, 10].forEach(x => { const b = caixa(7, .12, 1.9, mat(0x9fd0ee, { transparent: true, opacity: .75 }), x, 2, -34.4); casa.add(b, caixa(7, 1.9, .1, b.material, x, 1, -35.3), caixa(6.6, .4, .5, tecidoAzul, x, .5, -34.8)); });
    cena.add(casa);

    /* ---------- torres de iluminação ---------- */
    const LUZ_LED = new THREE.Color(0xf3f9ff), LUZ_ANTIGA = new THREE.Color(0xffc27a), luzAgora = LUZ_LED.clone();
    const halo = pintar(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const TORRES = [];
    [[-30.6, -34.6], [1.5, -34.6], [35.3, -34.6], [-32.2, 35.6], [2.2, 35.6], [22.7, 35.6]].forEach(([x, z]) => {
        const g = new THREE.Group(), s = Math.sign(-z), alto = 23;
        g.add(tubo(.2, alto, mat(0xd7dce4, { metalness: .4, roughness: .4 }), 0, alto / 2, 0));
        const cabeca = new THREE.Group(), led = new THREE.MeshBasicMaterial({ color: 0x222831, toneMapped: false });
        cabeca.add(caixa(4.2, 1.5, .25, escuro, 0, 0, -s * .16));
        for (let a = 0; a < 5; a++) for (let b = 0; b < 2; b++) { const q = new THREE.Mesh(new THREE.BoxGeometry(.66, .56, .12), led); q.position.set(-1.6 + a * .8, -.35 + b * .7, s * .04); cabeca.add(q); }
        cabeca.position.y = alto;
        cabeca.rotation.x = s * .5;
        const brilho = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false }));
        brilho.scale.setScalar(15);
        brilho.position.set(0, alto, s * .6);
        // feixe de luz: cone que se desfaz
        const alvo = new THREE.Vector3(0, 0, s * 24), dir = alvo.clone().sub(new THREE.Vector3(0, alto, 0)), comp = dir.length();
        const feixe = new THREE.Mesh(new THREE.CylinderGeometry(.9, 11, comp, 28, 1, true).translate(0, -comp / 2, 0), new THREE.ShaderMaterial({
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
        TORRES.push({ g, led, brilho, feixe, mancha });
    });
    const foco = new THREE.DirectionalLight(0xffffff, 0); // claridade geral das torres na bancada e nas pessoas
    foco.position.set(20, 60, 50);
    cena.add(foco);

    /* ---------- estado e desenho ---------- */
    const estado = {};
    let desvio = 0, par = false, passo = 0, alvo = 0, abertura = reduzido ? 1 : 0, salaAcesa = -1, modoLed = 1, querLed = 1, giro = 0, querGiro = 0, ratoX = 0, ratoY = 0, vivo = false, ultimo = 0, sujo = true;
    const deV = new THREE.Vector3(), paraV = new THREE.Vector3(), aux = new THREE.Vector3(), eixo = new THREE.Vector3(0, 1, 0);
    const NOITE = { cima: new THREE.Color(0x050919), baixo: new THREE.Color(0x1b2a5c), nevoa: new THREE.Color(0x111b40), mar: new THREE.Color(0x0d1f3f) };
    const DIA = { cima: new THREE.Color(0x3f86c9), baixo: new THREE.Color(0xcfe2ef), nevoa: new THREE.Color(0xcfe2ef), mar: new THREE.Color(0x2d78a8) };
    const TARDE = new THREE.Color(0xffa367);
    let alturaAntes = -1;

    function aplicar(agora) {
        const i = Math.min(PASSOS.length - 2, Math.floor(passo)), t = suave(limita(passo - i));
        const a = PASSOS[i], b = PASSOS[i + 1];
        CAMPOS.forEach(k => { estado[k] = mistura(a[k] || 0, b[k] || 0, t); });
        deV.fromArray(a.de).lerp(aux.fromArray(b.de), t);
        paraV.fromArray(a.para).lerp(aux.fromArray(b.para), t);
        const focoX = salaAcesa < 0 ? 0 : X1 + ([2.5, 6, 7, 8, 9, 10][salaAcesa] + .5) * LARGO;
        desvio += (focoX - desvio) * (reduzido ? 1 : .09);
        deV.x += desvio * estado.salas;
        paraV.x += desvio * estado.salas;
        deV.sub(paraV).applyAxisAngle(eixo, giro + ratoX * .05).add(paraV);
        deV.y += ratoY * 1.5;
        camara.position.copy(deV);
        camara.lookAt(paraV);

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
        const potencia = mistura(.42, 1, modoLed);
        let total = 0;
        TORRES.forEach((o, n) => {
            const ordem = [0, 3, 1, 4, 2, 5].indexOf(n), k = limita(abertura * 7.4 - ordem * 1.1);
            const pisca = k > 0 && k < 1 ? (Math.sin(k * 46) > -.2 ? k : k * .3) : k;
            const f = pisca * estado.led * potencia;
            total += f;
            o.led.color.set(0x262c38).lerp(aux2.copy(luzAgora).multiplyScalar(1.7), limita(f * 1.6));
            o.brilho.material.opacity = f * .95;
            o.brilho.material.color.copy(luzAgora);
            o.feixe.material.uniforms.forca.value = f * (1 - d * .85);
            o.mancha.material.opacity = f * .36 * (1 - d * .8) * (1 - estado.camadas);
            o.mancha.material.color.copy(luzAgora);
        });
        total /= TORRES.length;
        foco.intensity = total * 2.1 * (1 - d * .75);
        foco.color.copy(luzAgora);
        ambiente.intensity += total * .95 * (1 - d * .8);

        plasticoSocios.emissiveIntensity = estado.socios * .95;
        vidro.emissiveIntensity = .12 + estado.cabine * 1.5 + (1 - d) * .5;
        bancada.position.y = estado.bancada;
        cobertura.position.y = estado.cobertura;
        salas.visible = estado.bancada > .02;
        salas.scale.y = limita(estado.bancada / 5, .001); // crescem à medida que a bancada sobe
        SALAS.forEach((s, n) => {
            const acesa = salaAcesa < 0 ? .12 : s.tipo === TIPOS[salaAcesa] ? .3 : 0;
            s.piso.emissiveIntensity += (acesa * estado.salas - s.piso.emissiveIntensity) * (reduzido ? 1 : .2);
            const sobe = salaAcesa >= 0 && s.tipo === TIPOS[salaAcesa] ? 1.6 * estado.salas : 0;
            s.g.position.y += (sobe - s.g.position.y) * (reduzido ? 1 : .18);
        });

        const c = estado.camadas;
        sintetico.position.y = mistura(0, 25, c);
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
        if (jogo.visible) jogar(reduzido ? 4000 : agora);

        const forma = estado.bancada + estado.cobertura + c * 20;
        if (Math.abs(forma - alturaAntes) > .05) { desenhador.shadowMap.needsUpdate = true; alturaAntes = forma; }
    }
    const aux2 = new THREE.Color(), TIPOS = ['cabine', 'rouparia', 'enfermaria', 'snack', 'museu', 'secretaria'];
    const peca = new THREE.Object3D();
    const lugar = Array.from({ length: EQUIPA * 2 }, () => null);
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
        alvos.forEach((a, i) => { const l = lugar[i] || (lugar[i] = [...a]); l[0] += (a[0] - l[0]) * .07; l[1] += (a[1] - l[1]) * .07; l[0] = limita(l[0], -49.5, 49.5); l[1] = limita(l[1], -31.5, 31.5); anda(i); });
        peca.scale.setScalar(1);
        [corpos, pernas, cabecas, manchas].forEach(o => { o.instanceMatrix.needsUpdate = true; });
        CARROS.forEach(o => { const k = ((o.t + agora * o.v) % 1 + 1) % 1, q = curva.getPointAt(k), g = curva.getTangentAt(k), s = Math.sign(o.v); o.g.position.set(q.x - g.z * 2 * s, q.y + .3, q.z + g.x * 2 * s); o.g.rotation.y = -Math.atan2(g.z * s, g.x * s); });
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

    function medir() {
        const w = tela.clientWidth, h = tela.clientHeight;
        if (!w || !h) return;
        desenhador.setPixelRatio(Math.min(devicePixelRatio || 1, movel ? 1.75 : 2));
        desenhador.setSize(w, h, false);
        camara.aspect = w / h;
        const estreito = w / h < 1.1;
        camara.fov = estreito ? Math.min(66, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(19)) * Math.min(2, 1.25 / (w / h))))) : 38;
        // o texto fica à esquerda no computador e em baixo no telemóvel: a maquete chega-se para o outro lado
        if (estreito) camara.setViewOffset(w, h, 0, h * .17, w, h);
        else camara.setViewOffset(w, h, -w * .13, 0, w, h);
        camara.updateProjectionMatrix();
        sujo = true;
    }

    function desenhar(agora = performance.now()) {
        aplicar(agora);
        desenhador.render(cena, camara);
        porEtiquetas();
        sujo = false;
    }
    function ciclo(agora) {
        if (!vivo) return;
        requestAnimationFrame(ciclo);
        const dt = Math.min(60, agora - ultimo) / 16.7;
        ultimo = agora;
        const puxa = f => reduzido ? 1 : 1 - Math.pow(1 - f, dt);
        const antes = passo;
        passo += (alvo - passo) * puxa(.11);
        giro += (querGiro - giro) * puxa(.12);
        modoLed += (querLed - modoLed) * puxa(.09);
        if (abertura < 1) { abertura = Math.min(1, abertura + dt * 16.7 / 3400); sujo = true; }
        const mexe = Math.abs(alvo - antes) > .0004 || Math.abs(querGiro - giro) > .0005 || Math.abs(querLed - modoLed) > .003;
        const salasMexem = estado.salas > .02 && (Math.abs((salaAcesa < 0 ? 0 : X1 + ([2.5, 6, 7, 8, 9, 10][salaAcesa] + .5) * LARGO) - desvio) > .02 || SALAS.some(s => { const q = salaAcesa >= 0 && s.tipo === TIPOS[salaAcesa] ? 1.6 * estado.salas : 0; return Math.abs(q - s.g.position.y) > .01; }));
        // parado só o jogo, os carros e a água se mexem, a metade dos quadros, para poupar bateria
        const viva = !reduzido && (estado.camadas > .05 || estado.jogo > .02) && (par = !par);
        if (mexe || sujo || salasMexem || viva) desenhar(agora);
    }

    const vigia = new ResizeObserver(medir);
    vigia.observe(tela);
    medir();
    desenhador.shadowMap.needsUpdate = true;
    return {
        ir(p) { p = limita(p, 0, PASSOS.length - 1); if (Math.abs(p - alvo) > .004) querGiro *= .9; alvo = p; },
        sala(i) { salaAcesa = i; sujo = true; },
        led(sim) { querLed = sim ? 1 : 0; },
        rodar(r) { querGiro = limita(querGiro + r, -1.1, 1.1); },
        rato(x, y) { ratoX = x; ratoY = y; sujo = true; },
        andar(sim) { if (sim && !vivo) { vivo = true; ultimo = performance.now(); requestAnimationFrame(ciclo); } else if (!sim) vivo = false; },
        fotografar(p, extra = {}) { passo = alvo = p; abertura = 1; if ('led' in extra) modoLed = querLed = extra.led; if ('sala' in extra) { salaAcesa = extra.sala; for (let i = 0; i < 40; i++) aplicar(1200); } medir(); desenhar(1200); } // para testes
    };
}
