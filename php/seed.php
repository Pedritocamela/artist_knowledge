<?php
// Seed - Poblar la BD con artistas desde TheAudioDB API
// Ejecutar: php seed.php o http://localhost/artist-knowledge/php/seed.php

require_once __DIR__ . '/config.php';

if (php_sapi_name() !== 'cli') {
    header('Content-Type: text/plain; charset=utf-8');
}

echo "=== ARTIST KNOWLEDGE - SEED ===\n\n";

$db = getDB();
echo "[OK] Conectado a MySQL\n";

// Crear tablas
echo "\n--- Creando tablas ---\n";

$db->query("DROP TABLE IF EXISTS albums");
$db->query("DROP TABLE IF EXISTS artistas");

$sqlArtistas = "
CREATE TABLE artistas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    audiodb_id VARCHAR(20) UNIQUE,
    nombre VARCHAR(255) NOT NULL,
    genero VARCHAR(100),
    pais VARCHAR(100),
    anio INT,
    bio TEXT,
    imagen VARCHAR(500),
    banner VARCHAR(500),
    tags VARCHAR(500),
    audio_url VARCHAR(500) DEFAULT '',
    fuente VARCHAR(50) DEFAULT 'theaudiodb',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
";

if ($db->query($sqlArtistas)) echo "[OK] Tabla 'artistas' creada\n";
else echo "[ERROR] Tabla 'artistas': " . $db->error . "\n";

