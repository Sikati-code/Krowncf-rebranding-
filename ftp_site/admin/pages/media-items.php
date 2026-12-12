<?php
session_start();
include('connect.php');
require_once('fns.php');
require_once('../web_api/credits_lib.php');

if (!isset($_SESSION['MM_Username']) || !$_SESSION['MM_Username']) {
    header('Location: ./');
    exit;
}

kcf_ensure_tables($connect);
$catFreeMap = kcf_get_category_free_map($connect);

$qsHome = mysqli_query($connect, "SELECT * FROM media_item ORDER BY id DESC");
$nsHome = $qsHome ? mysqli_num_rows($qsHome) : 0;
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="shortcut icon" href="../../images/favicon.ico" />
  <title>Admin - Media Items &amp; Pricing</title>
  <link href="../bower_components/bootstrap/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="../bower_components/metisMenu/dist/metisMenu.min.css" rel="stylesheet">
  <link href="../bower_components/datatables-plugins/integration/bootstrap/3/dataTables.bootstrap.css" rel="stylesheet">
  <link href="../bower_components/datatables-responsive/css/dataTables.responsive.css" rel="stylesheet">
  <link href="../dist/css/sb-admin-2.css" rel="stylesheet">
  <link href="../bower_components/font-awesome/css/font-awesome.min.css" rel="stylesheet" type="text/css">
</head>
<body>
  <div id="wrapper">
    <?php include('top-nav.php'); ?>
    <?php include('my-nav.php'); ?>

    <div id="page-wrapper">
      <div id="page-inner">
        <div class="row">
          <div class="col-md-12">
            <h2>Media Items &amp; Individual Pricing</h2>
            <p class="text-muted">Designs inherit their category's Free/Credit status by default, or you can override any individual design below.</p>
          </div>
        </div>
        <hr />
        <div class="col-lg-12 col-md-12 col-sm-12 col-xs-12">
          <a href="add-media-item"><button class="btn btn-sm btn-primary">Add media item</button></a>
          <a href="categories"><button class="btn btn-sm btn-success">Manage Free Categories</button></a>
          <p></p>
          <div class="panel panel-primary">
            <div class="panel-heading">All Media Items</div>
            <div class="panel-body">
              <?php if (!empty($_GET['crr'])) {
                echo '<div class="alert alert-success">' . htmlspecialchars(base64_decode($_GET['crr'])) . '</div>';
              } ?>
              <table class="table table-striped table-bordered table-hover table-responsive" id="dataTables-example">
                <thead>
                  <tr>
                    <th>S/N</th>
                    <th>Name</th>
                    <th>Effective Pricing</th>
                    <th>Set Design Pricing</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  <?php
                  for ($i = 0; $i < $nsHome; $i++) {
                    $row = mysqli_fetch_assoc($qsHome);
                    $pricing = kcf_get_item_pricing($connect, $row, $catFreeMap);
                    $iid = urlencode($row['item_id']);
                  ?>
                    <tr>
                      <td><?php echo $i + 1; ?></td>
                      <td><?php echo htmlspecialchars($row['name']); ?></td>
                      <td>
                        <?php if ($pricing['is_free']): ?>
                          <span class="label label-success">FREE (<?php echo htmlspecialchars($pricing['source']); ?>)</span>
                        <?php else: ?>
                          <span class="label label-warning">1 CREDIT (<?php echo htmlspecialchars($pricing['source']); ?>)</span>
                        <?php endif; ?>
                      </td>
                      <td>
                        <a href="toggle-pricing?type=item&id=<?php echo $iid; ?>&mode=free" class="btn btn-xs btn-success">Free</a>
                        <a href="toggle-pricing?type=item&id=<?php echo $iid; ?>&mode=credit" class="btn btn-xs btn-warning">1 Credit</a>
                        <a href="toggle-pricing?type=item&id=<?php echo $iid; ?>&mode=inherit" class="btn btn-xs btn-default">Inherit</a>
                      </td>
                      <td>
                        <a href="edit-media-item?id=<?php echo $iid; ?>" class="btn btn-xs btn-primary">Edit</a>
                        <a href="delete-item?id=<?php echo $iid; ?>" class="btn btn-xs btn-danger" onClick="return confirm('Are you sure you want to delete this media item?');">Delete</a>
                      </td>
                    </tr>
                  <?php } ?>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <script src="../bower_components/jquery/dist/jquery.min.js"></script>
  <script src="../bower_components/bootstrap/dist/js/bootstrap.min.js"></script>
  <script src="../bower_components/metisMenu/dist/metisMenu.min.js"></script>
  <script src="../bower_components/datatables/media/js/jquery.dataTables.min.js"></script>
  <script src="../bower_components/datatables-plugins/integration/bootstrap/3/dataTables.bootstrap.min.js"></script>
  <script src="../dist/js/sb-admin-2.js"></script>
  <script>
    $(document).ready(function() {
      $('#dataTables-example').DataTable({
        responsive: true,
        "lengthMenu": [[10, 25, 50, -1], [10, 25, 50, "All"]]
      });
    });
  </script>
</body>
</html>
