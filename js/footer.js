// ---------------------------------------------------------------
// 1) FOOTER MARKUP: edit it here once and every page gets it
// ---------------------------------------------------------------
(function renderFooter() {
    // uses <footer id="footer"></footer> if the page has it, otherwise creates one at the end of <body>
    let footer = document.getElementById('footer');
    if (!footer) {
        footer = document.createElement('footer');
        footer.id = 'footer';
        document.body.append(footer);
    }

    footer.innerHTML = `
        <div class="section-container footer">
            <section class="section-wrapper footer2">
                <div class="sponsors-grid">
                    <!--<div class="fixed-sponsors">
                        <img src="images/sponsors/HOSPITALDALUZ.png" alt="Hospital da Luz">
                        <img src="images/sponsors/01_CONCORENCIA.png" alt="Concorência">
                        <img src="images/sponsors/TACOBELL_WHITE.svg" alt="Taco Bell">
                    </div>-->
                    <div class="sponsors-wrapper">
                    <h4>Parceiros principais:</h4>
                        <ul id="sponsors"></ul>
                    </div>
                </div>
                <div class="footer-extras">
                    <ul class="livros">
                        <li>
                            <a href="https://www.livroreclamacoes.pt/inicio/reclamacao" title="Livro de Reclamações"
                                target="_blank" rel="noopener">Livro de Reclamações</a>
                        </li>
                        <li>
                            <a href="termos-e-condicoes.html" title="Termos e Condições">Termos &amp; Condições</a>
                        </li>
                        <li>
                            <a href="privacidade.html" title="Política de Privacidade">Política de Privacidade</a>
                        </li>
                        <li>
                            <a href="contact.html" title="Contactos">Contactos</a>
                        </li>
                    </ul>
                    <ul class="dev">
                        <li>
                            © concor_ência™ PUBLICIDADE&nbsp&nbsp|&nbsp&nbspDiogo Castro
                        </li>
                    </ul>
                    <ul class="fed">
                        <li>
                            <a href="https://www.fpf.pt/pt/Institucional/Certificação-de-Entidades-Formadoras/Entidades-Certificadas" title="entidade formadora" target="_blank">
					        <img src="images/entidade-formadora-de-futebol-certificada-fbf.png">
                            </a>
                        </li>
                        <li>
                            <a href="https://afmadeira.fpf.pt/" title="Associação de Futebol da Madeira" target="_blank">
					        <img src="images/AFMadeira.png">
                            </a>
                        </li>
                    </ul>
                    <ul class="socials">
                        <li>
                            <a href="https://www.instagram.com/grc.canicense/" title="instagram" target="_blank">
					        <img src="images/Instagram.svg">
				            </a>
                        </li>
                        <li>
                            <a href="https://www.facebook.com/GRCCanicense" title="facebook" target="_blank">
					        <img src="images/Facebook.svg">
				            </a>
                        </li>
                    </ul>
                </div>
            </section>
        </div>
        `;
})();

