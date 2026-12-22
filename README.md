# ¡De Chiripa! · ruleta, dados y más

Seis herramientas para decidir las cosas de chiripa: ruleta de nombres, dados de 2 a 100 caras que puedes pintar y escribir como quieras, números al azar, cara o sello, barajar listas y echar suertes. Funciona en el navegador, sin registro y sin servidor, y se puede instalar como app en el celular o el computador.

**Pruébala:** https://jhondiazbotero.github.io/de-chiripa/

![Ruleta con ocho nombres](docs/images/ruleta.webp)

![Tres dados de mármol con colores para jugar Jenga](docs/images/dados-jenga.webp)

![Dos monedas estilo $1.000 de Colombia](docs/images/moneda.webp)

## Qué trae

### Ruleta

- Hasta 100 opciones, una por línea. Si repites una, tiene más probabilidad.
- Puntero que golpea cada sector, luces en el aro y confeti al final.
- Ocultar el resultado para que no vuelva a salir, o quitarlo solo al cerrarlo.
- Cuatro paletas de color, tres duraciones de giro y título opcional.
- Cada opción puede tener su propio color y un peso de 1 a 10: el sector crece y la opción sale más seguido. El porcentaje real se muestra al lado.
- Al ocultar una opción, su sector se encoge hasta desaparecer.

### Dados

- De 2 a 100 caras. Los de 4, 6, 8, 12 y 20 tienen su forma clásica; los de 10 a 24 caras pares son trapezoedros; el de 2 es una moneda, y los demás son prismas que ruedan.
- Cada cara con su propio texto y color. Sirve para el Jenga de colores, para un dado de sí o no o para lo que se te ocurra.
- Hasta 6 dados a la vez, con el total cuando todas las caras son números.
- Puntos en vez de números en el dado de 6.
- Cinco materiales: plástico, mármol, madera, metal y cristal. Las vetas del mármol y de la madera siguen de una cara a la otra, como en un dado tallado de una pieza. Los números van grabados y los bordes biselados reciben la luz.
- Cuando se lanzan varios, los dados chocan entre sí antes de caer en su puesto.
- Los dados se dibujan en 3D con una proyección propia sobre canvas: rebotan, giran y caen con la cara del resultado hacia arriba.

### Números al azar

- Rango de -999.999.999 a 999.999.999 y hasta 1.000 números, con o sin repetir.
- Los dígitos giran como en una máquina tragamonedas; pocos números salen como balotas.
- Atajos (1 a 10, 1 a 100, lotería 6 de 45) y botón para copiar.

### Moneda

- Cuatro diseños: moneda antigua (número y escudo, en oro, plata o cobre), una ilustración inspirada en la moneda de $1.000 de Colombia (tortuga caguama y 1000 pesos), Sí o no, y una con tu propio texto.
- Las caras se pintan en canvas con relieve, gráfila de puntos, leyendas en arco, brillo de acuñación y desgaste. El borde es pulido, el canto es estriado y tiene grosor.
- Volteo en 3D con sombra y rebote. De 1 a 5 monedas.
- Conteo de cada lado con porcentaje y racha.

### Barajar

- Hasta 200 elementos. Cada uno se desliza a su nuevo puesto.
- Reparte en N grupos o en grupos de N personas, siempre parejos.
- Botón para copiar la lista o los grupos.

### Echar suertes

- Hasta 100 cartas boca abajo que cada persona voltea.
- Las cartas se reparten con animación; se pueden voltear todas o repartir de nuevo.

### En todas las herramientas

- El resultado sale de `crypto.getRandomValues`, sin sesgo de módulo, antes de que empiece la animación. Barajar y echar suertes usan Fisher-Yates.
- Historial de los últimos resultados.
- Enlace para compartir la configuración (va en la dirección, no se guarda en ningún lado).
- Espacio o Enter para girar, lanzar, generar, barajar o voltear la siguiente carta. Escape cierra el resultado de la ruleta.
- Sonidos hechos con Web Audio, que se pueden silenciar.
- Pantalla completa para proyectar y, si se quiere, el resultado a toda pantalla unos segundos.
- Tema oscuro, claro o el del equipo, y tres mesas: pizarra, fieltro y madera.
- App instalable (PWA): abre sin barra del navegador y funciona sin internet.
- «¡Chiripazo!»: cuando los dados sacan el máximo o salen todos iguales, o cuando tres monedas o más caen del mismo lado, aparece un letrero de carnaval con banderines, serpentinas y papelitos. Se va solo y no tapa el juego.
- Todo se guarda solo en el navegador (`localStorage`).

## Instalarla como app

- **Android y computador (Chrome o Edge):** abre la página, entra a Ajustes y toca «Instalar ¡De Chiripa!». También sale en el menú del navegador como «Instalar» o «Agregar a pantalla de inicio».
- **iPhone:** abre la página en Safari, toca Compartir y luego «Agregar a inicio».
- **APK para Android:** [descárgala aquí](https://github.com/jhondiazbotero/de-chiripa-android/releases/latest/download/de-chiripa.apk). Es la misma app empaquetada como archivo. Android pide permiso para instalar apps que no vienen de la tienda. El proyecto Android vive en [de-chiripa-android](https://github.com/jhondiazbotero/de-chiripa-android).

## Cómo correrla en tu equipo

No necesita instalar nada. Basta un servidor de archivos estáticos:

```bash
python3 -m http.server 8000
```

y abrir `http://localhost:8000`.

## Estructura

```
index.html          página única
css/app.css         estilos
js/app.js           pestañas, atajos, compartir y pantalla completa
js/wheel.js         ruleta
js/dice.js          panel de los dados
js/numbers.js       números al azar
js/coin.js          moneda
js/coin-art.js      dibujo de las caras de las monedas
js/materials.js     cómo recibe la luz cada material
js/dice-skin.js     textura, vetas y números grabados de cada cara
js/shuffle.js       barajar y hacer grupos
js/lots.js          echar suertes
js/dice-render.js   dibujo y animación de los dados
js/geometry.js      sólidos, cuaterniones y ajuste del texto a cada cara
js/rng.js           azar criptográfico
js/sound.js         sonidos
js/confetti.js      confeti
sw.js               service worker para usarla sin internet
manifest.webmanifest datos de la app instalable
```

HTML, CSS y JavaScript sin frameworks ni dependencias.

## Licencias

- Código: MIT (ver `LICENSE`).
- Fuentes Bricolage Grotesque y Cinzel: SIL Open Font License 1.1 (`assets/fonts/`).
- La moneda «Estilo $1.000» es una ilustración propia inspirada en la moneda del Banco de la República; no es una reproducción.
