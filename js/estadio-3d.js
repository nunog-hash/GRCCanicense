/* =========================================================
   MAQUETE 3D DO ESTÁDIO (usada por js/estadio.js)
   ---------------------------------------------------------
   Planta medida na fotografia aérea e pormenores tirados de fotografias e vídeo
   do estádio: três corpos de cobertura em arco, bancos e painéis a nascente,
   edifício dos balneários atrás da baliza sul, estrada ER205 por trás da bancada.
   A ordem das salas dentro do edifício é ilustrativa.

   const estadio = criarEstadio(canvas, { etiquetas, reduzido });
   estadio.ir(passo)      0 a 11, com casas decimais: é o scroll que manda
   estadio.sala(i)        acende uma sala (-1 = nenhuma)
   estadio.led(true)      true = LED novo, false = iluminação antiga
   Medidas em metros. x = comprimento do campo (norte positivo), z = largura, bancada (poente) em z negativo.
   ========================================================= */
import * as THREE from './three-0.170.0/three.module.min.js';

const AZUL = 0x4a80cc, BRANCO = 0xe9edf3, COBERTURA = 0x1f78c4, BETAO = 0xb3b0a8, BARRO = 0x7c574d;
const mistura = (a, b, t) => a + (b - a) * t;
const suave = t => t * t * (3 - 2 * t);
const limita = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const degrau = (a, b, v) => suave(limita((v - a) / (b - a)));
const acaso = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); // sempre igual

/* cada passo do scroll: câmara e estado do estádio.
   dia 0 = noite, 1 = dia | piso = metros que sobe o piso de cima do edifício sul | camadas = relvado aberto */
const PASSOS = [
    { de: [47, 12.5, 29], para: [-8, 5.5, -16], dia: 0, led: 1, jogo: 1 },                              // entrada
    { de: [-9, 168, -6], para: [0, 0, -7], dia: 1, led: 0, jogo: 1 },                                  // visto do céu, norte para cima
    { de: [76, 56, 92], para: [-20, -2, -12], dia: 1, led: 0, jogo: 1 },                               // entre a serra e o mar
    { de: [31, 7, -14], para: [-9, 5, -42], dia: 1, led: 0 },                                          // bancada
    { de: [20, 2.9, 19], para: [20, 1.8, 35], dia: 1, led: 0, muro: 1 },                               // à volta do campo: a câmara corre o muro
    { de: [-18, 11.2, -36.5], para: [12, 6.4, -47], dia: .62, led: .25, socios: 1 },                     // sócios
    { de: [8, 10.6, -34], para: [-.5, 8.2, -49], dia: .4, led: .6, cabine: 1 },                       // som e média
    { de: [-39, 13, -33], para: [-62, -2.5, -37], dia: 1, led: 0 },                                    // terraço e Bar do Campo
    { de: [-83, .9, 30], para: [-67, -3.6, -5], dia: 1, led: 0, muro: 0, sul: 1 },                     // edifício visto do estacionamento
    { de: [-40, 18.5, 4], para: [-58.5, 0, 0], dia: .75, led: .2, piso: 15, salas: 1 },                // por dentro, no edifício sul
    { de: [92, 38, 66], para: [4, 8, -4], dia: .72, led: .1, camadas: 1 },                             // debaixo do relvado
    { de: [-38, 7, 29], para: [8, 9.5, -22], dia: 0, led: 1, jogo: 1 }                                 // luzes
];
const CAMPOS = ['dia', 'led', 'socios', 'cabine', 'piso', 'salas', 'camadas', 'jogo', 'muro', 'sul'];

