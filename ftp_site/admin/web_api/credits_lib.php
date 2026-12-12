<?php
/**
 * Shared MySQL Credits, Transaction Ledger, Pricing, and Inquiry Library
 * PHP 7.3+ compatible for Krown Creative Factory (krowncf.com)
 */

function kcf_ensure_tables($connect) {
    static $initialized = false;
    if ($initialized || !$connect) {
        return;
    }
    $initialized = true;

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS user_credits (
        user_id VARCHAR(128) NOT NULL PRIMARY KEY,
        credits INT NOT NULL DEFAULT 0,
        welcome_granted TINYINT(1) NOT NULL DEFAULT 0,
        updated_at DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS credit_ledger (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(128) NOT NULL,
        delta INT NOT NULL,
        balance_after INT NOT NULL DEFAULT 0,
        reason VARCHAR(64) NOT NULL,
        reference VARCHAR(191) NOT NULL,
        item_id VARCHAR(128) NULL,
        amount VARCHAR(32) NULL,
        currency VARCHAR(16) NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'completed',
        meta TEXT NULL,
        created_at DATETIME NOT NULL,
        UNIQUE KEY uniq_reference (reference),
        KEY idx_user_id (user_id),
        KEY idx_item_id (item_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS category_pricing (
        category_id INT NOT NULL PRIMARY KEY,
        is_free TINYINT(1) NOT NULL DEFAULT 0,
        updated_at DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS item_pricing (
        item_id VARCHAR(128) NOT NULL PRIMARY KEY,
        pricing_mode VARCHAR(16) NOT NULL DEFAULT 'inherit',
        credit_cost INT NOT NULL DEFAULT 1,
        updated_at DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS bachs_orders (
        reference VARCHAR(128) NOT NULL PRIMARY KEY,
        checkout_id VARCHAR(128) NULL,
        user_id VARCHAR(128) NULL,
        email VARCHAR(191) NULL,
        product VARCHAR(128) NOT NULL,
        credits_to_grant INT NOT NULL DEFAULT 0,
        amount VARCHAR(32) NOT NULL,
        currency VARCHAR(16) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'pending',
        credited TINYINT(1) NOT NULL DEFAULT 0,
        raw_response TEXT NULL,
        created_at DATETIME NOT NULL,
        updated_at DATETIME NOT NULL,
        KEY idx_checkout_id (checkout_id),
        KEY idx_user_id (user_id),
        KEY idx_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS webhook_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        provider VARCHAR(32) NOT NULL,
        event VARCHAR(64) NULL,
        reference VARCHAR(128) NULL,
        signature_valid TINYINT(1) NOT NULL DEFAULT 0,
        http_status INT NOT NULL DEFAULT 200,
        outcome VARCHAR(191) NULL,
        payload LONGTEXT NULL,
        created_at DATETIME NOT NULL,
        KEY idx_reference (reference)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS branding_inquiries (
        id INT AUTO_INCREMENT PRIMARY KEY,
        inquiry_type VARCHAR(32) NOT NULL,
        name VARCHAR(191) NULL,
        email VARCHAR(191) NULL,
        phone VARCHAR(64) NULL,
        subject VARCHAR(255) NULL,
        payload_json LONGTEXT NOT NULL,
        email_sent TINYINT(1) NOT NULL DEFAULT 0,
        mail_error TEXT NULL,
        created_at DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS user_subscriptions (
        user_id VARCHAR(128) NOT NULL PRIMARY KEY,
        plan_id VARCHAR(64) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'active',
        expires_at DATETIME NOT NULL,
        updated_at DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // Seed African-focused free categories once if category_pricing is completely empty
    $cntRes = mysqli_query($connect, "SELECT COUNT(*) AS c FROM category_pricing");
    if ($cntRes) {
        $cntRow = mysqli_fetch_assoc($cntRes);
        if (intval($cntRow['c']) === 0) {
            $now = date('Y-m-d H:i:s');
            $cats = mysqli_query($connect, "SELECT id, name FROM categories");
            if ($cats) {
                while ($cat = mysqli_fetch_assoc($cats)) {
                    $nameLower = strtolower(trim($cat['name']));
                    $isFree = (strpos($nameLower, 'nigeria') !== false
                        || strpos($nameLower, 'cameroon') !== false
                        || strpos($nameLower, 'african') !== false) ? 1 : 0;
                    $cid = intval($cat['id']);
                    mysqli_query($connect, "INSERT IGNORE INTO category_pricing (category_id, is_free, updated_at) VALUES ($cid, $isFree, '$now')");
                }
            }
        }
    }
}

function kcf_preview_url($baseUrl, $filename) {
    $clean = trim((string)$filename);
    if ($clean === '') {
        return null;
    }
    $parts = explode('/', str_replace('\\', '/', $clean));
    $encoded = array();
    foreach ($parts as $p) {
        if ($p !== '') {
            $encoded[] = rawurlencode($p);
        }
    }
    if (empty($encoded)) {
        return null;
    }
    return rtrim($baseUrl, '/') . '/' . implode('/', $encoded);
}

function kcf_ensure_user_credit_row($connect, $userId) {
    kcf_ensure_tables($connect);
    $safeUid = mysqli_real_escape_string($connect, trim((string)$userId));
    if ($safeUid === '') {
        return 0;
    }
    $now = date('Y-m-d H:i:s');
    mysqli_query($connect, "INSERT IGNORE INTO user_credits (user_id, credits, welcome_granted, updated_at) VALUES ('$safeUid', 0, 0, '$now')");
    $res = mysqli_query($connect, "SELECT credits FROM user_credits WHERE user_id = '$safeUid' LIMIT 1");
    if ($res && mysqli_num_rows($res) > 0) {
        $row = mysqli_fetch_assoc($res);
        return intval($row['credits']);
    }
    return 0;
}

function kcf_get_user_credits($connect, $userId) {
    return kcf_ensure_user_credit_row($connect, $userId);
}

function kcf_grant_welcome_credit($connect, $userId) {
    kcf_ensure_tables($connect);
    $safeUid = mysqli_real_escape_string($connect, trim((string)$userId));
    if ($safeUid === '') {
        return array('granted' => false, 'credits' => 0);
    }

    kcf_ensure_user_credit_row($connect, $userId);
    $now = date('Y-m-d H:i:s');
    $ref = 'welcome_' . $safeUid;

    $ins = mysqli_query(
        $connect,
        "INSERT IGNORE INTO credit_ledger (user_id, delta, balance_after, reason, reference, status, meta, created_at)
         VALUES ('$safeUid', 5, 5, 'welcome_credit', '$ref', 'completed', '{\"note\":\"5 free welcome coins on account creation\"}', '$now')"
    );

    if ($ins && mysqli_affected_rows($connect) === 1) {
        mysqli_query(
            $connect,
            "UPDATE user_credits SET credits = credits + 5, welcome_granted = 1, updated_at = '$now' WHERE user_id = '$safeUid'"
        );
        $bal = kcf_get_user_credits($connect, $userId);
        mysqli_query($connect, "UPDATE credit_ledger SET balance_after = $bal WHERE reference = '$ref'");
        return array('granted' => true, 'credits' => $bal);
    }

    return array('granted' => false, 'credits' => kcf_get_user_credits($connect, $userId));
}

function kcf_add_credits_idempotent($connect, $userId, $credits, $reference, $reason = 'purchase', $amount = '', $currency = '', $metaJson = '') {
    kcf_ensure_tables($connect);
    $safeUid = mysqli_real_escape_string($connect, trim((string)$userId));
    $safeRef = mysqli_real_escape_string($connect, trim((string)$reference));
    $safeReason = mysqli_real_escape_string($connect, trim((string)$reason));
    $safeAmt = mysqli_real_escape_string($connect, trim((string)$amount));
    $safeCur = mysqli_real_escape_string($connect, trim((string)$currency));
    $safeMeta = mysqli_real_escape_string($connect, trim((string)$metaJson));
    $add = intval($credits);

    if ($safeUid === '' || $safeRef === '' || $add <= 0) {
        return array('credited' => false, 'already_processed' => false, 'credits' => kcf_get_user_credits($connect, $userId));
    }

    kcf_ensure_user_credit_row($connect, $userId);
    $now = date('Y-m-d H:i:s');

    $ins = mysqli_query(
        $connect,
        "INSERT IGNORE INTO credit_ledger (user_id, delta, balance_after, reason, reference, amount, currency, status, meta, created_at)
         VALUES ('$safeUid', $add, 0, '$safeReason', '$safeRef', '$safeAmt', '$safeCur', 'completed', '$safeMeta', '$now')"
    );

    if ($ins && mysqli_affected_rows($connect) === 1) {
        mysqli_query(
            $connect,
            "UPDATE user_credits SET credits = credits + $add, updated_at = '$now' WHERE user_id = '$safeUid'"
        );
        $bal = kcf_get_user_credits($connect, $userId);
        mysqli_query($connect, "UPDATE credit_ledger SET balance_after = $bal WHERE reference = '$safeRef'");
        return array('credited' => true, 'already_processed' => false, 'credits' => $bal);
    }

    return array('credited' => false, 'already_processed' => true, 'credits' => kcf_get_user_credits($connect, $userId));
}


require_once __DIR__ . '/credits_lib_ledger.php';
?>
