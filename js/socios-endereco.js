// Endereço do programa da Google Sheet dos sócios (folha "Instruções"): começa por https://script.google.com/ e acaba em /exec
// Serve a zona de sócio (socios.html) e o cartão instalado no telemóvel (cartao.html).
// Enquanto estiver vazio, a zona de sócio mostra os dados de exemplo da pasta dados/ e não aceita pedidos.
const URL_SOCIOS = 'https://script.google.com/macros/s/AKfycbxYK8tetTm8_e0y5AD9a0NllZGi_8orON4fsmswDVpG7yQcZB-iLSCPjGXgIJ_b6pntog/exec';

// text/plain evita o pedido prévio de CORS, a que o Google não responde
async function pedirSocios(pedido) {
    if (!URL_SOCIOS) return { ok: false, erro: 'A zona de sócio ainda não está ativa. Liga para o 291 934 017.' };
    const res = await fetch(URL_SOCIOS, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(pedido)
    });
    return res.json();
}
