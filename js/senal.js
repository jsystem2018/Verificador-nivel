/* ========== SNR / NIVELES EMTA ========== */

var RANGO_COLOR = { verde: 0, amarillo: 1, naranja: 2, rojo: 3 };
var NOMBRE_COLOR = {
    verde: "Óptimo",
    amarillo: "Aceptable",
    naranja: "Precaución",
    rojo: "Fuera de rango"
};
var TITULO_DICTAMEN = {
    verde: "SE VALIDA",
    amarillo: "SE VALIDA CON SEGUIMIENTO",
    naranja: "NO SE VALIDA",
    rojo: "NO SE VALIDA"
};

function peorColor(a, b) {
    if (!a) return b;
    if (!b) return a;
    return RANGO_COLOR[a] >= RANGO_COLOR[b] ? a : b;
}

function redondear(n, decimales) {
    var factor = Math.pow(10, decimales);
    return Math.round(n * factor) / factor;
}

function fmtDb(n) {
    return redondear(n, 1).toFixed(1);
}

function extraerNumeros(fragmento) {
    var re = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+,\d{1,2}(?!\d)|-?\d+(?:\.\d+)?/g;
    var encontrados = [];
    var coincidencia;
    while ((coincidencia = re.exec(fragmento)) !== null) {
        var token = coincidencia[0];
        var numero;
        if (/^\d{1,3}(?:,\d{3})+/.test(token)) numero = parseFloat(token.replace(/,/g, ""));
        else if (token.indexOf(",") !== -1) numero = parseFloat(token.replace(",", "."));
        else numero = parseFloat(token);
        if (!isNaN(numero)) encontrados.push(numero);
    }
    return encontrados;
}

function recortarBloqueModem(texto) {
    var inicio = /datos\s+del\s+m[oó]dem\s+por\s+cable/i.exec(texto);
    var bloque = inicio ? texto.slice(inicio.index) : texto;
    var fin = /(?:\bdiagn[oó]stico\s+snmp\b|\btraceroute\b|\bsuscripciones\b|\bdispositivos\b|\bhistorial\b|\bping\b(?!\s*s))/i.exec(bloque);
    if (fin && fin.index > 40) bloque = bloque.slice(0, fin.index);
    return bloque;
}

function localizarFilas(texto) {
    texto = recortarBloqueModem(texto);
    var marcas = [
        { id: "velDs", re: /velocidad\s*d\s*\/\s*s(?:\s*\([^)]*\))?|velocidad\s*downstream|\bvel(?:ocidad)?\s*ds\b/i },
        { id: "velUs", re: /velocidad\s*u\s*\/\s*s(?:\s*\([^)]*\))?|velocidad\s*upstream|\bvel(?:ocidad)?\s*us\b/i },
        { id: "velBw", re: /\bBW\b/i },
        { id: "snrUs", re: /u\s*\/\s*s\s*snr|snr\s*u\s*\/\s*s|snr\s*upstream|\bsnr\s*us\b|\bus\s*snr\b/i },
        { id: "snrDs", re: /d\s*\/\s*s\s*snr(?:\s*\([^)]*\))?|snr\s*d\s*\/\s*s|snr\s*downstream|\bsnr\s*ds\b|\bds\s*snr\b/i },
        { id: "potDs", re: /potencia\s*downstream(?:\s*\([^)]*\))?|potencia\s*d\s*\/\s*s|\bpotencia\s*ds\b/i },
        { id: "potUs", re: /potencia\s*upstream(?:\s*\([^)]*\))?|potencia\s*u\s*\/\s*s|\bpotencia\s*us\b/i },
        { id: "firmware", re: /versi[oó]n\s+de\s+firmware|\bfirmware\b/i },
        { id: "compensacion", re: /compensaci[oó]n(?:\s+de\s+tiempo)?/i },
        { id: "actividad", re: /tiempo\s+de\s+actividad/i },
        { id: "modelo", re: /\bmodelo\b/i }
    ];
    var hallados = [];
    marcas.forEach(function (marca) {
        var coincidencia = marca.re.exec(texto);
        if (coincidencia) {
            hallados.push({ id: marca.id, index: coincidencia.index, largo: coincidencia[0].length });
        }
    });
    hallados.sort(function (a, b) { return a.index - b.index; });

    var datos = {
        velDs: [], velUs: [], snrUs: [], snrDs: [], potDs: [], potUs: [],
        textos: { firmware: "", compensacion: "", actividad: "", modelo: "" }
    };
    for (var i = 0; i < hallados.length; i++) {
        var actual = hallados[i];
        var hasta = i + 1 < hallados.length ? hallados[i + 1].index : texto.length;
        var fragmento = texto.slice(actual.index + actual.largo, hasta);
        if (datos.textos && Object.prototype.hasOwnProperty.call(datos.textos, actual.id)) {
            datos.textos[actual.id] = fragmento.replace(/^\s*(?:\([^)]*\)\s*)?:?\s*/, "").trim();
            continue;
        }
        var numeros = extraerNumeros(fragmento);
        if (actual.id === "velBw") {
            if (!datos.velDs.length) datos.velDs = numeros.slice(0, 1);
        } else if (actual.id === "velDs" || actual.id === "velUs" || actual.id === "snrUs" || actual.id === "potUs") {
            // En Hygeia estas filas traen un solo valor.
            datos[actual.id] = numeros.slice(0, 1);
        } else {
            datos[actual.id] = numeros;
        }
    }
    return datos;
}

