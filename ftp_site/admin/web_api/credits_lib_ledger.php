<?php
function kcf_credits_for_product($product) {
    $p = strtolower(trim((string)$product));
    if ($p === 'single') return 3;          // Starter Pack: 3 coins
    if ($p === 'pack5') return 15;          // Creator Pack: 15 coins
    if ($p === 'pack10') return 35;         // Super Value Pack: 30 + 5 FREE bonus coins!
    if ($p === 'studio_creator') return 25; // Studio Creator Monthly: 25 coins + unlimited uploads
    if ($p === 'studio_pro') return 75;     // Studio Pro Monthly: 75 coins + unlimited uploads + agency rights
    return 0;
}

function kcf_is_studio_plan_product($product) {
    $p = strtolower(trim((string)$product));
    return ($p === 'studio_creator' || $p === 'studio_pro');
}

function kcf_activate_studio_plan($connect, $userId, $planId, $days = 30) {
    kcf_ensure_tables($connect);
    $safeUid = mysqli_real_escape_string($connect, trim((string)$userId));
    $safePlan = mysqli_real_escape_string($connect, strtolower(trim((string)$planId)));
    if ($safeUid === '' || !kcf_is_studio_plan_product($safePlan)) {
        return null;
    }
    $nowTs = time();
    $baseTs = $nowTs;
    $q = mysqli_query($connect, "SELECT expires_at FROM user_subscriptions WHERE user_id = '$safeUid' LIMIT 1");
    if ($q && ($r = mysqli_fetch_assoc($q))) {
        $prevTs = strtotime($r['expires_at']);
        if ($prevTs && $prevTs > $baseTs) {
            $baseTs = $prevTs;
        }
    }
    $exp = date('Y-m-d H:i:s', $baseTs + (max(1, intval($days)) * 86400));
    $now = date('Y-m-d H:i:s', $nowTs);
    mysqli_query(
        $connect,
        "INSERT INTO user_subscriptions (user_id, plan_id, status, expires_at, updated_at)
         VALUES ('$safeUid', '$safePlan', 'active', '$exp', '$now')
         ON DUPLICATE KEY UPDATE plan_id = '$safePlan', status = 'active', expires_at = '$exp', updated_at = '$now'"
    );
    return array('plan_id' => $safePlan, 'active' => true, 'expires_at' => $exp);
}

function kcf_get_user_studio_plan($connect, $userId) {
    kcf_ensure_tables($connect);
    $safeUid = mysqli_real_escape_string($connect, trim((string)$userId));
    if ($safeUid === '') {
        return array('plan_id' => 'free', 'active' => false, 'expires_at' => null);
    }
    $q = mysqli_query($connect, "SELECT plan_id, status, expires_at FROM user_subscriptions WHERE user_id = '$safeUid' LIMIT 1");
    if ($q && ($r = mysqli_fetch_assoc($q))) {
        $expTs = strtotime($r['expires_at']);
        $active = ($r['status'] === 'active' && $expTs && $expTs > time());
        return array(
            'plan_id' => $active ? (string)$r['plan_id'] : 'free',
            'active' => $active,
            'expires_at' => (string)$r['expires_at']
        );
    }
    return array('plan_id' => 'free', 'active' => false, 'expires_at' => null);
}

function kcf_find_user_id_by_email($connect, $email) {
    $safeEmail = mysqli_real_escape_string($connect, trim((string)$email));
    if ($safeEmail === '') return '';
    $res = mysqli_query($connect, "SELECT user_id FROM users WHERE LOWER(email) = LOWER('$safeEmail') LIMIT 1");
    if ($res && mysqli_num_rows($res) > 0) {
        $row = mysqli_fetch_assoc($res);
        return (string)$row['user_id'];
    }
    return '';
}

