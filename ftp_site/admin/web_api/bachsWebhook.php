<?php
/**
 * Bachs.io Auditable, Idempotent Webhook Receiver for Krown Creative Factory
 * Ready Endpoint URL:
 *   https://krowncf.com/admin/web_api/bachsWebhook
 *
 * Features:
 *   - HMAC-SHA256 signature verification (supports hex, sha256=<hex>, and t=<ts>,v1=<hex>)
 *   - Full audit logging into MySQL `webhook_logs`
 *   - Idempotent crediting of packs (single=1, pack5=5, pack10=10) into `user_credits` + `credit_ledger`
 *   - Idempotent unlocking of individual designs into `media_purchases`
 *   - Automatic user matching by metadata.user_id, bachs_orders table, or customer email
 */

require_once __DIR__ . '/payment_config.php';
require_once __DIR__ . '/../pages/connect.php';
require_once __DIR__ . '/credits_lib.php';

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-Webhook-Signature, X-Bachs-Signature, X-Signature, Bachs-Signature, Authorization, *");
header("Content-Type: application/json; charset=UTF-8");

kcf_ensure_tables($connect);

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    echo json_encode(array('status' => 'ok'));
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    http_response_code(200);
    echo json_encode(array(
        'status' => 'ready',
        'service' => 'Krown Creative Factory - Bachs.io Webhook Endpoint',
        'endpoint' => 'https://krowncf.com/admin/web_api/bachsWebhook',
        'signature_verification' => (defined('BACHS_WEBHOOK_SECRET') && strlen(trim(BACHS_WEBHOOK_SECRET)) > 0) ? 'enabled' : 'optional'
    ));
    exit;
}

function kcf_log_webhook($connect, $event, $ref, $sigValid, $httpStatus, $outcome, $rawPayload) {
    if (!$connect) return;
    $now = date('Y-m-d H:i:s');
    $sEv = mysqli_real_escape_string($connect, substr((string)$event, 0, 64));
    $sRef = mysqli_real_escape_string($connect, substr((string)$ref, 0, 128));
    $sOut = mysqli_real_escape_string($connect, substr((string)$outcome, 0, 191));
    $sPay = mysqli_real_escape_string($connect, substr((string)$rawPayload, 0, 16000));
    $sigInt = $sigValid ? 1 : 0;
    $codeInt = intval($httpStatus);
    mysqli_query(
        $connect,
        "INSERT INTO webhook_logs (provider, event, reference, signature_valid, http_status, outcome, payload, created_at)
         VALUES ('bachs', '$sEv', '$sRef', $sigInt, $codeInt, '$sOut', '$sPay', '$now')"
    );
}

function kcf_verify_bachs_signature($rawPayload, $webhookSecret, $headerValue) {
    $headerValue = trim((string)$headerValue);
    if ($headerValue === '') return false;

    // 1. Format: t=<timestamp>,v1=<sig>
    if (strpos($headerValue, 'v1=') !== false) {
        $parts = explode(',', $headerValue);
        $ts = '';
        $v1 = '';
        foreach ($parts as $p) {
            $kv = explode('=', trim($p), 2);
            if (count($kv) === 2) {
                if ($kv[0] === 't') $ts = trim($kv[1]);
                if ($kv[0] === 'v1') $v1 = trim($kv[1]);
            }
        }
        if ($v1 !== '') {
            $exp1 = hash_hmac('sha256', $ts . '.' . $rawPayload, $webhookSecret);
            $exp2 = hash_hmac('sha256', $rawPayload, $webhookSecret);
            if (hash_equals($exp1, $v1) || hash_equals($exp2, $v1)) {
                return true;
            }
        }
    }

    // 2. Format: sha256=<hex> or plain <hex>
    $cleanSig = preg_replace('/^sha256=/i', '', $headerValue);
    $expectedHex = hash_hmac('sha256', $rawPayload, $webhookSecret);
    if (hash_equals($expectedHex, strtolower($cleanSig))) {
        return true;
    }

    // 3. Base64-encoded HMAC-SHA256 fallback
    $expectedB64 = base64_encode(hash_hmac('sha256', $rawPayload, $webhookSecret, true));
    if (hash_equals($expectedB64, $cleanSig)) {
        return true;
    }

    return false;
}

$rawPayload = file_get_contents('php://input');
if (!$rawPayload) {
    kcf_log_webhook($connect, '', '', false, 400, 'empty_payload', '');
    http_response_code(400);
    echo json_encode(array('status' => 'error', 'message' => 'Empty webhook payload'));
    exit;
}