function mediana(valores) {
    var ordenados = valores.slice().sort(function (a, b) { return a - b; });
    var medio = Math.floor(ordenados.length / 2);
    if (ordenados.length % 2) return ordenados[medio];
    return (ordenados[medio - 1] + ordenados[medio]) / 2;
}

function esPortadoraDocsis31(valor) {
    return Math.abs(valor) < 0.000001;
}

function analizarDispersionDs(valores) {
    var indicesDocsis = [];
    valores.forEach(function (valor, indice) {
        if (esPortadoraDocsis31(valor)) indicesDocsis.push(indice);
    });

    // Solo un 0.0 se trata como DOCSIS 3.1 (el último); los 0.0 extras sí se comparan.
    var indiceDocsisIgnorado = indicesDocsis.length ? indicesDocsis[indicesDocsis.length - 1] : -1;

    var indicesAnalizar = [];
    valores.forEach(function (_valor, indice) {
        if (indice !== indiceDocsisIgnorado) indicesAnalizar.push(indice);
    });

    var saltos = [];
    var idsFuera = {};
    var maxConsecutiva = 0;
    var maxSaltoFuera = 0;
    for (var i = 0; i < indicesAnalizar.length - 1; i++) {
        var a = indicesAnalizar[i];
        var b = indicesAnalizar[i + 1];
        var diff = redondear(Math.abs(valores[b] - valores[a]), 2);
        if (diff > maxConsecutiva) maxConsecutiva = diff;
        if (diff > 4.9) {
            saltos.push({ a: a, b: b, diff: diff });
            // Solo la portadora de origen del salto (ej. P1 si P1-P2 > 4.9 y P2-P3 está bien)
            idsFuera[a] = true;
            if (diff > maxSaltoFuera) maxSaltoFuera = diff;
        }
    }

    var portadorasConDiff = Object.keys(idsFuera).length;
    var color = "verde";
    // Rechazo solo con 4 o más portadoras en salto > 4.9; con 1–3 se valida con seguimiento.
    if (portadorasConDiff >= 4 || saltos.length >= 4) color = "rojo";
    else if (portadorasConDiff > 0 || saltos.length > 0) color = "amarillo";
    else if (maxConsecutiva > 3) color = "amarillo";

    return {
        idsFuera: idsFuera,
        saltos: saltos,
        portadorasConDiff: portadorasConDiff,
        maxConsecutiva: maxConsecutiva,
        // Mayor salto entre los que superan 4.9 (no se suman portadoras ni saltos)
        maxSaltoFuera: maxSaltoFuera,
        diferencia: maxSaltoFuera || maxConsecutiva,
        color: color,
        indicesDocsis: indicesDocsis,
        indiceDocsisIgnorado: indiceDocsisIgnorado
    };
}

function claseSnrDs(valor) {
    if (valor >= 36) return "verde";
    if (valor >= 33.5) return "amarillo";
    if (valor > 33) return "naranja";
    return "rojo";
}

