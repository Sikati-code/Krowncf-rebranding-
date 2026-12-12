<?php
/**
 * KrownCF Studio Free-Editing Template Streamer
 * URL: https://krowncf.com/admin/web_api/getStudioTemplate
 *
 * Streams the editable template archive into KrownCF Studio for FREE watermarked editing
 * without deducting credits or incrementing download counts.
 * Payment (1 credit) is enforced via spendCredit.php when exporting watermark-free.
 */
require_once '../pages/connect.php';
require_once __DIR__ . '/studio_token_lib.php';

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, *");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

$item_id = isset($_POST['item_id']) ? trim((string)$_POST['item_id']) : '';
$token = isset($_POST['token']) ? trim((string)$_POST['token']) : '';

if ($item_id === '') {
    http_response_code(400);
    header("Content-Type: application/json; charset=UTF-8");
    echo json_encode(array("status" => "failed", "message" => "Item ID required"));
    exit;
}

if (!kcf_verify_studio_token($item_id, $token)) {
    http_response_code(403);
    header("Content-Type: application/json; charset=UTF-8");
    echo json_encode(array("status" => "failed", "message" => "Invalid or expired studio session token"));
    exit;
}

$sItem = mysqli_real_escape_string($connect, $item_id);
$getFile = mysqli_query($connect, "SELECT item_id, media FROM media_item WHERE item_id = '$sItem' LIMIT 1");
if (!$getFile || mysqli_num_rows($getFile) < 1) {
    http_response_code(404);
    header("Content-Type: application/json; charset=UTF-8");
    echo json_encode(array("status" => "failed", "message" => "Flyer not found"));
    exit;
}

$row = mysqli_fetch_assoc($getFile);
$file = '../media_items/' . $row['media'];
if (!file_exists($file) || !is_file($file)) {
    http_response_code(404);
    header("Content-Type: application/json; charset=UTF-8");
    echo json_encode(array("status" => "failed", "message" => "Template file not found"));
    exit;
}

header("Cache-Control: private, max-age=600");
header("Content-Type: application/octet-stream");
header("Content-Length: " . filesize($file));
readfile($file);
exit;
?>
