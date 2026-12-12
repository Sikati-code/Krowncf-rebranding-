<?php
/**
 * Bachs.io Payment Gateway Endpoint for Krown Creative Factory
 * URL: https://krowncf.com/admin/web_api/bachsCheckout
 *
 * Actions:
 *   - POST action=initialize (amount, currency, email, reference, product, return_url, user_id, item_id)
 *   - POST action=verify (session_id / reference)
 *   - POST action=reconcile (checkout_id, email / user_id)
 */

require_once __DIR__ . '/payment_config.php';
require_once __DIR__ . '/../pages/connect.php';
require_once __DIR__ . '/credits_lib.php';

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, *");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

kcf_ensure_tables($connect);

$rawInput = file_get_contents('php://input');
$jsonBody = json_decode($rawInput, true);
$input = is_array($jsonBody) ? $jsonBody : $_POST;

$action = isset($input['action']) ? trim($input['action']) : 'initialize';
$secretKey = defined('BACHS_SECRET_KEY') ? trim(BACHS_SECRET_KEY) : '';

if (!$secretKey || $secretKey === 'PUT_YOUR_BACHS_SECRET_KEY_HERE') {
    http_response_code(503);
    echo json_encode(array(
        'status' => 'error',
        'error' => 'gateway_not_configured',
        'message' => 'BACHS_SECRET_KEY is not configured yet in admin/web_api/payment_config.php'
    ));
    exit;
}

$baseUrl = (strpos($secretKey, 'sk_sandbox_') === 0 || strpos($secretKey, 'sk_test_') === 0)
    ? 'https://sandbox-api.bachs.io/v1'
    : 'https://api.bachs.io/v1';

