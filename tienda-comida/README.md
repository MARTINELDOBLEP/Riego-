# Tienda de comida

Tienda en línea para un local: los clientes piden para **retiro**, **delivery** o **desde la mesa** con un QR, sin crear cuenta. El local recibe los pedidos en `/panel`, con sonido.

## Publicarla (Cloudflare, plan gratis)

1. Crea una cuenta en <https://dash.cloudflare.com>.
2. Entra a **Workers & Pages**, elige crear una aplicación e importa este repositorio de GitHub.
3. En la configuración pon:
   - Nombre: `tienda-comida`
   - Directorio raíz: `tienda-comida`
   - Rama: la que tenga esta carpeta
   - Comando de despliegue: `npx wrangler deploy`
4. Cuando termine, abre la aplicación, ve a **Settings → Variables and Secrets** y agrega el secreto `CLAVE_PANEL`. Es la clave del panel: usa una larga y que no uses en otro lado.
5. Entra a `https://TU-DIRECCION/panel`, completa **Ajustes**, revisa la carta y toca **Cerrada** para abrir.

La tienda parte cerrada para que nadie pida con los precios de ejemplo.

## Boletas

La tienda **no emite boletas**. En cada pedido del panel, **Boleta** muestra el detalle para copiarlo a [e-Boleta del SII](https://eboleta.sii.cl/), permite anotar el número, marcarla como hecha y avisar al cliente por WhatsApp. La pestaña Pedidos cuenta las que faltan. **Imprimir comanda** es solo para la cocina. Confirma con tu contador qué debes entregar según el medio de pago.

## Pago en línea (Mercado Pago, opcional)

En <https://www.mercadopago.cl/developers> crea una aplicación, copia el **Access Token de producción** y agrégalo como secreto `MP_TOKEN` en el mismo lugar que la clave. La opción aparece sola. Haz una compra real pequeña antes de anunciarla. Las devoluciones se hacen en Mercado Pago.

**Nunca escribas la clave ni el token en este repositorio.** Es público.

## Para vender más

Todo se maneja desde el panel:

- **Colores** (Ajustes): seis combinaciones listas, una oscura. Se aplican al instante.
- **Cupones** (Ajustes): porcentaje o pesos, con mínimo, vencimiento y límite de una vez por celular.
- **Envío gratis desde** un monto, **propina** opcional y **ofertas** con el precio de antes.
- **Tamaños, agregados y etiquetas** (vegetariano, picante y otras) en cada producto.
- **Lo más pedido** y la **nota** de los clientes salen de pedidos reales. La nota aparece con 5 opiniones o más.
- Al compartir el link por WhatsApp se ve el nombre y la foto del producto destacado.

Los productos, precios y fotos de inicio son de ejemplo (fotos de [Unsplash](https://unsplash.com/license)). Cámbialos por los de tu comida antes de abrir.

## Tarjeta de puntos y Wallet

Se activa en **Ajustes → Tarjeta de puntos**. El cliente crea su tarjeta con un toque, sin registrarse, y gana un punto por cada día que compra. En el local, suma mostrando su código en la pestaña **Puntos**. Funciona sin conectar nada más.

Si además conectas las Wallet, el cliente la guarda en su celular y este le puede avisar cuando pasa cerca. La ubicación la revisa el teléfono: la tienda nunca la recibe.

| | Google Wallet (Android) | Apple Wallet (iPhone) |
|---|---|---|
| Aviso al pasar cerca | Sí, con texto de Google | Sí, con tu texto |
| Los puntos cambian solos | Sí | No: el cliente actualiza la tarjeta en su Wallet |
| Qué necesitas | Cuenta de emisor de Google Wallet | Cuenta de desarrollador de Apple (pagada) |

El celular decide cuándo mostrar el aviso, y el cliente puede apagarlo.

**Google.** Crea la cuenta de emisor en <https://pay.google.com/business/console>, activa la Google Wallet API en Google Cloud, crea una cuenta de servicio con una llave JSON y agrégala como usuario en la consola de Wallet. Después guarda estos secretos en Cloudflare:
- `GOOGLE_EMISOR`: el número de emisor.
- `GOOGLE_CUENTA`: todo el contenido del archivo JSON.

Al principio solo sirve para cuentas de prueba. Pide el acceso de publicación en la misma consola.

**Apple.** En <https://developer.apple.com/account> crea un *Pass Type ID* y su certificado. Después guarda estos secretos, en formato PEM:
- `APPLE_CERT`: el certificado del pase.
- `APPLE_LLAVE`: su llave privada, sin contraseña.
- `APPLE_WWDR`: el certificado intermedio de Apple (WWDR) que corresponde al tuyo.

El certificado vence: renuévalo antes de la fecha.

## Uso diario

- Deja `/panel` abierto en un celular, tablet o computador, y toca la franja amarilla si aparece: activa el sonido.
- Aceptar → Listo → Entregado. El cliente ve cada paso y la hora estimada en su celular. Si vas atrasado, toca **+10 min**.
- **Carta y stock**: apaga lo que se acabe. Al cliente se le ofrece algo parecido.
- **Ajustes → Imprimir los QR de las mesas**. Imprímelos desde la dirección definitiva.

## Pruebas

```
npm install
npm test                      # servidor
node pruebas/pantallas.mjs    # recorrido en navegador (necesita Playwright)
```

El código QR usa [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (licencia MIT).

## Portada, combos, orden, precios, reportes y cocina

- **Portada:** en Ajustes, hasta 5 fotos o promos con título, texto y fecha de término.
- **Combos:** en Carta, «Agregar combo». Si falta uno de sus productos, el combo queda sin stock solo.
- **Ordenar:** en Carta, «Ordenar» mueve productos y categorías.
- **Cambiar precios:** sube o baja toda la carta o una categoría, en porcentaje o en pesos, con vista previa. No cambia agregados ni tamaños.
- **Reporte:** en Ventas, por semana, mes o fechas, con descarga para Excel (CSV).
- **Clave de cocina:** en Ajustes. Ve los pedidos y marca stock; no ve precios ni ventas, no rechaza pedidos ni cambia la carta.

Pruebas de estas funciones: `node pruebas/extras.mjs`.
