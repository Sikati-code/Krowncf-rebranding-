<?php
/**
 * Persistent Account & Credit Balance Sync Endpoint
 * URL: https://krowncf.com/admin/web_api/getUserAccount
 */
require_once '../pages/connect.php';
require_once __DIR__ . '/credits_lib.php';

header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, *");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

$raw = file_get_contents('php://input');
$json = json_decode($raw, true);
$in = is_array($json) ? $json : array_merge($_GET, $_POST);

$userId = isset($in['user_id']) ? trim((string)$in['user_id']) : '';
$email = isset($in['email']) ? trim((string)$in['email']) : '';

if ($userId === '' && $email !== '') {
    $userId = kcf_find_user_id_by_email($connect, $email);
}

if ($userId === '' || $userId === 'guest' || $userId === 'none') {
    http_response_code(400);
    echo json_encode(array('status' => 'failed', 'message' => 'Missing user_id'));
    exit;
}

$safeUid = mysqli_real_escape_string($connect, $userId);
$uRes = mysqli_query($connect, "SELECT user_id, firstname, lastname, email, username FROM users WHERE user_id = '$safeUid' LIMIT 1");
$profile = ($uRes && mysqli_num_rows($uRes) > 0) ? mysqli_fetch_assoc($uRes) : null;

$credits = kcf_get_user_credits($connect, $userId);
$ownedIds = kcf_get_user_owned_ids($connect, $userId);
$ledger = kcf_get_user_ledger($connect, $userId, 50);
$studioPlan = kcf_get_user_studio_plan($connect, $userId);

echo json_encode(array(
    'status' => 'success',
    'user_id' => $userId,
    'credits' => $credits,
    'owned_ids' => $ownedIds,
    'ledger' => $ledger,
    'studio_plan' => $studioPlan,
    'user' => $profile
));
exit;
?>