function claseSnrUs(valor) {
    if (valor >= 33) return "verde";
    if (valor > 28) return "amarillo";
    if (valor >= 25) return "naranja";
    return "rojo";
}

function clasePotDs(valor) {
    if (valor >= -10 && valor <= 15) return "verde";
    if (valor >= -15 && valor <= 20.9) return "amarillo";
    if ((valor >= -18 && valor < -15) || (valor > 20.9 && valor <= 24)) return "naranja";
    return "rojo";
}

function clasePotUs(valor) {
    if (valor >= 40 && valor <= 49) return "verde";
    if (valor >= 36.1 && valor <= 52.9) return "amarillo";
    if ((valor >= 33 && valor < 36.1) || (valor > 52.9 && valor <= 55)) return "naranja";
    return "rojo";
}

function aMegabytes(valor, forzarKbps) {
    var yaEnMb = !forzarKbps && Math.abs(valor) < 1000;
    var mb = yaEnMb ? valor : valor / 1000;
    var entero = Math.abs(mb - Math.round(mb)) < 0.001;
    var texto = entero ? String(Math.round(mb)) : redondear(mb, 1).toFixed(1);
    var color = "verde";
    if (mb < 1) color = "rojo";
    else if (!entero) color = "amarillo";
    return { mb: mb, texto: texto, color: color, yaEnMb: yaEnMb, origen: valor, entero: entero };
}

function minimo(valores) {
    return Math.min.apply(null, valores);
}

function maximo(valores) {
    return Math.max.apply(null, valores);
}

function crearCheck(color) {
    var marca = document.createElement("span");
    marca.className = "senal-check senal-check-" + color;
    marca.title = NOMBRE_COLOR[color];
    marca.setAttribute("role", "img");
    marca.setAttribute("aria-label", NOMBRE_COLOR[color]);
    return marca;
}

function crearFila(color, titulo, detalle) {
    var fila = document.createElement("div");
    fila.className = "senal-fila";
    fila.appendChild(crearCheck(color));
    var cuerpo = document.createElement("div");
    var tituloEl = document.createElement("div");
    tituloEl.className = "senal-fila-titulo";
    tituloEl.textContent = titulo;
    var detalleEl = document.createElement("div");
    detalleEl.className = "senal-fila-detalle";
    detalleEl.textContent = detalle;
    cuerpo.appendChild(tituloEl);
    cuerpo.appendChild(detalleEl);
    fila.appendChild(cuerpo);
    return fila;
}

function crearChips(valores, colorDe, unidad) {
    var caja = document.createElement("div");
    caja.className = "senal-chips";
    valores.forEach(function (valor, indice) {
        var color = colorDe(valor, indice);
        var chip = document.createElement("span");
        chip.className = "senal-chip senal-chip-" + color;
        chip.title = "Portadora " + (indice + 1) + ": " + fmtDb(valor) + " " + unidad + ". " + NOMBRE_COLOR[color];
        chip.appendChild(crearCheck(color));
        var numero = document.createElement("span");
        numero.textContent = fmtDb(valor);
        chip.appendChild(numero);
        caja.appendChild(chip);
    });
    return caja;
}

function crearBloque(titulo, nota) {
    var bloque = document.createElement("section");
    bloque.className = "senal-bloque";
    var encabezado = document.createElement("h4");
    encabezado.textContent = titulo;
    bloque.appendChild(encabezado);
    if (nota) {
        var parrafo = document.createElement("p");
        parrafo.className = "senal-bloque-nota";
        parrafo.textContent = nota;
        bloque.appendChild(parrafo);
    }
    return bloque;
}

function crearAlerta(color, texto) {
    var alerta = document.createElement("article");
    alerta.className = "senal-alerta senal-alerta-" + color;
    alerta.appendChild(crearCheck(color));
    var parrafo = document.createElement("p");
    parrafo.textContent = texto;
    alerta.appendChild(parrafo);
    return alerta;
}

