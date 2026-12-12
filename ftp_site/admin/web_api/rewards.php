<?php
/**
 * KrownCF Earn Coins / Rewards API
 * URL: https://krowncf.com/admin/web_api/rewards
 *
 * Tracks referral shares (20 -> +1, 50 -> +3, 100 -> +10), podcast listens (+1),
 * 5 podcast like+share+comment (+1), song listens (+2), and 10-packs loyalty (+2).
 */
require_once '../pages/connect.php';
require_once __DIR__ . '/credits_lib.php';

header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, *");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function kcf_ensure_reward_tables($connect) {
    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS reward_referrals (
        id INT AUTO_INCREMENT PRIMARY KEY,
        referrer_id VARCHAR(128) NOT NULL,
        visitor_hash VARCHAR(64) NOT NULL,
        channel VARCHAR(32) NOT NULL DEFAULT 'link',
        created_at DATETIME NOT NULL,
        UNIQUE KEY uniq_ref_visitor (referrer_id, visitor_hash),
        KEY idx_referrer (referrer_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS reward_podcast_engagement (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(128) NOT NULL,
        episode_id VARCHAR(64) NOT NULL,
        liked TINYINT(1) NOT NULL DEFAULT 0,
        shared TINYINT(1) NOT NULL DEFAULT 0,
        comment_text TEXT NULL,
        updated_at DATETIME NOT NULL,
        UNIQUE KEY uniq_user_ep (user_id, episode_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    mysqli_query($connect, "CREATE TABLE IF NOT EXISTS reward_activity_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(128) NOT NULL,
        activity_key VARCHAR(64) NOT NULL,
        target_id VARCHAR(64) NOT NULL,
        created_at DATETIME NOT NULL,
        UNIQUE KEY uniq_user_act (user_id, activity_key, target_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

kcf_ensure_tables($connect);
kcf_ensure_reward_tables($connect);

$raw = file_get_contents('php://input');
$json = json_decode($raw, true);
$in = is_array($json) ? $json : $_POST;

$action = isset($in['action']) ? trim((string)$in['action']) : 'status';
$userId = isset($in['user_id']) ? trim((string)$in['user_id']) : '';
$now = date('Y-m-d H:i:s');

if ($action === 'track_referral') {
    $refId = isset($in['referrer_id']) ? trim((string)$in['referrer_id']) : '';
    $channel = isset($in['channel']) ? substr(trim((string)$in['channel']), 0, 30) : 'link';
    if ($refId === '' || $refId === 'guest') {
        echo json_encode(array('status' => 'ignored'));
        exit;
    }
    $ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
    $ua = isset($_SERVER['HTTP_USER_AGENT']) ? $_SERVER['HTTP_USER_AGENT'] : '';
    $vHash = hash('sha256', $ip . '|' . $ua . '|' . date('Y-m'));
    $sRef = mysqli_real_escape_string($connect, $refId);
    $sChan = mysqli_real_escape_string($connect, $channel);
    mysqli_query($connect, "INSERT IGNORE INTO reward_referrals (referrer_id, visitor_hash, channel, created_at) VALUES ('$sRef', '$vHash', '$sChan', '$now')");
    echo json_encode(array('status' => 'success'));
    exit;
}

if ($userId === '' || $userId === 'guest' || $userId === 'none') {
    http_response_code(401);
    echo json_encode(array('status' => 'failed', 'message' => 'Please sign in to track & claim coin rewards.'));
    exit;
}

$sUid = mysqli_real_escape_string($connect, $userId);

if ($action === 'record_share') {
    $channel = isset($in['channel']) ? substr(trim((string)$in['channel']), 0, 30) : 'whatsapp';
    $token = isset($in['share_token']) ? trim((string)$in['share_token']) : uniqid('sh_', true);
    $vHash = hash('sha256', 'share|' . $userId . '|' . $channel . '|' . $token);
    $sChan = mysqli_real_escape_string($connect, $channel);
    mysqli_query($connect, "INSERT IGNORE INTO reward_referrals (referrer_id, visitor_hash, channel, created_at) VALUES ('$sUid', '$vHash', '$sChan', '$now')");
} elseif ($action === 'engage_podcast') {
    $epId = isset($in['episode_id']) ? trim((string)$in['episode_id']) : '';
    $kind = isset($in['kind']) ? trim((string)$in['kind']) : '';
    $comment = isset($in['comment']) ? trim((string)$in['comment']) : '';
    if ($epId !== '') {
        $sEp = mysqli_real_escape_string($connect, $epId);
        $sCom = mysqli_real_escape_string($connect, substr($comment, 0, 500));
        mysqli_query($connect, "INSERT IGNORE INTO reward_podcast_engagement (user_id, episode_id, liked, shared, comment_text, updated_at) VALUES ('$sUid', '$sEp', 0, 0, '', '$now')");
        if ($kind === 'like') {
            mysqli_query($connect, "UPDATE reward_podcast_engagement SET liked = 1, updated_at = '$now' WHERE user_id = '$sUid' AND episode_id = '$sEp'");
        } elseif ($kind === 'share') {
            mysqli_query($connect, "UPDATE reward_podcast_engagement SET shared = 1, updated_at = '$now' WHERE user_id = '$sUid' AND episode_id = '$sEp'");
        } elseif ($kind === 'comment' && $comment !== '') {
            mysqli_query($connect, "UPDATE reward_podcast_engagement SET comment_text = '$sCom', updated_at = '$now' WHERE user_id = '$sUid' AND episode_id = '$sEp'");
        }
    }
} elseif ($action === 'complete_listen') {
    $mediaType = isset($in['media_type']) ? trim((string)$in['media_type']) : '';
    $targetId = isset($in['target_id']) ? trim((string)$in['target_id']) : '';
    if (($mediaType === 'podcast' || $mediaType === 'song') && $targetId !== '') {
        $sType = mysqli_real_escape_string($connect, 'listen_' . $mediaType);
        $sTarget = mysqli_real_escape_string($connect, $targetId);
        mysqli_query($connect, "INSERT IGNORE INTO reward_activity_logs (user_id, activity_key, target_id, created_at) VALUES ('$sUid', '$sType', '$sTarget', '$now')");
    }
}

// Gather authoritative reward progress
$refCount = 0;
$qRef = mysqli_query($connect, "SELECT COUNT(*) AS c FROM reward_referrals WHERE referrer_id = '$sUid'");
if ($qRef && ($r = mysqli_fetch_assoc($qRef))) $refCount = intval($r['c']);

$podcastListens = array();
$songListens = array();
$qAct = mysqli_query($connect, "SELECT activity_key, target_id FROM reward_activity_logs WHERE user_id = '$sUid'");
if ($qAct) {
    while ($r = mysqli_fetch_assoc($qAct)) {
        if ($r['activity_key'] === 'listen_podcast') $podcastListens[] = $r['target_id'];
        if ($r['activity_key'] === 'listen_song') $songListens[] = $r['target_id'];
    }
}

$engagement = array();
$completedEngaged = 0;
$qEng = mysqli_query($connect, "SELECT episode_id, liked, shared, comment_text FROM reward_podcast_engagement WHERE user_id = '$sUid'");
if ($qEng) {
    while ($r = mysqli_fetch_assoc($qEng)) {
        $done = (intval($r['liked']) === 1 && intval($r['shared']) === 1 && trim((string)$r['comment_text']) !== '');
        if ($done) $completedEngaged++;
        $engagement[$r['episode_id']] = array(
            'liked' => intval($r['liked']) === 1,
            'shared' => intval($r['shared']) === 1,
            'comment' => (string)$r['comment_text']
        );
    }
}

$packsBought = 0;
$qPacks = mysqli_query($connect, "SELECT COUNT(*) AS c FROM credit_ledger WHERE user_id = '$sUid' AND reason = 'purchase' AND delta > 0");
if ($qPacks && ($r = mysqli_fetch_assoc($qPacks))) $packsBought = intval($r['c']);

$claimed = array();
$shareCoinsClaimed = 0;
$qClaim = mysqli_query($connect, "SELECT reference, delta FROM credit_ledger WHERE user_id = '$sUid' AND reason = 'activity_reward'");
if ($qClaim) {
    while ($r = mysqli_fetch_assoc($qClaim)) {
        $claimed[] = $r['reference'];
        if (strpos($r['reference'], 'reward_share_person_') === 0) {
            $shareCoinsClaimed += max(1, intval($r['delta']));
        }
    }
}

$claimResult = null;
if ($action === 'claim') {
    $rewardId = isset($in['reward_id']) ? trim((string)$in['reward_id']) : '';

    // 1-for-1 instant share reward: Share to 1 person -> Get 1 Coin!
    if ($rewardId === 'share_per_person') {
        $unclaimed = max(0, $refCount - $shareCoinsClaimed);
        if ($unclaimed <= 0) {
            http_response_code(400);
            echo json_encode(array('status' => 'failed', 'message' => 'Share your link with 1 more person to earn +1 coin!'));
            exit;
        }
        $batchCoins = min(50, $unclaimed);
        $refKey = 'reward_share_person_' . ($shareCoinsClaimed + $batchCoins) . '_' . $userId;
        $res = kcf_add_credits_idempotent(
            $connect,
            $userId,
            $batchCoins,
            $refKey,
            'activity_reward',
            '',
            '',
            json_encode(array('reward_id' => 'share_per_person', 'people' => $batchCoins))
        );
        if ($res['credited']) {
            $claimed[] = $refKey;
            $shareCoinsClaimed += $batchCoins;
            $claimResult = array('credited' => true, 'coins' => $batchCoins, 'credits' => $res['credits']);
        } else {
            $claimResult = array('credited' => false, 'already_claimed' => true, 'credits' => $res['credits']);
        }
    } else {
        $rules = array(
            'share_1' => array('coins' => 1, 'ok' => $refCount >= 1, 'msg' => 'Share with at least 1 person first.'),
            'share_20' => array('coins' => 5, 'ok' => $refCount >= 20, 'msg' => 'Share with 20 people first.'),
            'share_50' => array('coins' => 10, 'ok' => $refCount >= 50, 'msg' => 'Share with 50 people first.'),
            'share_100' => array('coins' => 25, 'ok' => $refCount >= 100, 'msg' => 'Share with 100 people first.'),
            'podcast_listen' => array('coins' => 1, 'ok' => count($podcastListens) >= 1, 'msg' => 'Listen to a podcast episode first.'),
            'podcast_engage_5' => array('coins' => 1, 'ok' => $completedEngaged >= 5, 'msg' => 'Like, share & comment on 5 podcasts first.'),
            'song_listen' => array('coins' => 2, 'ok' => count($songListens) >= 1, 'msg' => 'Listen to a full song preview first.'),
            'packs_10_bonus' => array('coins' => 5, 'ok' => $packsBought >= 10, 'msg' => 'Purchase 10 credit packs to unlock this loyalty bonus.'),
        );

        if (!isset($rules[$rewardId])) {
            http_response_code(400);
            echo json_encode(array('status' => 'failed', 'message' => 'Unknown reward ID.'));
            exit;
        }

        $rule = $rules[$rewardId];
        if (!$rule['ok']) {
            http_response_code(400);
            echo json_encode(array('status' => 'failed', 'message' => $rule['msg']));
            exit;
        }

        $refKey = 'reward_' . $rewardId . '_' . $userId;
        $res = kcf_add_credits_idempotent($connect, $userId, $rule['coins'], $refKey, 'activity_reward', '', '', json_encode(array('reward_id' => $rewardId)));
        if ($res['credited']) {
            $claimed[] = $refKey;
            $claimResult = array('credited' => true, 'coins' => $rule['coins'], 'credits' => $res['credits']);
        } else {
            $claimResult = array('credited' => false, 'already_claimed' => true, 'credits' => $res['credits']);
        }
    }
}

echo json_encode(array(
    'status' => 'success',
    'credits' => kcf_get_user_credits($connect, $userId),
    'referrals_count' => $refCount,
    'share_coins_claimed' => $shareCoinsClaimed,
    'unclaimed_share_coins' => max(0, $refCount - $shareCoinsClaimed),
    'podcast_listens' => $podcastListens,
    'podcast_engagement' => (object)$engagement,
    'completed_podcasts_count' => $completedEngaged,
    'song_listens' => $songListens,
    'packs_bought' => $packsBought,
    'claimed' => array_values(array_unique($claimed)),
    'claim_result' => $claimResult
));
exit;
?>