// Check all common signature header names
$signatureHeader = '';
$sigHeaderKeys = array(
    'HTTP_X_WEBHOOK_SIGNATURE',
    'HTTP_X_BACHS_SIGNATURE',
    'HTTP_X_SIGNATURE',
    'HTTP_BACHS_SIGNATURE',
    'HTTP_WEBHOOK_SIGNATURE'
);
foreach ($sigHeaderKeys as $hk) {
    if (!empty($_SERVER[$hk])) {
        $signatureHeader = trim($_SERVER[$hk]);
        break;
    }
}

$webhookSecret = defined('BACHS_WEBHOOK_SECRET') ? trim(BACHS_WEBHOOK_SECRET) : '';
$sigValid = true;
if ($webhookSecret !== '' && $webhookSecret !== 'PUT_YOUR_BACHS_WEBHOOK_SECRET_HERE') {
    $sigValid = kcf_verify_bachs_signature($rawPayload, $webhookSecret, $signatureHeader);
    if (!$sigValid) {
        kcf_log_webhook($connect, 'signature_rejected', '', false, 401, 'invalid_signature', $rawPayload);
        http_response_code(401);
        echo json_encode(array('status' => 'error', 'message' => 'Invalid webhook signature'));
        exit;
    }
}

$payload = json_decode($rawPayload, true);
if (!is_array($payload)) {
    kcf_log_webhook($connect, 'invalid_json', '', $sigValid, 400, 'invalid_json', $rawPayload);
    http_response_code(400);
    echo json_encode(array('status' => 'error', 'message' => 'Invalid JSON payload'));
    exit;
}

$event = isset($payload['event']) ? strtolower(trim((string)$payload['event']))
    : (isset($payload['type']) ? strtolower(trim((string)$payload['type'])) : '');
$data = (isset($payload['data']) && is_array($payload['data'])) ? $payload['data'] : $payload;

$status = isset($data['status']) ? strtoupper(trim((string)$data['status'])) : '';
$payStatus = isset($data['payment_status']) ? strtoupper(trim((string)$data['payment_status'])) : '';
$chargeStatus = (isset($data['charge']) && isset($data['charge']['status'])) ? strtoupper(trim((string)$data['charge']['status'])) : '';

$successStatuses = array('COMPLETE', 'COMPLETED', 'SUCCEEDED', 'SUCCESS', 'PAID');
$successEvents = array('payment.succeeded', 'checkout.session.completed', 'checkout.completed', 'payment.completed', 'charge.succeeded');
$failEvents = array('payment.failed', 'charge.failed', 'payment.expired', 'checkout.session.expired');

$isSuccess = in_array($event, $successEvents)
    || in_array($status, $successStatuses)
    || in_array($payStatus, $successStatuses)
    || in_array($chargeStatus, $successStatuses);

$checkoutId = '';
if (!empty($data['checkout_id'])) $checkoutId = (string)$data['checkout_id'];
elseif (!empty($data['session_id'])) $checkoutId = (string)$data['session_id'];
elseif (!empty($data['id'])) $checkoutId = (string)$data['id'];

$customRef = !empty($data['reference']) ? (string)$data['reference'] : '';
$referenceId = $checkoutId ?: $customRef;

// Match against bachs_orders table in MySQL
$order = null;
$lookupTerms = array_filter(array($checkoutId, $customRef));
foreach ($lookupTerms as $term) {
    $sTerm = mysqli_real_escape_string($connect, $term);
    $oq = mysqli_query($connect, "SELECT * FROM bachs_orders WHERE checkout_id = '$sTerm' OR reference = '$sTerm' LIMIT 1");
    if ($oq && mysqli_num_rows($oq) > 0) {
        $order = mysqli_fetch_assoc($oq);
        break;
    }
}

$metadata = (isset($data['metadata']) && is_array($data['metadata'])) ? $data['metadata']
    : ((isset($data['meta']) && is_array($data['meta'])) ? $data['meta'] : array());

$product = $order ? $order['product'] : (isset($metadata['product']) ? (string)$metadata['product'] : '');
$userId = $order && !empty($order['user_id']) ? (string)$order['user_id'] : (isset($metadata['user_id']) ? (string)$metadata['user_id'] : '');
$itemId = isset($metadata['item_id']) ? (string)$metadata['item_id'] : '';

$email = $order && !empty($order['email']) ? (string)$order['email'] : '';
if ($email === '' && !empty($metadata['email'])) $email = (string)$metadata['email'];
if ($email === '' && isset($data['customer']['email'])) $email = (string)$data['customer']['email'];
if ($email === '' && isset($data['customer_details']['email'])) $email = (string)$data['customer_details']['email'];

if ($userId === '' && $email !== '') {
    $userId = kcf_find_user_id_by_email($connect, $email);
}

if ($itemId === '' && strpos($product, 'live-item:') === 0) {
    $parts = explode(':', $product);
    if (isset($parts[1])) $itemId = $parts[1];
    if ($userId === '' && isset($parts[2])) $userId = $parts[2];
}

