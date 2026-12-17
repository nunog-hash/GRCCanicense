/* =========================================================
   CORPORATE: golden, main, sponsors, parceiros e institucionais
   ---------------------------------------------------------
   A lista edita-se numa folha Google (passo a passo no LEIA-ME).
   Os logótipos ficam nas pastas indicadas em GRUPOS.
   Requer o PapaParse carregado ANTES deste ficheiro.
   ========================================================= */

// Endereço CSV da folha (Ficheiro > Partilhar > Publicar na Web > separador "Parceiros" > CSV).
// Enquanto estiver vazio, usa a lista que está aqui em baixo.
const LINK_CORPORATE = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQhyzFPscnZ4mo23S_K-WsR7-LUwkH5LmJILIeD37k3KXWGfGIQAsxZZttOppCdK3ccqbqKtdtqajg6/pub?gid=1966033563&single=true&output=csv';

/* ---------- não é preciso mexer daqui para baixo ---------- */

(() => {
    const GRUPOS = {
        golden: { pasta: 'images/sponsors/principais', area: 40000 },
        main: { pasta: 'images/sponsors/principais', area: 21000 },
        sponsor: { pasta: 'images/sponsors/outros', area: 11500 },
        parceiro: { pasta: 'images/sponsors/outros', area: 11500 },
        institucional: { pasta: 'images/sponsors/institucionais-branco', area: 11000 } // logótipos brancos, para o fundo azul
    };

    // Grupo, nome, ficheiro do logótipo, site, mostrar
    const ORIGEM = [
        ["Golden", "Hospital da Luz, Clínica do Caniço", "01_HOSPITALDALUZ.png", "", "Sim"],
        ["Main", "Concorência Publicidade", "02_CONCORENCIA.png", "", "Sim"],
        ["Main", "Taco Bell", "03_TACOBELL_BLACK.svg", "", "Sim"],
        ["Sponsor", "A&F Mediação Imobiliária", "AF_CORES.png", "", "Sim"],
        ["Sponsor", "Albano Aktiv", "ALBANOAKTIV_CORES.png", "", "Sim"],
        ["Sponsor", "Auditrius Contabilidade", "AUDITRIUS_CORES.png", "", "Sim"],
        ["Sponsor", "Caleiramado", "CALEIRAMADO_CORES.png", "", "Sim"],
        ["Sponsor", "Casa de Pasto Eiras", "CASADEPASTO_CORES.png", "", "Sim"],
        ["Sponsor", "Electrocaniço Renováveis", "ELECTROCANICO_CORES.png", "", "Sim"],
        ["Sponsor", "Electrocarreira", "ELECTROCARREIRA_CORES.png", "", "Sim"],
        ["Sponsor", "Farmácia Caniço", "FAMACIADOCANICO_CORES.png", "", "Sim"],
        ["Sponsor", "Madprédio", "MADPREDIO_CORES.png", "", "Sim"],
        ["Sponsor", "OMG! Bar", "OMGBAR_CORES.png", "", "Sim"],
        ["Sponsor", "ON 24h Alarmes", "ON24_CORES.png", "", "Sim"],
        ["Sponsor", "Smart Cartridge", "SMARTCARTRIDGE_CORES.png", "", "Sim"],
        ["Sponsor", "Super Tradicional Market", "SUPERTRADICIONALMARKET_CORES.png", "", "Sim"],
        ["Sponsor", "Venda do Bello", "VENDADOBELLO_CORES.png", "", "Sim"],
        ["Sponsor", "Just Add Vino", "VINO_CORES.png", "", "Sim"],
        ["Parceiro", "Benfica Escola de Futebol Madeira", "BENFICAESCOLAS_CORES.png", "", "Sim"],
        ["Parceiro", "Diváguas", "DIVAGUAS_CORES.png", "", "Sim"],
        ["Parceiro", "Lotus Saúde", "LOTUSSAUDE_CORES.png", "", "Sim"],
        ["Parceiro", "Sports Bar Campo do Canicense", "SPORTSBAR_CORES.png", "", "Sim"],
        ["Institucional", "Federação Portuguesa de Futebol", "01_FPF.png", "https://www.fpf.pt/", "Sim"],
        ["Institucional", "Associação de Futebol da Madeira", "02_AFMADEIRA.png", "https://afmadeira.fpf.pt/", "Sim"],
        ["Institucional", "Madeira. Tão tua", "03_MADEIRATAOTUA.png", "", "Sim"],
        ["Institucional", "Município de Santa Cruz", "04_SANTACRUZ.png", "", "Sim"],
        ["Institucional", "Freguesia do Caniço", "05_FREGUESIACANICO.png", "", "Sim"]
    ];

    const REPO = 'diogofreitascastro/GRCCanicense';
    const simples = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

    const qual = t => simples(t).split(' ')[0].replace(/s$/, ''); // aceita "Sponsors" ou "Main sponsor"

    async function lerLista() {
        if (!LINK_CORPORATE) return ORIGEM;
        const CHAVE = 'grcc-corporate';
        let texto = '';
        try {
            const res = await fetch(LINK_CORPORATE, { signal: AbortSignal.timeout(12000) });
            texto = await res.text();
            if (!res.ok || /^\s*</.test(texto)) throw new Error(res.status);
            try { localStorage.setItem(CHAVE, texto); } catch { }
        } catch (e) {
            console.error('corporate.js: não foi possível ler a folha', e);
            try { texto = localStorage.getItem(CHAVE) || ''; } catch { } // a última que leu
        }
        const linhas = texto ? Papa.parse(texto, { skipEmptyLines: true }).data : [];
        const inicio = linhas.findIndex(l => simples(l[0]) === 'grupo');
        const lista = inicio < 0 ? [] : linhas.slice(inicio + 1).filter(l => l[0] && l[2]);
        return lista.length ? lista : ORIGEM;
    }

    // Logótipos muito largos e muito altos ficam com o mesmo peso: a área é igual, não a largura.
    function medir(img, area) {
        const r = img.naturalWidth / img.naturalHeight;
        if (r) img.style.width = Math.round(Math.sqrt(area * r)) + 'px';
    }

    function cartao(grupo, nome, ficheiro, site) {
        const li = document.createElement('li'), img = document.createElement('img');
        const externo = /^https?:\/\//i.test(site || '');
        const destino = externo ? site : grupo === 'institucional' ? '' : 'socios.html#beneficios';
        const caixa = document.createElement(destino ? 'a' : 'div');
        if (destino) {
            caixa.href = destino;
            caixa.title = externo ? nome : nome + ': ver descontos para sócios';
            if (externo) { caixa.target = '_blank'; caixa.rel = 'noopener'; }
        }
        img.alt = nome;
        img.addEventListener('load', () => medir(img, GRUPOS[grupo].area));
        img.addEventListener('error', () => { li.hidden = true; }); // ficheiro em falta: não mostra um espaço vazio
        img.src = GRUPOS[grupo].pasta + '/' + encodeURIComponent(ficheiro.trim());
        caixa.append(img);
        li.append(caixa);
        return li;
    }

    const lugar = grupo => document.querySelector(`[data-grupo="${grupo}"]`);
    const juntar = (grupo, li) => {
        const convite = lugar(grupo).querySelector('.co-convite');
        convite ? convite.before(li) : lugar(grupo).append(li);
    };

    // Um logótipo posto na pasta, mas ainda fora da lista, aparece no fim deste grupo.
    async function porListar(lista) {
        for (const grupo of ['main', 'sponsor', 'institucional']) {
            const chave = 'grcc-logos-' + grupo;
            let nomes;
            try {
                const g = JSON.parse(localStorage.getItem(chave));
                if (g && Date.now() - g.t < 36e5) nomes = g.nomes;
            } catch { }
            try {
                if (!nomes) {
                    const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${GRUPOS[grupo].pasta}`);
                    if (!res.ok) return;
                    nomes = (await res.json()).map(f => f.name).filter(n => /\.(png|jpe?g|svg|webp)$/i.test(n));
                    try { localStorage.setItem(chave, JSON.stringify({ t: Date.now(), nomes })); } catch { }
                }
            } catch { return; }
            const conhecidos = [...lista, ...ORIGEM].filter(l => GRUPOS[qual(l[0])]?.pasta === GRUPOS[grupo].pasta).map(l => l[2].trim());
            nomes.filter(n => !conhecidos.includes(n)).forEach(n =>
                juntar(grupo, cartao(grupo, n.replace(/\.[^.]+$/, '').replace(/^\d+_/, '').replace(/_CORES$/i, '').replace(/[_-]+/g, ' ').trim(), n, '')));
        }
    }

    // o rodapé do site está fixo em baixo: guarda-se a altura dele para não tapar os institucionais
    const rodape = document.getElementById('footer');
    const folga = () => document.querySelector('.co').style.setProperty('--rodape', (getComputedStyle(rodape).position === 'fixed' ? rodape.offsetHeight : 0) + 'px');
    if (rodape) { new ResizeObserver(folga).observe(rodape); folga(); }

    // o brasão de carregamento sai quando os logótipos estão prontos, ou ao fim de 8 segundos
    function abrir() {
        const brasao = document.getElementById('loja-carrega');
        if (!brasao || brasao.classList.contains('sai')) return;
        brasao.classList.add('sai');
        setTimeout(() => brasao.remove(), 600);
    }
    const pronto = img => new Promise(r => { if (img.complete) r(); else { img.addEventListener('load', r); img.addEventListener('error', r); } });
    setTimeout(abrir, 8000);

    lerLista().then(lista => {
        lista.forEach(([grupo, nome, ficheiro, site, mostrar]) => {
            const g = qual(grupo);
            if (GRUPOS[g] && simples(mostrar) !== 'nao') juntar(g, cartao(g, (nome || '').trim(), ficheiro, (site || '').trim()));
        });
        Object.keys(GRUPOS).forEach(g => { lugar(g).closest('section').hidden = !lugar(g).querySelector('li:not(.co-convite)'); });
        Promise.all([document.fonts.ready, ...[...document.querySelectorAll('.co img')].map(pronto)]).then(abrir);
        return porListar(lista);
    }).catch(e => { abrir(); throw e; });
})();
