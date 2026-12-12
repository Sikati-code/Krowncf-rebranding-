<?php
require_once '../pages/connect.php';
require_once '../baseUrl.php';
require_once '../functions.php';
require_once __DIR__ . '/credits_lib.php';

header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Headers: *");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

use PHPMailer\PHPMailer\PHPMailer;

if (file_exists(__DIR__ . '/vendor/autoload.php')) {
    require_once __DIR__ . '/vendor/autoload.php';
}

$raw = file_get_contents('php://input');
$json = json_decode($raw, true);
$in = is_array($json) ? $json : $_POST;

$firstname = isset($in['firstname']) ? trim($in['firstname']) : '';
$lastname = isset($in['lastname']) ? trim($in['lastname']) : '';
$email = isset($in['email']) ? strtolower(trim($in['email'])) : '';
$username = isset($in['username']) ? trim($in['username']) : '';
$password = isset($in['password']) ? (string)$in['password'] : '';
$confirm = isset($in['confirm']) ? (string)$in['confirm'] : $password;

if ($username === '' && $email !== '') {
    $username = explode('@', $email)[0];
}

if (!$firstname || !$lastname || !$email || !$username || !$password || !$confirm) {
    http_response_code(400);
    echo json_encode(array(
        "status" => "failed",
        "message" => "Required field(s) missing"
    ));
    exit;
}

if ($password !== $confirm) {
    http_response_code(400);
    echo json_encode(array(
        "status" => "failed",
        "message" => "Passwords do not match"
    ));
    exit;
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(406);
    echo json_encode(array(
        "status" => "failed",
        "message" => "Invalid email address entered"
    ));
    exit;
}

$sFirst = mysqli_real_escape_string($connect, $firstname);
$sLast = mysqli_real_escape_string($connect, $lastname);
$sEmail = mysqli_real_escape_string($connect, $email);
$sUser = mysqli_real_escape_string($connect, $username);

$checkExistingMail = mysqli_query($connect, "SELECT user_id FROM users WHERE LOWER(email) = LOWER('$sEmail') LIMIT 1");
if ($checkExistingMail && mysqli_num_rows($checkExistingMail) > 0) {
    http_response_code(409);
    echo json_encode(array(
        "status" => "failed",
        "message" => "This email is already registered. Please sign in instead."
    ));
    exit;
}

$checkExistingUsername = mysqli_query($connect, "SELECT user_id FROM users WHERE LOWER(username) = LOWER('$sUser') LIMIT 1");
if ($checkExistingUsername && mysqli_num_rows($checkExistingUsername) > 0) {
    // Append short suffix if username was auto-derived or taken
    http_response_code(409);
    echo json_encode(array(
        "status" => "failed",
        "message" => "This username is already taken. Please choose another."
    ));
    exit;
}

$user_id = md5(substr($email, 0, 3) . uniqid('', true));
$pass = password_hash($password, PASSWORD_DEFAULT);
$sPass = mysqli_real_escape_string($connect, $pass);
$date = date("Y-m-d");

// Mark verified = 'yes' and banned = 'false' so user can immediately sign in on any device
$createUser = mysqli_query(
    $connect,
    "INSERT INTO users SET user_id = '$user_id', firstname = '$sFirst', lastname = '$sLast', email = '$sEmail', username = '$sUser', password = '$sPass', date = '$date', verified = 'yes', banned = 'false'"
);

if (!$createUser) {
    // Fallback if banned column does not exist on older schema
    $createUser = mysqli_query(
        $connect,
        "INSERT INTO users SET user_id = '$user_id', firstname = '$sFirst', lastname = '$sLast', email = '$sEmail', username = '$sUser', password = '$sPass', date = '$date', verified = 'yes'"
    );
}

if ($createUser) {
    // Grant 1 idempotent welcome credit and record it in credit_ledger
    $welcome = kcf_grant_welcome_credit($connect, $user_id);

    // Send welcome email (best effort, never blocks registration)
    try {
        if (class_exists('PHPMailer\\PHPMailer\\PHPMailer')) {
            $mailbody = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Welcome to Krown Creative Factory</title></head><body>'
                . '<div style="width:90%;margin:0 auto;background:#fff;font-family:Arial,sans-serif;">'
                . '<div style="background:#000;padding:40px 10px;text-align:center;"><img src="https://krowncf.com/admin/images/logo-one.png" style="max-width:200px;" alt="KCF logo" /></div>'
                . '<div style="padding:30px;text-align:center;">'
                . '<h1>Welcome to Krown Creative Factory!</h1>'
                . '<p>Hi ' . htmlspecialchars($firstname) . ', your account is active and you have received <strong>5 free welcome coins</strong> to start creating and downloading designs right away.</p>'
                . '<p><a href="https://krowncf.com/studio" style="display:inline-block;background:#E33127;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:bold;">Open Design Studio</a></p>'
                . '</div></div></body></html>';

            $mail = new PHPMailer(true);
            $mail->setFrom('noreply@krowncf.com', 'Krown Creative Factory');
            $mail->addAddress($email, $firstname . ' ' . $lastname);
            $mail->isHTML(true);
            $mail->Subject = 'Welcome to Krown Creative Factory (5 Free Welcome Coins Added!)';
            $mail->Body = $mailbody;
            @$mail->send();
        }
    } catch (\Exception $e) {
        // Ignore email transport errors so signup always succeeds
    }

    echo json_encode(array(
        "status" => "success",
        "message" => "Account created successfully! 5 free welcome coins have been added to your account.",
        "credits" => intval($welcome['credits']),
        "welcome_credit_granted" => (bool)$welcome['granted'],
        "user" => array(
            "user_id" => $user_id,
            "firstname" => $firstname,
            "lastname" => $lastname,
            "email" => $email,
            "username" => $username,
            "credits" => intval($welcome['credits']),
            "user_role" => "user"
        )
    ));
    exit;
}

http_response_code(500);
echo json_encode(array(
    "status" => "failed",
    "message" => "Unable to create user account. Please try again."
));
exit;
?>
