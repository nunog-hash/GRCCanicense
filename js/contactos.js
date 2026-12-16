/* =========================================================
   CONTACTOS (ligados a uma folha Google, como a loja)
   ---------------------------------------------------------
   Contactos, assuntos e o e-mail de confirmação editam-se na
   folha. O passo a passo está no LEIA-ME.
   ========================================================= */

// Endereço do programa da folha: começa por https://script.google.com/ e acaba em /exec
// Enquanto estiver vazio, as mensagens seguem pelo FormSubmit, sem e-mail de confirmação do clube.
const URL_CONTACTOS = 'https://script.google.com/macros/s/AKfycbyRmG6mPlzD3UVfmjj2zK1DynFK4U20jWK24PvInV1qFdjTDyFsD2gSw_vihoxs8Z9G/exec';

/* ---------- não é preciso mexer daqui para baixo ---------- */

(() => {
    const $ = id => document.getElementById(id);
    const form = $('ct-form');

    // "Visita-nos": no telemóvel segue para as direções do Google Maps; com rato, desce até ao mapa da página
    $('ct-visita')?.addEventListener('click', e => {
        if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        e.preventDefault();
        $('ct-mapa').scrollIntoView({ block: 'center', behavior: 'smooth' });
    });

    if (!form || !URL_CONTACTOS) return;

    const LIMITE_ANEXO = 9 * 1024 * 1024;
    const botao = $('ct-enviar'), erro = $('ct-erro'), anexo = $('ct-anexo'), telefone = $('ct-telefone');
    let referencia = novaReferencia();

    /* ---------- o que vem da folha ---------- */

    (async () => {
        try {
            const res = await fetch(URL_CONTACTOS, { signal: AbortSignal.timeout(30000) });
            const dados = await res.json();
            if (!dados.ok) throw new Error(dados.erro);
            document.querySelectorAll('[data-ct]').forEach(n => {
                const campo = n.dataset.ct;
                if (!(campo in dados.pagina)) return;
                const valor = dados.pagina[campo];
                if (campo === 'Título') {
                    if (valor) n.replaceChildren(...valor.split(/\r?\n/).filter(l => l.trim()).flatMap(l => [Object.assign(document.createElement('span'), { textContent: l.trim() }), ' ']));
                    return;
                }
                n.textContent = valor;
                if (campo === 'Telefone') n.href = 'tel:' + valor.replace(/[^\d+]/g, '').replace(/^(?=[29]\d{8}$)/, '+351');
                if (campo === 'E-mail') n.href = 'mailto:' + valor;
                (campo === 'Nota do telefone' || campo === 'Texto de entrada' ? n : n.closest('div')).hidden = !valor;
            });
            const destino = dados.pagina['Destino no Google Maps'];
            if (destino) document.querySelectorAll('[data-direcoes]').forEach(a => {
                a.href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destino);
            });
            if (dados.assuntos.length) {
                const lista = $('ct-assunto'), escolhido = lista.value;
                lista.replaceChildren(new Option('Escolhe um assunto', ''), ...dados.assuntos.map(a => new Option(a, a)));
                if (dados.assuntos.includes(escolhido)) lista.value = escolhido;
            }
        } catch (e) {
            console.error('contactos.js: a folha não respondeu', e); // ficam os dados escritos na página
        }
    })();

    /* ---------- validação ---------- */

    const validarTelefone = () => {
        const ok = /^\+?[\d\s().-]+$/.test(telefone.value) && telefone.value.replace(/\D/g, '').length >= 9;
        telefone.setCustomValidity(!telefone.value || ok ? '' : 'Escreve um número com pelo menos 9 algarismos.');
    };
    telefone.addEventListener('input', validarTelefone);
    validarTelefone();

    anexo.addEventListener('change', () => {
        const f = anexo.files[0];
        let aviso = '';
        if (f && !/\.(pdf|jpe?g|png)$/i.test(f.name)) aviso = 'Escolhe um ficheiro PDF, JPG ou PNG.';
        else if (f && f.size > LIMITE_ANEXO) aviso = 'O ficheiro tem mais de 9 MB. Escolhe um mais pequeno.';
        anexo.setCustomValidity(aviso);
        if (aviso) anexo.reportValidity();
    });

    function novaReferencia() {
        const d = new Date(), letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const acaso = crypto.getRandomValues(new Uint8Array(5));
        return 'C' + String(d.getDate()).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0') + '-' + [...acaso].map(n => letras[n % 32]).join('');
    }

    function lerAnexo() {
        const f = anexo.files[0];
        if (!f) return null;
        return new Promise((resolve, reject) => {
            const leitor = new FileReader();
            leitor.onload = () => resolve({ nome: f.name, dados: leitor.result.split(',')[1] });
            leitor.onerror = () => reject(leitor.error);
            leitor.readAsDataURL(f);
        });
    }

    /* ---------- envio ---------- */

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (botao.disabled) return;
        const v = nome => form.elements[nome].value.trim();
        erro.textContent = '';
        botao.disabled = true;
        botao.textContent = 'A enviar…';
        try {
            // text/plain evita o pedido prévio de CORS, a que o Google não responde
            const res = await fetch(URL_CONTACTOS, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    referencia, nome: v('name'), telefone: v('phone'), email: v('email'), assunto: v('assunto'),
                    mensagem: v('message'), armadilha: v('_honey'), anexo: await lerAnexo()
                })
            });
            const r = await res.json();
            if (r.ok) concluir(v('email'), r.confirmacao);
            else erro.textContent = r.erro;
        } catch (err) {
            console.error('contactos.js: envio falhou', err);
            // repetir é seguro: a mesma referência nunca é registada duas vezes
            erro.textContent = 'Não conseguimos confirmar o envio. Verifica a ligação à internet e carrega outra vez em enviar.';
        }
        botao.disabled = false;
        botao.textContent = 'Enviar mensagem';
    });

    /* ---------- janela "Enviado" ---------- */

    const janela = $('ct-janela');

    // confirmacao: 'enviada', 'desligada' ou 'falhou'
    function concluir(email, confirmacao) {
        $('ct-janela-ref').textContent = referencia;
        $('ct-janela-texto').textContent = confirmacao === 'enviada'
            ? `Recebemos a tua mensagem e enviámos uma confirmação para ${email}. Se não a vires, procura no spam.`
            : confirmacao === 'falhou' ? 'Recebemos a tua mensagem, mas não conseguimos enviar o e-mail de confirmação. Guarda a referência.'
                : 'Recebemos a tua mensagem. Respondemos-te por e-mail.';
        referencia = novaReferencia();
        form.reset();
        janela.showModal();
    }

    const sair = () => { location.href = 'index.html'; };
    $('ct-x').addEventListener('click', sair);
    $('ct-fechar').addEventListener('click', sair);
    janela.addEventListener('cancel', e => { e.preventDefault(); sair(); }); // tecla Esc
    $('ct-nova').addEventListener('click', () => { janela.close(); $('ct-nome').focus(); });
})();
