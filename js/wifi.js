// Código do Wi-Fi dos jogos em casa. Usado no cartão instalado (cartao.html) e em wifi.html.
// Os códigos vêm da folha Wi-Fi. Cada um dá para um aparelho: quem o garante é o equipamento da rede.
async function pedirWifi(pedido, caixa, botao, erro) {
    botao.disabled = true;
    erro.textContent = '';
    try {
        const r = await pedirSocios({ acao: 'wifi', ...pedido });
        if (!r.ok) { erro.textContent = r.erro; return false; }
        const dados = document.createElement('dl'), nota = document.createElement('p');
        dados.className = 'wifi-codigo';
        [['Rede', r.rede], ['O teu código', r.senha]].filter(l => l[1]).forEach(([nome, valor]) => {
            const dt = document.createElement('dt'), dd = document.createElement('dd');
            dt.textContent = nome;
            dd.textContent = valor;
            dados.append(dt, dd);
        });
        nota.textContent = 'Liga-te à rede e escreve o código. Vale só para hoje e para um aparelho.';
        caixa.replaceChildren(dados, nota);
        botao.textContent = 'Copiar código';
        botao.onclick = async e => {
            e.preventDefault();
            e.stopImmediatePropagation();
            try { await navigator.clipboard.writeText(r.senha); botao.textContent = 'Copiado'; } catch { getSelection().selectAllChildren(dados.lastElementChild); }
        };
        return true;
    } catch (err) {
        console.error('wifi.js:', err);
        erro.textContent = 'Sem ligação ao clube. Usa os dados móveis para veres o código.';
        return false;
    } finally {
        botao.disabled = false;
    }
}

const formWifi = document.getElementById('form-wifi');
if (formWifi) formWifi.addEventListener('submit', async e => {
    e.preventDefault();
    const botao = formWifi.querySelector('button');
    const certo = await pedirWifi({ numero: formWifi.elements.numero.value.trim(), digitos: formWifi.elements.digitos.value.trim() },
        document.getElementById('wifi-dados'), botao, formWifi.querySelector('.erro'));
    if (certo) formWifi.querySelectorAll('label, input').forEach(c => { c.hidden = true; c.required = false; });
});
