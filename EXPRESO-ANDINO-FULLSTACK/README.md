# Expreso Andino - Portal de Pasajes + Panel Admin (SQLite)

Aplicación web full-stack para venta de pasajes interprovinciales con **base de datos física SQLite (`expreso_andino.db`)**, sesión de **Cliente** (registro/login, compra, reprogramación y anulación) y sesión de **Administrador** (registro de viajes, control de ocupación, manifiesto de boletos, usuarios y solicitudes corporativas).

## Requisitos
- [Node.js](https://nodejs.org/) (v18 o superior)

## Cómo ejecutar en tu PC

1. Abre una terminal dentro de esta carpeta e instala las dependencias:
   ```bash
   npm install
   ```
2. Inicia el servidor:
   ```bash
   npm start
   ```
3. Abre tu navegador en:
   ```
   http://localhost:3000
   ```

Al iniciar por primera vez, el servidor crea automáticamente el archivo físico **`expreso_andino.db`** con las tablas (`users`, `trips`, `tickets`, `corporate_requests`) y datos iniciales de prueba.

## Credenciales de prueba
- **Administrador:** usuario `admin` / clave `admin123`
- **Cliente demo:** DNI `71234567` / clave `cliente123` (o puedes registrar un cliente nuevo desde la web)