$amount = isset($data['amount']) ? (string)$data['amount'] : ($order ? $order['amount'] : '');
$currency = isset($data['currency']) ? (string)$data['currency'] : ($order ? $order['currency'] : '');
$now = date('Y-m-d H:i:s');
$outcome = 'ignored';
$creditsGranted = 0;
$purchaseRecorded = false;

if ($isSuccess) {
    $ledgerRef = 'bachs_' . ($checkoutId ?: ($customRef ?: md5($rawPayload)));
    $packCredits = $order ? intval($order['credits_to_grant']) : kcf_credits_for_product($product);
    if ($packCredits <= 0 && $product !== '') {
        $packCredits = kcf_credits_for_product($product);
    }

    if ($packCredits > 0 && $userId !== '') {
        $metaStr = json_encode(array(
            'product' => $product,
            'checkout_id' => $checkoutId,
            'reference' => $customRef,
            'email' => $email,
            'event' => $event,
            'provider' => 'bachs_webhook'
        ));
        $creditRes = kcf_add_credits_idempotent($connect, $userId, $packCredits, $ledgerRef, 'purchase', $amount, $currency, $metaStr);
        $creditsGranted = $creditRes['credited'] ? $packCredits : 0;
        if (kcf_is_studio_plan_product($product) && $creditRes['credited']) {
            kcf_activate_studio_plan($connect, $userId, $product, 30);
        }
        $purchaseRecorded = true;
        $outcome = $creditRes['credited'] ? ('credited_' . $packCredits . '_to_' . $userId) : 'already_credited_idempotent';
    } elseif ($itemId !== '' && $userId !== '') {
        $safeUser = mysqli_real_escape_string($connect, $userId);
        $safeItem = mysqli_real_escape_string($connect, $itemId);
        $safeRef = mysqli_real_escape_string($connect, $ledgerRef);
        $date = date("Y-m-d");
        $time = date("H:i:s");

        $check = mysqli_query($connect, "SELECT id FROM media_purchases WHERE reference_id = '$safeRef' LIMIT 1");
        if (!$check || mysqli_num_rows($check) === 0) {
            $price = $amount ?: '0';
            $getItem = mysqli_query($connect, "SELECT price FROM media_item WHERE item_id = '$safeItem' LIMIT 1");
            if ($getItem && mysqli_num_rows($getItem) > 0) {
                $row = mysqli_fetch_assoc($getItem);
                if (!empty($row['price'])) $price = $row['price'];
            }
            $sPrice = mysqli_real_escape_string($connect, $price);
            $insert = mysqli_query(
                $connect,
                "INSERT INTO media_purchases SET user_id = '$safeUser', item_id = '$safeItem', reference_id = '$safeRef', price = '$sPrice', date = '$date', time = '$time'"
            );
            $purchaseRecorded = (bool)$insert;
            $outcome = $insert ? ('unlocked_item_' . $itemId) : 'db_insert_error';
        } else {
            $purchaseRecorded = true;
            $outcome = 'item_already_unlocked';
        }
    } else {
        $outcome = 'success_missing_user_needs_reconcile';
    }

    if ($order) {
        $sOrderRef = mysqli_real_escape_string($connect, $order['reference']);
        $sUid = mysqli_real_escape_string($connect, $userId);
        $creditedFlag = $purchaseRecorded ? 1 : intval($order['credited']);
        mysqli_query(
            $connect,
            "UPDATE bachs_orders SET status = 'success', credited = $creditedFlag, user_id = IF(user_id IS NULL OR user_id = '', '$sUid', user_id), updated_at = '$now' WHERE reference = '$sOrderRef'"
        );
    }
} elseif (in_array($event, $failEvents) || in_array($status, array('FAILED', 'EXPIRED', 'CANCELLED', 'CANCELED'))) {
    $outcome = 'payment_' . strtolower($status ?: $event);
    if ($order) {
        $sOrderRef = mysqli_real_escape_string($connect, $order['reference']);
        $newSt = (strpos($outcome, 'cancel') !== false || strpos($outcome, 'expir') !== false) ? 'cancelled' : 'failed';
        mysqli_query($connect, "UPDATE bachs_orders SET status = '$newSt', updated_at = '$now' WHERE reference = '$sOrderRef'");
    }
}

kcf_log_webhook($connect, $event ?: 'unknown', $referenceId, $sigValid, 200, $outcome, $rawPayload);

http_response_code(200);
echo json_encode(array(
    'status' => 'received',
    'event' => $event ?: 'unknown',
    'reference' => $referenceId,
    'credits_granted' => $creditsGranted,
    'purchase_recorded' => $purchaseRecorded,
    'outcome' => $outcome
));
exit;
?>
