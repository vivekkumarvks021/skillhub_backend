const ConversationMember = require("../../models/conversationMember.model");

const { createError } = require("./conversation.helpers");

const { validateConversationAccess } = require("./conversation-access.service");

const updateConversationSettings = async (
  userId,
  conversationId,
  settings = {},
) => {
  // 1. Validate settings object
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    throw createError("Invalid conversation settings", 400);
  }

  // 2. Validate allowed fields
  const allowedFields = ["isMuted", "isArchived"];

  const requestedFields = Object.keys(settings);

  if (!requestedFields.length) {
    throw createError("No settings provided for update", 400);
  }

  const invalidFields = requestedFields.filter(
    (field) => !allowedFields.includes(field),
  );

  if (invalidFields.length) {
    throw createError(
      `Fields cannot be updated: ${invalidFields.join(", ")}`,
      400,
    );
  }

  // 3. Prepare update fields
  const updateFields = {};

  for (const field of requestedFields) {
    if (typeof settings[field] !== "boolean") {
      throw createError(`${field} must be a boolean`, 400);
    }

    updateFields[field] = settings[field];
  }

  // 4. Validate conversation access
  const { conversation, membership } = await validateConversationAccess(
    userId,
    conversationId,
  );

  // 5. Update logged-in user's membership
  const updatedMembership = await ConversationMember.findOneAndUpdate(
    {
      _id: membership._id,
      conversation: conversation._id,
      user: userId,
      leftAt: null,
      joinedAt: membership.joinedAt,
    },
    {
      $set: updateFields,
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  )
    .select("conversation user isMuted isArchived updatedAt")
    .lean();

  // 6. Handle membership changes
  if (!updatedMembership) {
    throw createError(
      "Conversation membership has changed. Please refresh",
      409,
    );
  }

  // 7. Return updated settings
  return {
    conversationId: updatedMembership.conversation,
    isMuted: updatedMembership.isMuted,
    isArchived: updatedMembership.isArchived,
    updatedAt: updatedMembership.updatedAt,
  };
};

module.exports = {
  updateConversationSettings,
};
