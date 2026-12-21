# Azar · ruleta, dados y más

Seis herramientas para decidir al azar: ruleta de nombres, dados de 2 a 100 caras que puedes pintar y escribir como quieras, números al azar, cara o sello, barajar listas y echar suertes. Funciona en el navegador, sin registro y sin servidor.

**Pruébala:** https://jhondiazbotero.github.io/ruleta-y-dados/

![Ruleta con ocho nombres](docs/images/ruleta.webp)

![Dos dados de colores para jugar Jenga](docs/images/dados-jenga.webp)

## Qué trae

### Ruleta

- Hasta 100 opciones, una por línea. Si repites una, tiene más probabilidad.
- Puntero que golpea cada sector, luces en el aro y confeti al final.
- Ocultar el resultado para que no vuelva a salir, o quitarlo solo al cerrarlo.
- Cuatro paletas de color, tres duraciones de giro y título opcional.

### Dados

- De 2 a 100 caras. Los de 4, 6, 8, 12 y 20 tienen su forma clásica; los de 10 a 24 caras pares son trapezoedros; el de 2 es una moneda, y los demás son prismas que ruedan.
- Cada cara con su propio texto y color. Sirve para el Jenga de colores, para un dado de sí o no o para lo que se te ocurra.
- Hasta 6 dados a la vez, con el total cuando todas las caras son números.
- Puntos en vez de números en el dado de 6.
- Los dados se dibujan en 3D con una proyección propia sobre canvas: rebotan, giran y caen con la cara del resultado hacia arriba.

### Números al azar

- Rango de -999.999.999 a 999.999.999 y hasta 1.000 números, con o sin repetir.
- Los dígitos giran como en una máquina tragamonedas; pocos números salen como balotas.
- Atajos (1 a 10, 1 a 100, lotería 6 de 45) y botón para copiar.

### Moneda

- Volteo en 3D con canto, sombra y rebote. De 1 a 5 monedas en oro, plata o cobre.
- Los dos lados se pueden renombrar (Sí y No, dos equipos…).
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
- Pantalla completa para proyectar.
- Todo se guarda solo en el navegador (`localStorage`).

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
js/shuffle.js       barajar y hacer grupos
js/lots.js          echar suertes
js/dice-render.js   dibujo y animación de los dados
js/geometry.js      sólidos, cuaterniones y ajuste del texto a cada cara
js/rng.js           azar criptográfico
js/sound.js         sonidos
js/confetti.js      confeti
```

HTML, CSS y JavaScript sin frameworks ni dependencias.

## Licencias

- Código: MIT (ver `LICENSE`).
- Fuente Bricolage Grotesque: SIL Open Font License 1.1 (`assets/fonts/OFL-BricolageGrotesque.txt`).
