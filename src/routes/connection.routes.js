const express = require("express");

const {
  sendConnectionRequestController,
  getReceivedConnectionRequestsController,
  getSentConnectionRequestsController,
  acceptConnectionRequestController,
  rejectConnectionRequestController,
  withdrawConnectionRequestController,
  discoverPeopleController,
  getMutualConnectionsController,
  blockUserController,
  getBlockedUsersController,
  unblockUserController,
  getMyConnectionsController,
  removeConnectionController,
} = require("../controllers/connection.controller");

const {
  validateConnectionRequest,
} = require("../validators/connection.validator");

const requireAuth = require("../middlewares/auth.middleware");
const allowRoles = require("../middlewares/role.middleware");

const router = express.Router();

router.use(requireAuth, allowRoles("developer", "employer"));

router.post(
  "/requests",
  validateConnectionRequest,
  sendConnectionRequestController,
);

router.get("/requests/received", getReceivedConnectionRequestsController);

router.get("/requests/sent", getSentConnectionRequestsController);

router.patch("/requests/:id/accept", acceptConnectionRequestController);

router.patch("/requests/:id/reject", rejectConnectionRequestController);

router.patch("/requests/:id/withdraw", withdrawConnectionRequestController);
router.get("/people", discoverPeopleController);
router.get("/mutual/:userId", getMutualConnectionsController);

router.post("/blocks", blockUserController);

router.get("/blocks", getBlockedUsersController);

router.get("/connections", getMyConnectionsController);

router.delete("/connections/:id", removeConnectionController);

router.delete("/blocks/:userId", unblockUserController);

module.exports = router;