function kcf_get_category_free_map($connect) {
    kcf_ensure_tables($connect);
    $map = array();
    $res = mysqli_query($connect, "SELECT category_id, is_free FROM category_pricing");
    if ($res) {
        while ($row = mysqli_fetch_assoc($res)) {
            $map[intval($row['category_id'])] = (intval($row['is_free']) === 1);
        }
    }
    return $map;
}

function kcf_get_item_pricing($connect, $itemRow, $categoryFreeMap = null) {
    kcf_ensure_tables($connect);
    $itemId = isset($itemRow['item_id']) ? (string)$itemRow['item_id'] : '';
    $catId = isset($itemRow['category_id']) ? intval($itemRow['category_id']) : 0;

    if ($itemId !== '') {
        $safeItem = mysqli_real_escape_string($connect, $itemId);
        $res = mysqli_query($connect, "SELECT pricing_mode, credit_cost FROM item_pricing WHERE item_id = '$safeItem' LIMIT 1");
        if ($res && mysqli_num_rows($res) > 0) {
            $pr = mysqli_fetch_assoc($res);
            $mode = strtolower(trim($pr['pricing_mode']));
            if ($mode === 'free') {
                return array('is_free' => true, 'credit_cost' => 0, 'pricing_mode' => 'free', 'source' => 'item');
            }
            if ($mode === 'credit' || $mode === 'paid') {
                $cost = max(1, intval($pr['credit_cost']));
                return array('is_free' => false, 'credit_cost' => $cost, 'pricing_mode' => 'credit', 'source' => 'item');
            }
        }
    }

    if ($catId > 0) {
        if (is_array($categoryFreeMap)) {
            $catIsFree = isset($categoryFreeMap[$catId]) ? (bool)$categoryFreeMap[$catId] : false;
        } else {
            $cres = mysqli_query($connect, "SELECT is_free FROM category_pricing WHERE category_id = $catId LIMIT 1");
            $catIsFree = ($cres && mysqli_num_rows($cres) > 0 && intval(mysqli_fetch_assoc($cres)['is_free']) === 1);
        }
        if ($catIsFree) {
            return array('is_free' => true, 'credit_cost' => 0, 'pricing_mode' => 'free', 'source' => 'category');
        }
    }

    return array('is_free' => false, 'credit_cost' => 1, 'pricing_mode' => 'credit', 'source' => 'default');
}

function kcf_user_owns_item($connect, $userId, $itemId) {
    $safeUid = mysqli_real_escape_string($connect, trim((string)$userId));
    $safeItem = mysqli_real_escape_string($connect, trim((string)$itemId));
    if ($safeUid === '' || $safeItem === '') return false;

    $q1 = mysqli_query($connect, "SELECT id FROM media_purchases WHERE user_id = '$safeUid' AND item_id = '$safeItem' LIMIT 1");
    if ($q1 && mysqli_num_rows($q1) > 0) return true;

    $q2 = mysqli_query($connect, "SELECT id FROM credit_ledger WHERE user_id = '$safeUid' AND item_id = '$safeItem' AND reason = 'download' LIMIT 1");
    if ($q2 && mysqli_num_rows($q2) > 0) return true;

    return false;
}

