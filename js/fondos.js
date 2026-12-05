(function () {
    var CLAVE = "fondoMesActivo";
    var CARPETA = "fondos/";
    var ARCHIVOS = {
        1: "01.jpg",
        2: "02.jpg",
        3: "03.jpg",
        4: "04.jpg",
        5: "05.jpg",
        6: "06.jpg",
        7: "07.jpg",
        8: "08.jpg",
        9: "09.jpg",
        10: "10.jpg",
        11: "11.jpg",
        12: "12.jpg"
    };
    var NOMBRES = {
        1: "Reyes Magos",
        2: "Carnavales",
        3: "Día Internacional de la Mujer",
        4: "Pascua",
        5: "Día de la Madre",
        6: "Día del Padre",
        7: "Fiestas Patrias",
        8: "Invierno",
        9: "Primavera",
        10: "Octubre",
        11: "Todos Santos",
        12: "Navidad"
    };

    function mesActual() {
        return new Date().getMonth() + 1;
    }

    function rutaMes(mes) {
        return CARPETA + (ARCHIVOS[mes] || ARCHIVOS[1]);
    }

    function preferenciaActiva() {
        var valor = localStorage.getItem(CLAVE);
        if (valor === null) return true;
        return valor === "1";
    }

    function guardarPreferencia(activo) {
        localStorage.setItem(CLAVE, activo ? "1" : "0");
    }

    function asegurarCapa() {
        var capa = document.getElementById("fondoMesCapa");
        if (!capa) {
            capa = document.createElement("div");
            capa.id = "fondoMesCapa";
            document.body.insertBefore(capa, document.body.firstChild);
        }
        return capa;
    }

    function aplicarFondo(activo) {
        var mes = mesActual();
        var capa = asegurarCapa();
        var btn = document.getElementById("btnFondoMes");
        capa.style.backgroundImage = 'url("' + rutaMes(mes) + '")';
        if (activo) {
            capa.classList.add("fondo-mes-activo");
            document.body.classList.add("fondo-mes-on");
            if (btn) {
                btn.classList.add("active");
                btn.title = "Desactivar fondo: " + (NOMBRES[mes] || "");
                btn.setAttribute("aria-pressed", "true");
            }
        } else {
            capa.classList.remove("fondo-mes-activo");
            document.body.classList.remove("fondo-mes-on");
            if (btn) {
                btn.classList.remove("active");
                btn.title = "Activar fondo: " + (NOMBRES[mes] || "");
                btn.setAttribute("aria-pressed", "false");
            }
        }
    }

    function alternar() {
        var activo = !preferenciaActiva();
        guardarPreferencia(activo);
        aplicarFondo(activo);
    }

    document.addEventListener("DOMContentLoaded", function () {
        var btn = document.getElementById("btnFondoMes");
        if (!btn) return;
        btn.addEventListener("click", alternar);
        aplicarFondo(preferenciaActiva());
    });
})();