export function criarEstadio(tela, { etiquetas = [], reduzido = false } = {}) {
    let sujo = true;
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
    const ESTRADA = [[230, -2], [160, -16], [101, -41], [79, -50], [64, -56], [41, -63], [26, -66.3], [0, -68.7], [-18, -65.7], [-36, -59.6], [-54, -49.3], [-76, -41], [-95, -38], [-110, -41], [-124, -51], [-133, -68], [-137, -92], [-137, -125], [-133, -170], [-130, -215], [-130, -258]]; // a sul, contorna a encosta;
    const alturaEstrada = x => 5.5 * degrau(-66, -10, x) - 6 * degrau(-58, -104, x) + 5 * degrau(40, 200, x) - 26 * degrau(-110, -240, x);
    const curva = new THREE.CatmullRomCurve3(ESTRADA.map(([x, z]) => new THREE.Vector3(x, alturaEstrada(x), z)));
    const eixoEstrada = curva.getSpacedPoints(280);
    const ate = (x, z) => { // distância à estrada, e de que lado
        let d = 1e9, q = null;
        for (const e of eixoEstrada) { const k = (e.x - x) ** 2 + (e.z - z) ** 2; if (k < d) { d = k; q = e; } }
        const i = eixoEstrada.indexOf(q), a = eixoEstrada[Math.max(0, i - 1)], b = eixoEstrada[Math.min(eixoEstrada.length - 1, i + 1)];
        return [Math.sqrt(d), q, (b.x - a.x) * (z - q.z) - (b.z - a.z) * (x - q.x) > 0]; // lado da encosta
    };
    const ruido = (x, z) => Math.sin(x * .071 + z * .037) * .5 + Math.sin(x * .023 - z * .081 + 2) * .5;
    const PLANO = { x1: -84, x2: 53, z1: -54, z2: 36 }; // recinto: campo, bancada, edifício e estacionamento
    const PISO = 2.85, BAIXO = -3 * PISO; // quatro pisos: estacionamento (0), 1, 2 e o das cabines (3), ao nível do campo
    /* nas costas da bancada o terreno encosta à parede, à altura da base da cabine, e segue até à estrada.
       COSTAS: [x, z da parede, altura junto à parede] */
    const COSTAS = [[-42, -45, 2.4], [-34, -45, 2.8], [-23.8, -45, 3.7], [-23.79, -46.7, 3.8], [-20.41, -46.7, 4.6], [-20.4, -51.4, 5.2], [22, -51.4, 5.4], [22.01, -50.2, 5.9], [44, -50.2, 6.4], [53, -50.2, 6.6]];
    const encosto = x => { const i = limita(COSTAS.findIndex(c => c[0] >= x), 1, COSTAS.length - 1), a = COSTAS[i - 1], b = COSTAS[i], t = limita((x - a[0]) / (b[0] - a[0])); return [mistura(a[1], b[1], t), mistura(a[2], b[2], t)]; };
    const aterro = (x, z) => { // altura do terreno entre a parede e a berma
        const [zp, h] = encosto(x), [d, q] = ate(x, z), t = limita((zp - z) / Math.max(.5, zp - z + d - 4.4));
        return mistura(.04, mistura(h, q.y + .12, suave(t)), degrau(-42, -34, x)) + ruido(x * 5, z * 5) * .16 * Math.sin(t * Math.PI);
    };
    function altura(x, z) {
        if (x > -42 && x < 53 && z < encosto(x)[0] - 1.2 && z > -75) { const [d, , oeste] = ate(x, z); if (!oeste && d > 4.4) return aterro(x, z); }
        const fx = Math.max(PLANO.x1 - x, 0, x - PLANO.x2), fz = Math.max(PLANO.z1 - z, 0, z - PLANO.z2), fora = Math.hypot(fx, fz);
        const [d, q, poente] = ate(x, z);
        let v;
        if (poente) { // campo de terra vermelha, em socalcos, acima da estrada
            const t = Math.max(0, d - 5) * .3 * degrau(-170, 40, x) + Math.max(0, d - 5) * .06;
            v = q.y + Math.floor(t / 4) * 4 + degrau(.5, 1, (t % 4) / 4) * 4 + ruido(x, z) * 1.6 * limita((d - 5) / 12);
        } else {
            const nasce = Math.max(0, z - PLANO.z2), norte = Math.max(0, x - PLANO.x2), sul = Math.max(0, PLANO.x1 - x);
            v = Math.min(34, nasce * .34) * (.3 + .7 * degrau(-110, 20, x)) + Math.min(24, norte * .24) - sul * .42 + ruido(x, z) * 2 * limita(fora / 16);
            // a norte, duas barreiras de rocha com um socalco; a nascente, talude logo atrás do muro
            const rocha = degrau(0, 3.5, norte) * 5.5 + degrau(9, 12, norte) * 4.5, talude = degrau(0, 6, nasce) * mistura(2.8, 7.5, degrau(-32, 34, x));
            v += Math.max(rocha * degrau(-52, -30, z), talude * degrau(-62, -44, x));
            v = mistura(q.y, v, degrau(4.5, 13, d)); // talude até à estrada
        }
        v -= 90 * degrau(-150, -285, x); // a encosta mergulha no mar
        const base = poente ? v : BAIXO * degrau(-55.4, -58.6, x); // a sul do edifício, o terreno fica três pisos abaixo
        // talude de ervas entre a estrada e o estacionamento
        const chaoBase = !poente && x < -60 ? mistura(q.y, base, degrau(4.5, 11.5, d)) : base;
        if (x > -73 && x < -58.5 && z > -39.5 && z < -28) return BAIXO; // por baixo da esplanada do bar
        return mistura(chaoBase, x < -57 && !poente ? v + BAIXO * (1 - degrau(0, 30, fora)) : v, limita(fora / 2.5));
    }
    const SEG = movel ? 130 : 190;
    const chao = new THREE.PlaneGeometry(620, 520, SEG, SEG).rotateX(-Math.PI / 2);
    const pos = chao.attributes.position, cores = [], cor = new THREE.Color(), outra = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), y = altura(x, z);
        pos.setY(i, y - .12);
        const [d, , poente] = ate(x, z);
        const recinto = x > PLANO.x1 && x < PLANO.x2 && z > PLANO.z1 && z < PLANO.z2;
        const verde = poente ? limita(.92 + ruido(x * 1.7, z * 1.3) * .22) : limita(.72 + ruido(x * 1.7, z * 1.3) * .5 - (x > 52 && z < 20 ? .3 : 0));
        if (recinto) cor.set(x < -64 ? 0x55565a : 0x8b847c); // alcatrão do estacionamento, betão à volta do campo
        else cor.set(0x7b5748).lerp(outra.set(0x56703a), d < 8 && !poente ? .8 : verde).offsetHSL(0, 0, (acaso() - .5) * .035);
        if (!recinto && !poente) {
            const nt = x - PLANO.x2, ns = z - PLANO.z2;
            if (nt > 0 && nt < 15 && z < 44) cor.set(nt > 5 && nt < 9 ? 0x6b7a45 : 0x9b7d6b).offsetHSL(0, 0, (acaso() - .5) * .06); // rocha
            else if (ns > 0 && ns < 13) cor.set(x > 2 ? 0x3c5a2c : 0x85765a).offsetHSL(0, 0, (acaso() - .5) * .05);   // hera, ou mato seco a sul
        } else if (poente && d < 60) cor.lerp(outra.set(0x7d9a48), .45);
        cores.push(cor.r, cor.g, cor.b);
    }
    chao.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
    chao.computeVertexNormals();
    const terreno = new THREE.Mesh(chao, mat(0xffffff, { vertexColors: true, flatShading: true, roughness: 1 }));
    terreno.receiveShadow = true;
    cena.add(terreno);
    { // a faixa encostada à parede, com malha fina
        const xs = [], NZ = 9, v = [], cs = [], ind = [], tufos = [], molhos = [];
        for (let x = -42; x < 53; x += 1.1) xs.push(x);
        COSTAS.forEach(c => xs.push(c[0]));
        xs.sort((a, b) => a - b);
        xs.forEach((x, i) => {
            const zp = encosto(x)[0];
            let fim = zp;
            while (fim > -80 && ate(x, fim)[0] > 4.3) fim -= .25;
            for (let k = 0; k <= NZ; k++) {
                const z = mistura(zp + .25, fim, k / NZ);
                v.push(x, aterro(x, z), z);
                cor.set(0x5f7d3a).lerp(outra.set(0x7d9a48), limita(.5 + ruido(x * 4, z * 4) * .6)).offsetHSL(0, 0, (acaso() - .5) * .03);
                cs.push(cor.r, cor.g, cor.b);
                if (i && k) { const a = i * (NZ + 1) + k, b = a - NZ - 1; ind.push(b - 1, a - 1, a, b - 1, a, b); }
            }
            for (let n = 0; n < (movel ? 2 : 4); n++) { // ervas, flores e capim até à parede
                const z = mistura(zp - .3, fim + .8, Math.pow(acaso(), 1.2)), X = x + acaso(), y = aterro(X, z), q = .28 + acaso() * .45, t = acaso();
                if (z > encosto(X)[0] - .2) continue;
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
        const a = repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { roughness: 1 }), tufos), b = repetir(new THREE.ConeGeometry(.06, 1, 4), mat(0xffffff, { roughness: 1 }), molhos);
        a.castShadow = b.castShadow = false;
        cena.add(faixa, a, b);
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
    const alcatrao = mat(0x46484f, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    cena.add(fita(curva.getSpacedPoints(380), 8, alcatrao, .35));
    const acesso = new THREE.CatmullRomCurve3([[-99, -36], [-92, -24], [-86, -16], [-77, -13]].map(([x, z]) => new THREE.Vector3(x, mistura(alturaEstrada(-99), BAIXO, limita((x + 99) / 20)), z)));
    cena.add(fita(acesso.getSpacedPoints(30), 6, alcatrao, .3));
    const tracos = [];
    for (let i = 4; i < 376; i += 4) { const t = i / 380, q = curva.getPointAt(t), g = curva.getTangentAt(t); tracos.push([q.x, q.y + .5, q.z, [2.4, .06, .24], 0xf4f4f4, -Math.atan2(g.z, g.x)]); }
    const riscos = repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff), tracos);
    riscos.castShadow = false;
    cena.add(riscos);
    const CORES_CARRO = [0xf2f4f7, 0x2b3550, 0xb9c0cb, 0xc21d27, 0xe9ebef, 0x8fb4d6], parados = [], vidros = [];
    [[-70, 22, 0], [-70, 26, 0], [-79, 25, 0], [-79, 21, 0]].forEach(([x, z, r], i) => { parados.push([x, BAIXO + .75, z, [4.3, .9, 1.8], CORES_CARRO[i % 6], r]); vidros.push([x, BAIXO + 1.4, z, [2.3, .6, 1.6], 0x2a3346, r]); });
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
        if (x > PLANO.x1 - 3 && x < PLANO.x2 + 5 && z > PLANO.z1 - 1 && z < PLANO.z2 + 9) continue;
        if (x > 50 && x < 70 && z < 46) continue; // barreira de rocha
        if (x > -48 && x < 54 && z < -44 && !ate(x, z)[2]) continue; // atrás da bancada só há ervas e arbustos baixos
        const [d, , poente] = ate(x, z);
        if (d < 7 || (poente && acaso() < .93) || (x > 54 && z > 36 && z < 70 && Math.abs(z - 50 - (x - 70) * -.5) < 5)) continue;
        const y = altura(x, z);
        if (y < -38) continue;
        const s = 1.5 + acaso() * 2.4, tom = [0x35552c, 0x41642f, 0x2c4a2b, 0x55713a][i % 4];
        if (i % 7) copas.push([x, y + s * .7, z, [s * 1.2, s, s * 1.2], tom, acaso() * 6]);
        else { pinheiros.push([x, y + s * 2.3, z, [s * .8, s * 1.7, s * .8], 0x2f4e30, acaso() * 6]); troncos.push([x, y + s * .5, z, [1, s * 1.2, 1]]); }
    }
    // hera no talude nascente, canas a sul e arbustos em cima da rocha
    for (let i = 0; i < (movel ? 260 : 520); i++) { const x = 3 + acaso() * 47, s = .8 + acaso() * 1.1, z = 36.2 + s * 1.35 + acaso() * 7.5; copas.push([x, altura(x, z) + .2, z, [s * 1.3, s * .7, s], [0x2f4d24, 0x3b5c2b, 0x46682f][i % 3], acaso() * 6]); }
    for (let i = 0; i < (movel ? 130 : 240); i++) { const x = -50 + acaso() * 53, z = 37 + acaso() * 9, q = .4 + acaso() * .7; copas.push([x, altura(x, z) + .1, z, [q * 1.5, q * .7, q], [0x8a7a55, 0x75693f, 0x5f6b3a, 0x93815f][i % 4], acaso() * 6]); } // mato seco
    const ervas = [];
    for (let i = 0; i < (movel ? 1500 : 3200); i++) { // ervas rasteiras na encosta por trás da bancada
        const x = -95 + acaso() * 190, z = -54.5 - Math.pow(acaso(), 1.6) * 85, [d] = ate(x, z);
        if (d < 5) continue;
        const q = .35 + acaso() * .55;
        if (i % 5 < 2) continue;
        ervas.push([x, altura(x, z) - q * .12, z, [q * 1.1, q * .62, q], [0x7c9a45, 0x6f8e3e, 0x8ba64f, 0x68873b, 0x94a955][i % 5], acaso() * 6]);
        if (i % 23 === 0 && d < 16) ervas.push([x + .4, altura(x, z) + .45, z, [.16, .16, .16], 0xd9649a]); // flores cor-de-rosa
    }
    const tapete = repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { roughness: 1 }), ervas);
    tapete.traverse(o => { o.castShadow = o.receiveShadow = false; }); // sem sombra, para se fundirem na encosta
    cena.add(tapete);
    { // mistura de plantas na encosta: capim seco, agaves, urze, giesta, fetos, arbustos e pedras
        const capim = [], agave = [], urze = [], folhagem = [], pedras = [], fetos = [], hastes = [];
        const N = movel ? 620 : 1300;
        for (let i = 0; i < N; i++) {
            const x = -128 + acaso() * 235, z = -50 - Math.pow(acaso(), 1.35) * 105, [d, , poente] = ate(x, z);
            if (!poente || d < 5.5) continue;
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
        const plantas = [repetir(new THREE.ConeGeometry(.07, 1, 4), branco, capim), repetir(lamina, facetas, agave), repetir(new THREE.IcosahedronGeometry(1, 1), facetas, urze), repetir(lamina, branco, fetos),
            repetir(new THREE.IcosahedronGeometry(1, 1), facetas, folhagem), repetir(new THREE.DodecahedronGeometry(1, 0), facetas, pedras), repetir(new THREE.CylinderGeometry(.05, .07, 1, 5), branco, hastes)];
        plantas.forEach((o, i) => { o.castShadow = i === 4 || i === 5; cena.add(o); });
    }
    const canas = [];
    for (let i = 0; i < 260; i++) { const x = -26 + acaso() * 20, z = 43 + acaso() * 4, h = 1.6 + acaso() * 2.2; canas.push([x, altura(x, z) + h / 2, z, [1, h, 1], [0xb7a578, 0x9c8f5c, 0x7f8850][i % 3], 0, (acaso() - .5) * .3, (acaso() - .5) * .3]); }
    for (let i = 0; i < 90; i++) { const x = 59 + acaso() * 3, z = -30 + acaso() * 70, s = .5 + acaso() * .9; copas.push([x, altura(x, z) + .2, z, s, 0x58733a, acaso() * 6]); }
    cena.add(repetir(new THREE.CylinderGeometry(.05, .07, 1, 4), mat(0xffffff), canas));
    { // ao longo da estrada: murete, rede, portão azul junto à bancada e entrada do Bar do Campo
        const fino = curva.getSpacedPoints(1200), muretes = [], esteios = [], arameE = [], postes = [], betaoVelho = mat(0xffffff, { roughness: 1 });
        const beira = x => { // ponto na berma do lado do campo, e direção da estrada
            const i = fino.findIndex((e, k) => k && e.x <= x), e = fino[i], n = fino[i + 1], L = Math.hypot(n.x - e.x, n.z - e.z), dx = (n.x - e.x) / L, dz = (n.z - e.z) / L;
            return { x: e.x + dz * 4.5, y: e.y, z: e.z - dx * 4.5, r: Math.atan2(-dz, dx) };
        };
        const livre = x => (x > -49.1 && x < -44.2) || (x > -59.5 && x < -57.5);
        for (let x = -22, a = beira(x), i = 0; x > -84; x -= .8, i++) {
            const n = beira(x - .8), topo = (a.y + n.y) / 2 + .5, baixo = x < -55 ? a.y - 1.4 : -.2;
            if (!livre(x - .4)) {
                muretes.push([(a.x + n.x) / 2, (topo + baixo) / 2, (a.z + n.z) / 2, [Math.hypot(n.x - a.x, n.z - a.z) + .06, topo - baixo, .28], [0xa7a49d, 0xa29f97, 0xaaa7a0][i % 3], a.r, 0, Math.atan2(n.y - a.y, Math.hypot(n.x - a.x, n.z - a.z))]);
                for (let k = 0; k < 1; k += .34) { const X = a.x + (n.x - a.x) * k, Z = a.z + (n.z - a.z) * k, X2 = X + (n.x - a.x) * .8, Z2 = Z + (n.z - a.z) * .8; arameE.push(X, topo, Z, X2, topo + 1.7, Z2, X2, topo, Z2, X, topo + 1.7, Z); }
                if (i % 3 === 0) esteios.push([a.x, topo + .85, a.z]);
            }
            a = n;
        }
        cena.add(repetir(new THREE.BoxGeometry(1, 1, 1), betaoVelho, muretes), repetir(new THREE.CylinderGeometry(.045, .045, 1.75, 5), mat(0x8f9a9c), esteios));
        cena.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(arameE, 3)), new THREE.LineBasicMaterial({ color: 0x9db8ae, transparent: true, opacity: .5 })));
        const az = mat(0x4f86cc), pilar = mat(0xb5b2aa, { roughness: 1 });
        const entrada = (x1, x2, alto, m, folhas) => {
            const a = beira(x1), b = beira(x2), g = new THREE.Group(), L = Math.hypot(b.x - a.x, b.z - a.z);
            [a, b].forEach(q => g.add(caixa(.5, alto + .9, .5, pilar, q.x, Math.max(a.y, b.y) + alto / 2 - .2, q.z)));
            const folha = new THREE.Group();
            for (let k = 0; k < folhas; k++) {
                const c = (k + .5) / folhas * L - L / 2, w = L / folhas - .12;
                if (m === az) folha.add(caixa(w, .85, .06, m, c, .55, 0));
                [.12, alto].forEach(h => folha.add(caixa(w, .07, .07, m, c, h, 0)));
                [-1, 1].forEach(s => folha.add(caixa(.07, alto, .07, m, c + s * w / 2, alto / 2, 0)));
                for (let i = 1; i < 8; i++) folha.add(caixa(.025, alto, .025, m, c - w / 2 + w * i / 8, alto / 2, 0));
            }
            folha.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + .05, (a.z + b.z) / 2);
            folha.rotation.y = Math.atan2(a.z - b.z, b.x - a.x);
            g.add(folha);
            cena.add(g);
            return [a, b];
        };
        entrada(-44.6, -48.9, 2.2, az, 2);
        const [, q] = entrada(-59.3, -57.7, 1.6, mat(0x8fa39c), 1);
        // placa do bar, presa ao pilar
        const placa = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .6, map: pintar(256, 96, (c, a, b) => { c.fillStyle = '#f7f7f5'; c.fillRect(0, 0, a, b); c.fillStyle = '#16181d'; c.font = '36px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BAR DO CAMPO', a / 2, b / 2 + 2, a * .92); }) });
        const tab = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .56), placa);
        tab.position.set(q.x - .2, q.y + 2.35, q.z - .3);
        tab.rotation.y = Math.PI;
        cena.add(tab, caixa(.35, 1.2, .35, pilar, q.x, q.y + 2.3, q.z));
        // quatro postes altos junto à rede
        [-50.2, -51.8, -53.4, -55.6].forEach(x => { const e = beira(x); postes.push([e.x, 4.8, e.z + .5]); });
        cena.add(repetir(new THREE.CylinderGeometry(.08, .1, 9.4, 7), mat(0x98a2a8), postes));
        // árvores só a seguir à entrada do bar, por cima da esplanada
        const copasBar = [], pes = [];
        for (let i = 0; i < 8; i++) { const e = beira(-62.5 - i * 2.5), h = 2.1 + acaso() * .7; for (let k = 0; k < 3; k++) copasBar.push([e.x + (acaso() - .5) * 1.4, e.y + 2.4 + h * .6 + k * .7, e.z + 1.5 + (acaso() - .5), [1.5 - k * .3, h * .85, 1.4 - k * .3], [0x2c4a2d, 0x35552f, 0x27422a][(i + k) % 3], acaso() * 6]); pes.push([e.x, e.y + .7, e.z + 1.5]); }
        cena.add(repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true }), copasBar), repetir(new THREE.CylinderGeometry(.14, .22, 3.6, 6), mat(0x5d4a3c), pes));
    }
    // casa amarela ao cimo da mata e postes da estrada
    cena.add(caixa(22, 6, 12, mat(0xe8d27a), 118, altura(118, 30) + 3, 30));
    { // poste de alta tensão no alto da encosta
        const y = altura(-38, -135), riscas = [], L = k => 2.4 * (1 - k / 1.15);
        for (let n = 0; n < 9; n++) { const a = n / 9, b = (n + 1) / 9, ya = y + a * 24, yb = y + b * 24; [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([u, w], q, t) => { const [u2, w2] = t[(q + 1) % 4]; riscas.push(-38 + u * L(a), ya, -135 + w * L(a), -38 + u * L(b), yb, -135 + w * L(b), -38 + u * L(a), ya, -135 + w * L(a), -38 + u2 * L(b), yb, -135 + w2 * L(b)); }); }
        [17, 20, 23].forEach(h => riscas.push(-44, y + h, -135, -32, y + h, -135));
        cena.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(riscas, 3)), new THREE.LineBasicMaterial({ color: 0x8d939b })));
    }
    [[6, 112, 26], [-36, 106, 30]].forEach(([x, z, h]) => {
        const y0 = altura(x, z), pts = [], L = .9;
        for (let k = 0; k < 12; k++) { const a = y0 + k * h / 12, b = y0 + (k + 1) * h / 12; [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([u, w], q, t) => { const [u2, w2] = t[(q + 1) % 4]; pts.push(x + u * L, a, z + w * L, x + u2 * L, b, z + w2 * L, x + u * L, b, z + w * L, x + u2 * L, b, z + w2 * L); }); }
        cena.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0xb8504a })));
        [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([u, w]) => { for (let k = 0; k < 4; k++) cena.add(tubo(.09, h / 4, mat(k % 2 ? 0xe9e6e2 : 0xc0392f), x + u * L, y0 + (k + .5) * h / 4, z + w * L)); });
        [0, 1, 2].forEach(k => cena.add(caixa(.4, 2, .25, mat(0xe9edf0), x + Math.cos(k * 2.1) * 1.5, y0 + h - 1.4, z + Math.sin(k * 2.1) * 1.5)));
    });
    for (let i = 0; i < 6; i++) { const x = -60 + i * 30, e = curva.getPointAt(limita((.28 + i * .07) * .8)); cena.add(tubo(.13, 9, mat(0x8b8f96), e.x, e.y + 4.5, e.z - 5.5)); }

    const arvores = new THREE.Group();
    cena.add(arvores);
    arvores.add(repetir(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff, { flatShading: true }), copas),
        repetir(new THREE.ConeGeometry(1, 2, 6), mat(0xffffff, { flatShading: true }), pinheiros),
        repetir(new THREE.CylinderGeometry(.16, .22, 1, 5), mat(0x57402e), troncos));

    /* ---------- relvado e camadas por baixo ---------- */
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
    const FRENTE = -36.9, betao = mat(BETAO), bancada = new THREE.Group(), cobertura = new THREE.Group();
    const X1 = -43, X2 = 44, COMP = X2 - X1, MEIO1 = -20.4, MEIO2 = 22;
    const PASSAGEM = 2.4, CX = .8, CL = 5.3; // passagem de cima; centro e largura da cabine, entre os dois pilares do meio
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
            u += 1;
        } else u += .2;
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
        bancada.add(corpo);
    });
    { // terraço de cimento ao nível do relvado, entre a bancada e o edifício
        const cimento = mat(0xc9bda9, { roughness: 1 }), laje = (pts, topo, m) => {
            const o = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(...q))), { depth: topo - BAIXO + .3, bevelEnabled: false }).rotateX(-Math.PI / 2), m);
            o.position.y = BAIXO - .3;
            o.receiveShadow = o.castShadow = true;
            bancada.add(o);
        };
        laje([[-43, 34.2], [-43, 49.6], [-47, 47.6], [-52, 45.2], [-56.2, 43], [-56.2, 29.6], [-53.5, 29.6], [-53.5, 34.2]], .1, cimento);
        bancada.add(caixa(1.7, 1.9, 64, cimento, -54.35, -.85, -2.3)); // segue por trás da baliza, até às cabines
        const juntas = [];
        for (let x = -55; x < -43; x += 2.6) juntas.push(x, .125, -34.4, x, .125, -43);
        for (let z = -36; z > -43; z -= 2.2) juntas.push(-56, .125, z, -43.4, .125, z);
        for (let z = -27; z < 30; z += 3) juntas.push(-55.1, .125, z, -53.6, .125, z);
        bancada.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(juntas, 3)), new THREE.LineBasicMaterial({ color: 0x8d8372 })));
        [1.1, .6].forEach(h => bancada.add(caixa(.06, .06, 2.2, ferro, -53.2, h, -33.1)));
        [0, 1.5].forEach((d, i) => bancada.add(caixa(1.25, 1.05, .9, mat(0x1f6b43), -45.4 - d, .68, -42.4), caixa(1.3, .14, .95, mat(i ? 0x2a7a4e : 0xc23a32), -45.4 - d, 1.27, -42.4)));

        /* Bar do Campo: entra-se pela estrada, desce-se ao lado do edifício até ao piso 2 */
        const chaoBar = mat(0xb3aea5, { roughness: 1 }), NB = -PISO, BZ = -37.6;
        laje([[-56.2, 43], [-61, 41.6], [-61, 39.6], [-56.2, 39.6]], .1, chaoBar);
        for (let i = 0; i < 14; i++) bancada.add(caixa(2.6, -NB + .2 - i * (PISO + .1) / 14, .62, chaoBar, -57.6, (NB + .1 - i * (PISO + .1) / 14 + NB + .1) / 2 + PISO / 2 + .1, -39.3 + i * .6));
        laje([[-56.2, 39.6], [-56.2, 29.7], [-70.5, 29.7], [-70.5, 37.6], [-58.9, 39.6]], NB, chaoBar);
        const guarda = (x1, z1, x2, z2, y) => { // guarda branca
            const L = Math.hypot(x2 - x1, z2 - z1), g = new THREE.Group();
            [1.05, .55].forEach(h => g.add(caixa(L, .06, .06, ferro, 0, h, 0)));
            for (let i = 0; i <= L / 1.9; i++) g.add(tubo(.035, 1.05, ferro, -L / 2 + i * 1.9, .52, 0));
            g.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
            g.rotation.y = Math.atan2(z1 - z2, x2 - x1);
            bancada.add(g);
        };
        guarda(-70.3, BZ, -70.3, -29.8, NB); guarda(-70.3, -29.8, -64.4, -29.8, NB); guarda(-61, -39.7, -59, -39.7, .1); guarda(-56.3, -42.6, -56.3, -30.2, .1);
        const lona = mat(0xc9302c, { side: THREE.DoubleSide }), amarelo = [], mesasB = [], pesB = [];
        [[-62, -32.4], [-65.2, -31.9], [-68.4, -32.6], [-63.2, -35.8], [-66.8, -35.6]].forEach(([x, z], i) => {
            mesasB.push([x, NB + .74, z]); pesB.push([x, NB + .37, z]);
            for (let k = 0; k < 4; k++) { const r = k * Math.PI / 2 + i, X = x + Math.cos(r) * .95, Z = z + Math.sin(r) * .95; amarelo.push([X, NB + .44, Z, [.46, .07, .46], 0xf2c21b, -r], [X + Math.cos(r) * .22, NB + .68, Z + Math.sin(r) * .22, [.06, .5, .46], 0xf2c21b, -r], [X, NB + .2, Z, [.36, .4, .36], 0xd9a912, -r]); }
            if (i % 2) { const t = new THREE.Mesh(new THREE.ConeGeometry(1.7, .6, 8, 1, true), lona); t.position.set(x, NB + 2.6, z); t.castShadow = true; bancada.add(t, tubo(.035, 2.5, ferro, x, NB + 1.25, z)); }
        });
        bancada.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: .5 }), amarelo), repetir(new THREE.CylinderGeometry(.55, .55, .05, 14), mat(0xf7f7f5), mesasB), repetir(new THREE.CylinderGeometry(.05, .05, .74, 6), mat(0xd8d8d6), pesB));
        // árvore entre as duas entradas
        bancada.add(repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true }), [[-60.6, 1.9, -38.4, [1.7, 1.5, 1.4], 0x5d7448], [-61.4, 2.8, -38.1, [1.3, 1.3, 1.1], 0x6b8450], [-59.9, 3, -38.6, [1.1, 1.2, 1], 0x536a40]]), tubo(.16, 4.6, mat(0x5d4a3c), -60.7, -.5, -38.3));
    }

    // cadeiras: azuis nas pontas e brancas ao meio. No patamar dos sócios, duas filas azuis e duas brancas
    const assento = new THREE.BoxGeometry(.42, .1, .42), costas = new THREE.BoxGeometry(.42, .42, .07);
    const lugares = { 0: [], 1: [] }, costasDe = { 0: [], 1: [] }, ESCADAS = [X1 + .8, -31.7, MEIO1, -6.3, 7.9, MEIO2, 33, X2 - .8];
    const ESCADAS_CIMA = [CX - CL / 2 - 1.08, CX + CL / 2 + 1.08]; // junto à cabine, de um lado e do outro
    FILAS.forEach(([d, y, patamar, fila]) => {
        for (let x = X1 + .6; x < X2 - .4; x += patamar ? .48 : .56) {
            if ((patamar ? ESCADAS_CIMA : ESCADAS).some(e => Math.abs(e - x) < (patamar ? 1.12 : .85))) continue;
            const frenteCabine = Math.abs(x - CX) < CL / 2;
            if (patamar && (x < MEIO1 + .4 || x > MEIO2 - .4 || (frenteCabine && fila > 1))) continue;
            const c = patamar ? (fila < 2 && !frenteCabine ? AZUL : BRANCO) : x > MEIO1 && x < MEIO2 ? BRANCO : AZUL;
            lugares[patamar].push([x, y + .4, FRENTE - d, 1, c]);
            costasDe[patamar].push([x, y + .62, FRENTE - d - .2, 1, c]);
        }
    });
    const plastico = mat(0xffffff, { roughness: .55 }), plasticoSocios = mat(0xffffff, { roughness: .5, emissive: 0x2aa6ee, emissiveIntensity: 0 });
    [0, 1].forEach(p => bancada.add(repetir(assento, p ? plasticoSocios : plastico, lugares[p]), repetir(costas, p ? plasticoSocios : plastico, costasDe[p])));
    const degraus = [];
    FILAS.forEach(([d, y, p]) => (p ? ESCADAS_CIMA : ESCADAS).forEach(x => degraus.push([x, y + .11, FRENTE - d - .2, [1.35, .22, .42], 0xc9c6bf])));
    bancada.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff), degraus));
    // varandim de três tubos, na beira da passagem de cima
    const varas = [], beira2 = FRENTE - medidas.muro - .12;
    for (let x = MEIO1 + .2; x < MEIO2; x += 2) varas.push([x, NIVEL + .55, beira2]);
    bancada.add(repetir(new THREE.CylinderGeometry(.03, .03, 1.1, 5), ferro, varas));
    [1.1, .7, .3].forEach(h => bancada.add(caixa(MEIO2 - MEIO1, .06, .06, ferro, .8, NIVEL + h, beira2)));
    // muros cor de barro: entre patamares, e baixos por trás das últimas filas
    const barro = mat(BARRO, { roughness: 1 }), lateral = mat(0x8c8088);
    const atras = [[MEIO1, MEIO2, FRENTE - FUNDO + .12, TOPO], [X1, MEIO1 - 3.3, FRENTE - FUNDO2 + .1, TOPO2], [MEIO2 + 3.3, X2, FRENTE - FUNDO2 + .1, TOPO2]];
    bancada.add(caixa(MEIO2 - MEIO1, NIVEL - medidas.baixo, .12, barro, .8, (NIVEL + medidas.baixo) / 2 - .06, FRENTE - medidas.muro + .05));
    atras.forEach(([a, b, z, y]) => bancada.add(caixa(b - a, 1.35, .22, barro, (a + b) / 2, y + .67, z)));
    [[MEIO1, -1], [MEIO2, 1]].forEach(([x0, k]) => { // escadas nas pontas do segundo patamar, com guarda
        const u0 = medidas.muro, meio = FRENTE - u0 - .7, alto = NIVEL - TOPO2;
        for (let i = 0; i < 6; i++) { const y = NIVEL - (i + 1) * alto / 6; bancada.add(caixa(.36, y, 1.4, betao, x0 + k * (.18 + i * .34), y / 2, meio)); }
        bancada.add(caixa(1.3, TOPO2, 2.2, betao, x0 + k * 2.7, TOPO2 / 2, meio + .35));
        const perfilMuro = (pts, fundo, m) => new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(...q))), { depth: fundo, bevelEnabled: false }), m);
        const tras = perfilMuro([[0, 0], [0, NIVEL + 1.35], [k * .5, NIVEL + 1.35], [k * 2.3, TOPO2 + 1.35], [k * 3.4, TOPO2 + 1.35], [k * 3.4, 0]], .2, barro);
        tras.position.set(x0, 0, meio - .9);
        const topo = perfilMuro([[0, NIVEL], [0, NIVEL + 1.35], [1, NIVEL + 1.35], [4.1, TOPO + 1.35], [FUNDO - u0 - 1.28, TOPO + 1.35], [FUNDO - u0 - 1.28, NIVEL]], .2, barro);
        topo.rotation.y = Math.PI / 2;
        topo.position.set(x0 + (k > 0 ? -.12 : -.08), 0, meio - .7);
        [tras, topo].forEach(o => { o.castShadow = o.receiveShadow = true; o.material.side = THREE.DoubleSide; bancada.add(o); });
        bancada.add(caixa(.2, 1.35, 1.5, barro, x0 + k * 3.3, TOPO2 + .67, meio - .1));
        [1.05, .7, .35].forEach(h => { // guarda inclinada
            const g = caixa(Math.hypot(2.1, alto), .05, .05, ferro, x0 + k * 1.05, NIVEL - alto / 2 + h, meio + .72);
            g.rotation.z = -k * Math.atan2(alto, 2.1);
            bancada.add(g);
        });
        [.05, 1.05, 2.1].forEach(d => bancada.add(tubo(.035, 1.1, ferro, x0 + k * d, NIVEL - alto * d / 2.1 + .52, meio + .72)));
    });
    { // barreira de terra vermelha por trás da bancada norte
        const g = new THREE.PlaneGeometry(26, 7, 26, 7), v = g.attributes.position, tufos = [];
        for (let i = 0; i < v.count; i++) { const x = v.getX(i), y = v.getY(i); v.setXYZ(i, x, y, -(y + 3.5) * .34 + Math.sin(x * 1.7 + y * 2.1) * .35 + Math.sin(x * .6 - y * 3) * .3); }
        g.computeVertexNormals();
        const b = new THREE.Mesh(g, mat(0x6b4034, { flatShading: true, roughness: 1 }));
        b.position.set(36.5, 3.2, -48.2);
        b.receiveShadow = true;
        for (let i = 0; i < 46; i++) { const x = 24 + acaso() * 25, alto = i < 26, q = .4 + acaso() * .6; tufos.push([x, alto ? 6.3 + acaso() * .3 : 3 + acaso() * 3, alto ? -50.3 : -48.9 - acaso() * .8, [q * 1.2, q * .8, q], [0x5c7a3a, 0x6f8e3e, 0x4c6b34][i % 3], acaso() * 6]); }
        bancada.add(b, repetir(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true }), tufos));
    }
    [X1 - .3, X2].forEach(x => { // muros inclinados nos topos
        const f = new THREE.Shape([[0, 0], [0, 1], [7.2, 4.6], [8.1, 4.9], [8.1, 0]].map(q => new THREE.Vector2(...q)));
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: .3, bevelEnabled: false }), lateral);
        m.rotation.y = Math.PI / 2;
        m.position.set(x, 0, FRENTE);
        m.castShadow = true;
        bancada.add(m);
    });
    // cabine de som e dos média, entre as duas escadas, com quatro vidros
    const cabine = new THREE.Group(), vidro = mat(0x9fd6f5, { roughness: .15, metalness: .2, emissive: 0xffe2ad, emissiveIntensity: .15 }), zc = FRENTE - FUNDO - .6;
    const cinza = mat(0xb9bab8), frenteCab = FRENTE - medidas.muro - PASSAGEM - 1.62, topoCab = TOPO + 2;
    cabine.add(caixa(CL, topoCab - NIVEL, frenteCab - zc, cinza, CX, (topoCab + NIVEL) / 2, (zc + frenteCab) / 2), caixa(CL + .3, .2, frenteCab - zc + .4, mat(0x8f9190), CX, topoCab + .1, (zc + frenteCab) / 2));
    for (let i = 0; i < 4; i++) cabine.add(caixa(1.14, 1.25, .1, vidro, CX - 1.89 + i * 1.26, topoCab - .95, frenteCab + .03));
    [-1, 1].forEach(k => { // sistema de som: uma coluna de cada lado
        const x = CX + k * (CL / 2 + 2.35), z = zc + 1.35, preto = mat(0x15171c), cone = mat(0x3a3f49, { roughness: .5 });
        cabine.add(caixa(.66, 1.15, .5, preto, x, TOPO + 1.55, z), tubo(.04, 1.4, preto, x, TOPO + .5, z));
        [[-.24, .23], [.2, .15], [.43, .07]].forEach(([y, r]) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .7, .06, 18).rotateX(Math.PI / 2), cone); o.position.set(x, TOPO + 1.5 + y, z + .26); cabine.add(o); });
    });
    [-1, 1].forEach(k => { // uma porta de cada lado, ao cimo das escadas
        const x = CX + k * (CL / 2 + .03), z = FRENTE - 12.72, pe = NIVEL + 1.32; // à frente do pilar
        cabine.add(caixa(.08, 1.88, 1.05, mat(0xe4e6e8), x, pe + .94, z), caixa(.1, 1.8, .88, mat(0x2457b5, { roughness: .5 }), x + k * .02, pe + .9, z), caixa(.12, .05, .16, mat(0xd9dde2, { metalness: .6, roughness: .3 }), x + k * .05, pe + .95, z + .3));
    });
    bancada.add(cabine);

    // coberturas em arco, azuis por cima e cinzentas por baixo, com vigas curvas: [início, fim, frente, trás, altura atrás, quanto sobe]
    const chapa = mat(COBERTURA, { roughness: .6, side: THREE.DoubleSide }), forro = mat(0x8b9197, { side: THREE.DoubleSide, emissive: 0x3a4148, emissiveIntensity: 1.2 }), clara = mat(0x52a3df, { roughness: .6 }), beiral = mat(0x2a6fd0), viga = mat(0xc9ccd0);
    [[MEIO1, MEIO2, -38.6, -52.6, TOPO + 2.6, 2.1, 1], [X1 + .3, MEIO1 - .3, -36.6, -46.4, TOPO2 + 2.7, 2, 0], [MEIO2 + .3, X2 - .2, -36.6, -46.6, TOPO2 + 2.7, 2, 0]].forEach(([a, b, z1, z2, y, sobe, convexa]) => {
        const w = b - a, f = z1 - z2, N = 14, n = Math.round(w / 6), arco = t => convexa ? sobe * (1 - (1 - t) * (1 - t)) + t * .25 : sobe * t * t + .1 * t; // a do meio é convexa, as laterais são côncavas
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
        peca3(tira(0, 1, .16, .06), w, a, chapa);
        peca3(tira(0, 1, .06, -.04), w, a, forro);
        peca3(tira(.34, .62, .2, .16), w, a, clara);
        peca3(tira(.985, 1.01, .3, -.22), w, a, beiral);
        [a, b - .12].forEach(x => peca3(tira(0, 1, .26, -.16), .12, x, beiral));
        for (let i = 0; i <= n; i++) {
            const x = mistura(a + .35, b - .55, i / n);
            peca3(tira(0, .97, -.04, -.42), .2, x, viga);
            const cimo = y + arco(2.2 / f) - .3; // cada pilar acaba mesmo por baixo do seu travessão
            cobertura.add(caixa(.42, cimo, .42, mat(BETAO), x + .1, cimo / 2, z2 + 2.2));
        }
        for (let i = 1; i < 9; i++) { const t = i / 9; cobertura.add(caixa(w, .1, .1, viga, (a + b) / 2, y + arco(t) - .09, z2 + t * f)); }
    });
    bancada.add(cobertura);
    cena.add(bancada);

    /* ---------- as salas, no piso de cima do edifício sul ---------- */
    const salas = new THREE.Group(), SALAS = [];
    // da esquerda para a direita, para quem está no campo: 7 portas e o átrio entre a 4.ª e a 5.ª a contar da direita
    const NOMES = ['cabine', 'cabine', 'cabine', 'atrio', 'rouparia', 'enfermaria', 'cabine', 'cabine'];
    const LARGO = 59 / NOMES.length, FUNDURA = 7.4;
    // piso 2, por baixo das cabines: o bar é na ponta da estrada; museu em posição ilustrativa
    const PISO1 = ['snack', 'museu'], salasPiso1 = new THREE.Group();
    const madeira = mat(0xb98a57), parede = mat(0xeef1f6), tecidoAzul = mat(0x1d4f9c), branco = mat(0xffffff), escuro = mat(0x25305c), vermelho = mat(0xc21d27), ouro = mat(0xe2b23c, { metalness: .6, roughness: .3 }), vao1 = mat(0x3a4152), degrau1 = mat(0xd8d4c9);
    [...NOMES, ...PISO1].forEach((tipo, i) => {
        const emBaixo = i >= NOMES.length, g = new THREE.Group(), x = emBaixo ? [25.8, 0][i - NOMES.length] : -29.5 + (i + .5) * LARGO, w = LARGO - .25;
        const piso = new THREE.MeshStandardMaterial({ color: { cabine: 0x5b8fc7, rouparia: 0xc9b18c, enfermaria: 0xe6eef0, snack: 0xd99a5b, museu: 0x8f2b33, secretaria: 0x8aa0b8, atrio: 0xb9b4a8 }[tipo], roughness: .7, emissive: 0xffe6b5, emissiveIntensity: 0 });
        const p = (a, b, c, m, px, py, pz) => g.add(caixa(a, b, c, m, px, py, pz));
        p(w, .2, FUNDURA, piso, 0, .1, 0);
        p(.18, 2.7, FUNDURA, parede, -w / 2, 1.35, 0);
        p(.18, 2.7, FUNDURA, parede, w / 2, 1.35, 0);
        p(w, 2.7, .18, parede, 0, 1.35, -FUNDURA / 2);
        const porta = tipo === 'atrio' ? .12 : .4; // o átrio é quase todo aberto
        [-1, 1].forEach(k => p(w * porta, 2.7, .18, parede, k * w * (.5 - porta / 2), 1.35, FUNDURA / 2));
        const L = w / 2, F = FUNDURA / 2;
        if (tipo === 'cabine') {
            [-1, 1].forEach(s => { p(.7, .12, 5, madeira, s * (L - .55), .75, .6); p(.1, .1, 5, escuro, s * (L - .16), 1.9, .6); });
            for (let k = 0; k < 5; k++) [-1, 1].forEach(s => p(.14, .95, .7, k % 2 ? tecidoAzul : branco, s * (L - .24), 1.4, -1.5 + k * 1.05));
            p(w - .6, 1.9, .1, mat(0xbfe3f2), 0, 1.15, -F + 1.3); // duches
        } else if (tipo === 'atrio') {
            // uma escada em cada ponta, a descer para o piso de baixo
            [-1, 1].forEach(k => {
                p(1.5, .04, 4.4, vao1, k * (L - .95), .215, -.9);
                for (let n = 0; n < 8; n++) p(1.4, .07, .5, degrau1, k * (L - .95), .24 - n * .02, 1.05 - n * .54);
                p(.06, .9, 4.4, escuro, k * (L - 1.74), .65, -.9);
            });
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
        g.position.set(x, 0, 0);
        (emBaixo ? salasPiso1 : salas).add(g);
        SALAS.push({ piso, tipo, g });
    });
    [salas, salasPiso1].forEach(o => { o.traverse(q => { if (q.isMesh) q.castShadow = false; }); o.rotation.y = Math.PI / 2; o.position.x = -59; cena.add(o); }); // portas viradas ao campo
    salasPiso1.position.y = -2.85;

    /* ---------- à volta ---------- */
    // edifício dos balneários, atrás da baliza sul: um piso do lado do campo, quatro do lado do estacionamento
    const casa = new THREE.Group(), piso = new THREE.Group(), cal = mat(0xf3f4f6), faixaAzul = mat(0x3f86d2), janela = mat(0x2b3850, { roughness: .3, emissive: 0xffd98f, emissiveIntensity: 0 });
    const real = mat(0x2353b8, { roughness: .6 }), cinzaPorta = mat(0x4b5563), HALL = [29.5 - 4 * LARGO, 29.5 - 3 * LARGO]; // átrio aberto atrás da baliza, entre a 4.ª e a 5.ª porta
    [[-29.7, HALL[0]], [HALL[1], 29.7]].forEach(([a, b]) => piso.add(caixa(7.6, 3.3, b - a, cal, -59, 1.68, (a + b) / 2), caixa(.06, 1.05, b - a, real, -55.18, .55, (a + b) / 2)));
    piso.add(caixa(2.2, 3.3, LARGO, cal, -61.7, 1.68, (HALL[0] + HALL[1]) / 2), caixa(.06, 1.05, LARGO, real, -60.58, .55, (HALL[0] + HALL[1]) / 2), caixa(5.4, .12, LARGO, mat(0xaaa49a), -57.9, .06, (HALL[0] + HALL[1]) / 2));
    piso.add(caixa(9.6, .25, 60.8, mat(0x8a8c90), -58.6, 3.45, 0), caixa(.14, .42, 60.8, real, -53.78, 3.42, 0), caixa(.12, .34, 60.6, faixaAzul, -63.4, 3.45, 0), caixa(7.6, .06, .06, real, -59, .55, -29.72));
    [-30.4, 30.4].forEach(z => piso.add(caixa(9.6, .42, .14, real, -58.6, 3.42, z)));
    for (let i = 0; i <= 8; i++) piso.add(caixa(1.3, .22, .2, real, -54.5, 3.2, 29.4 - i * LARGO)); // vigas por baixo da pala
    for (let i = 0; i < 4; i++) { const z = mistura(HALL[0] + .18, HALL[1] - .18, i / 3); piso.add(caixa(.34, 3.2, .34, cal, -55.35, 1.65, z), caixa(.37, 1.02, .37, real, -55.35, .56, z)); } // pilares
    [-1, 1].forEach(k => { // uma escada de cada lado do átrio, com patamar, a descer para o piso de baixo
        const z = (HALL[0] + HALL[1]) / 2 + k * 2.75;
        piso.add(caixa(3.6, .03, 1.3, mat(0x1a1f2b), -58.6, .135, z), caixa(3.6, .05, .05, ferro, -58.6, 1.05, z - k * .72), caixa(3.6, .05, .05, ferro, -58.6, .6, z - k * .72));
        for (let n = 0; n < 7; n++) piso.add(caixa(.36, .05, 1.25, mat(n % 2 ? 0xb9b4aa : 0xd2cdc2), -57 - n * .46, .17 - n * .008, z));
        for (let n = 0; n < 4; n++) piso.add(tubo(.03, 1, ferro, -56.85 - n * 1.16, .6, z - k * .72));
    });
    const grade = [];
    NOMES.forEach((tipo, i) => { // 7 portas, azuis e cinzentas, e as janelas altas com grades
        if (tipo === 'atrio') return;
        const z = 29.5 - (i + .5) * LARGO;
        piso.add(caixa(.1, 2.15, 1.15, i % 2 ? real : cinzaPorta, -55.15, 1.16, z), caixa(.1, .42, 1.15, janela, -55.15, 2.48, z));
        [-2.15, 2.15].forEach(d => {
            piso.add(caixa(.08, .72, 2.3, janela, -55.17, 2.36, z + d));
            for (let n = -2; n <= 2; n++) grade.push([-55.11, 2.36, z + d + n * .55, [.04, .76, .05]]);
            grade.push([-55.11, 2.74, z + d, [.05, .05, 2.4]], [-55.11, 1.98, z + d, [.05, .05, 2.4]]);
        });
    });
    piso.add(repetir(new THREE.BoxGeometry(1, 1, 1), mat(0xe9edf2), grade));
    for (let i = 0; i < 15; i++) piso.add(caixa(.1, .55, 2.9, janela, -62.83, 2.6, -27 + i * 3.85));
    const faixaForte = mat(0x2f7fbe), vao = mat(0x171b22), claraAzul = mat(0x8ecbe8);
    const andar1 = new THREE.Group();
    casa.add(andar1);
    andar1.add(caixa(7.8, 2.85, 59.6, cal, -59, -1.42, 0), caixa(.16, .62, 59.7, faixaForte, -62.98, -.3, 0));
    casa.add(piso, caixa(7.8, -BAIXO - 2.85, 59.6, cal, -59, (BAIXO - 2.85) / 2, 0), caixa(.1, 1.25, 59.7, claraAzul, -62.9, BAIXO + .62, 0), caixa(.3, .14, 59.8, cal, -62.95, BAIXO + PISO, 0));
    casa.children.at(-1).castShadow = false;
    andar1.add(caixa(2.2, 2.15, .12, mat(0x2f74c4), -58.4, -1.75, -29.84), caixa(2.4, 1.2, .12, mat(0x2f74c4), -61.3, -1.3, -29.84), caixa(7.8, 1, .1, mat(0xb9dfe0), -59, -2.3, -29.82)); // Bar do Campo
    andar1.add(caixa(.1, 1.85, 46, vao, -62.9, -1.55, 5)); // galeria aberta, com pilares
    for (let i = 0; i <= 8; i++) andar1.add(caixa(.3, 1.9, .55, cal, -62.88, -1.55, -18 + i * 5.75));
    for (let i = 0; i < 9; i++) if (i % 4 !== 3 && i > 3) casa.add(caixa(.12, .62, i % 4 === 1 ? .7 : 2.6, janela, -62.9, -4, -24 + i * 6)); // janelas do piso 1
    casa.add(caixa(.12, 2, .9, mat(0xb9cdd6, { roughness: .3 }), -62.9, -4.3, 2), caixa(.14, 2.1, 1.5, vao, -62.9, BAIXO + 1.05, 2), caixa(.14, 2.1, 1.3, vao, -62.9, BAIXO + 1.05, 15));
    const chapaPorta = mat(0x9a9c9e, { roughness: .6 }), caixilho = mat(0xf2f3f4), noite2 = mat(0x2b3850, { roughness: .3, emissive: 0x31507a, emissiveIntensity: .12 });
    const janelaB = (onde, z, y, w, h, n, grades) => { // janela de caixilho branco, com vidros ou grades
        onde.add(caixa(.1, h + .14, w + .14, caixilho, -62.92, y, z), caixa(.1, h, w, noite2, -62.96, y, z));
        for (let i = 1; i < n; i++) onde.add(caixa(.06, h, grades ? .035 : .07, caixilho, -63, y, z - w / 2 + w * i / n));
    };
    // piso 0: garagem, janela com grades e porta da secretaria
    casa.add(caixa(.12, 2.15, 2, chapaPorta, -62.95, BAIXO + 1.08, -17.4), caixa(.12, 2.2, 2.5, chapaPorta, -62.95, BAIXO + 1.1, -7.4), caixa(.06, .12, .06, vao, -63.03, BAIXO + 1.1, -8.4));
    janelaB(casa, -12.4, BAIXO + 1.5, 2.5, 1.35, 11, true);
    const letreiro = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .6, map: pintar(512, 220, (c, a, b) => { c.fillStyle = '#e9edf0'; c.fillRect(0, 0, a, b); c.fillStyle = '#1d2756'; c.fillRect(0, b * .36, a, b * .64); c.fillStyle = '#ffffff'; c.font = '74px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SECRETARIA', a / 2, b * .69, a * .9); }) });
    [[0, .03], [Math.PI, -.03]].forEach(([r, d]) => { const t = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .64), letreiro); t.rotation.y = r; t.position.set(-63.8, BAIXO + 2.5, -9.1 + d); casa.add(t); });
    // piso 1
    janelaB(casa, -25.4, -4.25, 1.1, .95, 5, true); janelaB(casa, -18.6, -4.15, 3.2, 1, 4); janelaB(casa, -10.6, -4.15, 3.4, 1, 4); janelaB(casa, -3.6, -4.15, 2.2, .9, 3);
    // piso 2: canto aberto do bar e duas janelas
    andar1.add(caixa(.12, 1.7, 2.4, mat(0xcdf1f4, { emissive: 0x8fe3ea, emissiveIntensity: .35 }), -62.92, -1.35, -28.3), caixa(.14, .3, 2.5, faixaForte, -62.93, -2.35, -28.3));
    janelaB(andar1, -24.2, -1.45, 1.5, 1.1, 3); janelaB(andar1, -20, -1.4, 3.2, 1.1, 4);
    { // escada de ferro por fora, do estacionamento ao bar
        const ferrugem = mat(0x6b4a3c, { roughness: .9 }), sobeE = PISO * 2, N = 30, z0 = -18.9, compE = 10.9, deg = [];
        for (let i = 0; i < N; i++) deg.push([-63.72, BAIXO + (i + 1) * sobeE / N, z0 - (i + .5) * compE / N, [1.25, .06, .4]]);
        casa.add(repetir(new THREE.BoxGeometry(1, 1, 1), ferrugem, deg), caixa(1.5, .18, 1, mat(0x9b958b, { roughness: 1 }), -63.72, BAIXO + .06, z0 + .5));
        const ang = Math.atan2(sobeE, compE), L = Math.hypot(sobeE, compE), inclinada = (x, dy, e, m) => { const o = caixa(e, e * 1.6, L, m, x, BAIXO + sobeE / 2 + dy, z0 - compE / 2); o.rotation.x = ang; casa.add(o); };
        [-64.33, -63.1].forEach(x => inclinada(x, -.05, .1, ferrugem));
        [1.05, .6].forEach(h => inclinada(-64.33, h, .05, ferro));
        for (let i = 0; i <= 6; i++) casa.add(tubo(.03, 1.1, ferro, -64.33, BAIXO + sobeE * i / 6 + .5, z0 - compE * i / 6));
        // talude de erva por baixo da esplanada, com estrelícias
        const t = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0, .9], [4.6, sobeE - .35], [4.6, 0]].map(q => new THREE.Vector2(...q))), { depth: 6, bevelEnabled: false }), mat(0x55743a, { roughness: 1 }));
        t.rotation.y = Math.PI / 2; t.position.set(-70.5, BAIXO, -25.1); t.receiveShadow = true;
        const lanca = [];
        for (let i = 0; i < 260; i++) { const x = -70.3 + acaso() * 5.6, k = acaso() * .8, h = .9 + acaso() * .7; lanca.push([x, BAIXO + .9 + k * 1.15 + h / 2, -25.2 - k, [1, h, .5], [0x3f7a35, 0x55903f, 0x2f6230][i % 3], acaso() * 6, (acaso() - .5) * .7, (acaso() - .5) * .7]); if (i % 14 === 0) lanca.push([x, BAIXO + 1.2 + k * 1.15 + h, -25.2 - k, [1.1, .3, .5], 0xf08a1e, 0, .6]); }
        casa.add(t, repetir(new THREE.CylinderGeometry(.015, .09, 1, 4), mat(0xffffff), lanca));
    }

    /* Arraial do Cruzado, a festa de aniversário, no parque de estacionamento */
    const madeiraMesa = mat(0x9c5a36), festa = new THREE.Group(), lona = mat(0x241f2b, { side: THREE.DoubleSide }), alva = mat(0xf7f4f2, { side: THREE.DoubleSide });
    const verdura = new THREE.Group();
    festa.position.y = verdura.position.y = BAIXO;
    cena.add(verdura);
    const f = (a, b, c, m, x, y, z) => { const o = caixa(a, b, c, m, x, y, z); festa.add(o); return o; };
    f(9, .9, 5, mat(0x23262e), -74, .45, -25); f(9, 3.6, .2, lona, -74, 2.7, -27.4); f(9.4, .3, 5.4, mat(0xd8dade), -74, 4.6, -25); // palco
    [-1, 1].forEach(k => { f(.2, 3.8, 5, lona, -74 + k * 4.6, 2.7, -25); f(1.1, 2.6, 1, mat(0x14161b), -74 + k * 5.6, 1.3, -21.6); });
    for (let i = 0; i < 4; i++) f(.16, .16, 4.8, ferro, -77.4 + i * 2.3, 4.3, -25);
    f(.9, 1.05, 17, mat(0xfafafa), -68.2, .53, 1); f(3.2, 1.05, .9, mat(0xfafafa), -66.6, .53, -7.2); f(.95, .75, 17, mat(0xb8242a), -68.25, .42, 1); // balcão
    const tenda = (x, z, w, h, m) => { const t = new THREE.Mesh(new THREE.ConeGeometry(w * .72, 1.3, 4, 1, true).rotateY(Math.PI / 4), m); t.position.set(x, h + .65, z); t.castShadow = true; festa.add(t); return t; };
    tenda(-76.5, 0, 5.4, 2.5, lona); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => festa.add(tubo(.05, 2.5, ferro, -76.5 + a * 2.6, 1.25, b * 2.6)));
    [[-80, 8.5], [-76, 11], [-80.5, 14]].forEach(([x, z]) => { tenda(x, z, 4.2, 2.3, alva); festa.add(tubo(.06, 2.6, ferro, x, 1.3, z)); f(2.2, .08, .8, madeiraMesa, x, .75, z); });
    // bandeirolas azuis e brancas, do edifício às canas
    const bandeiras = [[], []], linhas = [];
    [[-14, -18], [-4, -6], [7, 3], [17, 15]].forEach(([za, zb]) => {
        for (let i = 0; i <= 22; i++) { const k = i / 22, x = mistura(-63.2, -84, k), y = mistura(5.2, 4, k) - Math.sin(k * Math.PI) * 1.1, z = mistura(za, zb, k); linhas.push(x, y, z); if (i && i < 22) linhas.push(x, y, z); bandeiras[i % 2].push([x, y - .28, z, 1, i % 2 ? 0x46b3dc : 0xffffff, .2, 0, Math.PI]); }
    });
    bandeiras.forEach(b => festa.add(repetir(new THREE.ConeGeometry(.24, .55, 3).scale(1, 1, .15), mat(0xffffff), b)));
    festa.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(linhas, 3)), new THREE.LineBasicMaterial({ color: 0xe6edf5 })));
    const povo = [], pernasP = [], caras = [], ROUPA = [0x1d4fb0, 0x2a6fc4, 0xf4f5f7, 0x15181f, 0x2f6a55, 0xd8452f, 0x7aa7c9, 0xe8c24a, 0x1f3f9e];
    for (let i = 0; i < 95; i++) {
        const bar = i < 24, palco = i >= 24 && i < 70, x = bar ? -69.4 - acaso() * 1.2 : palco ? -80 + acaso() * 10 : -82 + acaso() * 13, z = bar ? -7 + acaso() * 16 : palco ? -19 + acaso() * 14 : -4 + acaso() * 22, h = .92 + acaso() * .16;
        povo.push([x, 1.12 * h, z, h, ROUPA[Math.floor(acaso() * 9)]]); pernasP.push([x, .4 * h, z, h, [0x23314f, 0x8d8a7d, 0x15181f][i % 3]]); caras.push([x, 1.68 * h, z, h, [0xc99a78, 0x9a6a4c, 0xd9ad8c][i % 3]]);
    }
    for (let i = 0; i < 5; i++) { povo.push([-76.6 + i * 1.3, 2.02, -24.4, 1, ROUPA[[2, 0, 7, 2, 1][i]]]); pernasP.push([-76.6 + i * 1.3, 1.3, -24.4, 1, 0x23314f]); caras.push([-76.6 + i * 1.3, 2.58, -24.4, 1, 0xc99a78]); }
    festa.add(repetir(new THREE.CapsuleGeometry(.23, .34, 3, 8), mat(0xffffff), povo), repetir(new THREE.BoxGeometry(.34, .8, .24), mat(0xffffff), pernasP), repetir(new THREE.SphereGeometry(.15, 8, 6), mat(0xffffff), caras));
    // riscos do estacionamento, canavial e palmeiras
    for (let i = 0; i < 9; i++) f(4.6, .03, .12, ferro, -80, .03, -16 + i * 5);
    const canavial = [];
    for (let i = 0; i < 420; i++) { const h = 3 + acaso() * 2.6; canavial.push([-85.2 - acaso() * 4, h / 2, -12 + acaso() * 42, [1, h, 1], [0x7f9a46, 0x93a858, 0x6b8a3c][i % 3], 0, (acaso() - .5) * .35, (acaso() - .5) * .35]); }
    verdura.add(repetir(new THREE.CylinderGeometry(.04, .13, 1, 4), mat(0xffffff), canavial));
    const folhas = [];
    [[-84, -30, 6.5], [-78, -31.5, 7.5], [-73.6, -30.5, 6]].forEach(([x, z, h]) => { verdura.add(tubo(.35, h, mat(0x7a5f44), x, h / 2, z)); for (let i = 0; i < 22; i++) folhas.push([x + Math.cos(i * 2.4) * 1.3, h + .5 + (i % 3) * .25, z + Math.sin(i * 2.4) * 1.3, 1, i % 2 ? 0x4c7a35 : 0x5d8a3c, -i * 2.4, 0, -.15 - (i % 3) * .22]); });
    verdura.add(repetir(new THREE.ConeGeometry(.34, 3.4, 4).rotateZ(-Math.PI / 2).scale(1, .25, 1), mat(0xffffff), folhas));
    cena.add(festa);
    casa.add(caixa(5, 2.6, 4.5, mat(0xd9d3c7), -83, altura(-83, -20) + 1.3, -20));
    // rede verde com postes brancos atrás da baliza sul
    const rede = new THREE.Group();
    casa.add(rede);
    const malha = [];
    for (let z = -32; z <= 32; z += 5.33) rede.add(tubo(.09, 7, ferro, -53.6, 3.5, z));
    for (let z = -32; z <= 32; z += 1) malha.push(-53.6, 0, z, -53.6, 7, z);
    for (let y = 1; y <= 7; y++) malha.push(-53.6, y, -32, -53.6, y, 32);
    rede.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(malha, 3)), new THREE.LineBasicMaterial({ color: 0x3f9a78, transparent: true, opacity: .5 })), caixa(.06, .06, 64, ferro, -53.6, 7, 0), caixa(.06, .06, 64, ferro, -53.6, 1.1, 0));
    // varandim branco e passeio entre o campo e a bancada
    const prumos = [];
    for (let x = -52.5; x <= 51; x += 2.5) prumos.push([x, .55, -34.1]);
    casa.add(repetir(new THREE.CylinderGeometry(.04, .04, 1.1, 5), ferro, prumos));
    casa.add(caixa(104, .08, .08, ferro, -1, 1.08, -34.1));
    casa.add(caixa(103, .1, 2.8, mat(0xbdb6a6), 0, .05, -35.5), caixa(103, .12, .14, mat(0x9d988c), 0, .06, -33.95), caixa(103, .1, 1.6, mat(0xa9a498), 0, .02, 34));

    // painéis dos parceiros, pela ordem em que estão no estádio
    const PASTA = 'images/sponsors/';
    const painel = (w, h, fundo, logo, { ocupa = .86, texto, cor = '#3a3f4a', extra, altoMax = .8 } = {}) => {
        const W = movel ? 320 : 512, H = Math.round(W * h / w * (w > 5 ? 2 : 1)), L = w > 5 ? W * 2 : W;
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
            i.src = PASTA + logo;
        }
        return new THREE.MeshStandardMaterial({ map: t, roughness: .7, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .22 });
    };
    // painéis com o desenho verdadeiro, em images/estadio/paineis: 'arte:nome' no lugar do fundo
    const carregador = new THREE.TextureLoader();
    const arte = nome => {
        const m = new THREE.MeshStandardMaterial({ color: 0xf1eff0, roughness: .7 });
        carregador.load(`images/estadio/paineis/${nome}.webp`, t => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = 8;
            Object.assign(m, { map: t, emissiveMap: t, emissiveIntensity: .22 });
            m.color.set(0xffffff); m.emissive.set(0xffffff);
            m.needsUpdate = true;
            sujo = true;
        });
        return m;
    };
    const branca = '#f6f5f8';
    const NASCENTE = [ // [largura, fundo, logótipo, opções] de norte para sul; null = muro vazio
        [.7], [3, 'arte:super-tradicional'], [.3], [2.8, branca, 'outros/ELECTROCANICO_CORES.png'], [.3], [2, branca, 0, { texto: 'MADMED' }], [.3],
        [3, 'arte:casa-de-pasto'], [3, '#e0218a', 'scroll/SMARTCARTRIDGE.png'], [3, '#1e6b3a', 'scroll/AUDITRIUS.png'], ['torre', 31.5], [1.4],
        [2.6, branca, 'outros/VENDADOBELLO_CORES.png'], [3, 'arte:just-add-vino'], [3, 'arte:irmaos-caldeira'], [.2], ['banco', 'G.R.C. CANICENSE'], [.3],
        [3, 'arte:caleiramado'], [2.7, branca, 'outros/MADPREDIO_CORES.png'], [3, 'arte:on24h'], [6, 'arte:hospital-da-luz'], ['torre', 1.5], [1.4],
        [6, 'arte:hospital-da-luz'], [6, 'arte:concorencia'], [2.3], ['banco', 'VISITANTE'], [1],
        [2.9, branca, 'outros/DIVAGUAS_CORES.png'], [3, 'arte:af'], [3, 'arte:omg'], ['torre', -31], [1.4],
        [2.7, branca, 'outros/BENFICAESCOLAS_CORES.png'], [.6], [1.9, branca, 0, { texto: 'MADMED' }], [.5], [2.8, branca, 'outros/ELECTROCARREIRA_CORES.png'], [.1], [2.8, branca, 'outros/ALBANOAKTIV_CORES.png']
    ];
    const MURO = 34.9, ALTO = 1.4, muroBranco = mat(0xf1eff0), muroAzul = mat(0x9fcbe8);
    const por = (m, w, x, z, ry, h = 1.16, y = .74) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; casa.add(o); };
    const banco = (x, nome) => { // x = canto norte
        const w = 6, g = new THREE.Group(), p = (a, b, c, m, px, py, pz, rx = 0) => { const o = caixa(a, b, c, m, px, py, pz); o.rotation.x = rx; g.add(o); };
        p(w, 2, .1, muroBranco, 0, 1, .75); p(w + .2, .1, 1.7, muroBranco, 0, 2.15, .1, .06);
        [-1, 1].forEach(s => p(.08, 2, 1.4, muroBranco, s * w / 2, 1, .1));
        for (let i = 0; i < 12; i++) { p(.4, .08, .4, tecidoAzul, -w / 2 + .35 + i * .48, .5, .3); p(.4, .42, .07, tecidoAzul, -w / 2 + .35 + i * .48, .74, .5); }
        const letra = new THREE.Mesh(new THREE.PlaneGeometry(w, .3), new THREE.MeshStandardMaterial({ map: pintar(1024, 52, (c, a, b) => { c.fillStyle = '#f4f3f5'; c.fillRect(0, 0, a, b); c.fillStyle = '#22262f'; c.font = '38px Gilroy-Bold, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(nome, a / 2, b / 2 + 1); }) }));
        letra.position.set(0, 2.2, -.8);
        letra.rotation.y = Math.PI;
        g.add(letra);
        g.position.set(x - w / 2, 0, MURO - .1);
        casa.add(g);
    };
    let px = 51.8;
    const troco = (a, b, z = MURO + .12) => { if (a - b > .05) casa.add(caixa(a - b, ALTO, .24, muroBranco, (a + b) / 2, ALTO / 2, z)); };
    let inicio = px;
    NASCENTE.forEach(([w, fundo, logo, op]) => {
        if (w === 'torre') { px = fundo; return; }
        if (w === 'banco') { troco(inicio, px); banco(px, fundo); px -= 6; inicio = px; return; }
        if (fundo) por(fundo.startsWith('arte:') ? arte(fundo.slice(5)) : painel(w, 1.16, fundo, logo, op), w - .04, px - w / 2, MURO - .02, Math.PI);
        px -= w;
    });
    troco(inicio, -51.5);


    // muro norte, azul-claro, com a passagem ao lado da baliza
    [[-34, -2.4], [-1.75, 35]].forEach(([a, b]) => casa.add(caixa(.24, 1.5, b - a, muroAzul, 52.6, .75, (a + b) / 2)));
    por(arte('farmacia-canico'), 6, 52.45, -9.2, -Math.PI / 2, 1, .8);
    por(arte('taco-bell'), 6, 52.45, 8.7, -Math.PI / 2, 1.2, .8);
    cena.add(casa);

    /* ---------- torres de iluminação ---------- */
    const LUZ_LED = new THREE.Color(0xf3f9ff), LUZ_ANTIGA = new THREE.Color(0xffc27a), luzAgora = LUZ_LED.clone();
    const halo = pintar(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    const TORRES = [];
    [[-30.6, -34.7], [1.5, -34.7], [35.3, -34.7], [-31, 35.5], [1.5, 35.5], [31.5, 35.5]].forEach(([x, z]) => {
        const g = new THREE.Group(), s = Math.sign(-z), alto = 23;
        g.add(tubo(.2, alto, mat(0xd7dce4, { metalness: .4, roughness: .4 }), 0, alto / 2, 0));
        if (z < 0) { // as da bancada têm escada com guarda-costas e plataforma, nas costas dos projetores
            const zinco = mat(0x9aa3ab, { metalness: .4, roughness: .5 }), deg = [], tras = new THREE.Group();
            tras.rotation.y = Math.PI;
            g.add(tras);
            [-.28, .28].forEach(d => tras.add(tubo(.025, 18, zinco, d, 12.5, .42)));
            for (let y = 3.6; y < 21.4; y += .42) deg.push([0, y, .42, [.56, .035, .035]]);
            for (let y = 5; y < 21.4; y += 1.1) deg.push([-.38, y, .66, [.035, .035, .55]], [.38, y, .66, [.035, .035, .55]], [0, y, .94, [.78, .035, .035]]);
            tras.add(repetir(new THREE.BoxGeometry(1, 1, 1), zinco, deg), caixa(1.5, .08, 1.3, zinco, 0, 21.4, .4), caixa(1.5, .05, .05, zinco, 0, 22.4, 1), tubo(.03, 1, zinco, -.72, 21.9, 1), tubo(.03, 1, zinco, .72, 21.9, 1), caixa(1.1, .5, 1.1, mat(0x9b958b), 0, .25, 0));
        }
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
    const RUA = { de: new THREE.Vector3(-73.5, BAIXO + 4.6, 3.5), para: new THREE.Vector3(-63.6, BAIXO + 2.6, -12) }; // secretaria, vista do estacionamento
    let jogou = false, rua = 0, desce = 0, inicioMuro = 0, desvio = 0, par = false, passo = 0, alvo = 0, abertura = reduzido ? 1 : 0, salaAcesa = -1, modoLed = 1, querLed = 1, giro = 0, querGiro = 0, ratoX = 0, ratoY = 0, vivo = false, ultimo = 0;
    const deV = new THREE.Vector3(), paraV = new THREE.Vector3(), aux = new THREE.Vector3(), eixo = new THREE.Vector3(0, 1, 0);
    const NOITE = { cima: new THREE.Color(0x050919), baixo: new THREE.Color(0x1b2a5c), nevoa: new THREE.Color(0x111b40), mar: new THREE.Color(0x0d1f3f) };
    const DIA = { cima: new THREE.Color(0x3f86c9), baixo: new THREE.Color(0xcfe2ef), nevoa: new THREE.Color(0xcfe2ef), mar: new THREE.Color(0x2d78a8) };
    const TARDE = new THREE.Color(0xffa367);
    let alturaAntes = -1;

    function aplicar(agora) {
        const i = Math.min(PASSOS.length - 2, Math.floor(passo)), t = suave(limita(passo - i));
        const a = PASSOS[i], b = PASSOS[i + 1];
        CAMPOS.forEach(k => { estado[k] = mistura(a[k] || 0, b[k] || 0, t); });
        rua += ((salaAcesa === 5 ? estado.salas : 0) - rua) * (reduzido ? 1 : .06);
        if (rua < .002) rua = 0;
        const volta = suave(limita(rua * 1.02));
        estado.piso *= 1 - volta;
        estado.sul = Math.max(estado.sul, volta);
        deV.fromArray(a.de).lerp(aux.fromArray(b.de), t);
        paraV.fromArray(a.para).lerp(aux.fromArray(b.para), t);
        const focoX = focoSala();
        desvio += (focoX - desvio) * (reduzido ? 1 : .09);
        deV.z += desvio * estado.salas;
        paraV.z += desvio * estado.salas;
        // junto ao muro, a câmara corre devagar os painéis de uma ponta à outra
        const corre = reduzido ? 0 : (Math.cos((agora - inicioMuro) / 9000) - 1) * 23 * estado.muro;
        if (estado.muro < .05) inicioMuro = agora;
        deV.x += corre;
        paraV.x += corre;
        if (volta) { deV.lerp(RUA.de, volta); paraV.lerp(RUA.para, volta); deV.y += Math.sin(volta * Math.PI) * 13; }
        festa.visible = volta < .45;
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
        piso.position.y = estado.piso;
        rede.position.y = -7.4 * limita(estado.piso / 5); // a rede baixa para se ver lá dentro
        piso.visible = estado.piso < 14.5;
        // snack-bar e museu estão no piso 2: o das cabines levanta-se também
        const querDescer = salaAcesa > 2 && salaAcesa < 5 ? estado.salas : 0;
        desce += (querDescer - desce) * (reduzido ? 1 : .1);
        salas.position.y = 13 * desce;
        andar1.visible = desce < .02;
        salasPiso1.visible = !andar1.visible;
        deV.y -= 2.4 * desce;
        camara.position.y -= 2.4 * desce;
        salas.visible = estado.piso > .02 && desce < .97;
        salas.scale.y = limita(estado.piso / 5, .001); // crescem à medida que o piso sobe
        janela.emissiveIntensity = (1 - d) * .9;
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
        if (jogo.visible || !jogou) { jogou = true; jogar(reduzido ? 4000 : agora); }

        sol.position.set(mistura(mistura(70, -50, estado.muro), -90, estado.sul), mistura(90, 62, estado.sul), mistura(mistura(78, -70, estado.muro), 60, estado.sul)); // o sol da tarde dá no muro nascente
        const forma = estado.piso + desce * 9 + c * 20 + estado.muro * 40 + estado.sul * 60;
        if (Math.abs(forma - alturaAntes) > .05) { desenhador.shadowMap.needsUpdate = true; alturaAntes = forma; }
    }
    // x local da sala acesa, passado para o lado do campo
    const focoSala = () => { const g = SALAS.find(o => salaAcesa > 0 && o.tipo === TIPOS[salaAcesa]); return salaAcesa < 0 ? 0 : g ? -g.g.position.x : salaAcesa === 0 ? 18.4 : 0; };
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
        const salasMexem = estado.salas > .02 && (Math.abs((salaAcesa === 5 ? estado.salas : 0) - rua) > .004 || Math.abs((salaAcesa > 2 && salaAcesa < 5 ? estado.salas : 0) - desce) > .004 || Math.abs((focoSala()) - desvio) > .02 || SALAS.some(s => { const q = salaAcesa >= 0 && s.tipo === TIPOS[salaAcesa] ? 1.6 * estado.salas : 0; return Math.abs(q - s.g.position.y) > .01; }));
        // parado só o jogo, os carros e a água se mexem, a metade dos quadros, para poupar bateria
        const viva = !reduzido && (estado.camadas > .05 || estado.jogo > .02 || estado.muro > .02) && (par = !par);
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
