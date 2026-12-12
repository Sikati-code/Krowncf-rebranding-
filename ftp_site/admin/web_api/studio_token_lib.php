<?php
/**
 * Short-lived HMAC token helpers for KrownCF Studio free preview editing.
 */
function kcf_studio_secret() {
    $seed = __FILE__ . '|' . (isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'krowncf');
    if (file_exists(__DIR__ . '/../pages/connect.php')) {
        $seed .= '|' . md5_file(__DIR__ . '/../pages/connect.php');
    }
    return hash('sha256', 'kcf_studio_v1|' . $seed);
}

function kcf_make_studio_token($itemId) {
    $exp = time() + 1800;
    $payload = trim((string)$itemId) . '|' . $exp;
    $sig = hash_hmac('sha256', $payload, kcf_studio_secret());
    return $exp . '.' . $sig;
}

function kcf_verify_studio_token($itemId, $token) {
    $token = trim((string)$token);
    if ($token === '' || strpos($token, '.') === false) {
        return false;
    }
    $parts = explode('.', $token, 2);
    $exp = intval($parts[0]);
    $sig = $parts[1];
    if ($exp < time()) {
        return false;
    }
    $expected = hash_hmac('sha256', trim((string)$itemId) . '|' . $exp, kcf_studio_secret());
    return hash_equals($expected, $sig);
}
?>
