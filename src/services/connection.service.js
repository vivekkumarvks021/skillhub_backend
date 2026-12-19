const mongoose = require("mongoose");
const Connection = require("../models/connection.model");
const User = require("../models/user.model");

const { CONNECTION_STATUS } = require("../constants/connection.constants");

const { generateConnectionKey } = require("../utils/connection.utils");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const sendConnectionRequest = async (requesterId, recipientId) => {
  // 1. Validate IDs
  if (
    !mongoose.isObjectIdOrHexString(requesterId) ||
    !mongoose.isObjectIdOrHexString(recipientId)
  ) {
    throw createError("Invalid user ID", 400);
  }

  requesterId = new mongoose.Types.ObjectId(requesterId);
  recipientId = new mongoose.Types.ObjectId(recipientId);

  // 2. Prevent self-connection
  if (requesterId.equals(recipientId)) {
    throw createError("You cannot send a connection request to yourself", 400);
  }

  // 3. Verify recipient
  const recipient = await User.findOne({
    _id: recipientId,
    role: { $in: ["developer", "employer"] },
  })
    .select("_id")
    .lean();

  if (!recipient) {
    throw createError("Recipient not found", 404);
  }

  // 4. Generate unique connection key
  const connectionKey = generateConnectionKey(requesterId, recipientId);

  // 5. Check existing connection
  const existingConnection = await Connection.findOne({
    connectionKey,
  }).lean();

  if (existingConnection) {
    if (existingConnection.status === CONNECTION_STATUS.ACCEPTED) {
      throw createError("You are already connected with this user", 409);
    }

    if (existingConnection.status === CONNECTION_STATUS.PENDING) {
      const isRequester = requesterId.equals(existingConnection.requester);

      throw createError(
        isRequester
          ? "Connection request already sent"
          : "You already have a pending request from this user",
        409,
      );
    }

    // 6. Reactivate existing connection
    const updatedConnection = await Connection.findOneAndUpdate(
      {
        _id: existingConnection._id,
        status: {
          $in: [
            CONNECTION_STATUS.REJECTED,
            CONNECTION_STATUS.WITHDRAWN,
            CONNECTION_STATUS.REMOVED,
          ],
        },
      },
      {
        $set: {
          requester: requesterId,
          recipient: recipientId,
          status: CONNECTION_STATUS.PENDING,
          requestedAt: new Date(),
          respondedAt: null,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );

    if (!updatedConnection) {
      throw createError("Connection status has changed. Please try again", 409);
    }

    return updatedConnection;
  }

  // 7. Create new connection request
  try {
    return await Connection.create({
      requester: requesterId,
      recipient: recipientId,
      connectionKey,
      status: CONNECTION_STATUS.PENDING,
      requestedAt: new Date(),
    });
  } catch (error) {
    // Handle concurrent duplicate requests
    if (error.code === 11000) {
      throw createError("A connection request already exists", 409);
    }

    throw error;
  }
};

module.exports = {
  sendConnectionRequest,
};