// Helper to verify & fulfill an order against Bachs.io API
function kcf_verify_and_fulfill_bachs($connect, $baseUrl, $secretKey, $sessionIdOrRef, $overrideUserId = '', $overrideEmail = '') {
    $safeLookup = mysqli_real_escape_string($connect, trim($sessionIdOrRef));
    $order = null;
    if ($safeLookup !== '') {
        $q = mysqli_query($connect, "SELECT * FROM bachs_orders WHERE reference = '$safeLookup' OR checkout_id = '$safeLookup' LIMIT 1");
        if ($q && mysqli_num_rows($q) > 0) {
            $order = mysqli_fetch_assoc($q);
        }
    }

    $checkoutId = $sessionIdOrRef;
    if ($order && !empty($order['checkout_id'])) {
        $checkoutId = $order['checkout_id'];
    } elseif (strpos($checkoutId, 'chk_') !== 0) {
        // Fallback to legacy JSON map if present
        $legacyMap = __DIR__ . '/bachs_sessions.json';
        if (file_exists($legacyMap)) {
            $map = json_decode(@file_get_contents($legacyMap), true);
            if (is_array($map) && isset($map[$checkoutId])) {
                $checkoutId = $map[$checkoutId];
            }
        }
    }

    $ch = curl_init($baseUrl . '/checkout-sessions/' . urlencode($checkoutId));
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, array(
        'Authorization: Bearer ' . $secretKey,
        'Accept: application/json'
    ));
    curl_setopt($ch, CURLOPT_TIMEOUT, 20);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    $decoded = json_decode($response, true);
    $data = (isset($decoded['data']) && is_array($decoded['data'])) ? $decoded['data'] : $decoded;

    if ($httpCode < 200 || $httpCode >= 300 || !is_array($data)) {
        return array(
            'status' => 'failed',
            'reference' => $checkoutId,
            'message' => isset($decoded['detail']) ? $decoded['detail'] : 'Unable to verify checkout session with Bachs.io',
            'product' => $order ? $order['product'] : null,
            'credits_granted' => 0,
            'balance' => null
        );
    }

    $rawStatus = isset($data['status']) ? strtoupper(trim((string)$data['status'])) : '';
    $payStatus = isset($data['payment_status']) ? strtoupper(trim((string)$data['payment_status'])) : '';
    $chargeStatus = (isset($data['charge']) && isset($data['charge']['status'])) ? strtoupper(trim((string)$data['charge']['status'])) : '';

    $successSet = array('COMPLETE', 'COMPLETED', 'SUCCEEDED', 'SUCCESS', 'PAID');
    $cancelSet = array('CANCELLED', 'CANCELED', 'ABANDONED', 'EXPIRED');
    $failSet = array('DECLINED', 'FAILED');

    $paymentStatus = 'pending';
    if (in_array($rawStatus, $successSet) || in_array($payStatus, $successSet) || in_array($chargeStatus, $successSet)) {
        $paymentStatus = 'success';
    } elseif (in_array($rawStatus, $cancelSet) || in_array($payStatus, $cancelSet) || in_array($chargeStatus, $cancelSet)) {
        $paymentStatus = 'cancelled';
    } elseif (in_array($rawStatus, $failSet) || in_array($payStatus, $failSet) || in_array($chargeStatus, $failSet)) {
        $paymentStatus = 'failed';
    }

    $meta = (isset($data['metadata']) && is_array($data['metadata'])) ? $data['metadata'] : array();
    $product = $order ? $order['product'] : (isset($meta['product']) ? (string)$meta['product'] : '');
    $userId = trim($overrideUserId);
    if ($userId === '' && $order && !empty($order['user_id'])) $userId = $order['user_id'];
    if ($userId === '' && !empty($meta['user_id'])) $userId = (string)$meta['user_id'];

    $email = trim($overrideEmail);
    if ($email === '' && $order && !empty($order['email'])) $email = $order['email'];
    if ($email === '' && isset($data['customer']['email'])) $email = (string)$data['customer']['email'];
    if ($userId === '' && $email !== '') {
        $userId = kcf_find_user_id_by_email($connect, $email);
    }

    $creditsToGrant = $order ? intval($order['credits_to_grant']) : kcf_credits_for_product($product);
    if ($creditsToGrant <= 0 && $product !== '') {
        $creditsToGrant = kcf_credits_for_product($product);
    }

    $amount = isset($data['amount']) ? (string)$data['amount'] : ($order ? $order['amount'] : '');
    $currency = isset($data['currency']) ? (string)$data['currency'] : ($order ? $order['currency'] : '');
    $actualCheckoutId = isset($data['checkout_id']) ? (string)$data['checkout_id'] : $checkoutId;
    $now = date('Y-m-d H:i:s');

    $creditedNow = false;
    $newBalance = ($userId !== '') ? kcf_get_user_credits($connect, $userId) : null;

    if ($paymentStatus === 'success') {
        $ledgerRef = 'bachs_' . $actualCheckoutId;
        if ($creditsToGrant > 0 && $userId !== '') {
            $metaStr = json_encode(array(
                'product' => $product,
                'checkout_id' => $actualCheckoutId,
                'email' => $email,
                'provider' => 'bachs'
            ));
            $res = kcf_add_credits_idempotent($connect, $userId, $creditsToGrant, $ledgerRef, 'purchase', $amount, $currency, $metaStr);
            $creditedNow = (bool)$res['credited'];
            $newBalance = intval($res['credits']);
            if (kcf_is_studio_plan_product($product) && $creditedNow) {
                kcf_activate_studio_plan($connect, $userId, $product, 30);
            }
        } elseif (strpos($product, 'live-item:') === 0 && $userId !== '') {
            $parts = explode(':', $product);
            $itemId = isset($parts[1]) ? $parts[1] : '';
            if ($itemId !== '') {
                $safeUid = mysqli_real_escape_string($connect, $userId);
                $safeItem = mysqli_real_escape_string($connect, $itemId);
                $safeRef = mysqli_real_escape_string($connect, $ledgerRef);
                $chk = mysqli_query($connect, "SELECT id FROM media_purchases WHERE reference_id = '$safeRef' LIMIT 1");
                if (!$chk || mysqli_num_rows($chk) === 0) {
                    $date = date('Y-m-d');
                    $time = date('H:i:s');
                    $safeAmt = mysqli_real_escape_string($connect, $amount);
                    mysqli_query($connect, "INSERT INTO media_purchases SET user_id = '$safeUid', item_id = '$safeItem', reference_id = '$safeRef', price = '$safeAmt', date = '$date', time = '$time'");
                    $creditedNow = true;
                }
            }
        }

        if ($order) {
            $sRef = mysqli_real_escape_string($connect, $order['reference']);
            $sUid = mysqli_real_escape_string($connect, $userId);
            $sRaw = mysqli_real_escape_string($connect, substr((string)$response, 0, 4000));
            $creditedFlag = ($userId !== '') ? 1 : intval($order['credited']);
            mysqli_query($connect, "UPDATE bachs_orders SET status = 'success', credited = $creditedFlag, user_id = IF(user_id IS NULL OR user_id = '', '$sUid', user_id), raw_response = '$sRaw', updated_at = '$now' WHERE reference = '$sRef'");
        }
    } elseif ($order && ($paymentStatus === 'failed' || $paymentStatus === 'cancelled')) {
        $sRef = mysqli_real_escape_string($connect, $order['reference']);
        $sSt = mysqli_real_escape_string($connect, $paymentStatus);
        mysqli_query($connect, "UPDATE bachs_orders SET status = '$sSt', updated_at = '$now' WHERE reference = '$sRef'");
    }

    return array(
        'status' => $paymentStatus,
        'reference' => $actualCheckoutId,
        'order_reference' => $order ? $order['reference'] : $sessionIdOrRef,
        'product' => $product ?: null,
        'credits_granted' => ($paymentStatus === 'success') ? $creditsToGrant : 0,
        'credited_now' => $creditedNow,
        'balance' => $newBalance,
        'user_id' => $userId ?: null,
        'data' => $data
    );
}