function kcf_unlock_item_with_credit($connect, $userId, $itemRow) {
    kcf_ensure_tables($connect);
    $safeUid = mysqli_real_escape_string($connect, trim((string)$userId));
    $itemId = (string)$itemRow['item_id'];
    $safeItem = mysqli_real_escape_string($connect, $itemId);

    if ($safeUid === '' || $safeUid === 'none' || $safeUid === 'guest') {
        return array('allowed' => false, 'reason' => 'signin_required', 'credits' => 0, 'charged' => 0);
    }

    $pricing = kcf_get_item_pricing($connect, $itemRow);
    $balance = kcf_get_user_credits($connect, $userId);

    // 1. Free category or free design -> 0 credits charged
    if ($pricing['is_free']) {
        return array(
            'allowed' => true,
            'reason' => 'free',
            'credits' => $balance,
            'charged' => 0,
            'is_free' => true
        );
    }

    // 2. Already owned/unlocked -> re-download free
    if (kcf_user_owns_item($connect, $userId, $itemId)) {
        return array(
            'allowed' => true,
            'reason' => 'already_owned',
            'credits' => $balance,
            'charged' => 0,
            'is_free' => false
        );
    }

    // 3. Atomic credit deduction
    $cost = max(1, intval($pricing['credit_cost']));
    $now = date('Y-m-d H:i:s');
    $upd = mysqli_query(
        $connect,
        "UPDATE user_credits SET credits = credits - $cost, updated_at = '$now' WHERE user_id = '$safeUid' AND credits >= $cost"
    );

    if ($upd && mysqli_affected_rows($connect) === 1) {
        $newBal = kcf_get_user_credits($connect, $userId);
        $ref = 'dl_' . $safeUid . '_' . $safeItem;
        $safeName = mysqli_real_escape_string($connect, isset($itemRow['name']) ? $itemRow['name'] : '');
        $meta = mysqli_real_escape_string($connect, json_encode(array('item_name' => $safeName, 'cost' => $cost)));

        mysqli_query(
            $connect,
            "INSERT IGNORE INTO credit_ledger (user_id, delta, balance_after, reason, reference, item_id, status, meta, created_at)
             VALUES ('$safeUid', -$cost, $newBal, 'download', '$ref', '$safeItem', 'completed', '$meta', '$now')"
        );

        $date = date('Y-m-d');
        $time = date('H:i:s');
        $price = isset($itemRow['price']) ? mysqli_real_escape_string($connect, $itemRow['price']) : '0';
        mysqli_query(
            $connect,
            "INSERT INTO media_purchases SET user_id = '$safeUid', item_id = '$safeItem', reference_id = '$ref', price = '$price', date = '$date', time = '$time'"
        );

        return array(
            'allowed' => true,
            'reason' => 'credit_deducted',
            'credits' => $newBal,
            'charged' => $cost,
            'is_free' => false
        );
    }

    return array(
        'allowed' => false,
        'reason' => 'insufficient_credits',
        'credits' => $balance,
        'required' => $cost,
        'charged' => 0,
        'is_free' => false
    );
}

function kcf_get_user_owned_ids($connect, $userId) {
    kcf_ensure_tables($connect);
    $safeUid = mysqli_real_escape_string($connect, trim((string)$userId));
    $ids = array();
    if ($safeUid === '') return $ids;

    $q1 = mysqli_query($connect, "SELECT DISTINCT item_id FROM media_purchases WHERE user_id = '$safeUid'");
    if ($q1) {
        while ($r = mysqli_fetch_assoc($q1)) {
            if (!empty($r['item_id'])) $ids[$r['item_id']] = true;
        }
    }
    $q2 = mysqli_query($connect, "SELECT DISTINCT item_id FROM credit_ledger WHERE user_id = '$safeUid' AND item_id IS NOT NULL AND item_id != '' AND reason = 'download'");
    if ($q2) {
        while ($r = mysqli_fetch_assoc($q2)) {
            if (!empty($r['item_id'])) $ids[$r['item_id']] = true;
        }
    }
    return array_keys($ids);
}

function kcf_get_user_ledger($connect, $userId, $limit = 50) {
    kcf_ensure_tables($connect);
    $safeUid = mysqli_real_escape_string($connect, trim((string)$userId));
    $lim = max(1, min(100, intval($limit)));
    $rows = array();
    if ($safeUid === '') return $rows;

    $res = mysqli_query($connect, "SELECT id, delta, balance_after, reason, reference, item_id, amount, currency, status, meta, created_at FROM credit_ledger WHERE user_id = '$safeUid' ORDER BY id DESC LIMIT $lim");
    if ($res) {
        while ($r = mysqli_fetch_assoc($res)) {
            $r['delta'] = intval($r['delta']);
            $r['balance_after'] = intval($r['balance_after']);
            $rows[] = $r;
        }
    }
    return $rows;
}
?>