// ---------------------------------------------------------------
// 2) SPONSORS SCROLL (runs after the footer exists)
// ---------------------------------------------------------------
(function () {
    const list = document.querySelector('#sponsors');
    if (!list) return;

    const wrapper = list.parentElement;
    const api = 'https://api.github.com/repos/diogofreitascastro/GRCCanicense/contents/images/sponsors/scroll';
    const CACHE_KEY = 'sponsors';
    const SPEED = 40; // px per second

    // last-resort list if the API and the cache both fail
    const FALLBACK = [
        // 'logo1.png', 'logo2.png'
    ];

    // The OS "reduce motion" setting (on Windows: Settings > Accessibility > Visual effects
    // > Animation effects off). If this is true and the user has that setting on, the strip
    // does not auto-scroll: it becomes a normal, manually scrollable row.
    // Set to false to keep this slow decorative strip scrolling for everyone.
    const HONOR_REDUCED_MOTION = false;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isReduced = () => HONOR_REDUCED_MOTION && reduceMotion.matches;

    // ---- scroll state --------------------------------------------------
    // The movement is driven by JS (not a CSS animation) so that the position
    // survives re-measures: when logos load or the window resizes the clones
    // are rebuilt, but the track keeps going from where it was. No restart,
    // no jump.
    let offset = 0;      // how far the track has moved left, in px
    let shift = 0;       // width of one half of the track = length of one loop
    let frame = 0;       // id of the pending animation frame, 0 = not running
    let hovered = false;
    let last = 0;

    function readCache() {
        try { return JSON.parse(localStorage.getItem(CACHE_KEY)); } catch { return null; }
    }

    async function getFiles() {
        const cached = readCache();
        // fresh cache (24h), skip the API entirely
        if (cached && Date.now() - cached.t < 864e5) return cached.files;

        try {
            const res = await fetch(api);
            if (!res.ok) throw new Error(res.status);
            const files = (await res.json()).map(f => f.name);
            try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), files })); } catch { }
            return files;
        } catch (err) {
            console.warn('footer.js: não foi possível obter a lista de parceiros', err);
            // stale cache is better than nothing
            return cached ? cached.files : FALLBACK;
        }
    }

    // distance from the first logo to the first logo of the second half.
    // Both rects move together with the transform, so the difference is stable.
    function measureShift() {
        if (!wrapper.classList.contains('is-scrolling')) { shift = 0; return; }
        const kids = list.children;
        const secondHalf = kids[kids.length / 2];
        shift = secondHalf
            ? secondHalf.getBoundingClientRect().left - kids[0].getBoundingClientRect().left
            : 0;
        if (shift > 0) offset %= shift;
    }

    function tick(now) {
        if (!last) last = now;
        const dt = Math.max(0, Math.min(now - last, 100)); // clamp: a background tab must not cause a leap
        last = now;
        if (shift > 0 && !hovered) {
            offset = (offset + SPEED * dt / 1000) % shift; // the modulo is the seamless loop
            list.style.transform = `translate3d(${-offset}px, 0, 0)`;
        }
        frame = requestAnimationFrame(tick);
    }

    function start() {
        if (frame || isReduced()) return;
        last = 0;
        frame = requestAnimationFrame(tick);
    }

    function stop() {
        cancelAnimationFrame(frame);
        frame = 0;
        offset = 0;
        shift = 0;
        list.style.transform = '';
    }

    function update() {
        // reset to a clean state so this can run any number of times.
        // The clones are removed and re-added in the same frame, so nothing flashes.
        list.querySelectorAll('[data-clone]').forEach(n => n.remove());
        wrapper.classList.remove('is-scrolling', 'is-reduced');

        const available = wrapper.clientWidth;
        const needed = list.offsetWidth; // width of one set of logos
        if (!available || !needed) {
            // hidden, not laid out yet, or no logos at all: the observers will call us again
            console.debug('footer.js: nothing to scroll yet', { logos: list.children.length, available, needed });
            return;
        }

        // reduce-motion user: plain row, scrolled by hand, no clones
        if (isReduced()) {
            wrapper.classList.add('is-reduced');
            stop();
            return;
        }

        const originals = [...list.children];

        // how many sets are needed so one "half" of the track is at least as wide as the wrapper
        const copies = Math.ceil(available / needed);

        // the track = 2 identical halves, each made of `copies` sets (the original is the first set)
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < copies * 2 - 1; i++) {
            originals.forEach(li => {
                const clone = li.cloneNode(true);
                clone.setAttribute('aria-hidden', 'true');
                clone.dataset.clone = '';
                fragment.append(clone);
            });
        }
        list.append(fragment);

        wrapper.classList.add('is-scrolling');
        measureShift(); // keeps `offset`, only wraps it into the new loop length
        start();
    }

    // batch multiple triggers (image loads, resizes) into one update per frame
    let queued = false;
    function scheduleUpdate() {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            update();
        });
    }

    // institucionais: aparecem na faixa, mas não levam aos descontos dos sócios
    const SEM_DESCONTO = ['SANTACRUZ.png', 'FREGUESIACANICO.png', 'MADEIRATAOTUA.png'];

    async function init() {
        const files = await getFiles();

        files
            .filter(n => /\.(png|jpe?g|svg|webp)$/i.test(n))
            .forEach(n => {
                const li = document.createElement('li');
                const img = document.createElement('img');
                img.alt = n.replace(/\.[^.]+$/, '');
                // re-measure whenever a logo finishes (or fails) loading
                img.addEventListener('load', scheduleUpdate);
                img.addEventListener('error', scheduleUpdate);
                img.src = `images/sponsors/scroll/${encodeURIComponent(n)}`;
                if (SEM_DESCONTO.includes(n)) li.append(img);
                else {
                    const a = document.createElement('a');
                    a.href = 'socios.html#beneficios';
                    a.title = 'Ver descontos para sócios';
                    a.append(img);
                    li.append(a);
                }
                list.append(li);
            });

        // re-measure on resize/orientation change/footer becoming visible
        let lastWidth = wrapper.clientWidth;
        new ResizeObserver(() => {
            if (wrapper.clientWidth !== lastWidth) {
                lastWidth = wrapper.clientWidth;
                scheduleUpdate();
            }
        }).observe(wrapper);

        // clone images finish loading after update() ran: re-measure the loop length only
        // (not the clones, otherwise their load events would trigger an endless loop)
        new ResizeObserver(measureShift).observe(list);

        // pause on hover
        wrapper.addEventListener('mouseenter', () => { hovered = true; });
        wrapper.addEventListener('mouseleave', () => { hovered = false; });

        // honour the user changing the OS setting while the page is open
        reduceMotion.addEventListener('change', () => {
            scheduleUpdate();
        });

        window.addEventListener('load', scheduleUpdate); // safety net
        scheduleUpdate();
    }

    init();
})();