function detalleVelocidad(lado, lectura) {
    if (lectura.color === "rojo") {
        return lado + ": " + lectura.origen + " kbps = " + lectura.texto + " MB. No es proporcional a un plan de datos. En el módem el plan se ve como las megas seguidas de 000.";
    }
    if (lectura.yaEnMb) {
        return lado + ": " + lectura.texto + " MB. El valor ya estaba en megas. Confirma que coincida con el plan contratado.";
    }
    if (!lectura.entero) {
        return lectura.origen + " kbps = " + lectura.texto + " MB. No cierra en megas enteras. El plan debe verse como las megas contratadas seguidas de 000, por ejemplo 420 MB = 420000 kbps.";
    }
    return lectura.origen + " kbps = " + lectura.texto + " MB. Formato de plan (megas + 000). Confirma que coincida con el plan contratado.";
}

function mensajeVelocidad(lado, lectura) {
    if (lectura.color === "rojo") {
        return "La velocidad " + lado + " equivale a " + lectura.texto + " MB. No es proporcional a un plan de datos, así que no se valida la provisión. Revisa el plan contratado y que el módem haya tomado el ancho: en kbps se ve como las megas seguidas de 000.";
    }
    return "La velocidad " + lado + " equivale a " + lectura.texto + " MB (" + lectura.origen + (lectura.yaEnMb ? " MB" : " kbps") + ") y no cierra en megas enteras. Confirma que sea proporcional al plan contratado antes de validar. Ejemplo de formato correcto: 420 MB = 420000 kbps.";
}

