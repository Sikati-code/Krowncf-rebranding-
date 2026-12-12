<?php
session_start();
include('connect.php');
require_once('../web_api/credits_lib.php');

if (!isset($_SESSION['MM_Username']) || !$_SESSION['MM_Username']) {
    header('Location: ./');
    exit;
}

kcf_ensure_tables($connect);

$type = isset($_GET['type']) ? trim($_GET['type']) : '';
$now = date('Y-m-d H:i:s');

if ($type === 'category') {
    $cid = isset($_GET['id']) ? intval($_GET['id']) : 0;
    $isFree = (isset($_GET['free']) && intval($_GET['free']) === 1) ? 1 : 0;
    if ($cid > 0) {
        mysqli_query(
            $connect,
            "INSERT INTO category_pricing (category_id, is_free, updated_at)
             VALUES ($cid, $isFree, '$now')
             ON DUPLICATE KEY UPDATE is_free = $isFree, updated_at = '$now'"
        );
        $msg = $isFree ? 'Category marked as FREE (0 credits).' : 'Category set to PAID (1 credit per design).';
        header('Location: categories?crr=' . urlencode(base64_encode($msg)));
        exit;
    }
    header('Location: categories');
    exit;
}

if ($type === 'item') {
    $itemId = isset($_GET['id']) ? mysqli_real_escape_string($connect, trim($_GET['id'])) : '';
    $mode = isset($_GET['mode']) ? strtolower(trim($_GET['mode'])) : 'inherit';
    if (!in_array($mode, array('inherit', 'free', 'credit'))) {
        $mode = 'inherit';
    }
    if ($itemId !== '') {
        if ($mode === 'inherit') {
            mysqli_query($connect, "DELETE FROM item_pricing WHERE item_id = '$itemId'");
            $msg = 'Design pricing reset to inherit its category setting.';
        } else {
            $cost = ($mode === 'free') ? 0 : 1;
            mysqli_query(
                $connect,
                "INSERT INTO item_pricing (item_id, pricing_mode, credit_cost, updated_at)
                 VALUES ('$itemId', '$mode', $cost, '$now')
                 ON DUPLICATE KEY UPDATE pricing_mode = '$mode', credit_cost = $cost, updated_at = '$now'"
            );
            $msg = ($mode === 'free') ? 'Design marked as FREE (0 credits).' : 'Design set to PAID (1 credit).';
        }
        header('Location: media-items?crr=' . urlencode(base64_encode($msg)));
        exit;
    }
    header('Location: media-items');
    exit;
}

header('Location: dashboard');
exit;
?>
