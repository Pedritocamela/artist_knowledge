<?php
// Configuración de base de datos y API

define('DB_HOST', 'localhost');
define('DB_USER', 'root');
define('DB_PASS', 'root');
define('DB_NAME', 'artist_knowledge');

define('AUDIODB_API_KEY', '2');
define('AUDIODB_BASE_URL', 'https://www.theaudiodb.com/api/v1/json/' . AUDIODB_API_KEY);

// Conexión a MySQL (crea la BD si no existe)
function getDB() {
    $conn = new mysqli(DB_HOST, DB_USER, DB_PASS);
    if ($conn->connect_error) {
        die(json_encode(['status' => 'error', 'message' => 'Error de conexión: ' . $conn->connect_error]));
    }
    $conn->query("CREATE DATABASE IF NOT EXISTS `" . DB_NAME . "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $conn->select_db(DB_NAME);
    $conn->set_charset('utf8mb4');
    return $conn;
}

// Petición HTTP (cURL o file_get_contents)
function fetchUrl($url) {
    if (function_exists('curl_init')) {
        $ch = curl_init();
        curl_setopt($ch, CURLOPT_URL, $url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        curl_setopt($ch, CURLOPT_TIMEOUT, 15);
        curl_setopt($ch, CURLOPT_USERAGENT, 'ArtistKnowledge/1.0');
        $result = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return ($httpCode === 200) ? $result : false;
    }
    $ctx = stream_context_create(['http' => ['timeout' => 15, 'user_agent' => 'ArtistKnowledge/1.0']]);
    return @file_get_contents($url, false, $ctx);
}
