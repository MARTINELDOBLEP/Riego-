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

## Pago en línea (Mercado Pago, opcional)

En <https://www.mercadopago.cl/developers> crea una aplicación, copia el **Access Token de producción** y agrégalo como secreto `MP_TOKEN` en el mismo lugar que la clave. La opción aparece sola. Haz una compra real pequeña antes de anunciarla. Las devoluciones se hacen en Mercado Pago.

**Nunca escribas la clave ni el token en este repositorio.** Es público.

## Uso diario

- Deja `/panel` abierto en un celular, tablet o computador, y toca la franja amarilla si aparece: activa el sonido.
- Aceptar → Listo → Entregado. El cliente ve cada paso en su celular.
- **Carta y stock**: apaga lo que se acabe. Al cliente se le ofrece algo parecido.
- **Ajustes → Imprimir los QR de las mesas**. Imprímelos desde la dirección definitiva.

## Pruebas

```
npm install
npm test                      # servidor
node pruebas/pantallas.mjs    # recorrido en navegador (necesita Playwright)
```

El código QR usa [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (licencia MIT).
