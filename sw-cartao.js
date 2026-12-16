// Cartão de sócio instalado: deixa-o abrir sem rede. Só trata de cartao.html.
// Vai sempre à rede primeiro; a cópia guardada só serve quando não há ligação.
// A resposta do clube (Google) nunca passa por aqui: sem rede, o cartão não aparece como válido.
const CAIXA = 'cartao-grcc-10';
const FICHEIROS = ['cartao.html', 'css/foundation.css', 'css/app.css', 'css/cartao-app.css', 'js/socios-endereco.js', 'js/cartao-socio.js', 'js/cartao-app.js', 'js/wifi.js',
    'Gilroy-Regular.ttf', 'Gilroy-Bold.ttf', 'LibreBarcode128Text.woff2', 'images/socios/cartao-classico.webp', 'images/socios/cartao-jovem.webp',
    'images/socios/cartao-atleta.webp', 'images/socios/cartao-premium.webp', 'images/socios/cartao-verso.webp', 'images/socios/senha.webp', 'images/socios/app-classico-192.png'];

self.addEventListener('install', e => {
    self.skipWaiting();
    // um ficheiro que falte não pode impedir a instalação nem as notificações
    e.waitUntil(caches.open(CAIXA).then(c => Promise.allSettled(FICHEIROS.map(f => c.add(f)))));
});
self.addEventListener('activate', e => e.waitUntil(
    caches.keys().then(nomes => Promise.all(nomes.filter(n => n.startsWith('cartao-grcc-') && n !== CAIXA).map(n => caches.delete(n)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
    if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
    e.respondWith((async () => {
        const caixa = await caches.open(CAIXA);
        try {
            const r = await fetch(e.request, { signal: AbortSignal.timeout(6000) });
            if (r.ok && r.status === 200) e.waitUntil(caixa.put(e.request, r.clone()));
            return r;
        } catch (err) {
            const guardado = await caixa.match(e.request, { ignoreSearch: true });
            if (guardado) return guardado;
            throw err;
        }
    })());
});

// notificações: o conteúdo vem cifrado do clube (Codigo-Socios.gs, enviarPush)
self.addEventListener('push', e => {
    let a = {};
    try { a = e.data.json(); } catch { /* sem conteúdo: mostra-se o aviso geral */ }
    const avisar = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.forEach(c => c.postMessage('cartao')));
    e.waitUntil(Promise.all([avisar, self.registration.showNotification(a.titulo || 'GRC Canicense', {
        body: a.texto || 'Há novidades do clube.', icon: 'images/socios/app-classico-192.png', badge: 'images/socios/app-sinal.png', lang: 'pt-PT',
        tag: a.id || 'grcc', data: { ligacao: /^https:\/\//.test(a.ligacao) ? a.ligacao : 'cartao.html?app=1' }
    })]));
});
self.addEventListener('notificationclick', e => {
    e.notification.close();
    e.waitUntil(self.clients.openWindow(e.notification.data.ligacao));
});