$sqlAlbums = "
CREATE TABLE albums (
    id INT AUTO_INCREMENT PRIMARY KEY,
    artista_id INT NOT NULL,
    audiodb_id VARCHAR(20),
    titulo VARCHAR(255),
    anio INT,
    imagen VARCHAR(500),
    FOREIGN KEY (artista_id) REFERENCES artistas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
";

if ($db->query($sqlAlbums)) echo "[OK] Tabla 'albums' creada\n";
else echo "[ERROR] Tabla 'albums': " . $db->error . "\n";

// Artistas a buscar
$artistasParaBuscar = [
    'Daft Punk', 'Radiohead', 'Kendrick Lamar', 'Bjork',
    'Tame Impala', 'Billie Eilish', 'Arctic Monkeys', 'Bad Bunny',
    'Tyler The Creator', 'Frank Ocean', 'Gorillaz', 'The Weeknd'
];

echo "\n--- Buscando artistas en TheAudioDB ---\n";

$stmtArtista = $db->prepare("
    INSERT INTO artistas (audiodb_id, nombre, genero, pais, anio, bio, imagen, banner, tags, fuente)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'theaudiodb')
");

$stmtAlbum = $db->prepare("
    INSERT INTO albums (artista_id, audiodb_id, titulo, anio, imagen)
    VALUES (?, ?, ?, ?, ?)
");

$totalInsertados = 0;

foreach ($artistasParaBuscar as $nombreArtista) {
    echo "\n>> Buscando: $nombreArtista\n";

    $searchUrl = AUDIODB_BASE_URL . '/search.php?s=' . urlencode($nombreArtista);
    $searchData = fetchUrl($searchUrl);

    if (!$searchData) { echo "   [WARN] No se pudo conectar a la API\n"; continue; }

    $searchJson = json_decode($searchData, true);
    if (empty($searchJson['artists'][0])) { echo "   [WARN] No encontrado en la API\n"; continue; }

    $a = $searchJson['artists'][0];

    $audiodbId = $a['idArtist'] ?? '';
    $nombre    = $a['strArtist'] ?? $nombreArtista;
    $genero    = $a['strGenre'] ?? 'Sin género';
    $pais      = $a['strCountry'] ?? 'Desconocido';
    $anio      = !empty($a['intFormedYear']) ? (int)$a['intFormedYear'] : null;
    $bio       = $a['strBiographyES'] ?? $a['strBiographyEN'] ?? '';
    $imagen    = $a['strArtistThumb'] ?? '';
    $banner    = $a['strArtistFanart'] ?? $a['strArtistBanner'] ?? $imagen;

    $tagsArr = array_filter([
        $a['strGenre'] ?? '', $a['strStyle'] ?? '', $a['strMood'] ?? ''
    ], function($t) { return !empty(trim($t)); });
    $tags = implode(',', $tagsArr);

    $stmtArtista->bind_param('ssssissss', $audiodbId, $nombre, $genero, $pais, $anio, $bio, $imagen, $banner, $tags);

    if ($stmtArtista->execute()) {
        $artistaId = $db->insert_id;
        echo "   [OK] Insertado: $nombre (ID: $artistaId)\n";
        $totalInsertados++;

        // Álbumes
        $albumData = fetchUrl(AUDIODB_BASE_URL . '/album.php?i=' . urlencode($audiodbId));
        if ($albumData) {
            $albumJson = json_decode($albumData, true);
            if (!empty($albumJson['album'])) {
                $albumCount = 0;
                foreach ($albumJson['album'] as $album) {
                    $albumAudiodbId = $album['idAlbum'] ?? '';
                    $albumTitulo    = $album['strAlbum'] ?? '';
                    $albumAnio      = !empty($album['intYearReleased']) ? (int)$album['intYearReleased'] : null;
                    $albumImagen    = $album['strAlbumThumb'] ?? '';

                    $stmtAlbum->bind_param('issis', $artistaId, $albumAudiodbId, $albumTitulo, $albumAnio, $albumImagen);
                    if ($stmtAlbum->execute()) $albumCount++;
                }
                echo "   [OK] $albumCount álbumes insertados\n";
            }
        }
    } else {
        echo "   [ERROR] " . $stmtArtista->error . "\n";
    }

    usleep(300000);
}

$stmtArtista->close();
$stmtAlbum->close();

// URLs de audio en Cloudinary
echo "\n--- Asignando URLs de audio (Cloudinary) ---\n";
$audioUrls = [
    'Daft Punk'       => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531095/daftpunk_i1y6ey.mp3',
    'Radiohead'       => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531095/radiohead_bhsyhk.mp3',
    'Kendrick Lamar'  => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531095/kendrick_c1ahwy.mp3',
    'Björk'           => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531095/bjork_kppsrj.mp3',
    'Tame Impala'     => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531096/tame_yvvkfk.mp3',
    'Billie Eilish'   => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531269/billie_lndbbj.mp3',
    'Arctic Monkeys'  => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531096/arctic_foiva0.mp3',
    'Bad Bunny'       => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531095/bad_yddgzy.mp3',
    'Frank Ocean'     => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531096/frank_thz5fd.mp3',
    'Gorillaz'        => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531096/gorillaz_efvqlb.mp3',
    'The Weeknd'      => 'https://res.cloudinary.com/dpdjqqe38/video/upload/v1772531096/weeknd_v8eimm.mp3',
];

$stmtAudio = $db->prepare("UPDATE artistas SET audio_url = ? WHERE nombre = ?");
foreach ($audioUrls as $nombre => $url) {
    $stmtAudio->bind_param('ss', $url, $nombre);
    if ($stmtAudio->execute() && $stmtAudio->affected_rows > 0) {
        echo "   [OK] $nombre → audio asignado\n";
    } else {
        echo "   [SKIP] $nombre → no encontrado en BD\n";
    }
}
$stmtAudio->close();

echo "\n=== SEED COMPLETADO ===\n";
echo "Total artistas: $totalInsertados\n";

$row = $db->query("SELECT COUNT(*) as total FROM artistas")->fetch_assoc();
echo "En BD: " . $row['total'] . " artistas\n";
$row = $db->query("SELECT COUNT(*) as total FROM albums")->fetch_assoc();
echo "En BD: " . $row['total'] . " álbumes\n";

$db->close();
echo "\n[OK] Listo\n";
