---
name: video-venta
description: Hacer un video vertical profesional para vender algo (tienda, producto o servicio). Usar cuando pidan un video de venta, promo, reel o anuncio.
---

# Prompt maestro: video de venta vertical

## El prompt (copiar y completar)

> Haz un video de venta vertical 1080×1920, 30 fps, de 20 a 35 segundos, para [NEGOCIO], que vende [QUÉ] en [LUGAR].
> Lo va a ver [QUIÉN]. Su problema es [PROBLEMA]. Quiero que termine haciendo [UNA sola acción].
> Material real: [logo, colores, fotos, carta y precios, capturas del producto funcionando].
> Estructura: gancho (0-3 s), problema, demostración con el producto real, beneficio, invitación.
> Formato: [elegir uno de "Formatos"] y distinto del video anterior.
> Animación: texto que se revela desde una máscara; un elemento entra y empuja al siguiente;
> la cámara sigue lo importante; un objeto se transforma en la escena siguiente (una tarjeta se
> expande y se vuelve la pantalla); cada cosa aparece justo cuando la voz la nombra, cifras y acciones incluidas.
> Voz latina natural, frases cortas habladas, música con ritmo y un sonido por cada movimiento importante.
> No inventes precios, resultados, opiniones ni funciones. Marca lo simulado y lo que es propuesta.

## Antes de empezar
- Pedir lo que falte del material. No bajar fotos de redes a la fuerza: pedir capturas o archivos.
- Buscar en internet referencias actuales (no hay un prompt oficial) y decir qué no se pudo abrir.
- Fotos y marca ajenas: el video va solo al dueño hasta que dé permiso. No subirlas a repositorios públicos.

## Formatos probados
1. **Demostración con cámara:** fondo con foto del local desenfocada, teléfono al centro, subtítulos palabra
   por palabra, la cámara se acerca a cada toque, los objetos se transforman unos en otros.
2. **Lanzamiento:** colores planos de la marca, letras gigantes (Anton) sincronizadas con la voz, cintas en
   movimiento, teléfono en 3D, barridos de color entre escenas. Sin subtítulos aparte: el texto es el subtítulo.

## Cómo se construye
- Una página HTML con `window.pintar(t)`: todo se calcula a partir del tiempo, nada de animaciones CSS libres.
- Playwright saca un cuadro por cada 1/30 s (4 procesos en paralelo) y ffmpeg los une con el audio.
- Capturas reales: levantar el producto en local y fotografiarlo con Playwright.
- Primero la voz, después la animación: los tiempos de cada palabra mandan.
- Volumen final cerca de -15 LUFS: `-af "loudnorm=I=-15:TP=-2:LRA=9,alimiter=limit=0.75:level=false"`.
  La música baja sola cuando hay voz.

## Voz
- Lo que quiere el usuario: voz chilena y real. Opción: `edge-tts`, voces `es-CL-CatalinaNeural` y
  `es-CL-LorenzoNeural` (requiere permitir `speech.platform.bing.com`; es un servicio no oficial, sin garantía,
  y el texto del guion se envía a Microsoft). Probadas en enero 2027: funcionan.
  Si hay proxy, pasar su certificado y `proxy=` a `edge-tts`; usar `rate="+6%"`.
- La que más gustó hasta ahora: Piper `es_AR-daniela-high` ("se siente muy real"; es argentina).
- Reserva: Piper `es_MX-claude-high`. Modelos Piper: descargas `tts-models` de k2-fsa/sherpa-onnx en GitHub,
  `pip install piper-tts`.
- No gustaron: Kokoro `em_alex`; Kokoro `ef_dora` se sentía poco real.
- Palabras en inglés escritas como suenan en la narración ("fud trak"), bien escritas en pantalla.
- Lo más real es una persona: ofrecer montar el video sobre una grabación propia.
- Dar a elegir la voz con muestras cortas antes de animar. Revisar transcribiendo, y decir que no se escuchó.

## Revisión antes de entregar
- Hoja de cuadros: nada encimado, cortado ni vacío; textos legibles en celular.
- Cada palabra clave coincide con lo que se ve; la foto corresponde a lo que se dice.
- Revisar duración y volumen. Entregar el archivo y decir qué es simulado o propuesto.

## Lo que se ha ido aprendiendo (actualizar después de cada video)
- Enero 2027: un solo video "bonito" no basta; piden más movimiento conectado y otro formato en cada intento.
- Enero 2027: la voz es lo primero que critican. Probar la voz y dar a elegir antes de animar todo.
