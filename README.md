# Artist Knowledge

Aplicación web para explorar artistas musicales con un reproductor de vinilo con scratch en tiempo real.

Desarrollado con HTML5, CSS3, jQuery, AJAX, PHP y MySQL.

---

## Instalación rápida

### 1. Requisitos

- [XAMPP](https://www.apachefriends.org/) con **Apache** y **MySQL** activos
- PHP 8.0+ con extensión **cURL** habilitada
- Navegador moderno (Chrome, Firefox, Edge)

### 2. Clonar el repositorio

```bash
cd C:\xampp\htdocs
git clone <url-del-repo> artist-knowledge
```

### 3. Iniciar XAMPP

Abre el panel de XAMPP y pulsa **Start** en Apache y MySQL.

### 4. Ejecutar el seed ⚡

Este es el paso más importante. El seed crea la base de datos, las tablas y las llena con datos reales de TheAudioDB (imágenes, géneros, biografías, álbumes) y asigna las URLs de audio desde Cloudinary.

**Opción A — Navegador (más fácil):**

```
http://localhost/artist-knowledge/php/seed.php
```

**Opción B — Línea de comandos:**

```bash
php C:\xampp\htdocs\artist-knowledge\php\seed.php
```

Deberías ver algo así al terminar:

```
=== ARTIST KNOWLEDGE - SEED ===
[OK] Conectado a MySQL
[OK] Tabla 'artistas' creada
[OK] Tabla 'albums' creada
...
[OK] Daft Punk → audio asignado
[OK] Radiohead → audio asignado
...
=== SEED COMPLETADO ===
Total artistas: 11
En BD: 11 artistas
En BD: 11 álbumes
```

> El seed elimina y recrea las tablas cada vez que se ejecuta. Si algo falla, simplemente vuelve a ejecutarlo.

### 5. Abrir la app

```
http://localhost/artist-knowledge/
```

---

## Base de datos

| Campo | Valor |
|---|---|
| Host | localhost |
| Usuario | root |
| Contraseña | root |
| Base de datos | artist_knowledge |

### Tablas

**artistas**

| Columna | Tipo | Descripción |
|---|---|---|
| id | INT PK | ID interno |
| audiodb_id | VARCHAR(20) | ID en TheAudioDB |
| nombre | VARCHAR(255) | Nombre del artista |
| genero | VARCHAR(100) | Género musical |
| pais | VARCHAR(100) | País de origen |
| anio | INT | Año de formación |
| bio | TEXT | Biografía |
| imagen | VARCHAR(500) | URL foto del artista |
| banner | VARCHAR(500) | URL imagen de fondo |
| tags | VARCHAR(500) | Etiquetas separadas por comas |
| audio_url | VARCHAR(500) | URL del MP3 en Cloudinary |
| fuente | VARCHAR(50) | Origen del dato (`theaudiodb`) |

**albums**

| Columna | Tipo | Descripción |
|---|---|---|
| id | INT PK | ID interno |
| artista_id | INT FK | Referencia a artistas.id |
| audiodb_id | VARCHAR(20) | ID en TheAudioDB |
| titulo | VARCHAR(255) | Nombre del álbum |
| anio | INT | Año de lanzamiento |
| imagen | VARCHAR(500) | URL de la portada |

---

## Estructura del proyecto

```
artist-knowledge/
├── index.html              Página principal
├── css/
│   └── estilos.css         Estilos neobrutalistas (BEM)
├── js/
│   └── script.js           jQuery + AJAX + Web Audio API
├── php/
│   ├── config.php          Conexión a BD y helper HTTP
│   ├── datos.php           API JSON (featured / search / detail)
│   └── seed.php            Crea tablas y pobla desde TheAudioDB + Cloudinary
└── audio/                  Carpetas de artistas (audio en Cloudinary, no local)
```

---

## Cómo funciona el reproductor

El audio se carga desde Cloudinary. Al hacer click en una tarjeta de artista:

1. Se descarga el MP3 desde Cloudinary con `fetch()`
2. Se decodifica con la **Web Audio API** (`decodeAudioData`)
3. Un `ScriptProcessor` genera el audio sample a sample, lo que permite scratch en tiempo real
4. Una vez cargado, se cachea en memoria para no volver a descargarlo

### Controles del widget (abajo a la derecha)

| Acción | Cómo |
|---|---|
| Play / Pausa | Botón ▶ o tecla `Espacio` |
| Siguiente / Anterior | Botones ⏭ ⏮ |
| Avanzar / Retroceder 5s | Botones ⏩ ⏪ |
| Seek | Click en la barra de progreso |
| Volumen | Slider en la parte inferior |
| Scratch | Arrastrar el disco con el mouse o dedo |

---

## API Endpoints

| Endpoint | Descripción |
|---|---|
| `datos.php?action=featured` | Lista todos los artistas de la BD |
| `datos.php?action=search&q=radiohead` | Busca por nombre, género o país |
| `datos.php?action=detail&id=1` | Detalle completo de un artista |

---

## Tecnologías

| Capa | Tecnología |
|---|---|
| Frontend | HTML5, CSS3 (BEM), jQuery 3.7.1 |
| Backend | PHP 8.x + MySQLi |
| Base de datos | MySQL / MariaDB |
| Audio | Web Audio API (ScriptProcessor) |
| API externa | [TheAudioDB](https://www.theaudiodb.com/) |
| Audio hosting | [Cloudinary](https://cloudinary.com/) |
| Fuentes | [Fontshare](https://www.fontshare.com/) — Amulya Bold + Synonym Regular |
| Servidor local | XAMPP |

---

## CSS avanzado utilizado

| Técnica | Dónde se usa |
|---|---|
| `clip-path: polygon()` | Corte diagonal en imágenes de tarjetas |
| `clip-path: ellipse()` | Banner del modal de detalle |
| Transiciones | Colores, opacidad, transform, clip-path |
| Transformaciones | `scale`, `rotate`, `translate`, `skew` |
| `@keyframes` | `vinylSpin`, `cardEntrance`, `pulse`, `floatTag`, `shake`, `spin` |

---

## Créditos

- Datos musicales: [TheAudioDB](https://www.theaudiodb.com/)
- Fuentes: [Fontshare](https://www.fontshare.com/)
- jQuery: [jquery.com](https://jquery.com/)