function abrirModalSenal() {
    var cuerpo = document.getElementById("senalModalCuerpo");
    if (!cuerpo || !cuerpo.childElementCount) return;
    document.getElementById("modalSenal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
}

function cerrarModalSenal() {
    var modal = document.getElementById("modalSenal");
    if (!modal) return;
    modal.classList.add("hidden");
    document.body.style.overflow = "";
}

function pintarResumen(color, texto) {
    var resultado = document.getElementById("resultadoSNR");
    resultado.className = "senal-resultado senal-res-" + color;
    resultado.textContent = texto + " · clic para ver el detalle";
}

function renderModal(datos, avisoLista) {
    var cuerpo = document.getElementById("senalModalCuerpo");
    cuerpo.innerHTML = "";

    var colorGeneral = null;
    var filas = [];

    function sumar(color) {
        colorGeneral = peorColor(colorGeneral, color);
        return color;
    }

    function valoresConCheck(valores, colorDe) {
        var caja = document.createElement("div");
        caja.className = "senal-valores";
        valores.forEach(function (valor, indice) {
            if (indice) caja.appendChild(document.createTextNode(", "));
            var color = colorDe(valor, indice);
            var dato = document.createElement("span");
            dato.className = "senal-dato";
            if (color === "naranja" || color === "rojo") {
                dato.className += " senal-dato-fuera senal-dato-" + color;
            }
            var numero = document.createElement("span");
            numero.textContent = fmtDb(valor);
            dato.appendChild(numero);
            dato.appendChild(crearCheck(color));
            caja.appendChild(dato);
        });
        return caja;
    }

    if (datos.velDs.length || datos.velUs.length) {
        [
            { etiqueta: "Velocidad D / S (kbps)", valores: datos.velDs, nombre: "de bajada" },
            { etiqueta: "Velocidad U / S (Kbps)", valores: datos.velUs, nombre: "de subida" }
        ].forEach(function (canal) {
            if (!canal.valores.length) return;
            var lectura = aMegabytes(canal.valores[0], true);
            sumar(lectura.color);
            var valor = document.createElement("div");
            valor.className = "senal-valores";
            valor.textContent = String(lectura.origen);
            filas.push({
                etiqueta: canal.etiqueta,
                valor: valor,
                color: lectura.color,
                resultado: lectura.texto + " MB",
                nota: (lectura.color === "verde") ? "" : mensajeVelocidad(canal.nombre, lectura)
            });
        });
    }

    if (datos.snrUs.length) {
        var peorUs = datos.snrUs.reduce(function (acc, valor) {
            return peorColor(acc, claseSnrUs(valor));
        }, null);
        sumar(peorUs);
        filas.push({
            etiqueta: "U/S SNR",
            valor: valoresConCheck(datos.snrUs, function (valor) { return claseSnrUs(valor); }),
            color: peorUs,
            resultado: NOMBRE_COLOR[peorUs],
            nota: (peorUs === "naranja" || peorUs === "rojo")
                ? "El SNR upstream está en " + fmtDb(minimo(datos.snrUs)) + " dB. Para validar tiene que ser mayor a 28 dB. Por debajo de ese valor el retorno llega con ruido a la CMTS (ingress) y la portadora de subida no tiene calidad. No se valida. Gestiona reenvío de señal y revisa conectores, fugas y el ajuste del retorno."
                : ""
        });
    }

    if (datos.snrDs.length) {
        var peorDs = datos.snrDs.reduce(function (acc, valor) {
            return peorColor(acc, claseSnrDs(valor));
        }, null);
        sumar(peorDs);
        filas.push({
            etiqueta: "D/S SNR (Fuente módem)",
            valor: valoresConCheck(datos.snrDs, function (valor) { return claseSnrDs(valor); }),
            color: peorDs,
            resultado: NOMBRE_COLOR[peorDs],
            nota: (peorDs === "naranja" || peorDs === "rojo")
                ? "Hay portadoras downstream con SNR de " + fmtDb(minimo(datos.snrDs)) + " dB. Cada portadora tiene que ser mayor a 33 dB (referencia HITSS: mínimo 33.5 dB). La diferencia entre portadoras SNR no se toma en cuenta; se rechaza por nivel bajo. Un SNR bajo es ruido o interferencia en bajada, aunque la potencia se vea normal. No se valida. Gestiona reenvío de señal."
                : ""
        });
    }

    if (datos.potDs.length) {
        var dispersion = analizarDispersionDs(datos.potDs);
        var peorPotDs = dispersion.color;
        var notasPot = [];
        var rechazoPorDiff = dispersion.portadorasConDiff >= 4 || dispersion.saltos.length >= 4;
        var colorDiffPortadora = rechazoPorDiff ? "rojo" : "amarillo";
        datos.potDs.forEach(function (valor, indice) {
            if (esPortadoraDocsis31(valor)) return;
            var color = clasePotDs(valor);
            if (dispersion.idsFuera[indice]) {
                color = peorColor(color, colorDiffPortadora);
            }
            peorPotDs = peorColor(peorPotDs, color);
        });
        sumar(peorPotDs);
        var bajas = datos.potDs.filter(function (valor) { return !esPortadoraDocsis31(valor) && valor < -15; });
        var altas = datos.potDs.filter(function (valor) { return !esPortadoraDocsis31(valor) && valor > 20.9; });
        if (dispersion.indicesDocsis.length > 1) {
            notasPot.push("Hay " + dispersion.indicesDocsis.length + " lecturas en 0.0 dBmV. Solo una se toma como DOCSIS 3.1 (no se evalúa); las demás sí se comparan con las vecinas (máx. 4.9 dB entre consecutivas).");
        }
        if (bajas.length) {
            notasPot.push("La potencia downstream baja hasta " + fmtDb(minimo(bajas)) + " dBmV. En el CM el mínimo es -15 dBmV. La señal se atenuó entre el TAP y el módem (acometida, conectores, splitter o cable interno). No se valida el nivel de recepción. Si no se corrige en el domicilio, gestiona reenvío de señal.");
        }
        if (altas.length) {
            notasPot.push("La potencia downstream sube hasta " + fmtDb(maximo(altas)) + " dBmV. En el CM el máximo es 20.9 dBmV. Un nivel alto puede saturar el sintonizador. No se valida. Gestiona reenvío de señal para bajar el nivel en planta.");
        }
        var difMostrada = dispersion.maxSaltoFuera > 0 ? dispersion.maxSaltoFuera : dispersion.maxConsecutiva;
        if (dispersion.color === "rojo") {
            notasPot.push("Hay " + dispersion.portadorasConDiff + " portadoras con diferencia mayor a 4.9 dB entre portadoras consecutivas (mayor salto " + fmtDb(dispersion.maxSaltoFuera) + " dB). Con 4 o más portadoras en diferencia se rechaza: el espectro no está parejo (tilt o falla de ecualización). El 0.0 de DOCSIS 3.1 no se considera. No se valida la potencia downstream. Gestiona reenvío de señal.");
        } else if (dispersion.portadorasConDiff > 0 || dispersion.saltos.length > 0) {
            notasPot.push("Hay " + dispersion.portadorasConDiff + " portadora(s) con diferencia mayor a 4.9 dB entre consecutivas (mayor salto " + fmtDb(dispersion.maxSaltoFuera) + " dB). El máximo parejo es 4.9 dB. Como son menos de 4 portadoras, sí se puede validar con seguimiento. Revisa conector, splitter y cable.");
        }
        filas.push({
            etiqueta: "Potencia Downstream (dBmV)",
            valor: valoresConCheck(datos.potDs, function (valor, indice) {
                if (esPortadoraDocsis31(valor)) return "verde";
                var color = clasePotDs(valor);
                if (dispersion.idsFuera[indice]) {
                    color = peorColor(color, colorDiffPortadora);
                }
                return color;
            }),
            color: peorPotDs,
            resultado: "Dif. " + fmtDb(difMostrada) + " dB",
            nota: notasPot.join(" ")
        });
    }

    if (datos.potUs.length) {
        var peorPotUs = datos.potUs.reduce(function (acc, valor) {
            return peorColor(acc, clasePotUs(valor));
        }, null);
        sumar(peorPotUs);
        var notasUs = [];
        var usBajas = datos.potUs.filter(function (valor) { return valor < 36.1; });
        var usAltas = datos.potUs.filter(function (valor) { return valor > 52.9; });
        if (usBajas.length) {
            notasUs.push("La potencia upstream está en " + fmtDb(minimo(usBajas)) + " dBmV, bajo el mínimo de 36.1 dBmV. El CM transmite por debajo de lo que la CMTS necesita para demodular el retorno con margen. No se valida el TX. Revisa la atenuación de subida y gestiona reenvío de señal.");
        }
        if (usAltas.length) {
            var pico = maximo(usAltas);
            notasUs.push("La potencia upstream está en " + fmtDb(pico) + " dBmV, sobre el máximo de 52.9 dBmV. " + (pico > 53 ? "Por encima de 53 dBmV el módem está gritando: compensa una atenuación alta de retorno y trabaja al límite. " : "") + "No se valida el TX. Corresponde reenvío de señal y revisión de acometida, conectores y splitter.");
        }
        filas.push({
            etiqueta: "Potencia Upstream",
            valor: valoresConCheck(datos.potUs, function (valor) { return clasePotUs(valor); }),
            color: peorPotUs,
            resultado: NOMBRE_COLOR[peorPotUs],
            nota: notasUs.join(" ")
        });
    }

    if (!colorGeneral) colorGeneral = "naranja";

    var hayComentario = filas.some(function (fila) { return !!fila.nota; });
    var tabla = document.createElement("table");
    tabla.className = "senal-tabla" + (hayComentario ? "" : " senal-sin-comentario");
    var columnas = document.createElement("colgroup");
    var clasesCol = hayComentario
        ? ["senal-col-etiqueta", "senal-col-valores", "senal-col-resultado", "senal-col-comentario"]
        : ["senal-col-etiqueta", "senal-col-valores", "senal-col-resultado"];
    clasesCol.forEach(function (clase) {
        var col = document.createElement("col");
        col.className = clase;
        columnas.appendChild(col);
    });
    tabla.appendChild(columnas);
    filas.forEach(function (fila) {
        var tr = document.createElement("tr");
        var etiqueta = document.createElement("th");
        etiqueta.scope = "row";
        etiqueta.textContent = fila.etiqueta;
        var valor = document.createElement("td");
        valor.className = "senal-val-celda";
        valor.appendChild(fila.valor);
        var comentarioTd = document.createElement("td");
        comentarioTd.className = "senal-com-celda";
        var resultado = document.createElement("td");
        resultado.className = "senal-res-celda";
        if (fila.color) {
            resultado.className += " senal-res-" + fila.color;
            resultado.appendChild(crearCheck(fila.color));
            var estado = document.createElement("span");
            estado.textContent = fila.resultado;
            resultado.appendChild(estado);
        }
        if (fila.nota) {
            var comentario = document.createElement("p");
            comentario.className = "senal-comentario senal-comentario-" + fila.color;
            comentario.textContent = fila.nota;
            comentarioTd.appendChild(comentario);
            if (fila.color === "naranja" || fila.color === "rojo") {
                tr.classList.add("senal-contorno");
                tr.classList.add("senal-contorno-" + fila.color);
            }
        }
        tr.appendChild(etiqueta);
        tr.appendChild(valor);
        tr.appendChild(resultado);
        if (hayComentario) tr.appendChild(comentarioTd);
        tabla.appendChild(tr);
    });

    var cierre = document.createElement("tr");
    cierre.className = "senal-cierre senal-nota-" + colorGeneral;
    var cierreEtiqueta = document.createElement("th");
    cierreEtiqueta.scope = "row";
    cierreEtiqueta.textContent = "Resultado";
    var cierreValor = document.createElement("td");
    var textosDictamen = {
        verde: "Los niveles leídos en el CM están dentro de rango. Puedes validar la señal de esta SOT.",
        amarillo: "Los niveles pasan, con lecturas cerca del límite o un plan que hay que confirmar.",
        naranja: "Hay lecturas fuera de rango. No valides la información. Si el fallo no se corrige en el domicilio, la gestión es reenvío de señal.",
        rojo: "Hay lecturas fuera de rango. No valides la información. Si el fallo no se corrige en el domicilio, la gestión es reenvío de señal."
    };
    cierreValor.className = "senal-com-celda";
    cierreValor.textContent = textosDictamen[colorGeneral];
    var cierreRes = document.createElement("td");
    cierreRes.className = "senal-res-celda senal-res-" + colorGeneral;
    cierreRes.appendChild(crearCheck(colorGeneral));
    var cierreEstado = document.createElement("span");
    cierreEstado.textContent = TITULO_DICTAMEN[colorGeneral];
    cierreRes.appendChild(cierreEstado);
    cierre.appendChild(cierreEtiqueta);
    if (hayComentario) {
        cierre.appendChild(document.createElement("td"));
        cierre.appendChild(cierreRes);
        cierre.appendChild(cierreValor);
    } else {
        cierre.appendChild(cierreValor);
        cierre.appendChild(cierreRes);
    }
    tabla.appendChild(cierre);

    if (avisoLista) {
        var aviso = document.createElement("tr");
        var avisoCelda = document.createElement("td");
        avisoCelda.colSpan = hayComentario ? 4 : 3;
        avisoCelda.className = "senal-aviso-celda";
        avisoCelda.textContent = avisoLista;
        aviso.appendChild(avisoCelda);
        tabla.appendChild(aviso);
    }

    cuerpo.appendChild(tabla);
    pintarResumen(colorGeneral, TITULO_DICTAMEN[colorGeneral]);
    abrirModalSenal();
}

function evaluarEstabilidad() {
    var textoOriginal = document.getElementById("valores").value || "";
    var texto = textoOriginal.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    var resultado = document.getElementById("resultadoSNR");

    if (!texto) {
        cerrarModalSenal();
        document.getElementById("senalModalCuerpo").innerHTML = "";
        resultado.className = "senal-resultado";
        resultado.textContent = "Ingresar valores validos";
        return;
    }

    var datos = localizarFilas(texto);
    var hayFilas = datos.velDs.length || datos.velUs.length || datos.snrUs.length || datos.snrDs.length || datos.potDs.length || datos.potUs.length;

    if (!hayFilas) {
        var sueltos = extraerNumeros(texto);
        var tieneLetras = /[a-zA-ZáéíóúñÁÉÍÓÚÑ]/.test(texto);
        if (!sueltos.length || tieneLetras) {
            var cuerpo = document.getElementById("senalModalCuerpo");
            cuerpo.innerHTML = "";
            var dictamen = document.createElement("div");
            dictamen.className = "senal-dictamen senal-dictamen-naranja";
            dictamen.appendChild(crearCheck("naranja"));
            var caja = document.createElement("div");
            var titulo = document.createElement("strong");
            titulo.textContent = "NO SE PUDO LEER";
            var detalle = document.createElement("p");
            detalle.textContent = tieneLetras
                ? "No encontré las etiquetas del módem. Pega toda la página de Hygeia o el bloque Datos del módem por cable, con Velocidad D/S, U/S SNR, D/S SNR, Potencia Downstream y Potencia Upstream."
                : "Ingresar valores validos. Puedes pegar el bloque del módem, toda la página de Hygeia o una lista de números separados por comas.";
            caja.appendChild(titulo);
            caja.appendChild(detalle);
            dictamen.appendChild(caja);
            cuerpo.appendChild(dictamen);
            pintarResumen("naranja", "NO SE PUDO LEER");
            abrirModalSenal();
            return;
        }

        var centro = mediana(sueltos);
        var aviso;
        var cuantos = sueltos.length;
        // Plantilla EMTA: D/S SNR y Potencia DS traen varias portadoras;
        // Potencia Upstream suele ser un solo valor.
        if (cuantos > 1 && centro >= 21) {
            datos.snrDs = sueltos;
            aviso = "Lista sin etiquetas. Hay " + cuantos + " valores (central " + fmtDb(centro) + "), típico de D/S SNR (Fuente módem): cada portadora debe ser mayor a 33 dB. Si es potencia downstream o upstream, pega el bloque con el nombre de cada fila.";
        } else if (cuantos > 1) {
            datos.potDs = sueltos;
            aviso = "Lista sin etiquetas. Hay " + cuantos + " valores (central " + fmtDb(centro) + "), típico de Potencia Downstream (dBmV), rango -15 a 20.9 dBmV, diferencia consecutiva máxima 4.9 dB (el 0.0 de DOCSIS 3.1 no se usa para el rechazo). Si es SNR o potencia upstream, pega el bloque con el nombre de cada fila.";
        } else {
            datos.potUs = sueltos;
            aviso = "Lista sin etiquetas. Un solo valor (" + fmtDb(centro) + "), típico de Potencia Upstream (dBmV), rango 36.1 a 52.9 dBmV. Si es U/S SNR u otra métrica, pega el bloque con el nombre de cada fila.";
        }
        renderModal(datos, aviso);
        return;
    }

    renderModal(datos, "");
}

function limpiarSNR() {
    var btn = document.getElementById("limpiarSNRBtns");
    btn.style.backgroundColor = "red";
    setTimeout(function () { btn.style.backgroundColor = ""; }, 800);

    document.getElementById("valores").value = "";
    var resultado = document.getElementById("resultadoSNR");
    resultado.className = "senal-resultado";
    resultado.textContent = "";
    document.getElementById("senalModalCuerpo").innerHTML = "";
    cerrarModalSenal();
}

(function engancharModalSenal() {
    var modal = document.getElementById("modalSenal");
    if (!modal) return;
    document.getElementById("cerrarModalSenal").addEventListener("click", cerrarModalSenal);
    document.getElementById("cerrarModalSenalPie").addEventListener("click", cerrarModalSenal);
    modal.addEventListener("click", function (evento) {
        if (evento.target === modal) cerrarModalSenal();
    });
    document.addEventListener("keydown", function (evento) {
        if (evento.key === "Escape") cerrarModalSenal();
    });
    document.getElementById("resultadoSNR").addEventListener("click", abrirModalSenal);
})();

/* ========== RX Verificacion de Nivel FTTH ========== */
function verificarNivel() {
    const valor = parseFloat(document.getElementById('rxValue').value);
    const resultado = document.getElementById('resultadoRX');
    const barra = document.getElementById('barra');

    if (isNaN(valor)) {
        resultado.textContent = "Ingresar un numero valido";
        barra.className = "bar";
        return;
    }

    barra.className = "bar";

    if (valor > -6) {
        resultado.textContent = "El nivel es NO ACEPTABLE ❌";
        barra.classList.add("noaceptable");
    } else if (valor >= -8.9) {
        resultado.textContent = "El nivel es ACEPTABLE ⚠️";
        barra.classList.add("aceptable");
    } else if (valor >= -21.9) {
        resultado.textContent = "El nivel es OPTIMO ✅";
        barra.classList.add("optimo");
    } else if (valor >= -24.9) {
        resultado.textContent = "El nivel es ACEPTABLE ⚠️";
        barra.classList.add("aceptable");
    } else if (valor >= -40) {
        resultado.textContent = "El nivel es NO ACEPTABLE ❌";
        barra.classList.add("noaceptable");
    } else {
        resultado.textContent = "Valor fuera de rango.";
    }
}

/* Limpia RX */
function limpiarRX() {
    const btn = document.getElementById('limpiarRXBtn');
    btn.style.backgroundColor = "red";
    setTimeout(() => btn.style.backgroundColor = "black", 800);

    document.getElementById('rxValue').value = "";
    document.getElementById('resultadoRX').textContent = "";
    document.getElementById('barra').className = "bar";
}
