<?php
require_once '../pages/connect.php';
require_once '../baseUrl.php';
require_once '../functions.php';
require_once __DIR__ . '/credits_lib.php';
require_once __DIR__ . '/studio_token_lib.php';

header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Headers: *");

$catFreeMap = kcf_get_category_free_map($connect);
$id = isset($_POST['id']) ? mysqli_real_escape_string($connect, $_POST['id']) : '';

$getItem = mysqli_query($connect, "SELECT * FROM media_item WHERE item_id = '$id' LIMIT 1");
if (!$getItem || mysqli_num_rows($getItem) < 1) {
    echo json_encode(array(
        "status" => "failed",
        "message" => "Item not found"
    ));
    exit;
}

$row = mysqli_fetch_assoc($getItem);
$catId = intval($row['category_id']);
$pricing = kcf_get_item_pricing($connect, $row, $catFreeMap);

$getImages = mysqli_query($connect, "SELECT preview_image FROM preview WHERE item_id = '$id' ORDER BY id ASC");
$images = array();
if ($getImages) {
    while ($imageRow = mysqli_fetch_assoc($getImages)) {
        $u = kcf_preview_url($mediaPreviewsUrl, $imageRow['preview_image']);
        if ($u) $images[] = $u;
    }
}

$item = array(
    "id" => $row['item_id'],
    "name" => $row['name'],
    "tags" => $row['tags'],
    "description" => $row['description'],
    "images" => $images,
    "date_added" => date("Y, F d", strtotime($row['date'])),
    "category_id" => $catId,
    "category" => ($catId > 0) ? getCol('categories', 'id', $catId, 'name') : null,
    "collection" => ($row['collection_id']) ? getCol('collections', 'id', $row['collection_id'], 'name') : null,
    "download_count" => $row['download_count'],
    "price" => $row['price'],
    "views" => $row['views'],
    "fileType" => pathinfo($row['media'], PATHINFO_EXTENSION),
    "is_free" => (bool)$pricing['is_free'],
    "credit_cost" => intval($pricing['credit_cost']),
    "pricing_source" => $pricing['source'],
    "studio_token" => kcf_make_studio_token($row['item_id'])
);

$relatedItems = array();
$getRelatedItems = mysqli_query($connect, "SELECT * FROM media_item WHERE category_id = $catId AND item_id != '$id' ORDER BY id DESC LIMIT 12");
if ($getRelatedItems) {
    while ($relatedRow = mysqli_fetch_assoc($getRelatedItems)) {
        $sRel = mysqli_real_escape_string($connect, $relatedRow['item_id']);
        $getPreview = mysqli_query($connect, "SELECT preview_image FROM preview WHERE item_id = '$sRel' ORDER BY id ASC LIMIT 1");
        $previewRow = $getPreview ? mysqli_fetch_assoc($getPreview) : null;
        $relPricing = kcf_get_item_pricing($connect, $relatedRow, $catFreeMap);
        $relatedItems[] = array(
            "id" => $relatedRow['item_id'],
            "name" => $relatedRow['name'],
            "tags" => $relatedRow['tags'],
            "description" => $relatedRow['description'],
            "preview_image" => ($previewRow && !empty($previewRow['preview_image'])) ? kcf_preview_url($mediaPreviewsUrl, $previewRow['preview_image']) : null,
            "date_added" => date("Y, F d", strtotime($relatedRow['date'])),
            "is_free" => (bool)$relPricing['is_free'],
            "credit_cost" => intval($relPricing['credit_cost'])
        );
    }
}

echo json_encode(array(
    "status" => "success",
    "message" => "Item fetched successfully",
    "item" => $item,
    "relatedItems" => $relatedItems
));
exit;
?>