if ($action === 'initialize') {
    $amountNum = isset($input['amount']) ? floatval($input['amount']) : 0;
    $currency = isset($input['currency']) ? strtoupper(trim($input['currency'])) : 'XAF';
    $email = isset($input['email']) ? strtolower(trim($input['email'])) : '';
    $reference = isset($input['reference']) ? trim($input['reference']) : ('kcf_bachs_' . time() . '_' . rand(100, 999));
    $product = isset($input['product']) ? trim($input['product']) : '';
    $userId = isset($input['user_id']) ? trim((string)$input['user_id']) : '';
    $itemId = isset($input['item_id']) ? trim((string)$input['item_id']) : '';
    $returnUrl = isset($input['return_url']) ? trim($input['return_url']) : 'https://krowncf.com/payment/callback/bachs';

    if ($userId === '' && $email !== '') {
        $userId = kcf_find_user_id_by_email($connect, $email);
    }

    if ($amountNum <= 0 || !$email) {
        http_response_code(400);
        echo json_encode(array(
            'status' => 'error',
            'error' => 'bad_request',
            'message' => 'Amount and email are required'
        ));
        exit;
    }

    $sep = (strpos($returnUrl, '?') !== false) ? '&' : '?';
    $payload = array(
        'pricing' => array(
            'amount' => strval($amountNum),
            'currency' => $currency
        ),
        'customer' => array(
            'email' => $email
        ),
        'reference' => $reference,
        'return_url' => $returnUrl . $sep . 'reference=' . urlencode($reference) . '&product=' . urlencode($product),
        'success_url' => $returnUrl . $sep . 'reference=' . urlencode($reference) . '&product=' . urlencode($product) . '&status=success',
        'cancel_url' => $returnUrl . $sep . 'reference=' . urlencode($reference) . '&product=' . urlencode($product) . '&status=cancelled',
        'metadata' => array(
            'reference' => $reference,
            'product' => $product,
            'user_id' => $userId,
            'item_id' => $itemId,
            'email' => $email,
            'site' => 'krowncf'
        )
    );

    $ch = curl_init($baseUrl . '/checkout-sessions');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    curl_setopt($ch, CURLOPT_HTTPHEADER, array(
        'Authorization: Bearer ' . $secretKey,
        'Content-Type: application/json',
        'Accept: application/json'
    ));
    curl_setopt($ch, CURLOPT_TIMEOUT, 25);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    $decoded = json_decode($response, true);
    $data = (isset($decoded['data']) && is_array($decoded['data'])) ? $decoded['data'] : $decoded;
    $checkoutUrl = isset($data['checkout_url']) ? $data['checkout_url'] : (isset($data['url']) ? $data['url'] : null);
    $sessionId = isset($data['checkout_id'])
        ? $data['checkout_id']
        : (isset($data['id']) ? $data['id'] : (isset($data['session_id']) ? $data['session_id'] : $reference));

    if ($httpCode >= 200 && $httpCode < 300 && $checkoutUrl) {
        $now = date('Y-m-d H:i:s');
        $sRef = mysqli_real_escape_string($connect, $reference);
        $sChk = mysqli_real_escape_string($connect, $sessionId);
        $sUid = mysqli_real_escape_string($connect, $userId);
        $sEmail = mysqli_real_escape_string($connect, $email);
        $sProd = mysqli_real_escape_string($connect, $product);
        $sAmt = mysqli_real_escape_string($connect, strval($amountNum));
        $sCur = mysqli_real_escape_string($connect, $currency);
        $sRaw = mysqli_real_escape_string($connect, substr((string)$response, 0, 4000));
        $credits = kcf_credits_for_product($product);

        mysqli_query(
            $connect,
            "INSERT INTO bachs_orders (reference, checkout_id, user_id, email, product, credits_to_grant, amount, currency, status, credited, raw_response, created_at, updated_at)
             VALUES ('$sRef', '$sChk', '$sUid', '$sEmail', '$sProd', $credits, '$sAmt', '$sCur', 'pending', 0, '$sRaw', '$now', '$now')
             ON DUPLICATE KEY UPDATE checkout_id = '$sChk', updated_at = '$now'"
        );

        echo json_encode(array(
            'status' => 'success',
            'url' => $checkoutUrl,
            'checkout_url' => $checkoutUrl,
            'reference' => $sessionId,
            'checkout_id' => $sessionId,
            'order_reference' => $reference
        ));
        exit;
    }

    http_response_code(502);
    echo json_encode(array(
        'status' => 'error',
        'error' => 'gateway_rejected',
        'message' => isset($decoded['detail']) ? $decoded['detail'] : (isset($decoded['message']) ? $decoded['message'] : 'Bachs.io rejected the checkout session request')
    ));
    exit;
}

if ($action === 'verify' || $action === 'reconcile') {
    $sessionId = isset($input['checkout_id']) ? trim($input['checkout_id'])
        : (isset($input['session_id']) ? trim($input['session_id'])
        : (isset($input['reference']) ? trim($input['reference']) : ''));

    if (!$sessionId) {
        http_response_code(400);
        echo json_encode(array('status' => 'error', 'message' => 'Missing session_id or checkout_id'));
        exit;
    }

    $overrideUid = isset($input['user_id']) ? trim((string)$input['user_id']) : '';
    $overrideEmail = isset($input['email']) ? trim((string)$input['email']) : '';

    $result = kcf_verify_and_fulfill_bachs($connect, $baseUrl, $secretKey, $sessionId, $overrideUid, $overrideEmail);
    echo json_encode($result);
    exit;
}

http_response_code(400);
echo json_encode(array('status' => 'error', 'message' => 'Invalid action'));
exit;
?>
