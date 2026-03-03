<?php
// API Backend - devuelve datos de artistas en JSON
// Lee de MySQL + fallback a TheAudioDB API

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

require_once __DIR__ . '/config.php';

$db = getDB();

// Obtener álbumes de un artista
function getAlbumsByArtistId($db, $artistaId) {
    $stmt = $db->prepare("SELECT titulo, anio, imagen FROM albums WHERE artista_id = ? ORDER BY anio ASC");
    $stmt->bind_param('i', $artistaId);
    $stmt->execute();
    $result = $stmt->get_result();

    $albums = [];
    while ($row = $result->fetch_assoc()) {
        $albums[] = [
            'titulo' => $row['titulo'],
            'anio'   => $row['anio'],
            'imagen' => $row['imagen'] ?? ''
        ];
    }
    $stmt->close();
    return $albums;
}

// Formatear fila de BD al JSON del frontend
function formatArtistFromDB($row, $albums = []) {
    $tags = !empty($row['tags'])
        ? array_map('trim', explode(',', $row['tags']))
        : [];

    return [
        'id'      => (int) $row['id'],
        'nombre'  => $row['nombre'],
        'genero'  => $row['genero'] ?? '',
        'pais'    => $row['pais'] ?? '',
        'anio'    => $row['anio'] ? (int) $row['anio'] : null,
        'bio'     => $row['bio'] ?? '',
        'imagen'  => $row['imagen'] ?? '',
        'banner'  => $row['banner'] ?? '',
        'tags'    => $tags,
        'audio_url' => $row['audio_url'] ?? '',
        'albums'  => $albums,
        'fuente'  => $row['fuente'] ?? 'db'
    ];
}

// Formatear artista de TheAudioDB API
function formatAudioDbArtist($a) {
    return [
        'id'      => $a['idArtist'] ?? '',
        'nombre'  => $a['strArtist'] ?? 'Desconocido',
        'genero'  => $a['strGenre'] ?? 'Sin género',
        'pais'    => $a['strCountry'] ?? 'Desconocido',
        'anio'    => $a['intFormedYear'] ?? null,
        'bio'     => $a['strBiographyES'] ?? $a['strBiographyEN'] ?? 'Sin biografía disponible.',
        'imagen'  => $a['strArtistThumb'] ?? '',
        'banner'  => $a['strArtistFanart'] ?? $a['strArtistBanner'] ?? $a['strArtistThumb'] ?? '',
        'tags'    => array_values(array_filter([
            $a['strGenre'] ?? '',
            $a['strStyle'] ?? '',
            $a['strMood'] ?? ''
        ], function($t) { return !empty(trim($t)); })),
        'albums'  => [],
        'fuente'  => 'theaudiodb'
    ];
}

// Obtener álbumes desde la API
function fetchAlbumsFromApi($artistId) {
    $url = AUDIODB_BASE_URL . '/album.php?i=' . urlencode($artistId);
    $data = fetchUrl($url);
    if (!$data) return [];

    $json = json_decode($data, true);
    if (empty($json['album'])) return [];

    $albums = [];
    foreach ($json['album'] as $album) {
        $albums[] = [
            'titulo' => $album['strAlbum'] ?? '',
            'anio'   => $album['intYearReleased'] ?? '',
            'imagen' => $album['strAlbumThumb'] ?? ''
        ];
    }
    return $albums;
}

// Enrutamiento por acción
$action   = $_GET['action'] ?? 'featured';
$response = [];

switch ($action) {

    // Artistas destacados desde la BD
    case 'featured':
        $result = $db->query("SELECT * FROM artistas ORDER BY id ASC");
        $artistas = [];

        while ($row = $result->fetch_assoc()) {
            $albums = getAlbumsByArtistId($db, $row['id']);
            $artistas[] = formatArtistFromDB($row, $albums);
        }

        $response = ['status' => 'ok', 'total' => count($artistas), 'data' => $artistas];
        break;

    // Buscar artistas
    case 'search':
        $query = trim($_GET['q'] ?? '');
        if (empty($query)) {
            $response = ['status' => 'error', 'message' => 'Parámetro de búsqueda vacío'];
            break;
        }

        $searchParam = '%' . $query . '%';
        $stmt = $db->prepare("
            SELECT * FROM artistas
            WHERE nombre LIKE ? OR genero LIKE ? OR pais LIKE ? OR tags LIKE ?
            ORDER BY nombre ASC
        ");
        $stmt->bind_param('ssss', $searchParam, $searchParam, $searchParam, $searchParam);
        $stmt->execute();
        $result = $stmt->get_result();

        $resultados = [];
        while ($row = $result->fetch_assoc()) {
            $albums = getAlbumsByArtistId($db, $row['id']);
            $resultados[] = formatArtistFromDB($row, $albums);
        }
        $stmt->close();

        // Si no hay en BD, buscar en la API
        if (empty($resultados)) {
            $apiUrl = AUDIODB_BASE_URL . '/search.php?s=' . urlencode($query);
            $apiData = fetchUrl($apiUrl);
            if ($apiData) {
                $json = json_decode($apiData, true);
                if (!empty($json['artists'])) {
                    foreach ($json['artists'] as $a) {
                        $artista = formatAudioDbArtist($a);
                        $artista['albums'] = fetchAlbumsFromApi($a['idArtist']);
                        $resultados[] = $artista;
                    }
                }
            }
        }

        $response = ['status' => 'ok', 'query' => $query, 'total' => count($resultados), 'data' => array_values($resultados)];
        break;

    // Detalle de un artista
    case 'detail':
        $id = $_GET['id'] ?? '';
        if (empty($id)) {
            $response = ['status' => 'error', 'message' => 'ID de artista requerido'];
            break;
        }

        $encontrado = null;

        // Por ID interno
        $stmt = $db->prepare("SELECT * FROM artistas WHERE id = ?");
        $stmt->bind_param('i', $id);
        $stmt->execute();
        $result = $stmt->get_result();
        if ($row = $result->fetch_assoc()) {
            $encontrado = formatArtistFromDB($row, getAlbumsByArtistId($db, $row['id']));
        }
        $stmt->close();

        // Por audiodb_id
        if (!$encontrado && is_numeric($id)) {
            $stmt2 = $db->prepare("SELECT * FROM artistas WHERE audiodb_id = ?");
            $stmt2->bind_param('s', $id);
            $stmt2->execute();
            $result2 = $stmt2->get_result();
            if ($row2 = $result2->fetch_assoc()) {
                $encontrado = formatArtistFromDB($row2, getAlbumsByArtistId($db, $row2['id']));
            }
            $stmt2->close();
        }

        // Último recurso: API directa
        if (!$encontrado && is_numeric($id)) {
            $apiData = fetchUrl(AUDIODB_BASE_URL . '/artist.php?i=' . urlencode($id));
            if ($apiData) {
                $json = json_decode($apiData, true);
                if (!empty($json['artists'][0])) {
                    $encontrado = formatAudioDbArtist($json['artists'][0]);
                    $encontrado['albums'] = fetchAlbumsFromApi($id);
                }
            }
        }

        $response = $encontrado
            ? ['status' => 'ok', 'data' => $encontrado]
            : ['status' => 'error', 'message' => 'Artista no encontrado'];
        break;

    default:
        $response = ['status' => 'error', 'message' => 'Acción no válida. Usa: featured, search, detail'];
}

$db->close();
echo json_encode($response, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
