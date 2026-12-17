/* =========================================================
   TREINOS: plano semanal lido de uma folha Google
   ---------------------------------------------------------
   O responsável edita a folha; a página atualiza-se sozinha.
   O passo a passo está no LEIA-ME.
   Requer o PapaParse carregado ANTES deste ficheiro.
   ========================================================= */

// Endereços CSV dos separadores "Semana 1" e "Semana 2" (Ficheiro > Partilhar > Publicar na Web > CSV).
// A página mostra a semana em que estamos, seja qual for o separador.
// Enquanto estiverem vazios, aparece o plano n.º 17, o último em PDF.
const LINKS_TREINOS = [
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vRrWFP9lXsKLaHTNJj5LuSrFdwaWzQuHFlWoCEvXlx5Thj8PUcX7yU-G8AxkoyVcc53hymGaVmZkg7Y/pub?gid=231902360&single=true&output=csv',  // Semana 1
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vRrWFP9lXsKLaHTNJj5LuSrFdwaWzQuHFlWoCEvXlx5Thj8PUcX7yU-G8AxkoyVcc53hymGaVmZkg7Y/pub?gid=989849721&single=true&output=csv'   // Semana 2
];

/* ---------- não é preciso mexer daqui para baixo ---------- */

(() => {
    const ORIGEM = [
        ["PLANO SEMANAL DE TREINOS"],
        ["Plano n.º", "17"],
        ["Segunda-feira", "07/12/2026"],
        ["Época", "2026/2027"],
        ["Aviso", ""],
        [],
        ["Escalão", "Nascidos em", "Treinadores", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"],
        ["Dia", "", "", "07/12", "08/12", "09/12", "10/12", "11/12", "12/12", "13/12"],
        ["Feriado", "", "", "", "Feriado", "", "", "", "", ""],
        ["FUTEBOL"],
        ["Infantis | Sub-12", "2015", "Alexandre Moya", "Treino\n19:15 - 20:30", "Folga", "Treino\n19:15 - 20:30", "Folga", "Treino\n19:15 - 20:30", "Jogo\nGRCC x Xavelhas A\n12:30 Complexo GRCC", "Folga"],
        ["Infantis | Sub-13", "2014", "Francisco Jorge", "Treino\n19:15 - 20:30", "Jogo\nAndorinha B x GRCC\n12:00 Sintético do Andorinha", "Treino\n19:15 - 20:30", "Folga", "Treino\n19:15 - 20:30", "Jogo\nGRCC x Estrela da Calheta\n12:30 Complexo GRCC", "Folga"],
        ["Iniciados | Sub-14 e Sub-15", "2012 e 2013", "Pedro Agrela, Pedro Abreu", "Treino\n19:15 - 20:30", "Folga", "Treino\n19:15 - 20:30", "Folga", "Treino\n19:15 - 20:30", "Folga", "Folga"],
        ["Juvenis | Sub-16 e Sub-17", "2010 e 2011", "Daniel Anjo, Francisco Jorge", "Folga", "Jogo\nPontassolense x GRCC\n11:00 Municipal da Ponta do Sol, Canhas\nCRDH, 2.ª fase, 7.ª jornada (em atraso)", "Folga", "Treino\n20:30 - 21:45", "Folga", "Folga", "Folga"],
        ["Juniores | Sub-18 e Sub-19", "2008 e 2009", "Gonçalo Pignatelli, Alexandre Moya", "Folga", "Folga", "Folga", "Treino\n20:30 - 21:45", "Folga", "Jogo\nGRCC x Carvalheiro\n18:00 Complexo GRCC\nCR 1.ª Divisão, 2.ª fase, 4.ª jornada", "Folga"],
        ["Seniores", "", "Nuno Quintal, Orlando Teixeira, Francisco Jorge, Jorge Cabral", "Treino\n21:00 - 22:30", "Jogo\nMachico B x GRCC\n16:00 Sintético de Machico\nCR 1.ª Divisão, 8.ª jornada", "Folga", "Treino\n21:00 - 22:30", "Folga", "Jogo\nGRCC x Os Profetas\n14:30 Complexo GRCC\nCR 1.ª Divisão, 9.ª jornada", ""],
        ["VETERANOS"],
        ["Masters | +35", "", "AFM", "", "", "Treino\n20:30", "", "", "", ""],
        ["Veteranos | +45", "", "ATARAM", "", "", "Treino\n20:30", "", "", "", ""],
        ["SERVIÇOS"],
        ["Primeiros socorros", "", "", "Paulo Quintal", "Paulo Quintal", "Paulo Quintal", "Paulo Quintal", "Paulo Quintal", "Paulo Quintal", "Paulo Quintal"],
        ["Secretaria e coordenação", "", "Alexandre Moya, Gonçalo Pignatelli", "16:00 - 20:00", "Encerrada", "16:00 - 20:00", "Encerrada", "16:00 - 20:00", "Encerrada", "Encerrada"],
        [],
        ["INFORMAÇÕES"],
        ["Coordenação geral", "Gonçalo Pignatelli"],
        ["Coordenação e secretaria", "Alexandre Moya"],
        ["Contacto", "canicense.fjovem@gmail.com"],
        ["Atualizações", "Nos grupos de WhatsApp de cada equipa."],
        ["Parque de estacionamento", "Uso exclusivo de dirigentes e treinadores do GRCC, treinadores da Escola Benfica, atletas seniores do GRCC e do bilhar, polícia e arbitragem."]
    ];

    const $ = id => document.getElementById(id);
    const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
    const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    const simples = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
    const slug = t => simples(t).replace(/\+/g, 'mais-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const el = (tag, classe, texto) => {
        const n = document.createElement(tag);
        if (classe) n.className = classe;
        if (texto) n.textContent = texto;
        return n;
    };
    const hoje = new Date(new Date().setHours(0, 0, 0, 0));
    const somar = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const semanaDe = d => somar(d, -((d.getDay() + 6) % 7));

    /* ---------- ler a folha ---------- */

    // 07/12/2026 | 7-12-2026 | 2026-12-07
    function lerData(t) {
        let m = String(t ?? '').match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
        if (m) return new Date(+m[1], m[2] - 1, +m[3]);
        m = String(t ?? '').match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
        if (!m) return null;
        // dia/mês; se a folha estiver em formato americano (mês/dia), é a outra leitura que dá uma segunda-feira
        const ler = (d, mes) => mes > 12 ? null : new Date(+m[3], mes - 1, d);
        const pt = ler(+m[1], +m[2]), eua = ler(+m[2], +m[1]);
        return pt && (pt.getDay() === 1 || !eua || eua.getDay() !== 1) ? pt : eua;
    }

    const HORA = /(\d{1,2})\s*(?:[hH]|:)\s*(\d{2})?(?!\d)/g;
    const TIPOS = [[/^trein/, 'treino'], [/^jogos?\b/, 'jogo'], [/^folga/, 'folga'], [/^cancelad/, 'cancelado'], [/^adiad/, 'adiado'], [/^encerrad/, 'folga']];
    const NOMES = { treino: 'Treino', jogo: 'Jogo', cancelado: 'Cancelado', adiado: 'Adiado' };
    const tipoDe = l => (TIPOS.find(t => t[0].test(simples(l))) || [])[1];
    const eJogo = l => /\S\s+(x|vs\.?)\s+\S/i.test(l);

    // Uma célula pode ter várias atividades: cada linha que começa por Treino, Jogo, Folga, Cancelado ou Adiado abre uma nova.
    function lerCelula(texto) {
        const blocos = [];
        String(texto ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(l => {
            const tipo = tipoDe(l);
            if (tipo || !blocos.length) blocos.push({ tipo: tipo || (eJogo(l) ? 'jogo' : 'outro'), linhas: [] });
            const b = blocos[blocos.length - 1];
            if (b.tipo === 'outro' && eJogo(l)) b.tipo = 'jogo';
            b.linhas.push(l);
        });
        return blocos.map(b => {
            const a = { tipo: b.tipo, titulo: '', hora: '', ordem: 9999, equipas: '', local: '', notas: [] };
            b.linhas.forEach((l, i) => {
                if (!i && tipoDe(l)) {
                    const partes = l.match(/^(\S+)\s*[:,-]?\s*(.*)$/);
                    if (simples(partes[1]).startsWith('encerrad')) a.titulo = 'Encerrada';
                    l = partes[2];
                }
                const horas = [...l.matchAll(HORA)].filter(h => +h[1] < 24 && +(h[2] || 0) < 60);
                if (horas.length && !a.hora) {
                    const ver = horas.slice(0, 2), f = h => h[1].padStart(2, '0') + ':' + (h[2] || '00');
                    a.hora = ver.map(f).join(' – ');
                    a.ordem = +ver[0][1] * 60 + +(ver[0][2] || 0);
                    const ultima = ver[ver.length - 1];
                    const antes = l.slice(0, ver[0].index).replace(/(\b(às|as|das))?\s*[·,-]*\s*$/i, '').trim();
                    const depois = l.slice(ultima.index + ultima[0].length).replace(/^[\s·,–-]+/, '').trim();
                    if (depois) a.local = depois;
                    l = antes;
                }
                if (!l) return;
                if (!a.equipas && eJogo(l)) a.equipas = l.replace(/\s+(x|vs\.?)\s+/i, ' x ');
                else a.notas.push(l);
            });
            return a;
        });
    }

    function lerPlano(linhas) {
        const p = { numero: '', epoca: '', aviso: '', inicio: null, feriados: [], seccoes: [], infos: [], cheio: false };
        let fase = 'topo', seccao = null;
        linhas.forEach(l => {
            l = Array.from({ length: 10 }, (_, i) => String(l[i] ?? '').trim());
            const chave = simples(l[0]);
            if (!l.some(Boolean)) return;
            if (chave === 'escalao') { fase = 'plano'; return; }
            if (chave === 'informacoes') { fase = 'infos'; return; }
            if (fase === 'topo') {
                if (/^plano n/.test(chave)) p.numero = l[1];
                else if (chave === 'segunda-feira') p.inicio = lerData(l[1]);
                else if (chave === 'epoca') p.epoca = l[1];
                else if (chave === 'aviso') p.aviso = l[1];
            } else if (fase === 'infos') {
                if (l[0] && l[1]) p.infos.push([l[0], l[1]]);
            } else if (chave === 'dia') { /* as datas contam-se a partir da segunda-feira */
            } else if (chave === 'feriado') p.feriados = l.slice(3);
            else if (l[0] && !l.slice(1).some(Boolean)) {
                // uma linha só com a primeira célula é o título de um grupo, se estiver em maiúsculas
                if (l[0] === l[0].toUpperCase()) p.seccoes.push(seccao = { nome: l[0], linhas: [] });
            } else if (l[0]) {
                if (!seccao) p.seccoes.push(seccao = { nome: '', linhas: [] });
                const dias = l.slice(3).map(lerCelula);
                const servico = /^servic/.test(simples(seccao.nome));
                if (!servico && dias.some(d => d.length)) p.cheio = true;
                const [nome, ...resto] = l[0].split('|').map(t => t.trim()); // "Infantis | Sub-12": grupo e idade
                seccao.linhas.push({ nome, sub: resto.join(' '), id: slug(nome), anos: l[1], equipa: l[2], dias, servico });
            }
        });
        p.seccoes = p.seccoes.filter(s => s.linhas.length);
        if (p.inicio) p.inicio = semanaDe(p.inicio);
        return p.inicio && p.cheio ? p : null;
    }

    async function carregar() {
        const links = LINKS_TREINOS.map(l => l.trim()).filter(Boolean);
        if (!links.length) return [lerPlano(ORIGEM)];
        const CHAVE = 'grcc-treinos';
        const textos = await Promise.all(links.map(async (url, i) => {
            try {
                const res = await fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { signal: AbortSignal.timeout(20000) });
                const t = await res.text();
                if (!res.ok || /^\s*</.test(t)) throw new Error(res.status);
                try { localStorage.setItem(CHAVE + i, t); } catch { }
                return t;
            } catch (e) {
                console.error('treinos.js: não foi possível ler a semana ' + (i + 1), e);
                try { return localStorage.getItem(CHAVE + i) || ''; } catch { return ''; } // a última que leu
            }
        }));
        return textos.map(t => t && lerPlano(Papa.parse(t, { skipEmptyLines: false }).data));
    }

    /* ---------- mostrar ---------- */

    let planos = [], plano = null, escalao = '', dia = 0;

    const intervalo = p => {
        const a = p.inicio, b = somar(a, 6);
        return a.getDate() + (a.getMonth() === b.getMonth() ? '' : ' de ' + MESES[a.getMonth()]) + ' a ' + b.getDate() + ' de ' + MESES[b.getMonth()];
    };
    const eHoje = i => +somar(plano.inicio, i) === +hoje;
    const visiveis = () => plano.seccoes.map(s => ({ nome: s.nome, linhas: s.linhas.filter(l => !l.servico && (!escalao || l.id === escalao)) })).filter(s => s.linhas.length);

    function atividade(a, servico) {
        const n = el('div', 'tr-ativ t-' + (servico ? 'servico' : a.tipo));
        if (a.tipo === 'folga') { n.append(el('span', '', a.titulo || 'Folga')); return n; }
        if (NOMES[a.tipo]) n.append(el('span', 'tr-tipo', NOMES[a.tipo]));
        if (a.hora) n.append(el('strong', 'tr-hora', a.hora));
        if (a.equipas) n.append(el('b', 'tr-equipas', a.equipas));
        if (a.local) n.append(el('span', '', a.local));
        a.notas.forEach(t => n.append(el('span', 'tr-nota', t)));
        return n;
    }

    const quem = l => {
        const n = el('div', 'tr-quem');
        const b = el('b', '', l.nome);
        if (l.sub) b.append(' ', el('i', '', l.sub));
        n.append(b);
        if (l.anos) n.append(el('span', '', (/^[\d\s,ea-]+$/.test(l.anos) ? 'Nascidos em ' : '') + l.anos));
        if (l.equipa) n.append(el('span', '', l.equipa));
        return n;
    };

    function tabela() {
        const t = el('table', 'tr-tabela'), c = el('thead'), r = el('tr');
        r.append(el('th', '', 'Escalão'));
        DIAS.forEach((d, i) => {
            const th = el('th', eHoje(i) ? 'hoje' : '');
            th.scope = 'col';
            th.append(el('span', '', d), el('b', '', String(somar(plano.inicio, i).getDate())));
            if (plano.feriados[i]) th.append(el('em', '', plano.feriados[i]));
            else if (eHoje(i)) th.append(el('em', '', 'Hoje'));
            r.append(th);
        });
        c.append(r); t.append(c);
        visiveis().forEach(s => {
            const b = el('tbody');
            if (s.nome && !escalao) { const x = el('tr', 'tr-grupo'), th = el('th', '', s.nome); th.colSpan = 8; th.scope = 'rowgroup'; x.append(th); b.append(x); }
            s.linhas.forEach(l => {
                const x = el('tr'), th = el('th'); th.scope = 'row'; th.append(quem(l)); x.append(th);
                l.dias.forEach((d, i) => { const td = el('td', eHoje(i) ? 'hoje' : ''); d.forEach(a => td.append(atividade(a, l.servico))); x.append(td); });
                b.append(x);
            });
            t.append(b);
        });
        return t;
    }

    // telemóvel: um dia de cada vez, por ordem de horas; com um escalão escolhido, a semana toda dele
    function lista() {
        const caixa = el('div', 'tr-lista');
        if (escalao) {
            visiveis().flatMap(s => s.linhas).forEach(l => {
            caixa.append(quem(l));
            DIAS.forEach((d, i) => {
                const x = el('div', 'tr-linha' + (eHoje(i) ? ' hoje' : '')), q = el('div', 'tr-quem');
                q.append(el('b', '', d), el('span', '', somar(plano.inicio, i).getDate() + ' de ' + MESES[somar(plano.inicio, i).getMonth()] + (plano.feriados[i] ? ' · ' + plano.feriados[i] : '')));
                const v = el('div'); l.dias[i].forEach(a => v.append(atividade(a, l.servico)));
                if (!l.dias[i].length) v.append(el('span', 'tr-vazio', 'Sem atividade'));
                x.append(q, v); caixa.append(x);
            });
            });
            return caixa;
        }
        const d = somar(plano.inicio, dia);
        caixa.append(el('h2', '', DIAS[dia] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()]));
        if (plano.feriados[dia]) caixa.append(el('p', 'tr-feriado', plano.feriados[dia]));
        const todas = plano.seccoes.flatMap(s => s.linhas.map(l => ({ l, at: l.dias[dia] })));
        const ativas = todas.filter(x => !x.l.servico).flatMap(x => x.at.filter(a => a.tipo !== 'folga').map(a => ({ l: x.l, a }))).sort((x, y) => x.a.ordem - y.a.ordem);
        ativas.forEach(({ l, a }) => { const x = el('div', 'tr-linha'); x.append(quem(l), atividade(a)); caixa.append(x); });
        if (!ativas.length) caixa.append(el('p', 'tr-vazio', 'Sem treinos nem jogos neste dia.'));
        const folgas = todas.filter(x => !x.l.servico && x.at.length && x.at.every(a => a.tipo === 'folga')).map(x => x.l.sub && plano.seccoes.some(s => s.linhas.some(o => o !== x.l && o.id === x.l.id)) ? x.l.nome + ' ' + x.l.sub : x.l.nome);
        if (folgas.length) { const p = el('p', 'tr-folgas'); p.append(el('b', '', 'Folga: '), folgas.join(', ')); caixa.append(p); }
        return caixa;
    }

    // a próxima atividade da semana em que estamos, para cada quadro
    function proxima(linhas) {
        if (+plano.inicio !== +semanaDe(hoje)) return '';
        const agora = new Date(), i = (agora.getDay() + 6) % 7, minutos = agora.getHours() * 60 + agora.getMinutes();
        if (linhas.some(l => l.dias[i].some(a => a.tipo === 'cancelado'))) return linhas.length > 1 ? 'Há cancelamentos hoje' : 'Cancelado hoje';
        for (let d = i; d < 7; d++) {
            const a = linhas.flatMap(l => l.dias[d]).filter(a => (a.tipo === 'treino' || a.tipo === 'jogo') && a.hora && (d > i || a.ordem >= minutos)).sort((x, y) => x.ordem - y.ordem)[0];
            if (a) return NOMES[a.tipo] + ' ' + (d === i ? 'hoje' : d === i + 1 ? 'amanhã' : DIAS[d].toLowerCase()) + ' às ' + a.hora.slice(0, 5);
        }
        return '';
    }

    /* ---------- apoio: secretaria, coordenação e o resto ---------- */

    const juntar = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1];

    // "Segunda, quarta e sexta": "16:00 – 20:00"
    function horario(l) {
        const mapa = new Map();
        l.dias.forEach((d, i) => {
            if (!d.length) return;
            const v = d.map(a => [a.titulo || (a.tipo === 'folga' ? 'Folga' : ''), a.hora, a.local, ...a.notas].filter(Boolean).join(' ')).join(', ');
            mapa.set(v, [...(mapa.get(v) || []), i]);
        });
        return [...mapa].map(([valor, dias]) => {
            const t = dias.length === 7 ? 'todos os dias' : juntar(dias.map(i => DIAS[i].toLowerCase()));
            return { dias: t[0].toUpperCase() + t.slice(1), valor, hoje: dias.some(eHoje) };
        });
    }

    function apoio() {
        const caixa = $('tr-infos'), colunas = el('div', 'tr-apoio'), servicos = plano.seccoes.flatMap(s => s.linhas.filter(l => l.servico));
        const coluna = t => { const n = el('section'); n.append(el('h2', '', t)); colunas.append(n); return n; };
        const pessoa = (n, forte, leve) => { const p = el('p', 'tr-pessoa'); p.append(el('b', '', forte), ' ', el('span', '', leve)); n.append(p); };
        const eMail = v => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v), eSecretaria = l => /^secretaria/.test(simples(l.nome));
        const pessoas = plano.infos.filter(([t]) => /^coordena/.test(simples(t)));
        const mails = plano.infos.filter(([, v]) => eMail(v));
        const parque = plano.infos.filter(([t]) => /^parque/.test(simples(t)));
        const outros = plano.infos.filter(x => ![...pessoas, ...mails, ...parque].includes(x));

        servicos.filter(eSecretaria).forEach(l => {
            const n = coluna('Secretaria'), linhas = horario(l), h = linhas.find(x => x.hoje), d = el('dl');
            if (h) n.append(el('p', 'tr-agora', /^\d/.test(h.valor) ? 'Hoje, ' + h.valor : 'Hoje ' + h.valor.toLowerCase()));
            linhas.forEach(x => { const r = el('div'); r.append(el('dt', '', x.dias), el('dd', '', x.valor)); d.append(r); });
            n.append(d);
        });
        if (pessoas.length || mails.length) {
            const n = coluna('Coordenação');
            pessoas.forEach(([t, v]) => pessoa(n, v, t));
            mails.forEach(([, v]) => { const a = el('a', 'tr-mail', v); a.href = 'mailto:' + v; n.append(a); });
        }
        const resto = servicos.filter(l => !eSecretaria(l));
        if (resto.length || outros.length) {
            const n = coluna('No complexo');
            resto.forEach(l => horario(l).forEach(x => pessoa(n, x.valor, l.nome + ', ' + x.dias.toLowerCase())));
            outros.forEach(([t, v]) => pessoa(n, t, v));
        }
        caixa.replaceChildren(colunas);
        parque.forEach(([t, v]) => {
            const n = el('div', 'tr-parque'), x = el('p'), p = el('i', '', 'P');
            x.append(el('b', '', t), ' ', v); p.setAttribute('aria-hidden', 'true'); n.append(p, x); caixa.append(n);
        });
        caixa.hidden = !colunas.children.length && !parque.length;
    }

    function desenhar() {
        $('tr-dias').hidden = !!escalao;
        $('tr-plano').replaceChildren(tabela(), lista());
        marcar();
        const p = $('tr-proximo'), texto = escalao ? proxima(visiveis().flatMap(x => x.linhas)) : '';
        p.textContent = texto;
        p.hidden = !texto;
        p.classList.toggle('tr-alerta', /cancel/i.test(texto));
        document.querySelectorAll('#tr-dias button').forEach((b, i) => b.setAttribute('aria-pressed', i === dia));
    }

    /* ---------- menu: o mesmo da Zona de sócio, da Loja e dos Seniores ---------- */

    const menu = $('tr-filtro'), dropdown = $('tr-dropdown');
    const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
    let opcoes = [], atual = 0;

    function medirMenu() {
        const escolhida = opcoes[atual];
        if (!escolhida) return;
        menu.style.setProperty('--barra-x', escolhida.offsetLeft + 'px');
        menu.style.setProperty('--barra-l', escolhida.offsetWidth + 'px');
        let inicio = menu.offsetLeft;
        if (matchMedia('(max-width: 991.98px)').matches) {
            inicio = 36; // seta + espaço, com o título recolhido
            if (dropdown.classList.contains('no-plantel')) {
                const palavra = document.createRange();
                palavra.selectNodeContents(dropdown.querySelector('.section-dropdown__titulo span'));
                inicio += palavra.getBoundingClientRect().width + 10;
            }
        }
        const ultima = opcoes[opcoes.length - 1];
        dropdown.style.setProperty('--linha-l', Math.min(inicio + ultima.offsetLeft + ultima.offsetWidth, dropdown.clientWidth) + 'px');
    }

    function marcar() {
        atual = Math.max(0, opcoes.findIndex(a => a.dataset.id === escalao));
        opcoes.forEach((a, n) => n === atual ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
        dropdown.classList.toggle('no-plantel', atual === 0); // no telemóvel o título recolhe ao sair da primeira opção
        medirMenu();
    }

    function escolher(id) {
        const antes = atual;
        escalao = id;
        history.replaceState(null, '', id ? '#' + id : location.pathname + location.search);
        desenhar();
        menu.scrollTo({ left: opcoes[atual].offsetLeft - 40, behavior: semMovimento.matches ? 'instant' : 'smooth' });
        if (atual !== antes && !semMovimento.matches) $('tr-plano').animate(
            [{ transform: `translateX(${atual > antes ? 90 : -90}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
            { duration: 480, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    }

    menu.addEventListener('click', e => {
        const a = e.target.closest('a');
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        escolher(a.dataset.id);
    });
    $('tr-seta').addEventListener('click', () => { if (opcoes.length) escolher(opcoes[(atual + 1) % opcoes.length].dataset.id); });

    // rato sobre a ponta esquerda ou direita: o menu desliza sozinho para esse lado
    let velocidade = 0, posicao = 0, passo = 0;
    function deslizar() {
        const max = menu.scrollWidth - menu.clientWidth;
        posicao = Math.max(0, Math.min(max, posicao + velocidade));
        menu.scrollLeft = posicao;
        passo = velocidade && (velocidade < 0 ? posicao > 0 : posicao < max) ? requestAnimationFrame(deslizar) : 0;
    }
    const pararMenu = () => { velocidade = 0; cancelAnimationFrame(passo); passo = 0; };
    menu.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return;
        const r = menu.getBoundingClientRect(), zona = Math.min(90, r.width * .3);
        const esquerda = (r.left + zona - e.clientX) / zona, direita = (e.clientX - (r.right - zona)) / zona;
        velocidade = esquerda > 0 ? -(1 + esquerda * 5) : direita > 0 ? 1 + direita * 5 : 0;
        if (!velocidade) pararMenu();
        else if (!passo) { posicao = menu.scrollLeft; passo = requestAnimationFrame(deslizar); }
    });
    menu.addEventListener('pointerleave', pararMenu);
    menu.addEventListener('pointerdown', pararMenu);
    menu.addEventListener('scroll', () => menu.classList.toggle('deslizado', menu.scrollLeft > 2), { passive: true });
    addEventListener('resize', medirMenu);
    document.fonts?.ready.then(medirMenu);

    function abrir(p) {
        plano = p;
        const atual = +p.inicio === +semanaDe(hoje);
        dia = atual ? (hoje.getDay() + 6) % 7 : 0;
        $('tr-semana').textContent = 'Semana de ' + intervalo(p);
        $('tr-epoca').textContent = [p.numero && 'Plano n.º ' + p.numero, p.epoca && 'Época ' + p.epoca].filter(Boolean).join(' · ');
        $('tr-aviso').textContent = p.aviso;
        $('tr-aviso').hidden = !p.aviso;
        const passado = somar(p.inicio, 6) < hoje;
        $('tr-desatualizado').textContent = 'O plano desta semana ainda não foi publicado. Este é o da semana de ' + intervalo(p) + '.';
        $('tr-desatualizado').hidden = !passado;

        const semanas = $('tr-semanas');
        semanas.hidden = planos.length < 2;
        semanas.replaceChildren(...planos.map(x => {
            const b = el('button', '', +x.inicio === +semanaDe(hoje) ? 'Esta semana' : intervalo(x));
            b.type = 'button'; b.setAttribute('aria-pressed', x === p);
            b.addEventListener('click', () => abrir(x));
            return b;
        }));

        const linhas = p.seccoes.flatMap(s => s.linhas.filter(l => !l.servico));
        if (!linhas.some(l => l.id === escalao)) escalao = '';
        const grupos = linhas.filter((l, i) => linhas.findIndex(x => x.id === l.id) === i);
        opcoes = [{ id: '', nome: 'Todos' }, ...grupos].map(l => {
            const a = el('a', '', l.nome);
            a.href = '#' + l.id; a.dataset.id = l.id; a.dataset.texto = l.nome;
            return a;
        });
        const risco = el('span', 'section-dropdown__barra');
        risco.setAttribute('aria-hidden', 'true');
        menu.replaceChildren(...opcoes, risco);

        $('tr-dias').replaceChildren(...DIAS.map((d, i) => {
            const b = el('button', eHoje(i) ? 'hoje' : ''); b.type = 'button';
            b.append(el('span', '', d.slice(0, 3)), el('b', '', String(somar(p.inicio, i).getDate())));
            b.setAttribute('aria-label', d + ', ' + somar(p.inicio, i).getDate() + (eHoje(i) ? ', hoje' : ''));
            b.addEventListener('click', () => { dia = i; desenhar(); });
            return b;
        }));

        apoio();
        desenhar();
    }

    const daHash = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
    $('tr-imprimir').addEventListener('click', () => print());
    addEventListener('hashchange', () => { if (plano) { escalao = plano.seccoes.some(s => s.linhas.some(l => l.id === daHash() && !l.servico)) ? daHash() : ''; desenhar(); } });

    carregar().then(lista => {
        planos = lista.filter(Boolean).sort((a, b) => a.inicio - b.inicio);
        if (!planos.length) {
            $('tr-plano').replaceChildren(el('p', 'tr-espera', 'O plano não está disponível neste momento. Tenta mais tarde ou liga para o 291 934 017.'));
            document.querySelector('.tr-fundo').hidden = true;
            return;
        }
        escalao = daHash();
        // a semana em que estamos; se não houver, a seguinte; se não, a última
        abrir(planos.find(p => +p.inicio === +semanaDe(hoje)) || planos.find(p => p.inicio > hoje) || planos[planos.length - 1]);
        menu.classList.add('aberto');
        dropdown.classList.add('menu-aberto', 'barra-no-menu');
        medirMenu();
    });
})();
