/* Topo do Palmarés: bandeira branca a ondular, com o emblema gigante e inclinado.
   Desenhada em WebGL; sem WebGL aparece a mesma bandeira, parada. */
(function () {
    'use strict';
    var topo = document.querySelector('.pm-topo');
    if (!topo) return;
    var INCLINACAO = -45; // graus
    var FOLGA = .16;       // o pano é maior do que o ecrã: ao ondular nunca se vê a ponta

    var parado = window.matchMedia('(prefers-reduced-motion: reduce)');
    var tela = document.createElement('canvas');
    tela.setAttribute('aria-hidden', 'true');
    topo.insertBefore(tela, topo.firstChild);
    var gl = tela.getContext('webgl', { antialias: true, alpha: false });
    var x2d = gl ? null : tela.getContext('2d');
    if (!gl && !x2d) return;

    var VERTICE = 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
    var FRAGMENTO = [
        'precision highp float;varying vec2 u;uniform sampler2D pano;uniform float t;uniform float r;uniform vec2 calma;',
        // altura do tecido: ondas na diagonal, calmas por baixo do texto
        'float h(vec2 q){float f=calma.y>.5?mix(.16,1.,smoothstep(calma.x*.55,calma.x*1.1,q.x/r)):1.;',
        ' float m=q.x*.94+q.y*.5,k=q.y*.94-q.x*.34;',
        ' float a=m*3.6,b=m*6.1-k*1.7,c=k*3.2+m*.9;',
        ' return f*(.054*sin(a-t*1.5+.7*sin(c+t*.4))+.025*sin(b-t*2.1+1.3)+.011*sin(m*11.+k*3.-t*2.9+sin(b)));}',
        'void main(){vec2 q=vec2(u.x*r,u.y);float e=.004;float z=h(q);',
        ' vec2 g=vec2(h(q+vec2(e,0.))-z,h(q+vec2(0.,e))-z)/e;',
        ' vec2 s=u+vec2(g.x*.045/r,z*.55+g.y*.03);',
        ' vec3 cor=texture2D(pano,(s+' + FOLGA + ')/' + (1 + 2 * FOLGA) + ').rgb;',
        ' vec3 n=normalize(vec3(-g*2.6,1.));vec3 luz=normalize(vec3(-.55,.6,.75));',
        ' float d=clamp(dot(n,luz)*1.5-.28,0.,1.);',
        ' cor*=mix(vec3(.50,.56,.70),vec3(1.),smoothstep(0.,.85,d));',
        // telemóvel: a bandeira desvanece para branco, por trás do texto
        ' if(calma.y<.5)cor=mix(vec3(1.),cor,smoothstep(calma.x,calma.x+.22,u.y));',
        ' gl_FragColor=vec4(cor,1.);}'
    ].join('\n');

    var uT, uR, uC;
    if (gl) {
        var compilar = function (tipo, codigo) {
            var s = gl.createShader(tipo);
            gl.shaderSource(s, codigo);
            gl.compileShader(s);
            return s;
        };
        var prog = gl.createProgram();
        gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERTICE));
        gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAGMENTO));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        var p = gl.getAttribLocation(prog, 'p');
        gl.enableVertexAttribArray(p);
        gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
        uT = gl.getUniformLocation(prog, 't'); uR = gl.getUniformLocation(prog, 'r'); uC = gl.getUniformLocation(prog, 'calma');
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]
            .forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
    }

    var emblema = new Image(), larg = 0, alt = 0, frame = 0, visivel = true;

    // o pano: branco, com o emblema
    function pintar() {
        var caixa = tela.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        var w = Math.round(caixa.width * dpr), h = Math.round(caixa.height * dpr);
        if (!w || !h || (w === larg && h === alt)) return;
        larg = tela.width = w; alt = tela.height = h;
        var c = document.createElement('canvas'), x = c.getContext('2d');
        var cabe = gl ? Math.min(1, gl.getParameter(gl.MAX_TEXTURE_SIZE) / (Math.max(w, h) * (1 + 2 * FOLGA))) : 1;
        c.width = Math.round(w * (1 + 2 * FOLGA) * cabe); c.height = Math.round(h * (1 + 2 * FOLGA) * cabe);
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        x.imageSmoothingQuality = 'high';
        x.scale(cabe, cabe); x.translate(w * FOLGA, h * FOLGA);
        // computador: emblema à direita; telemóvel: em cima, com o texto por baixo
        var largo = caixa.width >= 992, zona = largo ? h : caixa.width >= 768 ? 330 * dpr : 250 * dpr;
        var tam = largo ? Math.min(Math.max(h * 1.85, w * .66), w * .9) : Math.min(w * 1.4, zona * 1.85), k = tam / emblema.height;
        x.translate(w * (largo ? .93 : .68), largo ? h * .5 : zona * .42);
        x.rotate(INCLINACAO * Math.PI / 180);
        x.drawImage(emblema, -emblema.width * k / 2, -tam / 2, emblema.width * k, tam);
        if (!gl) { x2d.drawImage(c, -w * FOLGA, -h * FOLGA); return; }
        gl.viewport(0, 0, w, h);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c);
        gl.uniform1f(uR, w / h);
        gl.uniform2f(uC, largo ? .5 : 1 - zona / h, largo ? 1 : 0);
    }
    function desenhar(ms) {
        gl.uniform1f(uT, ms / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        frame = visivel && !parado.matches ? requestAnimationFrame(desenhar) : 0;
    }
    function arrancar() { if (gl && !frame) frame = requestAnimationFrame(desenhar); }

    emblema.onload = function () {
        pintar();
        arrancar();
        tela.classList.add('pronta');
        window.addEventListener('resize', function () { pintar(); arrancar(); });
// poupa bateria: pára quando a bandeira sai do ecrã
        if ('IntersectionObserver' in window) new IntersectionObserver(function (e) {
            visivel = e[0].isIntersecting;
            if (visivel) arrancar();
        }).observe(tela);
        // a altura muda quando os totais chegam da folha Google
        if ('ResizeObserver' in window) new ResizeObserver(function () { pintar(); arrancar(); }).observe(tela);
    };
    emblema.src = topo.dataset.emblema;
})();
