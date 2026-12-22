
const menuItems = [
    {
        title: "Home",
        url: "index.html"
    },
    {
        title: "Clube",
        submenu: [
            { title: "História", url: "historia.html" },
            { title: "Palmarés", url: "palmares.html" },
            { title: "Estádio GRCC", url: "estadio-102.html" },
            { title: "Presidente", url: "presidente.html" },
            { title: "Institucional", url: "institucional.html" }
        ]
    },
    {
        title: "Futebol",
        submenu: [
            { title: "Seniores", url: "futebol-Seniores.html" },
            { title: "Infantis | Sub 12 e Sub 13", url: "futebol-Sub-12-e-13.html" },
            { title: "Iniciados | Sub 15", url: "futebol-Sub-15.html" },
            { title: "Juvenis | Sub 17", url: "futebol-Sub-17.html" },
            { title: "Juniores | Sub 19", url: "futebol-Sub-19.html" },
            { title: "Masters | +35", url: "futebol-+35.html" },
            { title: "Veteranos | +45", url: "futebol-+45.html" },
            { title: "Walking Football | +55", url: "futebol-+55.html" }
        ]
    },
    {
        title: "Agenda",
        submenu: [
            { title: "Treinos", url: "treinos.html" },
            { title: "Calendário de jogos", url: "calendario.html" },
            { title: "Eventos", url: "eventos.html" }
        ]
    },
    {
        title: "Notícias",
        url: "noticias.html"
    },
    {
        title: "Modalidades",
        submenu: [
            { title: "Atletismo", url: "atletismo.html" },
            { title: "Bilhar", url: "bilhar.html" },
            { title: "Padel", url: "padel.html" }
        ]
    },
    {
        title: "Loja",
        url: "loja.html"
    },
    {
        title: "Sócios",
        url: "socios.html"
    },
    {
        title: "Corporate",
        url: "corporate.html"
    }
];

const currentPage = window.location.pathname.split("/").pop() || "index.html";

function generateMenu(items, mobile = false) {
    return `
        <ul>
            ${items.map(item => {
        const hasSubmenu = !!item.submenu;

        const isActive = item.url
            ? currentPage === item.url
            : item.submenu?.some(sub => currentPage === sub.url);

        return `
                    <li class="${[
                hasSubmenu ? "has-submenu" : "",
                isActive ? "active-page" : ""
            ].filter(Boolean).join(" ")}">

                        <a ${item.url ? `href="${item.url}"` : ""}
                           title="${item.title}"
                           ${mobile && hasSubmenu
                ? 'aria-haspopup="true" aria-expanded="false"'
                : ""}>
                            ${item.title}
                        </a>

                        ${hasSubmenu ? `
                            <ul class="submenu">
                                ${item.submenu.map(sub => `
                                    <li class="${currentPage === sub.url ? "active-page" : ""}">
                                        <a href="${sub.url}" title="${sub.title}">
                                            ${sub.title}
                                        </a>
                                    </li>
                                `).join("")}
                            </ul>
                        ` : ""}
                    </li>
                `;
    }).join("")}
        </ul>
    `;
}

document.querySelector("#header").innerHTML = `
    <div class="main-menu">
        <div class="main-menu-left">

            <div class="main-menu-left-1">
                <a href="index.html" title="Home">
                    <img src="images/GRCC_header.png" alt="GRCC Logo">
                </a>
            </div>

            <div class="main-menu-left-2 show-for-large">
                ${generateMenu(menuItems)}
            </div>

        </div>

        <div class="main-menu-right hide-for-large">
            <div class="hamburger">
                <span></span>
                <span></span>
                <span></span>
                <span></span>
            </div>
        </div>
    </div>

    <div class="drop-down-menu-bg hide-for-large">
        <div class="drop-down-menu">
            ${generateMenu(menuItems, true)}
        </div>
    </div>
`;
